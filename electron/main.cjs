/**
 * FIRST ROUTE — программа для компьютера (Electron).
 * Окно показывает тот же сайт, что и в браузере, через локальный сервер (server.cjs).
 * Библиотека LDraw: папка, выбранная в гараже, иначе ldraw рядом с программой.
 */
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { startServer } = require('./server.cjs');

// Видеокарта: старые драйверы Chrome помещает в «чёрный список» и рисует 3D процессором —
// это десятки миллисекунд на кадр и пустой экран. Разрешаем видеокарту и на ноутбуках с двумя
// видеокартами просим мощную.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('force_high_performance_gpu');

// Папка данных — прежняя (до переименования программы), чтобы не потерять гараж и проекты
app.setPath('userData', path.join(app.getPath('appData'), 'FLL Route Studio'));

const configFile = () => path.join(app.getPath('userData'), 'config.json');

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile(), 'utf8'));
  } catch {
    return {};
  }
}

function writeConfig(patch) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify({ ...readConfig(), ...patch }, null, 2));
}

const hasLibrary = (dir) => Boolean(dir) && fs.existsSync(path.join(dir, 'LDConfig.ldr'));

function ldrawDir() {
  const candidates = [readConfig().ldraw, path.join(process.resourcesPath ?? '', 'ldraw'), path.join(__dirname, '..', 'public', 'ldraw')];
  return candidates.find(hasLibrary) ?? null;
}

let win = null;

async function createWindow() {
  const dist = app.isPackaged ? path.join(__dirname, '..', 'dist') : path.join(__dirname, '..', 'dist');
  const { url } = await startServer(dist, ldrawDir);
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#070a10',
    title: 'FIRST ROUTE',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    fullscreenable: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  // внешние ссылки — в обычном браузере
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    shell.openExternal(target);
    return { action: 'deny' };
  });
  // весь экран: F11 в любой момент; состояние запоминается до следующего запуска
  const setFull = (on) => {
    win.setFullScreen(on);
    writeConfig({ fullscreen: on });
  };
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      setFull(!win.isFullScreen());
    }
  });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false));
  ipcMain.removeHandler('is-fullscreen');
  ipcMain.handle('is-fullscreen', () => win.isFullScreen());
  ipcMain.removeHandler('toggle-fullscreen');
  ipcMain.handle('toggle-fullscreen', () => {
    setFull(!win.isFullScreen());
    return win.isFullScreen();
  });
  win.once('ready-to-show', () => {
    win.maximize();
    if (readConfig().fullscreen) win.setFullScreen(true);
    win.show();
  });
  win.loadURL(url);
}

ipcMain.handle('choose-ldraw', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Папка библиотеки LDraw (внутри LDConfig.ldr, parts, p)',
    properties: ['openDirectory'],
  });
  if (res.canceled || !res.filePaths[0]) return { ok: false };
  const dir = res.filePaths[0];
  if (!hasLibrary(dir)) {
    dialog.showMessageBox(win, { type: 'warning', message: 'В этой папке нет LDConfig.ldr. Выберите распакованную библиотеку LDraw (complete.zip с library.ldraw.org).' });
    return { ok: false };
  }
  writeConfig({ ldraw: dir });
  win.reload();
  return { ok: true, dir };
});

ipcMain.handle('ldraw-status', () => ({ dir: ldrawDir() }));

/* ---------------- Связь с BrickLink Studio ----------------
 * Робот из гаража записывается в папку программы (robots/<id>.io) и открывается в Studio
 * (программа, связанная с .io в Windows). Папка под наблюдением: как только Studio сохранит
 * файл, новая версия уходит в игру и робот в гараже обновляется сам. */
const robotsDir = () => path.join(app.getPath('userData'), 'robots');
const watchers = new Map();
const STUDIO_URL = 'https://www.bricklink.com/v3/studio/download.page';

function watchRobot(id, file) {
  watchers.get(id)?.close();
  let timer = null;
  let last = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
  const w = fs.watch(path.dirname(file), (_event, name) => {
    if (name !== path.basename(file)) return;
    clearTimeout(timer);
    // Studio пишет файл в несколько приёмов — ждём, пока он перестанет меняться
    timer = setTimeout(() => {
      try {
        const stat = fs.statSync(file);
        if (!stat.size || stat.mtimeMs === last) return;
        last = stat.mtimeMs;
        const bytes = fs.readFileSync(file);
        win?.webContents.send('studio-changed', { id, bytes, mtime: stat.mtimeMs });
      } catch {
        /* файл ещё занят — дождёмся следующего события */
      }
    }, 900);
  });
  watchers.set(id, w);
}

ipcMain.handle('studio-open', async (_e, { id, fileName, bytes }) => {
  const ext = path.extname(fileName || '.io') || '.io';
  fs.mkdirSync(robotsDir(), { recursive: true });
  const file = path.join(robotsDir(), `${id}${ext}`);
  fs.writeFileSync(file, Buffer.from(bytes));
  watchRobot(id, file);
  const error = await shell.openPath(file);
  if (error) return { ok: false, file, error, download: STUDIO_URL };
  return { ok: true, file };
});

ipcMain.handle('studio-stop', (_e, id) => {
  watchers.get(id)?.close();
  watchers.delete(id);
});

ipcMain.handle('studio-get-url', () => STUDIO_URL);

// Одна копия программы: вторая открыла бы другой порт и не увидела сохранения первой
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(createWindow);
}
app.on('window-all-closed', () => app.quit());
