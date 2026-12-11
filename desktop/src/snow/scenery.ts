/**
 * HEC Paris campus scenery: the campus at Jouy-en-Josas at dusk under snow
 * (the finned teaching building around its courtyard, young trees, the
 * boardwalk with step lights) for the full-sky mode, plus light decorations
 * that sit over the user's own wallpaper: fairy lights along the top edge, a
 * small campus vignette and lanterns in the drift. No logos; the caption can
 * be switched off with Decorations.
 */

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------ HEC campus */

/*
 * A winter-dusk illustration of the HEC Paris campus at Jouy-en-Josas: the
 * long finned teaching building wrapped around a courtyard, young trees, and
 * the boardwalk with step lights leading in. Drawn in a 2000x1132 virtual
 * frame and scaled to cover the screen (anchored to the bottom).
 */
const VW = 2000;
const VH = 1132;
const GROUND = 742;

interface Facade {
  x0: number;
  x1: number;
  /** roof line at x0 / x1 */
  t0: number;
  t1: number;
  /** foot of the wall at x0 / x1 */
  b0: number;
  b1: number;
  cols: number;
  tone: string;
}

/* left wing (receding left), its front, the second block, the curved centre,
   then the long right wing receding right */
const FACADES: Facade[] = [
  { x0: 52, x1: 312, t0: 548, t1: 432, b0: 744, b1: 768, cols: 11, tone: '#cdb4b6' },
  { x0: 312, x1: 516, t0: 432, t1: 486, b0: 768, b1: 770, cols: 6, tone: '#dbc6c2' },
  { x0: 516, x1: 742, t0: 468, t1: 462, b0: 770, b1: 770, cols: 6, tone: '#d6c4c0' },
  { x0: 742, x1: 800, t0: 462, t1: 516, b0: 770, b1: 770, cols: 1, tone: '#c9b8b6' },
  { x0: 800, x1: 1212, t0: 516, t1: 514, b0: 770, b1: 768, cols: 13, tone: '#d2c5c2' },
  { x0: 1212, x1: 1662, t0: 490, t1: 554, b0: 768, b1: 760, cols: 15, tone: '#d4c8c1' },
  { x0: 1662, x1: 1942, t0: 554, t1: 602, b0: 760, b1: 744, cols: 10, tone: '#c8bdb8' },
];

/* window rows as fractions of wall height: three floors + glazed ground floor */
const ROWS: Array<[number, number]> = [
  [0.07, 0.27],
  [0.34, 0.54],
  [0.61, 0.79],
  [0.84, 0.995],
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function quad(g: CanvasRenderingContext2D, f: Facade, u0: number, u1: number, v0: number, v1: number): void {
  const xa = lerp(f.x0, f.x1, u0);
  const xb = lerp(f.x0, f.x1, u1);
  const ta = lerp(f.t0, f.t1, u0);
  const tb = lerp(f.t0, f.t1, u1);
  const ba = lerp(f.b0, f.b1, u0);
  const bb = lerp(f.b0, f.b1, u1);
  g.beginPath();
  g.moveTo(xa, lerp(ta, ba, v0));
  g.lineTo(xb, lerp(tb, bb, v0));
  g.lineTo(xb, lerp(tb, bb, v1));
  g.lineTo(xa, lerp(ta, ba, v1));
  g.closePath();
}

let glowSprite: HTMLCanvasElement | null = null;
function windowGlow(): HTMLCanvasElement {
  if (glowSprite) return glowSprite;
  const c = canvas(64, 64);
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,214,150,0.5)');
  gr.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowSprite = c;
  return c;
}

/** The finned teaching building in virtual coordinates. */
export function drawHecBuilding(g: CanvasRenderingContext2D, seed = 7, detail = true): void {
  const rng = mulberry(seed);
  for (const f of FACADES) {
    // wall, a touch warmer toward the dusk side (left)
    quad(g, f, 0, 1, 0, 1);
    const wall = g.createLinearGradient(0, Math.min(f.t0, f.t1), 0, Math.max(f.b0, f.b1));
    wall.addColorStop(0, f.tone);
    wall.addColorStop(1, '#a99fa6');
    g.fillStyle = wall;
    g.fill();

    // floor slabs
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (const v of [0.305, 0.575, 0.815]) {
      quad(g, f, 0, 1, v, v + 0.012);
      g.fill();
    }

    // windows
    for (const [ri, [v0, v1]] of ROWS.entries()) {
      for (let c = 0; c < f.cols; c += 1) {
        const ground = ri === ROWS.length - 1;
        const lit = rng() < (ground ? 0.62 : 0.45);
        const u0 = (c + (ground ? 0.12 : 0.2)) / f.cols;
        const u1 = (c + (ground ? 0.88 : 0.8)) / f.cols;
        quad(g, f, u0, u1, v0, v1);
        if (lit) {
          const y0 = lerp(lerp(f.t0, f.b0, v0), lerp(f.t1, f.b1, v0), u0);
          const y1 = lerp(lerp(f.t0, f.b0, v1), lerp(f.t1, f.b1, v1), u0);
          const gr = g.createLinearGradient(0, y0, 0, y1);
          gr.addColorStop(0, '#fbe7b8');
          gr.addColorStop(1, '#e3b56f');
          g.fillStyle = gr;
        } else {
          // dark glass reflecting the dusk sky
          const y0 = lerp(lerp(f.t0, f.b0, v0), lerp(f.t1, f.b1, v0), u0);
          const y1 = lerp(lerp(f.t0, f.b0, v1), lerp(f.t1, f.b1, v1), u0);
          const gr = g.createLinearGradient(0, y0, 0, y1);
          gr.addColorStop(0, '#6b77a3');
          gr.addColorStop(1, '#3b4566');
          g.fillStyle = gr;
        }
        g.fill();
      }
    }

    // vertical fins between the windows
    g.fillStyle = 'rgba(244,236,230,0.55)';
    for (let c = 0; c <= f.cols; c += 1) {
      const u = c / f.cols;
      quad(g, f, Math.max(0, u - 0.035 / f.cols * 3), Math.min(1, u + 0.035 / f.cols * 3), 0.02, 1);
      g.fill();
    }

    // snow on the flat roof + the roof railing
    g.fillStyle = '#f1f4fa';
    g.beginPath();
    g.moveTo(f.x0 - 1, f.t0 + 1.5);
    g.lineTo(f.x0 - 1, f.t0 - 6);
    g.lineTo(f.x1 + 1, f.t1 - 6);
    g.lineTo(f.x1 + 1, f.t1 + 1.5);
    g.closePath();
    g.fill();
    if (detail) {
      g.strokeStyle = 'rgba(80,86,110,0.55)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(f.x0, f.t0 - 16);
      g.lineTo(f.x1, f.t1 - 16);
      const posts = Math.max(1, Math.round((f.x1 - f.x0) / 34));
      for (let p = 0; p <= posts; p += 1) {
        const u = p / posts;
        const x = lerp(f.x0, f.x1, u);
        const t = lerp(f.t0, f.t1, u);
        g.moveTo(x, t - 16);
        g.lineTo(x, t - 6);
      }
      g.stroke();
    }
  }

  // warm light spilling from the lit windows
  if (detail) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.2;
    const glow = windowGlow();
    for (const f of FACADES) {
      for (let c = 0; c < f.cols; c += 2) {
        const u = (c + 0.5) / f.cols;
        const x = lerp(f.x0, f.x1, u);
        const y = lerp(lerp(f.t0, f.b0, 0.85), lerp(f.t1, f.b1, 0.85), u);
        g.drawImage(glow, x - 40, y - 40, 80, 80);
      }
    }
    g.restore();
  }
}

/** A young bare tree with snow along its upper branches. */
function bareTree(g: CanvasRenderingContext2D, x: number, y: number, h: number, rng: () => number): void {
  const branch = (bx: number, by: number, len: number, ang: number, w: number, depth: number) => {
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;
    g.strokeStyle = '#3c3a46';
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    if (depth <= 2 && Math.abs(Math.cos(ang)) > 0.2) {
      g.strokeStyle = 'rgba(246,248,252,0.85)';
      g.lineWidth = Math.max(0.8, w * 0.6);
      g.beginPath();
      g.moveTo(bx, by - w * 0.6);
      g.lineTo(ex, ey - w * 0.6);
      g.stroke();
    }
    if (depth === 0) return;
    const n = 2 + (rng() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i += 1) {
      const spread = 0.35 + rng() * 0.35;
      const a = ang + (i - (n - 1) / 2) * spread + (rng() - 0.5) * 0.2;
      branch(ex, ey, len * (0.62 + rng() * 0.15), a, w * 0.62, depth - 1);
    }
  };
  // trunk, stake and the snow round its foot
  g.strokeStyle = '#6b5a4a';
  g.lineWidth = Math.max(1, h * 0.012);
  g.beginPath();
  g.moveTo(x + h * 0.06, y);
  g.lineTo(x + h * 0.05, y - h * 0.3);
  g.stroke();
  branch(x, y, h * 0.42, -Math.PI / 2 + (rng() - 0.5) * 0.08, Math.max(1.5, h * 0.035), 4);
  g.fillStyle = 'rgba(244,247,252,0.9)';
  g.beginPath();
  g.ellipse(x, y, h * 0.11, h * 0.02, 0, 0, Math.PI * 2);
  g.fill();
}

function streetLamp(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const glow = g.createRadialGradient(x, y - h, 0, x, y - h, h * 0.55);
  glow.addColorStop(0, 'rgba(255,226,170,0.55)');
  glow.addColorStop(1, 'rgba(255,226,170,0)');
  g.fillStyle = glow;
  g.fillRect(x - h * 0.6, y - h * 1.6, h * 1.2, h * 1.2);
  g.fillStyle = '#4b4c58';
  g.fillRect(x - h * 0.012, y - h, h * 0.024, h);
  g.fillStyle = '#fff1cf';
  g.fillRect(x - h * 0.03, y - h * 1.02, h * 0.06, h * 0.05);
  g.fillStyle = '#f2f5fa';
  g.fillRect(x - h * 0.045, y - h * 1.04, h * 0.09, h * 0.022);
}

/** Boardwalk with step lights and railings, from the viewer toward the courtyard. */
function boardwalk(g: CanvasRenderingContext2D): void {
  const farL = { x: 872, y: 846 };
  const farR = { x: 1034, y: 846 };
  const nearL = { x: 440, y: VH };
  const nearR = { x: 1566, y: VH };
  const deck = g.createLinearGradient(0, farL.y, 0, VH);
  deck.addColorStop(0, '#a49aa0');
  deck.addColorStop(1, '#8a7c78');
  g.fillStyle = deck;
  g.beginPath();
  g.moveTo(farL.x, farL.y);
  g.lineTo(farR.x, farR.y);
  g.lineTo(nearR.x, nearR.y);
  g.lineTo(nearL.x, nearL.y);
  g.closePath();
  g.fill();

  // planks, closer together in the distance
  const at = (t: number) => {
    const y = lerp(farL.y, nearL.y, t);
    return { y, xl: lerp(farL.x, nearL.x, t), xr: lerp(farR.x, nearR.x, t) };
  };
  const N = 34;
  for (let i = 1; i < N; i += 1) {
    const t = Math.pow(i / N, 1.7);
    const p = at(t);
    g.strokeStyle = `rgba(60,48,48,${0.18 + 0.2 * t})`;
    g.lineWidth = 0.8 + 2.2 * t;
    g.beginPath();
    g.moveTo(p.xl, p.y);
    g.lineTo(p.xr, p.y);
    g.stroke();
  }

  // snow drifted along both edges, a trodden path down the middle
  const edge = (side: -1 | 1) => {
    g.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const p = at(i / 40);
      const x = side < 0 ? p.xl : p.xr;
      if (i === 0) g.moveTo(x, p.y);
      else g.lineTo(x, p.y);
    }
    for (let i = 40; i >= 0; i -= 1) {
      const p = at(i / 40);
      // a soft drift line, gently uneven
      const w = (p.xr - p.xl) * (0.14 + 0.012 * Math.sin(i * 0.9 + (side > 0 ? 2 : 0)));
      g.lineTo(side < 0 ? p.xl + w : p.xr - w, p.y);
    }
    g.closePath();
    g.fillStyle = 'rgba(240,243,250,0.92)';
    g.fill();
  };
  edge(-1);
  edge(1);
  const dust = g.createLinearGradient(0, farL.y, 0, VH);
  dust.addColorStop(0, 'rgba(236,240,248,0.75)');
  dust.addColorStop(1, 'rgba(236,240,248,0.18)');
  g.fillStyle = dust;
  g.beginPath();
  g.moveTo(farL.x, farL.y);
  g.lineTo(farR.x, farR.y);
  g.lineTo(nearR.x, nearR.y);
  g.lineTo(nearL.x, nearL.y);
  g.closePath();
  g.fill();

  // step lights in the deck
  for (const t of [0.07, 0.17, 0.32, 0.55, 0.86]) {
    const p = at(t);
    for (const f of [0.22, 0.78]) {
      const x = lerp(p.xl, p.xr, f + (f < 0.5 ? 0.04 : -0.04) * (1 - t));
      const r = 2 + 7 * t;
      const gl = g.createRadialGradient(x, p.y, 0, x, p.y, r * 5);
      gl.addColorStop(0, 'rgba(255,240,205,0.65)');
      gl.addColorStop(1, 'rgba(255,240,205,0)');
      g.fillStyle = gl;
      g.fillRect(x - r * 5, p.y - r * 5, r * 10, r * 10);
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.ellipse(x, p.y, r, r * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  // railings on both sides, running off the bottom of the frame
  const railing = (far: { x: number; y: number }, near: { x: number; y: number }) => {
    const pt = (t: number) => ({ x: lerp(far.x, near.x, t), y: lerp(far.y, near.y, t), h: 52 + 190 * t });
    const ts: number[] = [];
    for (let t = 0.0; t < 2.4; t += 0.014 + t * 0.07) ts.push(t);
    g.lineCap = 'butt';
    // balusters
    for (const [i, t] of ts.entries()) {
      const p = pt(t);
      g.strokeStyle = i % 6 === 0 ? '#5d5662' : '#6f6873';
      g.lineWidth = (i % 6 === 0 ? 2 : 0.9) * (1 + 2.2 * t);
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x, p.y - p.h);
      g.stroke();
    }
    // top + bottom rails, with snow along the top
    for (const [k, frac] of [0.12, 1].entries()) {
      for (let i = 1; i < ts.length; i += 1) {
        const a = pt(ts[i - 1]!);
        const b = pt(ts[i]!);
        const w = (k === 1 ? 2.6 : 1.3) * (1 + 2.2 * ts[i]!);
        g.strokeStyle = '#5a5360';
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(a.x, a.y - a.h * frac);
        g.lineTo(b.x, b.y - b.h * frac);
        g.stroke();
        if (k === 1) {
          g.strokeStyle = 'rgba(246,248,252,0.95)';
          g.lineWidth = w * 0.9;
          g.beginPath();
          g.moveTo(a.x, a.y - a.h - w * 0.7);
          g.lineTo(b.x, b.y - b.h - w * 0.7);
          g.stroke();
        }
      }
    }
  };
  railing(farL, { x: nearL.x, y: nearL.y });
  railing(farR, { x: nearR.x, y: nearR.y });
}

/** Full "Winter Night at Jouy-en-Josas" backdrop, painted once per size. */
export function paintCampus(W: number, H: number, dpr: number): HTMLCanvasElement {
  const c = canvas(W * dpr, H * dpr);
  const g = c.getContext('2d')!;
  const k = Math.max(W / VW, H / VH);
  const ox = (W - VW * k) / 2;
  const oy = H - VH * k;
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  const left = -ox / k;
  const top = -oy / k;
  const right = (W - ox) / k;
  const rng = mulberry(21);

  // blue-hour sky fading to pink at the horizon
  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#26386a');
  sky.addColorStop(0.45, '#5368a4');
  sky.addColorStop(0.8, '#9c98c6');
  sky.addColorStop(1, '#d4b2c6');
  g.fillStyle = sky;
  g.fillRect(left, top, right - left, GROUND - top + 2);

  // soft pink cloud streaks
  g.save();
  g.filter = 'blur(18px)';
  for (let i = 0; i < 9; i += 1) {
    const x = 150 + rng() * 1700;
    const y = 220 + rng() * 260;
    g.fillStyle = `rgba(${210 + rng() * 30},${170 + rng() * 30},${200 + rng() * 30},${0.12 + rng() * 0.12})`;
    g.beginPath();
    g.ellipse(x, y, 160 + rng() * 220, 14 + rng() * 18, -0.05 + rng() * 0.1, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // a few early stars
  for (let i = 0; i < 70; i += 1) {
    const y = top + Math.pow(rng(), 1.8) * (360 - top);
    g.globalAlpha = (0.2 + rng() * 0.55) * Math.max(0, 1 - (y - top) / (380 - top));
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(left + rng() * (right - left), y, 0.6 + rng() * 1.1, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // woods at the edges of campus
  g.fillStyle = '#3b3f5e';
  for (let x = left - 20; x < right + 20; x += 9 + rng() * 14) {
    if (x > 60 && x < 1930) continue;
    const h = 60 + rng() * 120;
    g.beginPath();
    g.ellipse(x, GROUND - h * 0.45, h * 0.28, h * 0.55, 0, 0, Math.PI * 2);
    g.fill();
  }

  // snowy lawns and courtyard
  const lawn = g.createLinearGradient(0, GROUND, 0, VH);
  lawn.addColorStop(0, '#b8b6d2');
  lawn.addColorStop(0.35, '#d3d5e8');
  lawn.addColorStop(1, '#eef1f8');
  g.fillStyle = lawn;
  g.fillRect(left, GROUND, right - left, VH - GROUND + 2);

  drawHecBuilding(g);

  // courtyard paving catching the window light
  const yard = g.createRadialGradient(950, 800, 10, 950, 800, 520);
  yard.addColorStop(0, 'rgba(255,226,180,0.28)');
  yard.addColorStop(1, 'rgba(255,226,180,0)');
  g.fillStyle = yard;
  g.fillRect(400, 760, 1100, 140);

  for (const [x, y, h] of [
    [505, 772, 150],
    [1040, 770, 125],
    [1634, 764, 118],
    [228, 762, 115],
  ] as const) {
    streetLamp(g, x, y, h);
  }
  for (const [x, y, h] of [
    [452, 772, 205],
    [640, 776, 215],
    [712, 776, 160],
    [902, 776, 150],
    [1030, 772, 156],
    [1112, 772, 140],
    [1188, 772, 136],
    [1388, 770, 160],
    [1586, 770, 178],
    [1722, 766, 168],
    [1832, 760, 150],
  ] as const) {
    bareTree(g, x, y, h, rng);
  }

  boardwalk(g);
  return c;
}

/* ------------------------------------------------- wallpaper decorations */

const BULBS = ['#ffd27a', '#ff9a7a', '#ffe9b8', '#9fd0ff', '#ffd27a', '#c4f0b0'];

interface Bulb {
  x: number;
  y: number;
  color: string;
  phase: number;
  speed: number;
}

/** Tiny bare tree for the corner vignette. */
function vignetteTree(g: CanvasRenderingContext2D, x: number, y: number, h: number, rng: () => number): void {
  g.strokeStyle = '#3c3a46';
  g.lineCap = 'round';
  const b = (bx: number, by: number, len: number, ang: number, w: number, d: number) => {
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.lineTo(ex, ey);
    g.stroke();
    if (d > 0) {
      b(ex, ey, len * 0.66, ang - 0.4 - rng() * 0.2, w * 0.6, d - 1);
      b(ex, ey, len * 0.66, ang + 0.4 + rng() * 0.2, w * 0.6, d - 1);
    }
  };
  b(x, y, h * 0.42, -Math.PI / 2, 1.6, 3);
}

export class Decorations {
  private W = 0;
  private bulbs: Bulb[] = [];
  private wire: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private glows = new Map<string, HTMLCanvasElement>();
  private lanternXs: number[] = [];

  constructor(private dpr: number) {}

  resize(W: number, H: number): void {
    this.W = W;
    void H;
    const dpr = this.dpr;
    // swags of fairy lights along the top edge
    this.bulbs = [];
    this.wire = canvas(W * dpr, 60 * dpr);
    const g = this.wire.getContext('2d')!;
    g.scale(dpr, dpr);
    g.strokeStyle = 'rgba(30,40,40,0.55)';
    g.lineWidth = 1.1;
    const swags = Math.max(3, Math.round(W / 300));
    const span = W / swags;
    let k = 0;
    for (let s = 0; s < swags; s += 1) {
      const a = s * span;
      const b = a + span;
      const sag = 20 + (s % 2) * 8;
      g.beginPath();
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const x = a + (b - a) * t;
        const y = 2 + sag * Math.sin(Math.PI * t);
        if (t === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      const n = Math.max(6, Math.round(span / 30));
      for (let i = 1; i < n; i += 1) {
        const t = i / n;
        this.bulbs.push({
          x: a + (b - a) * t,
          y: 2 + sag * Math.sin(Math.PI * t) + 4,
          color: BULBS[k % BULBS.length]!,
          phase: (k * 1.7) % (Math.PI * 2),
          speed: 0.6 + ((k * 37) % 10) / 12,
        });
        k += 1;
      }
    }
    // little campus vignette for the bottom-right corner
    const vw = 320;
    const vh = 78;
    this.vignette = canvas(vw * dpr, vh * dpr);
    const v = this.vignette.getContext('2d')!;
    const vk = (vw - 8) / 1900;
    v.setTransform(dpr * vk, 0, 0, dpr * vk, dpr * (4 - 46 * vk), dpr * (vh - 6 - 772 * vk));
    drawHecBuilding(v, 7, false);
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vr = mulberry(4);
    for (const [x, h] of [[30, 34], [96, 30], [168, 26], [236, 30], [292, 32]] as const) {
      vignetteTree(v, x, vh - 4, h, vr);
    }
    this.lanternXs = [0.3, 0.5, 0.7].map((f) => f * W);
  }

  private glow(color: string): HTMLCanvasElement {
    let c = this.glows.get(color);
    if (c) return c;
    const s = 22;
    c = canvas(s * this.dpr, s * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, color);
    gr.addColorStop(0.25, color + 'cc');
    gr.addColorStop(1, color + '00');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    this.glows.set(color, c);
    return c;
  }

  /** Behind the snow piles: the vignette and lanterns sink into the drift. */
  drawBack(g: CanvasRenderingContext2D, groundTop: (x: number) => number, t: number, overlay: boolean): void {
    if (overlay && this.vignette) {
      const vw = this.vignette.width / this.dpr;
      const vh = this.vignette.height / this.dpr;
      const x = this.W - vw - 24;
      const y = Math.min(groundTop(x + vw * 0.5), groundTop(x + vw * 0.2), groundTop(x + vw * 0.8)) - vh + 14;
      g.drawImage(this.vignette, x, y, vw, vh);
    }
    // the full-sky scene has its own lamp-lit path
    for (const [i, x] of (overlay ? this.lanternXs : []).entries()) {
      const base = groundTop(x) + 8;
      const h = 34;
      const flick = 0.8 + 0.2 * Math.sin(t * 7 + i * 2) * Math.sin(t * 3.1 + i);
      const gl = g.createRadialGradient(x, base - h, 0, x, base - h, 34);
      gl.addColorStop(0, `rgba(255,196,110,${0.45 * flick})`);
      gl.addColorStop(1, 'rgba(255,196,110,0)');
      g.fillStyle = gl;
      g.fillRect(x - 36, base - h - 36, 72, 72);
      g.fillStyle = '#1c2236';
      g.fillRect(x - 1.2, base - h + 6, 2.4, h - 6);
      g.beginPath();
      g.roundRect(x - 6, base - h - 7, 12, 14, 2);
      g.fill();
      g.fillStyle = `rgba(255,214,140,${0.85 * flick + 0.15})`;
      g.fillRect(x - 4, base - h - 5, 8, 10);
      g.fillStyle = 'rgba(238,244,252,0.95)';
      g.beginPath();
      g.moveTo(x - 8, base - h - 7);
      g.lineTo(x, base - h - 13);
      g.lineTo(x + 8, base - h - 7);
      g.closePath();
      g.fill();
    }
  }

  /** In front: fairy lights along the top. */
  drawFront(g: CanvasRenderingContext2D, t: number): void {
    if (this.wire) g.drawImage(this.wire, 0, 0, this.W, 60);
    for (const b of this.bulbs) {
      const a = 0.55 + 0.45 * Math.sin(t * b.speed + b.phase);
      g.globalAlpha = 0.35 + 0.65 * a;
      g.drawImage(this.glow(b.color), b.x - 11, b.y - 11, 22, 22);
      g.globalAlpha = 1;
      g.fillStyle = b.color;
      g.beginPath();
      g.ellipse(b.x, b.y + 1, 2.2, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2b3030';
      g.fillRect(b.x - 1.2, b.y - 3.6, 2.4, 2);
    }
  }

  caption(g: CanvasRenderingContext2D, x: number, y: number, overlay: boolean): void {
    g.save();
    g.font = '500 13px "Didot", "Bodoni 72", "Times New Roman", serif';
    g.letterSpacing = '2px';
    g.textBaseline = 'alphabetic';
    if (overlay) {
      g.shadowColor = 'rgba(10,20,40,0.55)';
      g.shadowBlur = 6;
    }
    g.fillStyle = overlay ? 'rgba(255,255,255,0.85)' : 'rgba(44,60,98,0.6)';
    g.fillText('JOUY-EN-JOSAS  ·  HEC PARIS MBA', x, y);
    g.restore();
  }
}
