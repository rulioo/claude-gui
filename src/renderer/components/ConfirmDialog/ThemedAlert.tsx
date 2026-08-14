import React from 'react';
import { useUiStore } from '../../stores/uiStore';
import ConfirmDialog from './ConfirmDialog';

/** Themed replacement for native alert() — shows a single-button dialog. */
const ThemedAlert: React.FC = () => {
  const message = useUiStore((s) => s.alertMessage);
  const clearAlert = useUiStore((s) => s.clearAlert);
  if (!message) return null;
  return (
    <ConfirmDialog
      title="提示"
      message={message}
      confirmText="知道了"
      hideCancel
      onConfirm={clearAlert}
      onCancel={clearAlert}
    />
  );
};

export default ThemedAlert;
