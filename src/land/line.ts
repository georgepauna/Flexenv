// A line of points measured many times over: flat numbers and no allocation, where `alongLine` of geom.ts makes an answer each
// time it is asked. What was found last stands in its fields.
import type { V2 } from '../geom';

export class Line {
  readonly many: number;
  /** Metres from its first point to each of its points. */
  readonly gone: Float64Array;
  readonly long: number;
  far = 0;
  along = 0;
  at = 0;
  t = 0;
  /** Which side of the line the place was: 1 to the right of the way it goes seen from above, -1 to the left. */
  side = 1;
  private ax: Float64Array;
  private az: Float64Array;
  private dx: Float64Array;
  private dz: Float64Array;
  private inv: Float64Array;
  private closed: boolean;
  constructor(points: readonly V2[], closed = false) {
    const p = points.length > 1 ? points : [points[0], points[0]], n = closed ? p.length : p.length - 1;
    (this.many = n), (this.closed = closed), (this.gone = new Float64Array(n + 1));
    [this.ax, this.az, this.dx, this.dz, this.inv] = Array.from({ length: 5 }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
      (this.ax[i] = a[0]), (this.az[i] = a[1]), (this.dx[i] = dx), (this.dz[i] = dz), (this.inv[i] = l2 > 0 ? 1 / l2 : 0), (this.gone[i + 1] = this.gone[i] + Math.sqrt(l2));
    }
    this.long = this.gone[n];
  }
  /** Finds the nearest place of the line and gives how far it is. */
  near(x: number, z: number): number {
    const { ax, az, dx, dz, inv, many } = this;
    let best = Infinity, at = 0, tt = 0;
    for (let i = 0; i < many; i++) {
      const px = x - ax[i], pz = z - az[i];
      let t = (px * dx[i] + pz * dz[i]) * inv[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx[i] * t, qz = pz - dz[i] * t, d = qx * qx + qz * qz;
      if (d < best) (best = d), (at = i), (tt = t);
    }
    (this.at = at), (this.t = tt), (this.along = this.gone[at] + (this.gone[at + 1] - this.gone[at]) * tt);
    this.side = dx[at] * (z - az[at]) - dz[at] * (x - ax[at]) >= 0 ? 1 : -1;
    return (this.far = Math.sqrt(best));
  }
  /** How far outside a closed line a place is; below 0 inside it. */
  off(x: number, z: number): number {
    const d = this.near(x, z);
    return this.holds(x, z) ? -d : d;
  }
  holds(x: number, z: number): boolean {
    const { ax, az, dx, dz, many } = this;
    let c = false;
    if (this.closed) for (let i = 0; i < many; i++) {
      const a = az[i], b = a + dz[i];
      if (a > z !== b > z && x < ax[i] + (dx[i] * (z - a)) / dz[i]) c = !c;
    }
    return c;
  }
  /** The place `s` metres along it. */
  place(s: number): V2 {
    let i = 0;
    while (i < this.many - 1 && this.gone[i + 1] < s) i++;
    const l = this.gone[i + 1] - this.gone[i], t = l > 0 ? Math.min(1, Math.max(0, (s - this.gone[i]) / l)) : 0;
    return [this.ax[i] + this.dx[i] * t, this.az[i] + this.dz[i] * t];
  }
}
