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

  useEffect(() => {
    window.api.app.getVersion().then(setVersion);
  }, []);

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
        <span className="toolbar-version">v{version || '0.0.1'}</span>
      </div>
    </div>
  );
};

export default Toolbar;
