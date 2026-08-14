import React, { useState, useCallback } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useUiStore } from '../../stores/uiStore';
import ProjectCreateDialog from './ProjectCreateDialog';
import ConfirmDialog from '../ConfirmDialog/ConfirmDialog';
import type { Project } from '../../types';

interface ProjectPanelProps {
  projects: Project[];
  currentProject: Project | null;
  onProjectSelect: (project: Project) => void;
}

const ProjectPanel: React.FC<ProjectPanelProps> = ({
  projects,
  currentProject,
  onProjectSelect,
}) => {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    projectId: string;
    x: number;
    y: number;
  } | null>(null);
  const { deleteProject } = useProjectStore();
  const { runningProjectId, unreadProjects } = useUiStore();
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const handleSelect = useCallback(
    (project: Project) => {
      useUiStore.getState().clearUnread(project.id);
      onProjectSelect(project);
    },
    [onProjectSelect]
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, projectId: string) => {
      e.preventDefault();
      setContextMenu({ projectId, x: e.clientX, y: e.clientY });
    },
    []
  );

  const handleDelete = useCallback(async (projectId: string) => {
    setContextMenu(null);
    await deleteProject(projectId);
    setDeleteTarget(null);
  }, [deleteProject]);

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('zh-CN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="project-panel">
      <div className="panel-header">
        <h3>📁 项目列表</h3>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => setShowCreateDialog(true)}
          title="新建项目"
        >
          + 新建
        </button>
      </div>

      <div className="project-list">
        {projects.length === 0 ? (
          <div className="empty-state">
            <p>暂无项目</p>
            <p className="hint">点击"+ 新建"创建一个项目</p>
          </div>
        ) : (
          projects.map((project) => {
            const isRunning = runningProjectId === project.id;
            const isUnread = !isRunning && unreadProjects.has(project.id);
            return (
              <div
                key={project.id}
                className={`project-item ${currentProject?.id === project.id ? 'active' : ''} ${isRunning ? 'running' : ''}`}
                onClick={() => handleSelect(project)}
                onContextMenu={(e) => handleContextMenu(e, project.id)}
              >
                <div className="project-item-icon">
                  📁
                  {isRunning && (
                    <span className="project-status running" title="任务进行中">
                      <span className="status-spinner" />
                    </span>
                  )}
                  {isUnread && (
                    <span className="project-status unread" title="有未读结果">●</span>
                  )}
                </div>
                <div className="project-item-info">
                  <div className="project-item-name">{project.name}</div>
                  <div className="project-item-path" title={project.directory}>
                    {project.directory}
                  </div>
                  <div className="project-item-meta">
                    {project.description && (
                      <span className="project-item-desc">{project.description}</span>
                    )}
                    <span className="project-item-time">
                      {formatDate(project.updatedAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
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
              className="context-menu-item danger"
              onClick={() => {
                setContextMenu(null);
                setDeleteTarget(contextMenu.projectId);
              }}
            >
              🗑️ 删除项目
            </button>
          </div>
        </>
      )}

      {showCreateDialog && (
        <ProjectCreateDialog
          onClose={() => setShowCreateDialog(false)}
          onCreated={() => setShowCreateDialog(false)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="删除项目"
          message="确定要删除此项目吗？此操作不会删除项目文件。"
          confirmText="删除"
          danger
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};

export default ProjectPanel;
