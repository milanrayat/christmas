import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { OverlaySettings } from '@brickwinter/shared';
import { usePowerState } from '../state/hooks';
import { localIdentity, useOnline, type ThrowMessage } from '../multiplayer/realtime';
import { SnowWorld, type Snowman } from './world';
import { SnowRenderer } from './draw';
import { PlayersPanel, type Tally } from './PlayersPanel';

const SNOWMEN_KEY = 'brickwinter.snowmen.v1';
const HINT_KEY = 'brickwinter.hint.v1';
/** other players drawn on the drift at once (everyone is in the list) */
const MAX_FIGURES = 8;

interface SavedSnowman {
  xf: number;
  r: [number, number, number];
  seed: number;
}

interface Toast {
  key: number;
  fromId: string;
  name: string;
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
 * The desktop-layer snow scene: one 2D canvas driven by SnowWorld physics,
 * plus the who's-online panel and hit toasts. Renders at 30 FPS when idle,
 * every frame while something moves, and stops when the screen locks.
 */
export function SnowOverlay({ settings }: { settings: OverlaySettings }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<SnowWorld | null>(null);
  const rendererRef = useRef<SnowRenderer | null>(null);
  const captureRef = useRef(false);
  const [cursor, setCursor] = useState<'default' | 'grab' | 'grabbing'>('default');
  const [hint, setHint] = useState(() => localStorage.getItem(HINT_KEY) !== 'done');
  const [panelOpen, setPanelOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tallies, setTallies] = useState(() => new Map<string, Tally>());
  const recent = useRef(new Map<string, number>());
  const [recentTick, setRecentTick] = useState(0);

  const locked = usePowerState() === 'locked';
  const running = settings.snowEnabled && !locked;
  const smart = settings.interactionMode === 'smart';
  const fullSky = settings.backgroundMode === 'full-sky';
  const me = useMemo(() => localIdentity(), []);
  const profile = settings.profile;

  const stateRef = useRef({ running, smart, fullSky });
  stateRef.current = { running, smart, fullSky };

  const bump = (id: string, field: keyof Tally) =>
    setTallies((prev) => {
      const next = new Map(prev);
      const t = next.get(id) ?? { gave: 0, got: 0 };
      next.set(id, { ...t, [field]: t[field] + 1 });
      return next;
    });
  const touch = (id: string) => {
    recent.current.set(id, Date.now());
    setRecentTick((n) => n + 1);
  };

  const onRemoteThrow = useCallback((msg: ThrowMessage) => {
    worldRef.current?.throwBetween(msg.from, msg.to);
    if (msg.to === me.id) touch(msg.from);
  }, [me.id]);

  const online = useOnline(settings.multiplayerEnabled, settings.room, { id: me.id, xf: me.xf, profile }, onRemoteThrow);
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const throwAt = useCallback(
    (targetId: string) => {
      if (!onlineRef.current.sendThrow(targetId)) return;
      worldRef.current?.throwBetween(me.id, targetId);
      touch(targetId);
    },
    [me.id],
  );

  // World + renderer live for the lifetime of the window.
  useEffect(() => {
    const cv = canvasRef.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const world = new SnowWorld(window.innerWidth, window.innerHeight);
    const renderer = new SnowRenderer(cv, dpr, stateRef.current.fullSky);
    renderer.resize(world.W, world.H);
    worldRef.current = world;
    world.selfId = me.id;
    if (import.meta.env.DEV) (window as unknown as { __snow: SnowWorld }).__snow = world;
    rendererRef.current = renderer;

    for (const m of loadSnowmen(world.W)) world.snowmen.push(m);
    world.onSnowmenChanged = () => {
      const data: SavedSnowman[] = world.snowmen.map((m) => ({ xf: m.x / world.W, r: m.r, seed: m.seed }));
      localStorage.setItem(SNOWMEN_KEY, JSON.stringify(data));
    };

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
      if (!stateRef.current.running) {
        if (wasRunning) renderer.clear();
        wasRunning = false;
        lastStep = now;
        return;
      }
      wasRunning = true;
      if (!world.busy && now - lastDraw < 1000 / 30 - 2) return;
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
  }, [me.id]);

  // Hits, clicks on figures, flicked snowballs that land on someone.
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    world.onPlayerClicked = (id) => throwAt(id);
    world.onPlayerHit = (id, aimed) => {
      // a hand-flicked ball that lands on someone becomes a real throw at them;
      // aimed throws were already sent when they were launched
      if (!aimed) onlineRef.current.sendThrow(id);
      bump(id, 'gave');
      touch(id);
    };
    world.onSelfHit = (fromId) => {
      bump(fromId, 'got');
      const name = onlineRef.current.players.find((p) => p.id === fromId)?.profile.name ?? 'Someone';
      const key = Date.now() + Math.random();
      setToasts((t) => [...t.slice(-2), { key, fromId, name }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.key !== key)), 6500);
    };
  }, [throwAt]);

  // Which players stand on the drift: you, plus the most relevant others.
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const others = [...online.players]
      .sort((a, b) => (recent.current.get(b.id) ?? 0) - (recent.current.get(a.id) ?? 0) || a.since - b.since)
      .slice(0, MAX_FIGURES);
    world.setPlayers([
      ...(profile ? [{ id: me.id, profile, xf: me.xf, self: true }] : []),
      ...others.map((p) => ({ id: p.id, profile: p.profile, xf: p.xf, self: false })),
    ]);
  }, [online.players, profile, me, recentTick]);

  useEffect(() => {
    rendererRef.current?.setMode(fullSky);
  }, [fullSky]);
  useEffect(() => {
    if (rendererRef.current) rendererRef.current.decorations = settings.decorations;
  }, [settings.decorations]);
  useEffect(() => window.brickwinter.onShowPlayers(() => setPanelOpen(true)), []);

  // Smart click-through: capture the mouse only over snow, figures and our UI.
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
      const overUi = !!document.elementFromPoint(x, y)?.closest('[data-ui]');
      const what = overUi ? 'ui' : world.interactiveAt(x, y);
      setCapture(what !== null);
      setCursor(world.held ? 'grabbing' : what && what !== 'ui' ? 'grab' : 'default');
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
      {running && profile && smart && (
        <PlayersPanel
          status={online.status}
          room={settings.room}
          me={profile}
          players={online.players}
          tallies={tallies}
          open={panelOpen}
          setOpen={setPanelOpen}
          onThrow={throwAt}
          onGoOnline={() => void window.brickwinter.setSettings({ multiplayerEnabled: true })}
        />
      )}
      {running && toasts.length > 0 && (
        <div className="toasts" data-ui>
          {toasts.map((t) => (
            <div className="toast" key={t.key}>
              <span>
                <b>{t.name}</b> got you! ❄
              </span>
              {smart && (
                <button onClick={() => throwAt(t.fromId)} className="throw">
                  Throw back
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {hint && smart && running && (
        <div className="snow-hint">
          Press on the snow and drag sideways to roll a snowball · stack three for a snowman · click a classmate to throw
        </div>
      )}
    </>
  );
}
