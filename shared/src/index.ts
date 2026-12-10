/**
 * BrickWinter shared contracts.
 *
 * The AvatarTraits JSON is the single identity object in the whole system:
 * it is produced by /api/extract-avatar (vision LLM or mock), edited in the
 * avatar creator modal, saved locally, and broadcast to multiplayer rooms.
 * It never contains or references the source photo.
 */

export type SkinMode = 'realistic' | 'classic-yellow';

export type HairStyle =
  | 'none'
  | 'buzz'
  | 'short'
  | 'bob'
  | 'curly'
  | 'ponytail';

export type FacialHair = 'none' | 'stubble' | 'mustache' | 'goatee' | 'full-beard';

export type Glasses = 'none' | 'round' | 'square' | 'aviator';

export type EyebrowStyle = 'thin' | 'thick' | 'unibrow';

export type MouthStyle = 'smile' | 'grin' | 'neutral' | 'open-smile';

export type HolidayHat = 'none' | 'santa' | 'elf' | 'beanie' | 'antlers';

export interface AvatarTraits {
  displayName: string;
  skinToneHex: string;
  skinMode: SkinMode;
  hairStyle: HairStyle;
  hairColorHex: string;
  facialHair: FacialHair;
  facialHairColorHex: string;
  glasses: Glasses;
  glassesColorHex: string;
  eyebrowStyle: EyebrowStyle;
  mouthStyle: MouthStyle;
  freckles: boolean;
  jacketColorHex: string;
  holidayHat: HolidayHat;
}

export const SKIN_MODES: readonly SkinMode[] = ['realistic', 'classic-yellow'];
export const HAIR_STYLES: readonly HairStyle[] = ['none', 'buzz', 'short', 'bob', 'curly', 'ponytail'];
export const FACIAL_HAIRS: readonly FacialHair[] = ['none', 'stubble', 'mustache', 'goatee', 'full-beard'];
export const GLASSES: readonly Glasses[] = ['none', 'round', 'square', 'aviator'];
export const EYEBROW_STYLES: readonly EyebrowStyle[] = ['thin', 'thick', 'unibrow'];
export const MOUTH_STYLES: readonly MouthStyle[] = ['smile', 'grin', 'neutral', 'open-smile'];
export const HOLIDAY_HATS: readonly HolidayHat[] = ['none', 'santa', 'elf', 'beanie', 'antlers'];

export const MAX_PLAYERS_PER_ROOM = 25;

export type BackgroundMode = 'overlay' | 'full-sky';
export type InteractionMode = 'smart' | 'passive';

export interface OverlaySettings {
  snowEnabled: boolean;
  backgroundMode: BackgroundMode;
  interactionMode: InteractionMode;
  multiplayerEnabled: boolean;
  room: string;
  avatar: AvatarTraits | null;
}

export const DEFAULT_ROOM = 'SNOW';

export function defaultOverlaySettings(): OverlaySettings {
  return {
    snowEnabled: true,
    backgroundMode: 'overlay',
    interactionMode: 'smart',
    multiplayerEnabled: false,
    room: DEFAULT_ROOM,
    avatar: null,
  };
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function hex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback;
}

function str(value: unknown, fallback: string, max = 24): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : fallback;
}

export const DEFAULT_AVATAR: AvatarTraits = {
  displayName: 'Brick Buddy',
  skinToneHex: '#f2c18a',
  skinMode: 'realistic',
  hairStyle: 'short',
  hairColorHex: '#4a2f1b',
  facialHair: 'none',
  facialHairColorHex: '#4a2f1b',
  glasses: 'none',
  glassesColorHex: '#222222',
  eyebrowStyle: 'thick',
  mouthStyle: 'smile',
  freckles: false,
  jacketColorHex: '#c8102e',
  holidayHat: 'santa',
};

/** Coerces arbitrary JSON (e.g. an LLM response) into a valid AvatarTraits. */
export function normalizeAvatarTraits(input: unknown): AvatarTraits {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  return {
    displayName: str(raw.displayName, DEFAULT_AVATAR.displayName),
    skinToneHex: hex(raw.skinToneHex, DEFAULT_AVATAR.skinToneHex),
    skinMode: oneOf(raw.skinMode, SKIN_MODES, DEFAULT_AVATAR.skinMode),
    hairStyle: oneOf(raw.hairStyle, HAIR_STYLES, DEFAULT_AVATAR.hairStyle),
    hairColorHex: hex(raw.hairColorHex, DEFAULT_AVATAR.hairColorHex),
    facialHair: oneOf(raw.facialHair, FACIAL_HAIRS, DEFAULT_AVATAR.facialHair),
    facialHairColorHex: hex(raw.facialHairColorHex, DEFAULT_AVATAR.facialHairColorHex),
    glasses: oneOf(raw.glasses, GLASSES, DEFAULT_AVATAR.glasses),
    glassesColorHex: hex(raw.glassesColorHex, DEFAULT_AVATAR.glassesColorHex),
    eyebrowStyle: oneOf(raw.eyebrowStyle, EYEBROW_STYLES, DEFAULT_AVATAR.eyebrowStyle),
    mouthStyle: oneOf(raw.mouthStyle, MOUTH_STYLES, DEFAULT_AVATAR.mouthStyle),
    freckles: typeof raw.freckles === 'boolean' ? raw.freckles : DEFAULT_AVATAR.freckles,
    jacketColorHex: hex(raw.jacketColorHex, DEFAULT_AVATAR.jacketColorHex),
    holidayHat: oneOf(raw.holidayHat, HOLIDAY_HATS, DEFAULT_AVATAR.holidayHat),
  };
}

export function normalizeOverlaySettings(input: unknown): OverlaySettings {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const base = defaultOverlaySettings();
  return {
    snowEnabled: typeof raw.snowEnabled === 'boolean' ? raw.snowEnabled : base.snowEnabled,
    backgroundMode: oneOf(raw.backgroundMode, ['overlay', 'full-sky'] as const, base.backgroundMode),
    interactionMode: oneOf(raw.interactionMode, ['smart', 'passive'] as const, base.interactionMode),
    multiplayerEnabled:
      typeof raw.multiplayerEnabled === 'boolean' ? raw.multiplayerEnabled : base.multiplayerEnabled,
    room: str(raw.room, base.room, 4).toUpperCase(),
    avatar: raw.avatar === null ? null : normalizeAvatarTraits(raw.avatar),
  };
}

/**
 * Deterministic mock avatar used when no vision API key is configured,
 * so the creator flow works end to end without network access.
 */
export function mockAvatarTraits(seedText: string): AvatarTraits {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const pick = <T,>(options: readonly T[]): T => options[Math.abs(h) % options.length] as T;
  const skins = ['#f2c18a', '#e0a878', '#b97a50', '#8d5524', '#ffdfb8'];
  const hairs = ['#4a2f1b', '#1b1b1b', '#a46a2e', '#d9b13b', '#8a3a2a'];
  const jackets = ['#c8102e', '#1f6f43', '#2b5ea7', '#7a3ea1', '#d9752b', '#3b3b45'];
  return normalizeAvatarTraits({
    displayName: 'Brick Buddy',
    skinToneHex: skins[Math.abs(h >> 3) % skins.length],
    skinMode: Math.abs(h >> 5) % 4 === 0 ? 'classic-yellow' : 'realistic',
    hairStyle: pick(HAIR_STYLES.filter((s) => s !== 'none')),
    hairColorHex: hairs[Math.abs(h >> 7) % hairs.length],
    facialHair: pick(FACIAL_HAIRS),
    facialHairColorHex: hairs[Math.abs(h >> 9) % hairs.length],
    glasses: pick(GLASSES),
    glassesColorHex: '#2b2b2b',
    eyebrowStyle: pick(EYEBROW_STYLES),
    mouthStyle: pick(MOUTH_STYLES),
    freckles: Math.abs(h >> 11) % 3 === 0,
    jacketColorHex: jackets[Math.abs(h >> 13) % jackets.length],
    holidayHat: pick(HOLIDAY_HATS),
  });
}
