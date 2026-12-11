/**
 * BrickWinter shared contracts (Electron main ⇄ renderer windows).
 *
 * PlayerProfile is the only thing other players ever see: a display name,
 * programme and the colours of your little winter figure. Nothing else about
 * you leaves your Mac.
 */

export type Hat = 'beanie' | 'bobble' | 'earmuffs' | 'santa';
export const HATS: readonly Hat[] = ['beanie', 'bobble', 'earmuffs', 'santa'];

export interface PlayerProfile {
  name: string;
  programme: string;
  skinHex: string;
  hairHex: string;
  coatHex: string;
  scarfHex: string;
  hat: Hat;
}

export const SKIN_TONES = ['#f6d4b8', '#eabf98', '#d39b72', '#a8704a', '#7a4d32', '#563624'];
export const HAIR_COLOURS = ['#2a1d16', '#4a2f1b', '#8a5a2b', '#c99a4b', '#e6d3a3', '#7c7c80'];
export const COAT_COLOURS = ['#1f3b5c', '#8c2232', '#2f5d50', '#3b3b45', '#c9a24a', '#e8e2d6', '#5a3f7a'];
export const SCARF_COLOURS = ['#b3364a', '#2e6b58', '#c78434', '#46598c', '#e9e1cf', '#8c3f6b'];

export type BackgroundMode = 'overlay' | 'full-sky';
export type InteractionMode = 'smart' | 'passive';

export interface OverlaySettings {
  snowEnabled: boolean;
  backgroundMode: BackgroundMode;
  interactionMode: InteractionMode;
  /** fairy lights, campus vignette and caption */
  decorations: boolean;
  multiplayerEnabled: boolean;
  /** 'HEC' = everyone; otherwise a 4-character private room code */
  room: string;
  profile: PlayerProfile | null;
}

export const DEFAULT_ROOM = 'HEC';

export function defaultOverlaySettings(): OverlaySettings {
  return {
    snowEnabled: true,
    backgroundMode: 'overlay',
    interactionMode: 'smart',
    decorations: true,
    multiplayerEnabled: true,
    room: DEFAULT_ROOM,
    profile: null,
  };
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function hex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback;
}

function str(value: unknown, fallback: string, max: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function randomProfile(name = ''): PlayerProfile {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T;
  return {
    name,
    programme: 'MBA',
    skinHex: pick(SKIN_TONES),
    hairHex: pick(HAIR_COLOURS),
    coatHex: pick(COAT_COLOURS),
    scarfHex: pick(SCARF_COLOURS),
    hat: pick(HATS),
  };
}

/** Coerces untrusted JSON (settings file, or another player's presence) into a profile. */
export function normalizeProfile(input: unknown): PlayerProfile | null {
  if (typeof input !== 'object' || input === null) return null;
  const raw = input as Record<string, unknown>;
  const name = str(raw.name, '', 24);
  if (!name) return null;
  return {
    name,
    programme: str(raw.programme, 'MBA', 24),
    skinHex: hex(raw.skinHex, SKIN_TONES[1]!),
    hairHex: hex(raw.hairHex, HAIR_COLOURS[1]!),
    coatHex: hex(raw.coatHex, COAT_COLOURS[0]!),
    scarfHex: hex(raw.scarfHex, SCARF_COLOURS[0]!),
    hat: oneOf(raw.hat, HATS, 'beanie'),
  };
}

export function normalizeRoom(value: unknown): string {
  const clean = String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  return clean.length === 4 ? clean : DEFAULT_ROOM;
}

export function normalizeOverlaySettings(input: unknown): OverlaySettings {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const base = defaultOverlaySettings();
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  return {
    snowEnabled: bool(raw.snowEnabled, base.snowEnabled),
    backgroundMode: oneOf(raw.backgroundMode, ['overlay', 'full-sky'] as const, base.backgroundMode),
    interactionMode: oneOf(raw.interactionMode, ['smart', 'passive'] as const, base.interactionMode),
    decorations: bool(raw.decorations, base.decorations),
    multiplayerEnabled: bool(raw.multiplayerEnabled, base.multiplayerEnabled),
    room: normalizeRoom(raw.room),
    profile: normalizeProfile(raw.profile),
  };
}
