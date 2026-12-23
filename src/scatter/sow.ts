// One thing to a cell, thrown somewhere in it, and room for each: what stands is what no greater one that stands leaves too
// little room. Greater ones are settled first whatever is asked first, so the answer at a place is a function of the place.
import { PLOT } from './types';

/** What a rule makes of a cell: filled by it, or refused. */
export interface Seed {
  x: number;
  z: number;
  kind: string;
  variant: number;
  scale: number;
  /** How far round its middle it keeps others of its layer, metres: two stand no nearer than the sum of both. */
  room: number;
  /** Which of two that are too near is left standing: the greater. */
  rank: number;
}
export type Draw = (i: number, j: number, s: Seed) => boolean;
/** The cells of a plot, asked for one at a time: 0 not yet, 1 empty, 2 something would be there, 3 it stands, 4 it was crowded out. */
interface Plot {
  state: Uint8Array;
  x: Float32Array;
  z: Float32Array;
  room: Float32Array;
  rank: Float32Array;
  scale: Float32Array;
  kind: Uint16Array;
  variant: Uint8Array;
}
const EMPTY = 1, MAYBE = 2, STANDS = 3, OUT = 4;
export class Sower {
  readonly kinds: string[] = [];
  private readonly at = new Map<string, number>();
  private readonly plots = new Map<number, Plot>();
  private readonly seed: Seed = { x: 0, z: 0, kind: '', variant: 0, scale: 1, room: 0, rank: 0 };
  private last = -1;
  private lastPlot!: Plot;
  /** `n` cells along the side of a plot, and `most` the greatest room any of them asks for. */
  readonly n: number;
  private readonly most: number;
  private readonly draw: Draw;
  private readonly keep: number;
  constructor(n: number, most: number, draw: Draw, keep = 700) {
    (this.n = n), (this.most = most), (this.draw = draw), (this.keep = keep);
  }
  private plot(i: number, j: number): Plot {
    const px = Math.floor(i / this.n), pz = Math.floor(j / this.n), k = (px + 32768) * 65536 + pz + 32768;
    if (k === this.last) return this.lastPlot;
    let p = this.plots.get(k);
    if (!p) {
      const N = this.n * this.n;
      if (this.plots.size >= this.keep) this.plots.delete(this.plots.keys().next().value!);
      this.plots.set(k, (p = { state: new Uint8Array(N), x: new Float32Array(N), z: new Float32Array(N), room: new Float32Array(N), rank: new Float32Array(N), scale: new Float32Array(N), kind: new Uint16Array(N), variant: new Uint8Array(N) }));
    }
    (this.last = k), (this.lastPlot = p);
    return p;
  }
  /** The plot a cell is in, its cell there settled as far as whether anything would be. */
  private drawn(i: number, j: number, q: number): Plot {
    const p = this.plot(i, j);
    if (p.state[q]) return p;
    const s = this.seed;
    if (!this.draw(i, j, s)) p.state[q] = EMPTY;
    else {
      let k = this.at.get(s.kind);
      if (k === undefined) this.at.set(s.kind, (k = this.kinds.push(s.kind) - 1));
      (p.x[q] = s.x), (p.z[q] = s.z), (p.room[q] = s.room), (p.rank[q] = s.rank), (p.scale[q] = s.scale), (p.kind[q] = k), (p.variant[q] = s.variant), (p.state[q] = MAYBE);
    }
    return p;
  }
  private cell(i: number, j: number): number {
    const n = this.n;
    return (j - Math.floor(j / n) * n) * n + i - Math.floor(i / n) * n;
  }
  /** Whether something stands in a cell. */
  stands(i: number, j: number): boolean {
    const q = this.cell(i, j), p = this.drawn(i, j, q);
    if (p.state[q] !== MAYBE) return p.state[q] === STANDS;
    const x = p.x[q], z = p.z[q], room = p.room[q], rank = p.rank[q], size = PLOT / this.n, r = Math.ceil((room + this.most) / size);
    for (let b = -r; b <= r; b++)
      for (let a = -r; a <= r; a++) {
        if (!a && !b) continue;
        const o = this.cell(i + a, j + b), t = this.drawn(i + a, j + b, o);
        if (t.state[o] === EMPTY || t.state[o] === OUT || t.rank[o] < rank || (t.rank[o] === rank && (b < 0 || (b === 0 && a < 0)))) continue;
        const dx = t.x[o] - x, dz = t.z[o] - z, d = room + t.room[o];
        if (dx * dx + dz * dz < d * d && this.stands(i + a, j + b)) {
          p.state[q] = OUT;
          return false;
        }
      }
    p.state[q] = STANDS;
    return true;
  }
  /** Goes through what stands in the cells of a plot, and in those `more` cells round it: `q` is the number of the cell in its own plot. */
  each(px: number, pz: number, more: number, f: (q: number, x: number, z: number, kind: string, variant: number, scale: number, room: number) => void): void {
    const n = this.n;
    for (let j = pz * n - more; j < (pz + 1) * n + more; j++)
      for (let i = px * n - more; i < (px + 1) * n + more; i++) {
        if (!this.stands(i, j)) continue;
        const p = this.plot(i, j), q = this.cell(i, j);
        f(q, p.x[q], p.z[q], this.kinds[p.kind[q]], p.variant[q], p.scale[q], p.room[q]);
      }
  }
  /** Whether `f` says so of any of what stands with its middle within `r` metres; it is told which cell of which plot each is in. */
  some(x: number, z: number, r: number, f: (px: number, pz: number, q: number, x: number, z: number, kind: string, variant: number, scale: number) => boolean): boolean {
    const { n } = this, size = PLOT / n;
    for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j++)
      for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i++) {
        const q = this.cell(i, j), p = this.drawn(i, j, q);
        if (p.state[q] === EMPTY || p.state[q] === OUT || (p.x[q] - x) * (p.x[q] - x) + (p.z[q] - z) * (p.z[q] - z) > r * r || !this.stands(i, j)) continue;
        if (f(Math.floor(i / n), Math.floor(j / n), q, p.x[q], p.z[q], this.kinds[p.kind[q]], p.variant[q], p.scale[q])) return true;
      }
    return false;
  }
  /** How far the nearest of what stands is, less `part` of its own room (0 to its middle, 1 to its edge); `Infinity` if none is within `r` metres. */
  off(x: number, z: number, r: number, part: number): number {
    const size = PLOT / this.n, R = r + this.most * part;
    let best = Infinity;
    for (let j = Math.floor((z - R) / size); j <= Math.floor((z + R) / size); j++)
      for (let i = Math.floor((x - R) / size); i <= Math.floor((x + R) / size); i++) {
        const q = this.cell(i, j), p = this.drawn(i, j, q);
        if (p.state[q] === EMPTY || p.state[q] === OUT) continue;
        const d = Math.sqrt((p.x[q] - x) * (p.x[q] - x) + (p.z[q] - z) * (p.z[q] - z)) - p.room[q] * part;
        if (d < best && d < r && this.stands(i, j)) best = d;
      }
    return best;
  }
}
