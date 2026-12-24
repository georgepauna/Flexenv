// What the shader of the ground takes besides the tiles, as plain numbers, so that every renderer paints the same ground: pictures of
// noise and of crowns, what each surface is, and what the time of the year makes of it. Which tiles are drawn is asked here too.
import type { P3 } from '../geom';
import { speciesOf } from '../flora';
import type { Land, Tile } from '../land';
import { smooth } from '../maths';
import { countryTiles } from '../mesh/country';
import { tileRect, tilesFor } from '../mesh/ground';
import type { GroundTile } from '../mesh/tile';
import type { Paint } from '../mesh/types';
import { lightOf } from '../sky/tint';
import { SURFACE_AT, surfaceInfo } from '../surface/ids';
import { Sheet } from '../surface/sheet';

/** Points a side of the two pictures below. */
export const NOISES = 256;
/** Four soft noises that repeat, side by side in one picture: three of many sizes and one of a single one. And a wood from above: how its crowns face, how high each point of them stands, and what tells one from the next. */
export function noises(): { blots: Uint8Array; crowns: Uint8Array } {
  const n = NOISES, s = new Sheet(n, 1, 7, 1), a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4);
  ['a', 'b', 'c', 'd'].forEach((name, c) => {
    const f = s.noise(name, 0.25, c < 3 ? 5 : 1, 0.62);
    // (spread to fill what there is: noise keeps to its middle)
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    const k = 0.2 / Math.sqrt(sum / f.length);
    for (let i = 0; i < f.length; i++) a[i * 4 + c] = Math.max(0, Math.min(255, Math.round((0.5 + f[i] * k) * 255)));
  });
  // crowns: round heads of many sizes and heights, one over the rim of another, each with boughs that stand out of it and leaves on those
  const cells = s.cells('crowns', 1 / 12, { loose: 1, even: 1 }), boughs = s.noise('boughs', 1 / 26, 2, 0.7), leaves = s.noise('leaves', 1 / 64, 3, 0.8), h = new Float32Array(n * n), whole = 1 / 17;
  for (let i = 0; i < h.length; i++) {
    const t = Math.min(1, Math.max(0, cells.edge[i] / whole + boughs[i] * 0.6)), own = 0.62 + 0.38 * (((cells.id[i] * 53) % 101) / 100);
    h[i] = Math.max(0, Math.min(1, Math.sqrt(1 - (1 - t) * (1 - t)) * own * 0.78 + 0.24 * boughs[i] + 0.3 * leaves[i]));
  }
  for (let j = 0, i = 0; j < n; j++) for (let q = 0; q < n; q++, i++) {
    const dx = h[j * n + ((q + 1) & 255)] - h[j * n + ((q + 255) & 255)], dy = h[((j + 1) & 255) * n + q] - h[((j + 255) & 255) * n + q], g = 2.2, l = Math.sqrt(1 + g * g * (dx * dx + dy * dy));
    (b[i * 4] = 128 - (dx * g * 127) / l), (b[i * 4 + 1] = 128 - (dy * g * 127) / l), (b[i * 4 + 2] = h[i] * 255), (b[i * 4 + 3] = (cells.id[i] * 97) % 256);
  }
  return { blots: a, crowns: b };
}
/** How much of the ground a wood without leaves hides, seen from above. */
export const BARE = 0.72;

/** Laid by hand or sown in rows: a picture that must repeat as it is, where any other is shifted about so that no repeat shows. */
const IN_ROWS = new Set(['paving', 'cobbles', 'plough', 'wheat', 'paddy']);
/** Rows of four numbers that the shader reads of a surface, and the most surfaces a place may have. */
export const KIND_ROWS = 5, KINDS = 64;
/**
 * A surface as the shader reads it, but for its last row (`turnOf`): metres its picture covers, metres from its lowest height to its highest (0 here: its picture tells), how dull it is, whether its picture is there (0 here); whether it is drawn
 * from the side too, whether it may be shifted, its own number, whether it is blades that water sinks between; its colour, linear, and whether that is the model's own (`paint`), by which the picture's is then multiplied; the one it varies towards.
 */
export function kindOf(id: string, paint?: string): number[] {
  const i = surfaceInfo(id), own = lightOf(i.color), as = lightOf(paint ?? i.color), other = lightOf(i.varies), sound = i.ground?.sound;
  return [i.metres, 0, i.rough, 0, i.steep ? 1 : 0, IN_ROWS.has(id) ? 0 : 1, SURFACE_AT[id], sound === 'grass' || sound === 'crop' ? 1 : 0, as[0], as[1], as[2], paint ? 1 : 0, (other[0] * as[0]) / own[0], (other[1] * as[1]) / own[1], (other[2] * as[2]) / own[2], 0];
}
/** Between which two seasons a time of the year lies (`Lying.year`), spring 0 to winter 3, and how far it has gone from the one to the other. */
export function seasonOf(year: number): { a: number; b: number; t: number } {
  const y = year - 0.5 - Math.floor((year - 0.5) / 4) * 4, a = Math.min(3, Math.floor(y));
  return { a, b: (a + 1) % 4, t: smooth(0.22, 0.78, y - a) };
}
/** What the time of the year does to the colour of a surface: red, green and blue, 1 in summer and for what does not grow. */
export function turnOf(id: string, year: number): [number, number, number] {
  const c = surfaceInfo(id).year;
  if (!c) return [1, 1, 1];
  const { a, b, t } = seasonOf(year), from = lightOf(c[a]), to = lightOf(c[b]), own = lightOf(c[1]);
  return [0, 1, 2].map((q) => (from[q] + (to[q] - from[q]) * t) / own[q]) as [number, number, number];
}
/** What each country's woods look like from afar at a time of the year: the colour of their leaves, as `leaves` has the paint of each kind of tree, and how much hides the ground. Four numbers to each of the model's countries. */
export function woodColors(land: Pick<Land, 'model'>, year: number, leaves: ReadonlyMap<string, Paint>, out: Float32Array): void {
  const { a, b, t } = seasonOf(year);
  land.model.kinds.slice(0, KINDS).forEach((k, n) => {
    const sum = [0, 0, 0];
    let all = 0, leafy = 0;
    for (const [id, share] of k.stand.trees) {
      const p = leaves.get(id), bare = speciesOf(id).leaves;
      if (!p) continue;
      const summer = lightOf(p.turns?.[1] ?? p.color), other = p.varies ? lightOf(p.varies) : summer;
      all += share;
      for (let h = 0; h < 2; h++) {
        const q = h ? b : a, much = h ? t : 1 - t, hex = p.turns?.[q], own = hex ? lightOf(hex) : summer;
        leafy += (bare[q] ? 1 : BARE) * share * much;
        // (no two of them are of one colour: on the mean each is half way to what it may vary to)
        for (let i = 0; i < 3; i++) sum[i] += share * much * own[i] * (0.5 + (0.5 * other[i]) / Math.max(summer[i], 0.01));
      }
    }
    if (all) (out[n * 4] = sum[0] / all), (out[n * 4 + 1] = sum[1] / all), (out[n * 4 + 2] = sum[2] / all), (out[n * 4 + 3] = leafy / all);
  });
}

/** A tile that is to be drawn: of the place, or of the country round it, and whether a wood too far off for trees may be painted on it. */
export interface Seen {
  tile: Tile;
  country: boolean;
  wood: boolean;
}
/** How far past the edge the country goes on, metres: at least so many, or so many times the place. */
const PAST = 9000, TIMES = 3;
/** From where on, of the metres to which plants are drawn, the woods that stand on a tile are painted: they begin to rise there, and stand by the second. */
export const WOODS = [0.72, 0.98] as const;
/** A tile as it is to be drawn: at its finest to `near` metres, and trees drawn to `far`. */
export function seenAs(land: Land, tile: Tile, country: boolean, near: number, far: number): Seen {
  const r = tileRect(land, tile);
  return { tile, country, wood: country || near * (1 << tile.level) + ((r[2] - r[0]) / 2) * 3 > far * WOODS[0] };
}
/** All ground that is seen from a place, at the levels its distance asks for. */
export const groundSeen = (land: Land, eye: P3, near: number, far: number): Seen[] => [
  ...tilesFor(land, eye, near, true).map((t) => seenAs(land, t, false, near, far)), ...countryTiles(land, eye, near, Math.max(PAST, Math.max(land.model.size[0], land.model.size[1]) * TIMES), true).map((t) => seenAs(land, t, true, near, far)),
];

/**
 * Writes into the third number of a tile's woods how much of a wood stands round each point, 0 to 1: a grove that only one point knows of would be raised to a pointed tent, and lies low. Woods are told at every second point of a lattice of `m` by `m`;
 * at a tile's rim only the points along it are asked, which its neighbour has as well.
 */
export function massed(t: Pick<GroundTile, 'position' | 'place' | 'wood'>, m: number, x0: number, z0: number, step: number): void {
  const half = (m + 1) / 2, round = new Uint8Array(half * half), rim = (v: number): boolean => v === 0 || v === half - 1, wood = t.wood!, { place, position } = t;
  for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) {
    const a = rim(i) ? 0 : 1, b = rim(j) ? 0 : 1;
    let sum = 0;
    for (let v = j - b; v <= j + b; v++) for (let u = i - a; u <= i + a; u++) sum += place[(v * 2 * m + u * 2) * 4 + 3];
    round[j * half + i] = sum / ((1 + 2 * a) * (1 + 2 * b));
  }
  const at = (v: number): number => Math.min(m - 1, Math.max(0, v)) / 2;
  for (let k = 0; k * 4 < wood.length; k++) {
    const u = at((position[k * 3] - x0) / step), v = at((position[k * 3 + 2] - z0) / step), i = Math.min(half - 2, Math.floor(u)), j = Math.min(half - 2, Math.floor(v)), p = u - i, q = v - j, o = j * half + i;
    wood[k * 4 + 2] = (round[o] * (1 - p) + round[o + 1] * p) * (1 - q) + (round[o + half] * (1 - p) + round[o + half + 1] * p) * q;
  }
}
