// AI Gym App for Windows: an Electron shell around the same Expo web export that is hosted on Netlify (D-38).
// The export is served from a privileged custom scheme so the page is a secure, cross-origin isolated origin:
// expo-sqlite on web (wa-sqlite + OPFS) needs SharedArrayBuffer, exactly as on the web host (D-35).
const { app, BrowserWindow, protocol, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const SCHEME = 'aigym';
const HOST = 'app';
const START_URL = `${SCHEME}://${HOST}/`;

// Packaged: resources/web (extraResources). Development: ./web next to this file.
const WEB_ROOT = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, 'web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.riv': 'application/octet-stream',
  '.lottie': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
};

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

// Must run before the app is ready.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

async function readAsset(pathname) {
  const relative = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  const file = path.join(WEB_ROOT, relative);
  if (!file.startsWith(WEB_ROOT)) return null; // no path traversal out of the export
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) return null;
    return { file, body: await fs.readFile(file) };
  } catch {
    return null;
  }
}

async function handle(request) {
  const { host, pathname } = new URL(request.url);
  if (host !== HOST) return new Response('Not found', { status: 404 });
  // SPA fallback (web.output "single"), like Netlify's `/* /index.html 200`.
  const asset = (await readAsset(pathname)) ?? (await readAsset('index.html'));
  if (!asset) return new Response('Web build missing', { status: 500 });
  const type = MIME[path.extname(asset.file).toLowerCase()] ?? 'application/octet-stream';
  return new Response(asset.body, { status: 200, headers: { 'Content-Type': type, ...ISOLATION_HEADERS } });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 600,
    title: 'AI Gym App',
    autoHideMenuBar: true,
    backgroundColor: '#F5F0E6',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  // Links to other sites open in the user's browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  win.loadURL(START_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    protocol.handle(SCHEME, handle);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
