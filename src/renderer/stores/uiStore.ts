import { create } from 'zustand';

interface UiStore {
  /** Project currently running a Claude job (only one at a time) */
  runningProjectId: string | null;
  /** Projects with a finished-but-unviewed task result */
  unreadProjects: Set<string>;
  /** Themed alert message (replaces native alert()) */
  alertMessage: string | null;
  setRunning: (projectId: string, running: boolean) => void;
  markUnread: (projectId: string) => void;
  clearUnread: (projectId: string) => void;
  showAlert: (message: string) => void;
  clearAlert: () => void;
}

export const useUiStore = create<UiStore>((set, get) => ({
  runningProjectId: null,
  unreadProjects: new Set(),
  alertMessage: null,

  setRunning: (projectId, running) => {
    if (running) {
      set({ runningProjectId: projectId });
    } else if (get().runningProjectId === projectId) {
      set({ runningProjectId: null });
    }
  },

  markUnread: (projectId) =>
    set((s) => {
      const unreadProjects = new Set(s.unreadProjects);
      unreadProjects.add(projectId);
      return { unreadProjects };
    }),

  clearUnread: (projectId) =>
    set((s) => {
      const unreadProjects = new Set(s.unreadProjects);
      unreadProjects.delete(projectId);
      return { unreadProjects };
    }),

  showAlert: (message) => set({ alertMessage: message }),

  clearAlert: () => set({ alertMessage: null }),
}));
