import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useFileStore } from '../../stores/fileStore';
import { useUiStore } from '../../stores/uiStore';
import type { FileEntry } from '../../types';

interface FileExplorerProps {
  directory: string;
  onFileSelect: (filePath: string) => void;
  onRefresh: () => void;
}

interface TreeNodeProps {
  entry: FileEntry;
  depth: number;
  onFileSelect: (filePath: string) => void;
  onNodeContextMenu: (e: React.MouseEvent, entry: FileEntry) => void;
  activeFilePath: string | null;
}

const TreeNode: React.FC<TreeNodeProps> = ({ entry, depth, onFileSelect, onNodeContextMenu, activeFilePath }) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const [children, setChildren] = useState<FileEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const handleToggle = useCallback(async () => {
    if (entry.type !== 'directory') return;
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!children) {
      setLoading(true);
      try {
        const result = await window.api.file.list(entry.path);
        setChildren(result);
      } catch (err) {
        console.error('Failed to load directory:', err);
      } finally {
        setLoading(false);
      }
    }
  }, [entry, expanded, children]);

  const getIcon = () => {
    if (entry.type === 'directory') {
      return expanded ? '📂' : '📁';
    }
    const ext = entry.extension;
    const iconMap: Record<string, string> = {
      '.ts': '🔷', '.tsx': '⚛️', '.js': '🟨', '.jsx': '⚛️',
      '.css': '🎨', '.scss': '🎨', '.less': '🎨',
      '.html': '🌐', '.htm': '🌐', '.xml': '📋',
      '.json': '📋', '.yaml': '📋', '.yml': '📋',
      '.md': '📝', '.txt': '📄',
      '.py': '🐍', '.rb': '💎', '.go': '🔵', '.rs': '🦀',
      '.java': '☕', '.kt': '💜', '.swift': '🍊',
      '.c': '⚙️', '.cpp': '⚙️', '.h': '⚙️',
      '.sh': '💻', '.bash': '💻', '.ps1': '💻',
      '.sql': '🗄️', '.gitignore': '🔧',
      '.png': '🖼️', '.jpg': '🖼️', '.svg': '🖼️',
    };
    return iconMap[ext] || '📄';
  };

  const isActive = activeFilePath === entry.path;

  return (
    <div className="tree-node">
      <div
        className={`tree-node-content ${isActive ? 'active' : ''}`}
        style={{ paddingLeft: depth * 16 + 8 }}
        onClick={() => {
          if (entry.type === 'directory') {
            handleToggle();
          } else {
            onFileSelect(entry.path);
          }
        }}
        onContextMenu={(e) => onNodeContextMenu(e, entry)}
      >
        <span className="tree-node-icon">
          {entry.type === 'directory' && (
            <span className="tree-toggle">{expanded ? '▾' : '▸'}</span>
          )}
          {getIcon()}
        </span>
        <span className="tree-node-name">{entry.name}</span>
      </div>
      {entry.type === 'directory' && expanded && (
        <div className="tree-children">
          {loading ? (
            <div className="tree-loading" style={{ paddingLeft: (depth + 1) * 16 + 8 }}>
              加载中...
            </div>
          ) : children && children.length > 0 ? (
            children.map((child) => (
              <TreeNode
                key={child.path}
                entry={child}
                depth={depth + 1}
                onFileSelect={onFileSelect}
                onNodeContextMenu={onNodeContextMenu}
                activeFilePath={activeFilePath}
              />
            ))
          ) : (
            <div className="tree-empty" style={{ paddingLeft: (depth + 1) * 16 + 8 }}>
              空目录
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const FileExplorer: React.FC<FileExplorerProps> = ({ onFileSelect, onRefresh }) => {
  const { entries, loading, error, activeFilePath, currentDir } = useFileStore();
  const [creating, setCreating] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    path: string;
    isDir: boolean;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleNodeContextMenu = useCallback(
    (e: React.MouseEvent, entry: FileEntry) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, path: entry.path, isDir: entry.type === 'directory' });
    },
    []
  );

  // Focus the input when creating mode activates
  useEffect(() => {
    if (creating && inputRef.current) {
      inputRef.current.focus();
    }
  }, [creating]);

  const startCreate = useCallback(() => {
    setCreating(true);
    setNewFileName('');
  }, []);

  const cancelCreate = useCallback(() => {
    setCreating(false);
    setNewFileName('');
  }, []);

  const confirmCreate = useCallback(async () => {
    const name = newFileName.trim();
    if (!name || !currentDir) return;

    // Build path: currentDir + filename
    const sep = currentDir.endsWith('/') || currentDir.endsWith('\\') ? '' : '\\';
    const filePath = currentDir + sep + name;

    try {
      const exists = await window.api.file.exists(filePath);
      if (exists) {
        useUiStore.getState().showAlert(`文件 "${name}" 已存在`);
        return;
      }
      const ok = await window.api.file.write(filePath, '');
      if (ok) {
        setCreating(false);
        setNewFileName('');
        onRefresh();
        onFileSelect(filePath);
      } else {
        useUiStore.getState().showAlert('创建文件失败');
      }
    } catch (err) {
      useUiStore.getState().showAlert(`创建文件失败: ${String(err)}`);
    }
  }, [newFileName, currentDir, onRefresh, onFileSelect]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmCreate();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelCreate();
    }
  }, [confirmCreate, cancelCreate]);

  return (
    <div className="file-explorer">
      <div className="panel-header">
        <h3>📂 文件浏览</h3>
        <div className="panel-header-actions">
          <button
            className="btn btn-sm btn-add-file"
            onClick={startCreate}
            title="新建文件"
            disabled={creating}
          >
            ➕
          </button>
          <button
            className="btn btn-sm btn-secondary"
            onClick={onRefresh}
            title="刷新"
          >
            🔄
          </button>
        </div>
      </div>

      {/* Inline new-file input */}
      {creating && (
        <div className="new-file-bar">
          <input
            ref={inputRef}
            className="new-file-input"
            type="text"
            placeholder="输入文件名 (e.g. app.tsx)..."
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              // Cancel on blur if empty
              if (!newFileName.trim()) cancelCreate();
            }}
          />
          <button className="btn btn-sm btn-primary" onMouseDown={confirmCreate} title="确定">
            ✓
          </button>
          <button className="btn btn-sm btn-secondary" onMouseDown={cancelCreate} title="取消">
            ✕
          </button>
        </div>
      )}

      <div className="file-tree">
        {loading && entries.length === 0 ? (
          <div className="empty-state">加载中...</div>
        ) : error ? (
          <div className="empty-state error">{error}</div>
        ) : entries.length === 0 ? (
          <div className="empty-state">
            <p>暂无文件</p>
          </div>
        ) : (
          entries.map((entry) => (
            <TreeNode
              key={entry.path}
              entry={entry}
              depth={0}
              onFileSelect={onFileSelect}
              onNodeContextMenu={handleNodeContextMenu}
              activeFilePath={activeFilePath}
            />
          ))
        )}
      </div>

      {contextMenu && (
        <>
          <div
            className="context-menu-overlay"
            onClick={() => setContextMenu(null)}
          />
          <div
            className="context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              className="context-menu-item"
              onClick={() => {
                const p = contextMenu.path;
                setContextMenu(null);
                if (contextMenu.isDir) {
                  window.api.file.openExternal(p);
                } else {
                  window.api.file.showInFolder(p);
                }
              }}
            >
              📂 打开所在目录
            </button>
            {!contextMenu.isDir && (
              <button
                className="context-menu-item"
                onClick={() => {
                  const p = contextMenu.path;
                  setContextMenu(null);
                  window.api.file.openExternal(p);
                }}
              >
                💻 打开文件
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default FileExplorer;
