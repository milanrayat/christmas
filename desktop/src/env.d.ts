import type { BrickWinterApi } from '../electron/preload';
import type { OverlaySettings } from '@brickwinter/shared';

declare global {
  interface Window {
    brickwinter: BrickWinterApi;
  }
}

export type { OverlaySettings };
