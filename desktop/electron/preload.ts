import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { OverlaySettings } from '@brickwinter/shared';

const api = {
  getSettings: (): Promise<OverlaySettings> => ipcRenderer.invoke('settings:get'),
  setSettings: (partial: Partial<OverlaySettings>): Promise<OverlaySettings> =>
    ipcRenderer.invoke('settings:set', partial),
  onSettingsChanged: (callback: (settings: OverlaySettings) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, settings: OverlaySettings) => callback(settings);
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.removeListener('settings:changed', listener);
  },
  setHoverCapture: (capture: boolean): void => {
    ipcRenderer.send('overlay:hover-capture', capture);
  },
  onPowerState: (callback: (state: 'locked' | 'unlocked') => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, state: 'locked' | 'unlocked') => callback(state);
    ipcRenderer.on('power:state', listener);
    return () => ipcRenderer.removeListener('power:state', listener);
  },
  getWindows: (): Promise<Array<[number, number, number, number, number]>> => ipcRenderer.invoke('world:windows-now'),
  /** Other apps' windows, front-to-back, in overlay-local coordinates. */
  onWindows: (callback: (rects: Array<[number, number, number, number, number]>) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, rects: Array<[number, number, number, number, number]>) =>
      callback(rects);
    ipcRenderer.on('world:windows', listener);
    return () => ipcRenderer.removeListener('world:windows', listener);
  },
  /** Global cursor position (overlay-local), fed only in Smart Interactive mode. */
  onCursor: (callback: (p: { x: number; y: number }) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, p: { x: number; y: number }) => callback(p);
    ipcRenderer.on('world:cursor', listener);
    return () => ipcRenderer.removeListener('world:cursor', listener);
  },
  /** Tray asked the overlay to open the who's-online panel. */
  onShowPlayers: (callback: () => void): (() => void) => {
    const listener = () => callback();
    ipcRenderer.on('overlay:show-players', listener);
    return () => ipcRenderer.removeListener('overlay:show-players', listener);
  },
  setLaunchAtLogin: (on: boolean): Promise<void> => ipcRenderer.invoke('app:login-item', on),
  appInfo: (): Promise<{ version: string; openAtLogin: boolean }> => ipcRenderer.invoke('app:info'),
  closeEditor: (): Promise<void> => ipcRenderer.invoke('editor:close'),
  submitRoom: (code: string): Promise<{ ok: boolean; room?: string; error?: string }> =>
    ipcRenderer.invoke('room:submit', code),
};

export type BrickWinterApi = typeof api;

contextBridge.exposeInMainWorld('brickwinter', api);
