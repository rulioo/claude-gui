import { create } from 'zustand';
import type { FileEntry, FileContent } from '../types';

interface FileStore {
  entries: FileEntry[];
  currentFile: FileContent | null;
  currentDir: string;
  loading: boolean;
  error: string | null;
  openFiles: FileContent[];
  activeFilePath: string | null;
  dirtyFiles: Set<string>;

  loadDirectory: (dirPath: string) => Promise<void>;
  openFile: (filePath: string) => Promise<void>;
  closeFile: (filePath: string) => void;
  setActiveFile: (filePath: string | null) => void;
  saveFile: (filePath: string, content: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  markDirty: (filePath: string) => void;
  markClean: (filePath: string) => void;
}

export const useFileStore = create<FileStore>((set, get) => ({
  entries: [],
  currentFile: null,
  currentDir: '',
  loading: false,
  error: null,
  openFiles: [],
  activeFilePath: null,
  dirtyFiles: new Set<string>(),

  loadDirectory: async (dirPath) => {
    set({ loading: true, error: null, currentDir: dirPath });
    try {
      const entries = await window.api.file.list(dirPath);
      set({ entries, loading: false });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  openFile: async (filePath) => {
    set({ loading: true, error: null });
    try {
      const content = await window.api.file.read(filePath);
      if (!content) {
        set({ loading: false, error: 'Failed to read file' });
        return;
      }
      const { openFiles } = get();
      const existingIndex = openFiles.findIndex((f) => f.path === filePath);
      let newOpenFiles: FileContent[];
      if (existingIndex >= 0) {
        newOpenFiles = [...openFiles];
        newOpenFiles[existingIndex] = content;
      } else {
        newOpenFiles = [...openFiles, content];
      }
      set({
        openFiles: newOpenFiles,
        activeFilePath: filePath,
        currentFile: content,
        loading: false,
      });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  closeFile: (filePath) => {
    const { openFiles, activeFilePath, dirtyFiles } = get();
    const newDirty = new Set(dirtyFiles);
    newDirty.delete(filePath);
    const newOpenFiles = openFiles.filter((f) => f.path !== filePath);
    const newActive =
      activeFilePath === filePath
        ? newOpenFiles.length > 0
          ? newOpenFiles[newOpenFiles.length - 1].path
          : null
        : activeFilePath;
    set({ openFiles: newOpenFiles, activeFilePath: newActive, dirtyFiles: newDirty });
  },

  setActiveFile: (filePath) => {
    const { openFiles } = get();
    const file = openFiles.find((f) => f.path === filePath) || null;
    set({ activeFilePath: filePath, currentFile: file });
  },

  saveFile: async (filePath, content) => {
    try {
      const result = await window.api.file.write(filePath, content);
      if (result) {
        const { openFiles, dirtyFiles } = get();
        const idx = openFiles.findIndex((f) => f.path === filePath);
        const newDirty = new Set(dirtyFiles);
        newDirty.delete(filePath);
        if (idx >= 0) {
          const updated = [...openFiles];
          updated[idx] = { ...updated[idx], content };
          set({ openFiles: updated, currentFile: updated[idx], dirtyFiles: newDirty });
        }
      }
      return result;
    } catch (err) {
      set({ error: String(err) });
      return false;
    }
  },

  refresh: async () => {
    const { currentDir } = get();
    if (currentDir) {
      const { loadDirectory } = get();
      await loadDirectory(currentDir);
    }
  },

  markDirty: (filePath) => {
    const { dirtyFiles } = get();
    const newDirty = new Set(dirtyFiles);
    newDirty.add(filePath);
    set({ dirtyFiles: newDirty });
  },

  markClean: (filePath) => {
    const { dirtyFiles } = get();
    const newDirty = new Set(dirtyFiles);
    newDirty.delete(filePath);
    set({ dirtyFiles: newDirty });
  },
}));
