const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const { spawn } = require('child_process');
const crypto = require('crypto');
const http = require('http');
const net = require('net');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT, 'backend');
const PORT = Number(process.env.PORT) || 5000;
const APP_URL = `http://localhost:${PORT}`;

const MYSQL_BIN = path.join(
  process.env.LOCALAPPDATA || '',
  'MySQL',
  'PFiles64',
  'MySQL',
  'MySQL Server 8.4',
  'bin',
  'mysqld.exe',
);
const MYSQL_DATA = path.join(process.env.LOCALAPPDATA || '', 'MySQL', 'data');

let mainWindow = null;
let mysqlProc = null;
let backendProc = null;
let lastStartupError = '';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function getEnvPath() {
  if (!app.isPackaged) {
    const devEnv = path.join(BACKEND_DIR, '.env');
    if (fs.existsSync(devEnv)) return devEnv;
  }
  const userDir = app.getPath('userData');
  fs.mkdirSync(userDir, { recursive: true });
  return path.join(userDir, '.env');
}

function parseEnvFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return map;
}

function ensureEnvFile() {
  const envPath = getEnvPath();
  if (!fs.existsSync(envPath)) {
    const secret = crypto.randomBytes(48).toString('hex');
    const defaults = [
      `PORT=${PORT}`,
      `CLIENT_URL=http://localhost:${PORT}`,
      'DB_HOST=localhost',
      'DB_PORT=3306',
      'DB_USER=root',
      'DB_PASSWORD=',
      'DB_NAME=attendify',
      `JWT_SECRET=${secret}`,
      'JWT_EXPIRES_IN=8h',
      'ADMIN_NAME=Admin',
      'ADMIN_EMAIL=admin@attendify.local',
      'ADMIN_PASSWORD=ChangeMe@123',
      'FIREBASE_PROJECT_ID=',
      'FIREBASE_ALLOWED_EMAILS=',
    ].join('\n');
    fs.writeFileSync(envPath, `${defaults}\n`, 'utf8');
  }
  return envPath;
}

function writeEnvUpdates(updates) {
  const envPath = ensureEnvFile();
  const existing = parseEnvFile(envPath);
  const merged = {
    PORT: String(PORT),
    CLIENT_URL: `http://localhost:${PORT}`,
    JWT_SECRET: existing.JWT_SECRET || crypto.randomBytes(48).toString('hex'),
    JWT_EXPIRES_IN: existing.JWT_EXPIRES_IN || '8h',
    ADMIN_NAME: existing.ADMIN_NAME || 'Admin',
    ...existing,
    ...updates,
  };
  const body = Object.entries(merged).map(([k, v]) => `${k}=${v ?? ''}`).join('\n');
  fs.writeFileSync(envPath, `${body}\n`, 'utf8');
  return envPath;
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => resolve(false));
    socket.connect(port, host);
  });
}

function checkBackendHealth() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/api/health`, { timeout: 1000 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function waitFor(fn, timeoutMs = 15000, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
}

async function tryStartLocalMySql() {
  if (await isPortOpen(3306)) return;
  if (!fs.existsSync(MYSQL_BIN) || !fs.existsSync(MYSQL_DATA)) return;
  mysqlProc = spawn(MYSQL_BIN, [`--datadir=${MYSQL_DATA}`, '--port=3306', '--bind-address=127.0.0.1'], {
    windowsHide: true,
    stdio: 'ignore',
  });
  await waitFor(() => isPortOpen(3306), 12000);
}

async function startBackend() {
  if (await checkBackendHealth()) return;
  const envPath = ensureEnvFile();
  if (backendProc && !backendProc.killed) {
    backendProc.kill();
    backendProc = null;
  }

  // Use Electron's bundled Node runtime so target devices do not need Node.js installed
  backendProc = spawn(process.execPath, ['server.js'], {
    cwd: BACKEND_DIR,
    windowsHide: true,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      ATTENDIFY_ENV_PATH: envPath,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  backendProc.stderr.on('data', (d) => { stderr += d.toString(); });

  let exitedEarly = false;
  backendProc.once('exit', () => { exitedEarly = true; });

  const ready = await waitFor(async () => exitedEarly || (await checkBackendHealth()), 18000);
  if (!ready || exitedEarly || !(await checkBackendHealth())) {
    throw new Error(stderr.trim() || `Could not start Attendify API / connect to MySQL on port ${PORT}.`);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Attendify — Smart Biometric Attendance',
    autoHideMenuBar: true,
    backgroundColor: '#f5f8fd',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('attendify:get-config', () => ({
  config: parseEnvFile(ensureEnvFile()),
  lastError: lastStartupError,
}));

ipcMain.handle('attendify:save-and-launch', async (event, updates) => {
  try {
    writeEnvUpdates(updates);
    await startBackend();
    lastStartupError = '';
    if (mainWindow) await mainWindow.loadURL(APP_URL);
    return { ok: true };
  } catch (err) {
    lastStartupError = err.message;
    return { ok: false, error: err.message };
  }
});

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media' || permission === 'fullscreen') return callback(true);
    return callback(false);
  });

  createWindow();
  try {
    await tryStartLocalMySql();
    await startBackend();
    await mainWindow.loadURL(APP_URL);
  } catch (err) {
    lastStartupError = err.message;
    await mainWindow.loadFile(path.join(__dirname, 'setup.html'));
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (backendProc && !backendProc.killed) {
    backendProc.kill();
    backendProc = null;
  }
  if (mysqlProc && !mysqlProc.killed) {
    mysqlProc.kill();
    mysqlProc = null;
  }
});
