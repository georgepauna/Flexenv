// A sink for triangles of one paint, for whatever is drawn piece by piece: a trunk, a bough, a boulder.
import type { P3, V2 } from '../geom';
import { cos, sin, TAU } from '../maths';
import type { Buffers } from './types';

export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: P3): P3 => {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dist = (a: P3, b: P3): number => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

const balls: { ways: P3[]; faces: [number, number, number][] }[] = [];
/** The points and faces of a ball: an icosahedron whose faces are cut in four so many times. */
export function ball(cuts: number): { ways: P3[]; faces: [number, number, number][] } {
  if (!balls[0]) {
    const g = (1 + Math.sqrt(5)) / 2;
    balls[0] = { ways: ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as P3[]).map(unit), faces: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] };
  }
  for (let k = balls.length; k <= cuts; k++) {
    const { ways, faces } = balls[k - 1], out = ways.slice(), mid = new Map<number, number>(), next: [number, number, number][] = [];
    const between = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (!mid.has(key)) mid.set(key, out.push(unit([out[a][0] + out[b][0], out[a][1] + out[b][1], out[a][2] + out[b][2]])) - 1);
      return mid.get(key)!;
    };
    for (const [a, b, c] of faces) {
      const d = between(a, b), e = between(b, c), f = between(c, a);
      next.push([a, d, f], [b, e, d], [c, f, e], [d, e, f]);
    }
    balls.push({ ways: out, faces: next });
  }
  return balls[cuts];
}

export class Sink {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  sway: number[] = [];
  idx: number[] = [];
  /** What is added next is tinted so, and moves so in the wind. */
  tint: P3 = [1, 1, 1];
  moves: P3 = [0, 0, 0];
  get count(): number {
    return this.pos.length / 3;
  }
  vertex(p: P3, n: P3, u: V2 = [0, 0], tint: P3 = this.tint, moves: P3 = this.moves): number {
    this.pos.push(p[0], p[1], p[2]), this.nor.push(n[0], n[1], n[2]), this.col.push(tint[0], tint[1], tint[2]), this.uv.push(u[0], u[1]), this.sway.push(moves[0], moves[1], moves[2]);
    return this.pos.length / 3 - 1;
  }
  /** Three vertices already put, the front the side they go anticlockwise on. */
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }
  /**
   * A bent pipe along a line, with a radius at each point: a trunk, a bough, a stalk. `u` runs round it in metres at its
   * foot and `v` along it, so bark keeps its size. A point's `moves` may be given; the last ring closes to a tip if its radius is 0.
   */
  tube(line: readonly P3[], radii: ArrayLike<number>, sides: number, moves?: (i: number) => P3, tint?: (i: number) => P3): void {
    const n = line.length, first = this.count, tip = radii[n - 1] === 0;
    let side: P3 = [1, 0, 0], v = 0;
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      // (the side is carried along the line, so the pipe does not twist)
      const d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
      let s: P3 = [side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d];
      if (s[0] * s[0] + s[1] * s[1] + s[2] * s[2] < 1e-6) s = Math.abs(t[1]) < 0.9 ? cross(t, [0, 1, 0]) : cross(t, [0, 0, 1]);
      side = unit(s);
      const o = cross(t, side), slope = i ? (radii[i - 1] - radii[i]) / (dist(line[i], line[i - 1]) || 1) : n > 1 ? (radii[0] - radii[1]) / (dist(line[0], line[1]) || 1) : 0;
      if (i) v += dist(line[i], line[i - 1]);
      for (let k = 0; k <= sides; k++) {
        const c = cos((k / sides) * TAU), z = sin((k / sides) * TAU), r = radii[i], out: P3 = [side[0] * c + o[0] * z, side[1] * c + o[1] * z, side[2] * c + o[2] * z];
        this.vertex([line[i][0] + out[0] * r, line[i][1] + out[1] * r, line[i][2] + out[2] * r], unit([out[0] + t[0] * slope, out[1] + t[1] * slope, out[2] + t[2] * slope]), [(k / sides) * TAU * radii[0], v], tint?.(i), moves?.(i));
      }
    }
    const w = sides + 1;
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sides; k++) {
      const a = first + i * w + k;
      this.tri(a, a + 1, a + w);
      if (!(tip && i === n - 2)) this.tri(a + 1, a + w + 1, a + w);
    }
  }
  /**
   * A card for a picture: its foot at `at`, going `up` for `high` metres and `wide` across along `side`. The picture's lower edge is
   * at the foot. `normal` bends its light (give the way out of the crown and a card is lit as part of a round mass). `bend` curls its tip that way.
   */
  card(at: P3, up: P3, side: P3, high: number, wide: number, normal: P3 = cross(side, up), bend = 0, foot: P3 = this.moves, tip: P3 = this.moves): void {
    const rows = bend ? 2 : 1, first = this.count, face = cross(side, up);
    for (let j = 0; j <= rows; j++) for (let i = 0; i < 2; i++) {
      const t = j / rows, x = (i - 0.5) * wide, y = t * high, z = bend * t * t;
      this.vertex([at[0] + side[0] * x + up[0] * y + face[0] * z, at[1] + side[1] * x + up[1] * y + face[1] * z, at[2] + side[2] * x + up[2] * y + face[2] * z], normal, [i, t], this.tint, [foot[0] + (tip[0] - foot[0]) * t, foot[1] + (tip[1] - foot[1]) * t, foot[2] + (tip[2] - foot[2]) * t]);
    }
    for (let j = 0; j < rows; j++) this.tri(first + j * 2, first + j * 2 + 1, first + j * 2 + 2), this.tri(first + j * 2 + 1, first + j * 2 + 3, first + j * 2 + 2);
  }
  /** A round mass: a ball cut from an icosahedron `cuts` times, each point put out by what `shape` gives for its way out of the middle (metres). Normals follow the shape. */
  blob(at: P3, cuts: number, shape: (way: P3) => number, tint?: (way: P3) => P3, moves?: (way: P3) => P3): void {
    const { ways, faces } = ball(cuts), first = this.count, p = ways.map((w) => {
      const r = shape(w);
      return [w[0] * r, w[1] * r, w[2] * r] as P3;
    }), n = ways.map(() => [0, 0, 0] as P3);
    for (const [a, b, c] of faces) {
      const f = cross([p[b][0] - p[a][0], p[b][1] - p[a][1], p[b][2] - p[a][2]], [p[c][0] - p[a][0], p[c][1] - p[a][1], p[c][2] - p[a][2]]);
      for (const q of [a, b, c]) (n[q][0] += f[0]), (n[q][1] += f[1]), (n[q][2] += f[2]);
    }
    ways.forEach((w, i) => this.vertex([at[0] + p[i][0], at[1] + p[i][1], at[2] + p[i][2]], unit(n[i]), [p[i][0] + p[i][2], p[i][1]], tint?.(w), moves?.(w)));
    for (const [a, b, c] of faces) this.tri(first + a, first + b, first + c);
  }
  buffers(): Buffers {
    return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), color: Float32Array.from(this.col), uv: Float32Array.from(this.uv), sway: Float32Array.from(this.sway), index: Uint32Array.from(this.idx) };
  }
}
/** The same triangles with no vertex shared and each facing its own way: flat facets. */
export function faceted(b: Buffers): Buffers {
  const idx = b.index ?? Uint32Array.from({ length: b.position.length / 3 }, (_, i) => i), n = idx.length, take = (from: Float32Array, w: number): Float32Array => {
    const out = new Float32Array(n * w);
    for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) out[i * w + k] = from[idx[i] * w + k];
    return out;
  };
  const position = take(b.position, 3), normal = new Float32Array(n * 3);
  for (let t = 0; t < n * 3; t += 9) {
    const ux = position[t + 3] - position[t], uy = position[t + 4] - position[t + 1], uz = position[t + 5] - position[t + 2], vx = position[t + 6] - position[t], vy = position[t + 7] - position[t + 1], vz = position[t + 8] - position[t + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let k = 0; k < 9; k += 3) (normal[t + k] = x / l), (normal[t + k + 1] = y / l), (normal[t + k + 2] = z / l);
  }
  return { position, normal, color: take(b.color, 3), uv: take(b.uv, 2), ...(b.sway ? { sway: take(b.sway, 3) } : {}) };
}
