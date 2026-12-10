import { useCallback, useEffect, useState } from 'react';
import type { OverlaySettings } from '@brickwinter/shared';

export function useSettings(): OverlaySettings | null {
  const [settings, setSettings] = useState<OverlaySettings | null>(null);

  useEffect(() => {
    let disposed = false;
    void window.brickwinter.getSettings().then((s) => {
      if (!disposed) setSettings(s);
    });
    const off = window.brickwinter.onSettingsChanged((s) => setSettings(s));
    return () => {
      disposed = true;
      off();
    };
  }, []);

  return settings;
}

export type PowerState = 'locked' | 'unlocked';

export function usePowerState(): PowerState {
  const [state, setState] = useState<PowerState>('unlocked');
  useEffect(() => window.brickwinter.onPowerState(setState), []);
  return state;
}

/**
 * Renderer-driven smart click-through: while any interactive surface is under
 * the pointer the window captures mouse events; otherwise events pass through
 * to the desktop. Main only honors this in Smart Interactive mode.
 */
export function useHoverCapture() {
  const [capture, setCapture] = useState(false);

  useEffect(() => {
    window.brickwinter.setHoverCapture(capture);
  }, [capture]);

  const enter = useCallback(() => setCapture(true), []);
  const leave = useCallback(() => setCapture(false), []);

  return { enter, leave, setCapture };
}
