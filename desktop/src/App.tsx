import { useEffect, useState } from 'react';
import type { OverlaySettings } from '@brickwinter/shared';

/**
 * MVP scaffold shell. Route is picked from the window hash:
 *   ''          → the desktop-layer overlay scene
 *   '#/avatar'  → the Brick Avatar creator modal window
 *   '#/room'    → the 4-letter private room prompt window
 * Phase 1 + 2 scene and modal implementations land next.
 */
export default function App() {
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

  if (settings === null) return null;

  return <div className="boot">BrickWinter MVP scaffold — scene rendering lands in Phase 1 + 2.</div>;
}
