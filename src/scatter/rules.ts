// The rules by which each layer is sown: what would stand in a cell, from the lie of the land there. They look at the wild
// land alone, never at what was built, so that building takes things away and moves none.
import { isKept } from '../fields';
import { plantOf, speciesOf, VARIANTS, type Species } from '../flora';
import { cubic } from '../land/raster';
import { bodyAt, riversAt, wildAt } from '../land/sample';
import { LAKE, NONE, SEA, type Land } from '../land/types';
import { clamp, lerp, PI, smooth } from '../maths';
import type { Shares } from '../model';
import { hash, hash2, roll2 } from '../rng';
import { ROCK_VARIANTS, rockForm, rockOf, ROCKS } from '../rocks';
import { bedOf, habitOf, type Bed, type Habit } from './habits';
import { countryAt, fits, groveAt, heightLeaves, LAPSE, lieOf, pointOf, rank, read, shutAt, WIDTH, type Country, type Lie } from './lie';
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
}
interface Lists {
  trees: Grower[];
  under: Grower[];
  small: Grower[];
  /** Rock that stands alone or crops out, and blocks that lie about. */
  great: Loose[];
  blocks: Loose[];
  stones: Loose[];
}
const growers = (list: Shares): Grower[] => list.map(([id, share]) => ({ id, share, species: speciesOf(id), habit: habitOf(id), off: (hash(1, id) % 997) * 3.17, lives: [] }));
const lists = new WeakMap<Country, Lists>();
export function listsOf(c: Country): Lists {
  let l = lists.get(c);
  if (!l) {
    const s = c.kind.stand, loose = (list: Shares): Loose[] => list.filter(([id]) => ROCKS.some((r) => r.id === id)).map(([id, share]) => ({ id, share, bed: bedOf(id) }));
    const rocks = loose(s.rocks.of), great = (r: Loose): boolean => !!r.bed.lone || r.bed.on === 'afloat' || rockForm(r.id).size[0][1] > 5;
    lists.set(c, (l = { trees: growers(s.trees), under: growers(s.under), small: growers(s.small), great: rocks.filter(great), blocks: rocks.filter((r) => !great(r)), stones: loose(s.stones.of) }));
  }
  return l;
}
/** How high a place of the wild land is over the water there, metres, under 0 in it; `Infinity` away from any. A river's own banks count. */
export function overWater(l: Lie, x: number, z: number): number {
  const { land } = l;
  if (!l.near[pointOf(land, x, z)]) return Infinity;
  const b = bodyAt(land, x, z);
  let level = b === NONE ? -Infinity : b === SEA ? 0 : land.lakes[b - LAKE].level;
  for (const r of riversAt(land, x, z)) if (r.far < r.width / 2 + r.bank) level = Math.max(level, r.level);
  return level === -Infinity ? Infinity : wildAt(land, x, z) - level;
}
export const heightOf = (land: Land, x: number, z: number): number => cubic(land.height, land.nx, land.nz, (x + land.model.size[0] / 2) / land.cell, (z + land.model.size[1] / 2) / land.cell);
/** A swell of noise as how much of something is there: mostly little, here and there much, 1 in the mean. */
const patchy = (l: Lie, x: number, z: number, size: number): number => {
  const u = rank(l.groves(x / size, z / size) / WIDTH);
  return 0.1 + 3.6 * u * u * u;
};

/** What grows of a list at a place, by share, by how well it lives there, by its own patches: the one drawn, or none. */
function choose(l: Lie, c: Country, list: readonly Grower[], x: number, z: number, y: number, over: number, shade: number, roll: number): Grower | null {
  const { land } = l, band = clamp(Math.floor((y - land.low) / 64), 0, 200), damp = read(land, land.damp, x, z) / 255, slope = read(land, l.slope, x, z);
  let total = 0, lost = 0;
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
    total += weight[i] = g.share * lives * lives * Math.max(light, 0.02) * (h.drift ? patchy(l, x + g.off, z - g.off, h.drift * 1.6) : 1);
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

interface Rules {
  lie: Lie;
  trees: Sower;
  under: Sower;
  great: Sower;
  blocks: Sower;
  stones: Sower;
}
export const CELLS = { trees: 20, under: 32, great: 4, blocks: 16, stones: 32 } as const;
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

  const sg = hash(seed, 'strew/great'), great: Sower = new Sower(CELLS.great, 14, (i, j, s) => {
    if (!thrown(sg, i, j, CELLS.great, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(sg + 2, i, j)), list = listsOf(c).great, share = c.kind.stand.rocks.share;
    if (!list.length || !share) return false;
    const slope = read(land, l.slope, x, z), fallen = read(land, l.fallen, x, z) / 255, crowd = rank(l.groves(x / 75 - 50, z / 75) / WIDTH);
    let all = 0, total = 0;
    for (const [, v] of c.kind.stand.rocks.of) all += v;
    for (let k = 0; k < list.length; k++) {
      const { bed, share: v } = list[k];
      let fit = 0;
      if (bed.on === 'afloat') fit = over < -bed.deep! ? patchy(l, x, z, 120) * 1.4 : 0;
      else if (bed.on === 'sea') fit = over < -1.5 && over > -22 && offCliff(l, x, z) ? 9 : 0;
      else if (over < (bed.lone ? 1.5 : 0.2)) fit = 0;
      else if (bed.on === 'top') fit = slope < 0.3 && isTop(l, x, z) ? 16 : 0;
      else if (bed.lone) fit = slope < 0.7 && crowd > 0.88 ? 7 : 0;
      else fit = bed.on === 'steep' ? smooth(0.28, 0.7, slope) * 3 + (crowd > 0.9 ? 1.2 : 0) + fallen : 1;
      total += weight[k] = v * fit;
    }
    if (roll2(sg + 3, i, j) * all > total * share * 1.3) return false;
    let r = roll2(sg + 4, i, j) * total, k = 0;
    while (k < list.length - 1 && (r -= weight[k]) > 0) k++;
    (s.kind = list[k].id), (s.variant = hash2(sg + 5, i, j) % ROCK_VARIANTS), (s.scale = lerp(0.7, 1.2, roll2(sg + 6, i, j)));
    (s.room = sizeOf(s.kind, s.variant) * s.scale * 0.9 + 0.5), (s.rank = s.room);
    return !isKept(land, x, z, s.room);
  });

  const sb = hash(seed, 'strew/blocks'), blocks: Sower = new Sower(CELLS.blocks, 3.2, (i, j, s) => {
    if (!thrown(sb, i, j, CELLS.blocks, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(sb + 2, i, j)), list = listsOf(c).blocks, share = c.kind.stand.rocks.share;
    if (!list.length || !share || (over < -0.9 && c !== l.sea)) return false;
    const slope = read(land, l.slope, x, z), fallen = read(land, l.fallen, x, z) / 255;
    // where rock came down, in the beds of quick streams, round a crag; else in fields of it here and there
    let p = share * 0.8 * patchy(l, x + 210, z, 44) * smooth(1.05, 0.7, slope) + smooth(0.15, 0.7, fallen) * 0.42 * smooth(1.1, 0.8, slope), near = 0;
    if (over < 1.2) p += share * smooth(0.05, 0.3, slope) * 1.5;
    const u = roll2(sb + 3, i, j);
    if (u > p + 0.4 && !listsOf(c).great.length) return false;
    if (listsOf(c).great.length && great.off(x, z, 5, 1) < 4) (p += 0.38), (near = 1);
    if (u > p) return false;
    let r = roll2(sb + 4, i, j), k = 0, total = 0;
    for (const q of list) total += q.share;
    r *= total;
    while (k < list.length - 1 && (r -= list[k].share) > 0) k++;
    const g = roll2(sb + 6, i, j);
    (s.kind = list[k].id), (s.variant = hash2(sb + 5, i, j) % ROCK_VARIANTS), (s.scale = (0.26 + 0.95 * g * g * g + fallen * 0.25 * g) * (near ? 0.75 : 1));
    (s.room = sizeOf(s.kind, s.variant) * s.scale * 0.92), (s.rank = s.room);
    return great.off(x, z, s.room, 0.9) >= s.room * 0.6 && !isKept(land, x, z, s.room);
  });

  const st = hash(seed, 'strew/trees'), mostTree = roomIn(widest(all.map((a) => a.trees))), trees: Sower = new Sower(CELLS.trees, mostTree, (i, j, s) => {
    if (!thrown(st, i, j, CELLS.trees, s)) return false;
    const { x, z } = s, c = countryAt(l, x, z, roll2(st + 2, i, j)), list = listsOf(c).trees;
    if (!list.length || !(c.groves + c.lone > 0)) return false;
    const shut = shutAt(c, groveAt(l, x, z)), area = (PLOT / CELLS.trees) * (PLOT / CELLS.trees), lone = (1 - shut) * c.lone, u = roll2(st + 3, i, j);
    // (most of open country is settled here: no crown is less than a metre and a half)
    if (u > shut + (lone * area) / 7) return false;
    const y = heightOf(land, x, z), left = heightLeaves(l, c, x, z, y);
    if (left <= 0.02) return false;
    const over = overWater(l, x, z), g = choose(l, c, list, x, z, y, over, shut, roll2(st + 4, i, j));
    if (!g) return false;
    const variant = hash2(st + 5, i, j) % VARIANTS, p = plantOf(g.id, variant), soil = read(land, land.soil, x, z), a = roll2(st + 6, i, j), b = roll2(st + 7, i, j);
    // most are grown; young ones come up at the edge of a wood and in its glades, and none grows tall where earth is thin
    const young = a < lerp(0.3, 0.13, shut), scale = (young ? lerp(0.3, 0.68, b) : lerp(0.78, 1.16, b)) * lerp(0.84, 1.05, clamp(soil / 1.3)) * lerp(0.34, 1, left), crown = p.crown * scale;
    if (u > (shut * lerp(0.35, 1, smooth(0.05, 0.4, soil)) + (lone * area * 1.25) / (PI * crown * Math.max(crown, 3.2))) * Math.sqrt(left)) return false;
    (s.kind = g.id), (s.variant = variant), (s.scale = scale), (s.room = Math.min(mostTree, lerp(crown * 1.05, roomIn(crown), shut))), (s.rank = crown + a * 0.8);
    const foot = p.trunk * scale;
    return great.off(x, z, foot, 1) >= foot * 0.5 && blocks.off(x, z, foot + 0.2, 1) >= foot * 0.6 && !isKept(land, x, z, crown * 0.45);
  });

  const su = hash(seed, 'strew/under'), mostUnder = widest(all.map((a) => a.under)), under: Sower = new Sower(CELLS.under, mostUnder, (i, j, s) => {
    if (!thrown(su, i, j, CELLS.under, s)) return false;
    const { x, z } = s, over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : countryAt(l, x, z, roll2(su + 2, i, j)), list = listsOf(c).under, thick = c.kind.stand.thick;
    if (!list.length || !thick) return false;
    const shut = shutAt(c, groveAt(l, x, z)), y = heightOf(land, x, z), g = choose(l, c, list, x, z, y, over, Math.max(shut, c.lone), roll2(su + 3, i, j));
    if (!g) return false;
    const h = g.habit, variant = hash2(su + 4, i, j) % VARIANTS, b = roll2(su + 5, i, j), scale = lerp(0.68, 1.25, b) * (c.line === Infinity || g.species.layer !== 'under' ? 1 : lerp(0.6, 1, smooth(260, -40, y - c.line))), crown = Math.max(0.12, plantOf(g.id, variant).crown * scale), cell = PLOT / CELLS.under;
    // in clumps, and the clumps in patches, unless it covers everything; thickest at the edge of a wood and in its glades; where feet are wet, a belt along the water
    const light = h.shade > 0 ? lerp(1, shut, h.shade) : lerp(1, 1 - shut, -h.shade), edge = 1 + 1.1 * 4 * shut * (1 - shut), belt = h.brink && over !== Infinity ? 2.6 : 1;
    const want = thick * light * edge * belt * (h.drift ? lerp(patchy(l, x - 90, z + 40, 38) * (0.35 + 0.65 * patchy(l, x + 60, z - 130, 11)), 1, thick) : 1), soil = read(land, land.soil, x, z);
    if (roll2(su + 6, i, j) > ((want * cell * cell * 1.2) / (PI * crown * crown)) * (over < 0 || g.species.layer !== 'under' ? 1 : lerp(0.3, 1, smooth(0.05, 0.35, soil)))) return false;
    (s.kind = g.id), (s.variant = variant), (s.scale = scale), (s.room = Math.min(mostUnder, crown * h.tight)), (s.rank = s.room);
    const foot = Math.min(0.7, crown * 0.4);
    return great.off(x, z, foot, 1) >= foot * 0.3 && blocks.off(x, z, foot, 1) >= 0 && trees.off(x, z, 0.45 + foot, 0) >= 0.45 + foot && !isKept(land, x, z, crown * 0.7);
  });

  const ss = hash(seed, 'strew/stones'), stones: Sower = new Sower(CELLS.stones, 0.9, (i, j, s) => {
    if (!thrown(ss, i, j, CELLS.stones, s)) return false;
    const { x, z } = s, c0 = countryAt(l, x, z, roll2(ss + 2, i, j)), over = overWater(l, x, z), c = over < -1.3 && bodyAt(land, x, z) === SEA ? l.sea : c0, list = listsOf(c).stones, share = c.kind.stand.stones.share;
    if (!list.length || !share || (over < -0.7 && c !== l.sea)) return false;
    const slope = read(land, l.slope, x, z), fallen = read(land, l.fallen, x, z) / 255, u = roll2(ss + 3, i, j);
    let p = share * 0.6 * patchy(l, x + 210, z, 44) * smooth(1.1, 0.8, slope) + smooth(0.12, 0.6, fallen) * 0.6 * smooth(1.15, 0.85, slope);
    if (over < 0.5) p += Math.max(share, 0.06) * smooth(0.02, 0.2, slope) * 1.8;
    if (u > p + 0.32) return false;
    if (blocks.off(x, z, 2.2, 1) < 1.6) p += 0.3;
    if (u > p) return false;
    let r = roll2(ss + 4, i, j), k = 0, total = 0;
    for (const q of list) total += q.share;
    r *= total;
    while (k < list.length - 1 && (r -= list[k].share) > 0) k++;
    const g = roll2(ss + 6, i, j);
    (s.kind = list[k].id), (s.variant = hash2(ss + 5, i, j) % ROCK_VARIANTS), (s.scale = 0.55 + 0.9 * g * g), (s.room = sizeOf(s.kind, s.variant) * s.scale), (s.rank = s.room);
    return blocks.off(x, z, s.room, 1) >= 0 && !isKept(land, x, z, 0.4);
  });
  return { lie: l, trees, under, great, blocks, stones };
}
/** The room a tree takes in a shut wood: narrow crowns touch, wide ones grow through one another. */
const roomIn = (crown: number): number => Math.min(crown * 0.8, 1.2 + crown * 0.36);
/** Whether a place is the top of a hill: lower ground a little way off on every side. */
function isTop(l: Lie, x: number, z: number): boolean {
  const y = heightOf(l.land, x, z);
  for (let q = 0; q < 8; q++) if (heightOf(l.land, x + WAYS[q][0] * 70, z + WAYS[q][1] * 70) > y - 4) return false;
  return true;
}
/** Whether a cliff stands within eighty metres. */
function offCliff(l: Lie, x: number, z: number): boolean {
  for (let q = 0; q < 16; q++) {
    const r = q < 8 ? 40 : 80, a = WAYS[q & 7][0] * r + x, b = WAYS[q & 7][1] * r + z;
    if (read(l.land, l.slope, a, b) > 0.9 && heightOf(l.land, a, b) > 3) return true;
  }
  return false;
}
const WAYS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
