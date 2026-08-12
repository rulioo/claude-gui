import React from 'react';

const MainLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return <div className="main-layout">{children}</div>;
};

// Export hook for panel resizing
export function useResizablePanel(options: {
  minWidth?: number;
  maxWidth?: number;
  defaultWidth?: number;
  direction?: 'horizontal' | 'vertical';
}) {
  // Panel resize is handled by CSS flex and the user can drag dividers
  // This hook is a placeholder for future resize functionality
  return {
    width: options.defaultWidth || 280,
    isResizing: false,
    startResize: () => {},
  };
}

export default MainLayout;
