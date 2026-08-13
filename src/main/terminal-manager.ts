import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import * as path from 'path';
import * as os from 'os';

interface TerminalInstance {
  id: string;
  process: ChildProcess;
  projectId: string;
  shell: string;
}

function buildPath(originalPath: string): string {
  const extraPaths: string[] = [];

  // Bundled Claude Code CLI (packaged install: resources/claude-cli/claude.exe)
  if (process.resourcesPath) {
    extraPaths.push(path.join(process.resourcesPath, 'claude-cli'));
  }

  // Bundled CLI in the dev bundle folder
  extraPaths.push(
    path.join(
      path.resolve(__dirname, '..', '..'),
      'bundle', 'claude-cli', 'node_modules',
      '@anthropic-ai', 'claude-code', 'bin'
    )
  );

  // Common npm global bin locations
  const home = os.homedir();
  extraPaths.push(path.join(home, 'AppData', 'Roaming', 'npm'));   // Windows npm global
  extraPaths.push(path.join(home, 'AppData', 'Local', 'pnpm'));     // pnpm global
  extraPaths.push(path.join(home, '.npm-global', 'bin'));           // Unix npm global
  extraPaths.push('/usr/local/bin');
  extraPaths.push('/usr/bin');

  // Program Files nodejs
  if (process.env['ProgramFiles']) {
    extraPaths.push(path.join(process.env['ProgramFiles'], 'nodejs'));
  }
  if (process.env['ProgramFiles(x86)']) {
    extraPaths.push(path.join(process.env['ProgramFiles(x86)'], 'nodejs'));
  }

  // Deduplicate and filter existing
  const existing = new Set(
    originalPath.split(path.delimiter).map((p) => p.trim()).filter(Boolean)
  );
  for (const p of extraPaths) {
    if (!existing.has(p)) {
      existing.add(p);
    }
  }

  return Array.from(existing).join(path.delimiter);
}

export class TerminalManager extends EventEmitter {
  private terminals: Map<string, TerminalInstance> = new Map();
  private activeTerminalId: string | null = null;
  private terminalCounter = 0;

  createTerminal(projectId: string, projectDir: string): string {
    const terminalId = `term_${++this.terminalCounter}_${projectId}`;
    const isWin = process.platform === 'win32';
    const shell = isWin ? 'powershell.exe' : 'bash';
    const shellArgs: string[] = isWin ? ['-NoLogo', '-NoExit'] : ['--login'];

    const env = {
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      PATH: buildPath(process.env.PATH || ''),
      // Force UTF-8 output from Python and other tools on Chinese-locale Windows
      PYTHONUTF8: '1',
      PYTHONIOENCODING: 'utf-8',
      LANG: 'en_US.UTF-8',
      LC_ALL: 'en_US.UTF-8',
    };

    const child = spawn(shell, shellArgs, {
      cwd: projectDir,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    // Fix Chinese encoding on Windows: force UTF-8 codepage
    if (isWin) {
      child.stdin?.write('[Console]::OutputEncoding = [Text.Encoding]::UTF8\r\n');
      child.stdin?.write('chcp 65001 > $null\r\n');
      child.stdin?.write('$env:LESSCHARSET="utf-8"\r\n');
    }

    child.stdout?.on('data', (data: Buffer) => {
      this.emit('data', terminalId, data.toString('utf-8'));
    });

    child.stderr?.on('data', (data: Buffer) => {
      this.emit('data', terminalId, data.toString('utf-8'));
    });

    child.on('error', (err: Error) => {
      this.emit('data', terminalId, `\r\n\x1b[31m[Error] ${err.message}\x1b[0m\r\n`);
    });

    child.on('exit', (code: number | null) => {
      this.emit('exit', terminalId, code ?? -1);
      this.terminals.delete(terminalId);
      if (this.activeTerminalId === terminalId) {
        this.activeTerminalId = null;
      }
    });

    const instance: TerminalInstance = {
      id: terminalId,
      process: child,
      projectId,
      shell,
    };

    this.terminals.set(terminalId, instance);
    this.activeTerminalId = terminalId;
    return terminalId;
  }

  write(terminalId: string, data: string): void {
    const instance = this.terminals.get(terminalId);
    if (instance && instance.process.stdin?.writable) {
      instance.process.stdin.write(data);
    }
  }

  resize(terminalId: string, cols: number, rows: number): void {
    // Not supported with child_process (PTY-only feature)
  }

  destroy(terminalId: string): void {
    const instance = this.terminals.get(terminalId);
    if (instance) {
      try {
        instance.process.stdin?.end();
        instance.process.kill();
      } catch {
        // May already be dead
      }
      this.terminals.delete(terminalId);
      if (this.activeTerminalId === terminalId) {
        this.activeTerminalId = null;
      }
    }
  }

  destroyAll(): void {
    for (const [id] of this.terminals) {
      this.destroy(id);
    }
  }

  getActiveTerminalId(): string | null {
    return this.activeTerminalId;
  }

  setActiveTerminal(terminalId: string): void {
    this.activeTerminalId = terminalId;
  }

  onData(callback: (terminalId: string, data: string) => void): void {
    this.on('data', callback);
  }

  onExit(callback: (terminalId: string, code: number) => void): void {
    this.on('exit', callback);
  }
}
