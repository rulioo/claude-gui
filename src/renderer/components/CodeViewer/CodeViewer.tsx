import React, { useState, useCallback, useEffect } from 'react';
import { useFileStore } from '../../stores/fileStore';

interface TabMenuState {
  x: number;
  y: number;
  filePath: string;
}

const LANGUAGE_MAP: Record<string, string> = {
  '.ts': 'typescript', '.tsx': 'typescript',
  '.js': 'javascript', '.jsx': 'javascript',
  '.css': 'css', '.scss': 'scss',
  '.html': 'html', '.xml': 'xml',
  '.json': 'json', '.yaml': 'yaml', '.yml': 'yaml',
  '.md': 'markdown', '.txt': 'plaintext',
  '.py': 'python', '.rb': 'ruby', '.go': 'go',
  '.rs': 'rust', '.java': 'java',
  '.c': 'c', '.cpp': 'cpp', '.h': 'c',
  '.sh': 'bash', '.sql': 'sql',
};

const KEYWORDS = [
  'function', 'const', 'let', 'var', 'class', 'extends',
  'return', 'if', 'else', 'for', 'while', 'do', 'switch',
  'case', 'break', 'continue', 'new', 'this', 'super',
  'import', 'export', 'from', 'default', 'async', 'await',
  'try', 'catch', 'throw', 'finally', 'typeof', 'instanceof',
  'interface', 'type', 'enum', 'implements', 'abstract',
  'public', 'private', 'protected', 'static', 'readonly',
  'true', 'false', 'null', 'undefined', 'void',
];

const KEYWORD_PATTERN = new RegExp(`\\b(${KEYWORDS.join('|')})\\b`, 'g');

const highlightLine = (rawLine: string): string => {
  let line = rawLine
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  line = line.replace(KEYWORD_PATTERN, '<span class="syn-keyword">$1</span>');

  line = line.replace(
    /(&quot;.*?&quot;|&#39;.*?&#39;|"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^"\\]|\\.)*`)/g,
    '<span class="syn-string">$1</span>'
  );

  line = line.replace(
    /(\/\/.*$|\/\*[\s\S]*?\*\/)/g,
    '<span class="syn-comment">$1</span>'
  );

  line = line.replace(/\b(\d+\.?\d*)\b/g, '<span class="syn-number">$1</span>');

  line = line.replace(
    /(&lt;\/?\w+[\s\S]*?\/?&gt;)/g,
    '<span class="syn-tag">$1</span>'
  );

  return line;
};

const CodeViewer: React.FC = () => {
  const {
    openFiles, activeFilePath, currentFile, setActiveFile,
    closeFile, closeAll, closeOthers, closeLeft, closeRight,
    saveFile, dirtyFiles, markDirty, markClean, openFileProjects,
  } = useFileStore();
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [tabMenu, setTabMenu] = useState<TabMenuState | null>(null);

  const activeFile = openFiles.find((f) => f.path === activeFilePath) || null;

  useEffect(() => {
    if (activeFile) {
      setEditContent(activeFile.content);
      setEditingFile(null);
    }
  }, [activeFilePath]);

  const handleStartEdit = useCallback(() => {
    if (!activeFile) return;
    setEditingFile(activeFile.path);
    setEditContent(activeFile.content);
  }, [activeFile]);

  const handleSave = useCallback(async () => {
    if (!editingFile) return;
    const success = await saveFile(editingFile, editContent);
    if (success) {
      setEditingFile(null);
      markClean(editingFile);
    }
  }, [editingFile, editContent, saveFile, markClean]);

  const handleCancelEdit = useCallback(() => {
    setEditingFile(null);
    if (activeFile) {
      setEditContent(activeFile.content);
      markClean(activeFile.path);
    }
  }, [activeFile, markClean]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
      if (e.key === 'Escape' && editingFile) {
        handleCancelEdit();
      }
    },
    [handleSave, handleCancelEdit, editingFile]
  );

  // Close the tab context menu on outside click / Escape.
  // NOTE: no window 'contextmenu' listener here — otherwise right-clicking
  // another tab would instantly close the menu instead of moving it there.
  useEffect(() => {
    if (!tabMenu) return;
    const close = () => setTabMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setTabMenu(null); };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [tabMenu]);

  const getLanguage = (extension: string): string => {
    return LANGUAGE_MAP[extension] || 'plaintext';
  };

  const getFileName = (filePath: string): string => {
    const parts = filePath.replace(/\\/g, '/').split('/');
    return parts[parts.length - 1] || filePath;
  };

  const formatDate = (iso?: string): string => {
    if (!iso) return '未知';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '未知';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const renderCodeLines = () => {
    const lines = activeFile.content.split('\n');
    return lines.map((line, i) => (
      <div className="code-line" key={i}>
        <span className="code-ln">{i + 1}</span>
        <code
          className="code-line-text"
          dangerouslySetInnerHTML={{ __html: highlightLine(line) || '&nbsp;' }}
        />
      </div>
    ));
  };

  if (!activeFile && openFiles.length === 0) {
    return (
      <div className="code-viewer">
        <div className="code-empty">
          <div className="empty-icon">📝</div>
          <h3>代码查看器</h3>
          <p>从文件浏览器中选择一个文件查看</p>
        </div>
      </div>
    );
  }

  return (
    <div className="code-viewer">
      {/* File tabs */}
      <div className="code-tabs">
        {openFiles.map((file) => {
          const isDirty = dirtyFiles.has(file.path);
          const project = openFileProjects[file.path];
          return (
            <div
              key={file.path}
              className={`code-tab ${file.path === activeFilePath ? 'active' : ''}`}
              onClick={() => setActiveFile(file.path)}
              onContextMenu={(e) => {
                e.preventDefault();
                setTabMenu({ x: e.clientX, y: e.clientY, filePath: file.path });
              }}
            >
              <span className={`tab-name ${isDirty ? 'tab-dirty' : ''}`}>
                {isDirty && <span className="dirty-star">●</span>}
                {getFileName(file.path)}
                {project && <span className="tab-project"> · {project}</span>}
              </span>
              <button
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  closeFile(file.path);
                }}
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>

      {/* Tab context menu */}
      {tabMenu && (
        <div
          className="tab-context-menu"
          style={{ left: tabMenu.x, top: tabMenu.y }}
        >
          <div className="tab-context-title">{getFileName(tabMenu.filePath)}</div>
          <div
            className="tab-context-item"
            onClick={() => { closeFile(tabMenu.filePath); setTabMenu(null); }}
          >
            <span className="tab-context-icon">✕</span> 关闭
          </div>
          <div
            className="tab-context-item"
            onClick={() => { closeAll(); setTabMenu(null); }}
          >
            <span className="tab-context-icon">🗑️</span> 全部关闭
          </div>
          <div
            className="tab-context-item"
            onClick={() => { closeOthers(tabMenu.filePath); setTabMenu(null); }}
          >
            <span className="tab-context-icon">🙈</span> 关闭其他
          </div>
          <div
            className="tab-context-item"
            onClick={() => { closeLeft(tabMenu.filePath); setTabMenu(null); }}
          >
            <span className="tab-context-icon">◀</span> 关闭左侧
          </div>
          <div
            className="tab-context-item"
            onClick={() => { closeRight(tabMenu.filePath); setTabMenu(null); }}
          >
            <span className="tab-context-icon">▶</span> 关闭右侧
          </div>
        </div>
      )}

      {/* Editor / Viewer */}
      <div className="code-content" onKeyDown={handleKeyDown}>
        {activeFile ? (
          <>
            <div className="code-toolbar">
              <span
                className="code-file-info"
                title={
                  `路径: ${activeFile.path}\n` +
                  `创建: ${formatDate(activeFile.createdAt)}\n` +
                  `更新: ${formatDate(activeFile.modifiedAt)}\n` +
                  `编码: ${activeFile.encoding || '未知'}\n` +
                  `大小: ${activeFile.size ?? 0} B`
                }
              >
                {getFileName(activeFile.path)} ({getLanguage(activeFile.extension)})
                {dirtyFiles.has(activeFile.path) && (
                  <span className="unsaved-badge"> 未保存</span>
                )}
                {!activeFile.isBinary && activeFile.encoding && (
                  <span className="file-meta"> · {activeFile.encoding}</span>
                )}
                {!activeFile.isBinary && activeFile.lineCount ? (
                  <span className="file-meta"> · {activeFile.lineCount} 行</span>
                ) : null}
                {activeFile.size ? (
                  <span className="file-meta"> · {(activeFile.size / 1024).toFixed(1)} KB</span>
                ) : null}
              </span>
              <div className="code-actions">
                {editingFile === activeFile.path ? (
                  <>
                    <button className="btn btn-sm btn-primary" onClick={handleSave}>
                      💾 保存 (Ctrl+S)
                    </button>
                    <button className="btn btn-sm btn-secondary" onClick={handleCancelEdit}>
                      取消
                    </button>
                  </>
                ) : (
                  <button className="btn btn-sm btn-secondary" onClick={handleStartEdit}>
                    ✏️ 编辑
                  </button>
                )}
              </div>
            </div>

            {editingFile === activeFile.path ? (
              <textarea
                className="code-editor"
                value={editContent}
                onChange={(e) => {
                  setEditContent(e.target.value);
                  markDirty(activeFile.path);
                }}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                autoFocus
              />
            ) : (
              <div className="code-display">
                {renderCodeLines()}
              </div>
            )}
          </>
        ) : (
          <div className="code-empty">
            <p>从上方标签选择一个文件</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CodeViewer;
