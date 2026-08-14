import React from 'react';

interface ConfirmDialogProps {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  hideCancel?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Themed modal dialog — matches the main UI dark/light scheme. */
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title = '确认',
  message,
  confirmText = '确定',
  cancelText = '取消',
  danger,
  hideCancel,
  onConfirm,
  onCancel,
}) => (
  <div className="dialog-overlay" onClick={onCancel}>
    <div className="dialog" onClick={(e) => e.stopPropagation()}>
      <div className="dialog-header">
        <h3>{title}</h3>
        <button className="dialog-close" onClick={onCancel} title="关闭">
          ✕
        </button>
      </div>
      <div className="dialog-body">
        <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{message}</p>
      </div>
      <div className="dialog-footer">
        {!hideCancel && (
          <button className="btn btn-secondary" onClick={onCancel}>
            {cancelText}
          </button>
        )}
        <button
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          autoFocus
        >
          {confirmText}
        </button>
      </div>
    </div>
  </div>
);

export default ConfirmDialog;
