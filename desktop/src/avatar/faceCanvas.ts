import type { AvatarTraits } from '@brickwinter/shared';

/**
 * Draws crisp brick-minifigure facial features onto an offscreen canvas from
 * the AvatarTraits JSON. Used as a transparent THREE.CanvasTexture wrapped
 * around the cylindrical head, with all features centered on the front face.
 * Pure function of the traits — never of the source photo.
 */

const W = 1024;
const H = 512;

const CLASSIC_YELLOW = '#f7d21e';

export function effectiveSkinHex(traits: AvatarTraits): string {
  return traits.skinMode === 'classic-yellow' ? CLASSIC_YELLOW : traits.skinToneHex;
}

export function drawFace(traits: AvatarTraits): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = W / 2;
  const eyeY = H * 0.42;
  const eyeDx = W * 0.075;
  const skin = effectiveSkinHex(traits);
  const dark = traits.facialHairColorHex;
  const hair = traits.hairColorHex;

  ctx.lineCap = 'round';

  drawEyebrows(ctx, traits, cx, eyeY, eyeDx, hair);
  drawEyes(ctx, cx, eyeY, eyeDx);
  if (traits.glasses !== 'none') drawGlasses(ctx, traits, cx, eyeY, eyeDx);
  drawMouth(ctx, traits, cx, H * 0.63, W * 0.055);
  if (traits.facialHair !== 'none') drawFacialHair(ctx, traits, cx, eyeY, skin, dark);
  if (traits.freckles) drawFreckles(ctx, cx, eyeY, H * 0.55);

  return canvas;
}

function drawEyebrows(
  ctx: CanvasRenderingContext2D,
  traits: AvatarTraits,
  cx: number,
  eyeY: number,
  eyeDx: number,
  color: string,
) {
  ctx.strokeStyle = color;
  const y = eyeY - H * 0.075;
  if (traits.eyebrowStyle === 'unibrow') {
    ctx.lineWidth = W * 0.014;
    ctx.beginPath();
    ctx.moveTo(cx - eyeDx - W * 0.03, y + H * 0.008);
    ctx.quadraticCurveTo(cx, y - H * 0.02, cx + eyeDx + W * 0.03, y + H * 0.008);
    ctx.stroke();
    return;
  }
  ctx.lineWidth = traits.eyebrowStyle === 'thick' ? W * 0.016 : W * 0.009;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (eyeDx - W * 0.045), y + H * 0.006);
    ctx.quadraticCurveTo(cx + side * eyeDx, y - H * 0.012, cx + side * (eyeDx + W * 0.045), y + H * 0.004);
    ctx.stroke();
  }
}

function drawEyes(ctx: CanvasRenderingContext2D, cx: number, eyeY: number, eyeDx: number) {
  ctx.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * eyeDx, eyeY, W * 0.032, W * 0.038, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1a1a1a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * eyeDx, eyeY + W * 0.002, W * 0.017, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * eyeDx - W * 0.006, eyeY - W * 0.008, W * 0.005, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGlasses(
  ctx: CanvasRenderingContext2D,
  traits: AvatarTraits,
  cx: number,
  eyeY: number,
  eyeDx: number,
) {
  ctx.strokeStyle = traits.glassesColorHex;
  ctx.lineWidth = W * 0.008;
  if (traits.glasses === 'round') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * eyeDx, eyeY, W * 0.052, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (traits.glasses === 'square') {
    for (const side of [-1, 1]) {
      const s = W * 0.045;
      ctx.strokeRect(cx + side * eyeDx - s, eyeY - s * 0.9, s * 2, s * 1.8);
    }
  } else {
    ctx.fillStyle = `${traits.glassesColorHex}22`;
    ctx.beginPath();
    ctx.moveTo(cx - eyeDx - W * 0.09, eyeY - W * 0.04);
    ctx.lineTo(cx + eyeDx + W * 0.09, eyeY - W * 0.04);
    ctx.lineTo(cx + eyeDx + W * 0.05, eyeY + W * 0.045);
    ctx.lineTo(cx - eyeDx - W * 0.05, eyeY + W * 0.045);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - eyeDx + W * 0.052, eyeY);
  ctx.lineTo(cx + eyeDx - W * 0.052, eyeY);
  ctx.stroke();
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  traits: AvatarTraits,
  cx: number,
  y: number,
  r: number,
) {
  ctx.strokeStyle = '#3a2320';
  ctx.lineWidth = W * 0.012;
  ctx.beginPath();
  if (traits.mouthStyle === 'neutral') {
    ctx.moveTo(cx - r, y);
    ctx.lineTo(cx + r, y);
  } else if (traits.mouthStyle === 'grin') {
    ctx.arc(cx, y - r * 0.4, r * 1.35, Math.PI * 0.15, Math.PI * 0.85);
  } else if (traits.mouthStyle === 'open-smile') {
    ctx.arc(cx, y - r * 0.4, r * 1.35, Math.PI * 0.12, Math.PI * 0.88);
    ctx.fillStyle = '#7c2f2f';
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.arc(cx, y - r * 0.6, r * 1.25, Math.PI * 0.2, Math.PI * 0.8);
  }
  ctx.stroke();
}

function drawFacialHair(
  ctx: CanvasRenderingContext2D,
  traits: AvatarTraits,
  cx: number,
  eyeY: number,
  skin: string,
  color: string,
) {
  const mouthY = H * 0.63;
  ctx.fillStyle = color;
  if (traits.facialHair === 'mustache') {
    ctx.beginPath();
    ctx.ellipse(cx, mouthY - H * 0.035, W * 0.075, H * 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (traits.facialHair === 'goatee') {
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + H * 0.06, W * 0.05, H * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, mouthY - H * 0.035, W * 0.06, H * 0.016, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (traits.facialHair === 'full-beard') {
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + H * 0.1, W * 0.14, H * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY - H * 0.03, W * 0.055, H * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + H * 0.05, W * 0.12, H * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawFreckles(ctx: CanvasRenderingContext2D, cx: number, eyeY: number, y: number) {
  ctx.fillStyle = '#b97a50';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const fx = cx + side * (W * 0.05 + (i % 2) * W * 0.02);
      const fy = y + Math.floor(i / 2) * H * 0.02;
      ctx.beginPath();
      ctx.arc(fx, fy, W * 0.004, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void eyeY;
}

export function drawNameplate(name: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = 'rgba(20, 30, 48, 0.78)';
  const r = 28;
  ctx.beginPath();
  ctx.roundRect(16, 20, 480, 88, r);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 52px -apple-system, "SF Pro Text", Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), 256, 66);
  return canvas;
}
