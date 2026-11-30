const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell, Menu } = require('electron');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { startBackend } = require('./backend.cjs');
const { createAiSettings } = require('./aiSettings.cjs');
const { savePng } = require('./pngExport.cjs');
const { installKoreanMenu } = require('./menu.cjs');
const { createQuestFiles } = require('./questFiles.cjs');
const { createPdfExport } = require('./questPdf.cjs');

let window;
let backend;
let aiSettings;
let questFiles;
let saveQuestPdf;
let stopping = false;
let readyToQuit = false;
let closeGuard = false;
let closeConfirmed = false;
let textEditing = false;
let status = { state: 'starting', message: '백엔드를 시작하고 있습니다.' };

const allowedRoutes = {
  GET: /^\/api\/(?:ai\/flow\/status|games(?:\/\d+\/regions)?|quests(?:\?[^#]*|\/[a-f\d-]{36}(?:\/(?:flow|workspace))?)?)$/,
  POST: /^\/api\/(?:flow\/inspect|games(?:\/\d+\/regions)?|quests\/[a-f\d-]{36}\/flow\/generate)$/,
  PUT: /^\/api\/quests\/[a-f\d-]{36}(?:\/(?:flow|workspace))?$/,
  DELETE: /^\/api\/quests\/[a-f\d-]{36}$/,
};

function publishStatus() {
  if (window && !window.isDestroyed()) {
    window.webContents.send('backend:status', status);
  }
}

function isAppFrame(event) {
  return window && !window.isDestroyed() && event.senderFrame === window.webContents.mainFrame;
}

function confirmClose() {
  return dialog.showMessageBoxSync(window, {
    type: 'warning',
    title: 'QuestWeaver',
    message: '저장하지 않은 변경이 있습니다. 앱을 닫을까요?',
    buttons: ['계속 작성', '앱 닫기'],
    defaultId: 0,
    cancelId: 0,
  }) === 1;
}

// Select the development profile before Electron acquires its instance lock.
if (!app.isPackaged) {
  const developmentProfile = app.getPath('userData') + '-dev';
  mkdirSync(developmentProfile, { recursive: true });
  app.setPath('userData', developmentProfile);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window || window.isDestroyed() || stopping) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });

  ipcMain.on('backend:subscribe', (event) => {
    if (isAppFrame(event)) {
      publishStatus();
    }
  });

  ipcMain.handle('backend:request', async (event, method, route, body) => {
    if (!isAppFrame(event) || typeof method !== 'string' || !Object.hasOwn(allowedRoutes, method) || typeof route !== 'string'
        || !allowedRoutes[method].test(route)) {
      return { ok: false, message: '지원하지 않는 요청입니다.' };
    }
    if (!backend || stopping) return { ok: false, message: '백엔드에 연결되어 있지 않습니다.' };
    return backend.request(method, route, body);
  });

  ipcMain.handle('ai:status', async (event) => {
    if (!isAppFrame(event) || !aiSettings || stopping) return { ok: false, message: 'AI 연결 설정을 열 수 없습니다.' };
    return { ok: true, data: await aiSettings.status() };
  });
  ipcMain.handle('ai:save', (event, value, store) => {
    if (!isAppFrame(event) || !aiSettings || stopping) return { ok: false, message: 'AI 연결 설정을 변경할 수 없습니다.' };
    return aiSettings.save(value, store);
  });
  ipcMain.handle('ai:delete', (event) => {
    if (!isAppFrame(event) || !aiSettings || stopping) return { ok: false, message: 'AI 연결 설정을 변경할 수 없습니다.' };
    return aiSettings.remove();
  });
  ipcMain.handle('ai:key-page', async (event) => {
    if (!isAppFrame(event) || stopping) return false;
    try { await shell.openExternal('https://platform.openai.com/api-keys'); return true; }
    catch { return false; }
  });

  ipcMain.handle('quest:save-pdf', (event, report) => {
    if (!isAppFrame(event) || !saveQuestPdf || stopping) return { status: 'error', message: 'PDF 저장을 시작할 수 없습니다.' };
    return saveQuestPdf(window, report);
  });

  ipcMain.handle('flow:save-png', (event, title, bytes) => {
    if (!isAppFrame(event) || stopping) return { status: 'error', message: 'PNG 저장을 시작할 수 없습니다.' };
    return savePng(window, title, bytes);
  });

  for (const [channel, action] of [['quest:export', 'export'], ['quest:choose-file', 'choose'], ['quest:import-file', 'confirm']]) {
    ipcMain.handle(channel, (event, value) => {
      if (!isAppFrame(event) || !questFiles || stopping) return { status: 'error', message: '퀘스트 파일을 처리할 수 없습니다.' };
      return action === 'confirm' ? questFiles.confirm(value) : questFiles[action](window, value);
    });
  }
  ipcMain.on('quest:cancel-file', (event, ticket) => {
    if (isAppFrame(event)) questFiles?.cancel(ticket);
  });

  ipcMain.on('editor:close-guard', (event, guarded) => {
    if (isAppFrame(event)) closeGuard = guarded === true;
  });
  ipcMain.on('editor:text-focus', (event, focused) => {
    if (isAppFrame(event)) textEditing = focused === true;
  });

  app.whenReady().then(async () => {
    if (stopping) return;
    installKoreanMenu(Menu);
    saveQuestPdf = createPdfExport({ BrowserWindow, dialog, downloads: () => app.getPath('downloads'), fontPath: path.join(__dirname, 'fonts/NotoSansKR.ttf') });
    aiSettings = createAiSettings({ directory: app.getPath('userData'), safeStorage,
      environmentKey: process.env.QUESTWEAVER_OPENAI_API_KEY,
      model: process.env.QUESTWEAVER_OPENAI_MODEL?.trim() ?? 'gpt-5.4-mini' });
    await aiSettings.ready;
    if (stopping) return;
    window = new BrowserWindow({
      width: 960,
      height: 640,
      minWidth: 420,
      minHeight: 400,
      title: 'QuestWeaver',
      backgroundColor: '#f6f7fb',
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Let the renderer route history shortcuts to either the chart or the focused text field.
    window.webContents.on('before-input-event', (_event, input) => {
      window.webContents.setIgnoreMenuShortcuts(
        !textEditing && input.control && !input.alt && ['z', 'y'].includes(input.key.toLowerCase()),
      );
    });
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.on('close', (event) => {
      if (!closeGuard) return;
      closeConfirmed = confirmClose();
      if (!closeConfirmed) event.preventDefault();
    });
    window.webContents.on('will-prevent-unload', (event) => {
      if (closeConfirmed || confirmClose()) event.preventDefault();
    });
    window.webContents.on('did-finish-load', () => { closeGuard = false; textEditing = false; });
    window.loadFile(path.join(__dirname, '../dist/index.html')).catch((error) => {
      console.error('[renderer]', error);
      app.quit();
    });

    const resources = process.resourcesPath;
    try {
      backend = startBackend({
        getAiKey: () => aiSettings.key(),
        java: app.isPackaged
          ? path.join(resources, 'runtime', 'bin', 'java.exe')
          : path.join(process.env.JAVA_HOME, 'bin', 'java.exe'),
        jar: app.isPackaged
          ? path.join(resources, 'backend', 'questweaver.jar')
          : path.join(__dirname, '../../backend/build/libs/questweaver.jar'),
        dataDir: path.join(app.getPath('userData'), 'data'),
        onStatus(nextStatus) {
          status = nextStatus;
          publishStatus();
        },
      });
      questFiles = createQuestFiles({ dialog, downloads: () => app.getPath('downloads'), request: (...args) => backend.request(...args) });
    } catch (error) {
      console.error('[backend setup]', error);
      status = { state: 'failed', message: '백엔드 실행 환경 또는 데이터 폴더를 확인하세요.' };
      publishStatus();
    }
  });

  app.on('window-all-closed', () => app.quit());
  // A cancelled window close must leave Java running and the editor usable.
  app.on('will-quit', (event) => {
    if (readyToQuit) return;
    stopping = true;
    if (!backend) return;
    event.preventDefault();
    void backend.stop().then(() => {
      if (readyToQuit) return;
      readyToQuit = true;
      app.quit();
    });
  });
}
