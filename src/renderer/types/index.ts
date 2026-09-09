/// <reference types="vite/client" />

export interface Project {
  id: string;
  name: string;
  description: string;
  directory: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  extension: string;
  size?: number;
  modifiedAt?: string;
  children?: FileEntry[];
}

export interface FileContent {
  path: string;
  content: string;
  extension: string;
  encoding?: string;
  lineCount?: number;
  size?: number;
  createdAt?: string;
  modifiedAt?: string;
  isBinary?: boolean;
}

export interface UploadedFile {
  name: string;
  path: string;
}

export interface ImageFileData {
  path: string;
  name: string;
  extension: string;
  mime: string;
  dataUrl: string;
  size: number;
  createdAt: string;
  modifiedAt: string;
}

export const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp',
  '.svg', '.ico', '.avif', '.tiff', '.tif',
]);

export function isImageFile(extension: string): boolean {
  return IMAGE_EXTENSIONS.has(extension.toLowerCase());
}

export interface TerminalState {
  id: string;
  projectId: string;
  isActive: boolean;
}

export type ViewMode = 'terminal' | 'code' | 'split';

export interface WindowAPI {
  project: {
    list: () => Promise<Project[]>;
    create: (name: string, description: string, directory: string) => Promise<Project>;
    delete: (projectId: string) => Promise<boolean>;
    update: (projectId: string, updates: Record<string, string>) => Promise<Project | null>;
    get: (projectId: string) => Promise<Project | null>;
    selectDirectory: () => Promise<string | null>;
  };
  terminal: {
    create: (projectId: string, projectDir: string) => Promise<string>;
    write: (terminalId: string, data: string) => Promise<void>;
    resize: (terminalId: string, cols: number, rows: number) => Promise<void>;
    destroy: (terminalId: string) => Promise<void>;
    getActive: () => Promise<string | null>;
    onData: (callback: (terminalId: string, data: string) => void) => () => void;
    onExit: (callback: (terminalId: string, code: number) => void) => () => void;
  };
  file: {
    list: (dirPath: string) => Promise<FileEntry[]>;
    read: (filePath: string) => Promise<FileContent | null>;
    readImage: (filePath: string) => Promise<ImageFileData | null>;
    uploadSelected: (projectDir: string) => Promise<UploadedFile[]>;
    write: (filePath: string, content: string) => Promise<boolean>;
    exists: (filePath: string) => Promise<boolean>;
    stat: (filePath: string) => Promise<{ size: number; modifiedAt: string; createdAt: string; isDirectory: boolean; extension: string } | null>;
    createDir: (dirPath: string) => Promise<boolean>;
    delete: (filePath: string) => Promise<boolean>;
    search: (rootDir: string, query: string, maxResults?: number) => Promise<string[]>;
    openExternal: (filePath: string) => Promise<string>;
    showInFolder: (filePath: string) => Promise<string>;
  };
  claude: {
    run: (projectId: string, projectDir: string, prompt: string, history: any[], mode: string) => Promise<string>;
    cancel: (jobId: string) => Promise<void>;
    approve: (jobId: string, toolId: string) => Promise<void>;
    deny: (jobId: string, toolId: string) => Promise<void>;
    onChunk: (callback: (jobId: string, event: any) => void) => () => void;
    onDone: (callback: (jobId: string, exitCode: number) => void) => () => void;
  };
  app: {
    getVersion: () => Promise<string>;
    getDataPath: () => Promise<string>;
    setZoomFactor: (factor: number) => Promise<void>;
    writeClipboard: (text: string) => Promise<void>;
    getCompletionSound: () => Promise<string | null>;
  };
}

declare global {
  interface Window {
    api: WindowAPI;
  }
}
