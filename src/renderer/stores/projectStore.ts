import { create } from 'zustand';
import type { Project } from '../types';

interface ProjectStore {
  projects: Project[];
  currentProject: Project | null;
  loading: boolean;
  error: string | null;

  loadProjects: () => Promise<void>;
  setCurrentProject: (project: Project | null) => void;
  createProject: (name: string, description: string, directory: string) => Promise<Project | null>;
  deleteProject: (projectId: string) => Promise<boolean>;
  updateProject: (projectId: string, updates: Record<string, string>) => Promise<void>;
}

export const useProjectStore = create<ProjectStore>((set, get) => ({
  projects: [],
  currentProject: null,
  loading: false,
  error: null,

  loadProjects: async () => {
    set({ loading: true, error: null });
    try {
      const projects = await window.api.project.list();
      set({ projects, loading: false });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  setCurrentProject: (project) => {
    set({ currentProject: project });
  },

  createProject: async (name, description, directory) => {
    set({ loading: true, error: null });
    try {
      const project = await window.api.project.create(name, description, directory);
      const projects = await window.api.project.list();
      set({ projects, currentProject: project, loading: false });
      return project;
    } catch (err) {
      set({ error: String(err), loading: false });
      return null;
    }
  },

  deleteProject: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const result = await window.api.project.delete(projectId);
      const projects = await window.api.project.list();
      const { currentProject } = get();
      set({
        projects,
        currentProject: currentProject?.id === projectId ? null : currentProject,
        loading: false,
      });
      return result;
    } catch (err) {
      set({ error: String(err), loading: false });
      return false;
    }
  },

  updateProject: async (projectId, updates) => {
    set({ loading: true, error: null });
    try {
      await window.api.project.update(projectId, updates);
      const projects = await window.api.project.list();
      const { currentProject } = get();
      set({
        projects,
        currentProject:
          currentProject?.id === projectId
            ? { ...currentProject, ...updates }
            : currentProject,
        loading: false,
      });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },
}));
