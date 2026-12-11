import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { OverlaySettings } from '@brickwinter/shared';
import { usePowerState } from '../state/hooks';
import { SnowWorld, type Snowman } from './world';
import { SnowRenderer } from './draw';

const SNOWMEN_KEY = 'brickwinter.snowmen.v1';
const HINT_KEY = 'brickwinter.hint.v1';

interface SavedSnowman {
  xf: number;
  r: [number, number, number];
  seed: number;
}

function loadSnowmen(W: number): Snowman[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SNOWMEN_KEY) ?? '[]') as SavedSnowman[];
    return raw.map((s, i) => ({ id: 100000 + i, x: s.xf * W, r: s.r, seed: s.seed, born: -10, lift: 0 }));
  } catch {
    return [];
  }
}

/**
 * The desktop-layer snow scene: one 2D canvas driven by SnowWorld physics.
 * Renders at 30 FPS when idle, every frame while something is moving, and
 * stops completely when the screen locks or the scene is switched off.
 */
export function SnowOverlay({ settings }: { settings: OverlaySettings }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<SnowWorld | null>(null);
  const rendererRef = useRef<SnowRenderer | null>(null);
  const captureRef = useRef(false);
  const [cursor, setCursor] = useState<'default' | 'grab' | 'grabbing'>('default');
  const [hint, setHint] = useState(() => localStorage.getItem(HINT_KEY) !== 'done');

  const locked = usePowerState() === 'locked';
  const running = settings.snowEnabled && !locked;
  const smart = settings.interactionMode === 'smart';
  const fullSky = settings.backgroundMode === 'full-sky';

  const stateRef = useRef({ running, smart, fullSky });
  stateRef.current = { running, smart, fullSky };

  // World + renderer live for the lifetime of the window.
  useEffect(() => {
    const cv = canvasRef.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const world = new SnowWorld(window.innerWidth, window.innerHeight);
    const renderer = new SnowRenderer(cv, dpr, stateRef.current.fullSky);
    renderer.resize(world.W, world.H);
    worldRef.current = world;
    if (import.meta.env.DEV) (window as unknown as { __snow: SnowWorld }).__snow = world;
    rendererRef.current = renderer;

    for (const m of loadSnowmen(world.W)) world.snowmen.push(m);
    const save = () => {
      const data: SavedSnowman[] = world.snowmen.map((m) => ({ xf: m.x / world.W, r: m.r, seed: m.seed }));
      localStorage.setItem(SNOWMEN_KEY, JSON.stringify(data));
    };
    world.onSnowmenChanged = save;

    const onResize = () => {
      world.resize(window.innerWidth, window.innerHeight);
      renderer.resize(world.W, world.H);
    };
    window.addEventListener('resize', onResize);
    const offWindows = window.brickwinter.onWindows((list) => world.setWindows(list));
    void window.brickwinter.getWindows().then((list) => world.setWindows(list));

    let raf = 0;
    let lastStep = performance.now();
    let lastDraw = 0;
    let wasRunning = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const { running: run } = stateRef.current;
      if (!run) {
        if (wasRunning) renderer.clear();
        wasRunning = false;
        lastStep = now;
        return;
      }
      wasRunning = true;
      const fast = world.busy;
      if (!fast && now - lastDraw < 1000 / 30 - 2) return;
      const dt = Math.min(0.05, (now - lastStep) / 1000);
      lastStep = now;
      lastDraw = now;
      world.step(dt);
      renderer.render(world);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      offWindows();
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.setMode(fullSky);
  }, [fullSky]);

  // Smart click-through: capture the mouse only over snow we can play with.
  useEffect(() => {
    const setCapture = (on: boolean) => {
      if (captureRef.current === on) return;
      captureRef.current = on;
      window.brickwinter.setHoverCapture(on);
    };
    if (!smart || !running) {
      setCapture(false);
      setCursor('default');
      return;
    }
    const evaluate = (x: number, y: number) => {
      const world = worldRef.current;
      if (!world) return;
      const what = world.interactiveAt(x, y);
      setCapture(what !== null);
      setCursor(world.held ? 'grabbing' : what ? 'grab' : 'default');
    };
    const off = window.brickwinter.onCursor((p) => evaluate(p.x, p.y));
    const onMove = (e: PointerEvent) => evaluate(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove);
    return () => {
      off();
      window.removeEventListener('pointermove', onMove);
      setCapture(false);
    };
  }, [smart, running]);

  const onPointerDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world || !smart || !running) return;
    if (world.pointerDown(e.clientX, e.clientY)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setCursor('grabbing');
    }
  };
  const onPointerMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    worldRef.current?.pointerMove(e.clientX, e.clientY);
  };
  const onPointerUp = (e: RPointerEvent<HTMLCanvasElement>) => {
    const world = worldRef.current;
    if (!world?.held) return;
    world.pointerUp();
    if (hint) {
      setHint(false);
      localStorage.setItem(HINT_KEY, 'done');
    }
    const what = world.interactiveAt(e.clientX, e.clientY);
    setCursor(what ? 'grab' : 'default');
    if (!what) {
      captureRef.current = false;
      window.brickwinter.setHoverCapture(false);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className="snow-canvas"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {hint && smart && running && (
        <div className="snow-hint">Press on the snow and drag sideways to roll a snowball · stack three for a snowman · flick to throw</div>
      )}
    </>
  );
}
