import { contextBridge, ipcRenderer } from 'electron';

const projectAPI = {
  list: () => ipcRenderer.invoke('project:list'),
  create: (name: string, description: string, directory: string) =>
    ipcRenderer.invoke('project:create', name, description, directory),
  delete: (projectId: string) => ipcRenderer.invoke('project:delete', projectId),
  update: (projectId: string, updates: Record<string, string>) =>
    ipcRenderer.invoke('project:update', projectId, updates),
  get: (projectId: string) => ipcRenderer.invoke('project:get', projectId),
  selectDirectory: () => ipcRenderer.invoke('project:selectDirectory'),
};

const terminalAPI = {
  create: (projectId: string, projectDir: string) =>
    ipcRenderer.invoke('terminal:create', projectId, projectDir),
  write: (terminalId: string, data: string) =>
    ipcRenderer.invoke('terminal:write', terminalId, data),
  resize: (terminalId: string, cols: number, rows: number) =>
    ipcRenderer.invoke('terminal:resize', terminalId, cols, rows),
  destroy: (terminalId: string) => ipcRenderer.invoke('terminal:destroy', terminalId),
  getActive: () => ipcRenderer.invoke('terminal:getActive'),
  onData: (cb: (id: string, data: string) => void) => {
    const h = (_: any, id: string, data: string) => cb(id, data);
    ipcRenderer.on('terminal:data', h);
    return () => ipcRenderer.removeListener('terminal:data', h);
  },
  onExit: (cb: (id: string, code: number) => void) => {
    const h = (_: any, id: string, code: number) => cb(id, code);
    ipcRenderer.on('terminal:exit', h);
    return () => ipcRenderer.removeListener('terminal:exit', h);
  },
};

const claudeAPI = {
  run: (projectId: string, projectDir: string, prompt: string, history: any[], mode: string) =>
    ipcRenderer.invoke('claude:run', projectId, projectDir, prompt, history, mode),
  cancel: (jobId: string) => ipcRenderer.invoke('claude:cancel', jobId),
  approve: (jobId: string, toolId: string) => ipcRenderer.invoke('claude:approve', jobId, toolId),
  deny: (jobId: string, toolId: string) => ipcRenderer.invoke('claude:deny', jobId, toolId),
  onChunk: (cb: (jobId: string, event: any) => void) => {
    const h = (_: any, jobId: string, event: any) => cb(jobId, event);
    ipcRenderer.on('claude:chunk', h);
    return () => ipcRenderer.removeListener('claude:chunk', h);
  },
  onDone: (cb: (jobId: string, exitCode: number) => void) => {
    const h = (_: any, jobId: string, exitCode: number) => cb(jobId, exitCode);
    ipcRenderer.on('claude:done', h);
    return () => ipcRenderer.removeListener('claude:done', h);
  },
};

const fileAPI = {
  list: (dirPath: string) => ipcRenderer.invoke('file:list', dirPath),
  read: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
  readImage: (filePath: string) => ipcRenderer.invoke('file:readImage', filePath),
  uploadSelected: (projectDir: string) => ipcRenderer.invoke('file:uploadSelected', projectDir),
  write: (filePath: string, content: string) => ipcRenderer.invoke('file:write', filePath, content),
  exists: (filePath: string) => ipcRenderer.invoke('file:exists', filePath),
  stat: (filePath: string) => ipcRenderer.invoke('file:stat', filePath),
  createDir: (dirPath: string) => ipcRenderer.invoke('file:createDir', dirPath),
  delete: (filePath: string) => ipcRenderer.invoke('file:delete', filePath),
  search: (rootDir: string, query: string, maxResults?: number) =>
    ipcRenderer.invoke('file:search', rootDir, query, maxResults || 20),
  openExternal: (filePath: string) => ipcRenderer.invoke('file:openExternal', filePath),
  showInFolder: (filePath: string) => ipcRenderer.invoke('file:showInFolder', filePath),
};

const appAPI = {
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getDataPath: () => ipcRenderer.invoke('app:getDataPath'),
  setZoomFactor: (factor: number) => ipcRenderer.invoke('app:setZoom', factor),
  writeClipboard: (text: string) => ipcRenderer.invoke('app:writeClipboard', text),
  getCompletionSound: () => ipcRenderer.invoke('app:getCompletionSound'),
};

contextBridge.exposeInMainWorld('api', {
  project: projectAPI,
  terminal: terminalAPI,
  claude: claudeAPI,
  file: fileAPI,
  app: appAPI,
});
