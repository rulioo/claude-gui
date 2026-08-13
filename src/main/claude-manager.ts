import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';

interface ClaudeJob {
  id: string;
  process: ChildProcess;
  projectId: string;
  pendingTools: Map<string, any>;
}

// Types for stream-json events
export interface ToolUseEvent {
  tool_id: string;
  tool_name: string;
  tool_input: Record<string, any>;
  is_dangerous: boolean;
}

export interface ToolResultEvent {
  tool_id: string;
  content: string;
  is_error: boolean;
}

const DANGEROUS_TOOLS = new Set(['Bash', 'Write', 'NotebookEdit', 'WebSearch', 'WebFetch']);

export class ClaudeManager extends EventEmitter {
  private jobs: Map<string, ClaudeJob> = new Map();
  private jobCounter = 0;

  private findClaude(): string {
    const candidates: string[] = [];

    // 1) Claude Code CLI bundled with the app (packaged install)
    if (process.resourcesPath) {
      candidates.push(path.join(process.resourcesPath, 'claude-cli', 'claude.exe'));
    }

    // 2) Bundled CLI in the dev bundle folder
    candidates.push(
      path.join(
        path.resolve(__dirname, '..', '..'),
        'bundle', 'claude-cli', 'node_modules',
        '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'
      )
    );

    // 3) Common npm global locations
    candidates.push(
      path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'claude.cmd'),
      path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'claude.exe'),
      path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules', '.bin', 'claude.cmd'),
      path.join(os.homedir(), '.npm-global', 'bin', 'claude'),
      '/usr/local/bin/claude',
      '/usr/bin/claude',
    );

    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return 'claude';
  }

  runPrompt(
    projectId: string,
    projectDir: string,
    prompt: string,
    history: Array<{ role: string; content: string }> = [],
    permissionMode: 'auto' | 'manual' | 'plan' = 'auto'
  ): string {
    const jobId = `claude_${++this.jobCounter}_${projectId}`;
    const claudePath = this.findClaude();

    // Build prompt with conversation history
    let fullPrompt = prompt;
    if (history.length > 0) {
      const recent = history.slice(-6);
      fullPrompt = recent.map((m) => `${m.role === 'user' ? 'User' : 'Claude'}: ${m.content}`).join('\n')
        + `\nUser: ${prompt}`;
    }

    // Map to Claude Code permission modes:
    //   auto   → bypassPermissions (everything auto-approved)
    //   manual → default (Claude shows edits for review)
    //   plan   → plan (Claude only discusses, doesn't execute)
    const permMode = permissionMode === 'auto' ? 'bypassPermissions'
      : permissionMode === 'plan' ? 'plan'
      : 'default';

    const args = [
      '-p',
      '--output-format', 'stream-json',
      '--input-format', 'stream-json',
      '--verbose',
      '--permission-mode', permMode,
    ];

    // Native .exe spawns directly (handles spaces in install path);
    // .cmd/.bat and bare 'claude' need a shell.
    const needsShell = !/\.exe$/i.test(claudePath);

    const child = spawn(claudePath, args, {
      cwd: projectDir,
      env: {
        ...process.env,
        NO_COLOR: '1',
        TERM: 'dumb',
        PATH: process.env.PATH || '',
        // Force UTF-8 output from claude's subprocesses.
        // On Chinese-locale Windows, Python/other tools otherwise emit GBK,
        // which claude decodes as UTF-8 and the chat shows mojibake.
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        LANG: 'en_US.UTF-8',
        LC_ALL: 'en_US.UTF-8',
        // Suppress unknown model warning and set 1M context window
        CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: '1',
        CLAUDE_CODE_MAX_CONTEXT_TOKENS: '1000000',
      },
      windowsHide: true,
      shell: needsShell,
    }) as unknown as ChildProcess;

    child.stdin?.write(JSON.stringify({
      type: 'user',
      message: { role: 'user', content: [{ type: 'text', text: fullPrompt }] },
    }) + '\n');
    child.stdin?.end();

    const pendingTools = new Map<string, any>();
    let buffer = '';

    const processLines = (data: string) => {
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.startsWith('{')) continue;
        try {
          const msg = JSON.parse(line);
          this.handleMessage(jobId, msg, pendingTools, permissionMode);
        } catch { /* skip non-JSON */ }
      }
    };

    child.stdout?.on('data', (d: Buffer) => processLines(d.toString()));
    child.stderr?.on('data', (d: Buffer) => {
      this.emit('chunk', jobId, { type: 'stderr', text: d.toString() });
    });

    child.on('error', (err: Error) => {
      this.emit('chunk', jobId, { type: 'error', text: err.message });
    });

    child.on('exit', (code: number | null) => {
      // Process remaining buffer
      if (buffer.startsWith('{')) {
        try {
          const msg = JSON.parse(buffer);
          this.handleMessage(jobId, msg, pendingTools, permissionMode);
        } catch { /* skip */ }
      }
      this.emit('done', jobId, code ?? -1);
      this.jobs.delete(jobId);
    });

    this.jobs.set(jobId, { id: jobId, process: child, projectId, pendingTools });
    return jobId;
  }

  private handleMessage(
    jobId: string,
    msg: any,
    pendingTools: Map<string, any>,
    permissionMode: string
  ) {
    const type = msg.type;
    const subtype = msg.subtype;

    // System messages
    if (type === 'system') {
      if (subtype === 'init') {
        this.emit('chunk', jobId, {
          type: 'init',
          session_id: msg.session_id,
          model: msg.model || '',
          max_tokens: msg.max_tokens || 0,
        });
      }
      return;
    }

    // Result
    if (type === 'result') {
      this.emit('chunk', jobId, {
        type: 'result',
        is_error: msg.is_error,
        session_id: msg.session_id,
        usage: msg.usage,
        duration_ms: msg.duration_api_ms,
      });
      return;
    }

    // Assistant message
    if (type === 'assistant' && msg.message?.content) {
      for (const block of msg.message.content) {
        if (block.type === 'thinking') {
          this.emit('chunk', jobId, {
            type: 'thinking',
            text: block.thinking || '',
          });
        } else if (block.type === 'tool_use') {
          const toolName = block.name || 'unknown';
          const toolId = block.id;
          const isDangerous = DANGEROUS_TOOLS.has(toolName);

          const toolEvent: ToolUseEvent = {
            tool_id: toolId,
            tool_name: toolName,
            tool_input: block.input || {},
            is_dangerous: isDangerous,
          };
          pendingTools.set(toolId, toolEvent);

          this.emit('chunk', jobId, {
            type: 'tool_use',
            ...toolEvent,
          });
        } else if (block.type === 'text') {
          this.emit('chunk', jobId, {
            type: 'text',
            text: block.text || '',
          });
        }
      }
      return;
    }

    // User message (contains tool results)
    if (type === 'user' && msg.message?.content) {
      for (const block of msg.message.content) {
        if (block.type === 'tool_result') {
          const toolId = block.tool_use_id;
          pendingTools.delete(toolId);
          this.emit('chunk', jobId, {
            type: 'tool_result',
            tool_id: toolId,
            content: block.content || '',
            is_error: block.is_error || false,
          });
        }
      }
    }
  }

  /** Approve a pending tool and continue execution */
  approveTool(jobId: string, toolId: string): void {
    // Tool was already auto-executed in stream-json mode
    // This method is for future use when permission protocol is available
    this.emit('chunk', jobId, { type: 'tool_approved', tool_id: toolId });
  }

  /** Deny a pending tool */
  denyTool(jobId: string, toolId: string): void {
    // Cancel the entire job since we can't selectively deny in current mode
    this.cancel(jobId);
    this.emit('chunk', jobId, { type: 'tool_denied', tool_id: toolId });
  }

  cancel(jobId: string): void {
    const job = this.jobs.get(jobId);
    if (job) {
      try { job.process.kill(); } catch { /* ok */ }
      this.jobs.delete(jobId);
    }
  }

  cancelAll(): void {
    for (const [id] of this.jobs) this.cancel(id);
  }
}
