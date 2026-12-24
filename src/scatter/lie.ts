// The lie of the land: what the ground's cover and what is strewn over it both go by. How steep a place is, what falls on
// it from above, which country it is in where two meet, how shut the wood is there. The rasters worked out here come from
// the wild land alone, so they are kept by its raster of heights and serve every land that has other works on it.
import { bankOf, biomeOf, BIOMES, type Biome } from '../catalogue/biomes';
import { clamp, exp, log, smooth } from '../maths';
import type { Kind } from '../model';
import { noise2, type Noise2 } from '../noise';
import { hash } from '../rng';
import { linear, linear8 } from '../land/raster';
import { NONE, type Land } from '../land/types';
import { slow } from './slow';

/** A kind of country with what is asked of it at every place settled once. */
export interface Country {
  at: number;
  kind: Kind;
  biome: Biome;
  /** Its weather at the sea's height, and how high trees go. */
  warmth: number;
  rain: number;
  /** The least damp its roots find, 0 but where a river feeds them: on its banks, which are steep but not high. */
  fed: number;
  line: number;
  /** How much of it groves shut, and how much lone trees shade between them. */
  groves: number;
  lone: number;
}
export interface Lie {
  /** The land it was worked out from: its rasters and rivers, whatever was done to it since. */
  land: Land;
  countries: Country[];
  /** Which of them each point is in: the land's own, with the banks of rivers as the country they run through has them. */
  kind: Uint8Array;
  /** Whether ice lies on any of it. */
  icy: boolean;
  /** What grows and lies under the sea. */
  sea: Country;
  /** How steep: the rise in a metre. */
  slope: Float32Array;
  /** How much rock has come down on a point from cliffs above it, 0 to 255. */
  fallen: Uint8Array;
  /** 1 where another kind of country is within two points. */
  edge: Uint8Array;
  /** Whether water, or a bank, could be within reach of the square a point begins. */
  near: Uint8Array;
  /** Noise of its own for each question: swells of 170 m and 46 m for woods, and three finer ones for what lies about. */
  wide: Noise2;
  groves: Noise2;
  a: Noise2;
  b: Noise2;
  c: Noise2;
  /** What moves the borders of kinds off the raster's squares. */
  du: Noise2;
  dv: Noise2;
}

/** How far a number of noise is along all there are, 0 to 1: gradient noise is spread as a bell is, `z` of its widths from the middle. */
const BELL = Float64Array.from({ length: 257 }, (_, i) => 1 / (1 + exp(-1.702 * (i / 32 - 4))));
export function rank(z: number): number {
  const t = clamp((z + 4) * 32, 0, 255.999), i = Math.floor(t);
  return BELL[i] + (BELL[i + 1] - BELL[i]) * (t - i);
}
/** The width of that bell for one layer of `noise2`. */
export const WIDTH = 0.324;

function* work(land: Land): Generator<undefined, Lie> {
  const { nx, nz, cell, height: h, model } = land, N = nx * nz, slope = new Float32Array(N), up = new Int32Array(N), seed = (name: string): Noise2 => noise2(hash(model.seed, `lie/${name}`));
  for (let k = 0; k < N; k++) {
    const i = k % nx, j = (k - i) / nx, w = i > 0 ? k - 1 : k, e = i < nx - 1 ? k + 1 : k, n = j > 0 ? k - nx : k, s = j < nz - 1 ? k + nx : k;
    const dx = (h[e] - h[w]) / ((e - w) * cell), dz = (h[s] - h[n]) / (((s - n) / nx) * cell);
    slope[k] = Math.sqrt(dx * dx + dz * dz);
    // (the way up: along the steeper axis, or across where both rise alike)
    const x = Math.abs(dx) * 2 > Math.abs(dz) ? (dx > 0 ? e : w) - k : 0, z = Math.abs(dz) * 2 > Math.abs(dx) ? (dz > 0 ? s : n) - k : 0;
    up[k] = k + x + z;
  }
  yield;
  // what stands steeper than loose rock can lie sheds on what is under it, less and less as far as sixty metres down
  const coarse = 1 - 0.3 * smooth(3, 16, cell), steps = clamp(Math.round(64 / cell), 2, 14), fallen = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    if (slope[k] < 0.12 || slope[k] > 1.1) continue;
    let most = 0, at = k;
    for (let s = 1; s <= steps && up[at] !== at; s++) {
      at = up[at];
      if (slope[at] > 0.8 * coarse) most = Math.max(most, smooth(0.8 * coarse, 1.25 * coarse, slope[at]) * (1.1 - s / steps));
    }
    fallen[k] = clamp(most) * 255;
  }
  yield;
  const kind = banked(land), edge = new Uint8Array(N), near = new Uint8Array(N), lo = new Uint8Array(N), hi = new Uint8Array(N);
  yield;
  for (let k = 0; k < N; k++) {
    const i = k % nx;
    let a = 255, b = 0;
    for (let q = Math.max(0, i - 2); q <= Math.min(nx - 1, i + 2); q++) (a = Math.min(a, kind[k - i + q])), (b = Math.max(b, kind[k - i + q]));
    (lo[k] = a), (hi[k] = b);
  }
  yield;
  for (let k = 0; k < N; k++) {
    const i = k % nx, j = (k - i) / nx;
    let a = 255, b = 0;
    for (let q = Math.max(0, j - 2); q <= Math.min(nz - 1, j + 2); q++) (a = Math.min(a, lo[q * nx + i])), (b = Math.max(b, hi[q * nx + i]));
    edge[k] = a === b ? 0 : 1;
    // (and a square on: the ground between the points goes under the water of points that far off)
    if (land.body[k] !== NONE) for (let q = Math.max(-2, -j); q <= 1 && j + q < nz; q++) for (let p = Math.max(-2, -i); p <= 1 && i + p < nx; p++) near[k + q * nx + p] = 1;
  }
  yield;
  const [hx, hz] = [model.size[0] / 2, model.size[1] / 2];
  for (const r of land.rivers) for (let q = 0; q < r.line.length; q++) {
    const reach = r.width[q] / 2 + r.bank[q] + cell * 2, [x, z] = r.line[q];
    for (let j = Math.max(0, Math.floor((z + hz - reach) / cell)); j <= Math.min(nz - 1, (z + hz + reach) / cell); j++) near.fill(1, j * nx + clamp(Math.floor((x + hx - reach) / cell), 0, nx - 1), j * nx + clamp(Math.floor((x + hx + reach) / cell) + 1, 0, nx));
  }
  return { land, ...countriesOf(land), kind, icy: land.ice.some((v) => v > 0.3), slope, fallen, edge, near, wide: seed('woods'), groves: seed('groves'), a: seed('a'), b: seed('b'), c: seed('c'), du: seed('du'), dv: seed('dv') };
}
export const lying = slow(() => 5, work), lieOf = lying.of;
/** The kinds of country of a land, and what it has under its sea. */
export function countriesOf(land: Land): Pick<Lie, 'countries' | 'sea'> {
  const { model } = land, countries = model.kinds.map((k, at) => country(land, k, at)), warmth = model.climate.warmth, bed = warmth > 20 ? 'reef' : warmth < -5 ? 'icesea' : 'seafloor';
  // (a model that says what its sea has is taken at its word)
  const sea = countries.find((c) => c.biome.id === bed) ?? country(land, { biome: bed, stand: biomeOf(bed).stand, stone: model.kinds[0]?.stone ?? 'granite' }, -1);
  return { countries, sea };
}
/** A river's banks are of the country that weather would make there without it: rushes and a rowan on a moor, figs on a savanna. */
function banked(land: Land): Uint8Array {
  const { model, kind, height, nx, cell } = land;
  const at = (id: string): number => model.kinds.findIndex((k) => k.biome === id && !k.zone), any = at('riparian');
  if (any < 0) return kind;
  const wild = model.kinds.filter((k) => !k.zone).map((k) => biomeOf(k.biome)).filter((b) => b.only !== 'made'), { warmth, rain } = model.climate, bands = new Map<number, number>();
  const out = kind.map((k, i) => {
    if (k !== any) return k;
    const band = Math.max(0, Math.round(height[i] / BAND));
    let own = bands.get(band);
    if (own === undefined) {
      const its = at(bankOf(wild, warmth, rain, band * BAND));
      bands.set(band, (own = its < 0 ? any : its));
    }
    return own;
  });
  // The roots of its trees find the river's water a good way out from it where the country is dry, less far where the ground climbs: from bank to
  // bank of the raster and back, each point with the nearest that is one.
  const from = new Int32Array(kind.length).fill(-1), far = new Float32Array(kind.length).fill(1e9), n = noise2(hash(model.seed, 'lie/banks')), over = model.kinds.map((k) => !k.zone && biomeOf(k.biome).only !== 'made');
  for (let k = 0; k < kind.length; k++) if (kind[k] === any) (from[k] = k), (far[k] = 0);
  const ask = (k: number, q: number, step: number): void => {
    if (from[q] < 0) return;
    const d = far[q] + step * cell;
    if (d < far[k]) (far[k] = d), (from[k] = from[q]);
  };
  for (let k = 0; k < kind.length; k++) {
    const i = k % nx;
    if (i > 0) ask(k, k - 1, 1);
    if (k >= nx) ask(k, k - nx, 1), i > 0 && ask(k, k - nx - 1, 1.414), i < nx - 1 && ask(k, k - nx + 1, 1.414);
  }
  for (let k = kind.length - 1; k >= 0; k--) {
    const i = k % nx, below = k + nx < kind.length;
    if (i < nx - 1) ask(k, k + 1, 1);
    if (below) ask(k, k + nx, 1), i > 0 && ask(k, k + nx - 1, 1.414), i < nx - 1 && ask(k, k + nx + 1, 1.414);
    if (far[k] < 26 && over[kind[k]] && far[k] + 1.2 * Math.max(0, height[k] - height[from[k]]) < (out[from[k]] === any ? 8 : 17) + 14 * n((i * cell) / 60, (((k - i) / nx) * cell) / 60)) out[k] = out[from[k]];
  }
  return out;
}
const BANKS = new Set(['riparian', ...BIOMES.map((b) => b.bank)]);
/** Metres of height that have the same banks. */
const BAND = 25;
function country(land: Land, kind: Kind, at: number): Country {
  const { climate: c, zones } = land.model, zone = zones.find((z) => z.id === kind.zone), biome = biomeOf(kind.biome), warmth = c.warmth + (zone?.warmth ?? 0), close = clamp(kind.stand.close), gather = biome.gather ?? 0.9;
  // trees stop where the middle of summer is too cool for them; where that is so at the foot of the place, somebody asked for them all the same
  const line = ((warmth + c.swing - 7 - 0.25 * Math.min(12, c.swing)) / 6.5) * 1000;
  // (what stands by water drinks from the ground, however little rain falls)
  const fed = biome.only === 'made' && BANKS.has(biome.id) ? 0.45 : 0;
  return { at, kind, biome, warmth, fed, rain: Math.max(clamp(c.rain + (zone?.rain ?? 0)), biome.only === 'made' ? biome.damp : 0), line: line < Math.max(0, land.low) + 40 ? Infinity : line, groves: close * gather, lone: close * (1 - gather) };
}

export const LAPSE = 0.0065;
/** A raster of the land read straight between its points, at a place. */
export const read = (land: Land, f: Float32Array, x: number, z: number): number => linear(f, land.nx, land.nz, (x + land.model.size[0] / 2) / land.cell, (z + land.model.size[1] / 2) / land.cell);
export const read8 = (land: Land, f: Uint8Array, x: number, z: number): number => linear8(f, land.nx, land.nz, (x + land.model.size[0] / 2) / land.cell, (z + land.model.size[1] / 2) / land.cell);
/** The number of the point a place is just past, for a raster of flags. */
export const pointOf = (land: Land, x: number, z: number): number => clamp(Math.floor((z + land.model.size[1] / 2) / land.cell), 0, land.nz - 1) * land.nx + clamp(Math.floor((x + land.model.size[0] / 2) / land.cell), 0, land.nx - 1);

/** Which countries a place is in, and how much of each: filled by `countriesAt` and read at once. */
export const mix = { n: 0, at: new Int32Array(4), share: new Float64Array(4) };
/**
 * One country, or up to four where they meet. The border is thrown about by noise as wide as the raster's squares and
 * finer, so that it never shows them, and is mixed over a few metres.
 */
export function countriesAt(l: Lie, x: number, z: number): typeof mix {
  const { land, kind } = l, { nx, nz, cell } = land;
  let u = (x + land.model.size[0] / 2) / cell, v = (z + land.model.size[1] / 2) / cell;
  const at = clamp(Math.round(v), 0, nz - 1) * nx + clamp(Math.round(u), 0, nx - 1);
  if (!l.edge[at]) {
    (mix.n = 1), (mix.at[0] = kind[at]), (mix.share[0] = 1);
    return mix;
  }
  const s = Math.max(cell * 2.2, 9);
  (u += l.du(x / s, z / s) * 1.5 + l.du(x / 3.7, z / 3.7) * (1.6 / cell)), (v += l.dv(x / s, z / s) * 1.5 + l.dv(x / 3.7, z / 3.7) * (1.6 / cell));
  const i = clamp(Math.floor(u), 0, nx - 2), j = clamp(Math.floor(v), 0, nz - 2), p = clamp(u - i), q = clamp(v - j);
  mix.n = 0;
  let total = 0;
  for (let c = 0; c < 4; c++) {
    const k = kind[(j + (c >> 1)) * nx + i + (c & 1)], w = (c & 1 ? p : 1 - p) * (c >> 1 ? q : 1 - q);
    let m = 0;
    while (m < mix.n && mix.at[m] !== k) m++;
    if (m === mix.n) (mix.at[m] = k), (mix.share[m] = 0), mix.n++;
    mix.share[m] += w;
  }
  for (let m = 0; m < mix.n; m++) (mix.share[m] = mix.share[m] * mix.share[m] * mix.share[m]), (total += mix.share[m]);
  for (let m = 0; m < mix.n; m++) mix.share[m] /= total;
  return mix;
}
/** One of them, by a number from 0 to 1 that is the place's own: where two countries meet their plants stand among one another. */
export function countryAt(l: Lie, x: number, z: number, roll: number): Country {
  const m = countriesAt(l, x, z);
  let i = 0, r = roll;
  while (i < m.n - 1 && (r -= m.share[i]) > 0) i++;
  return l.countries[m.at[i]];
}

/** How a place ranks among all as somewhere for a wood, 0 (inside the thickest) to 1: a wood stands where it is under the country's share. Woods, glades and thickets of every country are cut from this one field, so they go on over its borders. */
export const groveAt = (l: Lie, x: number, z: number): number => rank((l.wide(x / 170, z / 170) * 0.8 + l.groves(x / 46, z / 46) * 0.5) / (WIDTH * 0.943));
/** How shut a wood of this country is there, 0 to 1. `grove` as `groveAt` gives it. */
export const shutAt = (c: Country, grove: number): number => (c.groves <= 0 ? 0 : clamp((c.groves * 1.06 - grove) / 0.09 + 0.3));
/** What the height of a place leaves of its trees: all well under the line, none a little over it. The line goes up and down with the ground's swells. */
export function heightLeaves(l: Lie, c: Country, x: number, z: number, y: number): number {
  if (c.line === Infinity) return 1;
  return smooth(45, -70, y - c.line - l.groves(x / 90 + 40, z / 90) * 110);
}
/** How well a range of what something lives in fits what there is: 1 inside, falling to nothing `soft` past its ends. */
export const fits = (range: readonly [number, number], v: number, soft: number): number => (v < range[0] ? clamp(1 - (range[0] - v) / soft) : v > range[1] ? clamp(1 - (v - range[1]) / soft) : 1);
/** The logarithm of a share as so many widths of noise: what makes a surface win that much of the ground against another of share 1. */
export const lead = (share: number): number => 0.83 * log(Math.max(share, 1e-3));
