import { app, BrowserWindow, session } from 'electron';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const devAddress = !app.isPackaged ? process.env.MASOI_DESKTOP_DEV_URL : undefined;
const devUrl = devAddress ? new URL(devAddress) : undefined;
const developerPage = devUrl?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(devUrl.hostname)
  ? devUrl : undefined;
const clientPath = app.isPackaged
  ? join(process.resourcesPath, 'client', 'index.html')
  : fileURLToPath(new URL('../../client/dist/index.html', import.meta.url));
const iconPath = app.isPackaged
  ? join(process.resourcesPath, 'icon.png')
  : fileURLToPath(new URL('../build/icon.png', import.meta.url));

app.setName('Ma Sói');

async function openWindow(): Promise<void> {
  const window = new BrowserWindow({
    title: 'Ma Sói', width: 1280, height: 800, minWidth: 380, minHeight: 640,
    backgroundColor: '#0e1a2b', icon: iconPath, show: false, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  window.once('ready-to-show', () => window.show());
  if (developerPage) await window.loadURL(developerPage.href);
  else await window.loadFile(clientPath);
}

void app.whenReady().then(async () => {
  app.dock?.setIcon(iconPath);
  const renderer = session.defaultSession;
  renderer.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  renderer.setPermissionCheckHandler(() => false);
  renderer.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url);
    const localFile = url.protocol === 'file:' && url.hostname === '';
    const socket = details.resourceType === 'webSocket' && (url.protocol === 'ws:' || url.protocol === 'wss:');
    const developmentAsset = developerPage !== undefined && url.origin === developerPage.origin;
    callback({ cancel: !localFile && !socket && !developmentAsset });
  });
  await openWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void openWindow().catch(handleLoadError);
  });
}).catch(handleLoadError);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function handleLoadError(error: unknown): void {
  console.error('Không thể mở Ma Sói.', error);
  app.exit(1);
}
