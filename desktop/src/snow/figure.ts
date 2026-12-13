import type { PlayerProfile } from '@brickwinter/shared';

export interface FigurePose {
  /** seconds since the scene started */
  now: number;
  /** when this player last threw (raises the throwing arm) */
  throwAt?: number;
  /** when this player was last hit (wobble + snow on the coat) */
  hitAt?: number;
  /** -1 faces left, 1 faces right */
  facing?: number;
  /** name tag text; omitted = no tag */
  label?: string;
  highlight?: boolean;
}

/** Height of a figure at scale 1, from feet to hat top. */
export const FIGURE_H = 52;

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/**
 * A small illustrated person in winter clothes, standing with feet at
 * (x, baseY). Pure canvas drawing so it renders identically in the overlay
 * and in the Welcome window preview.
 */
export function drawFigure(
  g: CanvasRenderingContext2D,
  p: PlayerProfile,
  x: number,
  baseY: number,
  scale: number,
  pose: FigurePose,
): void {
  const facing = pose.facing ?? 1;
  const sinceHit = pose.hitAt !== undefined ? pose.now - pose.hitAt : 99;
  const sinceThrow = pose.throwAt !== undefined ? pose.now - pose.throwAt : 99;
  const bob = Math.sin(pose.now * 2.2 + x * 0.05) * 0.6;
  const wobble = sinceHit < 0.7 ? Math.sin(sinceHit * 30) * 0.12 * (1 - sinceHit / 0.7) : 0;

  g.save();
  g.translate(x, baseY);
  g.scale(scale, scale);

  // contact shadow
  const sh = g.createRadialGradient(0, 0, 0, 0, 0, 16);
  sh.addColorStop(0, 'rgba(60,85,125,0.28)');
  sh.addColorStop(1, 'rgba(60,85,125,0)');
  g.save();
  g.scale(1, 0.3);
  g.fillStyle = sh;
  g.beginPath();
  g.arc(0, 0, 16, 0, Math.PI * 2);
  g.fill();
  g.restore();

  g.rotate(wobble);
  g.translate(0, bob);

  // boots + legs
  g.fillStyle = '#2a2d36';
  g.beginPath();
  g.roundRect(-7.5, -12, 6, 12, 2);
  g.roundRect(1.5, -12, 6, 12, 2);
  g.fill();
  g.fillStyle = '#4a3326';
  g.beginPath();
  g.roundRect(-8.5, -4, 7.5, 4.5, 2);
  g.roundRect(1, -4, 7.5, 4.5, 2);
  g.fill();

  // coat
  const coat = g.createLinearGradient(-11, 0, 11, 0);
  coat.addColorStop(0, shade(p.coatHex, 1.12));
  coat.addColorStop(1, shade(p.coatHex, 0.82));
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(-9, -31);
  g.quadraticCurveTo(-12, -20, -11, -10);
  g.lineTo(11, -10);
  g.quadraticCurveTo(12, -20, 9, -31);
  g.quadraticCurveTo(0, -34, -9, -31);
  g.fill();
  g.strokeStyle = shade(p.coatHex, 0.65);
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(0, -30);
  g.lineTo(0, -11);
  g.stroke();
  g.fillStyle = shade(p.coatHex, 0.6);
  for (const by of [-25, -19, -14]) {
    g.beginPath();
    g.arc(1.8, by, 0.8, 0, Math.PI * 2);
    g.fill();
  }

  // arms; the throwing arm swings up after a throw
  const throwing = sinceThrow < 0.5;
  const armUp = throwing ? Math.sin((sinceThrow / 0.5) * Math.PI) : 0;
  g.strokeStyle = shade(p.coatHex, 0.92);
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-9 * facing, -28);
  g.lineTo(-12 * facing, -16);
  g.stroke();
  const ax = 9 * facing;
  const handX = ax + facing * (3 + armUp * 4);
  const handY = -16 - armUp * 22;
  g.beginPath();
  g.moveTo(ax, -28);
  g.lineTo(handX, handY);
  g.stroke();
  g.fillStyle = shade(p.scarfHex, 0.9); // mittens match the scarf
  g.beginPath();
  g.arc(-12.5 * facing, -15, 2.6, 0, Math.PI * 2);
  g.arc(handX, handY, 2.6, 0, Math.PI * 2);
  g.fill();

  // snow stuck on the coat after a hit
  if (sinceHit < 4) {
    g.globalAlpha = Math.min(1, (4 - sinceHit) / 1.2);
    g.fillStyle = '#ffffff';
    for (const [sx, sy, sr] of [
      [-3, -24, 3.2],
      [1, -21, 2.4],
      [-6, -19, 1.8],
      [3, -26, 1.6],
    ] as const) {
      g.beginPath();
      g.arc(sx, sy, sr, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // scarf
  g.fillStyle = p.scarfHex;
  g.beginPath();
  g.roundRect(-8.5, -34, 17, 5, 2.5);
  g.fill();
  g.beginPath();
  g.roundRect(facing * 2.5 - 2, -31, 4.5, 12, 1.5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.fillRect(facing * 2.5 - 2, -23, 4.5, 1.2);
  g.fillRect(facing * 2.5 - 2, -21, 4.5, 1.2);

  // head
  const hy = -41;
  g.fillStyle = p.skinHex;
  g.beginPath();
  g.arc(0, hy, 8, 0, Math.PI * 2);
  g.fill();
  // hair peeking out
  g.fillStyle = p.hairHex;
  g.beginPath();
  g.ellipse(0, hy - 3, 8.4, 5, 0, Math.PI, 0);
  g.fill();
  g.beginPath();
  g.arc(-7.2 * facing, hy + 0.5, 2.4, 0, Math.PI * 2);
  g.fill();
  // face
  g.fillStyle = '#2a2a30';
  g.beginPath();
  g.arc(-2.8 + facing * 0.8, hy + 0.5, 0.95, 0, Math.PI * 2);
  g.arc(2.8 + facing * 0.8, hy + 0.5, 0.95, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(232,110,110,0.35)';
  g.beginPath();
  g.arc(-4.4 + facing * 0.8, hy + 3, 1.6, 0, Math.PI * 2);
  g.arc(4.4 + facing * 0.8, hy + 3, 1.6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#5a3a32';
  g.lineWidth = 0.9;
  g.beginPath();
  if (sinceHit < 1.2) g.arc(facing * 0.8, hy + 4.4, 1.4, 0, Math.PI * 2);
  else g.arc(facing * 0.8, hy + 2.6, 2.2, 0.2, Math.PI - 0.2);
  g.stroke();

  // hat
  switch (p.hat) {
    case 'beanie':
    case 'bobble': {
      g.fillStyle = p.scarfHex;
      g.beginPath();
      g.ellipse(0, hy - 4, 8.6, 7.5, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = shade(p.scarfHex, 0.8);
      g.beginPath();
      g.roundRect(-9, hy - 5.5, 18, 4, 2);
      g.fill();
      if (p.hat === 'bobble') {
        g.fillStyle = '#f4efe4';
        g.beginPath();
        g.arc(0, hy - 12.5, 3.4, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case 'earmuffs': {
      g.strokeStyle = '#3a3d48';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, hy - 1, 8.8, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
      g.fillStyle = p.scarfHex;
      g.beginPath();
      g.arc(-8.4, hy + 0.5, 3.4, 0, Math.PI * 2);
      g.arc(8.4, hy + 0.5, 3.4, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'santa': {
      g.fillStyle = '#c7283a';
      g.beginPath();
      g.moveTo(-8, hy - 4);
      g.quadraticCurveTo(-2, hy - 20, facing * 10, hy - 15);
      g.lineTo(8, hy - 4);
      g.closePath();
      g.fill();
      g.fillStyle = '#f6f2ea';
      g.beginPath();
      g.roundRect(-9.2, hy - 6, 18.4, 4.4, 2.2);
      g.fill();
      g.beginPath();
      g.arc(facing * 10.5, hy - 15, 2.6, 0, Math.PI * 2);
      g.fill();
      break;
    }
  }
  g.restore();

  // name tag
  if (pose.label) {
    g.save();
    g.font = '600 11px -apple-system, "SF Pro Text", "Segoe UI", sans-serif';
    const tw = g.measureText(pose.label).width;
    const ty = baseY - FIGURE_H * scale - 12;
    g.fillStyle = pose.highlight ? 'rgba(200,16,46,0.85)' : 'rgba(18,28,48,0.55)';
    g.beginPath();
    g.roundRect(x - tw / 2 - 7, ty - 9, tw + 14, 17, 8.5);
    g.fill();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(pose.label, x, ty);
    g.restore();
  }
}
