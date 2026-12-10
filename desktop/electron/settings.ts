import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { defaultOverlaySettings, normalizeOverlaySettings, type OverlaySettings } from '@brickwinter/shared';

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

export function loadSettings(): OverlaySettings {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    return normalizeOverlaySettings(JSON.parse(raw));
  } catch {
    return defaultOverlaySettings();
  }
}

export function saveSettings(settings: OverlaySettings): void {
  try {
    const file = settingsPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(settings, null, 2), 'utf8');
  } catch (error) {
    console.error('Failed to persist settings', error);
  }
}
