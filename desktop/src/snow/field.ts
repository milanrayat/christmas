/**
 * A 1-D snow heightfield: snow depth (px) per 3px column across a surface.
 * Snow volume is tracked as area (px²) so scooping, rolling, shedding and
 * landing all conserve it. `relax` applies an angle of repose: snow slides
 * from a column to a lower neighbour until the slope is stable, and on
 * window tops it can spill over the edges (the caller turns spills into
 * falling clumps).
 */
export const COL = 3;

export class SnowField {
  x0: number;
  h: Float32Array;
  dirty = true;

  constructor(
    x0: number,
    width: number,
    readonly maxDepth: number,
  ) {
    this.x0 = x0;
    this.h = new Float32Array(Math.max(1, Math.ceil(width / COL)));
  }

  get cols(): number {
    return this.h.length;
  }

  get width(): number {
    return this.h.length * COL;
  }

  index(x: number): number {
    return Math.floor((x - this.x0) / COL);
  }

  contains(x: number): boolean {
    const i = this.index(x);
    return i >= 0 && i < this.h.length;
  }

  /** Linear-interpolated depth at screen x (0 outside). */
  depthAt(x: number): number {
    const f = (x - this.x0) / COL - 0.5;
    const i = Math.floor(f);
    const t = f - i;
    const a = i >= 0 && i < this.h.length ? this.h[i]! : i < 0 ? this.h[0]! : 0;
    const b = i + 1 >= 0 && i + 1 < this.h.length ? this.h[i + 1]! : i + 1 >= this.h.length ? this.h[this.h.length - 1]! : 0;
    return a + (b - a) * t;
  }

  total(): number {
    let s = 0;
    for (let i = 0; i < this.h.length; i += 1) s += this.h[i]!;
    return s * COL;
  }

  /** Adds `area` px² of snow centred on x, spread with a triangle kernel. */
  add(x: number, area: number, spread = 6): void {
    const c = (x - this.x0) / COL;
    const half = Math.max(1, spread / COL);
    const lo = Math.max(0, Math.floor(c - half));
    const hi = Math.min(this.h.length - 1, Math.ceil(c + half));
    if (hi < lo) return;
    let wsum = 0;
    for (let i = lo; i <= hi; i += 1) wsum += Math.max(0, 1 - Math.abs(i + 0.5 - c) / (half + 0.5));
    if (wsum <= 0) return;
    for (let i = lo; i <= hi; i += 1) {
      const w = Math.max(0, 1 - Math.abs(i + 0.5 - c) / (half + 0.5)) / wsum;
      this.h[i] = Math.min(this.maxDepth, this.h[i]! + (area * w) / COL);
    }
    this.dirty = true;
  }

  /** Removes up to `area` px² from columns within ±halfWidth of x; returns what was taken. */
  take(x: number, halfWidth: number, area: number): number {
    const lo = Math.max(0, this.index(x - halfWidth));
    const hi = Math.min(this.h.length - 1, this.index(x + halfWidth));
    if (hi < lo) return 0;
    let avail = 0;
    for (let i = lo; i <= hi; i += 1) avail += this.h[i]! * COL;
    if (avail <= 0) return 0;
    const got = Math.min(area, avail);
    const k = 1 - got / avail;
    for (let i = lo; i <= hi; i += 1) this.h[i] = this.h[i]! * k;
    this.dirty = true;
    return got;
  }

  /**
   * Angle-of-repose settling. `edgeHold` is how much depth may overhang an
   * open edge before it spills (null = walls, nothing spills). Spilled area is
   * reported through onSpill(x, area).
   */
  relax(slope: number, edgeHold: number | null, onSpill?: (x: number, area: number) => void): void {
    const h = this.h;
    const n = h.length;
    const lim = slope * COL;
    let moved = 0;
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < n - 1; i += 1) {
        const d = h[i]! - h[i + 1]!;
        if (d > lim) {
          const m = (d - lim) * 0.25;
          h[i] = h[i]! - m;
          h[i + 1] = h[i + 1]! + m;
          moved += m;
        } else if (-d > lim) {
          const m = (-d - lim) * 0.25;
          h[i + 1] = h[i + 1]! - m;
          h[i] = h[i]! + m;
          moved += m;
        }
      }
    }
    // Gentle diffusion rounds off single-flake bumps. Pairwise flux, so the
    // total amount of snow is exactly conserved.
    for (let i = 0; i < n - 1; i += 1) {
      const f = 0.035 * (h[i]! - h[i + 1]!);
      h[i] = h[i]! - f;
      h[i + 1] = h[i + 1]! + f;
      if (Math.abs(f) > 0.003) moved += Math.abs(f);
    }
    if (edgeHold !== null && onSpill) {
      for (const i of [0, n - 1]) {
        const excess = h[i]! - edgeHold;
        if (excess > 0.05) {
          const m = excess * 0.3;
          h[i] = h[i]! - m;
          onSpill(i === 0 ? this.x0 - 1 : this.x0 + n * COL + 1, m * COL);
          moved += m;
        }
      }
    }
    if (moved > 0.01) this.dirty = true;
  }
}
