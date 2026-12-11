import type { PlayerProfile } from '@brickwinter/shared';
import { COL, SnowField } from './field';

/* ------------------------------------------------------------------ types */

export interface Rect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Flake {
  x: number;
  y: number;
  /** depth 0 (far) … 1 (near) */
  z: number;
  r: number;
  vy: number;
  swayA: number;
  swayF: number;
  phase: number;
  rot: number;
  rotV: number;
  crystal: boolean;
  /** drawn x (base x + sway), cached each step */
  sx: number;
}

export interface Clump {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  area: number;
}

export type BallState = 'held' | 'flying' | 'falling' | 'rest';

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  state: BallState;
  below: Ball | null;
  /** player id that threw it (online play) */
  from?: string;
  /** player id an aimed throw is meant for */
  target?: string;
}

export interface Player {
  id: string;
  profile: PlayerProfile;
  /** horizontal position as a fraction of the screen width */
  xf: number;
  self: boolean;
  facing: number;
  hitAt?: number;
  throwAt?: number;
}

export interface Snowman {
  id: number;
  x: number;
  /** radii bottom → head */
  r: [number, number, number];
  seed: number;
  born: number;
  /** vertical offset used while being carried */
  lift: number;
}

export interface Surface {
  rect: Rect;
  field: SnowField;
  /** exposed [x0, x1) spans of the top edge (not covered by windows in front) */
  exposed: Array<[number, number]>;
  seenAt: number;
  hidden: boolean;
  /** snow overhanging each edge, released as a chunk once heavy enough */
  spill: [number, number];
}

/* -------------------------------------------------------------- constants */

const G = 1500; // px/s², reads as natural gravity at screen scale
const REPOSE = 0.85; // snow angle of repose (~40°)
const WINDOW_MAX_DEPTH = 26;
const GROUND_MAX_DEPTH = 64;
const FLAKE_DEPOSIT = 30; // px² laid down by a 2px flake (sped up so piles grow in minutes, not hours)
const BALL_MIN = 7;
const BALL_MAX = 46;
const MAX_CLUMPS = 2600;
const MAX_SNOWMEN = 8;
const THROW_SPEED = 750;
const SINK = 0.78; // how deep a resting ball sits in the snow (fraction of r)

let nextId = 1;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ world */

export class SnowWorld {
  W = 1;
  H = 1;
  t = 0;
  flakes: Flake[] = [];
  clumps: Clump[] = [];
  balls: Ball[] = [];
  snowmen: Snowman[] = [];
  ground: SnowField;
  surfaces = new Map<number, Surface>();
  /** front-to-back window rects, used for hit-testing the cursor */
  rects: Rect[] = [];
  sparkles: Array<{ x: number; born: number }> = [];

  held: { kind: 'ball'; ball: Ball } | { kind: 'snowman'; man: Snowman; dx: number } | null = null;
  private trail: Array<{ x: number; y: number; t: number }> = [];
  private lastRectsAt = 0;

  players: Player[] = [];
  selfId = '';
  /** a ball I threw hit another player's figure (aimed = sent via throwBetween) */
  onPlayerHit?: (targetId: string, aimed: boolean) => void;
  /** someone's ball hit my figure */
  onSelfHit?: (fromId: string) => void;

  onSnowmanBuilt?: (man: Snowman) => void;
  onSnowmenChanged?: () => void;

  constructor(W: number, H: number) {
    this.ground = new SnowField(0, W, GROUND_MAX_DEPTH);
    this.resize(W, H);
    // A soft starting drift so there is something to play with right away.
    for (let i = 0; i < this.ground.cols; i += 1) {
      const x = i * COL;
      this.ground.h[i] = 24 + 8 * Math.sin(x / 190) + 4 * Math.sin(x / 73 + 1.7) + 1.5 * Math.sin(x / 31 + 0.4);
    }
  }

  /* ---------------------------------------------------------- lifecycle */

  resize(W: number, H: number): void {
    const oldW = this.W;
    this.W = W;
    this.H = H;
    const old = this.ground;
    const next = new SnowField(0, W, GROUND_MAX_DEPTH);
    if (old && old.cols > 1) {
      for (let i = 0; i < next.cols; i += 1) next.h[i] = old.depthAt((i * COL * oldW) / W);
    }
    this.ground = next;
    const target = Math.round((W * H) / 5200);
    while (this.flakes.length < target) this.flakes.push(this.spawnFlake(true));
    this.flakes.length = target;
  }

  private spawnFlake(anywhere: boolean): Flake {
    const z = Math.pow(Math.random(), 1.35);
    const crystal = z > 0.82 && Math.random() < 0.35;
    const r = crystal ? rand(3.6, 6.2) : 0.6 + 3.1 * Math.pow(z, 1.5);
    return {
      x: rand(-80, this.W + 80),
      y: anywhere ? rand(-20, this.H) : rand(-60, -8),
      z,
      r,
      vy: 16 + 58 * z + rand(-4, 4),
      swayA: rand(4, 16) * (0.4 + z),
      swayF: rand(0.12, 0.42),
      phase: rand(0, Math.PI * 2),
      rot: rand(0, Math.PI * 2),
      rotV: rand(-0.6, 0.6),
      crystal,
      sx: 0,
    };
  }

  /** Global wind (px/s): slow swells plus the odd gust. */
  wind(t: number): number {
    const gust = Math.max(0, Math.sin(t * 0.031 + 2.1)) ** 6 * 40;
    return 10 * Math.sin(t * 0.047) + 6 * Math.sin(t * 0.13 + 1.3) + 3 * Math.sin(t * 0.37 + 0.4) + gust;
  }

  groundTop(x: number): number {
    return this.H - this.ground.depthAt(x);
  }

  surfaceTop(s: Surface, x: number): number {
    return s.rect.y - s.field.depthAt(x);
  }

  /* ------------------------------------------------- windows from macOS */

  setWindows(list: Array<[number, number, number, number, number]>): void {
    const now = this.t;
    const dtRects = Math.max(0.016, now - this.lastRectsAt);
    this.lastRectsAt = now;
    const rects: Rect[] = list.map(([id, x, y, w, h]) => ({ id, x, y, w, h }));
    const seen = new Set<number>();

    for (const r of rects) {
      seen.add(r.id);
      const s = this.surfaces.get(r.id);
      if (!s) {
        this.surfaces.set(r.id, {
          rect: r,
          field: new SnowField(r.x, r.w, WINDOW_MAX_DEPTH),
          exposed: [],
          seenAt: now,
          hidden: false,
          spill: [0, 0],
        });
        continue;
      }
      const o = s.rect;
      s.seenAt = now;
      if (s.hidden) {
        s.hidden = false;
        if (o.x === r.x && o.y === r.y && o.w === r.w) {
          s.rect = r;
          continue;
        }
      }
      const moved = Math.abs(o.y - r.y) > 1 || (Math.abs(o.x - r.x) > 1 && Math.abs(o.w - r.w) <= 1);
      if (moved) {
        // The top edge moved: whatever was sitting on it falls.
        this.shed(s, 0, s.field.cols, (r.x - o.x) / dtRects, (r.y - o.y) / dtRects);
        s.field = new SnowField(r.x, r.w, WINDOW_MAX_DEPTH);
      } else if (Math.abs(o.w - r.w) > 1 || Math.abs(o.x - r.x) > 1) {
        // Edge resize: snow over the part that disappeared falls, the rest stays put.
        const next = new SnowField(r.x, r.w, WINDOW_MAX_DEPTH);
        for (let i = 0; i < s.field.cols; i += 1) {
          const cx = s.field.x0 + i * COL + COL / 2;
          const j = next.index(cx);
          if (j >= 0 && j < next.cols) next.h[j] = s.field.h[i]!;
          else if (s.field.h[i]! > 0.1) this.shed(s, i, i + 1, 0, 0);
        }
        s.field = next;
      }
      s.rect = r;
    }

    // Windows that vanished. One or two at a time = closed/minimised: their
    // snow drops. Many at once = Space switch / Show Desktop: keep the piles
    // so they are still there when the windows come back.
    const gone = [...this.surfaces.values()].filter((s) => !seen.has(s.rect.id) && !s.hidden);
    const bulk = gone.length > 2;
    for (const s of gone) {
      if (bulk) s.hidden = true;
      else {
        this.shed(s, 0, s.field.cols, 0, 0);
        this.surfaces.delete(s.rect.id);
      }
    }
    for (const [id, s] of this.surfaces) if (s.hidden && now - s.seenAt > 600) this.surfaces.delete(id);

    this.rects = rects;
    this.computeExposure();
  }

  private computeExposure(): void {
    const order = this.rects;
    for (let i = 0; i < order.length; i += 1) {
      const r = order[i]!;
      const s = this.surfaces.get(r.id);
      if (!s) continue;
      let spans: Array<[number, number]> = r.y > 2 ? [[r.x, r.x + r.w]] : [];
      const lineY = r.y - 1;
      for (let j = 0; j < i && spans.length; j += 1) {
        const f = order[j]!;
        if (lineY < f.y || lineY > f.y + f.h) continue;
        const a = f.x;
        const b = f.x + f.w;
        const out: Array<[number, number]> = [];
        for (const [s0, s1] of spans) {
          if (b <= s0 || a >= s1) out.push([s0, s1]);
          else {
            if (a > s0) out.push([s0, a]);
            if (b < s1) out.push([b, s1]);
          }
        }
        spans = out;
      }
      s.exposed = spans;
    }
  }

  /** Turns columns [i0, i1) of a surface's snow into falling clumps. */
  private shed(s: Surface, i0: number, i1: number, vx: number, vy: number): void {
    const f = s.field;
    const baseY = s.rect.y;
    for (let i = i0; i < i1; i += 1) {
      const d = f.h[i]!;
      if (d < 0.15) continue;
      let area = d * COL;
      const cx = f.x0 + i * COL;
      while (area > 0.5 && this.clumps.length < MAX_CLUMPS) {
        const a = Math.min(area, rand(5, 11));
        area -= a;
        this.clumps.push({
          x: cx + rand(0, COL),
          y: baseY - rand(0, d),
          vx: vx * 0.25 + rand(-18, 18),
          vy: Math.min(0, vy) * 0.2 + rand(-25, 15),
          r: Math.min(3.2, 0.7 + Math.sqrt(a) * 0.45),
          area: a,
        });
      }
      f.h[i] = 0;
    }
    f.dirty = true;
  }

  /* ------------------------------------------------------------ physics */

  /** True when something is moving that needs a smooth frame rate. */
  get busy(): boolean {
    return (
      this.held !== null ||
      this.clumps.length > 0 ||
      this.balls.some((b) => b.state === 'flying' || b.state === 'falling') ||
      this.snowmen.some((m) => this.t - m.born < 0.8)
    );
  }

  step(dt: number): void {
    this.t += dt;
    const t = this.t;
    const wind = this.wind(t);

    // Flakes
    for (let k = 0; k < this.flakes.length; k += 1) {
      const f = this.flakes[k]!;
      const prevY = f.y;
      f.y += f.vy * dt;
      f.x += wind * (0.35 + 0.9 * f.z) * dt;
      f.rot += f.rotV * dt;
      f.sx = f.x + f.swayA * Math.sin(f.phase + t * f.swayF * Math.PI * 2);
      if (f.sx < -90) f.x += this.W + 160;
      else if (f.sx > this.W + 90) f.x -= this.W + 160;

      if (f.z >= 0.3) {
        const area = FLAKE_DEPOSIT * (f.r / 2) ** 2 * (f.crystal ? 0.5 : 1);
        if (this.landOnWindows(f.sx, prevY, f.y, area, 5)) {
          this.flakes[k] = this.spawnFlake(false);
          continue;
        }
        if (f.y >= this.groundTop(f.sx)) {
          this.ground.add(f.sx, area, 7);
          this.flakes[k] = this.spawnFlake(false);
          continue;
        }
      } else if (f.y > this.H + 12) {
        this.flakes[k] = this.spawnFlake(false);
      }
    }

    // Loose clumps (shed snow, spills, splats)
    const drag = Math.exp(-1.2 * dt);
    const alive: Clump[] = [];
    for (const c of this.clumps) {
      const prevY = c.y;
      c.vy += G * dt;
      c.vx = c.vx * drag + wind * 0.15 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < -20 || c.x > this.W + 20 || c.y > this.H + 40) continue;
      if (c.vy > 0 && this.landOnWindows(c.x, prevY, c.y, c.area, 4 + c.r)) continue;
      if (c.y >= this.groundTop(c.x)) {
        this.ground.add(c.x, c.area, 4 + c.r * 2);
        continue;
      }
      alive.push(c);
    }
    this.clumps = alive;

    // Settle every pile; window piles spill over their open edges.
    this.ground.relax(REPOSE, null);
    for (const s of this.surfaces.values()) {
      if (s.hidden) continue;
      s.field.relax(REPOSE, 7, (x, area) => {
        const side = x < s.rect.x ? 0 : 1;
        s.spill[side] += area;
        if (s.spill[side] < 40) return;
        // A cornice breaks off: one soft chunk plus a little powder.
        const total = s.spill[side];
        s.spill[side] = 0;
        const dir = side === 0 ? -1 : 1;
        this.clumps.push({ x, y: s.rect.y - 3, vx: dir * rand(20, 45), vy: rand(-10, 10), r: 3, area: total * 0.7 });
        for (let i = 0; i < 4; i += 1) {
          this.clumps.push({ x: x + dir * rand(0, 4), y: s.rect.y - rand(1, 6), vx: dir * rand(10, 60), vy: rand(-30, 0), r: rand(0.8, 1.5), area: (total * 0.3) / 4 });
        }
      });
    }

    this.stepBalls(dt);

    // Occasional glints on the drift crest
    if (Math.random() < dt * 1.6) this.sparkles.push({ x: rand(0, this.W), born: t });
    this.sparkles = this.sparkles.filter((s) => t - s.born < 1.4);
  }

  /** Deposits on the first exposed window top crossed between y0 and y1. */
  private landOnWindows(x: number, y0: number, y1: number, area: number, spread: number): boolean {
    for (const s of this.surfaces.values()) {
      if (s.hidden || !s.exposed.length) continue;
      const r = s.rect;
      if (x < r.x || x >= r.x + r.w) continue;
      let open = false;
      for (const [a, b] of s.exposed) if (x >= a && x < b) open = true;
      if (!open) continue;
      const top = this.surfaceTop(s, x);
      if (y0 <= top && y1 >= top && y1 <= r.y + 6) {
        s.field.add(x, area, spread);
        return true;
      }
    }
    return false;
  }

  /* ---------------------------------------------- snowballs and snowmen */

  private chainLength(b: Ball): number {
    let n = 1;
    for (let c = b.below; c; c = c.below) n += 1;
    return n;
  }

  private isTop(b: Ball): boolean {
    return !this.balls.some((o) => o.below === b);
  }

  private stepBalls(dt: number): void {
    const done: Ball[] = [];
    for (const b of this.balls) {
      if (b.state === 'flying' || b.state === 'falling') {
        const prevY = b.y;
        b.vy += G * dt;
        if (b.state === 'falling') b.vx *= Math.exp(-3 * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += (b.vx / b.r) * dt;

        if (b.state === 'flying') {
          if (b.x < -60 || b.x > this.W + 60 || b.y > this.H + 60) {
            done.push(b);
            continue;
          }
          const victim = this.hitPlayer(b);
          if (victim) {
            victim.hitAt = this.t;
            this.splat(b);
            done.push(b);
            if (victim.self && b.from && b.from !== this.selfId) this.onSelfHit?.(b.from);
            else if (!victim.self && b.from === this.selfId) this.onPlayerHit?.(victim.id, !!b.target);
            continue;
          }
          // aimed throws fly over snowmen and windows straight to their target
          if (b.target && b.y < this.groundTop(b.x) - 4) continue;
          const hitMan = this.snowmen.find((m) => {
            const top = this.groundTop(m.x) - (m.r[0] + m.r[1] + m.r[2]) * 1.55;
            return Math.abs(b.x - m.x) < m.r[0] && b.y > top && b.y < this.groundTop(m.x);
          });
          if (
            hitMan ||
            (b.vy > 0 && this.landOnWindowsProbe(b.x, prevY + b.r * 0.5, b.y + b.r * 0.5)) ||
            b.y + b.r * 0.4 >= this.groundTop(b.x)
          ) {
            this.splat(b);
            done.push(b);
          }
          continue;
        }

        // Falling: land on a stack, or on the drift.
        if (b.vy > 0) {
          const target = this.balls.find(
            (o) =>
              o !== b &&
              o.state === 'rest' &&
              this.isTop(o) &&
              Math.abs(o.x - b.x) < o.r * 0.8 &&
              b.r <= o.r * 1.12 &&
              prevY + b.r * SINK <= o.y - o.r * 0.78 + 2 &&
              b.y + b.r * SINK >= o.y - o.r * 0.78,
          );
          if (target) {
            b.state = 'rest';
            b.below = target;
            b.vx = b.vy = 0;
            if (this.chainLength(b) >= 3) this.buildSnowman(b);
            continue;
          }
        }
        if (b.y + b.r * SINK >= this.groundTop(b.x)) {
          b.state = 'rest';
          b.below = null;
          b.vx = b.vy = 0;
          // don't sink into a neighbour
          for (const o of this.balls) {
            if (o === b || o.state !== 'rest' || o.below) continue;
            const gap = o.r + b.r - Math.abs(o.x - b.x);
            if (gap > 0) b.x += (b.x >= o.x ? 1 : -1) * gap;
          }
          b.x = Math.max(b.r, Math.min(this.W - b.r, b.x));
        }
      }
    }
    if (done.length) this.balls = this.balls.filter((b) => !done.includes(b));

    // Resting balls ride the drift surface (it keeps growing around them).
    const resting = this.balls.filter((b) => b.state === 'rest');
    resting.sort((a, b) => this.chainLength(a) - this.chainLength(b));
    for (const b of resting) {
      if (b.below) {
        b.x += (b.below.x - b.x) * Math.min(1, dt * 14);
        b.y = b.below.y - b.below.r * 0.78 - b.r * 0.8;
      } else b.y = this.groundTop(b.x) - b.r * SINK;
    }

    // Snowmen stand on the drift too.
    for (const m of this.snowmen) {
      if (this.held?.kind === 'snowman' && this.held.man === m) continue;
      m.lift *= Math.exp(-dt * 10);
    }
  }

  private landOnWindowsProbe(x: number, y0: number, y1: number): boolean {
    for (const s of this.surfaces.values()) {
      if (s.hidden) continue;
      const r = s.rect;
      if (x < r.x || x >= r.x + r.w || !s.exposed.some(([a, b]) => x >= a && x < b)) continue;
      const top = this.surfaceTop(s, x);
      if (y0 <= top && y1 >= top) return true;
    }
    return false;
  }

  private splat(b: Ball): void {
    const area = Math.PI * b.r * b.r * 0.55;
    const n = Math.max(8, Math.min(70, Math.round(area / 9)));
    const back = Math.atan2(-b.vy, -b.vx);
    for (let i = 0; i < n && this.clumps.length < MAX_CLUMPS; i += 1) {
      const a = back + rand(-1.3, 1.3);
      const sp = rand(90, 360);
      this.clumps.push({
        x: b.x + rand(-b.r, b.r) * 0.5,
        y: b.y + rand(-b.r, b.r) * 0.5 - 2,
        vx: Math.cos(a) * sp * 0.8 + b.vx * 0.08,
        vy: Math.sin(a) * sp - 140,
        r: rand(1, 2.8),
        area: area / n,
      });
    }
  }

  private buildSnowman(top: Ball): void {
    const mid = top.below!;
    const bottom = mid.below!;
    const man: Snowman = {
      id: nextId++,
      x: bottom.x,
      r: [bottom.r, mid.r, top.r],
      seed: Math.floor(Math.random() * 1e9),
      born: this.t,
      lift: 0,
    };
    this.balls = this.balls.filter((b) => b !== top && b !== mid && b !== bottom);
    this.addSnowman(man);
    this.onSnowmanBuilt?.(man);
  }

  addSnowman(man: Snowman): void {
    this.snowmen.push(man);
    while (this.snowmen.length > MAX_SNOWMEN) {
      const old = this.snowmen.shift()!;
      this.crumble(old);
    }
    this.onSnowmenChanged?.();
  }

  private crumble(m: Snowman): void {
    let y = this.groundTop(m.x);
    for (let k = 0; k < 3; k += 1) {
      const r = m.r[k]!;
      y -= r * (k === 0 ? 0.8 : 1.55);
      this.splat({ id: 0, x: m.x, y, vx: 0, vy: 300, r, rot: 0, state: 'flying', below: null });
    }
  }

  /** Total height of a snowman from the drift surface. */
  snowmanBase(m: Snowman): { x: number; y: number } {
    return { x: m.x, y: this.groundTop(m.x) - m.lift };
  }

  /* ------------------------------------------------------------ players */

  /** Replace the visible players, keeping animation state of those that stay. */
  setPlayers(next: Array<Omit<Player, 'facing'>>): void {
    const old = new Map(this.players.map((p) => [p.id, p]));
    this.players = next.map((p) => {
      const o = old.get(p.id);
      return { ...p, facing: o?.facing ?? (p.xf < 0.5 ? 1 : -1), hitAt: o?.hitAt, throwAt: o?.throwAt };
    });
  }

  playerFeet(p: Player): { x: number; y: number } {
    const x = Math.max(20, Math.min(this.W - 20, p.xf * this.W));
    return { x, y: this.groundTop(x) + 5 };
  }

  playerChest(p: Player): { x: number; y: number } {
    const f = this.playerFeet(p);
    return { x: f.x, y: f.y - 26 };
  }

  private playerAt(x: number, y: number): Player | null {
    for (const p of this.players) {
      const f = this.playerFeet(p);
      if (Math.abs(x - f.x) < 15 && y < f.y + 2 && y > f.y - 56) return p;
    }
    return null;
  }

  /**
   * An aimed throw from one player to another. Either end may be off screen
   * (not among the visible figures): the ball then enters from, or leaves
   * through, the nearest side.
   */
  throwBetween(fromId: string, toId: string): void {
    const from = this.players.find((p) => p.id === fromId);
    const to = this.players.find((p) => p.id === toId);
    let start: { x: number; y: number };
    if (from) {
      const c = this.playerChest(from);
      start = { x: c.x, y: c.y - 14 };
      from.throwAt = this.t;
      if (to) from.facing = this.playerFeet(to).x >= c.x ? 1 : -1;
    } else {
      const side = to && this.playerFeet(to).x > this.W / 2 ? -1 : 1;
      start = { x: side < 0 ? -30 : this.W + 30, y: this.H * 0.45 };
    }
    const end = to ? this.playerChest(to) : { x: start.x < this.W / 2 ? this.W + 80 : -80, y: this.H * 0.35 };
    const dx = end.x - start.x;
    const T = Math.max(0.55, Math.min(1.3, Math.abs(dx) / 750));
    const vx = dx / T;
    const vy = (end.y - start.y - 0.5 * G * T * T) / T;
    this.balls.push({
      id: nextId++,
      x: start.x,
      y: start.y,
      vx,
      vy,
      r: 6,
      rot: 0,
      state: 'flying',
      below: null,
      from: fromId,
      target: toId,
    });
  }

  private hitPlayer(b: Ball): Player | null {
    for (const p of this.players) {
      if (b.from && p.id === b.from) continue;
      const c = this.playerChest(p);
      if ((b.x - c.x) ** 2 + (b.y - c.y) ** 2 < (14 + b.r) ** 2) return p;
    }
    return null;
  }

  /* --------------------------------------------------------- hit tests */

  coveredByWindow(x: number, y: number): boolean {
    return this.rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
  }

  private ballAt(x: number, y: number): Ball | null {
    for (let i = this.balls.length - 1; i >= 0; i -= 1) {
      const b = this.balls[i]!;
      if (b.state !== 'rest' || !this.isTop(b)) continue;
      if ((b.x - x) ** 2 + (b.y - y) ** 2 <= (b.r + 4) ** 2) return b;
    }
    return null;
  }

  private snowmanAt(x: number, y: number): Snowman | null {
    for (let i = this.snowmen.length - 1; i >= 0; i -= 1) {
      const m = this.snowmen[i]!;
      const base = this.groundTop(m.x);
      const height = (m.r[0] + m.r[1] + m.r[2]) * 1.7 + m.r[2] * 1.2;
      if (Math.abs(x - m.x) < m.r[0] * 1.05 && y < base + 4 && y > base - height) return m;
    }
    return null;
  }

  private onDrift(x: number, y: number): boolean {
    return this.ground.depthAt(x) >= 3 && y >= this.groundTop(x) - 6;
  }

  /** Should the cursor at (x, y) be captured by the overlay? */
  interactiveAt(x: number, y: number): 'drift' | 'object' | null {
    if (this.held) return 'object';
    if (this.coveredByWindow(x, y)) return null;
    if (this.ballAt(x, y) || this.snowmanAt(x, y) || this.playerAt(x, y)) return 'object';
    return this.onDrift(x, y) ? 'drift' : null;
  }

  /* ----------------------------------------------------------- pointer */

  /** Set by the overlay: called when the user clicks another player's figure. */
  onPlayerClicked?: (id: string) => void;

  pointerDown(x: number, y: number): boolean {
    this.trail = [{ x, y, t: this.t }];
    const person = this.playerAt(x, y);
    if (person) {
      if (!person.self) this.onPlayerClicked?.(person.id);
      return false;
    }
    const ball = this.ballAt(x, y);
    if (ball) {
      ball.state = 'held';
      ball.below = null;
      this.held = { kind: 'ball', ball };
      return true;
    }
    const man = this.snowmanAt(x, y);
    if (man) {
      this.held = { kind: 'snowman', man, dx: man.x - x };
      return true;
    }
    if (this.onDrift(x, y)) {
      const r = BALL_MIN;
      const got = this.ground.take(x, r * 1.5, Math.PI * r * r);
      if (got < Math.PI * r * r * 0.5) return false;
      const b: Ball = {
        id: nextId++,
        x,
        y: this.groundTop(x) - r * SINK,
        vx: 0,
        vy: 0,
        r,
        rot: 0,
        state: 'held',
        below: null,
      };
      this.balls.push(b);
      this.held = { kind: 'ball', ball: b };
      return true;
    }
    return false;
  }

  pointerMove(x: number, y: number): void {
    const h = this.held;
    if (!h) return;
    this.trail.push({ x, y, t: this.t });
    while (this.trail.length > 2 && this.t - this.trail[0]!.t > 0.1) this.trail.shift();

    if (h.kind === 'snowman') {
      h.man.x = Math.max(h.man.r[0], Math.min(this.W - h.man.r[0], x + h.dx));
      h.man.lift = Math.max(0, Math.min(30, this.groundTop(h.man.x) - y - 20));
      return;
    }

    const b = h.ball;
    const dx = x - b.x;
    b.x = x;
    const surface = this.groundTop(x) - b.r * SINK;
    if (y >= surface - b.r * 0.25) {
      // Rolling along the drift: the ball picks up snow and grows.
      b.y = surface;
      b.rot += dx / b.r;
      const depth = this.ground.depthAt(x);
      if (depth > 1.5 && b.r < BALL_MAX) {
        const dr = Math.abs(dx) * 0.065 * (1 - b.r / BALL_MAX) * Math.min(1, depth / 8);
        const want = 2 * Math.PI * b.r * dr;
        const got = this.ground.take(x, b.r * 0.9, want);
        b.r += want > 0 ? dr * (got / want) : 0;
      }
    } else {
      b.y = y;
      b.rot += dx / b.r * 0.3;
    }
  }

  pointerUp(): void {
    const h = this.held;
    this.held = null;
    if (!h) return;
    const first = this.trail[0];
    const last = this.trail[this.trail.length - 1];
    let vx = 0;
    let vy = 0;
    if (first && last && last.t - first.t > 0.008) {
      vx = (last.x - first.x) / (last.t - first.t);
      vy = (last.y - first.y) / (last.t - first.t);
    }
    const speed = Math.hypot(vx, vy);

    if (h.kind === 'snowman') {
      if (speed > 1400) {
        this.crumble(h.man);
        this.snowmen = this.snowmen.filter((m) => m !== h.man);
      }
      this.onSnowmenChanged?.();
      return;
    }

    const b = h.ball;
    if (speed > THROW_SPEED) {
      const k = Math.min(1, 2600 / speed);
      b.vx = vx * k;
      b.vy = vy * k;
      b.state = 'flying';
      b.from = this.selfId || undefined;
      const me = this.players.find((p) => p.self);
      if (me) {
        me.throwAt = this.t;
        me.facing = vx >= 0 ? 1 : -1;
      }
    } else {
      b.vx = vx * 0.3;
      b.vy = Math.min(0, vy * 0.2);
      b.state = 'falling';
      // Released right on top of another ball: stack it.
      const target = this.balls.find(
        (o) =>
          o !== b && o.state === 'rest' && this.isTop(o) && Math.abs(o.x - b.x) < o.r * 0.9 && b.y < o.y && b.r <= o.r * 1.12 &&
          b.y > o.y - o.r * 0.78 - b.r * 2.2,
      );
      if (target) {
        b.state = 'rest';
        b.below = target;
        b.vx = b.vy = 0;
        if (this.chainLength(b) >= 3) this.buildSnowman(b);
      }
    }
  }
}
