import { COL, type SnowField } from './field';
import type { Ball, SnowWorld, Snowman } from './world';

/* ---------------------------------------------------------------- helpers */

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- sprites */

/** Soft round flakes, pre-rendered per radius bucket (0.25px steps). */
class FlakeSprites {
  private dots = new Map<number, HTMLCanvasElement>();
  private crystals = new Map<number, HTMLCanvasElement>();
  constructor(
    private dpr: number,
    private halo: boolean,
  ) {}

  dot(r: number): HTMLCanvasElement {
    const key = Math.round(r * 4) / 4;
    let c = this.dots.get(key);
    if (c) return c;
    const pad = 3;
    const size = (key + pad) * 2;
    c = canvas(size * this.dpr, size * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const m = size / 2;
    if (this.halo) {
      // faint cool shadow so flakes still read against a bright sky
      const sh = g.createRadialGradient(m, m + 0.4, key * 0.6, m, m + 0.4, key + 2.2);
      sh.addColorStop(0, 'rgba(30,50,85,0.22)');
      sh.addColorStop(1, 'rgba(30,50,85,0)');
      g.fillStyle = sh;
      g.fillRect(0, 0, size, size);
    }
    const soft = key > 2.6 ? 0.35 : 0.6; // big near flakes are out of focus
    const gr = g.createRadialGradient(m, m, 0, m, m, key + 0.6);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(soft, 'rgba(255,255,255,0.92)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(m, m, key + 0.6, 0, Math.PI * 2);
    g.fill();
    this.dots.set(key, c);
    return c;
  }

  crystal(r: number): HTMLCanvasElement {
    const key = Math.round(r * 2) / 2;
    let c = this.crystals.get(key);
    if (c) return c;
    const size = (key + 3) * 2;
    c = canvas(size * this.dpr, size * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    const m = size / 2;
    g.translate(m, m);
    g.lineCap = 'round';
    const arms = () => {
      for (let i = 0; i < 6; i += 1) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -key);
        for (const f of [0.45, 0.7]) {
          const l = key * (f === 0.45 ? 0.34 : 0.24);
          g.moveTo(0, -key * f);
          g.lineTo(-l * 0.8, -key * f - l);
          g.moveTo(0, -key * f);
          g.lineTo(l * 0.8, -key * f - l);
        }
        g.stroke();
        g.restore();
      }
    };
    if (this.halo) {
      g.strokeStyle = 'rgba(30,50,85,0.25)';
      g.lineWidth = Math.max(1.6, key * 0.3);
      arms();
    }
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = Math.max(0.7, key * 0.13);
    g.shadowColor = 'rgba(255,255,255,0.8)';
    g.shadowBlur = 2;
    arms();
    this.crystals.set(key, c);
    return c;
  }
}

/* ------------------------------------------------------------- background */

function ridge(rng: () => number, W: number, base: number, amp: number, rough: number): number[] {
  const pts: number[] = [];
  const p = [rng() * 10, rng() * 10, rng() * 10, rng() * 10];
  for (let x = 0; x <= W + 8; x += 8) {
    const y =
      base -
      amp *
        (0.55 * Math.sin(x / (420 * rough) + p[0]!) +
          0.3 * Math.sin(x / (190 * rough) + p[1]!) +
          0.15 * Math.abs(Math.sin(x / (77 * rough) + p[2]!)) +
          0.08 * Math.sin(x / (23 * rough) + p[3]!));
    pts.push(y);
  }
  return pts;
}

function fillRidge(g: CanvasRenderingContext2D, pts: number[], H: number, fill: string | CanvasGradient): void {
  g.beginPath();
  g.moveTo(0, H);
  pts.forEach((y, i) => g.lineTo(i * 8, y));
  g.lineTo((pts.length - 1) * 8, H);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function pine(g: CanvasRenderingContext2D, x: number, y: number, h: number, color: string): void {
  g.fillStyle = color;
  const tiers = 4;
  for (let i = 0; i < tiers; i += 1) {
    const ty = y - (h * i) / tiers - h * 0.12;
    const w = (h * 0.42 * (tiers - i)) / tiers + h * 0.06;
    g.beginPath();
    g.moveTo(x, ty - h * 0.42);
    g.lineTo(x - w, ty);
    g.lineTo(x + w, ty);
    g.closePath();
    g.fill();
  }
  g.fillRect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.14);
}

/** Twilight landscape for the "Full Winter Sky" mode, drawn once per size. */
export function paintSky(W: number, H: number, dpr: number): HTMLCanvasElement {
  const c = canvas(W * dpr, H * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const rng = mulberry(7);

  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a1229');
  sky.addColorStop(0.42, '#18284b');
  sky.addColorStop(0.72, '#33476f');
  sky.addColorStop(1, '#5d6f95');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (let i = 0; i < (W * H) / 5200; i += 1) {
    const y = Math.pow(rng(), 1.6) * H * 0.62;
    g.globalAlpha = (0.25 + rng() * 0.6) * (1 - y / (H * 0.7));
    g.fillStyle = rng() < 0.15 ? '#ffe9c4' : '#ffffff';
    g.beginPath();
    g.arc(rng() * W, y, 0.35 + rng() * 0.9, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Moon with a wide, soft halo
  const mx = W * 0.79;
  const my = H * 0.17;
  const halo = g.createRadialGradient(mx, my, 10, mx, my, 220);
  halo.addColorStop(0, 'rgba(255,244,222,0.28)');
  halo.addColorStop(0.3, 'rgba(220,228,255,0.08)');
  halo.addColorStop(1, 'rgba(220,228,255,0)');
  g.fillStyle = halo;
  g.fillRect(mx - 240, my - 240, 480, 480);
  const disk = g.createRadialGradient(mx - 7, my - 8, 2, mx, my, 27);
  disk.addColorStop(0, '#fffaf0');
  disk.addColorStop(1, '#e9dfcb');
  g.fillStyle = disk;
  g.beginPath();
  g.arc(mx, my, 26, 0, Math.PI * 2);
  g.fill();

  // Three ranges, cooler and hazier with distance
  const far = ridge(rng, W, H * 0.6, H * 0.11, 1.3);
  fillRidge(g, far, H, '#2c3e63');
  const snowcap = g.createLinearGradient(0, H * 0.45, 0, H * 0.66);
  snowcap.addColorStop(0, 'rgba(214,226,248,0.35)');
  snowcap.addColorStop(1, 'rgba(214,226,248,0)');
  fillRidge(g, far, H, snowcap);
  const mist = g.createLinearGradient(0, H * 0.58, 0, H * 0.75);
  mist.addColorStop(0, 'rgba(150,170,215,0)');
  mist.addColorStop(1, 'rgba(150,170,215,0.22)');
  g.fillStyle = mist;
  g.fillRect(0, H * 0.55, W, H * 0.25);

  const mid = ridge(rng, W, H * 0.73, H * 0.06, 0.9);
  fillRidge(g, mid, H, '#233456');

  // a small cabin with a warm window on the middle range
  const cx = Math.round(W * 0.27);
  const cy = (mid[Math.round(cx / 8)] ?? H * 0.73) + 6;
  const glow = g.createRadialGradient(cx, cy - 8, 1, cx, cy - 8, 60);
  glow.addColorStop(0, 'rgba(255,196,110,0.35)');
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  g.fillStyle = glow;
  g.fillRect(cx - 60, cy - 70, 120, 120);
  g.fillStyle = '#17233d';
  g.fillRect(cx - 14, cy - 15, 28, 16);
  g.beginPath();
  g.moveTo(cx - 18, cy - 14);
  g.lineTo(cx, cy - 28);
  g.lineTo(cx + 18, cy - 14);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(238,244,255,0.85)';
  g.beginPath();
  g.moveTo(cx - 19, cy - 13);
  g.lineTo(cx, cy - 29);
  g.lineTo(cx + 19, cy - 13);
  g.lineTo(cx + 15, cy - 13);
  g.lineTo(cx, cy - 25);
  g.lineTo(cx - 15, cy - 13);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffcc7a';
  g.fillRect(cx - 7, cy - 10, 6, 5);
  g.fillRect(cx + 3, cy - 10, 6, 5);

  const near = ridge(rng, W, H * 0.84, H * 0.035, 0.7);
  // moonlit snowfield in the foreground
  const field = g.createLinearGradient(0, H * 0.78, 0, H);
  field.addColorStop(0, '#8e9fc0');
  field.addColorStop(0.35, '#b4c1da');
  field.addColorStop(1, '#dbe3f0');
  fillRidge(g, near, H, field);
  for (let x = rng() * 30; x < W; x += 18 + rng() * 60) {
    if (Math.abs(x - cx) < 40 && rng() < 0.9) continue;
    const h = 22 + rng() * 34;
    const py = (near[Math.round(x / 8)] ?? H * 0.84) + 4;
    pine(g, x, py, h, rng() < 0.5 ? '#14203a' : '#1a2742');
    // a dusting of snow on the boughs
    g.fillStyle = 'rgba(225,233,247,0.55)';
    for (let i = 0; i < 4; i += 1) {
      const ty = py - (h * i) / 4 - h * 0.12 - h * 0.42;
      g.beginPath();
      g.moveTo(x, ty);
      g.lineTo(x - h * 0.07, ty + h * 0.1);
      g.lineTo(x + h * 0.07, ty + h * 0.1);
      g.closePath();
      g.fill();
    }
  }
  return c;
}

/* ----------------------------------------------------------- snow fields */

function drawField(g: CanvasRenderingContext2D, f: SnowField, baseY: number, halo: boolean, clipTo?: number): void {
  const n = f.cols;
  let start = 0;
  while (start < n && f.h[start]! < 0.25) start += 1;
  let end = n - 1;
  while (end > start && f.h[end]! < 0.25) end -= 1;
  if (start >= end) return;
  let peak = 0;
  for (let i = start; i <= end; i += 1) peak = Math.max(peak, f.h[i]!);

  const px = (i: number) => f.x0 + i * COL + COL / 2;
  const py = (i: number) => baseY - f.h[i]!;
  const crest = () => {
    g.moveTo(px(start) - COL / 2, baseY - f.h[start]! * 0.4);
    g.lineTo(px(start), py(start));
    for (let i = start; i < end; i += 1) {
      g.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
    }
    g.lineTo(px(end), py(end));
    g.lineTo(px(end) + COL / 2, baseY - f.h[end]! * 0.4);
  };

  const bottom = clipTo ?? baseY + 1;
  g.save();
  if (halo) {
    g.shadowColor = 'rgba(25,45,80,0.28)';
    g.shadowBlur = 8;
    g.shadowOffsetY = 1;
  }
  const fill = g.createLinearGradient(0, baseY - peak, 0, bottom);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(Math.min(0.9, 6 / Math.max(6, bottom - baseY + peak)), '#f7f9fc');
  fill.addColorStop(1, '#dde6f1');
  g.fillStyle = fill;
  g.beginPath();
  crest();
  g.lineTo(px(end) + COL / 2, bottom);
  g.lineTo(px(start) - COL / 2, bottom);
  g.closePath();
  g.fill();
  g.restore();

  // cool shading just under the crest, then a bright rim
  g.save();
  g.translate(0, 2.2);
  g.strokeStyle = 'rgba(150,172,205,0.28)';
  g.lineWidth = 2.5;
  g.beginPath();
  crest();
  g.stroke();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 1.2;
  g.beginPath();
  crest();
  g.stroke();
}

/* ------------------------------------------------------ snowballs & men */

function sphere(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const gr = g.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r * 1.05);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.5, '#f4f7fb');
  gr.addColorStop(0.82, '#dfe7f1');
  gr.addColorStop(1, '#bccadd');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function contactShadow(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.2);
  gr.addColorStop(0, 'rgba(70,95,135,0.26)');
  gr.addColorStop(1, 'rgba(70,95,135,0)');
  g.save();
  g.translate(x, y);
  g.scale(1, 0.28);
  g.translate(-x, -y);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r * 1.2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawBall(g: CanvasRenderingContext2D, b: Ball): void {
  if (b.state === 'rest' && !b.below) contactShadow(g, b.x, b.y + b.r * 0.72, b.r);
  sphere(g, b.x, b.y, b.r);
  // packed-snow texture that turns as the ball rolls
  g.fillStyle = 'rgba(140,160,190,0.22)';
  for (let i = 0; i < 7; i += 1) {
    const a = b.rot + i * 2.4;
    const c = Math.cos(a);
    if (c < -0.2) continue;
    const sx = b.x + Math.sin(a) * b.r * 0.62;
    const sy = b.y + ((i * 37) % 11) / 11 * b.r * 1.1 - b.r * 0.55;
    g.beginPath();
    g.arc(sx, sy, Math.max(0.5, b.r * 0.05) * (0.5 + c * 0.5), 0, Math.PI * 2);
    g.fill();
  }
}

const SCARVES = ['#b3364a', '#2e6b58', '#c78434', '#46598c', '#8c3f6b'];

function coal(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = '#25262c';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
  g.fill();
}

function drawSnowman(g: CanvasRenderingContext2D, m: Snowman, baseX: number, baseY: number, now: number): void {
  const rng = mulberry(m.seed);
  const scarf = SCARVES[Math.floor(rng() * SCARVES.length)]!;
  const hat = rng() < 0.5 ? 'top' : 'beanie';
  const flip = rng() < 0.5 ? -1 : 1;

  const age = now - m.born;
  const pop = age < 0.9 ? 1 + 0.14 * Math.sin(age * 14) * Math.exp(-age * 5) : 1;
  g.save();
  g.translate(baseX, baseY);
  g.scale(pop, 1 / pop);
  g.translate(-baseX, -baseY);

  const [r0, r1, r2] = m.r;
  const y0 = baseY - r0 * 0.8;
  const y1 = y0 - r0 * 0.78 - r1 * 0.8;
  const y2 = y1 - r1 * 0.78 - r2 * 0.82;
  const x = baseX;

  contactShadow(g, x, baseY - 1, r0 * 1.05);

  // twig arms (behind the middle ball)
  g.strokeStyle = '#5e4330';
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.4, r1 * 0.075);
  for (const side of [-1, 1]) {
    const sx = x + side * r1 * 0.7;
    const sy = y1 - r1 * 0.05;
    const ex = x + side * r1 * 1.95;
    const ey = y1 - r1 * (side === flip ? 0.95 : 0.35);
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(ex, ey);
    const fx = sx + (ex - sx) * 0.68;
    const fy = sy + (ey - sy) * 0.68;
    g.moveTo(fx, fy);
    g.lineTo(fx + side * r1 * 0.22, fy - r1 * 0.32);
    g.moveTo(ex, ey);
    g.lineTo(ex + side * r1 * 0.2, ey + r1 * 0.04);
    g.stroke();
  }

  sphere(g, x, y0, r0);
  sphere(g, x, y1, r1);
  for (const k of [-0.42, 0, 0.42]) coal(g, x, y1 + k * r1, Math.max(1.2, r1 * 0.075));

  // scarf tail falls over the body
  const neck = y2 + r2 * 0.78;
  g.fillStyle = scarf;
  g.save();
  g.translate(x + flip * r2 * 0.45, neck);
  g.rotate(flip * 0.12);
  const tw = r2 * 0.34;
  const tl = r1 * 0.95;
  g.beginPath();
  g.roundRect(-tw / 2, 0, tw, tl, tw * 0.25);
  g.fill();
  g.fillStyle = '#f3ead8';
  g.fillRect(-tw / 2, tl * 0.55, tw, tl * 0.09);
  g.fillRect(-tw / 2, tl * 0.72, tw, tl * 0.09);
  g.strokeStyle = scarf;
  g.lineWidth = Math.max(0.8, tw * 0.12);
  for (let i = 0; i < 4; i += 1) {
    const fx = -tw / 2 + (tw * (i + 0.5)) / 4;
    g.beginPath();
    g.moveTo(fx, tl);
    g.lineTo(fx, tl + tw * 0.4);
    g.stroke();
  }
  g.restore();

  sphere(g, x, y2, r2);

  // face
  coal(g, x - r2 * 0.33, y2 - r2 * 0.2, Math.max(1.1, r2 * 0.085));
  coal(g, x + r2 * 0.33, y2 - r2 * 0.2, Math.max(1.1, r2 * 0.085));
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI * (0.3 + (i * 0.4) / 4);
    g.fillStyle = '#2a2b31';
    g.beginPath();
    g.arc(x + Math.cos(a) * r2 * 0.5, y2 + r2 * 0.02 + Math.sin(a) * r2 * 0.45, Math.max(0.7, r2 * 0.045), 0, Math.PI * 2);
    g.fill();
  }
  const carrot = g.createLinearGradient(x, y2, x + flip * r2 * 0.8, y2);
  carrot.addColorStop(0, '#f08c3a');
  carrot.addColorStop(1, '#d8601f');
  g.fillStyle = carrot;
  g.beginPath();
  g.moveTo(x, y2 - r2 * 0.1);
  g.lineTo(x + flip * r2 * 0.82, y2 + r2 * 0.1);
  g.lineTo(x, y2 + r2 * 0.13);
  g.closePath();
  g.fill();

  // scarf band around the neck
  g.fillStyle = scarf;
  g.beginPath();
  g.roundRect(x - r2 * 0.92, neck - r2 * 0.2, r2 * 1.84, r2 * 0.36, r2 * 0.16);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(x - r2 * 0.85, neck + r2 * 0.08, r2 * 1.7, r2 * 0.06);

  // hat
  if (hat === 'top') {
    const brimY = y2 - r2 * 0.78;
    const hg = g.createLinearGradient(x - r2, 0, x + r2, 0);
    hg.addColorStop(0, '#1d1f24');
    hg.addColorStop(0.4, '#3a3d45');
    hg.addColorStop(1, '#16181c');
    g.fillStyle = hg;
    g.beginPath();
    g.roundRect(x - r2 * 0.52, brimY - r2 * 0.95, r2 * 1.04, r2 * 0.98, r2 * 0.06);
    g.fill();
    g.fillStyle = scarf;
    g.fillRect(x - r2 * 0.52, brimY - r2 * 0.24, r2 * 1.04, r2 * 0.18);
    g.fillStyle = '#1b1d22';
    g.beginPath();
    g.ellipse(x, brimY, r2 * 0.82, r2 * 0.12, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    const capY = y2 - r2 * 0.5;
    g.fillStyle = scarf;
    g.beginPath();
    g.ellipse(x, capY, r2 * 0.86, r2 * 0.72, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#f3ead8';
    g.beginPath();
    g.roundRect(x - r2 * 0.92, capY - r2 * 0.08, r2 * 1.84, r2 * 0.26, r2 * 0.12);
    g.fill();
    g.beginPath();
    g.arc(x, capY - r2 * 0.74, r2 * 0.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/* --------------------------------------------------------------- renderer */

export class SnowRenderer {
  private g: CanvasRenderingContext2D;
  private sprites: FlakeSprites;
  /** loose snow: soft, no outline, so a falling mass reads as powder */
  private powder: FlakeSprites;
  private sky: HTMLCanvasElement | null = null;
  private pileLayer: HTMLCanvasElement | null = null;
  private pileDrawnAt = -1;

  constructor(
    private cv: HTMLCanvasElement,
    private dpr: number,
    private fullSky: boolean,
  ) {
    this.g = cv.getContext('2d')!;
    this.sprites = new FlakeSprites(dpr, !fullSky);
    this.powder = new FlakeSprites(dpr, false);
  }

  setMode(fullSky: boolean): void {
    if (fullSky === this.fullSky) return;
    this.fullSky = fullSky;
    this.sprites = new FlakeSprites(this.dpr, !fullSky);
    this.pileDrawnAt = -1;
  }

  resize(W: number, H: number): void {
    this.cv.width = Math.round(W * this.dpr);
    this.cv.height = Math.round(H * this.dpr);
    this.sky = null;
    this.pileLayer = null;
  }

  clear(): void {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.cv.width, this.cv.height);
  }

  /** Piles change slowly: redraw them into their own layer only when dirty. */
  private piles(w: SnowWorld, force: boolean): HTMLCanvasElement {
    if (!this.pileLayer) {
      this.pileLayer = canvas(this.cv.width, this.cv.height);
      this.pileDrawnAt = -1;
    }
    const fields = [w.ground, ...[...w.surfaces.values()].map((s) => s.field)];
    const dirty = fields.some((f) => f.dirty);
    if (dirty && (force || this.pileDrawnAt < 0 || w.t - this.pileDrawnAt > 0.12)) {
      const g = this.pileLayer.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, this.pileLayer.width, this.pileLayer.height);
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const halo = !this.fullSky;
      // back-to-front so nearer windows' piles overlap farther ones
      for (const r of [...w.rects].reverse()) {
        const s = w.surfaces.get(r.id);
        if (s && !s.hidden) drawField(g, s.field, r.y, halo);
      }
      drawField(g, w.ground, w.H, halo, w.H + 4);
      for (const f of fields) f.dirty = false;
      this.pileDrawnAt = w.t;
    }
    return this.pileLayer;
  }

  render(w: SnowWorld): void {
    const g = this.g;
    const { W, H } = w;
    this.clear();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.fullSky) {
      if (!this.sky) this.sky = paintSky(W, H, this.dpr);
      g.drawImage(this.sky, 0, 0, W, H);
      // a few stars breathe
      for (let i = 0; i < 18; i += 1) {
        const a = 0.35 + 0.35 * Math.sin(w.t * (0.6 + (i % 5) * 0.21) + i * 1.7);
        g.globalAlpha = a;
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(((i * 0.6180339 + 0.13) % 1) * W, ((i * 0.381966 * 3.1 + 0.07) % 1) * H * 0.5, 0.9, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    // far flakes sit behind everything
    for (const f of w.flakes) {
      if (f.z >= 0.3) continue;
      const s = this.sprites.dot(f.r);
      const d = s.width / this.dpr;
      g.globalAlpha = 0.35 + f.z * 1.4;
      g.drawImage(s, f.sx - d / 2, f.y - d / 2, d, d);
    }
    g.globalAlpha = 1;

    const busy = w.held !== null || w.clumps.length > 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.piles(w, busy), 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // glints on the drift crest
    for (const s of w.sparkles) {
      const k = (w.t - s.born) / 1.4;
      const a = Math.sin(k * Math.PI);
      const y = w.groundTop(s.x) + 1.5;
      if (w.ground.depthAt(s.x) < 4) continue;
      g.strokeStyle = `rgba(255,255,255,${0.9 * a})`;
      g.lineWidth = 0.8;
      const l = 2.6 * a;
      g.beginPath();
      g.moveTo(s.x - l, y);
      g.lineTo(s.x + l, y);
      g.moveTo(s.x, y - l);
      g.lineTo(s.x, y + l);
      g.stroke();
    }

    for (const m of w.snowmen) {
      const base = w.snowmanBase(m);
      drawSnowman(g, m, base.x, base.y, w.t);
    }
    const order = [...w.balls].sort((a, b) => (a.state === 'held' ? 1 : 0) - (b.state === 'held' ? 1 : 0));
    for (const b of order) drawBall(g, b);

    // loose clumps
    for (const c of w.clumps) {
      const s = this.powder.dot(c.r * 1.15);
      const d = s.width / this.dpr;
      g.drawImage(s, c.x - d / 2, c.y - d / 2, d, d);
    }

    // mid and near flakes, in front of the piles
    for (const f of w.flakes) {
      if (f.z < 0.3) continue;
      g.globalAlpha = 0.55 + f.z * 0.45;
      if (f.crystal) {
        const s = this.sprites.crystal(f.r);
        const d = s.width / this.dpr;
        g.save();
        g.translate(f.sx, f.y);
        g.rotate(f.rot);
        g.drawImage(s, -d / 2, -d / 2, d, d);
        g.restore();
      } else {
        const s = this.sprites.dot(f.r);
        const d = s.width / this.dpr;
        g.drawImage(s, f.sx - d / 2, f.y - d / 2, d, d);
      }
    }
    g.globalAlpha = 1;
  }
}
