// The rules by which each layer is sown: what would stand in a cell, from the lie of the land there. They look at the wild
// land alone, never at what was built, so that building takes things away and moves none.
import { isKept } from '../fields';
import { offRing, type Ring, type Solid } from '../geom';
import { plantOf, speciesOf, treeVariant, VARIANTS, type Species } from '../flora';
import { wildCover } from '../land/cover';
import { cubic } from '../land/raster';
import { bodyAt, riversAt, wildAt } from '../land/sample';
import { LAKE, NONE, SEA, type Land } from '../land/types';
import { clamp, cos, lerp, len, PI, sin, smooth, TAU } from '../maths';
import type { Shares } from '../model';
import { hash, hash2, roll2 } from '../rng';
import { ROCK_VARIANTS, rockForm, rockOf, ROCKS } from '../rocks';
import { SURFACE_IDS } from '../surface/ids';
import { bedOf, habitOf, type Bed, type Habit } from './habits';
import { countryAt, fits, groveAt, heightLeaves, LAPSE, lieOf, pointOf, rank, read, read8, shutAt, WIDTH, type Country, type Lie } from './lie';
import { Sower, type Seed } from './sow';
import { PLOT } from './types';

/** A plant of a country's list, with all that is asked of it at every place. */
interface Grower {
  id: string;
  share: number;
  species: Species;
  habit: Habit;
  /** Where its own patches lie in the noise all share. */
  off: number;
  /** How well it lives in its country's warmth and rain, by height: a number to each sixty-four metres over the lowest ground, worked out as it is asked for. */
  lives: number[];
}
interface Loose {
  id: string;
  share: number;
  bed: Bed;
  /** It is ice or snow, not stone. */
  cold: boolean;
}
interface Lists {
  trees: Grower[];
  under: Grower[];
  small: Grower[];
  /** Rock that stands alone or crops out, and blocks that lie about. */
  great: Loose[];
  blocks: Loose[];
  stones: Loose[];
  /** Country under snow: of stone there is on it only what came down from rock above. */
  white: boolean;
}
const WHITE = new Set(['snow', 'firn']), COLD = new Set(['snow', 'glacier', 'ice']), BEDDED = new Set(['sandstone', 'limestone', 'redrock', 'slate', 'chalk']);
const growers = (list: Shares): Grower[] => list.map(([id, share]) => ({ id, share, species: speciesOf(id), habit: habitOf(id), off: (hash(1, id) % 997) * 3.17, lives: [] }));
const lists = new WeakMap<Country, Lists>();
export function listsOf(c: Country): Lists {
  let l = lists.get(c);
  if (!l) {
    const s = c.kind.stand, loose = (list: Shares): Loose[] => list.filter(([id]) => ROCKS.some((r) => r.id === id)).map(([id, share]) => ({ id, share, bed: bedOf(id), cold: COLD.has(rockForm(id).of ?? '') }));
    const rocks = loose(s.rocks.of), great = (r: Loose): boolean => !!r.bed.lone || r.bed.on === 'afloat' || rockForm(r.id).size[0][1] > 5;
    lists.set(c, (l = { trees: growers(s.trees), under: growers(s.under), small: growers(s.small), great: rocks.filter(great), blocks: rocks.filter((r) => !great(r)), stones: loose(s.stones.of), white: WHITE.has(c.biome.floor[0][0]) }));
  }
  return l;
}
/** How still the water is at a place, 1 in a lake or a slow river to 0 in a quick one. */
function stillAt(land: Land, x: number, z: number): number {
  let v = 0;
  for (const r of riversAt(land, x, z)) v = Math.max(v, r.speed);
  return smooth(1.4, 0.5, v);
}
/** How high the water stands at a place of the wild land, whether the ground is over it or under; `-Infinity` away from any. A river's own banks count. */
export function waterLevel(l: Lie, x: number, z: number): number {
  const { land } = l;
  if (!l.near[pointOf(land, x, z)]) return -Infinity;
  const b = bodyAt(land, x, z);
  let level = b === NONE ? -Infinity : b === SEA ? 0 : land.lakes[b - LAKE].level;
  for (const r of riversAt(land, x, z)) if (r.far < r.width / 2 + r.bank) level = Math.max(level, r.level);
  return level;
}
/** How high a place of the wild land is over the water there, metres, under 0 in it; `Infinity` away from any. */
export function overWater(l: Lie, x: number, z: number): number {
  const level = waterLevel(l, x, z);
  return level === -Infinity ? Infinity : wildAt(l.land, x, z) - level;
}
export const heightOf = (land: Land, x: number, z: number): number => cubic(land.height, land.nx, land.nz, (x + land.model.size[0] / 2) / land.cell, (z + land.model.size[1] / 2) / land.cell);
/** A swell of noise as how much of something is there: mostly little, here and there much, 1 in the mean. */
const patchy = (l: Lie, x: number, z: number, size: number): number => {
  const u = rank(l.groves(x / size, z / size) / WIDTH);
  return 0.1 + 3.6 * u * u * u;
};

/**
 * How stones lie: in fields with clear ground between, dense in their midst; on a slope in streaks down it, as they came. As
 * how much of what there is lies here, 1 in the mean of all places.
 */
function field(l: Lie, x: number, z: number, slope: number): number {
  const u = smooth(0.6, 0.92, rank(l.groves(x / 72 + 210, z / 72) / WIDTH)), fine = smooth(0.25, 0.8, rank(l.b(x / 15, z / 15 - 70) / WIDTH));
  const lies = 0.06 + 8 * u * fine;
  if (slope < 0.22) return lies;
  // (the same noise read at three places up the slope is long the way it falls)
  const { land } = l, e = 6, gx = heightOf(land, x + e, z) - heightOf(land, x - e, z), gz = heightOf(land, x, z + e) - heightOf(land, x, z - e), k = 13 / Math.sqrt(gx * gx + gz * gz + 1e-9);
  let n = 0;
  for (let q = 0; q < 3; q++) n += l.b((x + gx * k * q) / 9 + 40, (z + gz * k * q) / 9);
  return lerp(lies, 0.08 + 5 * smooth(0.62, 0.95, rank(n / (WIDTH * 1.9))), smooth(0.22, 0.4, slope));
}
/** Where rock crops out of a slope: along its beds where the stone lies in beds, else in knots. 1 in the mean. */
function crops(l: Lie, c: Country, x: number, z: number, y: number): number {
  if (BEDDED.has(c.kind.stone)) {
    const t = y / 17 + l.a(x / 60, z / 60) * 1.6, f = Math.abs(t - Math.floor(t) - 0.5) * 2;
    return 3.4 * smooth(0.62, 0.86, f) * smooth(0.3, 0.6, rank(l.groves(x / 50 - 90, z / 50) / WIDTH)) + 0.1;
  }
  return 4 * smooth(0.6, 0.9, rank(l.groves(x / 46 - 90, z / 46) / WIDTH)) + 0.1;
}
/** What grows of a list at a place, by share, by how well it lives there, by its own patches: the one drawn, or none. `left` is what the height leaves of trees there, and `stand` how thickly they stand beside the rest of the country. */
function choose(l: Lie, c: Country, list: readonly Grower[], x: number, z: number, y: number, over: number, shade: number, roll: number, left = 1, stand = 1): Grower | null {
  const { land } = l, band = clamp(Math.floor((y - land.low) / 64), 0, 200), damp = Math.max(c.fed, read8(land, land.damp, x, z) / 255), slope = read(land, l.slope, x, z) * (c.fed ? 0.4 : 1);
  let total = 0, lost = 0, still = -1;
  for (let i = 0; i < list.length; i++) {
    const g = list[i], s = g.species, h = g.habit;
    weight[i] = 0;
    // (what keeps to the water leaves its place empty where there is none: a marsh away from its pools is no heap of logs)
    if (h.brink && (over === Infinity ? damp < 0.75 : over < h.brink[0] || over > h.brink[1] + 0.4)) {
      lost += g.share * 0.3;
      continue;
    }
    if (!h.brink && (s.under ? -over < s.under[0] || -over > s.under[1] : over < 0.25)) continue;
    // (a plant of a country's own list always stands some chance, or a list of strangers would leave it bare)
    const lives = Math.max(0.015, (g.lives[band] ??= fits(s.warmth, c.warmth - LAPSE * (land.low + band * 64 + 32), 5) * fits(s.rain, c.rain, 0.25)) * fits(s.damp, damp, 0.4)), light = h.shade > 0 ? lerp(1, shade, h.shade) : lerp(1, 1 - shade, -h.shade);
    if (slope > STEEP[Math.min(89, Math.round(s.steep))]) continue;
    // (what stands in the water itself keeps to where it is still)
    let quiet = 1;
    if (h.brink && h.brink[0] < -0.3 && over < 0.5) (quiet = still < 0 ? (still = stillAt(land, x, z)) : still), (lost += g.share * (1 - quiet));
    // (reeds go no higher up a hill than trees do: in the mires over them there is sedge)
    if (h.brink && h.brink[0] < -0.3) quiet *= left;
    if (h.wood) (quiet *= left * stand), (lost += g.share * (1 - left * stand));
    total += weight[i] = quiet * g.share * lives * lives * Math.max(light, 0.02) * (h.drift ? patchy(l, x + g.off, z - g.off, h.drift * 1.6) : 1);
  }
  if (total <= 0) return null;
  let r = roll * (total + lost), i = 0;
  if (r > total) return null;
  while (i < list.length - 1 && (r -= weight[i]) > 0) i++;
  return weight[i] > 0 ? list[i] : null;
}
const weight = new Float64Array(32);
/** The rise in a metre of ground so many degrees steep. */
const STEEP = Float64Array.from({ length: 90 }, (_, a) => {
  // (by halves from what is known exactly: the tangent of a small angle, then twice over)
  const t = (a * PI) / 180 / 16;
  let v = t + (t * t * t) / 3;
  for (let i = 0; i < 4; i++) v = v >= 1 ? 1e9 : (2 * v) / (1 - v * v);
  return v < 0 ? 1e9 : v;
});

/** The turn of the thing of a number in a plot, by the seed its layer is set down with. */
export const turnOf = (seed: number, px: number, pz: number, number: number): number => ((hash2(seed, px * 4096 + number, pz) & 0xffff) / 65536) * TAU;
/** What a thing covers of the ground at scale 1, in its own frame, and how far from its middle that goes. */
interface Print {
  rings: Ring[];
  wide: number;
}
const prints = new Map<string, Print>();
function printOf(kind: string, variant: number, solids: () => readonly Solid[]): Print {
  const id = `${kind}/${variant}`;
  let p = prints.get(id);
  if (p) return p;
  // (what stands clear of the ground covers none: a trunk may stand under an arch)
  const rings = solids().filter((s) => (s.shape === 'prism' ? s.y - s.thick : s.at[1]) < 0.8).map((s): Ring => {
    if (s.shape === 'prism') return s.outline[0][0];
    const [x, , z] = s.at, a = s.shape === 'box' ? s.yaw : 0, hx = s.shape === 'box' ? s.size[0] / 2 : s.radius, hz = s.shape === 'box' ? s.size[2] / 2 : s.radius, c = cos(a), n = sin(a);
    return ([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]] as Ring).map(([u, v]) => [x + u * c + v * n, z - u * n + v * c]);
  });
  prints.set(id, (p = { rings, wide: rings.flat().reduce((m, [x, z]) => Math.max(m, len(x, z)), 0) }));
  return p;
}
/** How far a place `(dx, dz)` from the middle of a thing is from what it covers as it lies, metres; below 0 inside. */
function offPrint(p: Print, dx: number, dz: number, turn: number, scale: number): number {
  const c = cos(turn) / scale, n = sin(turn) / scale, u = dx * c - dz * n, v = dx * n + dz * c;
  return p.rings.reduce((m, r) => Math.min(m, offRing(r, u, v)), Infinity) * scale;
}
/** What a tree stands on, as rounds of the ground in its own frame at scale 1, each its middle and its half width: its trunk, and whatever else of it comes down beside that, stems, stilts, buttresses, hanging roots. */
interface Feet {
  rounds: [number, number, number][];
  wide: number;
}
const feet = new Map<string, Feet>();
function feetOf(kind: string, variant: number): Feet {
  const id = `${kind}/${variant}`, had = feet.get(id);
  if (had) return had;
  const { trunk, solids } = plantOf(kind, variant), rounds: Feet['rounds'] = [[0, 0, trunk]];
  for (const s of solids) {
    if (s.shape === 'prism' || s.at[1] >= 0.8) continue;
    // (a buttress as many rounds as it is times as long as thick)
    const [r, long] = s.shape === 'cylinder' ? [s.radius, 0] : [Math.min(s.size[0], s.size[2]) / 2, Math.abs(s.size[0] - s.size[2])], n = Math.ceil(long / Math.max(0.1, r * 2)), a = s.shape === 'cylinder' ? 0 : s.size[0] > s.size[2] ? s.yaw : s.yaw - TAU / 4;
    for (let i = 0; i <= n; i++) {
      const t = n ? (i / n - 0.5) * long : 0, u = s.at[0] + cos(a) * t, v = s.at[2] - sin(a) * t;
      if (len(u, v) + r > trunk * 1.05) rounds.push([u, v, r]);
    }
  }
  const f = { rounds, wide: rounds.reduce((m, [u, v, r]) => Math.max(m, len(u, v) + r), 0) };
  feet.set(id, f);
  return f;
}
/** Whether any of a tree's feet is where `f` says, of a round of the ground, that it may not be. */
function treads(kind: string, variant: number, x: number, z: number, turn: number, scale: number, f: (x: number, z: number, r: number) => boolean): boolean {
  const c = cos(turn) * scale, s = sin(turn) * scale;
  return feetOf(kind, variant).rounds.some(([u, v, r]) => f(x + u * c + v * s, z - u * s + v * c, r * scale));
}

interface Rules {
  lie: Lie;
  trees: Sower;
  under: Sower;
  great: Sower;
  blocks: Sower;
  stones: Sower;
}
/** The most room a tower in the sea keeps about itself, metres: the sea goes in between two of them. */
const APART = 14;
/** How large the greatest of a form is made, beside its size. */
const LARGEST = 1.2;
/** The most room any of these rocks keeps about itself, and how far from its foot one goes as it lies, metres: from the numbers of their forms, and no larger than they need be, for all that is sown asks so far round it. */
const greatest = (list: readonly Loose[]): { room: number; reach: number } => list.reduce((m, { id, bed }) => {
  const [[, x], [, y], [, z]] = rockForm(id).size;
  return { room: Math.max(m.room, bed.on === 'sea' ? APART : roomFor(isBerg(bed) ? Math.max(x, z) * 0.75 : Math.sqrt(x * z) / 2, LARGEST)), reach: Math.max(m.reach, (len(x, z) / 2 + y * (bed.lone ? 0.06 : 0.32)) * LARGEST) };
}, { room: 0, reach: 0 });
/** A berg is wider under the water than over it, and keeps room for the longest way across it: floes may lie close, and one a little over another. */
const isBerg = (b: Bed): boolean => b.on === 'afloat' && b.lone === true;
/** The room a great rock keeps about itself, from half of what it is across. */
const roomFor = (half: number, scale: number): number => half * scale * 0.9 + 0.5;
/** No loose stone is laid deeper in the sea than this: nobody sees it. */
const UNSEEN = -24;
export const CELLS = { trees: 20, under: 40, great: 4, blocks: 16, stones: 32 } as const;
const kept = new WeakMap<Lie, Rules>();
export function rulesOf(land: Land): Rules {
  const lie = lieOf(land);
  let r = kept.get(lie);
  if (!r) kept.set(lie, (r = rules(lie)));
  return r;
}
/** More than any of these has for a crown, from its numbers alone: to grow every one of them only to know that would keep the first plot waiting. */
const widest = (lists: Grower[][]): number => {
  let w = 0.5;
  for (const l of lists) for (const { species: s } of l) w = Math.max(w, (s.height[1] * s.spread) / 2);
  return w * 1.3;
};
function rules(l: Lie): Rules {
  const { land } = l, { seed, size } = land.model, hx = size[0] / 2 - 1, hz = size[1] / 2 - 1, all = [...l.countries, l.sea].map(listsOf), out = (x: number, z: number): boolean => x < -hx || z < -hz || x > hx || z > hz;
  /** Throws a thing somewhere in its cell. */
  const thrown = (h: number, i: number, j: number, n: number, s: Seed): boolean => {
    const c = PLOT / n;
    (s.x = Math.fround((i + 0.06 + 0.88 * roll2(h, i, j)) * c)), (s.z = Math.fround((j + 0.06 + 0.88 * roll2(h + 1, i, j)) * c));
    return !out(s.x, s.z);
  };
  const sizeOf = (id: string, v: number): number => {
    const r = rockOf(id, v);
    return Math.sqrt(r.size[0] * r.size[2]) / 2;
  };

  const sg = hash(seed, 'strew/great'), most = greatest((land.model.waters.sea ? all : all.slice(0, -1)).flatMap((a) => a.great)), great: Sower = new Sower(CELLS.great, most.room, (i, j, s) => {
    if (!thrown(sg, i, j, CELLS.great, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(sg + 2, i, j)), list = listsOf(c).great, share = c.kind.stand.rocks.share;
    if (!list.length || !share) return false;
    const slope = read(land, l.slope, x, z), crowd = rank(l.groves(x / 75 - 50, z / 75) / WIDTH), water = land.model.waters.of === 'water', y = heightOf(land, x, z), { white } = listsOf(c);
    let all = 0, total = 0, juts = -1;
    for (const [, v] of c.kind.stand.rocks.of) all += v;
    for (let k = 0; k < list.length; k++) {
      const { bed, share: v } = list[k];
      let fit = 0;
      if (bed.on === 'afloat') fit = water && over < -bed.deep! ? patchy(l, x, z, 120) * 1.4 : 0;
      else if (bed.on === 'sea') fit = over < -1.5 && over > -22 && crowd > 0.68 && offCliff(l, x, z, 3, 40) && isOpenSea(l, x, z) ? 22 : 0;
      else if (over < (bed.lone ? 1.5 : 0.2)) fit = 0;
      else if (bed.on === 'top') fit = slope < 0.3 && isTop(l, x, z) ? 16 : 0;
      else if (bed.lone) fit = slope < 0.7 && crowd > 0.88 ? 7 : 0;
      // (what the ice itself is made of breaks out of it anywhere on a slope; rock only where there is rock)
      else if (bed.on === 'steep') fit = (smooth(0.28, 0.7, slope) * 3 + (crowd > 0.9 && !white ? 1.6 : 0)) * (juts < 0 ? (juts = crops(l, c, x, z, y)) : juts) * (white && !list[k].cold ? smooth(0.7, 1, slope) : 1);
      else fit = field(l, x, z, slope);
      total += weight[k] = v * fit;
    }
    if (roll2(sg + 3, i, j) * all > total * share * 1.3) return false;
    let r = roll2(sg + 4, i, j) * total, k = 0;
    while (k < list.length - 1 && (r -= weight[k]) > 0) k++;
    (s.kind = list[k].id), (s.variant = hash2(sg + 5, i, j) % ROCK_VARIANTS), (s.scale = lerp(0.7, LARGEST, roll2(sg + 6, i, j)));
    (s.room = roomFor(isBerg(list[k].bed) ? printOf(s.kind, s.variant, () => rockOf(s.kind, s.variant).solids).wide / 0.9 : sizeOf(s.kind, s.variant), s.scale)), (s.rank = s.room);
    if (list[k].bed.on === 'sea') s.room = Math.min(APART, s.room * 1.5);
    return !isKept(land, x, z, s.room);
  });

  const sb = hash(seed, 'strew/blocks'), blocks: Sower = new Sower(CELLS.blocks, 3.2, (i, j, s) => {
    if (!thrown(sb, i, j, CELLS.blocks, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(sb + 2, i, j)), { blocks: list, great: has, white } = listsOf(c), share = c.kind.stand.rocks.share;
    if (!list.length || !share || (over < -0.9 && c !== l.sea) || over < UNSEEN) return false;
    const slope = read(land, l.slope, x, z), fallen = read8(land, l.fallen, x, z) / 255, u = roll2(sb + 3, i, j);
    if (u > share * 7 + 1.2 * fallen + 0.4) return false;
    // where rock came down, in the beds of quick streams, round a crag; else in fields of it here and there
    const lies = field(l, x, z, slope), fell = smooth(0.12, 0.6, fallen) * 0.34 * (0.25 + 0.75 * lies) * smooth(1.1, 0.8, slope);
    let p = share * 0.8 * lies * smooth(1.05, 0.7, slope) * buried(l, x, z), near = 0;
    if (over < 1.2) p += share * smooth(0.05, 0.3, slope) * 1.5;
    if (has.length && u < p + fell + 0.38 && great.off(x, z, 5, 1) < 4) near = 1;
    const kind = pick(list, white, p, fell + near * 0.38, u, roll2(sb + 4, i, j));
    if (!kind || (!kind.cold && snowed(l, c, x, z) && !offCliff(l, x, z, heightOf(land, x, z) + 4, 30))) return false;
    // (the greatest roll farthest, and lie at the foot of the rest)
    const g = roll2(sb + 6, i, j);
    (s.kind = kind.id), (s.variant = hash2(sb + 5, i, j) % ROCK_VARIANTS), (s.scale = (0.26 + 0.95 * g * g * g + fallen * smooth(0.75, 0.3, slope) * 0.6 * g) * (near ? 0.75 : 1));
    (s.room = sizeOf(s.kind, s.variant) * s.scale * 0.92), (s.rank = s.room);
    return great.off(x, z, s.room, 0.9) >= s.room * 0.6 && !isKept(land, x, z, s.room);
  });

  const lies = hash(seed, 'set/rocks'), falls = hash(seed, 'set/under'), stood = hash(seed, 'set/trees');
  /** The turn of what is in a cell of a layer that is set down with that seed, `n` cells along a plot. */
  const turnIn = (set: number, n: number, i: number, j: number): number => {
    const px = Math.floor(i / n), pz = Math.floor(j / n);
    return turnOf(set, px, pz, (j - pz * n) * n + i - px * n);
  };
  /** Whether a foot so wide comes into a rock, as it lies there and not as wide as it is in the mean. */
  const inRock = (x: number, z: number, foot: number): boolean => [great, blocks].some((sower, g) => sower.some(x, z, foot + (g ? 5 : most.reach), (px, pz, q, rx, rz, kind, variant, scale) => {
    const p = printOf(kind, variant, () => rockOf(kind, variant).solids), tall = (rockOf(kind, variant).size[1] * scale) / 2;
    if (len(rx - x, rz - z) > p.wide * scale + foot + tall) return false;
    // (what lies with a slope leans out over it, by its middle)
    const e = Math.max(0.6, p.wide * scale * 0.6), much = bedOf(kind).lone ? 0.12 : 0.8, lx = ((heightOf(land, rx - e, rz) - heightOf(land, rx + e, rz)) / (2 * e)) * much, lz = ((heightOf(land, rx, rz - e) - heightOf(land, rx, rz + e)) / (2 * e)) * much, l = len(lx, 1, lz);
    return offPrint(p, x - rx - (lx / l) * tall, z - rz - (lz / l) * tall, turnOf(lies, px, pz, g ? CELLS.great * CELLS.great + q : q), scale) < foot;
  }));
  const st = hash(seed, 'strew/trees'), spread = widest(all.map((a) => a.trees)), mostTree = roomIn(spread), trees: Sower = new Sower(CELLS.trees, mostTree, (i, j, s) => {
    if (!thrown(st, i, j, CELLS.trees, s)) return false;
    const { x, z } = s, c = countryAt(l, x, z, roll2(st + 2, i, j)), list = listsOf(c).trees;
    if (!list.length || !(c.groves + c.lone > 0)) return false;
    const shut = shutAt(c, groveAt(l, x, z)), area = (PLOT / CELLS.trees) * (PLOT / CELLS.trees), lone = (1 - shut) * c.lone, u = roll2(st + 3, i, j);
    // (most of open country is settled here: no crown is less than a metre and a half)
    if (u > shut + (lone * area) / 7) return false;
    const y = heightOf(land, x, z), left = heightLeaves(l, c, x, z, y);
    if (left <= 0.02 || snowed(l, c, x, z)) return false;
    const over = overWater(l, x, z), g = choose(l, c, list, x, z, y, over, shut, roll2(st + 4, i, j));
    if (!g) return false;
    const variant = treeVariant(hash2(st + 5, i, j), roll2(st + 9, i, j) < smooth(0.35, 0.75, shut)), p = plantOf(g.id, variant), soil = read(land, land.soil, x, z), a = roll2(st + 6, i, j), b = roll2(st + 7, i, j);
    // most are grown; young ones come up at the edge of a wood and in its glades, and none grows tall where earth is thin
    const young = a < lerp(0.3, 0.13, shut), scale = (young ? lerp(0.3, 0.68, b) : lerp(0.78, 1.16, b)) * lerp(0.84, 1.05, clamp(soil / 1.3)) * lerp(0.34, 1, left), crown = p.crown * scale;
    if (u > (shut * lerp(0.35, 1, smooth(0.05, 0.4, soil)) + (lone * area * 1.25) / (PI * crown * Math.max(crown, 3.2))) * Math.sqrt(left)) return false;
    (s.kind = g.id), (s.variant = variant), (s.scale = scale), (s.room = Math.min(mostTree, lerp(crown * 1.05, roomIn(crown), shut))), (s.rank = crown + a * 0.8);
    const foot = p.trunk * scale;
    return great.off(x, z, foot, 1) >= foot * 0.5 && blocks.off(x, z, foot + 0.2, 1) >= foot * 0.6 && !isKept(land, x, z, crown * 0.45) && !treads(g.id, variant, x, z, turnIn(stood, CELLS.trees, i, j), scale, (a, b, r) => inRock(a, b, r * 0.8));
  });

  /** Whether a log as it lies would go through a trunk or a rock: they were there before it fell. */
  const thwart = (i: number, j: number, { x, z, kind, variant, scale }: Seed): boolean => {
    const turn = turnIn(falls, CELLS.under, i, j), p = printOf(kind, variant, () => plantOf(kind, variant).solids), c = cos(turn) * scale, s = sin(turn) * scale;
    // (no tree has a foot farther out than its boughs go)
    return trees.some(x, z, p.wide * scale + spread, (px, pz, q, tx, tz, of, v, k) => len(tx - x, tz - z) < p.wide * scale + feetOf(of, v).wide * k && treads(of, v, tx, tz, turnOf(stood, px, pz, q), k, (a, b, r) => offPrint(p, a - x, b - z, turn, scale) < r)) || p.rings.some((r) => r.some(([u, v], e) => {
      const [a, b] = r[(e + 1) % r.length], m = Math.max(1, Math.ceil((len(a - u, b - v) * scale) / 0.7));
      for (let q = 0; q < m; q++) {
        const du = u + ((a - u) * q) / m, dv = v + ((b - v) * q) / m;
        if (inRock(x + du * c + dv * s, z - du * s + dv * c, 0.05)) return true;
      }
      return false;
    }));
  };
  const su = hash(seed, 'strew/under'), mostUnder = widest(all.map((a) => a.under)), under: Sower = new Sower(CELLS.under, mostUnder, (i, j, s) => {
    if (!thrown(su, i, j, CELLS.under, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(su + 2, i, j)), list = listsOf(c).under, thick = c.kind.stand.thick;
    if (!list.length || !thick) return false;
    const shut = shutAt(c, groveAt(l, x, z)), y = heightOf(land, x, z), g = choose(l, c, list, x, z, y, over, Math.max(shut, c.lone), roll2(su + 3, i, j), heightLeaves(l, c, x, z, y), clamp((shut + (1 - shut) * c.lone) / Math.max(1e-6, c.groves + c.lone)));
    if (!g) return false;
    if (snowed(l, c, x, z)) return false;
    const h = g.habit, variant = hash2(su + 4, i, j) % VARIANTS, b = roll2(su + 5, i, j), scale = lerp(0.68, 1.25, b) * (h.mat ?? 1) * (c.line === Infinity || g.species.layer !== 'under' ? 1 : lerp(0.6, 1, smooth(260, -40, y - c.line))), crown = Math.max(0.12, plantOf(g.id, variant).crown * scale), cell = PLOT / CELLS.under;
    // in clumps, and the clumps in patches, unless it covers everything; thickest at the edge of a wood and in its glades; where feet are wet, a belt along the water
    const light = h.shade > 0 ? lerp(1, shut, h.shade) : lerp(1, 1 - shut, -h.shade), edge = 1 + 1.1 * 4 * shut * (1 - shut), belt = h.brink && over !== Infinity ? 2.6 : 1;
    const want = thick * light * edge * belt * (h.drift ? lerp(patchy(l, x - 90, z + 40, 38) * (0.35 + 0.65 * patchy(l, x + 60, z - 130, 11)), 1, thick) : 1), soil = read(land, land.soil, x, z);
    if (roll2(su + 6, i, j) > ((want * cell * cell * 1.2) / (PI * crown * crown)) * (over < 0 || g.species.layer !== 'under' ? 1 : lerp(0.3, 1, smooth(0.05, 0.35, soil)))) return false;
    (s.kind = g.id), (s.variant = variant), (s.scale = scale), (s.room = Math.min(mostUnder, crown * h.tight)), (s.rank = s.room);
    const foot = Math.min(0.7, crown * 0.4);
    return great.off(x, z, foot, 1) >= foot * 0.3 && blocks.off(x, z, foot, 1) >= 0 && trees.off(x, z, 0.45 + foot, 0) >= 0.45 + foot && !isKept(land, x, z, crown * 0.7) && (h.lies ? !thwart(i, j, s) : !inRock(x, z, Math.min(0.12, foot * 0.3)));
  });

  const ss = hash(seed, 'strew/stones'), stones: Sower = new Sower(CELLS.stones, 0.9, (i, j, s) => {
    if (!thrown(ss, i, j, CELLS.stones, s)) return false;
    const { x, z } = s, c0 = countryAt(l, x, z, roll2(ss + 2, i, j)), over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : c0, { stones: list, white } = listsOf(c), share = c.kind.stand.stones.share;
    if (!list.length || !share || (over < -0.7 && c !== l.sea) || over < UNSEEN) return false;
    const slope = read(land, l.slope, x, z), fallen = read8(land, l.fallen, x, z) / 255, u = roll2(ss + 3, i, j);
    if (u > share * 6 + fallen * 1.6 + 0.32) return false;
    const lies = field(l, x, z, slope);
    let p = share * 0.6 * lies * smooth(1.1, 0.8, slope) * buried(l, x, z), fell = smooth(0.1, 0.5, fallen) * 0.55 * (0.4 + 0.6 * lies) * smooth(1.15, 0.85, slope);
    if (over < 0.5) p += Math.max(share, 0.06) * smooth(0.02, 0.2, slope) * 1.8;
    if (u < p + fell + 0.3 && blocks.off(x, z, 2.2, 1) < 1.6) fell += 0.3;
    const kind = pick(list, white, p, fell, u, roll2(ss + 4, i, j));
    if (!kind || (!kind.cold && snowed(l, c, x, z) && !offCliff(l, x, z, heightOf(land, x, z) + 4, 30))) return false;
    const g = roll2(ss + 6, i, j);
    (s.kind = kind.id), (s.variant = hash2(ss + 5, i, j) % ROCK_VARIANTS), (s.scale = 0.55 + 0.9 * g * g), (s.room = sizeOf(s.kind, s.variant) * s.scale), (s.rank = s.room);
    // (a heap of rubble is longer than it is wide, and no trunk comes up through it)
    const heap = s.room * 1.3 + 0.3;
    return blocks.off(x, z, s.room, 1) >= 0 && !isKept(land, x, z, 0.4) && (s.room < 0.5 || (trees.off(x, z, heap, 0) >= heap && !trees.some(x, z, heap + 3, (_px, _pz, _q, tx, tz, of, v, k) => len(tx - x, tz - z) < s.room + plantOf(of, v).trunk * k)));
  });
  return { lie: l, trees, under, great, blocks, stones };
}
/** Whether snow or ice lies there the year round. */
function snowed(l: Lie, c: Country, x: number, z: number): boolean {
  if (l.icy && read(l.land, l.land.ice, x, z) > 0.3) return true;
  if (c.warmth - LAPSE * l.land.high > -3) return false;
  if (c.warmth - LAPSE * heightOf(l.land, x, z) > -3) return false;
  let s = 0;
  const { ids, shares } = wildCover(l.land, x, z, 1);
  for (let q = 0; q < ids.length; q++) if (WHITE.has(SURFACE_IDS[ids[q]])) s += shares[q];
  return s > 0.6;
}
/** How much of what lies on the rock shows where so much sand or earth lies over it. */
const buried = (l: Lie, x: number, z: number): number => smooth(2.6, 1.1, read(l.land, l.land.soil, x, z));
/** The form of loose rock in a cell, by share, or none: `p` is how likely one lies there of itself and `fell` how likely one came down there. On snow no stone lies of itself, and only stone comes down. */
function pick(list: readonly Loose[], white: boolean, p: number, fell: number, u: number, roll: number): Loose | null {
  const own = u < p;
  if (!own && u > p + fell) return null;
  const may = (q: Loose): boolean => !white || q.cold === own;
  let total = 0;
  for (const q of list) if (may(q)) total += q.share;
  let r = roll * total;
  for (const q of list) if (may(q) && (r -= q.share) <= 0) return q;
  return null;
}
/** The room a tree takes in a shut wood: narrow crowns touch, wide ones grow through one another. */
const roomIn = (crown: number): number => Math.min(crown * 0.8, 1.2 + crown * 0.36);
/** Whether a place is the top of a hill: lower ground a little way off on every side. */
function isTop(l: Lie, x: number, z: number): boolean {
  const y = heightOf(l.land, x, z);
  for (let q = 0; q < 8; q++) if (heightOf(l.land, x + WAYS[q][0] * 70, z + WAYS[q][1] * 70) > y - 4) return false;
  return true;
}
/** Whether waves come in from far off: over a quarter of all that lies round a place there is nothing but sea for four hundred metres. In the arm of a fjord there is not. */
function isOpenSea(l: Lie, x: number, z: number): boolean {
  let run = 0;
  for (let q = 0; q < 10; q++) {
    const [a, b] = WAYS[q & 7];
    let r = 80;
    while (r <= 400 && bodyAt(l.land, x + a * r, z + b * r) === SEA && heightOf(l.land, x + a * r, z + b * r) < 0) r += 80;
    run = r > 400 ? run + 1 : 0;
    if (run === 3) return true;
  }
  return false;
}
/** Whether a face of rock that stands above a height is near: so far off, or twice that. */
function offCliff(l: Lie, x: number, z: number, y: number, far: number): boolean {
  for (let q = 0; q < 16; q++) {
    const r = q < 8 ? far : far * 2, a = WAYS[q & 7][0] * r + x, b = WAYS[q & 7][1] * r + z;
    if (read(l.land, l.slope, a, b) > 0.9 && heightOf(l.land, a, b) > y) return true;
  }
  return false;
}
const WAYS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
