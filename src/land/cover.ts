// What lies on the ground at a place: which surfaces, and how much of each. A country's floor lies in patches of several
// sizes, by damp and by shade; over it come bare rock where it is steep, scree under that, what water leaves at its edge,
// ice, the fields, and last what was built.
import { alongLine, offRing } from '../geom';
import { boundsNear, cropOf, fieldAt, stepEdge, within, type Field } from '../fields';
import { clamp, smooth } from '../maths';
import { countriesAt, groveAt, heightLeaves, LAPSE, lead, lieOf, pointOf, read, read8, shutAt, WIDTH, type Country, type Lie } from '../scatter/lie';
import { offMPoly, partsAt, type Part } from '../scatter/works';
import { snowAt } from '../sky/lying';
import type { Now } from '../sky/types';
import { looseOf, SURFACE_AT, SURFACE_IDS } from '../surface/ids';
import { cubic } from './raster';
import { bodyAt, heightAt, iceAt, ledgeAt, riversAt } from './sample';
import { LAKE, NONE, SEA, type Land } from './types';

/** Shares of surfaces, by their place in `SURFACE_IDS`, adding to 1: four at the most, the greatest first. Gone through, it gives pairs of surface and share. */
export class Cover implements Iterable<[number, number]> {
  readonly ids: readonly number[];
  readonly shares: readonly number[];
  constructor(ids: readonly number[], shares: readonly number[]) {
    (this.ids = ids), (this.shares = shares);
  }
  get size(): number {
    return this.ids.length;
  }
  get(id: number): number | undefined {
    const i = this.ids.indexOf(id);
    return i < 0 ? undefined : this.shares[i];
  }
  *[Symbol.iterator](): Generator<[number, number]> {
    for (let i = 0; i < this.ids.length; i++) yield [this.ids[i], this.shares[i]];
  }
}
export interface CoverOptions {
  /** Metres the answer stands for: a path half a metre wide is half of a metre's worth of ground, and is never missed or doubled by a coarse lattice. */
  wide?: number;
  /** With the snow, the wet and the ice of a moment. */
  now?: Now;
  /** The height of the ground there, where whoever asks has it already: it saves asking twice. */
  y?: number;
}

// The layers are laid one over another on a table that is used again for every place, so that none is made for each.
const amount = new Float64Array(SURFACE_IDS.length), used = new Uint8Array(SURFACE_IDS.length);
let many = 0;
const add = (id: number, share: number): void => {
  for (let i = 0; i < many; i++) if (used[i] === id) return void (amount[id] += share);
  (used[many++] = id), (amount[id] = share);
};
/** Lays a surface over what is there, hiding so much of it. */
const over = (id: number, share: number): void => {
  if (share <= 0.004) return;
  const left = share >= 0.996 ? 0 : 1 - share;
  for (let i = 0; i < many; i++) amount[used[i]] *= left;
  add(id, left ? share : 1);
};
function done(): Cover {
  const ids: number[] = [], shares: number[] = [];
  let total = 0;
  for (let n = 0; n < 4; n++) {
    let best = -1, most = 0.02;
    for (let i = 0; i < many; i++) if (amount[used[i]] > most) (most = amount[used[i]]), (best = used[i]);
    if (best < 0) break;
    ids.push(best), shares.push(most), (total += most), (amount[best] = 0);
  }
  for (let i = 0; i < shares.length; i++) shares[i] /= total;
  return new Cover(ids, shares);
}

const S = SURFACE_AT;
/** How each surface takes its place in a floor: what it makes of damp ground, of shade and of deep earth, in widths of noise, and how softly it goes over into another. */
const LIKES: Record<string, [damp: number, shade: number, deep: number, soft: number]> = {
  grass: [1.2, -1.3, 0.6, 0.55], meadow: [1, -1.6, 1, 0.5], drygrass: [-1, -0.7, 0.4, 0.6], litter: [0, 1.5, 0.3, 0.5], needles: [-0.3, 1.5, 0, 0.5], moss: [1.6, 0.8, 0, 0.4], heath: [1, -0.6, 0, 0.45], lichen: [0, 0, -0.8, 0.5], jungle: [0.2, 1, 0, 0.5], dirt: [-0.3, 0.4, 0, 0.35], redearth: [-0.4, -0.2, 0, 0.45], mud: [3, 0, 0.6, 0.3], peat: [2.2, 0, 1, 0.35],
  gravel: [-0.8, -0.2, -2.4, 0.3], scree: [-0.4, 0, -2, 0.25], cracked: [-0.8, 0, 0.4, 0.3], pebbles: [0.3, 0, -0.6, 0.25], sand: [0, 0, 0.6, 0.6], dune: [0, 0, 4.6, 0.3], ash: [-0.3, 0, 0, 0.6], snow: [0, 0, 0.8, 0.5], firn: [0, 0, 0, 0.5],
};
const PLAIN: [number, number, number, number] = [0, 0, 0, 0.4];
/** One surface of a floor: how far ahead its share puts it, which mixture of the three noises is its own, and what it likes. */
interface Laid {
  id: number;
  ahead: number;
  a: number;
  b: number;
  c: number;
  damp: number;
  shade: number;
  deep: number;
  soft: number;
}
const MIXTURES = [[0.75, 0.5, 0.2], [-0.6, 0.6, -0.28], [0.15, -0.8, 0.34], [0.5, 0.25, -0.5], [-0.8, -0.35, 0.2]];
interface Floor {
  of: Laid[];
  stone: number;
  /** What its rock comes apart into: of its own colour. */
  gravel: number;
  pebbles: number;
  scree: number;
  /** It is dust, sand or cinders to begin with, however little of it lies there. */
  loose: boolean;
  /** What lies under its trees, if nothing of its floor does. */
  shade: number;
}
/** A loose surface as the country has it: stones are of the rock they broke from, and so is the earth of a country too dry to make its own. */
const ownOf = (id: string, c: Country): string => (id === 'gravel' || id === 'pebbles' || id === 'scree' ? looseOf(id, c.kind.stone) : id === 'dirt' && c.kind.stone === 'redrock' && c.rain < 0.3 ? 'redearth' : id);
const floors = new WeakMap<Country, Floor>(), beds = new Set(['sandstone', 'limestone', 'redrock', 'slate', 'chalk']);
function floorOf(c: Country): Floor {
  let f = floors.get(c);
  if (!f) {
    const total = c.biome.floor.reduce((s, [, v]) => s + v, 0);
    f = {
      of: c.biome.floor.map(([id, v], i) => {
        const [a, b, d] = MIXTURES[i % MIXTURES.length], l = Math.sqrt(a * a + b * b + d * d) * WIDTH, [damp, shade, deep, soft] = LIKES[id] ?? PLAIN;
        return { id: S[ownOf(id, c)], ahead: lead(v / total), a: a / l, b: b / l, c: d / l, damp, shade, deep, soft };
      }),
      stone: S[c.kind.stone] ?? S.granite, gravel: S[ownOf('gravel', c)], pebbles: S[ownOf('pebbles', c)], scree: S[ownOf('scree', c)], loose: ['regolith', 'dune', 'sand', 'blacksand', 'lava', 'salt', 'snow'].includes(c.biome.floor[0][0]), shade: c.biome.shade ? S[c.biome.shade] : -1,
    };
    floors.set(c, f);
  }
  return f;
}
/** What the shores of a land are of. */
const shores = new WeakMap<Lie, number>();
const sandOf = (l: Lie): number => {
  let s = shores.get(l);
  if (s === undefined) shores.set(l, (s = l.countries.some((c) => c.biome.id === 'palmshore' || c.biome.id === 'reef') ? S.coral : l.countries.some((c) => c.biome.id === 'volcanic') ? S.blacksand : S.sand));
  return s;
};

export function coverAt(land: Land, x: number, z: number, o: CoverOptions = {}): Cover {
  wild(land, x, z, o.wide ?? 0.5, o.y);
  works(land, x, z, o.wide ?? 0.5);
  if (o.now && o.now.lying.snow > 0) {
    // (thin snow lies in patches, and what is under it shows through)
    const deep = snowAt(land, x, z, o.now) * (land.model.waters.of === 'lava' ? cool(land, x, z, o.y) : 1);
    if (deep > 0) over(S.snow, smooth(0.005, 0.1, deep * (1 + lieOf(land).b(x / 9.7, z / 9.7) * 0.9)));
  }
  return done();
}
/** What the heat of lava leaves of snow: nothing at its edge, all of it some metres up. */
function cool(land: Land, x: number, z: number, y0?: number): number {
  const b = bodyAt(land, x, z);
  return b === NONE ? 1 : smooth(2, 9, (y0 ?? heightAt(land, x, z)) - (b === SEA ? 0 : land.lakes[b - LAKE].level) + lieOf(land).b(x / 9.7, z / 9.7) * 1.6);
}
/** The same without anything that was built: what a rule that sees to works itself goes by. */
export function wildCover(land: Land, x: number, z: number, wide: number): Cover {
  wild(land, x, z, wide);
  return done();
}

function wild(land: Land, x: number, z: number, wide: number, y0?: number): void {
  const l = lieOf(land), here = countriesAt(l, x, z);
  many = 0;
  // the three noises everything here is broken up by; what is finer than the ground asked about is evened out
  const fine = 1 / (1 + (wide / 4) * (wide / 4)), mid = 1 / (1 + (wide / 14) * (wide / 14)), a = l.a(x / 33, z / 33), b = l.b(x / 9.7, z / 9.7) * mid, c = l.c(x / 3.1, z / 3.1) * fine, grove = groveAt(l, x, z);
  const { nx, nz } = land, u = clamp((x + land.model.size[0] / 2) / land.cell, 0, nx - 1), v = clamp((z + land.model.size[1] / 2) / land.cell, 0, nz - 1), damp = read8(land, land.damp, x, z) / 255, soil = read(land, land.soil, x, z), slope = read(land, l.slope, x, z), deep = smooth(0.1, 1.1, soil) - 0.5, y = cubic(land.height, nx, nz, u, v);
  let main = l.countries[here.at[0]], most = 0, stone = 0;
  for (let m = 0; m < here.n; m++) {
    const k = l.countries[here.at[m]], f = floorOf(k), share = here.share[m], shade = Math.max(shutAt(k, grove), k.lone * 1.4) * (k.line === Infinity ? 1 : heightLeaves(l, k, x, z, y));
    if (share > most) (most = share), (main = k), (stone = f.stone);
    if (share < 0.02) continue;
    // each surface stands so high here; the highest lies on top, and those close under it show through
    let best = -1e9, soft = 0;
    for (let i = 0; i < f.of.length; i++) {
      const s = f.of[i], h = (score[i] = s.ahead + s.a * a + s.b * b + s.c * c + s.damp * (damp - 0.55) + s.shade * (shade - 0.5) + s.deep * deep);
      if (h > best) (best = h), (soft = s.soft);
    }
    let sum = 0;
    for (let i = 0; i < f.of.length; i++) sum += score[i] = smooth((soft + f.of[i].soft) * (1.5 + wide * 0.08), 0, best - score[i]);
    for (let i = 0; i < f.of.length; i++) if (score[i] > 0) add(f.of[i].id, (score[i] / sum) * share);
    if (f.shade >= 0 && shade > 0.4) over(f.shade, smooth(0.45, 0.8, shade + b * 0.5) * 0.85 * share);
  }
  const rough = b * 0.55 + c * 0.45, cold = main.warmth - LAPSE * y, own = floorOf(main);
  // bare rock where earth will not lie: sooner where there is little of it, and in ledges where the rock is in beds
  // where the earth is all but gone the rock under it shows, broken small
  if (soil < 0.3 && !own.loose) over(own.gravel, smooth(0.3, 0.03, soil + rough * 0.3) * 0.62);
  const thick = clamp(soil / 1.2), lo = 0.62 + 0.28 * thick;
  let rock = 0;
  if (slope > lo * 0.6) {
    rock = smooth(lo * 0.8, lo * 1.45, slope + rough * 0.42);
    if (rock > 0) {
      if (beds.has(main.kind.stone)) {
        // (earth keeps to the ledges that the rock is cut in, and leaves the walls between them)
        rock = clamp(rock + (0.8 - 1.6 * ledgeAt(land, x, z)) * 0.45 * rock * (2 - rock));
        // (stone that lies in no beds has its ledges where it cracked: here and there, and few where it is all but upright)
      } else rock *= 1 - 0.75 * smooth(0.2, 0.55, b * 0.8 - a * 0.5 + c * 0.3) * smooth(2.3, 1, slope);
    }
  }
  const fallen = read8(land, l.fallen, x, z) / 255;
  if (fallen > 0.05) over(own.scree, smooth(0.25, 0.62, fallen * smooth(0.1, 0.34, slope) + rough * 0.4) * (1 - rock * 0.6));
  if (slope > 0.5 && rock < 0.95) over(cold < -4 || main.rain < 0.2 ? own.gravel : S.dirt, smooth(0.62, 1.05, slope + rough * 0.5 - thick * 0.1) * 0.55);
  if (rock > 0) {
    over(stone, rock);
    // moss on the side the sun does not reach, where it is damp
    if (damp > 0.45 && cold > -6 && cold < 22) {
      const shut = 1 - read8(land, land.open, x, z) / 255, north = (cubic(land.height, nx, nz, u, v + 0.6) - cubic(land.height, nx, nz, u, v - 0.6)) / (1.2 * land.cell) * (land.model.climate.latitude < 0 ? -1 : 1);
      over(S.moss, smooth(0.5, 1.15, damp * 0.75 + shut * 0.7 + clamp(north) * 0.3 + rough * 0.7) * 0.55);
    }
  }
  // (where works cut it, what they left)
  const lies = read(land, land.ice, x, z), ice = lies > 0.02 && land.laid.length && Math.abs(x) < land.model.size[0] / 2 && Math.abs(z) < land.model.size[1] / 2 ? Math.min(lies, iceAt(land, x, z)) : lies;
  if (ice > 0.02) glacier(ice, cold, slope, rough, own.gravel);
  else if (cold + land.model.climate.swing < 4.5 && main.biome.only !== 'asked' && land.model.waters.of !== 'lava') {
    // (where little falls the wind keeps the backs bare, and what lies lies in the hollows)
    const dry = Math.max(0, 0.6 - main.rain);
    // (it holds on ledges and on what is no steeper than a roof, and leaves the walls bare)
    over(rough > 0.12 ? S.firn : S.snow, smooth(4.9, 2.4, cold + land.model.climate.swing + rough * 3 + dry * (9 + 18 * a)) * smooth(1.75, 0.95, slope + rough * 0.6 - ledgeAt(land, x, z) * 0.45));
  }
  if (ice < 1 && l.near[pointOf(land, x, z)]) water(land, l, x, z, wide, y0, slope, rough, a, main, rock, u, v);
  if (land.model.use) fields(land, x, z, wide, rough);
}
const score = new Float64Array(12);

/** Bare ice low down, where summer takes the snow off it; old snow above; stones at its edge. */
function glacier(ice: number, cold: number, slope: number, rough: number, gravel: number): void {
  over(gravel, smooth(0.02, 0.5, ice));
  over(S.glacier, smooth(0.3, 2.2, ice + rough * 2));
  over(S.firn, smooth(-2, -5.5, cold + rough * 3) * smooth(1, 3, ice) * smooth(1.1, 0.6, slope));
  over(S.snow, smooth(-5, -9, cold + rough * 4) * smooth(1.5, 4, ice) * smooth(0.9, 0.5, slope));
}
/** What lies at the edge of water and under it. */
function water(land: Land, l: Lie, x: number, z: number, wide: number, y0: number | undefined, slope: number, rough: number, a: number, main: Country, rock: number, u: number, v: number): void {
  const body = bodyAt(land, x, z), hot = main.warmth > 20 && main.rain > 0.2, strange = land.model.waters.of !== 'water';
  let y = y0 ?? NaN;
  if (body !== NONE) {
    const level = body === SEA ? 0 : land.lakes[body - LAKE].level, about = cubic(land.height, land.nx, land.nz, u, v) - level;
    if (about < 6) {
      if (about > -5 && y0 === undefined) y = heightAt(land, x, z);
      const up = about > -5 ? y - level : about, soft = 1 - rock;
      if (strange) over(land.model.waters.of === 'lava' ? S.lava : S.cracked, smooth(1.2, 0, up + rough));
      else if (body === SEA) sea(sandOf(l), floorOf(main), up, slope, soft, rough, a, hot);
      else {
        const salt = !!land.lakes[body - LAKE].salt;
        // stones where the shore is steep enough for waves to wash it, mud where it is flat
        if (up < 1.2) {
          const wet = smooth(salt ? 1.1 : 0.55, 0.05, up + rough * 0.5) * (0.35 + 0.65 * soft);
          over(salt ? S.salt : S.mud, wet);
          // (and what the waves wash off the shore comes to rest a little way out)
          if (!salt) over(floorOf(main).pebbles, wet * smooth(0.05, 0.16, slope + rough * 0.05) * smooth(-1.6, -0.5, up + rough));
        }
      }
    }
  }
  for (const r of riversAt(land, x, z)) {
    const half = r.width / 2, off = r.far - half;
    if (off > r.bank) continue;
    if (Number.isNaN(y)) y = heightAt(land, x, z);
    const up = y - r.level;
    if (up > 2.5) continue;
    // on the inside of a bend a bar of stones or sand, on the outside a bare bank
    const i = Math.min(Math.floor(r.at), r.river.line.length - 2), p = r.river.line[Math.max(0, i - 2)], q = r.river.line[i], n = r.river.line[Math.min(r.river.line.length - 1, i + 3)], turn = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]), side = r.way[0] * (z - q[1]) - r.way[1] * (x - q[0]), inner = turn * side > 0 ? 1 : 0;
    const quick = smooth(0.35, 1.1, r.speed + slope * 2), sandy = main.rain < 0.15, reach = Math.min(r.bank, 1.2 + r.width * (0.1 + 0.16 * inner));
    // (painted on wide squares, it goes over into what lies above it no faster than they can hold: else it is a row of teeth. What grows there and what is close goes by narrower ones)
    const square = wide < 2 ? 0 : Math.min(wide, 3), out = square * 0.9, rise = square * 0.7 * clamp(up / Math.max(off, 0.5), 0, 1.5);
    if (up > 0) {
      if (inner || quick > 0.4) over(quick > 0.5 ? floorOf(main).pebbles : sandy ? S.sand : S.mud, smooth(Math.max(reach, reach * 0.675 + out), Math.min(reach * 0.35, reach * 0.675 - out), off + rough * reach * 0.8) * smooth(Math.max(0.9, 0.6 + rise), Math.min(0.3, 0.6 - rise), up + rough * 0.3) * 0.95);
      else over(S.mud, smooth(Math.max(0.5, 0.3 + rise), Math.min(0.1, 0.3 - rise), up + rough * 0.35) * 0.8);
      if (!inner && up > 0.25) over(S.dirt, smooth(0.35, 0.8, rough + 0.45) * smooth(r.bank * 0.7, 0, off) * 0.55);
    } else over(quick > 0.3 ? S.streambed : sandy ? S.wetsand : S.mud, smooth(0.02, -0.18, up + rough * 0.06));
  }
}
function sea(sand: number, { stone, pebbles }: Floor, up: number, slope: number, soft: number, rough: number, a: number, hot: boolean): void {
  // how much of the shore is fine enough to lie: sand where it is gentle, stones where it is steeper, rock past that
  const gentle = smooth(0.34, 0.16, slope + rough * 0.08), stones = smooth(0.62, 0.3, slope + rough * 0.12);
  if (up > 0) {
    // (where the shore is too steep for stones to lie the waves have washed it down to the rock)
    over(stone, smooth(1.5, 0.6, up + rough * 0.8) * (1 - stones));
    over(pebbles, smooth(2.4, 1.2, up + rough * 1.6) * stones * (1 - gentle));
    over(sand, smooth(2.9, 1.5, up + rough * 1.8) * gentle * soft);
    over(S.wetsand, smooth(0.75, 0.25, up + rough * 0.5) * gentle * (sand === S.sand || sand === S.coral ? 0.9 : 0.4));
    return;
  }
  // (nothing of the land's own floor goes down there: where neither sand nor stones will lie it is rock)
  over(stone, smooth(0, -0.5, up)), over(gentle > 0.5 ? sand : pebbles, smooth(0.6, 0.3, slope));
  over(S.wetsand, gentle * smooth(-0.6, 0, up) * 0.7);
  // (sand of coral lies far down in clear warm water, and makes a lagoon as light as it is)
  over(S.seabed, smooth(hot ? -16 : -1.4, hot ? -32 : -4, up + rough * 1.6) * smooth(1, 0.5, slope));
  // coral stands in clear warm shallows, in heads and ridges with sand between
  if (hot) over(S.reef, smooth(-0.6, -1.8, up) * smooth(-24, -12, up) * smooth(-0.02, 0.1, a * 0.5 + rough * 0.6));
}
function fields(land: Land, x: number, z: number, wide: number, rough: number): void {
  const steps = land.model.use!.lay === 'terrace';
  if (wide < 1.6) {
    const f = fieldAt(land, x, z);
    // (ragged where the plough turned)
    if (f) sown(f, steps ? 1 : smooth(0, 0.7, within(f.outline, x, z, 2, true) - rough * 0.6), rough);
  } else {
    // a coarse lattice asks four places round each of its points, so that it neither misses the narrow banks between fields nor makes them a yard wide
    for (let q = 0; q < 4; q++) {
      const f = fieldAt(land, x + ((q & 1) - 0.5) * wide * 0.5, z + ((q >> 1) - 0.5) * wide * 0.5);
      if (f) sown(f, 1 / (4 - q), rough);
    }
  }
  if (steps) {
    const off = stepEdge(land, x, z);
    if (off >= 0) over(S.track, covered(off, 0.9, wide));
    return;
  }
  for (const b of boundsNear(land, x, z)) {
    if (b.kind !== 'track' && b.kind !== 'ditch' && b.kind !== 'hedge') continue;
    const reach = b.width / 2 + Math.max(2, wide), off = within(b.line, x, z, reach);
    if (off >= reach) continue;
    if (b.kind === 'track') over(S.grass, smooth(b.width / 2 + 2, b.width / 2 + 0.6, off)), over(S.track, covered(off + rough * 0.5, b.width, wide));
    else if (b.kind === 'ditch') over(S.mud, covered(off, b.width, wide));
    else over(S.grass, smooth(1.4, 0.8, off) * 0.9);
  }
}
/** Lays a field's crop over so much of a place, with the ground that shows through it. */
function sown(f: Field, share: number, rough: number): void {
  const c = cropOf(f.crop);
  over(S[c.surface] ?? S.pasture, share);
  if (f.thin > 0.03 && c.thin !== c.surface) over(S[c.thin], share * clamp(f.thin * (1 + rough * 1.5)));
}
/** How much of `wide` metres of ground a strip covers whose middle is `off` away: what falls inside, so that what a coarse lattice shows of a path adds up to the path. */
const covered = (off: number, width: number, wide: number): number => {
  const w = Math.max(wide, 0.1), d = Math.abs(off);
  return clamp((Math.min(w / 2, d + width / 2) - Math.max(-w / 2, d - width / 2)) / w);
};
/** How far a place is off the middle of a stretch of a way; from where a bridge is to carry it nothing is laid, and that is infinitely far. */
function laidOff({ laid: { gaps }, line, first }: Part, x: number, z: number): number {
  const { far, at } = alongLine(line!, x, z);
  return gaps?.some(([a, b]) => first! + at >= a && first! + at < b) ? Infinity : far;
}
const WORN = new Set(['track', 'dirt', 'redearth', 'mud', 'gravel', 'sand', 'peat']);
function works(land: Land, x: number, z: number, wide: number): void {
  const list = partsAt(land, x, z);
  for (let i = 0; i < list.length; i++) {
    const p = list[i], w = p.laid.work, b = p.box, r = wide / 2;
    if (w.kind === 'way' || w.kind === 'channel') {
      let far = laidOff(p, x, z);
      for (; i + 1 < list.length && list[i + 1].laid === p.laid; i++) far = Math.min(far, laidOff(list[i + 1], x, z));
      if (w.kind === 'way') {
        const l = lieOf(land), rag = WORN.has(w.surface) && far < w.width && wide < 3 ? l.c(x / 1.7, z / 1.7) * 0.5 + l.b(x / 6, z / 6) * 0.5 : 0;
        over(S[w.surface], covered(far + rag, w.width, wide));
      } else over(S[w.surface ?? 'mud'], covered(far, w.width + w.sides, wide));
      continue;
    }
    if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue;
    if (w.kind === 'lay') {
      const off = offMPoly(w.outline, x, z);
      over(S[w.surface], w.edge ? smooth(r, -Math.max(r, w.edge), off) : clamp(0.5 - off / Math.max(wide, 0.1)));
    } else if (w.kind === 'pool') over(S[w.wall ?? 'mud'], clamp(0.5 - offRing(w.outline, x, z) / Math.max(wide, 0.1)));
  }
}
