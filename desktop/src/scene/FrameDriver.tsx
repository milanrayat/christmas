import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';

interface FrameDriverProps {
  /** 60 FPS while true (dragging/pointer-active), 30 FPS idle. */
  active: boolean;
  /** Fully stop rendering (screen locked / suspended). */
  paused: boolean;
}

/**
 * Drives a demand-frameloop canvas: caps the idle render rate at 30 FPS to
 * protect battery, runs uncapped during active interaction, and stops
 * invalidating entirely while paused (macOS lock screen / sleep).
 */
export function FrameDriver({ active, paused }: FrameDriverProps) {
  const invalidate = useThree((s) => s.invalidate);
  const stateRef = useRef({ active, paused });
  stateRef.current = { active, paused };

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const { active: a, paused: p } = stateRef.current;
      if (p) return;
      if (a || t - last >= 1000 / 30) {
        last = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [invalidate]);

  return null;
}
