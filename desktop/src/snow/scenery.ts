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

/* ------------------------------------------------------------- Christmas */

/** A light bulb that twinkles; drawn every frame on top of a static layer. */
export interface Twinkle {
  x: number;
  y: number;
  r: number;
  color: string;
  phase: number;
  speed: number;
}

const WARM = '#ffe4a8';
const TREE_BULBS = ['#ffe4a8', '#ffd27a', '#ff9a86', '#ffe4a8', '#bfe3ff'];
const BAUBLES = ['#b3263a', '#d4a03f', '#c9d2e0', '#8c1c2b', '#d4a03f'];

function bulb(x: number, y: number, r: number, color: string, rng: () => number): Twinkle {
  return { x, y, r, color, phase: rng() * Math.PI * 2, speed: 0.8 + rng() * 1.6 };
}

function bauble(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.35, r * 0.32, 0, Math.PI * 2);
  g.fill();
}

/**
 * A decorated fir: snowy tiers, a gold garland, baubles and a star. Pushes
 * the positions of its fairy lights into `lights` (same coordinates as g).
 */
export function drawChristmasTree(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  rng: () => number,
  lights: Twinkle[],
  bulbR: number,
): void {
  const trunkH = h * 0.07;
  g.fillStyle = '#4a3428';
  g.fillRect(x - h * 0.028, y - trunkH - 2, h * 0.056, trunkH + 2);
  const bottom = y - trunkH;
  const top = y - h * 0.9;
  const span = bottom - top;
  const tiers = 5;
  for (let i = 0; i < tiers; i += 1) {
    const yB = bottom - i * span * 0.165;
    const yA = i === tiers - 1 ? top : yB - span * 0.36;
    const w = h * 0.34 * (1 - i * 0.165);
    const fill = g.createLinearGradient(x - w, 0, x + w, 0);
    fill.addColorStop(0, '#2f6b50');
    fill.addColorStop(0.55, '#1f4d39');
    fill.addColorStop(1, '#143426');
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x, yA);
    g.quadraticCurveTo(x - w * 0.3, yA + (yB - yA) * 0.6, x - w, yB);
    const scallops = 5;
    for (let k = 0; k < scallops; k += 1) {
      const xa = x - w + ((k + 0.5) * 2 * w) / scallops;
      const xb = x - w + ((k + 1) * 2 * w) / scallops;
      g.quadraticCurveTo(xa, yB + h * 0.022, xb, yB);
    }
    g.quadraticCurveTo(x + w * 0.3, yA + (yB - yA) * 0.6, x, yA);
    g.closePath();
    g.fill();
    // snow resting along the scalloped hem and the upper left slope
    g.strokeStyle = 'rgba(244,247,252,0.92)';
    g.lineWidth = Math.max(1, h * 0.012);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - w, yB);
    for (let k = 0; k < scallops; k += 1) {
      const xa = x - w + ((k + 0.5) * 2 * w) / scallops;
      const xb = x - w + ((k + 1) * 2 * w) / scallops;
      g.quadraticCurveTo(xa, yB + h * 0.016, xb, yB);
    }
    g.stroke();
    g.beginPath();
    g.moveTo(x - 1, yA + 2);
    g.quadraticCurveTo(x - w * 0.3, yA + (yB - yA) * 0.6, x - w * 0.78, yB - (yB - yA) * 0.12);
    g.strokeStyle = 'rgba(244,247,252,0.55)';
    g.stroke();
    // a gold garland swag across the tier, lights strung along it
    const gy0 = lerp(yA, yB, 0.45);
    const gy1 = lerp(yA, yB, 0.8);
    const gx0 = x - w * 0.55;
    const gx1 = x + w * 0.62;
    g.strokeStyle = 'rgba(226,182,90,0.85)';
    g.lineWidth = Math.max(0.8, h * 0.006);
    g.beginPath();
    g.moveTo(gx0, gy0);
    g.quadraticCurveTo(x, gy1 + h * 0.03, gx1, gy1);
    g.stroke();
    const n = 3 + Math.round(w / (h * 0.06));
    for (let k = 0; k <= n; k += 1) {
      const t = k / n;
      const lx = (1 - t) * (1 - t) * gx0 + 2 * (1 - t) * t * x + t * t * gx1;
      const ly = (1 - t) * (1 - t) * gy0 + 2 * (1 - t) * t * (gy1 + h * 0.03) + t * t * gy1;
      lights.push(bulb(lx, ly, bulbR, TREE_BULBS[Math.floor(rng() * TREE_BULBS.length)]!, rng));
    }
    // baubles
    for (let k = 0; k < 3; k += 1) {
      const v = 0.45 + rng() * 0.45;
      const yy = lerp(yA, yB, v);
      const half = w * v * 0.8;
      bauble(g, x - half + rng() * half * 2, yy, Math.max(1.5, h * 0.022), BAUBLES[Math.floor(rng() * BAUBLES.length)]!);
    }
  }
  // star
  const sr = h * 0.055;
  const glow = g.createRadialGradient(x, top - sr * 0.2, 0, x, top - sr * 0.2, sr * 2.2);
  glow.addColorStop(0, 'rgba(255,220,130,0.55)');
  glow.addColorStop(1, 'rgba(255,220,130,0)');
  g.fillStyle = glow;
  g.fillRect(x - sr * 2.2, top - sr * 2.4, sr * 4.4, sr * 4.4);
  g.fillStyle = '#ffd66b';
  g.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 === 0 ? sr : sr * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = top - sr * 0.2 + Math.sin(a) * rr;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  lights.push({ ...bulb(x, top - sr * 0.2, bulbR * 1.6, '#ffd66b', rng), speed: 0.6 });
}

/** A little stack of wrapped presents with a dusting of snow. */
export function drawPresents(g: CanvasRenderingContext2D, x: number, y: number, s: number, rng: () => number): void {
  const boxes: Array<[number, number, number, string, string]> = [
    [-0.9, 1, 0.8, '#a8283a', '#e8c46a'],
    [0.25, 0.8, 0.95, '#2f5d4a', '#f2ede2'],
    [-0.25, 0.62, 0.6, '#efe6d6', '#b3263a'],
  ];
  for (const [dx, w, hh, col, rib] of boxes) {
    const bw = s * w;
    const bh = s * hh;
    const bx = x + dx * s;
    const by = y - bh - (col === '#efe6d6' ? s * 0.55 : 0);
    g.fillStyle = col;
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(bx + bw * 0.62, by, bw * 0.38, bh);
    g.fillStyle = rib;
    g.fillRect(bx + bw * 0.44, by, bw * 0.12, bh);
    g.fillRect(bx, by + bh * 0.42, bw, bh * 0.14);
    // bow
    g.beginPath();
    g.ellipse(bx + bw * 0.42, by - s * 0.06, s * 0.12, s * 0.07, -0.5, 0, Math.PI * 2);
    g.ellipse(bx + bw * 0.58, by - s * 0.06, s * 0.12, s * 0.07, 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(246,248,252,0.9)';
    g.fillRect(bx - 0.5, by - 1, bw + 1, Math.max(1, s * 0.07));
    void rng;
  }
}

/** A young bare tree with snow along its upper branches. */
function bareTree(g: CanvasRenderingContext2D, x: number, y: number, h: number, rng: () => number, lights: Twinkle[] | null): void {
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
    if (lights && depth <= 1 && rng() < (depth === 0 ? 0.28 : 0.45)) {
      lights.push(bulb(ex, ey, 1.9, WARM, rng));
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

function streetLamp(g: CanvasRenderingContext2D, x: number, y: number, h: number, wreath: boolean): void {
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
  if (wreath) {
    const wy = y - h * 0.62;
    const wr = h * 0.06;
    g.strokeStyle = '#2c5a45';
    g.lineWidth = h * 0.028;
    g.beginPath();
    g.arc(x, wy, wr, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(244,247,252,0.8)';
    g.lineWidth = h * 0.008;
    g.beginPath();
    g.arc(x, wy, wr + h * 0.008, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    g.fillStyle = '#b3263a';
    g.beginPath();
    g.ellipse(x - h * 0.022, wy + wr, h * 0.024, h * 0.014, -0.4, 0, Math.PI * 2);
    g.ellipse(x + h * 0.022, wy + wr, h * 0.024, h * 0.014, 0.4, 0, Math.PI * 2);
    g.fill();
  }
}

/** Boardwalk with step lights and railings, from the viewer toward the courtyard. */
function boardwalk(g: CanvasRenderingContext2D, lights: Twinkle[] | null, rng: () => number): void {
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

  // string lights wound along both top rails
  if (lights) {
    for (const [far, near] of [
      [farL, nearL],
      [farR, nearR],
    ] as const) {
      for (let t = 0.02; t < 2.3; t += 0.03 + t * 0.06) {
        const h = 52 + 190 * t;
        const px = lerp(far.x, near.x, t);
        const py = lerp(far.y, near.y, t) - h + h * 0.035;
        lights.push(bulb(px, py, 1.6 + 2.2 * t, WARM, rng));
      }
    }
  }
}

export interface CampusPaint {
  canvas: HTMLCanvasElement;
  /** twinkling bulbs, in CSS pixels */
  lights: Twinkle[];
}

/** Full "Winter Night at Jouy-en-Josas" backdrop, painted once per size. */
export function paintCampus(W: number, H: number, dpr: number, christmas: boolean): CampusPaint {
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

  const lights: Twinkle[] = [];
  const xl = christmas ? lights : null;
  const xr = mulberry(33);

  for (const [x, y, h] of [
    [505, 772, 150],
    [1040, 770, 125],
    [1634, 764, 118],
    [228, 762, 115],
  ] as const) {
    streetLamp(g, x, y, h, christmas);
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
    // the courtyard's own Christmas tree takes the middle spot
    if (christmas && x > 880 && x < 1060) continue;
    bareTree(g, x, y, h, rng, xl);
  }

  if (christmas) {
    drawChristmasTree(g, 953, 792, 250, xr, lights, 2.4);
    drawPresents(g, 905, 792, 22, xr);
    drawPresents(g, 990, 794, 18, xr);
    drawChristmasTree(g, 210, 934, 235, xr, lights, 2.6);
    drawPresents(g, 268, 936, 24, xr);
    drawChristmasTree(g, 1792, 934, 235, xr, lights, 2.6);
    drawPresents(g, 1712, 936, 22, xr);
  }

  boardwalk(g, xl, xr);

  // bulbs to CSS pixels
  for (const l of lights) {
    l.x = ox + l.x * k;
    l.y = oy + l.y * k;
    l.r *= k;
  }
  return { canvas: c, lights };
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
  private tree: HTMLCanvasElement | null = null;
  private treeLights: Twinkle[] = [];
  private baubles: Array<{ x: number; y: number; len: number; r: number; color: string; phase: number }> = [];

  constructor(private dpr: number) {}

  resize(W: number, H: number): void {
    this.W = W;
    void H;
    const dpr = this.dpr;
    // swags of fairy lights along the top edge
    this.bulbs = [];
    this.baubles = [];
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
      this.baubles.push({
        x: a + span / 2,
        y: 2 + sag,
        len: 15 + (s % 3) * 6,
        r: 5.5 + (s % 2) * 1.5,
        color: BAUBLES[s % BAUBLES.length]!,
        phase: s * 1.9,
      });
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
    // red velvet bows where the swags meet
    for (let s = 1; s < swags; s += 1) {
      const bx = s * span;
      g.fillStyle = '#a8233a';
      g.beginPath();
      g.ellipse(bx - 6, 6, 6.5, 3.8, -0.35, 0, Math.PI * 2);
      g.ellipse(bx + 6, 6, 6.5, 3.8, 0.35, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(bx - 1.5, 7);
      g.lineTo(bx - 6, 19);
      g.lineTo(bx - 2.5, 17.5);
      g.lineTo(bx + 0.5, 8);
      g.moveTo(bx + 1.5, 7);
      g.lineTo(bx + 6.5, 18);
      g.lineTo(bx + 3, 17);
      g.lineTo(bx - 0.5, 8);
      g.fill();
      g.fillStyle = '#7d1729';
      g.beginPath();
      g.arc(bx, 6.5, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    // a decorated tree with presents on the drift, beside the campus vignette
    this.tree = canvas(130 * dpr, 168 * dpr);
    const tg = this.tree.getContext('2d')!;
    tg.scale(dpr, dpr);
    this.treeLights = [];
    const tr = mulberry(12);
    drawChristmasTree(tg, 58, 162, 144, tr, this.treeLights, 1.7);
    drawPresents(tg, 96, 163, 13, tr);
    this.lanternXs = [0.3, 0.46, 0.62].map((f) => f * W);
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
    if (overlay && this.tree && this.vignette) {
      const vx = this.W - this.vignette.width / this.dpr - 24;
      const x = vx - 122;
      const base = Math.min(groundTop(x + 40), groundTop(x + 80)) + 12;
      const y = base - 168;
      g.drawImage(this.tree, x, y, 130, 168);
      g.save();
      g.translate(x, y);
      this.drawLights(g, this.treeLights, t);
      g.restore();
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

  /** Twinkling bulbs (trees, railings, the drift tree). */
  drawLights(g: CanvasRenderingContext2D, lights: Twinkle[], t: number): void {
    for (const l of lights) {
      const a = 0.5 + 0.5 * Math.sin(t * l.speed + l.phase);
      const R = l.r * 4.2;
      g.globalAlpha = 0.3 + 0.7 * a;
      g.drawImage(this.glow(l.color), l.x - R, l.y - R, R * 2, R * 2);
    }
    g.globalAlpha = 1;
  }

  /** In front: fairy lights along the top, with baubles hanging from them. */
  drawFront(g: CanvasRenderingContext2D, t: number): void {
    if (this.wire) g.drawImage(this.wire, 0, 0, this.W, 60);
    for (const b of this.baubles) {
      const ang = 0.08 * Math.sin(t * 1.1 + b.phase);
      const ex = b.x + Math.sin(ang) * b.len;
      const ey = b.y + Math.cos(ang) * b.len;
      g.strokeStyle = 'rgba(50,50,56,0.6)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.lineTo(ex, ey);
      g.stroke();
      g.fillStyle = '#c9a24a';
      g.fillRect(ex - 1.8, ey - 0.5, 3.6, 2.6);
      bauble(g, ex, ey + 2 + b.r, b.r, b.color);
    }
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
    g.font = '500 13px "Didot", "Bodoni 72", "Bodoni MT", Georgia, "Times New Roman", serif';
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
