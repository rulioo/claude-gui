import React, { useState } from 'react';
import { useProjectStore } from '../../stores/projectStore';

interface ProjectCreateDialogProps {
  onClose: () => void;
  onCreated: () => void;
}

const ProjectCreateDialog: React.FC<ProjectCreateDialogProps> = ({ onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [directory, setDirectory] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const { createProject } = useProjectStore();

  const handleSelectDirectory = async () => {
    const dir = await window.api.project.selectDirectory();
    if (dir) {
      setDirectory(dir);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('请输入项目名称');
      return;
    }
    if (!directory.trim()) {
      setError('请选择项目目录');
      return;
    }

    setCreating(true);
    try {
      const project = await createProject(name.trim(), description.trim(), directory);
      if (project) {
        onCreated();
      } else {
        setError('创建项目失败');
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="dialog-overlay" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>新建项目</h3>
          <button className="dialog-close" onClick={onClose}>
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="dialog-body">
            <div className="form-group">
              <label htmlFor="project-name">项目名称 *</label>
              <input
                id="project-name"
                type="text"
                className="form-input"
                placeholder="输入项目名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="form-group">
              <label htmlFor="project-desc">项目描述</label>
              <input
                id="project-desc"
                type="text"
                className="form-input"
                placeholder="输入项目描述（可选）"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>项目目录 *</label>
              <div className="directory-input-group">
                <input
                  type="text"
                  className="form-input"
                  placeholder="选择项目文件夹"
                  value={directory}
                  readOnly
                  onClick={handleSelectDirectory}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSelectDirectory}
                >
                  浏览...
                </button>
              </div>
            </div>

            {error && <div className="form-error">{error}</div>}
          </div>

          <div className="dialog-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={creating}
            >
              取消
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={creating}
            >
              {creating ? '创建中...' : '创建项目'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProjectCreateDialog;
