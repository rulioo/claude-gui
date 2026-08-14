import React, { useEffect, useState } from 'react';

type ActiveTab = 'chat' | 'terminal' | 'code';

interface ToolbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onToggleProjectPanel: () => void;
  onToggleFileExplorer: () => void;
  showProjectPanel: boolean;
  showFileExplorer: boolean;
  currentProjectName?: string;
}

const Toolbar: React.FC<ToolbarProps> = ({
  onToggleProjectPanel,
  onToggleFileExplorer,
  showProjectPanel,
  showFileExplorer,
  currentProjectName,
}) => {
  const [version, setVersion] = useState('');
  const [fontScale, setFontScale] = useState(() => {
    const saved = parseFloat(localStorage.getItem('claude_gui_font_scale') || '');
    return isNaN(saved) ? 1 : Math.min(1.4, Math.max(0.8, saved));
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('claude_gui_theme') === 'light' ? 'light' : 'dark'
  );

  useEffect(() => {
    window.api.app.getVersion().then(setVersion);
  }, []);

  // Apply native page zoom (scales the whole renderer, incl. the toolbar)
  useEffect(() => {
    window.api.app.setZoomFactor(fontScale);
    localStorage.setItem('claude_gui_font_scale', String(fontScale));
  }, [fontScale]);

  // Apply color theme to the root element (CSS vars switch accordingly)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('claude_gui_theme', theme);
  }, [theme]);

  const zoomOut = () => setFontScale((s) => Math.max(0.8, +(s - 0.1).toFixed(1)));
  const zoomIn = () => setFontScale((s) => Math.min(1.4, +(s + 0.1).toFixed(1)));
  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <button
          className={`toolbar-btn ${showProjectPanel ? 'active' : ''}`}
          onClick={onToggleProjectPanel}
          title={showProjectPanel ? '隐藏项目列表' : '显示项目列表'}
        >
          📁 {showProjectPanel ? (
            '项目'
          ) : (
            <span className="toolbar-project-name">{currentProjectName || '选择项目'}</span>
          )}
        </button>
        <button
          className={`toolbar-btn ${showFileExplorer ? 'active' : ''}`}
          onClick={onToggleFileExplorer}
          title="切换文件浏览器"
        >
          📂 文件
        </button>
      </div>

      <div className="toolbar-center">
        <span className="toolbar-title">Claude GUI</span>
      </div>

      <div className="toolbar-right">
        <div className="toolbar-font-controls" title="界面字体缩放">
          <button className="toolbar-btn" onClick={zoomOut} title="缩小字体">A−</button>
          <span className="toolbar-font-value">{Math.round(fontScale * 100)}%</span>
          <button className="toolbar-btn" onClick={zoomIn} title="放大字体">A+</button>
          <button className="toolbar-btn" onClick={() => setFontScale(1)} title="重置为 100%">⟲</button>
        </div>
        <button
          className={`toolbar-btn ${theme === 'light' ? 'active' : ''}`}
          onClick={toggleTheme}
          title={theme === 'dark' ? '切换到浅色配色' : '切换到深色配色'}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <span className="toolbar-version">v{version || '0.0.1'}</span>
      </div>
    </div>
  );
};

export default Toolbar;
