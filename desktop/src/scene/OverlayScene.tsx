import { useCallback, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { OverlaySettings } from '@brickwinter/shared';
import { DEFAULT_AVATAR } from '@brickwinter/shared';
import { FrameDriver } from './FrameDriver';
import { Scene } from './Scene';
import { useMultiplayer } from '../multiplayer/useMultiplayer';
import { usePowerState } from '../state/hooks';

interface OverlaySceneProps {
  settings: OverlaySettings;
  onHoverChange: (hovering: boolean) => void;
}

/**
 * The desktop-layer canvas. Renders on demand only: 30 FPS idle, uncapped
 * while dragging/throwing, fully paused when macOS reports lock/sleep.
 */
export function OverlayScene({ settings, onHoverChange }: OverlaySceneProps) {
  const paused = usePowerState() === 'locked' || !settings.snowEnabled;
  const [busy, setBusy] = useState(false);
  const multiplayer = useMultiplayer(
    settings.multiplayerEnabled,
    settings.room,
    settings.avatar,
    0,
    0.5,
  );

  const onBusyChange = useCallback((b: boolean) => setBusy(b), []);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      camera={{ position: [0, 3.6, 13.5], fov: 45, near: 0.1, far: 120 }}
      onCreated={({ camera }) => camera.lookAt(0, 0.7, -2)}
      style={{ position: 'fixed', inset: 0 }}
    >
      <FrameDriver active={busy} paused={paused} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#cfe3ff', '#ffffff', 0.5]} />
      <directionalLight position={[6, 10, 8]} intensity={1.15} />
      {settings.backgroundMode === 'full-sky' && <color attach="background" args={['#12395f']} />}
      <Scene
        avatar={settings.avatar ?? DEFAULT_AVATAR}
        fullSky={settings.backgroundMode === 'full-sky'}
        multiplayer={multiplayer}
        onHoverChange={onHoverChange}
        onBusyChange={onBusyChange}
      />
    </Canvas>
  );
}
