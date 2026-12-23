// How a face of rock stands, finer than the raster can say: in steps where the stone lies in beds, along its cracks where it
// does not, and in ribs with gullies between that run down the way water falls. It is added to the smooth ground of every
// place that has no earth on it, so it is asked millions of times and does no more than it must.
import { clamp, cos, lerp, sin, smooth, TAU } from '../maths';
import type { Model } from '../model';
import { noise2, type Noise2 } from '../noise';
import { hash, hash2, roll2 } from '../rng';
import { blur } from './raster';

/** A set of parallel cracks: how many metres of height from one to the next, how far they lean (0 level, 1 at 45 degrees), and how much of a step each makes, 0 to 1. */
type Cracks = [thick: number, lean: number, step: number];
/** How stone of a kind breaks: its cracks, the coarsest first; how deep it is cut into ribs, and how rough it is, beside granite. */
interface Break {
  cracks: Cracks[];
  rib: number;
  rough: number;
}
const LEVEL: Break = { cracks: [[11, 0.05, 1], [3.7, 0.05, 0.7]], rib: 0.75, rough: 0.7 }, BLOCKS: Break = { cracks: [[17, 0.75, 0.62], [7, -0.35, 0.5]], rib: 1, rough: 1 };
const BREAKS: Record<string, Break> = {
  granite: BLOCKS, limestone: LEVEL,
  sandstone: { cracks: [[13, 0.04, 1], [4.6, 0.04, 0.55]], rib: 0.55, rough: 0.5 }, redrock: { cracks: [[15, 0.03, 1], [5.2, 0.03, 0.6]], rib: 0.55, rough: 0.45 },
  slate: { cracks: [[8, 1.15, 0.8], [3.4, 1.15, 0.6]], rib: 0.9, rough: 0.9 }, chalk: { cracks: [[9, 0.03, 0.25]], rib: 0.5, rough: 0.35 },
  basalt: { cracks: [[14, 0.06, 0.95], [5, 0.06, 0.4]], rib: 1.05, rough: 0.8 }, lava: { cracks: [[6, 0.1, 0.5]], rib: 0.7, rough: 1.5 },
};

export interface Rockwork {
  /** Waves of ribs, the widest first: metres from one to the next, how high over how deep, and a seed. */
  ribs: { long: number; high: number; seed: number }[];
  /** Cracks made ready: thickness, the lean along x and along z, the share of a step, and a seed. */
  cracks: { thick: number; ax: number; az: number; step: number; seed: number }[];
  bend: Noise2;
  /** Small lumps: metres across and how high. */
  lumps: { long: number; high: number; of: Noise2 }[];
}
/** 0 to 1: how far the beds a land lies in are no stone but clay, which runs into gullies and stands in no steps. */
export const clayOf = (model: Model): number => model.forms.reduce((s, f) => (f.kind === 'beds' ? smooth(0.65, 0.3, f.hard) : s), 0);
/** What is worked out once for a land: `coarse` is the finest the raster holds, `fine` what the lattice does. `great` asks for what the raster holds itself. */
export function rockworkOf(seed: number, stone: string, coarse: number, fine: number, clay: number, great = 1): Rockwork {
  const of = BREAKS[stone] ?? BLOCKS, b: Break = { cracks: of.cracks.map(([t, lean, step]) => [t, lean, step * (1 - 0.85 * clay)]), rib: lerp(of.rib, 1.5, clay), rough: of.rough * (1 - 0.6 * clay) }, s = hash(seed, great > 1 ? 'rockwork/great' : 'rockwork'), ribs: Rockwork['ribs'] = [], lumps: Rockwork['lumps'] = [], turn = roll2(s, 1, 1) * TAU;
  for (let l = Math.max(13, coarse * 4), k = 0; k < 3 && l > fine * 4.5; l /= 2.3, k++) ribs.push({ long: l, high: b.rib * l * [0.17, 0.1, 0.075][k], seed: s + 101 * k });
  for (let l = Math.max(8, coarse * 2.2), k = 0; k < 2 && l > fine * 3; l /= 2.7, k++) lumps.push({ long: l, high: b.rough * l * 0.075, of: noise2(s + 7001 + k) });
  return { ribs, lumps, bend: noise2(s + 5), cracks: b.cracks.filter(([t]) => t * great > fine * 3).map(([thick, lean, step], k) => ({ thick: thick * great, step, ax: lean * cos(turn + k * 1.9 * Math.abs(lean)), az: lean * sin(turn + k * 1.9 * Math.abs(lean)), seed: s + 31 * k })) };
}

/** Of a step of a crack: how much of it is tread, and how steep the tread is beside the face. */
const TREAD = 0.62, FLAT = 0.16, KNEE = TREAD * FLAT, RISE = (1 - KNEE) / (1 - TREAD);
const WHOLE = 1 / 4294967296;
const turned = { c: 0, s: 0 };
/** A wave across a way at a place, its phase thrown anew at every corner of a lattice and made one again: ribs that part, join and end, as those of a mountain side do. The cosine and the sine of where on it the place is go into `turned`. */
function wave(seed: number, x: number, z: number, dx: number, dz: number): void {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), a = u * dx + v * dz;
  let c = 0, s = 0;
  for (let k = 0; k < 4; k++) {
    const m = k & 1, n = k >> 1, w = (m ? p : 1 - p) * (n ? q : 1 - q), t = a - m * dx - n * dz + hash2(seed, i + m, j + n) * WHOLE, f = t - Math.floor(t) - 0.5;
    // (a sine and a cosine of a whole turn, near enough for a rib: two parabolas each)
    const g = f < 0 ? f + 0.25 : 0.25 - f, h = f < 0 ? -1 : 1, e = 0.25 - (f < 0 ? -f : f);
    c -= w * 16 * g * (g < 0 ? 0.5 + g : 0.5 - g);
    s -= w * h * (1 - 16 * e * e);
  }
  const l = Math.sqrt(c * c + s * s), r = 1 / (0.12 + 0.88 * l);
  (turned.c = c * r), (turned.s = s * r);
}
/** How high the rock stands over the smooth ground at a place: `y` is the height of that, (gx, gz) how it rises along x and z, and `share` how much of a rock it is, 0 to 1. */
export function rockAt(r: Rockwork, y: number, x: number, z: number, gx: number, gz: number, share: number): number {
  const slope = Math.sqrt(gx * gx + gz * gz), steep = slope <= 0.2 ? 0 : slope >= 0.75 ? 1 : smooth(0.2, 0.75, slope);
  let up = 0;
  for (let k = 0; k < r.lumps.length; k++) {
    const l = r.lumps[k], n = l.of(x / l.long, z / l.long);
    up += (0.5 - 1.7 * (n < 0 ? -n : n)) * l.high;
  }
  if (steep > 0) {
    // (bold in one place and all but gone in the next, nearer to one another here than there)
    const bold = r.bend(x / 83 + 9.1, z / 83), some = clamp(0.62 + 1.25 * bold, 0.08, 1.5), wx = x + 27 * bold, wz = z - 27 * bold;
    let ax = gx, az = gz;
    for (let k = 0; k < r.ribs.length; k++) {
      const b = r.ribs[k], l = Math.sqrt(ax * ax + az * az) || 1, dx = -az / l, dz = ax / l;
      wave(b.seed, wx / b.long, wz / b.long, dx, dz);
      // a sharp crest and a round gully; the next, finer ones run down the flanks of these (and turn by degrees over the crest, or the ground would be torn there)
      const c = turned.c < -1 ? -1 : turned.c > 1 ? 1 : turned.c, h = b.high * steep * (k ? lerp(1, some, 0.7) : some), d = (-turned.s * 0.7 * TAU * h) / b.long;
      up += (0.2 - 2 * Math.sqrt((1 - c) * 0.5)) * h;
      (ax += dx * d), (az += dz * d);
    }
    const n = r.bend(x / 140, z / 140);
    for (let k = 0; k < r.cracks.length; k++) {
      const b = r.cracks[k], v = (y + up * share + b.ax * x + b.az * z) / b.thick + n * 1.4, m = Math.floor(v), f = v - m;
      // no two beds are as hard as one another, and the thin ones show in one place and not in the next
      up += ((f < TREAD ? f * FLAT : KNEE + (f - TREAD) * RISE) - f) * b.thick * b.step * steep * (0.35 + 0.65 * hash2(b.seed, m, 0) * WHOLE) * (k ? clamp(0.55 + 1.5 * n) : 1);
    }
  }
  return up * clamp(share);
}
/** Cuts faces of rock into what the raster itself can hold: great ribs with gullies between, and walls where the hardest beds come out. */
export function carve(model: Model, { nx, nz, cell, h, keep }: { nx: number; nz: number; cell: number; h: Float32Array; keep: Float32Array }, holds: (k: number) => number): void {
  const long = clamp(cell * 15, 26, 170), r = rockworkOf(model.seed, model.kinds[0]?.stone ?? '', long / 4, cell, clayOf(model), clamp(cell * 0.72, 1.2, 9)), wide = Math.max(1, Math.round(long / 9 / cell)), even = blur(h, nx, nz, wide, 2), hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  r.lumps.length = 0;
  // (half steps: the raster holds the walls and benches, and what is finer breaks them further)
  for (const b of r.cracks) b.step *= 0.5;
  for (const b of r.ribs) b.high *= 0.8;
  for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    const gx = (even[k + 1] - even[k - 1]) / (2 * cell), gz = (even[k + nx] - even[k - nx]) / (2 * cell), slope = Math.sqrt(gx * gx + gz * gz);
    if (slope < 0.48) continue;
    // (what is all but a wall already is left one: cut in steps it would hang over)
    const share = smooth(0.48, 0.95, slope) * (1 - 0.8 * smooth(0.95, 1.6, slope)) * holds(k) * (1 - keep[k]);
    if (share > 0.01) h[k] += rockAt(r, h[k], i * cell - hx, j * cell - hz, gx, gz, share);
  }
}
/** Of a place on a face: 1 on a tread, where what falls comes to lie, 0 on the riser under it. The same as `rockAt` has it, by its coarsest cracks. */
export function treadAt(r: Rockwork, y: number, x: number, z: number): number {
  const b = r.cracks[0];
  if (!b) return 0;
  const v = (y + b.ax * x + b.az * z) / b.thick + r.bend(x / 140, z / 140) * 1.4, f = v - Math.floor(v);
  return smooth(0, 0.06, f) * smooth(TREAD + 0.05, TREAD - 0.08, f);
}
