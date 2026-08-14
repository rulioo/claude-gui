import { create } from 'zustand';

interface UiStore {
  /** Project currently running a Claude job (only one at a time) */
  runningProjectId: string | null;
  /** Projects with a finished-but-unviewed task result */
  unreadProjects: Set<string>;
  setRunning: (projectId: string, running: boolean) => void;
  markUnread: (projectId: string) => void;
  clearUnread: (projectId: string) => void;
}

export const useUiStore = create<UiStore>((set, get) => ({
  runningProjectId: null,
  unreadProjects: new Set(),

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
}));
