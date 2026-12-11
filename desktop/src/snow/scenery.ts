/**
 * HEC Paris campus-inspired scenery: a winter night at Jouy-en-Josas (the
 * château, the woods, a frozen pond, lamp-lit path) for the full-sky mode,
 * plus light decorations that sit over the user's own wallpaper: fairy
 * lights along the top edge, a small château vignette and lanterns in the
 * drift. No logos; the caption can be switched off with Decorations.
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

export function ridge(rng: () => number, W: number, base: number, amp: number, rough: number): number[] {
  const pts: number[] = [];
  const p = [rng() * 10, rng() * 10, rng() * 10, rng() * 10];
  for (let x = 0; x <= W + 8; x += 8) {
    pts.push(
      base -
        amp *
          (0.55 * Math.sin(x / (420 * rough) + p[0]!) +
            0.3 * Math.sin(x / (190 * rough) + p[1]!) +
            0.15 * Math.abs(Math.sin(x / (77 * rough) + p[2]!)) +
            0.08 * Math.sin(x / (23 * rough) + p[3]!)),
    );
  }
  return pts;
}

export function fillRidge(g: CanvasRenderingContext2D, pts: number[], H: number, fill: string | CanvasGradient): void {
  g.beginPath();
  g.moveTo(0, H);
  pts.forEach((y, i) => g.lineTo(i * 8, y));
  g.lineTo((pts.length - 1) * 8, H);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** A snowy pine: stacked tiers with a dusting of snow on each. */
export function pine(g: CanvasRenderingContext2D, x: number, y: number, h: number, color: string, snow = 0.55): void {
  const tiers = 4;
  for (let i = 0; i < tiers; i += 1) {
    const ty = y - (h * i) / tiers - h * 0.12;
    const w = (h * 0.42 * (tiers - i)) / tiers + h * 0.06;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, ty - h * 0.42);
    g.lineTo(x - w, ty);
    g.lineTo(x + w, ty);
    g.closePath();
    g.fill();
    if (snow > 0) {
      g.fillStyle = `rgba(228,236,248,${snow})`;
      g.beginPath();
      g.moveTo(x, ty - h * 0.42);
      g.lineTo(x - w * 0.28, ty - h * 0.3);
      g.lineTo(x + w * 0.28, ty - h * 0.3);
      g.closePath();
      g.fill();
      g.beginPath();
      g.ellipse(x, ty - 1, w * 0.92, Math.max(1, h * 0.025), 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = color;
  g.fillRect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.14);
}

/* ---------------------------------------------------------------- château */

interface ChateauStyle {
  wall: string;
  roof: string;
  snow: string;
  lit: string;
  dark: string;
  glow: boolean;
}

const NIGHT: ChateauStyle = {
  wall: '#3d4b6c',
  roof: '#1f2943',
  snow: '#e7eef9',
  lit: '#ffcf7d',
  dark: '#222c47',
  glow: true,
};

/**
 * A classical French château: tall central pavilion under a steep roof, long
 * wings with mansard roofs and dormers, end pavilions, chimneys, lit windows.
 * (cx, baseY) is the bottom-centre; w the total width.
 */
export function drawChateau(g: CanvasRenderingContext2D, cx: number, baseY: number, w: number, seed = 3, s: ChateauStyle = NIGHT): void {
  const rng = mulberry(seed);
  const x0 = cx - w / 2;

  const block = (bx: number, bw: number, bh: number, roofH: number, rows: number, cols: number, steep: boolean) => {
    const top = baseY - bh;
    // walls
    g.fillStyle = s.wall;
    g.fillRect(bx, top, bw, bh);
    // cornice line
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(bx - 1, top, bw + 2, Math.max(1, bh * 0.04));
    // roof: mansard (two slopes) or steep pavilion roof
    const inset = steep ? bw * 0.12 : bw * 0.04;
    g.fillStyle = s.roof;
    g.beginPath();
    g.moveTo(bx - 1, top);
    if (steep) {
      g.lineTo(bx + inset, top - roofH);
      g.lineTo(bx + bw - inset, top - roofH);
    } else {
      g.lineTo(bx + inset, top - roofH * 0.75);
      g.lineTo(bx + inset * 2.2, top - roofH);
      g.lineTo(bx + bw - inset * 2.2, top - roofH);
      g.lineTo(bx + bw - inset, top - roofH * 0.75);
    }
    g.lineTo(bx + bw + 1, top);
    g.closePath();
    g.fill();
    // snow resting on the roof
    g.fillStyle = s.snow;
    g.beginPath();
    if (steep) {
      g.moveTo(bx + inset - 1, top - roofH - 1);
      g.lineTo(bx + bw - inset + 1, top - roofH - 1);
      g.lineTo(bx + bw - inset * 1.25, top - roofH * 0.82);
      g.quadraticCurveTo(bx + bw / 2, top - roofH * 0.9, bx + inset * 1.25, top - roofH * 0.82);
    } else {
      g.moveTo(bx + inset * 2.2 - 1, top - roofH - 1);
      g.lineTo(bx + bw - inset * 2.2 + 1, top - roofH - 1);
      g.lineTo(bx + bw - inset * 1.4, top - roofH * 0.86);
      g.lineTo(bx + inset * 1.4, top - roofH * 0.86);
    }
    g.closePath();
    g.fill();
    g.fillRect(bx - 2, top - 1.5, bw + 4, 2);
    // dormers on mansards
    if (!steep && cols > 1) {
      for (let c = 0; c < cols; c += 1) {
        const dx = bx + ((c + 0.5) * bw) / cols;
        const dw = Math.min(bw / cols * 0.34, roofH * 0.5);
        const dy = top - roofH * 0.55;
        g.fillStyle = s.wall;
        g.fillRect(dx - dw / 2, dy, dw, roofH * 0.42);
        g.fillStyle = s.snow;
        g.beginPath();
        g.moveTo(dx - dw * 0.7, dy + 1);
        g.lineTo(dx, dy - dw * 0.45);
        g.lineTo(dx + dw * 0.7, dy + 1);
        g.closePath();
        g.fill();
        g.fillStyle = rng() < 0.4 ? s.lit : s.dark;
        g.fillRect(dx - dw * 0.25, dy + roofH * 0.1, dw * 0.5, roofH * 0.26);
      }
    }
    // windows
    const ww = Math.min((bw / cols) * 0.42, bh * 0.22);
    const wh = ww * 1.75;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const wx = bx + ((c + 0.5) * bw) / cols - ww / 2;
        const wy = top + bh * 0.14 + (r * (bh * 0.82)) / rows;
        const lit = rng() < 0.62;
        if (lit && s.glow) {
          const gl = g.createRadialGradient(wx + ww / 2, wy + wh / 2, 0, wx + ww / 2, wy + wh / 2, ww * 2.4);
          gl.addColorStop(0, 'rgba(255,200,120,0.22)');
          gl.addColorStop(1, 'rgba(255,200,120,0)');
          g.fillStyle = gl;
          g.fillRect(wx - ww * 2, wy - ww * 2, ww * 5, wh + ww * 4);
        }
        g.fillStyle = lit ? s.lit : s.dark;
        g.beginPath();
        g.roundRect(wx, wy, ww, wh, [ww / 2, ww / 2, 0, 0]);
        g.fill();
        g.fillStyle = 'rgba(30,36,58,0.55)';
        g.fillRect(wx + ww / 2 - 0.4, wy + ww * 0.3, 0.8, wh - ww * 0.3);
        g.fillStyle = s.snow;
        g.fillRect(wx - 1, wy + wh, ww + 2, Math.max(1, ww * 0.16));
      }
    }
  };

  const chimney = (x: number, top: number, cw: number, ch: number) => {
    g.fillStyle = s.roof;
    g.fillRect(x, top - ch, cw, ch);
    g.fillStyle = s.snow;
    g.fillRect(x - 1, top - ch - 2, cw + 2, 3);
  };

  const wingW = w * 0.3;
  const endW = w * 0.11;
  const centreW = w * 0.18;
  const wingH = w * 0.14;
  const endH = w * 0.165;
  const centreH = w * 0.2;

  // wings first, pavilions overlap them
  block(x0 + endW * 0.9, wingW, wingH, w * 0.07, 2, 5, false);
  block(cx + centreW / 2 - endW * 0.1, wingW, wingH, w * 0.07, 2, 5, false);
  chimney(x0 + endW + wingW * 0.3, baseY - wingH - w * 0.05, w * 0.016, w * 0.05);
  chimney(cx + centreW / 2 + wingW * 0.62, baseY - wingH - w * 0.05, w * 0.016, w * 0.05);
  block(x0, endW, endH, w * 0.09, 2, 2, true);
  block(x0 + w - endW, endW, endH, w * 0.09, 2, 2, true);
  block(cx - centreW / 2, centreW, centreH, w * 0.12, 3, 3, true);

  // pediment + doorway on the central pavilion
  const top = baseY - centreH;
  g.fillStyle = s.wall;
  g.beginPath();
  g.moveTo(cx - centreW * 0.36, top + 1);
  g.lineTo(cx, top - w * 0.035);
  g.lineTo(cx + centreW * 0.36, top + 1);
  g.closePath();
  g.fill();
  g.strokeStyle = s.snow;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(cx - centreW * 0.38, top + 0.5);
  g.lineTo(cx, top - w * 0.037);
  g.lineTo(cx + centreW * 0.38, top + 0.5);
  g.stroke();
  const dw = centreW * 0.2;
  const dh = centreH * 0.3;
  const door = g.createRadialGradient(cx, baseY - dh * 0.4, 1, cx, baseY - dh * 0.4, dw * 3);
  door.addColorStop(0, 'rgba(255,205,130,0.45)');
  door.addColorStop(1, 'rgba(255,205,130,0)');
  g.fillStyle = door;
  g.fillRect(cx - dw * 3, baseY - dh * 2, dw * 6, dh * 2.2);
  g.fillStyle = '#ffd690';
  g.beginPath();
  g.roundRect(cx - dw / 2, baseY - dh, dw, dh, [dw / 2, dw / 2, 0, 0]);
  g.fill();
  // a wreath above the door
  g.strokeStyle = '#2f5d4a';
  g.lineWidth = Math.max(1.5, dw * 0.16);
  g.beginPath();
  g.arc(cx, baseY - dh - dw * 0.55, dw * 0.32, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#c8364a';
  g.fillRect(cx - dw * 0.1, baseY - dh - dw * 0.32, dw * 0.2, dw * 0.16);
}

function lamp(g: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const glow = g.createRadialGradient(x, y - h, 0, x, y - h, h * 0.9);
  glow.addColorStop(0, 'rgba(255,206,130,0.5)');
  glow.addColorStop(1, 'rgba(255,206,130,0)');
  g.fillStyle = glow;
  g.fillRect(x - h, y - h * 2, h * 2, h * 2);
  g.fillStyle = '#141b2e';
  g.fillRect(x - h * 0.025, y - h, h * 0.05, h);
  g.fillStyle = '#ffd690';
  g.beginPath();
  g.roundRect(x - h * 0.07, y - h * 1.1, h * 0.14, h * 0.14, h * 0.03);
  g.fill();
  g.fillStyle = 'rgba(232,240,250,0.9)';
  g.fillRect(x - h * 0.1, y - h * 1.13, h * 0.2, h * 0.035);
}

/** Full "Winter Night at Jouy-en-Josas" backdrop, painted once per size. */
export function paintCampus(W: number, H: number, dpr: number): HTMLCanvasElement {
  const c = canvas(W * dpr, H * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const rng = mulberry(11);

  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#091027');
  sky.addColorStop(0.45, '#17264a');
  sky.addColorStop(0.7, '#2e426b');
  sky.addColorStop(1, '#4d6089');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  for (let i = 0; i < (W * H) / 5000; i += 1) {
    const y = Math.pow(rng(), 1.6) * H * 0.6;
    g.globalAlpha = (0.25 + rng() * 0.6) * (1 - y / (H * 0.68));
    g.fillStyle = rng() < 0.15 ? '#ffe9c4' : '#ffffff';
    g.beginPath();
    g.arc(rng() * W, y, 0.35 + rng() * 0.9, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const mx = W * 0.8;
  const my = H * 0.16;
  const halo = g.createRadialGradient(mx, my, 10, mx, my, 230);
  halo.addColorStop(0, 'rgba(255,244,222,0.28)');
  halo.addColorStop(0.3, 'rgba(220,228,255,0.08)');
  halo.addColorStop(1, 'rgba(220,228,255,0)');
  g.fillStyle = halo;
  g.fillRect(mx - 250, my - 250, 500, 500);
  const disk = g.createRadialGradient(mx - 7, my - 8, 2, mx, my, 27);
  disk.addColorStop(0, '#fffaf0');
  disk.addColorStop(1, '#e9dfcb');
  g.fillStyle = disk;
  g.beginPath();
  g.arc(mx, my, 26, 0, Math.PI * 2);
  g.fill();

  // the woods of the Bièvre valley behind the campus
  const far = ridge(rng, W, H * 0.6, H * 0.05, 1.4);
  fillRidge(g, far, H, '#26375a');
  for (let x = 0; x < W; x += 7 + rng() * 9) {
    pine(g, x, (far[Math.round(x / 8)] ?? H * 0.6) + 6, 12 + rng() * 14, '#223253', 0.25);
  }
  const mist = g.createLinearGradient(0, H * 0.56, 0, H * 0.72);
  mist.addColorStop(0, 'rgba(150,170,215,0)');
  mist.addColorStop(1, 'rgba(150,170,215,0.2)');
  g.fillStyle = mist;
  g.fillRect(0, H * 0.54, W, H * 0.2);

  // snowy grounds
  const lawnTop = H * 0.7;
  const lawn = g.createLinearGradient(0, lawnTop, 0, H);
  lawn.addColorStop(0, '#8496ba');
  lawn.addColorStop(0.4, '#aebcd7');
  lawn.addColorStop(1, '#dbe3f0');
  const groundLine = ridge(rng, W, lawnTop, H * 0.012, 2);
  fillRidge(g, groundLine, H, lawn);

  // the château
  const cw = Math.min(W * 0.42, 640);
  const ccx = W * 0.44;
  drawChateau(g, ccx, lawnTop + 4, cw);

  // a lamp-lit path from the door toward the viewer
  g.fillStyle = 'rgba(240,226,200,0.22)';
  g.beginPath();
  g.moveTo(ccx - cw * 0.025, lawnTop + 4);
  g.lineTo(ccx + cw * 0.025, lawnTop + 4);
  g.lineTo(ccx + W * 0.06, H);
  g.lineTo(ccx - W * 0.06, H);
  g.closePath();
  g.fill();
  for (const t of [0.18, 0.42, 0.72]) {
    const y = lawnTop + 4 + (H - lawnTop) * t;
    const spread = cw * 0.03 + W * 0.065 * t;
    const h = 18 + 46 * t;
    lamp(g, ccx - spread - 8, y, h);
    lamp(g, ccx + spread + 8, y, h);
  }

  // frozen pond catching the moon
  const lx = W * 0.79;
  const ly = H * 0.82;
  const lrx = W * 0.15;
  const lry = H * 0.04;
  g.save();
  g.beginPath();
  g.ellipse(lx, ly, lrx, lry, 0, 0, Math.PI * 2);
  g.clip();
  const ice = g.createLinearGradient(0, ly - lry, 0, ly + lry);
  ice.addColorStop(0, '#4c5f86');
  ice.addColorStop(1, '#7c90b5');
  g.fillStyle = ice;
  g.fillRect(lx - lrx, ly - lry, lrx * 2, lry * 2);
  const streak = g.createLinearGradient(mx - 30, 0, mx + 30, 0);
  streak.addColorStop(0, 'rgba(255,246,226,0)');
  streak.addColorStop(0.5, 'rgba(255,246,226,0.45)');
  streak.addColorStop(1, 'rgba(255,246,226,0)');
  g.fillStyle = streak;
  g.fillRect(mx - 30, ly - lry, 60, lry * 2);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1;
  for (let i = 0; i < 6; i += 1) {
    g.beginPath();
    g.moveTo(lx - lrx + rng() * lrx * 2, ly - lry + rng() * lry * 2);
    g.lineTo(lx - lrx + rng() * lrx * 2, ly - lry + rng() * lry * 2);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = 'rgba(235,242,252,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(lx, ly, lrx, lry, 0, 0, Math.PI * 2);
  g.stroke();

  // framing pines in the foreground
  for (const [x, h] of [
    [W * 0.03, 150],
    [W * 0.09, 110],
    [W * 0.15, 80],
    [W * 0.97, 140],
    [W * 0.92, 96],
  ] as const) {
    pine(g, x, H * 0.93, h, '#14203a', 0.7);
  }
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
    const vw = 230;
    const vh = 120;
    this.vignette = canvas(vw * dpr, vh * dpr);
    const v = this.vignette.getContext('2d')!;
    v.scale(dpr, dpr);
    drawChateau(v, vw * 0.52, vh - 6, 150, 5);
    pine(v, 18, vh - 2, 70, '#1d2b45', 0.75);
    pine(v, 44, vh - 2, 48, '#22324f', 0.75);
    pine(v, vw - 16, vh - 2, 62, '#1d2b45', 0.75);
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
