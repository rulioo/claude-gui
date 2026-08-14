import { create } from 'zustand';
import type { FileEntry, FileContent, ImageFileData } from '../types';

interface FileStore {
  entries: FileEntry[];
  currentFile: FileContent | null;
  currentImage: ImageFileData | null;
  currentDir: string;
  loading: boolean;
  error: string | null;
  openFiles: FileContent[];
  activeFilePath: string | null;
  dirtyFiles: Set<string>;
  /** Which project each opened file belongs to (path -> project name) */
  openFileProjects: Record<string, string>;

  loadDirectory: (dirPath: string) => Promise<void>;
  openFile: (filePath: string, projectName?: string) => Promise<void>;
  openImage: (filePath: string) => Promise<void>;
  closeFile: (filePath: string) => void;
  closeAll: () => void;
  closeOthers: (filePath: string) => void;
  closeLeft: (filePath: string) => void;
  closeRight: (filePath: string) => void;
  _setOpenFiles: (kept: FileContent[], activePath: string | null) => void;
  setActiveFile: (filePath: string | null) => void;
  saveFile: (filePath: string, content: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  markDirty: (filePath: string) => void;
  markClean: (filePath: string) => void;
}

export const useFileStore = create<FileStore>((set, get) => ({
  entries: [],
  currentFile: null,
  currentImage: null,
  currentDir: '',
  loading: false,
  error: null,
  openFiles: [],
  activeFilePath: null,
  dirtyFiles: new Set<string>(),
  openFileProjects: {},

  loadDirectory: async (dirPath) => {
    set({ loading: true, error: null, currentDir: dirPath });
    try {
      const entries = await window.api.file.list(dirPath);
      set({ entries, loading: false });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  openFile: async (filePath, projectName) => {
    // Do NOT toggle `loading` here: it drives the file-tree "加载中" state and
    // would unmount/remount the whole tree, collapsing all expanded folders.
    set({ error: null });
    try {
      const content = await window.api.file.read(filePath);
      if (!content) {
        set({ error: 'Failed to read file' });
        return;
      }
      const { openFiles, openFileProjects } = get();
      const existingIndex = openFiles.findIndex((f) => f.path === filePath);
      let newOpenFiles: FileContent[];
      if (existingIndex >= 0) {
        newOpenFiles = [...openFiles];
        newOpenFiles[existingIndex] = content;
      } else {
        newOpenFiles = [...openFiles, content];
      }
      const newProjects = { ...openFileProjects };
      if (projectName) newProjects[filePath] = projectName;
      set({
        openFiles: newOpenFiles,
        activeFilePath: filePath,
        currentFile: content,
        openFileProjects: newProjects,
      });
    } catch (err) {
      set({ error: String(err) });
    }
  },

  openImage: async (filePath) => {
    // Same as openFile: no `loading` toggle so the tree keeps its state.
    set({ error: null });
    try {
      const image = await window.api.file.readImage(filePath);
      // Set activeFilePath too so the clicked image is highlighted in the tree.
      set({ currentImage: image, currentFile: null, activeFilePath: filePath });
    } catch (err) {
      set({ error: String(err) });
    }
  },

  closeFile: (filePath) => {
    const { openFiles, activeFilePath, dirtyFiles, openFileProjects } = get();
    const newDirty = new Set(dirtyFiles);
    newDirty.delete(filePath);
    const newOpenFiles = openFiles.filter((f) => f.path !== filePath);
    const newActive =
      activeFilePath === filePath
        ? newOpenFiles.length > 0
          ? newOpenFiles[newOpenFiles.length - 1].path
          : null
        : activeFilePath;
    const newProjects = { ...openFileProjects };
    delete newProjects[filePath];
    set({ openFiles: newOpenFiles, activeFilePath: newActive, dirtyFiles: newDirty, openFileProjects: newProjects });
  },

  /** Keep only the given files, updating active/dirty/projects consistently. */
  _setOpenFiles: (kept: FileContent[], activePath: string | null) => {
    const { dirtyFiles, openFileProjects } = get();
    const keptPaths = new Set(kept.map((f) => f.path));
    const newDirty = new Set([...dirtyFiles].filter((p) => keptPaths.has(p)));
    const newProjects: Record<string, string> = {};
    for (const p of Object.keys(openFileProjects)) {
      if (keptPaths.has(p)) newProjects[p] = openFileProjects[p];
    }
    set({
      openFiles: kept,
      activeFilePath: activePath,
      currentFile: activePath ? kept.find((f) => f.path === activePath) || null : null,
      dirtyFiles: newDirty,
      openFileProjects: newProjects,
    });
  },

  closeAll: () => {
    get()._setOpenFiles([], null);
  },

  closeOthers: (filePath) => {
    const { openFiles } = get();
    const kept = openFiles.filter((f) => f.path === filePath);
    get()._setOpenFiles(kept, kept.length > 0 ? filePath : null);
  },

  closeLeft: (filePath) => {
    const { openFiles } = get();
    const idx = openFiles.findIndex((f) => f.path === filePath);
    if (idx < 0) return;
    const kept = openFiles.slice(idx);
    get()._setOpenFiles(kept, filePath);
  },

  closeRight: (filePath) => {
    const { openFiles } = get();
    const idx = openFiles.findIndex((f) => f.path === filePath);
    if (idx < 0) return;
    const kept = openFiles.slice(0, idx + 1);
    get()._setOpenFiles(kept, filePath);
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
