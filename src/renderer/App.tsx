import React, { useEffect, useCallback, useState, useRef } from 'react';
import { useProjectStore } from './stores/projectStore';
import { useFileStore } from './stores/fileStore';
import Toolbar from './components/Toolbar/Toolbar';
import ProjectPanel from './components/ProjectPanel/ProjectPanel';
import FileExplorer from './components/FileExplorer/FileExplorer';
import TerminalPanel from './components/TerminalPanel/TerminalPanel';
import CodeViewer from './components/CodeViewer/CodeViewer';
import ChatPanel from './components/ChatPanel/ChatPanel';
import ImageViewer from './components/ImageViewer/ImageViewer';
import ConfirmDialog from './components/ConfirmDialog/ConfirmDialog';
import ThemedAlert from './components/ConfirmDialog/ThemedAlert';
import ClaudeLogo from './components/ClaudeLogo';
import { useUiStore } from './stores/uiStore';
import { installActivityTracking } from './utils/activity';
import { isImageFile } from './types';

type ActiveTab = 'chat' | 'terminal' | 'code' | 'image';

const MIN_PANEL = 180;
const MAX_PANEL = 500;

const App: React.FC = () => {
  const { currentProject, loadProjects, projects } = useProjectStore();
  const { loadDirectory, currentDir } = useFileStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [showProjectPanel, setShowProjectPanel] = useState(true);
  const [showFileExplorer, setShowFileExplorer] = useState(true);

  // Panel widths
  const [projectPanelWidth, setProjectPanelWidth] = useState(280);
  const [filePanelWidth, setFilePanelWidth] = useState(260);

  // Drag state
  const dragging = useRef<'project' | 'file' | null>(null);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);

  useEffect(() => {
    loadProjects();
  }, []);

  // Track user interaction app-wide so task-completion reminders can tell when
  // the user has come back to the program.
  useEffect(() => {
    installActivityTracking();
  }, []);

  // Surface unexpected runtime errors as a themed dialog instead of a silent
  // white screen, so problems are visible and reportable.
  useEffect(() => {
    let lastShown = 0;
    const report = (text: string) => {
      const now = Date.now();
      if (now - lastShown > 4000) {
        lastShown = now;
        useUiStore.getState().showAlert(`发生错误: ${text}`);
      }
    };
    const onError = (e: ErrorEvent) => report(e.message || '未知错误');
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      report(r && r.message ? r.message : String(r));
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    if (currentProject) {
      loadDirectory(currentProject.directory);
    }
  }, [currentProject?.id]);

  // Mouse drag handlers
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const dx = e.clientX - dragStartX.current;
      let newWidth = dragStartWidth.current + dx;
      newWidth = Math.max(MIN_PANEL, Math.min(MAX_PANEL, newWidth));

      if (dragging.current === 'project') {
        setProjectPanelWidth(newWidth);
      } else if (dragging.current === 'file') {
        setFilePanelWidth(newWidth);
      }
    };

    const onMouseUp = () => {
      dragging.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const startDrag = useCallback((which: 'project' | 'file', e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = which;
    dragStartX.current = e.clientX;
    dragStartWidth.current = which === 'project' ? projectPanelWidth : filePanelWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [projectPanelWidth, filePanelWidth]);

  const [pendingSwitch, setPendingSwitch] = useState<typeof projects[0] | null>(null);

  const commitProject = useCallback((project: typeof projects[0]) => {
    useUiStore.getState().clearUnread(project.id);
    useProjectStore.getState().setCurrentProject(project);
    useFileStore.getState().loadDirectory(project.directory);
  }, []);

  const handleProjectSelect = useCallback((project: typeof projects[0]) => {
    const ui = useUiStore.getState();
    const current = useProjectStore.getState().currentProject;

    // Only one project runs at a time: warn before leaving a project with an
    // in-flight Claude job (switching cancels that job) via a themed dialog.
    if (ui.runningProjectId && current && current.id !== project.id) {
      setPendingSwitch(project);
      return;
    }
    commitProject(project);
  }, [commitProject]);

  const handleFileSelect = useCallback((filePath: string) => {
    const ext = (filePath.split('.').pop() || '').toLowerCase();
    const projectName = currentProject?.name;
    if (isImageFile('.' + ext)) {
      useFileStore.getState().openImage(filePath);
      setActiveTab('image');
    } else {
      useFileStore.getState().openFile(filePath, projectName);
      setActiveTab('code');
    }
  }, [currentProject?.name]);

  return (
    <div className="app-container">
      <Toolbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onToggleProjectPanel={() => setShowProjectPanel(!showProjectPanel)}
        onToggleFileExplorer={() => setShowFileExplorer(!showFileExplorer)}
        showProjectPanel={showProjectPanel}
        showFileExplorer={showFileExplorer}
        currentProjectName={currentProject?.name}
      />
      <div className="app-body">
        {showProjectPanel && (
          <>
            <div className="panel sidebar-panel" style={{ width: projectPanelWidth, minWidth: projectPanelWidth, maxWidth: projectPanelWidth }}>
              <ProjectPanel
                projects={projects}
                currentProject={currentProject}
                onProjectSelect={handleProjectSelect}
              />
            </div>
            <div
              className="panel-resize-handle"
              onMouseDown={(e) => startDrag('project', e)}
            />
          </>
        )}

        <div className="panel main-content">
          <div className="main-content-inner">
            {showFileExplorer && currentProject && (
              <>
                <div className="panel file-explorer-panel" style={{ width: filePanelWidth, minWidth: filePanelWidth, maxWidth: filePanelWidth }}>
                  <FileExplorer
                    directory={currentDir}
                    onFileSelect={handleFileSelect}
                    onRefresh={() => useFileStore.getState().refresh()}
                  />
                </div>
                <div
                  className="panel-resize-handle"
                  onMouseDown={(e) => startDrag('file', e)}
                />
              </>
            )}

            <div className="panel content-panel">
              {!currentProject ? (
                <div className="welcome-screen">
                  <div className="welcome-icon claude-icon">
                    <ClaudeLogo />
                  </div>
                  <h1>Claude GUI</h1>
                  <p>通过图形界面使用 Claude Code 进行应用开发</p>
                  <div className="welcome-features">
                    <div className="feature-item">
                      <span className="feature-icon">💬</span>
                      <span>会话式聊天 - 直接与 Claude 对话</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">📁</span>
                      <span>多项目管理</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">💻</span>
                      <span>内置终端</span>
                    </div>
                    <div className="feature-item">
                      <span className="feature-icon">📝</span>
                      <span>代码查看编辑</span>
                    </div>
                  </div>
                  <p className="welcome-hint">请从左侧面板选择或创建一个项目开始</p>
                </div>
              ) : (
                <>
                  <div className="content-tabs">
                    <button
                      className={`content-tab ${activeTab === 'chat' ? 'active' : ''}`}
                      onClick={() => setActiveTab('chat')}
                    >
                      💬 聊天
                    </button>
                    <button
                      className={`content-tab ${activeTab === 'terminal' ? 'active' : ''}`}
                      onClick={() => setActiveTab('terminal')}
                    >
                      💻 终端
                    </button>
                    <button
                      className={`content-tab ${activeTab === 'code' ? 'active' : ''}`}
                      onClick={() => setActiveTab('code')}
                    >
                      📝 代码
                    </button>
                    <button
                      className={`content-tab ${activeTab === 'image' ? 'active' : ''}`}
                      onClick={() => setActiveTab('image')}
                    >
                      🖼️ 图片
                    </button>
                  </div>

                  <div className="content-tab-body">
                    <div style={{ display: activeTab === 'chat' ? 'flex' : 'none', flex: 1, overflow: 'hidden', width: '100%' }}>
                      <ChatPanel
                        projectId={currentProject.id}
                        projectDir={currentProject.directory}
                      />
                    </div>
                    <div style={{ display: activeTab === 'terminal' ? 'flex' : 'none', flex: 1, overflow: 'hidden', width: '100%' }}>
                      <TerminalPanel
                        projectId={currentProject.id}
                        projectDir={currentProject.directory}
                        visible={activeTab === 'terminal'}
                      />
                    </div>
                    <div style={{ display: activeTab === 'code' ? 'flex' : 'none', flex: 1, overflow: 'hidden', width: '100%' }}>
                      <CodeViewer />
                    </div>
                    <div style={{ display: activeTab === 'image' ? 'flex' : 'none', flex: 1, overflow: 'hidden', width: '100%' }}>
                      <ImageViewer />
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {pendingSwitch && (
        <ConfirmDialog
          title="切换项目"
          message={
            `项目「${currentProject?.name || ''}」有任务正在运行。\n` +
            '切换项目将取消该任务。确定要切换吗？'
          }
          confirmText="确定切换"
          onConfirm={() => {
            commitProject(pendingSwitch);
            setPendingSwitch(null);
          }}
          onCancel={() => setPendingSwitch(null)}
        />
      )}

      <ThemedAlert />
    </div>
  );
};

export default App;
