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
  closeEditor: (): Promise<void> => ipcRenderer.invoke('editor:close'),
  submitRoom: (code: string): Promise<{ ok: boolean; room?: string; error?: string }> =>
    ipcRenderer.invoke('room:submit', code),
};

export type BrickWinterApi = typeof api;

contextBridge.exposeInMainWorld('brickwinter', api);
