import { app, BrowserWindow, ipcMain, dialog, shell, Menu, clipboard } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { ProjectManager } from './project-manager';
import { TerminalManager } from './terminal-manager';
import { FileManager } from './file-manager';
import { ClaudeManager } from './claude-manager';

let mainWindow: BrowserWindow | null = null;
let projectManager: ProjectManager;
let terminalManager: TerminalManager;
let fileManager: FileManager;
let claudeManager: ClaudeManager;

const isDev = process.env.NODE_ENV === 'development' || process.argv.includes('--dev');

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    title: 'Claude GUI',
    icon: path.join(__dirname, '../../assets/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    frame: true,
    titleBarStyle: 'default',
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  // Right-click inside an editable field (chat input, code editor) shows the
  // native cut/copy/paste menu. Non-editable areas keep their custom menus
  // (file explorer, code tabs, etc.).
  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!params.isEditable) return;
    const f = params.editFlags;
    const usable =
      f.canUndo || f.canRedo || f.canCut || f.canCopy || f.canPaste || f.canSelectAll;
    if (!usable) return;
    const menu = Menu.buildFromTemplate([
      { role: 'undo', label: '撤销', enabled: f.canUndo },
      { role: 'redo', label: '重做', enabled: f.canRedo },
      { type: 'separator' },
      { role: 'cut', label: '剪切', enabled: f.canCut },
      { role: 'copy', label: '复制', enabled: f.canCopy },
      { role: 'paste', label: '粘贴', enabled: f.canPaste },
      { type: 'separator' },
      { role: 'selectAll', label: '全选', enabled: f.canSelectAll },
    ]);
    menu.popup({ window: mainWindow! });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function showAbout(): void {
  dialog.showMessageBox(mainWindow!, {
    type: 'info',
    title: '关于',
    message: 'Claude GUI',
    detail:
      `版本: ${app.getVersion()}\n` +
      '开发者: ousir\n' +
      '微信: rulioo52125\n' +
      '\n基于 Claude Code 的图形界面应用开发工具',
    buttons: ['确定'],
  });
}

function setupMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as Electron.MenuItemConstructorOptions] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: '视图',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    {
      label: '帮助',
      submenu: [
        { label: '关于 Claude GUI', click: showAbout },
        { type: 'separator' },
        {
          label: 'GitHub 仓库',
          click: () => shell.openExternal('https://github.com/rulioo/claude-gui'),
        },
      ],
    },
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function setupIPC(): void {
  const pm = projectManager;
  const tm = terminalManager;
  const fm = fileManager;

  // ========== Project IPC ==========
  ipcMain.handle('project:list', async () => {
    return pm.listProjects();
  });

  ipcMain.handle('project:create', async (_event, name: string, description: string, directory: string) => {
    return pm.createProject(name, description, directory);
  });

  ipcMain.handle('project:delete', async (_event, projectId: string) => {
    return pm.deleteProject(projectId);
  });

  ipcMain.handle('project:update', async (_event, projectId: string, updates: Record<string, string>) => {
    return pm.updateProject(projectId, updates);
  });

  ipcMain.handle('project:get', async (_event, projectId: string) => {
    return pm.getProject(projectId);
  });

  ipcMain.handle('project:selectDirectory', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
      title: '选择项目目录',
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  // ========== Terminal IPC ==========
  ipcMain.handle('terminal:create', async (_event, projectId: string, projectDir: string) => {
    return tm.createTerminal(projectId, projectDir);
  });

  ipcMain.handle('terminal:write', async (_event, terminalId: string, data: string) => {
    tm.write(terminalId, data);
  });

  ipcMain.handle('terminal:resize', async (_event, terminalId: string, cols: number, rows: number) => {
    tm.resize(terminalId, cols, rows);
  });

  ipcMain.handle('terminal:destroy', async (_event, terminalId: string) => {
    tm.destroy(terminalId);
  });

  ipcMain.handle('terminal:getActive', async () => {
    return tm.getActiveTerminalId();
  });

  // Forward terminal data to renderer
  tm.onData((terminalId: string, data: string) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('terminal:data', terminalId, data);
    }
  });

  tm.onExit((terminalId: string, code: number) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('terminal:exit', terminalId, code);
    }
  });

  // ========== File IPC ==========
  ipcMain.handle('file:list', async (_event, dirPath: string) => {
    return fm.listDirectory(dirPath);
  });

  ipcMain.handle('file:read', async (_event, filePath: string) => {
    return fm.readFile(filePath);
  });

  ipcMain.handle('file:write', async (_event, filePath: string, content: string) => {
    return fm.writeFile(filePath, content);
  });

  ipcMain.handle('file:exists', async (_event, filePath: string) => {
    return fm.exists(filePath);
  });

  ipcMain.handle('file:stat', async (_event, filePath: string) => {
    return fm.stat(filePath);
  });

  ipcMain.handle('file:readImage', async (_event, filePath: string) => {
    return fm.readImage(filePath);
  });

  ipcMain.handle('file:uploadSelected', async (_event, projectDir: string) => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile', 'multiSelections'],
      title: '选择要上传的文件',
    });
    if (result.canceled || result.filePaths.length === 0) return [];
    return fm.uploadFiles(projectDir, result.filePaths);
  });

  ipcMain.handle('file:createDir', async (_event, dirPath: string) => {
    return fm.createDirectory(dirPath);
  });

  ipcMain.handle('file:delete', async (_event, filePath: string) => {
    return fm.deleteItem(filePath);
  });

  ipcMain.handle('file:search', async (_event, rootDir: string, query: string, maxResults: number) => {
    return fm.searchFiles(rootDir, query, maxResults || 20);
  });

  ipcMain.handle('file:openExternal', async (_event, filePath: string) => {
    return shell.openPath(filePath);
  });

  ipcMain.handle('file:showInFolder', async (_event, filePath: string) => {
    return shell.showItemInFolder(filePath);
  });

  // ========== Claude IPC ==========
  const cm = claudeManager;

  ipcMain.handle('claude:run', async (_event, projectId: string, projectDir: string, prompt: string, history: any[], permissionMode: string) => {
    return cm.runPrompt(projectId, projectDir, prompt, history, permissionMode as 'auto' | 'manual' | 'plan');
  });

  ipcMain.handle('claude:cancel', async (_event, jobId: string) => {
    cm.cancel(jobId);
  });

  ipcMain.handle('claude:approve', async (_event, jobId: string, toolId: string) => {
    cm.approveTool(jobId, toolId);
  });

  ipcMain.handle('claude:deny', async (_event, jobId: string, toolId: string) => {
    cm.denyTool(jobId, toolId);
  });

  cm.on('chunk', (jobId: string, event: any) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('claude:chunk', jobId, event);
    }
  });

  cm.on('done', (jobId: string, exitCode: number) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('claude:done', jobId, exitCode);
    }
  });

  // ========== App IPC ==========
  ipcMain.handle('app:getVersion', async () => {
    return app.getVersion();
  });

  ipcMain.handle('app:getDataPath', async () => {
    return app.getPath('userData');
  });

  // Native page zoom (like Ctrl+/-): scales the whole renderer incl. toolbar
  ipcMain.handle('app:setZoom', (_event, factor: number) => {
    const wc = _event.sender;
    if (wc && !wc.isDestroyed()) {
      wc.setZoomFactor(Math.min(1.4, Math.max(0.8, factor)));
    }
  });

  // Copy text to the system clipboard from the main process — works regardless
  // of renderer focus or secure-context availability of navigator.clipboard.
  ipcMain.handle('app:writeClipboard', (_event, text: string) => {
    clipboard.writeText(String(text ?? ''));
  });

  // Hand the renderer the bundled completion-sound wav as a data URL so it can
  // be played with a plain <audio> element (no Web Audio decode, which has
  // crashed some renderers). Resolved relative to the app root (works in dev
  // and when packaged, where assets/* live inside the asar next to dist/).
  ipcMain.handle('app:getCompletionSound', () => {
    try {
      const buf = fs.readFileSync(path.join(__dirname, '../../assets/Alarm05.wav'));
      return `data:audio/wav;base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  });
}

app.whenReady().then(() => {
  const userDataPath = app.getPath('userData');
  projectManager = new ProjectManager(userDataPath);
  terminalManager = new TerminalManager();
  fileManager = new FileManager();
  claudeManager = new ClaudeManager();

  setupMenu();
  setupIPC();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  terminalManager.destroyAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  terminalManager.destroyAll();
  claudeManager.cancelAll();
});
