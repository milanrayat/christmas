import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { defaultOverlaySettings, normalizeOverlaySettings, type OverlaySettings } from '@brickwinter/shared';

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

const SETTINGS_VERSION = 2;

export function loadSettings(): OverlaySettings {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) as Record<string, unknown>;
    // Files from the first BrickWinter (before 0.2.4 wrote a version) sat in
    // the old default room "SNOW" with online play off, so those Macs never
    // met the HEC room. Move them over once.
    if (raw && typeof raw === 'object' && raw.settingsVersion === undefined && raw.room === 'SNOW') {
      raw.room = 'HEC';
      raw.multiplayerEnabled = true;
    }
    return normalizeOverlaySettings(raw);
  } catch {
    return defaultOverlaySettings();
  }
}

export function saveSettings(settings: OverlaySettings): void {
  try {
    const file = settingsPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ ...settings, settingsVersion: SETTINGS_VERSION }, null, 2), 'utf8');
  } catch (error) {
    console.error('Failed to persist settings', error);
  }
}
