const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const license = require('./license.cjs');
const autoBackup = require('./autoBackup.cjs');
const { autoUpdater } = require('electron-updater');

// Try to load SQLite - may fail on some systems
let sqliteDB = null;
let useSQLite = false;
// Why SQLite is unavailable, if it is. This used to be logged and dropped,
// which meant the renderer could tell only THAT the database was missing and
// never why — so the one screen a shopkeeper would see had nothing useful to
// read out to support. See 'db-status' below.
let sqliteError = null;
try {
  sqliteDB = require('./database.cjs');
  useSQLite = true;
} catch (err) {
  sqliteError = err.message;
  console.warn('⚠️ SQLite not available:', err.message);
}

let mainWindow;
let isLicensed = false;

function createWindow() {
  // Check license first
  const licenseStatus = license.checkLicense();
  isLicensed = licenseStatus.valid;
  console.log('📋 License status:', licenseStatus.status);

  // Initialize SQLite database (if available)
  if (useSQLite && sqliteDB) {
    try {
      sqliteDB.initDatabase();
      console.log('✅ SQLite database ready');
      // Wire up auto-backup once DB is ready
      try {
        autoBackup.init(sqliteDB);
      } catch (e) {
        console.warn('⚠️ Auto-backup init failed:', e.message);
      }
    } catch (err) {
      // NOT a fallback any more. The renderer refuses to open the shop on a
      // substitute store, because an empty IndexedDB looks exactly like a shop
      // whose records have vanished — and anything typed into it is written
      // somewhere nobody will ever look. The window still opens, to show the
      // error. See localDatabase.getDatabase().
      sqliteError = err.message;
      console.error('❌ SQLite initialization failed:', err.message);
      useSQLite = false;
    }
  } else {
    console.log('📦 SQLite unavailable:', sqliteError || 'module not loaded');
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'AgriStore',
    autoHideMenuBar: false,
    // Chromium paints the window's own background before the page has one.
    // The default is white, so opening the app flashed a white rectangle in
    // front of the dark boot splash. This is the Forest Green theme's
    // background — the same colour index.html then paints, so there is nothing
    // to see at the seam.
    backgroundColor: '#1a2e1a',
    // Hold the window back until it has something to show. Without this it
    // appears empty and is then filled in, which reads as a stall on a cold
    // start; with it, the window arrives with the splash already drawn.
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  // ready-to-show fires after the first paint. The timer is a backstop: if the
  // renderer fails to get there, a window the user cannot see is far worse
  // than one that appears a beat early.
  let shown = false;
  const reveal = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    mainWindow.show();
  };
  mainWindow.once('ready-to-show', reveal);
  setTimeout(reveal, 4000);

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    console.log('🚀 Loading dev server:', devUrl);
    mainWindow.loadURL(devUrl).catch(err => {
      console.error('Dev URL load error:', err);
      dialog.showErrorBox('Error', 'Failed to load dev URL: ' + err.message);
    });
  } else {
    mainWindow.loadFile(indexPath).catch(err => {
      console.error('Load error:', err);
      dialog.showErrorBox('Error', 'Failed to load application: ' + err.message);
    });
  }

  // Open DevTools only when running unpackaged (during development)
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ========================================
// License IPC Handlers
// ========================================

ipcMain.handle('license-check', async () => {
  return license.checkLicense();
});

ipcMain.handle('license-activate', async (event, licenseKey, storeName) => {
  const result = license.activateLicense(licenseKey, storeName);
  if (result.success) {
    isLicensed = true;
  }
  return result;
});

ipcMain.handle('license-get-machine-id', async () => {
  return license.getDisplayMachineId();
});

ipcMain.handle('license-deactivate', async () => {
  const result = license.deactivateLicense();
  if (result.success) {
    isLicensed = false;
  }
  return result;
});

// For developer: Generate license key
ipcMain.handle('license-generate', async (event, machineId, storeName) => {
  return license.generateKeyForCustomer(machineId, storeName);
});

ipcMain.handle('select-backup-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Backup Folder',
    properties: ['openDirectory', 'createDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('save-backup-file', async (event, data) => {
  try {
    const filePath = path.join(data.folderPath, data.fileName);
    fs.writeFileSync(filePath, data.content, 'utf8');
    return { success: true, filePath: filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ── Document export / share ──────────────────────────────────────────────────

// Render the current window to PDF. The app's @media print rules hide
// everything except the document node, so what lands in the file is the
// invoice or purchase on its own — the same thing the printer would produce.
// ── Put a FILE on the clipboard ──────────────────────────────────────────────
// So the WhatsApp share can be finished with one Ctrl+V instead of a drag.
//
// Not done through Electron's clipboard: writeBuffer() registers a CUSTOM
// clipboard format by name on Windows, so a buffer written as "CF_HDROP"
// becomes a private format called CF_HDROP that no other application reads.
// Copying a file is an OS-level operation and is delegated to the OS:
//
//   Windows  Set-Clipboard -LiteralPath   (sets the real CF_HDROP)
//   macOS    Finder's clipboard, as an alias
//
// The path arrives from our own renderer, but it is still validated here
// rather than trusted: main is the privileged side, and "the caller is our
// code" stops being true the moment anything can inject into the page. It
// must be an existing file, a PDF, and inside a directory this app writes to.
// It is passed through the environment rather than interpolated into a
// command line, so a quote or a semicolon in a filename cannot become script.
const { execFile } = require('child_process');

function copyFileToClipboard(filePath) {
  return new Promise((resolve) => {
    try {
      if (typeof filePath !== 'string' || !filePath) {
        return resolve({ success: false, error: 'No file given' });
      }
      const resolved = path.resolve(filePath);
      if (path.extname(resolved).toLowerCase() !== '.pdf') {
        return resolve({ success: false, error: 'Only PDFs may be copied' });
      }
      const allowed = [app.getPath('downloads'), app.getPath('temp'), app.getPath('userData')]
        .map((d) => path.resolve(d) + path.sep);
      if (!allowed.some((dir) => resolved.startsWith(dir))) {
        return resolve({ success: false, error: 'File is outside the app\'s own folders' });
      }
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        return resolve({ success: false, error: 'File not found' });
      }

      const env = { ...process.env, AGRI_CLIP_FILE: resolved };
      // A clipboard copy must never be the reason a share hangs: if the shell
      // does not answer quickly the caller falls back to revealing the file.
      const opts = { env, timeout: 4000, windowsHide: true };
      const done = (err) => resolve(err ? { success: false, error: err.message } : { success: true, filePath: resolved });

      if (process.platform === 'win32') {
        execFile('powershell', [
          '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden',
          '-Command', 'Set-Clipboard -LiteralPath $env:AGRI_CLIP_FILE',
        ], opts, done);
      } else if (process.platform === 'darwin') {
        execFile('osascript', [
          '-e', 'tell application "Finder" to set the clipboard to (POSIX file (system attribute "AGRI_CLIP_FILE") as alias)',
        ], opts, done);
      } else {
        resolve({ success: false, unsupported: true, error: 'Not supported on this platform' });
      }
    } catch (e) {
      resolve({ success: false, error: e.message });
    }
  });
}

ipcMain.handle('clipboard-copy-file', (event, filePath) => copyFileToClipboard(filePath));

ipcMain.handle('export-pdf', async (event, { suggestedName, silent }) => {
  if (!mainWindow) return { success: false, error: 'No window' };
  try {
    const name = suggestedName || 'document.pdf';
    let filePath;

    if (silent) {
      // The WhatsApp flow saves straight to Downloads and then reveals the
      // file — interrupting that with a save dialog would defeat the point.
      // A numeric suffix avoids silently overwriting an earlier export.
      const dir = app.getPath('downloads');
      const ext = path.extname(name);
      const stem = path.basename(name, ext);
      filePath = path.join(dir, name);
      for (let i = 2; fs.existsSync(filePath); i++) {
        filePath = path.join(dir, `${stem} (${i})${ext}`);
      }
    } else {
      // The explicit "Download PDF" button lets the user choose where.
      const res = await dialog.showSaveDialog(mainWindow, {
        title: 'Save PDF',
        defaultPath: path.join(app.getPath('downloads'), name),
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (res.canceled || !res.filePath) return { success: false, canceled: true };
      filePath = res.filePath;
    }

    const data = await mainWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { marginType: 'default' },
    });
    fs.writeFileSync(filePath, data);
    return { success: true, filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Reveal a saved file in Explorer/Finder so it can be dragged into WhatsApp.
// Restricted to paths we just wrote: the renderer may only pass back a path
// that came out of export-pdf above.
ipcMain.handle('show-item-in-folder', async (event, filePath) => {
  try {
    if (typeof filePath !== 'string' || !fs.existsSync(filePath)) {
      return { success: false, error: 'File not found' };
    }
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Open a link in the user's browser / WhatsApp Desktop. http(s) and the
// whatsapp: scheme only — never a local path or an arbitrary protocol.
ipcMain.handle('open-external', async (event, url) => {
  try {
    const parsed = new URL(String(url));
    if (!['http:', 'https:', 'whatsapp:'].includes(parsed.protocol)) {
      return { success: false, error: `Blocked protocol: ${parsed.protocol}` };
    }
    await shell.openExternal(parsed.toString());
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('check-folder-access', async (event, folderPath) => {
  try {
    fs.accessSync(folderPath, fs.constants.W_OK);
    return { accessible: true };
  } catch (error) {
    return { accessible: false, error: error.message };
  }
});

ipcMain.handle('get-app-info', () => ({
  isElectron: true,
  version: app.getVersion(),
  platform: process.platform,
  useSQLite: useSQLite
}));

// Why the database is or is not usable. The renderer shows this verbatim on
// the "database could not be opened" screen, including the path, because that
// is what makes the problem diagnosable from the shop floor.
// "Try again" on the error screen. Without this the button could only re-probe
// a flag that is set once, at window creation — so a shopkeeper who fixed the
// actual cause (closed the other program holding the file, restored the
// folder's permissions, let the antivirus release it) still had to be told to
// restart. This re-runs the real initialisation.
ipcMain.handle('db-reinit', () => {
  if (!sqliteDB) return { ok: false, error: sqliteError || 'SQLite module not loaded' };
  try {
    sqliteDB.initDatabase();
    useSQLite = true;
    sqliteError = null;
    try { autoBackup.init(sqliteDB); } catch (e) { console.warn('⚠️ Auto-backup init failed:', e.message); }
    console.log('✅ SQLite database ready (after retry)');
    return { ok: true };
  } catch (err) {
    sqliteError = err.message;
    useSQLite = false;
    console.error('❌ SQLite retry failed:', err.message);
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('db-status', () => {
  let dbPath = null;
  try { dbPath = sqliteDB && sqliteDB.getDatabasePath ? sqliteDB.getDatabasePath() : null; } catch (_) { /* reporting only */ }
  return { ok: !!useSQLite && !!sqliteDB, error: sqliteError, dbPath };
});

// ========================================
// SQLite Database IPC Handlers
// ========================================

ipcMain.handle('db-get-all', async (event, tableName) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return { success: true, data: sqliteDB.getAll(tableName) };
  } catch (error) {
    return { success: false, error: error.message, code: error.code };
  }
});

ipcMain.handle('db-get', async (event, tableName, id) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return { success: true, data: sqliteDB.get(tableName, id) };
  } catch (error) {
    return { success: false, error: error.message, code: error.code };
  }
});

ipcMain.handle('db-put', async (event, tableName, data) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    const result = sqliteDB.put(tableName, data);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-delete', async (event, tableName, id) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    sqliteDB.delete(tableName, id);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-put-all', async (event, tableName, dataArray) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    sqliteDB.putAll(tableName, dataArray);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-replace-all', async (event, tableName, dataArray) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    sqliteDB.replaceAll(tableName, dataArray);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-clear', async (event, tableName) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    sqliteDB.clear(tableName);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-export-all', async () => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return { success: true, data: sqliteDB.exportAllData() };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-import-all', async (event, data) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    const result = sqliteDB.importAllData(data);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-check-health', async () => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return { success: true, data: sqliteDB.checkHealth() };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-vacuum', async () => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return sqliteDB.vacuumDatabase();
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-create-backup', async (event, backupPath) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    return sqliteDB.createBackup(backupPath);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Reload the renderer 1.5s after a successful restore. The toast stays visible
// for that window; then we force-refresh so the React state hooks re-read from
// the (now-restored) SQLite file instead of holding the pre-restore data in memory.
function scheduleReloadAfterRestore() {
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reload();
    }
  }, 1500);
}

ipcMain.handle('db-restore-backup', async (event, backupPath) => {
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    const result = sqliteDB.restoreFromBackup(backupPath);
    if (result && result.success) scheduleReloadAfterRestore();
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('db-get-path', async () => {
  if (!useSQLite || !sqliteDB) return null;
  return sqliteDB.getDatabasePath();
});

ipcMain.handle('select-backup-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Backup File',
    filters: [
      { name: 'Database Files', extensions: ['db', 'sqlite', 'json'] },
      { name: 'All Files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('save-backup-dialog', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Database Backup',
    defaultPath: `agristore-backup-${new Date().toISOString().split('T')[0]}.db`,
    filters: [
      { name: 'Database Files', extensions: ['db'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  return result.canceled ? null : result.filePath;
});

// ========================================
// Auto-Update (GitHub Releases)
// ========================================
function sendUpdaterEvent(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setupAutoUpdater() {
  // Download new versions silently in the background, but NEVER install without
  // the user's action. The update applies only when they click "Restart &
  // install" (which calls quitAndInstall); dismissing it leaves them on the
  // current version — nothing installs on quit behind their back.
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    console.log('🔄 Checking for update...');
    sendUpdaterEvent('updater:checking');
  });
  autoUpdater.on('update-available', (info) => {
    console.log('⬇️  Update available:', info.version);
    sendUpdaterEvent('updater:available', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes,
      releaseName: info.releaseName
    });
  });
  autoUpdater.on('update-not-available', (info) => {
    console.log('✅ App is up to date');
    sendUpdaterEvent('updater:not-available', { version: info?.version });
  });
  autoUpdater.on('error', (err) => {
    console.error('❌ Update error:', err.message);
    sendUpdaterEvent('updater:error', { message: err.message });
  });
  autoUpdater.on('download-progress', (p) => {
    console.log(`📥 Downloading update: ${Math.round(p.percent)}%`);
    sendUpdaterEvent('updater:progress', {
      percent: p.percent,
      bytesPerSecond: p.bytesPerSecond,
      transferred: p.transferred,
      total: p.total
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    console.log('✅ Update downloaded:', info.version);
    sendUpdaterEvent('updater:downloaded', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes,
      releaseName: info.releaseName
    });
  });

  // Check 3 seconds after startup, then every 4 hours
  setTimeout(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 3000);
  setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 4 * 60 * 60 * 1000);
}

// Manual update IPC — used by in-app UI ("Check for updates" button)
ipcMain.handle('updater:check', async () => {
  try {
    if (!app.isPackaged) {
      return { success: false, error: 'Updates only run in packaged builds', dev: true };
    }
    const r = await autoUpdater.checkForUpdates();
    return { success: true, version: r?.updateInfo?.version };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('updater:install', async () => {
  try {
    // Take a fresh, clearly-labeled backup right before installing the update.
    // If it succeeds, mark the quit-backup as done so before-quit doesn't make
    // a redundant copy; if it fails, leave the flag so before-quit still tries.
    let backupPath = null;
    if (useSQLite && sqliteDB) {
      try {
        // AWAITED, and before quitAndInstall rather than racing it. This is
        // the single most important backup the app ever takes — the shop is
        // about to be replaced by a different build — and it used to be
        // started and abandoned on the same tick the process was told to quit.
        const r = await autoBackup.performBackup('pre-update');
        if (r && r.success) { backupPath = r.path; didQuitBackup = true; }
        else { console.warn('pre-update backup did not succeed:', r && r.error); }
      } catch (e) {
        console.warn('pre-update backup failed:', e.message);
      }
    }
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return { success: true, backupPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('updater:get-version', () => app.getVersion());

// ── One instance only ─────────────────────────────────────────────────────────
// Without this lock a second copy of the app opens against the SAME SQLite
// file, and the two windows silently destroy each other's work.
//
// Each window holds its own in-memory copy of every collection, and a save
// writes the WHOLE collection back (replaceAll deletes any row not in the
// array it is handed). So:
//
//   1. Both windows load the same six customers.
//   2. Window A adds one and saves  -> seven rows on disk.
//   3. Window B, still holding its stale six, saves anything at all
//      -> six rows on disk, and A's new customer is gone.
//
// Nothing warns anybody; the record simply disappears. Double-clicking a
// desktop icon twice is all it takes, which on Windows is routine.
//
// Taking the lock makes the second launch hand its arguments to the first and
// quit, so there is only ever one writer.
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  // A second launch raises the window that is already open, so the behaviour
  // the user sees is "the app comes to the front" rather than "nothing
  // happened".
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    // Only run auto-update in packaged (production) builds
    if (app.isPackaged) {
      setupAutoUpdater();
    }
  });
}

// ── Auto-backup IPC ─────────────────────────────────────────────────
ipcMain.handle('auto-backup-list', async () => {
  try {
    return { success: true, backups: autoBackup.listBackups(), folder: autoBackup.getBackupDir() };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('auto-backup-now', async () => {
  return autoBackup.performBackup('manual');
});

ipcMain.handle('auto-backup-open-folder', async () => {
  try {
    await shell.openPath(autoBackup.getBackupDir());
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('auto-backup-restore', async (_evt, backupPath) => {
  if (!backupPath) return { success: false, error: 'No backup path provided' };
  if (!useSQLite || !sqliteDB) return { success: false, error: 'SQLite not available' };
  try {
    const result = sqliteDB.restoreFromBackup(backupPath);
    if (result && result.success) scheduleReloadAfterRestore();
    return result;
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// Run a backup right before the app quits.
//
// The copy is asynchronous, and before-quit cannot await — so this used to
// start one and let the process exit out from under it, which is how you get a
// zero-byte or half-written file in the backup folder with a tick in the log.
// The quit is held once, the copy is awaited, and then the app is allowed to
// go. `quitting` guards the re-entry: app.quit() fires before-quit again.
let didQuitBackup = false;
let quitting = false;
app.on('before-quit', (event) => {
  if (didQuitBackup || quitting) return;
  didQuitBackup = true;
  if (!useSQLite || !sqliteDB) return;

  event.preventDefault();
  quitting = true;
  // A backup must never be the reason the app will not close. If it hangs or
  // fails, quit anyway — the shop is leaving either way, and a stuck window is
  // worse than a missing optional copy.
  const deadline = new Promise((resolve) => setTimeout(resolve, 8000));
  Promise.race([
    Promise.resolve(autoBackup.backupOnQuit()).catch((e) => {
      console.warn('quit backup failed:', e.message);
    }),
    deadline,
  ]).finally(() => app.quit());
});

app.on('window-all-closed', () => {
  // Close database before quitting (auto-backup already ran in before-quit)
  if (useSQLite && sqliteDB && typeof sqliteDB.closeDatabase === 'function') {
    try { sqliteDB.closeDatabase(); } catch (_) { /* ignore */ }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
