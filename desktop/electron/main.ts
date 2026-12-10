import { app, BrowserWindow, ipcMain, screen, Tray, Menu, powerMonitor, nativeImage } from 'electron';
import path from 'node:path';
import { existsSync } from 'node:fs';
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
    webPreferences: {
      preload: resolvePreload(),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.setIgnoreMouseEvents(true, { forward: true });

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

    screen.on('display-metrics-changed', repositionOverlay);
    screen.on('display-removed', repositionOverlay);

    powerMonitor.on('lock-screen', () => broadcast('power:state', 'locked'));
    powerMonitor.on('unlock-screen', () => broadcast('power:state', 'unlocked'));
    powerMonitor.on('suspend', () => broadcast('power:state', 'locked'));
    powerMonitor.on('resume', () => broadcast('power:state', 'unlocked'));
  });

  app.on('window-all-closed', () => {
    // Tray app: stay alive until the user quits from the menu.
  });
}
