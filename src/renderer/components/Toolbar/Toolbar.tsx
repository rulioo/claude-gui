import React, { useEffect, useState } from 'react';

type ActiveTab = 'chat' | 'terminal' | 'code';

interface ToolbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onToggleProjectPanel: () => void;
  onToggleFileExplorer: () => void;
  showProjectPanel: boolean;
  showFileExplorer: boolean;
}

const Toolbar: React.FC<ToolbarProps> = ({
  onToggleProjectPanel,
  onToggleFileExplorer,
  showProjectPanel,
  showFileExplorer,
}) => {
  const [version, setVersion] = useState('');
  const [fontScale, setFontScale] = useState(() => {
    const saved = parseFloat(localStorage.getItem('claude_gui_font_scale') || '');
    return isNaN(saved) ? 1 : Math.min(1.4, Math.max(0.8, saved));
  });

  useEffect(() => {
    window.api.app.getVersion().then(setVersion);
  }, []);

  // Apply UI zoom (scale the whole interface, layout reflows)
  useEffect(() => {
    (document.documentElement.style as any).zoom = String(fontScale);
    localStorage.setItem('claude_gui_font_scale', String(fontScale));
  }, [fontScale]);

  const zoomOut = () => setFontScale((s) => Math.max(0.8, +(s - 0.1).toFixed(1)));
  const zoomIn = () => setFontScale((s) => Math.min(1.4, +(s + 0.1).toFixed(1)));

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <button
          className={`toolbar-btn ${showProjectPanel ? 'active' : ''}`}
          onClick={onToggleProjectPanel}
          title="切换项目面板"
        >
          📁 项目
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
          <button
            className="toolbar-font-value"
            onClick={() => setFontScale(1)}
            title={`当前 ${Math.round(fontScale * 100)}%，点击重置为 100%`}
          >
            {Math.round(fontScale * 100)}%
          </button>
          <button className="toolbar-btn" onClick={zoomIn} title="放大字体">A+</button>
        </div>
        <span className="toolbar-version">v{version || '0.0.1'}</span>
      </div>
    </div>
  );
};

export default Toolbar;
