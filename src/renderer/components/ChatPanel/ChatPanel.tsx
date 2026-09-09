import React, { useState, useEffect, useRef, useCallback } from 'react';
import { playCompletionSound, startIdleReminder, stopIdleReminder } from '../../utils/notify';
import { useUiStore } from '../../stores/uiStore';
import ConfirmDialog from '../ConfirmDialog/ConfirmDialog';
import ClaudeLogo from '../ClaudeLogo';
import type { UploadedFile } from '../../types';

// --- Types ---
interface ChatBlock {
  id: string;
  role: 'user' | 'assistant' | 'system';
  kind: 'text' | 'thinking' | 'tool_use' | 'tool_result' | 'result' | 'error' | 'init';
  content: string;
  toolName?: string;
  toolInput?: Record<string, any>;
  toolId?: string;
  isDangerous?: boolean;
  isError?: boolean;
  usage?: any;
  timestamp: number;
}

interface ChatPanelProps {
  projectId: string | null;
  projectDir: string | null;
}

let idCounter = Date.now();
function nextId() { return `msg_${++idCounter}`; }

const STORAGE_PREFIX = 'claude_gui_chat_';

function loadHistory(projectId: string): ChatBlock[] {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + projectId);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveHistory(projectId: string, blocks: ChatBlock[]) {
  try {
    const toSave = blocks.slice(-200);
    localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(toSave));
  } catch { /* quota exceeded, ignore */ }
}

// --- Model context window lookup ---
const MODEL_CONTEXT: Record<string, number> = {
  'claude-opus-5': 200000,
  'claude-sonnet-5': 200000,
  'claude-fable-5': 200000,
  'claude-haiku-4-5': 200000,
  'claude-opus-4': 200000,
  'claude-sonnet-4': 200000,
  'claude-3-5-sonnet': 200000,
  'claude-3-5-haiku': 200000,
  'deepseek': 1000000,
  'deepseek-v4': 1000000,
  'deepseek-v3': 128000,
  'gpt-4': 128000,
  'gpt-4o': 128000,
  'gpt-4-turbo': 128000,
  'gemini': 1048576,
};

function guessContextTokens(model: string): number {
  const lower = model.toLowerCase();
  for (const [key, tokens] of Object.entries(MODEL_CONTEXT)) {
    if (lower.includes(key)) return tokens;
  }
  return 0; // unknown
}

function formatTokens(tokens: number): string {
  if (!tokens || tokens <= 0) return '不确定';
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(0)}K`;
  return `${tokens}`;
}

// --- Icons ---
const TOOL_ICONS: Record<string, string> = {
  Read: '📖', Write: '✏️', Bash: '💻', Grep: '🔍',
  Glob: '🔎', WebFetch: '🌐', WebSearch: '🌍', Edit: '✂️',
  NotebookEdit: '📓', Task: '📋', TodoWrite: '✅',
};
function toolIcon(name: string) { return TOOL_ICONS[name] || '🔧'; }

function toolSummary(name: string, input: Record<string, any>): string {
  switch (name) {
    case 'Read': return `读取: ${input.file_path || '...'}`;
    case 'Write': return `写入: ${input.file_path || '...'}`;
    case 'Bash': return `执行: ${(input.command || '').substring(0, 80)}`;
    case 'Grep': return `搜索: ${input.pattern || '...'}`;
    case 'Glob': return `查找: ${input.pattern || '...'}`;
    case 'Edit': return `编辑: ${input.file_path || '...'}`;
    case 'WebFetch': return `访问: ${input.url || '...'}`;
    case 'WebSearch': return `搜索: ${input.query || '...'}`;
    default: return `${name} ${JSON.stringify(input).substring(0, 60)}`;
  }
}

// --- Component ---
const ChatPanel: React.FC<ChatPanelProps> = ({ projectId, projectDir }) => {
  const [blocks, setBlocks] = useState<ChatBlock[]>([]);
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [autoConfirm, setAutoConfirm] = useState(true);    // checkbox: enable auto confirm
  const [autoMode, setAutoMode] = useState<'auto' | 'manual' | 'plan'>('auto');
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());
  const [showApproveAll, setShowApproveAll] = useState(false);
  const [modelInfo, setModelInfo] = useState<{ model: string; maxTokens: number }>({ model: '', maxTokens: 0 });
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('claude_gui_sound') !== '0');
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastProjectRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);

  // @-mention file picker
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionResults, setMentionResults] = useState<string[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);
  const mentionQueryRef = useRef('');       // text after @
  const mentionStartRef = useRef(0);        // position of @ in input
  const mentionTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // Load / persist history when project changes
  useEffect(() => {
    stopIdleReminder(); // project switch aborts any pending reminder
    if (!projectId) return;

    if (lastProjectRef.current && lastProjectRef.current !== projectId) {
      saveHistory(lastProjectRef.current, blocks);
      if (currentJobId) {
        cancelledRef.current = true; // switched away → interrupted, no unread badge
        window.api.claude.cancel(currentJobId);
        setRunning(false);
        setCurrentJobId(null);
      }
    }

    const saved = loadHistory(projectId);
    setBlocks(saved.length > 0 ? saved : []);
    // Auto-expand tool_use blocks with results, and all thinking blocks
    const expanded = new Set<string>();
    for (const b of saved) {
      if ((b.kind === 'tool_use' && b.content) || b.kind === 'thinking') {
        expanded.add(b.id);
      }
    }
    setExpandedTools(expanded);
    lastProjectRef.current = projectId;
  }, [projectId]);

  // Auto-save periodically
  useEffect(() => {
    if (!projectId || blocks.length === 0) return;
    const timer = setTimeout(() => saveHistory(projectId, blocks), 2000);
    return () => clearTimeout(timer);
  }, [blocks, projectId]);

  // @-mention: search files matching query
  const doMentionSearch = useCallback(async (query: string) => {
    if (!projectDir) {
      setMentionResults([]);
      setMentionOpen(false);
      return;
    }
    try {
      const results = await window.api.file.search(projectDir, query || '', 20);
      setMentionResults(results);
      setMentionIndex(0);
      setMentionOpen(results.length > 0);
    } catch {
      setMentionResults([]);
      setMentionOpen(false);
    }
  }, [projectDir]);

  // Handle input change with @ detection
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInput(value);

    const cursor = e.target.selectionStart ?? 0;
    const beforeCursor = value.substring(0, cursor);
    const atIdx = beforeCursor.lastIndexOf('@');

    if (atIdx >= 0) {
      const charBefore = atIdx === 0 ? ' ' : (beforeCursor[atIdx - 1] || ' ');
      if (charBefore === ' ' || charBefore === '\n') {
        const query = beforeCursor.substring(atIdx + 1);
        if (query.includes(' ')) {
          setMentionOpen(false);
          return;
        }
        mentionQueryRef.current = query;
        mentionStartRef.current = atIdx;
        doMentionSearch(query);
        return;
      }
    }
    setMentionOpen(false);
  }, [doMentionSearch]);

  // Auto-resize textarea height
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newH = Math.max(90, Math.min(el.scrollHeight, 300));
    el.style.height = newH + 'px';
  }, [input]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, []);

  useEffect(() => { scrollToBottom(); }, [blocks, scrollToBottom]);

  // Toggle tool expand — default expanded for running tools, collapsed for done
  const toggleExpand = (id: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Check if Claude text asks for approval
  const checkForApprovalPrompt = useCallback((text: string) => {
    if (text.includes('Approve All') || text.includes('approve all') ||
        text.includes('Ctrl+Shift+A') || text.includes('permission dialog')) {
      setShowApproveAll(true);
    }
  }, []);

  // Listen for structured claude events
  useEffect(() => {
    const removeChunk = window.api.claude.onChunk((jobId, event) => {
      if (jobId !== currentJobId) return;

      // Capture model info from init
      if (event.type === 'init') {
        if (event.model) {
          const rawTokens = event.max_tokens || 0;
          const resolved = rawTokens > 0 ? rawTokens : guessContextTokens(event.model);
          setModelInfo({ model: event.model, maxTokens: resolved });
        }
        return;
      }

      const block: ChatBlock = {
        id: nextId(),
        role: 'assistant',
        kind: event.type || 'text',
        content: event.text || event.content || '',
        toolName: event.tool_name,
        toolInput: event.tool_input,
        toolId: event.tool_id,
        isDangerous: event.is_dangerous,
        isError: event.is_error,
        usage: event.usage,
        timestamp: Date.now(),
      };

      if (block.kind === 'text') {
        checkForApprovalPrompt(block.content);
      }

      setBlocks((prev) => {
        if (block.kind === 'thinking') {
          const last = prev[prev.length - 1];
          if (last && last.kind === 'thinking' && Date.now() - last.timestamp < 5000) {
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...last, content: (last.content || '') + (block.content || ''), timestamp: Date.now(),
            };
            return updated;
          }
        }
        if (block.kind === 'tool_result' && block.toolId) {
          const resultContent = typeof block.content === 'string' ? block.content : '(无输出)';
          const updated = prev.map((b) =>
            b.toolId === block.toolId && b.kind === 'tool_use'
              ? { ...b, content: resultContent, isError: !!block.isError }
              : b
          );
          return updated;
        }
        return [...prev, block];
      });

      // Auto-expand new tool_use AND thinking cards
      if (block.kind === 'tool_use' || block.kind === 'thinking') {
        setExpandedTools((prev) => new Set(prev).add(block.id));
      }
    });

    const removeDone = window.api.claude.onDone((jobId, exitCode) => {
      if (jobId !== currentJobId) return;
      const wasCancelled = cancelledRef.current;
      cancelledRef.current = false;
      if (!wasCancelled && soundEnabledRef.current) {
        playCompletionSound();
        // If the user walks away, keep chinning every minute until they return.
        startIdleReminder(60000);
      }
      useUiStore.getState().setRunning(projectId, false);
      if (!wasCancelled) {
        useUiStore.getState().markUnread(projectId);
      }
      setRunning(false);
      setCurrentJobId(null);
      if (exitCode !== 0) {
        setBlocks((prev) => [
          ...prev,
          { id: nextId(), role: 'system', kind: 'error', content: `进程退出: ${exitCode}`, timestamp: Date.now() },
        ]);
      }
    });

    return () => { removeChunk(); removeDone(); };
  }, [currentJobId, checkForApprovalPrompt]);

  // Effective permission mode: only use auto/plan if checkbox is checked
  const effectiveMode = autoConfirm ? autoMode : 'manual';

  // Send message
  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || !projectId || !projectDir || running) return;
    stopIdleReminder(); // user is engaged again — no further reminders

    // Append uploaded files as @-mentions (Claude Code reads these paths)
    const attachNames = attachments.map((a) => a.name);
    const mentionPart = attachments.length > 0
      ? '\n\n' + attachments.map((a) => `@${a.path.replace(/\\/g, '/')}`).join(' ')
      : '';
    const fullPrompt = text + mentionPart;
    const displayText = attachNames.length > 0
      ? text + '\n\n[附件] ' + attachNames.join(', ')
      : text;

    setShowApproveAll(false);
    setBlocks((prev) => [
      ...prev,
      { id: nextId(), role: 'user', kind: 'text', content: displayText, timestamp: Date.now() },
    ]);
    setInput('');
    setAttachments([]);
    setRunning(true);
    // DON'T reset expandedTools — keep previous tool cards expanded

    useUiStore.getState().setRunning(projectId, true);
    useUiStore.getState().clearUnread(projectId);

    const history: Array<{ role: string; content: string }> = [];
    let currentText = '';
    for (const b of blocks.slice(-20)) {
      if (b.role === 'user' && b.kind === 'text') {
        if (currentText.trim()) { history.push({ role: 'assistant', content: currentText.trim() }); currentText = ''; }
        history.push({ role: 'user', content: b.content });
      } else if (b.role === 'assistant' && b.kind === 'text') {
        currentText += (currentText ? ' ' : '') + b.content;
      }
    }
    if (currentText.trim()) history.push({ role: 'assistant', content: currentText.trim() });

    try {
      const jobId = await window.api.claude.run(
        projectId, projectDir, fullPrompt, history.slice(-6),
        effectiveMode
      );
      setCurrentJobId(jobId);
    } catch (err) {
      setRunning(false);
      useUiStore.getState().setRunning(projectId, false);
      setBlocks((prev) => [
        ...prev,
        { id: nextId(), role: 'system', kind: 'error', content: `启动失败: ${String(err)}`, timestamp: Date.now() },
      ]);
    }
  }, [input, projectId, projectDir, running, blocks, effectiveMode, attachments]);

  // Insert mention into input
  const insertMention = useCallback((filePath: string) => {
    const start = mentionStartRef.current;
    const end = start + 1 + mentionQueryRef.current.length;
    const before = input.substring(0, start);
    const after = input.substring(end);
    const newValue = before + filePath + after;
    setInput(newValue);
    setMentionOpen(false);
    // Set cursor after inserted path
    setTimeout(() => {
      if (inputRef.current) {
        const pos = start + filePath.length;
        inputRef.current.setSelectionRange(pos, pos);
        inputRef.current.focus();
      }
    }, 0);
  }, [input]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Mention navigation
    if (mentionOpen && mentionResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % mentionResults.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((prev) => (prev - 1 + mentionResults.length) % mentionResults.length);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        insertMention(mentionResults[mentionIndex]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionOpen(false);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        insertMention(mentionResults[mentionIndex]);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }, [handleSend, mentionOpen, mentionResults, mentionIndex, insertMention]);

  const handleUpload = useCallback(async () => {
    if (!projectDir) return;
    try {
      const files = await window.api.file.uploadSelected(projectDir);
      if (files.length > 0) {
        setAttachments((prev) => [...prev, ...files]);
      }
    } catch (err) {
      useUiStore.getState().showAlert(`上传失败: ${String(err)}`);
    }
  }, [projectDir]);

  const removeAttachment = useCallback((filePath: string) => {
    setAttachments((prev) => prev.filter((f) => f.path !== filePath));
  }, []);

  const handleCancel = useCallback(() => {
    if (currentJobId) {
      cancelledRef.current = true; // a manually-stopped job shouldn't chime
      stopIdleReminder();
      window.api.claude.cancel(currentJobId);
      setRunning(false);
      setCurrentJobId(null);
    }
  }, [currentJobId]);

  const handleApproveAll = useCallback(() => {
    setShowApproveAll(false);
  }, []);

  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearHistory = useCallback(() => {
    setBlocks([]);
    if (projectId) saveHistory(projectId, []);
    setConfirmClear(false);
  }, [projectId]);

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

  // Copy one chat utterance's content to the clipboard (via main process so it
  // works regardless of renderer focus/secure-context rules).
  const copyMessage = useCallback(async (id: string, text: string) => {
    try {
      await window.api.app.writeClipboard(text);
      setCopiedId(id);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    } catch {
      useUiStore.getState().showAlert('复制失败: 剪贴板不可用');
    }
  }, []);

  const renderCopyButton = (id: string, text: string) => (
    <button
      className={`msg-copy-btn ${copiedId === id ? 'copied' : ''}`}
      onClick={() => copyMessage(id, text)}
      title="复制到剪贴板"
    >
      {copiedId === id ? '✓ 已复制' : '📋 复制'}
    </button>
  );

  // Stop any pending task-reminder chime and timers when the panel unmounts.
  useEffect(() => () => {
    stopIdleReminder();
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  const ready = !!projectId && !!projectDir;

  // --- Render a block ---
  const renderBlock = (block: ChatBlock) => {
    const time = formatTime(block.timestamp);

    if (block.kind === 'error') {
      return (
        <div key={block.id} className="chat-message system">
          <div className="chat-message-content">⚠️ {block.content}</div>
        </div>
      );
    }

    if (block.role === 'user') {
      return (
        <div key={block.id} className="chat-message user">
          <div className="chat-message-header">
            <span className="chat-message-role">👤 你</span>
            <span className="chat-message-meta">
              <span className="chat-message-time">{time}</span>
              {renderCopyButton(block.id, block.content)}
            </span>
          </div>
          <div className="chat-message-content">{block.content}</div>
        </div>
      );
    }

    // Thinking
    if (block.kind === 'thinking') {
      return (
        <div key={block.id} className="tool-card thinking-card">
          <div className="tool-card-header" onClick={() => toggleExpand(block.id)}>
            <span className="tool-card-icon">💭</span>
            <span className="tool-card-label">思考中...</span>
            <span className="tool-card-toggle">{expandedTools.has(block.id) ? '▾' : '▸'}</span>
          </div>
          {expandedTools.has(block.id) && (
            <div className="tool-card-body thinking-body">{block.content}</div>
          )}
        </div>
      );
    }

    // Tool use
    if (block.kind === 'tool_use') {
      const hasResult = !!block.content;
      const isExpanded = expandedTools.has(block.id);
      return (
        <div key={block.id} className={`tool-card ${block.isDangerous ? 'dangerous' : ''} ${hasResult && !block.isError ? 'done' : ''}`}>
          <div className="tool-card-header" onClick={() => toggleExpand(block.id)}>
            <span className="tool-card-icon">{toolIcon(block.toolName || '')}</span>
            <span className="tool-card-label">
              {block.toolName && toolSummary(block.toolName, block.toolInput || {})}
            </span>
            {block.isDangerous && <span className="tool-card-badge danger">危险</span>}
            {hasResult && !block.isError && <span className="tool-card-badge success">完成</span>}
            {block.isError && <span className="tool-card-badge error">错误</span>}
            {!hasResult && <span className="tool-card-spinner" />}
            <span className="tool-card-toggle">{isExpanded ? '▾' : '▸'}</span>
          </div>
          {isExpanded && (
            <div className="tool-card-body">
              <div className="tool-detail">
                <strong>参数:</strong>
                <pre>{JSON.stringify(block.toolInput, null, 2)}</pre>
              </div>
              {hasResult && (
                <div className="tool-detail">
                  <strong>结果:</strong>
                  <pre>{block.content}</pre>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // Result card
    if (block.kind === 'result') {
      return (
        <div key={block.id} className="tool-card result-card">
          <div className="tool-card-header">
            <span className="tool-card-icon">✅</span>
            <span className="tool-card-label">完成</span>
            {block.usage && (
              <span className="tool-card-meta">
                {(block.usage.input_tokens || 0).toLocaleString()} tokens
              </span>
            )}
          </div>
        </div>
      );
    }

    // Text
    if (block.kind === 'text') {
      const textContent = (block.content || '').trim();
      if (!textContent) return null;
      return (
        <div key={block.id} className="chat-message assistant">
          <div className="chat-message-header">
            <span className="chat-message-role">🤖 Claude</span>
            <span className="chat-message-meta">
              <span className="chat-message-time">{time}</span>
              {renderCopyButton(block.id, textContent)}
            </span>
          </div>
          <div className="chat-message-content">
            {textContent.split('\n').map((line, i) => (
              <div key={i}>{line || ' '}</div>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  const contextTokens = modelInfo.maxTokens || guessContextTokens(modelInfo.model);

  return (
    <div className="chat-panel">
      {/* Approve All banner */}
      {showApproveAll && (
        <div className="approve-all-banner">
          <span className="approve-all-icon">⚠️</span>
          <span>Claude 请求批量写入文件</span>
          <button className="btn btn-primary btn-sm" onClick={handleApproveAll}>
            ✅ 全部批准
          </button>
          <button className="btn btn-sm btn-secondary" onClick={() => setShowApproveAll(false)}>
            忽略
          </button>
        </div>
      )}

      {/* Model info badge */}
      {modelInfo.model && (
        <div className="model-info-bar">
          <span className="model-badge">
            🧠 {modelInfo.model}
          </span>
          <span className="model-context-badge">
            📐 {formatTokens(contextTokens)} tokens
          </span>
        </div>
      )}

      {/* Messages */}
      <div className="chat-messages">
        {blocks.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-icon">
              <ClaudeLogo size={56} />
            </div>
            <h3>Claude Chat</h3>
            <p>在下方输入消息，直接与 Claude 对话</p>
            <p className="chat-hint">Claude 自动读取/编辑项目文件、执行命令</p>
          </div>
        ) : (
          blocks.map(renderBlock)
        )}
        {running && !blocks.some((b) => b.kind === 'thinking' && Date.now() - b.timestamp < 30000) && (
          <div className="tool-card thinking-card running">
            <div className="tool-card-header">
              <span className="tool-card-icon">💭</span>
              <span className="tool-card-label">思考中...</span>
              <span className="tool-card-spinner" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="chat-input-area">
        <div className="chat-input-options">
          <button
            className="btn btn-xs btn-secondary"
            onClick={handleUpload}
            title="上传附件（图片/文件，可多选）"
            disabled={!ready || running}
          >
            📎
          </button>
          <label className="confirm-toggle" title="自动确认交互">
            <input
              type="checkbox"
              checked={autoConfirm}
              onChange={(e) => setAutoConfirm(e.target.checked)}
            />
            <span className={`confirm-toggle-label ${autoConfirm ? 'active' : ''}`}>🤖 自动确认</span>
          </label>
          {autoConfirm && (
            <select
              className="auto-mode-select"
              value={autoMode}
              onChange={(e) => setAutoMode(e.target.value as 'auto' | 'manual' | 'plan')}
            >
              <option value="auto">✅ Yes, and use auto mode</option>
              <option value="manual">👀 Yes, manually approve edits</option>
              <option value="plan">💬 Tell Claude what to change</option>
            </select>
          )}
          <div style={{ flex: 1 }} />
          {running && (
            <button className="btn btn-danger btn-xs" onClick={handleCancel}>⏹ 停止</button>
          )}
          {blocks.length > 0 && (
            <button className="btn btn-xs btn-secondary" onClick={() => setConfirmClear(true)}>
              🗑️ 清除记录
            </button>
          )}
          <label className="confirm-toggle" title="任务完成时播放提示音">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => {
                const on = e.target.checked;
                setSoundEnabled(on);
                localStorage.setItem('claude_gui_sound', on ? '1' : '0');
                if (on) {
                  // Preview so the user learns the chime while enabling it.
                  playCompletionSound();
                } else {
                  stopIdleReminder();
                }
              }}
            />
            <span className={`confirm-toggle-label ${soundEnabled ? 'active' : ''}`}>🔔 提示音</span>
          </label>
        </div>
        {attachments.length > 0 && (
          <div className="attachment-bar">
            <span className="attachment-bar-title">📎 已选择附件：</span>
            {attachments.map((a) => (
              <div key={a.path} className="attachment-chip" title={a.path}>
                <span className="attachment-icon">
                  {/\.(png|jpe?g|gif|bmp|webp|svg|ico)$/i.test(a.name) ? '🖼️' : '📄'}
                </span>
                <span className="attachment-name">{a.name}</span>
                <button
                  className="attachment-remove"
                  onClick={() => removeAttachment(a.path)}
                  title="移除"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="chat-input-row">
          <div className="chat-input-wrap">
            <textarea
              ref={inputRef}
              className="chat-input"
              placeholder={ready ? '输入消息... (Enter 发送, Shift+Enter 换行, @ 定位文件)' : '请先选择项目'}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              rows={3}
              disabled={!ready || running}
            />
            {mentionOpen && mentionResults.length > 0 && (
              <div className="mention-dropdown">
                <div className="mention-header">📁 选择文件 (↑↓ 导航, Enter/Tab 选择, Esc 关闭)</div>
                {mentionResults.map((file, i) => (
                  <div
                    key={file}
                    className={`mention-item ${i === mentionIndex ? 'active' : ''}`}
                    onMouseDown={(e) => { e.preventDefault(); insertMention(file); }}
                    onMouseEnter={() => setMentionIndex(i)}
                  >
                    <span className="mention-icon">{file.endsWith('/') ? '📁' : '📄'}</span>
                    <span className="mention-path">{file}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {confirmClear && (
        <ConfirmDialog
          title="清除聊天记录"
          message="确定清除当前项目的聊天记录？"
          confirmText="清除"
          danger
          onConfirm={handleClearHistory}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
};

export default ChatPanel;
