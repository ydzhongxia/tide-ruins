'use strict';

const { app, BrowserWindow, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

app.setAppUserModelId('com.jingjing.tideruins');
app.setName('潮汐遗迹');
const userDataDir = process.env.TIDE_RUINS_USER_DATA || path.join(process.env.APPDATA || app.getPath('appData'), 'TideRuins');
fs.mkdirSync(userDataDir, { recursive: true });
app.setPath('userData', userDataDir);

let win = null;

function makeWindow() {
  const work = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.max(960, Math.min(1440, work.width - 64));
  const height = Math.max(640, Math.min(960, work.height - 64));
  win = new BrowserWindow({
    width,
    height,
    minWidth: 960,
    minHeight: 640,
    useContentSize: true,
    show: false,
    center: true,
    title: '潮汐遗迹',
    backgroundColor: '#061622',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true,
      backgroundThrottling: false,
    },
  });

  win.setMenu(null);
  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  // F11 toggles full screen; the game itself owns every other key.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    const here = pathToFileURL(path.join(__dirname, 'app', 'index.html')).href;
    if (url !== here) event.preventDefault();
  });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    makeWindow();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
