import { app, BrowserWindow, dialog, ipcMain, screen, shell, Tray, Menu, powerMonitor, nativeImage, Notification } from 'electron';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import readline from 'node:readline';
import {
  DEFAULT_ROOM,
  defaultOverlaySettings,
  normalizeOverlaySettings,
  normalizeRoom,
  type OverlaySettings,
} from '@brickwinter/shared';
import { findUpdate, installUpdate, type LatestRelease } from './updater';
import { loadSettings, saveSettings } from './settings';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

let tray: Tray | null = null;
let overlayWindow: BrowserWindow | null = null;
let editorWindow: BrowserWindow | null = null;
let roomWindow: BrowserWindow | null = null;
let settings: OverlaySettings = defaultOverlaySettings();

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';
let quitting = false;
let update: LatestRelease | null = null;

/*
 * Window level. A `type: 'desktop'` window sits *below* Finder's desktop-icon
 * layer, which spans the whole screen and swallows every click. One level
 * above the icons we are still beneath every normal app window, but clicks on
 * the visible desktop can reach the snow. Fallback = macOS's usual value.
 */
let desktopIconLevel = -2147483603;

function applyOverlayLevel(win: BrowserWindow): void {
  if (!isMac) return;
  try {
    win.setAlwaysOnTop(true, 'normal', desktopIconLevel + 1);
  } catch (error) {
    console.error('Could not set overlay window level', error);
  }
}

/* ---------- other apps' window rectangles (snow piles on their tops) ---------- */

type Rect = [id: number, x: number, y: number, w: number, h: number];
let winwatch: ChildProcess | null = null;
let lastWindows: Rect[] = [];

function localWindows(): Rect[] {
  const wa = screen.getPrimaryDisplay().workArea;
  return lastWindows.map(([id, x, y, w, h]) => [id, x - wa.x, y - wa.y, w, h]);
}

function sendWindows(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.webContents.send('world:windows', localWindows());
}

/** Windows reports physical pixels; the overlay works in DIPs like macOS. */
function toDip(rects: Rect[]): Rect[] {
  if (!isWin) return rects;
  return rects.map(([id, x, y, w, h]) => {
    const r = screen.screenToDipRect(null, { x, y, width: w, height: h });
    return [id, r.x, r.y, r.width, r.height];
  });
}

/**
 * Starts the native helper (winwatch on macOS, winwatch.exe on Windows). It
 * streams other apps' window rectangles; on Windows it also keeps the snow
 * window layered just above the desktop.
 */
function startWinwatch(): void {
  if ((!isMac && !isWin) || winwatch || !overlayWindow) return;
  // packaged: executables can't run from inside app.asar, so it is unpacked
  const bin = path
    .join(__dirname, isWin ? 'winwatch.exe' : 'winwatch')
    .replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
  if (!existsSync(bin)) {
    console.warn('winwatch helper missing: snow will not pile on windows (run npm run build:native)');
    return;
  }
  const args = [String(process.pid)];
  if (isWin) {
    const handle = overlayWindow.getNativeWindowHandle();
    args.push(String(handle.length >= 8 ? handle.readBigUInt64LE(0) : handle.readUInt32LE(0)));
  }
  args.push('50');
  const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  winwatch = child;
  readline.createInterface({ input: child.stdout! }).on('line', (line) => {
    try {
      const msg = JSON.parse(line) as { levels?: { desktopIcon: number }; layer?: string; w?: Rect[] };
      if (msg.levels) {
        desktopIconLevel = msg.levels.desktopIcon;
        if (overlayWindow) applyOverlayLevel(overlayWindow);
      }
      if (msg.layer) console.log(`winwatch layer: ${msg.layer}`);
      if (msg.w) {
        lastWindows = toDip(msg.w);
        sendWindows();
      }
    } catch {
      /* ignore partial lines */
    }
  });
  child.on('exit', () => {
    winwatch = null;
  });
}

/* ---------- cursor feed for smart click-through ---------- */

let cursorTimer: NodeJS.Timeout | null = null;
let lastCursor = '';

function updateCursorFeed(): void {
  const want = settings.interactionMode === 'smart' && settings.snowEnabled;
  if (want && !cursorTimer) {
    cursorTimer = setInterval(() => {
      if (!overlayWindow || overlayWindow.isDestroyed()) return;
      const p = screen.getCursorScreenPoint();
      const wa = screen.getPrimaryDisplay().workArea;
      const key = `${p.x},${p.y}`;
      if (key === lastCursor) return;
      lastCursor = key;
      overlayWindow.webContents.send('world:cursor', { x: p.x - wa.x, y: p.y - wa.y });
    }, 33);
  } else if (!want && cursorTimer) {
    clearInterval(cursorTimer);
    cursorTimer = null;
    overlayWindow?.setIgnoreMouseEvents(true, { forward: true });
  }
}

function resolvePreload(): string {
  return path.join(__dirname, 'preload.js');
}

function resolveHtml(route: string): { file?: string; url?: string } {
  if (DEV_URL) return { url: `${DEV_URL}/${route}` };
  const file = path.join(__dirname, '..', 'dist', 'index.html');
  return { file: existsSync(file) ? file : undefined };
}

function createOverlayWindow(): BrowserWindow {
  const wa = screen.getPrimaryDisplay().workArea;
  const win = new BrowserWindow({
    x: wa.x,
    y: wa.y,
    width: wa.width,
    height: wa.height,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    // macOS: the desktop layer. Windows: a tool window (no taskbar or Alt+Tab
    // entry); winwatch.exe then tucks it just above the desktop.
    type: isMac ? 'desktop' : isWin ? 'toolbar' : undefined,
    focusable: false,
    webPreferences: {
      preload: resolvePreload(),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  applyOverlayLevel(win);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.on('did-finish-load', sendWindows);

  const target = resolveHtml('');
  if (target.url) void win.loadURL(target.url);
  else if (target.file) void win.loadFile(target.file);

  win.on('ready-to-show', () => win.showInactive());
  win.on('closed', () => {
    overlayWindow = null;
  });
  return win;
}

function createCompactWindow(route: string, width: number, height: number): BrowserWindow {
  const win = new BrowserWindow({
    width,
    height,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: true,
    resizable: false,
    fullscreenable: false,
    minimizable: true,
    maximizable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: resolvePreload(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const target = resolveHtml(route);
  if (target.url) void win.loadURL(target.url);
  else if (target.file) void win.loadFile(target.file, { hash: route.replace('#', '') });
  win.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
  });
  return win;
}

function showEditor(): void {
  if (!editorWindow) editorWindow = createCompactWindow('#/welcome', 420, 596);
  editorWindow.show();
  editorWindow.focus();
}

function showRoomPicker(): void {
  if (!roomWindow) roomWindow = createCompactWindow('#/room', 340, 220);
  roomWindow.show();
  roomWindow.focus();
}

/**
 * Keep the overlay exactly on the work area: below the menu bar and above
 * the Dock. The work area can change without any display event (the Dock
 * registers after a login launch, or the app started while a full-screen
 * app hid the Dock), so this also runs on a timer and only acts on change.
 */
function repositionOverlay(): void {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const wa = screen.getPrimaryDisplay().workArea;
  const b = overlayWindow.getBounds();
  if (b.x === wa.x && b.y === wa.y && b.width === wa.width && b.height === wa.height) return;
  overlayWindow.setBounds({ x: wa.x, y: wa.y, width: wa.width, height: wa.height });
  sendWindows();
}

function broadcast(channel: string, payload?: unknown): void {
  for (const win of [overlayWindow, editorWindow, roomWindow]) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function applySettings(next: Partial<OverlaySettings>): OverlaySettings {
  settings = normalizeOverlaySettings({ ...settings, ...next });
  saveSettings(settings);
  broadcast('settings:changed', settings);
  buildTrayMenu();
  updateCursorFeed();
  return settings;
}

function buildTrayMenu(): void {
  if (!tray) return;
  const p = settings.profile;
  const privateRoom = settings.room !== DEFAULT_ROOM;
  const menu = Menu.buildFromTemplate([
    {
      label: p ? `❄  ${p.name} · ${p.programme}` : 'Set Up Your Profile…',
      enabled: !p,
      click: showEditor,
    },
    ...(update
      ? ([{ label: `Install Update ${update.version}…`, click: () => void runUpdate() }] as const)
      : []),
    { type: 'separator' },
    {
      label: 'Snow',
      type: 'checkbox',
      checked: settings.snowEnabled,
      click: () => void applySettings({ snowEnabled: !settings.snowEnabled }),
    },
    {
      label: 'Decorations',
      type: 'checkbox',
      checked: settings.decorations,
      click: () => void applySettings({ decorations: !settings.decorations }),
    },
    { type: 'separator' },
    { label: 'Scene', enabled: false },
    {
      label: 'Snow on My Wallpaper',
      type: 'radio',
      checked: settings.backgroundMode === 'overlay',
      click: () => void applySettings({ backgroundMode: 'overlay' }),
    },
    {
      label: 'Winter Night at Jouy-en-Josas',
      type: 'radio',
      checked: settings.backgroundMode === 'full-sky',
      click: () => void applySettings({ backgroundMode: 'full-sky' }),
    },
    { type: 'separator' },
    {
      label: 'Play in the Snow (click snow & players)',
      type: 'checkbox',
      checked: settings.interactionMode === 'smart',
      click: () =>
        void applySettings({ interactionMode: settings.interactionMode === 'smart' ? 'passive' : 'smart' }),
    },
    { type: 'separator' },
    {
      label: 'Snowball Fights Online',
      type: 'checkbox',
      checked: settings.multiplayerEnabled,
      click: () => void applySettings({ multiplayerEnabled: !settings.multiplayerEnabled }),
    },
    {
      label: "Who's Online…",
      enabled: settings.multiplayerEnabled && !!p,
      click: () => overlayWindow?.webContents.send('overlay:show-players'),
    },
    {
      label: privateRoom ? `Room: Private (${settings.room})` : 'Room: Everyone at HEC',
      submenu: [
        {
          label: 'Everyone at HEC',
          type: 'radio',
          checked: !privateRoom,
          click: () => void applySettings({ room: DEFAULT_ROOM }),
        },
        ...(privateRoom
          ? ([{ label: `Private room ${settings.room}`, type: 'radio', checked: true }] as const)
          : []),
        { label: 'Join or Create a Private Room…', click: showRoomPicker },
      ],
    },
    { type: 'separator' },
    { label: 'Edit My Look…', click: showEditor },
    { label: 'Check for Updates…', click: () => void checkUpdates(true) },
    {
      label: isWin ? 'Start with Windows' : 'Launch at Login',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, openAsHidden: true }),
    },
    { type: 'separator' },
    { label: `Quit BrickWinter ${app.getVersion()}`, click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

async function checkUpdates(interactive: boolean): Promise<void> {
  try {
    update = await findUpdate();
  } catch {
    update = null;
  }
  buildTrayMenu();
  if (update && !interactive && Notification.isSupported()) {
    new Notification({ title: 'BrickWinter update', body: `Version ${update.version} is ready — open the ❄ menu to install.` }).show();
  }
  if (!interactive) return;
  if (!update) {
    await dialog.showMessageBox({ message: 'BrickWinter is up to date.', detail: `You have version ${app.getVersion()}.` });
    return;
  }
  await runUpdate();
}

async function runUpdate(): Promise<void> {
  if (!update) return;
  const r = await dialog.showMessageBox({
    message: `Install BrickWinter ${update.version}?`,
    detail: 'It downloads in a few seconds and reopens by itself.',
    buttons: ['Install', 'Later'],
  });
  if (r.response !== 0) return;
  try {
    await installUpdate(update);
  } catch (error) {
    await dialog.showMessageBox({ type: 'warning', message: 'Update failed', detail: String(error) });
  }
}

function createTray(): void {
  if (isMac) {
    const icon = nativeImage
      .createFromPath(path.join(__dirname, '..', 'assets', 'tray-icon-Template.png'))
      .resize({ width: 18, height: 18 });
    icon.setTemplateImage(true);
    tray = new Tray(icon);
  } else {
    // the coloured app icon reads on both light and dark taskbars
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray-icon-win.png')));
    // Windows opens tray menus on right-click only; open it on left-click too
    tray.on('click', () => tray?.popUpContextMenu());
  }
  tray.setToolTip('BrickWinter');
  buildTrayMenu();
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('world:windows-now', () => localWindows());
  ipcMain.handle('settings:set', (_event, partial: Partial<OverlaySettings>) => applySettings(partial));
  ipcMain.handle('editor:close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.hide();
  });

  ipcMain.on('overlay:hover-capture', (event, capture: boolean) => {
    if (!overlayWindow || overlayWindow.webContents !== event.sender) return;
    if (settings.interactionMode !== 'smart') return;
    overlayWindow.setIgnoreMouseEvents(!capture, { forward: true });
  });

  ipcMain.handle('room:submit', (_event, code: string) => {
    const clean = normalizeRoom(code);
    if (clean === DEFAULT_ROOM) return { ok: false as const, error: 'Room code must be 4 letters/digits.' };
    const next = applySettings({ room: clean, multiplayerEnabled: true });
    return { ok: true as const, room: next.room };
  });
  ipcMain.handle('app:login-item', (_event, on: boolean) => {
    app.setLoginItemSettings({ openAtLogin: !!on, openAsHidden: true });
    buildTrayMenu();
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    openAtLogin: app.getLoginItemSettings().openAtLogin,
  }));
}

const APP_ID = 'com.milanrayat.brickwinter';

/**
 * Windows: a Start menu entry carrying our app id. It is how people find
 * BrickWinter again after quitting, and Windows only shows notifications
 * from apps whose id matches a Start menu shortcut.
 */
function ensureStartMenuShortcut(): void {
  if (!isWin || !app.isPackaged) return;
  try {
    const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'BrickWinter.lnk');
    const exe = app.getPath('exe');
    shell.writeShortcutLink(lnk, 'create', {
      target: exe,
      cwd: path.dirname(exe),
      icon: exe,
      iconIndex: 0,
      appUserModelId: APP_ID,
      description: 'Snow on your desktop, with classmates to snowball-fight',
    });
  } catch (error) {
    console.warn('Could not write the Start menu shortcut', error);
  }
}

if (isWin) app.setAppUserModelId(APP_ID);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showEditor();
  });

  app.whenReady().then(() => {
    if (isMac) app.dock.hide();
    ensureStartMenuShortcut();
    settings = loadSettings();
    registerIpc();
    createTray();
    overlayWindow = createOverlayWindow();
    startWinwatch();
    updateCursorFeed();
    if (!settings.profile) showEditor();
    setTimeout(() => void checkUpdates(false), 15_000);
    setInterval(() => void checkUpdates(false), 6 * 60 * 60 * 1000);

    screen.on('display-metrics-changed', repositionOverlay);
    setInterval(repositionOverlay, 2000);
    screen.on('display-removed', repositionOverlay);

    powerMonitor.on('lock-screen', () => broadcast('power:state', 'locked'));
    powerMonitor.on('unlock-screen', () => broadcast('power:state', 'unlocked'));
    powerMonitor.on('suspend', () => broadcast('power:state', 'locked'));
    powerMonitor.on('resume', () => broadcast('power:state', 'unlocked'));
  });

  app.on('before-quit', () => {
    quitting = true;
  });

  app.on('will-quit', () => {
    winwatch?.kill();
  });

  app.on('window-all-closed', () => {
    // Tray app: stay alive until the user quits from the menu.
  });
}
