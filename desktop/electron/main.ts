import { app, BrowserWindow, ipcMain, screen, Tray, Menu, powerMonitor, nativeImage } from 'electron';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import readline from 'node:readline';
import {
  defaultOverlaySettings,
  normalizeOverlaySettings,
  type OverlaySettings,
} from '@brickwinter/shared';
import { loadSettings, saveSettings } from './settings';

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

let tray: Tray | null = null;
let overlayWindow: BrowserWindow | null = null;
let editorWindow: BrowserWindow | null = null;
let roomWindow: BrowserWindow | null = null;
let settings: OverlaySettings = defaultOverlaySettings();

const isMac = process.platform === 'darwin';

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

function startWinwatch(): void {
  if (!isMac || winwatch) return;
  const bin = path.join(__dirname, 'winwatch');
  if (!existsSync(bin)) {
    console.warn('winwatch helper missing: snow will not pile on windows (run npm run build:native)');
    return;
  }
  const child = spawn(bin, [String(process.pid), '50'], { stdio: ['ignore', 'pipe', 'inherit'] });
  winwatch = child;
  readline.createInterface({ input: child.stdout! }).on('line', (line) => {
    try {
      const msg = JSON.parse(line) as { levels?: { desktopIcon: number }; w?: Rect[] };
      if (msg.levels) {
        desktopIconLevel = msg.levels.desktopIcon;
        if (overlayWindow) applyOverlayLevel(overlayWindow);
      }
      if (msg.w) {
        lastWindows = msg.w;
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
    type: 'desktop',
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
    if ((win as BrowserWindow & { __hiding?: boolean }).__hiding) return;
    event.preventDefault();
    win.hide();
  });
  return win;
}

function showEditor(): void {
  if (!editorWindow) editorWindow = createCompactWindow('#/avatar', 400, 620);
  editorWindow.show();
  editorWindow.focus();
}

function showRoomPicker(): void {
  if (!roomWindow) roomWindow = createCompactWindow('#/room', 340, 220);
  roomWindow.show();
  roomWindow.focus();
}

function repositionOverlay(): void {
  if (!overlayWindow) return;
  const wa = screen.getPrimaryDisplay().workArea;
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
  const menu = Menu.buildFromTemplate([
    {
      label: `Snow Scene: ${settings.snowEnabled ? 'On' : 'Off'}`,
      type: 'checkbox',
      checked: settings.snowEnabled,
      click: () => void applySettings({ snowEnabled: !settings.snowEnabled }),
    },
    { type: 'separator' },
    { label: 'Background Mode', enabled: false },
    {
      label: 'Overlay on My Wallpaper',
      type: 'radio',
      checked: settings.backgroundMode === 'overlay',
      click: () => void applySettings({ backgroundMode: 'overlay' }),
    },
    {
      label: 'Full Brick Winter Sky',
      type: 'radio',
      checked: settings.backgroundMode === 'full-sky',
      click: () => void applySettings({ backgroundMode: 'full-sky' }),
    },
    { type: 'separator' },
    { label: 'Interaction Mode', enabled: false },
    {
      label: 'Smart Interactive',
      type: 'radio',
      checked: settings.interactionMode === 'smart',
      click: () => void applySettings({ interactionMode: 'smart' }),
    },
    {
      label: 'Passive Click-Through',
      type: 'radio',
      checked: settings.interactionMode === 'passive',
      click: () => void applySettings({ interactionMode: 'passive' }),
    },
    { type: 'separator' },
    { label: 'Edit My Brick Avatar…', click: showEditor },
    { type: 'separator' },
    {
      label: 'Multiplayer Room',
      submenu: [
        {
          label: settings.multiplayerEnabled ? 'Online' : 'Offline',
          enabled: false,
        },
        {
          label: 'Default Public Room (SNOW)',
          type: 'radio',
          checked: settings.room === 'SNOW',
          click: () => void applySettings({ room: 'SNOW' }),
        },
        {
          label: 'Join or Create 4-Letter Private Room…',
          click: showRoomPicker,
        },
      ],
    },
    { type: 'separator' },
    {
      label: 'Launch at Login',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) =>
        app.setLoginItemSettings({ openAtLogin: item.checked, openAsHidden: true }),
    },
    {
      label: 'Quit BrickWinter',
      click: () => {
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  const iconPath = path.join(__dirname, '..', 'assets', 'tray-icon-Template.png');
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
  icon.setTemplateImage(true);
  tray = new Tray(icon);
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
    const clean = String(code ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);
    if (clean.length !== 4) return { ok: false as const, error: 'Room code must be 4 letters/digits.' };
    const next = applySettings({ room: clean, multiplayerEnabled: true });
    return { ok: true as const, room: next.room };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showEditor();
  });

  app.whenReady().then(() => {
    if (isMac) app.dock.hide();
    settings = loadSettings();
    registerIpc();
    createTray();
    overlayWindow = createOverlayWindow();
    startWinwatch();
    updateCursorFeed();

    screen.on('display-metrics-changed', repositionOverlay);
    screen.on('display-removed', repositionOverlay);

    powerMonitor.on('lock-screen', () => broadcast('power:state', 'locked'));
    powerMonitor.on('unlock-screen', () => broadcast('power:state', 'unlocked'));
    powerMonitor.on('suspend', () => broadcast('power:state', 'locked'));
    powerMonitor.on('resume', () => broadcast('power:state', 'unlocked'));
  });

  app.on('will-quit', () => {
    winwatch?.kill();
  });

  app.on('window-all-closed', () => {
    // Tray app: stay alive until the user quits from the menu.
  });
}
