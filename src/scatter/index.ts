// What is strewn over the land, plot by plot. What stands where comes from the rules (`rules.ts`), which know the wild land
// alone; here it is set on the ground as it is now, with the rows of the fields, their hedges, and what somebody put there,
// and without what was built on or taken away.
import { alongLine, type V2 } from '../geom';
import { boundsNear, cropOf, fieldAt, fieldsNear, isGate, isKept, type Bound, type Field } from '../fields';
import { plantOf, speciesOf, treeVariant, VARIANTS } from '../flora';
import { bodyAt, groundAt, riversAt, wildAt } from '../land/sample';
import { coverAt, wildCover } from '../land/cover';
import { NONE, type Laid, type Land } from '../land/types';
import { atan2, clamp, cos, lerp, sin, smooth, TAU } from '../maths';
import type { Layer } from '../model';
import { hash, hash2, roll2 } from '../rng';
import { ORES, ROCK_VARIANTS, rockForm, ROCKS } from '../rocks';
import { bears, oreAt } from '../rocks/ore';
import { SURFACE_IDS, uncoloured } from '../surface/ids';
import { bedOf, habitOf, TUFTS } from './habits';
import { isSame, LAYERS, listsIn, plotKey } from './held';
import { countriesAt, countryAt, fits, groveAt, heightLeaves, LAPSE, lieOf, rank, read, shutAt, WIDTH, type Country } from './lie';
import { CELLS, heightOf, listsOf, overWater, rulesOf, turnOf, waterLevel } from './rules';
import type { Sower } from './sow';
import { EDGES, idOf, PLOT, PUT, ROWS, type Standing, type Strewn } from './types';
import { barred, builtBy, goneIn, nearAny, otherThan, partsAt, putBy, putsIn } from './works';

export * from './types';
export { LAYERS } from './held';
export { furrowAt, parcelsOf, type Field } from '../fields';

/** A plot being filled. */
class Heap {
  count = 0;
  readonly kinds: string[] = [];
  private at = new Map<string, number>();
  private n: number;
  kind: Uint16Array;
  variant: Uint8Array;
  pos: Float32Array;
  turn: Float32Array;
  scale: Float32Array;
  lean: Float32Array;
  tint: Float32Array;
  number: Uint32Array;
  names?: Record<number, string>;
  /** Where something would stand if nothing had been built there: whoever felled it before that felled this, and not what was put there since. */
  readonly missed: number[] = [];
  constructor(n: number) {
    this.n = n;
    (this.kind = new Uint16Array(n)), (this.variant = new Uint8Array(n)), (this.pos = new Float32Array(n * 3)), (this.turn = new Float32Array(n)), (this.scale = new Float32Array(n)), (this.lean = new Float32Array(n * 2)), (this.tint = new Float32Array(n)), (this.number = new Uint32Array(n));
  }
  kindOf(id: string): number {
    let k = this.at.get(id);
    if (k === undefined) this.at.set(id, (k = this.kinds.push(id) - 1));
    return k;
  }
  add(kind: number, variant: number, x: number, y: number, z: number, turn: number, scale: number, lx: number, lz: number, tint: number, number: number): void {
    if (this.count === this.n) {
      const more = <T extends Float32Array | Uint32Array | Uint16Array | Uint8Array>(a: T): T => {
        const b = new (a.constructor as new (n: number) => T)(a.length * 2);
        b.set(a);
        return b;
      };
      this.n *= 2;
      (this.kind = more(this.kind)), (this.variant = more(this.variant)), (this.pos = more(this.pos)), (this.turn = more(this.turn)), (this.scale = more(this.scale)), (this.lean = more(this.lean)), (this.tint = more(this.tint)), (this.number = more(this.number));
    }
    const i = this.count++, p = i * 3;
    (this.kind[i] = kind), (this.variant[i] = variant), (this.pos[p] = x), (this.pos[p + 1] = y), (this.pos[p + 2] = z), (this.turn[i] = turn), (this.scale[i] = scale), (this.lean[i * 2] = lx), (this.lean[i * 2 + 1] = lz), (this.tint[i] = tint), (this.number[i] = number);
  }
  take(s: Strewn, i: number): void {
    this.add(this.kindOf(s.kinds[s.kind[i]]), s.variant[i], s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2], s.turn[i], s.scale[i], s.lean[i * 2], s.lean[i * 2 + 1], s.tint[i], s.number[i]);
  }
  /** Takes away what was felled: for each place the nearest that stood within half a metre of it, and no more. */
  fell(gone: readonly V2[]): void {
    if (!gone.length) return;
    const { pos, missed } = this, m = missed.length / 2, near = new Map<number, number[]>(), at = (i: number, j: number): number => (i + 65536) * 131072 + j + 65536, xOf = (q: number): number => (q < m ? missed[q * 2] : pos[(q - m) * 3]), zOf = (q: number): number => (q < m ? missed[q * 2 + 1] : pos[(q - m) * 3 + 2]), out = new Set<number>();
    for (let q = 0; q < m + this.count; q++) {
      const k = at(Math.floor(xOf(q)), Math.floor(zOf(q))), l = near.get(k);
      l ? l.push(q) : near.set(k, [q]);
    }
    for (const [x, z] of gone) {
      let best = -1, far = 0.25;
      for (let e = 0; e < 4; e++) for (const q of near.get(at(Math.floor(x - 0.5) + (e & 1), Math.floor(z - 0.5) + (e >> 1))) ?? []) {
        const d = (xOf(q) - x) * (xOf(q) - x) + (zOf(q) - z) * (zOf(q) - z);
        if (!out.has(q) && (d < far || (d === far && (best < 0 || q < best)))) (best = q), (far = d);
      }
      if (best >= 0) out.add(best);
    }
    const names = this.names, n = this.count;
    if (names) this.names = {};
    this.count = 0;
    for (let i = 0; i < n; i++) {
      if (out.has(m + i)) continue;
      const to = this.count++;
      if (names?.[i] !== undefined) this.names![to] = names[i];
      if (to === i) continue;
      (this.kind[to] = this.kind[i]), (this.variant[to] = this.variant[i]), pos.copyWithin(to * 3, i * 3, i * 3 + 3), (this.turn[to] = this.turn[i]), (this.scale[to] = this.scale[i]), this.lean.copyWithin(to * 2, i * 2, i * 2 + 2), (this.tint[to] = this.tint[i]), (this.number[to] = this.number[i]);
    }
  }
  done(land: Land, layer: Layer, px: number, pz: number): Strewn {
    const n = this.count;
    let of: Pick<Strewn, 'stones' | 'stone' | 'ore'> = {};
    if (layer === 'rocks' || layer === 'stones') {
      const l = lieOf(land), stones: string[] = [], own = this.kinds.map((k) => rockForm(k).of), stone = Uint8Array.from({ length: n }, (_, i) => {
        const id = own[this.kind[i]] ?? countryAt(l, this.pos[i * 3], this.pos[i * 3 + 2], 0.5).kind.stone, at = stones.indexOf(id);
        return at < 0 ? stones.push(id) - 1 : at;
      });
      of = { stones, stone };
      if (layer === 'rocks') {
        // (what somebody put there bears none)
        const h = hash(land.model.seed, 'ore'), has = this.kinds.map((k) => bears(rockForm(k).like ?? k));
        of.ore = Uint8Array.from({ length: n }, (_, i) => (has[this.kind[i]] && this.number[i] < PUT ? oreAt(h, px, pz, this.number[i], stones[stone[i]]) : 0));
      }
    }
    return { layer, px, pz, count: n, kinds: this.kinds, kind: this.kind.slice(0, n), variant: this.variant.slice(0, n), at: this.pos.slice(0, n * 3), turn: this.turn.slice(0, n), scale: this.scale.slice(0, n), lean: this.lean.slice(0, n * 2), tint: this.tint.slice(0, n), number: this.number.slice(0, n), ...of, ...(this.names ? { names: this.names } : {}) };
  }
}

/** How many plots of each layer are kept: a plot of grass holds as much as twenty of the rest. */
const KEEP = [600, 400, 600, 300, 150, 60];
/** What stands in a plot: of a layer, by the plot's number along x and along z. Kept, and the same object to whoever asks again. */
export function strew(land: Land, layer: Layer, px: number, pz: number): Strewn {
  const l = LAYERS.indexOf(layer);
  if (l < 0) throw new Error(`there is no layer "${layer}": there are ${LAYERS.join(', ')}`);
  const { all, old } = listsIn(land), k = plotKey(px, pz), had = all[l].get(k);
  if (had) {
    // (the one asked for last goes last)
    all[l].delete(k), all[l].set(k, had);
    return had;
  }
  // a land that has other works on it than this one had, but none near by, has the same standing here
  const laid = builtBy(land, px, pz), gone = goneIn(land, layer, px, pz), o = old[l].get(k), s = o && isSame(o, land, laid, gone) ? o.s : made(land, layer, px, pz, o && o.use === land.model.use ? { s: o.s, other: otherThan(o.laid, laid) } : undefined);
  keep(all[l], k, s, KEEP[l]), keep(old[l], k, { laid, gone, use: land.model.use, s }, KEEP[l]);
  return s;
}
function keep<T>(m: Map<number, T>, k: number, v: T, most: number): void {
  if (m.size >= most) m.delete(m.keys().next().value!);
  m.set(k, v);
}
function made(land: Land, layer: Layer, px: number, pz: number, was?: Was): Strewn {
  const h = new Heap(layer === 'grass' ? 8192 : 128);
  if (layer === 'grass') grass(land, px, pz, h);
  else if (layer === 'small') small(land, px, pz, h);
  else wild(land, layer, px, pz, h, was);
  rows(land, layer, px, pz, h);
  if (layer === 'under' || layer === 'trees' || layer === 'stones') hedges(land, layer, px, pz, h);
  puts(land, layer, px, pz, h);
  h.fell(goneIn(land, layer, px, pz));
  return h.done(land, layer, px, pz);
}

/** What stood in a plot before, and the works that have come or gone since (null: they stand in another order). */
interface Was {
  s: Strewn;
  other: Laid[] | null;
}
const FLARE = 1.7, ROUND = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
/** What the rules have standing in a plot, set on the ground as it is. */
function wild(land: Land, layer: 'trees' | 'under' | 'rocks' | 'stones', px: number, pz: number, h: Heap, was?: Was): void {
  const { s: old, other } = was ?? {};
  let at = 0;
  const r = rulesOf(land), l = r.lie, seed = hash(land.model.seed, `set/${layer}`), { to } = land.model.climate.wind;
  const go = (sower: Sower, first: number): void => sower.each(px, pz, 0, (q, x, z, kind, variant, scale, room) => {
    const number = first + q;
    // (what stood far enough from all that was built since stands as it did: to look at the ground is what takes long)
    if (old && other) {
      while (at < old.count && old.number[at] < number) at++;
      if (at < old.count && old.number[at] === number && !nearAny(other, x, z, 3 + (layer === 'trees' || layer === 'under' ? plantOf(kind, variant).crown * scale : room))) return h.take(old, at);
    }
    const i = px * 4096 + number, turn = turnOf(seed, px, pz, number), t2 = (hash2(seed, i, pz) >>> 16) / 65536, b = hash2(seed + 1, i, pz), t3 = (b & 0xffff) / 65536, t4 = (b >>> 16) / 65536;
    if (layer === 'trees' || layer === 'under') {
      const p = plantOf(kind, variant), foot = p.trunk * scale, crown = p.crown * scale;
      if (barred(land, layer, x, z, foot, crown)) return void h.missed.push(x, z);
      const y = groundAt(land, x, z), habit = habitOf(kind);
      // (at a steep shore the ground that is walked on, a step of the land from point to point, can lie under water where the land itself does not)
      if (!habit.brink && !speciesOf(kind).under && y < waterLevel(l, x, z)) return void h.missed.push(x, z);
      if (habit.lies) return lieDown(land, h, kind, variant, x, y, z, turn, scale, crown * 0.7, 1, t2, number);
      // what grows stands up, not quite; a slope bends it a little outward, and the wind at the edge of where trees live a good deal
      const slope = read(land, l.slope, x, z), bent = layer === 'trees' ? 1 - heightLeaves(l, countryAt(l, x, z, 0.5), x, z, y) : 0, e = 2, gx = slope > 0.15 ? (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e) : 0, gz = slope > 0.15 ? (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e) : 0;
      const by = layer === 'trees' ? 0.07 : 0.14;
      // (and at the brink of a ledge it is rooted in what is under that, or half its foot would stand on air: a trunk is `FLARE` times as wide where it comes out of the ground)
      let down = Math.min(slope, 1.2) * foot * 0.8;
      if (foot > 0.2) for (const [ex, ez] of ROUND) down = Math.max(down, y - groundAt(land, x + ex * foot * FLARE, z + ez * foot * FLARE) - Math.max(0.1, foot * 0.3));
      // (a head of coral at the edge of a ledge would hang in the water or be out of sight in the rock)
      if (layer === 'under' && down > p.height * scale * 0.7) return void h.missed.push(x, z);
      down = Math.min(down, foot * 2.5);
      h.add(h.kindOf(kind), variant, x, y - down, z, turn, scale, (t3 - 0.5) * by + to[0] * bent * 0.22 - gx * 0.07, (t4 - 0.5) * by + to[1] * bent * 0.22 - gz * 0.07, clamp(t2 * 0.6 + 0.4 * rank(l.a(x / 60, z / 60 + 9) / WIDTH)), number);
      return;
    }
    if (barred(land, layer, x, z, room, room)) return void h.missed.push(x, z);
    const form = ROCKS.find((f) => f.id === kind)!, y = groundAt(land, x, z), level = form.floats ? waterLevel(l, x, z) : 0;
    if (form.floats && y >= level) return void h.missed.push(x, z);
    if (form.floats) h.add(h.kindOf(kind), variant, x, level, z, turn, scale, 0, 0, t2, number);
    else lieDown(land, h, kind, variant, x, y - scale * 0.12 * t3 * form.size[1][0], z, turn, scale, Math.max(0.4, room * 0.8), bedOf(kind).lone ? 0.12 : 0.8, t2, number);
  });
  if (layer === 'trees') go(r.trees, 0);
  else if (layer === 'under') go(r.under, 0);
  else if (layer === 'stones') go(r.stones, 0);
  else go(r.great, 0), go(r.blocks, CELLS.great * CELLS.great);
}
/** Adds a thing leaned with the ground under it, read `e` metres either way. */
function lieDown(land: Land, h: Heap, kind: string, variant: number, x: number, y: number, z: number, turn: number, scale: number, e: number, much: number, tint: number, number: number): void {
  const gx = (groundAt(land, x + e, z) - groundAt(land, x - e, z)) / (2 * e), gz = (groundAt(land, x, z + e) - groundAt(land, x, z - e)) / (2 * e), l = Math.sqrt(gx * gx + gz * gz), k = l > 1.2 ? 1.2 / l : 1;
  h.add(h.kindOf(kind), variant, x, y, z, turn, scale, -gx * k * much, -gz * k * much, tint, number);
}

// ---- small things ----
const LOW = 64;
/** The way each kind's swells lie: noise shows the lines it is made on where only its heights count. */
const SLANT = [[4 / 5, 3 / 5], [5 / 13, 12 / 13], [15 / 17, 8 / 17], [20 / 29, 21 / 29]];
/** Flowers stand in drifts of one kind: each kind has swells of its own, and where the highest is high enough it has the ground. */
function small(land: Land, px: number, pz: number, h: Heap): void {
  const l = lieOf(land), seed = hash(land.model.seed, 'strew/small'), hx = land.model.size[0] / 2 - 1, hz = land.model.size[1] / 2 - 1;
  if (![...l.countries].some((c) => listsOf(c).small.length)) return;
  // (a hedge and a wheatfield have none, nor the bank between two)
  const sown = (x: number, z: number): boolean => {
    const field = land.model.use && isKept(land, x, z, 0.3) ? fieldAt(land, x, z) : undefined;
    return field === null || (field !== undefined && field.crop !== 'pasture' && field.crop !== 'meadow');
  };
  for (let q = 0; q < LOW * LOW; q++) {
    const i = px * LOW + (q % LOW), j = pz * LOW + ((q / LOW) | 0), a = hash2(seed, i, j), x = i + (a & 0xffff) / 65536, z = j + (a >>> 16) / 65536;
    if (Math.abs(x) > hx || Math.abs(z) > hz) continue;
    const u = roll2(seed + 1, i, j);
    if (u > 0.56) continue;
    const c = countryAt(l, x, z, roll2(seed + 2, i, j)), list = listsOf(c).small;
    let best = 0, at = -1, over = NaN, shade = -1, total = 0;
    for (const g of list) total += g.share;
    // (a third of open grass is in flower and a tenth of a wood's floor, where the list is not a short one)
    const full = 0.08 + 0.24 * c.kind.stand.sward;
    for (let k = 0; k < list.length; k++) {
      const g = list[k], d = g.habit.drift * 1.7, has = (full * g.share) / Math.max(total, 6), [p, r] = SLANT[k & 3], a1 = (x * p + z * r + g.off) / d, a2 = (z * p - x * r - g.off) / d, wide = l.groves(a1, a2) * 0.92;
      // (nothing finer could lift it far enough)
      if (rank((wide + 0.15) / (WIDTH * 0.95)) < 1 - has) continue;
      const high = rank((wide + l.b(a1 * 5, a2 * 5) * 0.24) / (WIDTH * 0.95));
      if (shade < 0) shade = Math.max(shutAt(c, groveAt(l, x, z)), c.lone);
      const m = (high - 1) / has + (g.habit.shade > 0 ? lerp(1, shade, g.habit.shade) : lerp(1, 1 - shade, -g.habit.shade));
      if (m <= best) continue;
      if (Number.isNaN(over)) over = overWater(l, x, z);
      if (g.habit.brink ? over < g.habit.brink[0] || over > g.habit.brink[1] : over < 0.25) continue;
      if (fits(g.species.warmth, c.warmth - LAPSE * heightOf(land, x, z), 5) < 0.3) continue;
      (best = m), (at = k);
    }
    if (at < 0 || u > 0.06 + best * 0.5) continue;
    const g = list[at], floats = g.habit.brink !== undefined;
    if (!floats) {
      if (sown(x, z)) continue;
      let soft = 0;
      const { ids, shares } = wildCover(land, x, z, 0.5);
      for (let q = 0; q < ids.length; q++) soft += SOFT[ids[q]] * shares[q];
      if (soft < 0.6) continue;
    }
    // (in the midst of a drift they stand head by head)
    const many = g.habit.drift >= 12 && !floats ? 1 + Math.floor(best * 5 * roll2(seed + 9, i, j)) : 1;
    for (let e = 0; e < many; e++) {
      const b = hash2(seed + 3 + e * 7, i, j), d = hash2(seed + 4 + e * 7, i, j), ex = e ? x + (d & 0xffff) / 65536 - 0.5 : x, ez = e ? z + (d >>> 16) / 65536 - 0.5 : z;
      if (Math.floor(ex / PLOT) !== px || Math.floor(ez / PLOT) !== pz || barred(land, 'small', ex, ez, 0.1, 0) || (e && sown(ex, ez))) continue;
      h.add(h.kindOf(g.id), b % VARIANTS, ex, floats ? wildAt(land, ex, ez) - over : groundAt(land, ex, ez), ez, ((b >>> 3) & 1023) / 1024 * TAU, 0.75 + (((b >>> 13) & 255) / 255) * 0.5, 0, 0, (b >>> 21) / 2048, q + e * LOW * LOW);
    }
  }
}
/** Ground a small plant roots in. */
const SOFT = Float64Array.from(SURFACE_IDS, (id) => (TUFTS[id] && !['gravel', 'sand', 'wheat', 'paddy', 'cracked'].includes(id) ? 1 : 0));

// ---- grass ----
/** The tufts of each surface, whatever colour its stones are of. */
const TUFT_AT = SURFACE_IDS.map((id) => TUFTS[uncoloured(id)]);
const BLADES = 128, NODES = 33;
const tuftKinds = new Uint16Array(NODES * NODES * 3), tuftShares = new Float32Array(NODES * NODES * 3), level = new Float32Array(NODES * NODES), tall = new Float32Array(NODES * NODES), hidden = new Uint8Array(BLADES * BLADES), trodden = new Float32Array(BLADES * BLADES);
/**
 * Anchors of tufts, half a metre apart and thrown about. What the ground is covered with is asked for every two metres and
 * each tuft goes by one of the four places round it, drawn by how near it is: borders come out as ragged as they are.
 */
function grass(land: Land, px: number, pz: number, h: Heap): void {
  const l = lieOf(land), x0 = px * PLOT, z0 = pz * PLOT, hx = land.model.size[0] / 2, hz = land.model.size[1] / 2, seed = hash(land.model.seed, 'strew/grass');
  if (x0 >= hx || z0 >= hz || x0 + PLOT <= -hx || z0 + PLOT <= -hz) return;
  const quarters = [0, 1, 2, 3].map((q) => partsAt(land, x0 + 16 + (q & 1) * 32, z0 + 16 + (q >> 1) * 32).length > 0), tracks = land.model.use ? uniq([0, 1, 2, 3].map((q) => boundsNear(land, x0 + 16 + (q & 1) * 32, z0 + 16 + (q >> 1) * 32))).filter((b) => b.kind === 'track' || b.kind === 'hedge' || b.kind === 'wall') : [], laid = quarters.some(Boolean);
  let any = 0;
  tuftShares.fill(0);
  for (let k = 0; k < NODES * NODES; k++) {
    const x = clamp(x0 + (k % NODES) * 2, -hx, hx), z = clamp(z0 + ((k / NODES) | 0) * 2, -hz, hz), c = l.countries[countriesAt(l, x, z).at[0]], { grass: list, sward } = c.kind.stand, cover = laid ? coverAt(land, x, z, { wide: 1.2 }) : wildCover(land, x, z, 1.2), over = overWater(l, x, z);
    (level[k] = over < 1.2 ? groundAt(land, x, z) - over : -1e9), (tall[k] = 0.82 + 0.42 * rank(l.b(x / 13 + 5, z / 13) / WIDTH));
    let n = 0;
    for (let q = 0; q < cover.ids.length; q++) {
      const id = cover.ids[q], share = cover.shares[q], t = TUFT_AT[id];
      if (!t || n === 3) continue;
      const sown = t.of[0] === 'wheat' || t.of[0] === 'rice' || SURFACE_IDS[id] === 'pasture', of = sown ? t.of[0] : (t.of.find((s) => list.some(([o]) => o === s)) ?? list[0]?.[0]), much = share * t.much * (sown ? 0.95 : sward);
      if (!of || much <= 0.004) continue;
      (tuftKinds[k * 3 + n] = h.kindOf(of)), (tuftShares[k * 3 + n] = much), (any += much), n++;
    }
  }
  if (!any) return;
  // no blade grows through a trunk or a stone
  const r = rulesOf(land), stamp = (x: number, z: number, by: number): void => {
    const i0 = Math.max(0, Math.floor((x - by - x0) * 2)), i1 = Math.min(BLADES - 1, Math.floor((x + by - x0) * 2));
    for (let j = Math.max(0, Math.floor((z - by - z0) * 2)); j <= Math.min(BLADES - 1, Math.floor((z + by - z0) * 2)); j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) / 2 - x, dz = z0 + (j + 0.5) / 2 - z;
      if (dx * dx + dz * dz < by * by) hidden[j * BLADES + i] = 1;
    }
  };
  hidden.fill(0);
  r.great.each(px, pz, 1, (_, x, z, kind, _v, _s, room) => bedOf(kind).on === 'afloat' || stamp(x, z, room * 0.85));
  r.blocks.each(px, pz, 1, (_, x, z, _kind, _v, _s, room) => stamp(x, z, room * 0.85));
  r.trees.each(px, pz, 0, (_, x, z, kind, v, s) => stamp(x, z, plantOf(kind, v).trunk * s + 0.1));
  // (and it is short beside a path and under a hedge or a wall, and gone on them)
  trodden.fill(1);
  for (const t of tracks) for (let k = 0; k + 1 < t.line.length; k++) {
    const [ax, az] = t.line[k], [bx, bz] = t.line[k + 1], half = t.kind === 'track' ? t.width / 2 : 0.35, by = half + 0.8, dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - by - x0) * 2)), i1 = Math.min(BLADES - 1, Math.floor((Math.max(ax, bx) + by - x0) * 2)), j1 = Math.min(BLADES - 1, Math.floor((Math.max(az, bz) + by - z0) * 2));
    for (let j = Math.max(0, Math.floor((Math.min(az, bz) - by - z0) * 2)); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) / 2 - ax, z = z0 + (j + 0.5) / 2 - az, u = clamp((x * dx + z * dz) / long), ex = x - dx * u, ez = z - dz * u, off = Math.sqrt(ex * ex + ez * ez) - half;
      if (off < 0.8) trodden[j * BLADES + i] = Math.min(trodden[j * BLADES + i], off);
    }
  }
  for (let q = 0; q < BLADES * BLADES; q++) {
    if (hidden[q] || trodden[q] < 0.05) continue;
    const ci = q % BLADES, cj = (q / BLADES) | 0, i = px * BLADES + ci, j = pz * BLADES + cj, a = hash2(seed, i, j), b = hash2(seed + 1, i, j), fx = (ci + (a & 0xffff) / 65536) / 4, fz = (cj + (a >>> 16) / 65536) / 4;
    const k = (Math.floor(fz + ((b >>> 8) & 255) / 256) * NODES + Math.floor(fx + (b & 255) / 256)), k3 = k * 3;
    let u = (b >>> 16) / 65536, n = 0;
    while (n < 3 && (u -= tuftShares[k3 + n]) >= 0) n++;
    if (n === 3) continue;
    const x = x0 + fx * 2, z = z0 + fz * 2;
    if (x > hx || x < -hx || z > hz || z < -hz) continue;
    if (quarters[(ci >> 6) + (cj >> 6) * 2] && barred(land, 'grass', x, z, 0.05, 0)) continue;
    const y = groundAt(land, x, z);
    if (y < level[k] + 0.03) continue;
    const near = trodden[q];
    const c = hash2(seed + 2, i, j);
    h.add(tuftKinds[k3 + n], (c & 0xff) % VARIANTS, x, y, z, (((c >>> 8) & 1023) / 1024) * TAU, tall[k] * (0.72 + (((c >>> 18) & 127) / 127) * 0.5) * lerp(0.6, 1, near), 0, 0, clamp((c >>> 25) / 127 * 0.6 + (tall[k] - 0.82)), q);
  }
}
const uniq = <T>(lists: readonly (readonly T[])[]): T[] => [...new Set(lists.flat())];

// ---- fields ----
const quarterly = <T>(px: number, pz: number, f: (x: number, z: number) => readonly T[]): T[] => uniq([0, 1, 2, 3].map((q) => f(px * PLOT + 16 + (q & 1) * 32, pz * PLOT + 16 + (q >> 1) * 32)));
/** What is planted in rows: each field has a lattice of its own, laid along its furrows from the origin of the land. */
function rows(land: Land, layer: Layer, px: number, pz: number, h: Heap): void {
  if (!land.model.use) return;
  const x0 = px * PLOT, z0 = pz * PLOT, seed = hash(land.model.seed, `rows/${layer}`);
  let number = ROWS;
  for (const f of quarterly<Field>(px, pz, (x, z) => fieldsNear(land, x, z))) {
    const crop = cropOf(f.crop).rows;
    if (crop?.layer !== layer) continue;
    const s = sin(f.turn), c = cos(f.turn), us: number[] = [], vs: number[] = [], kind = h.kindOf(crop.of), keep = layer === 'trees' ? 2.6 : 0.5;
    for (let q = 0; q < 4; q++) {
      const x = x0 + (q & 1) * PLOT, z = z0 + (q >> 1) * PLOT;
      us.push(x * s + z * c), vs.push(x * c - z * s);
    }
    for (let v = Math.ceil(Math.min(...vs) / crop.across); v * crop.across < Math.max(...vs); v++)
      for (let u = Math.ceil(Math.min(...us) / crop.along); u * crop.along < Math.max(...us); u++) {
        const e = crop.along * 0.16, a = u * crop.along + (roll2(seed, u, v) - 0.5) * e, b = v * crop.across + (roll2(seed + 1, u, v) - 0.5) * e * 0.6, x = Math.fround(a * s + b * c), z = Math.fround(a * c - b * s);
        if (x < x0 || z < z0 || x >= x0 + PLOT || z >= z0 + PLOT) continue;
        number++;
        const r = hash2(seed + 2, u, v), variant = layer === 'trees' ? treeVariant(r & 0xff, false) : (r & 0xff) % VARIANTS;
        // (one in thirty died and was not planted again)
        if (r >>> 24 < 8 || fieldAt(land, x, z) !== f || (f.level === undefined && alongLine(f.outline, x, z, true).far < keep) || overWater(lieOf(land), x, z) < 0.3) continue;
        const p = plantOf(crop.of, variant), scale = crop.scale * (0.86 + (((r >>> 8) & 255) / 255) * 0.28);
        if (barred(land, layer, x, z, p.trunk * scale, p.crown * scale)) {
          h.missed.push(x, z);
          continue;
        }
        h.add(kind, variant, x, groundAt(land, x, z), z, layer === 'under' ? f.turn : (((r >>> 16) & 255) / 255) * TAU, scale, 0, 0, ((r >>> 12) & 255) / 255, number);
      }
  }
}
/** What stands along the edge of fields in this weather: single trees in a hedge, or a row of one kind. */
const STANDARDS: [string, number][] = [['oak', 3], ['ash', 2], ['maple', 1], ['birch', 1], ['rowan', 1], ['cherry', 0.6], ['acacia', 1], ['fig', 0.6]];
const AVENUES: [string, number][] = [['poplar', 4], ['linden', 1.4], ['willow', 1], ['cypress', 3], ['plane', 1], ['datepalm', 2], ['palm', 2], ['teak', 1], ['birch', 0.6]];
const liked = (c: Country, list: [string, number][], roll: number): string => {
  let total = 0;
  const w = list.map(([id, s]) => {
    const p = speciesOf(id), f = fits(p.warmth, c.warmth, 5) * fits(p.rain, c.rain, 0.2);
    return (total += s * f * f + 1e-4), s * f * f + 1e-4;
  });
  let r = roll * total, i = 0;
  while (i < w.length - 1 && (r -= w[i]) > 0) i++;
  return list[i][0];
};
const SPACING: Partial<Record<Bound['kind'], number>> = { hedge: 1.35, wall: 1.15, ditch: 2.6, trees: 1.5 };
function hedges(land: Land, layer: 'trees' | 'under' | 'stones', px: number, pz: number, h: Heap): void {
  if (!land.model.use) return;
  const x0 = px * PLOT, z0 = pz * PLOT, l = lieOf(land), seed = hash(land.model.seed, `hedges/${layer}`), row = roll2(seed + 9, 0, 0);
  for (const b of quarterly<Bound>(px, pz, (x, z) => boundsNear(land, x, z))) {
    if (b.kind === 'track' || (layer === 'stones') !== (b.kind === 'wall') || (b.kind === 'ditch' && layer !== 'under') || (b.kind === 'trees' && layer !== 'trees')) continue;
    const long = alongLine(b.line, ...b.line[b.line.length - 1]).along, n = Math.max(1, Math.round(long / SPACING[b.kind]!));
    let i = 0, gone = 0;
    for (let u = 0; u < n; u++) {
      const t = ((u + 0.5) / n) * long;
      let step = 0;
      while (true) {
        const [ax, az] = b.line[i], [bx, bz] = b.line[i + 1];
        step = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
        if (gone + step >= t || i + 2 >= b.line.length) break;
        (gone += step), i++;
      }
      const [ax, az] = b.line[i], [bx, bz] = b.line[i + 1], k = clamp((t - gone) / (step || 1)), x = Math.fround(lerp(ax, bx, k)), z = Math.fround(lerp(az, bz, k)), at = b.number + u, r = hash2(seed, at, 0);
      if (x < x0 || z < z0 || x >= x0 + PLOT || z >= z0 + PLOT) continue;
      const c = l.countries[countriesAt(l, x, z).at[0]], roll = (r >>> 8) / 16777216;
      if (layer === 'trees' ? b.kind === 'hedge' && roll > 0.045 : b.kind === 'ditch' && roll > 0.3) continue;
      if (layer === 'trees' && b.kind === 'trees' && at % 5) continue;
      if (overWater(l, x, z) < 0.35 || (b.kind !== 'ditch' && isGate(land, x, z)) || read(land, l.slope, x, z) > 0.8) continue;
      const rock = layer === 'stones', kind = rock ? 'drystone' : b.kind === 'ditch' ? 'sedgeclump' : layer === 'under' ? 'hedgebush' : b.kind === 'trees' ? liked(c, AVENUES, row) : liked(c, STANDARDS, roll2(seed + 1, at, 0)), variant = layer === 'trees' ? treeVariant(r, false) : r % (rock ? ROCK_VARIANTS : VARIANTS), scale = rock ? 0.95 + 0.1 * roll2(seed + 2, at, 0) : (layer === 'trees' ? 0.72 : 0.88) + 0.26 * roll2(seed + 2, at, 0), p = rock ? null : plantOf(kind, variant);
      if (barred(land, layer, x, z, p ? p.trunk * scale : 0.4, p ? p.crown * scale : 0.4)) {
        h.missed.push(x, z);
        continue;
      }
      // (a length of hedge lies along the line, by its width: the half turn makes two of one look like two)
      const turn = layer === 'trees' ? roll2(seed + 3, at, 0) * TAU : turnAlong(bx - ax, bz - az) + (r & 64 ? TAU / 2 : 0);
      // (a wall goes up and down with the ground it runs over, and stands upright across a slope)
      const ex = rock ? (bx - ax) / (step || 1) : 0, ez = rock ? (bz - az) / (step || 1) : 0, rise = rock ? clamp((groundAt(land, x + ex * 0.6, z + ez * 0.6) - groundAt(land, x - ex * 0.6, z - ez * 0.6)) / 1.2, -1, 1) : 0;
      h.add(h.kindOf(kind), variant, x, groundAt(land, x, z), z, turn, scale, -ex * rise, -ez * rise, roll2(seed + 4, at, 0), EDGES + at);
    }
  }
}
/** The turn that lays the width of a thing (its x) along a way in plan. */
const turnAlong = (dx: number, dz: number): number => atan2(-dz, dx);

// ---- what somebody put there ----
function puts(land: Land, layer: Layer, px: number, pz: number, h: Heap): void {
  for (const { thing: t, layer: of } of putsIn(land, px, pz)) {
    if (of !== layer) continue;
    const [x, z] = t.at, form = ROCKS.find((f) => f.id === t.kind), floats = form?.floats ?? (!form && speciesOf(t.kind).p.floats === 1), ground = groundAt(land, x, z), variant = t.variant ?? 0, scale = t.scale ?? 1, y = t.y ?? (floats ? Math.max(ground, waterLevel(lieOf(land), x, z)) : ground), at = h.count, tint = roll2(hash(land.model.seed, t.id), 0, 0), lies = t.y === undefined && (form ? !floats && !bedOf(t.kind).lone : habitOf(t.kind).lies);
    if (lies) lieDown(land, h, t.kind, variant, x, y, z, t.turn ?? 0, scale, 0.8, form ? 0.8 : 1, tint, PUT + at);
    else h.add(h.kindOf(t.kind), variant, x, y, z, t.turn ?? 0, scale, 0, 0, tint, PUT + at);
    (h.names ??= {})[at] = t.id;
  }
}

// ---- asked of a place, or of one thing ----
const taken = (s: Strewn, i: number): Standing => ({ id: idOf(s, i), layer: s.layer, kind: s.kinds[s.kind[i]], variant: s.variant[i], at: [s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2]], turn: s.turn[i], scale: s.scale[i], lean: [s.lean[i * 2], s.lean[i * 2 + 1]], tint: s.tint[i], ...(s.stone ? { stone: s.stones![s.stone[i]] } : {}), ...(s.ore?.[i] ? { ore: ORES[s.ore[i] - 1].id } : {}) });
/** What of a layer has its foot within `r` metres of a place, the nearest first. */
export function thingsNear(land: Land, layer: Layer, x: number, z: number, r: number): Standing[] {
  const out: { far: number; t: Standing }[] = [];
  for (let pz = Math.floor((z - r) / PLOT); pz <= Math.floor((z + r) / PLOT); pz++)
    for (let px = Math.floor((x - r) / PLOT); px <= Math.floor((x + r) / PLOT); px++) {
      const s = strew(land, layer, px, pz);
      for (let i = 0; i < s.count; i++) {
        const dx = s.at[i * 3] - x, dz = s.at[i * 3 + 2] - z, far = dx * dx + dz * dz;
        if (far <= r * r) out.push({ far, t: taken(s, i) });
      }
    }
  return out.sort((a, b) => a.far - b.far).map((o) => o.t);
}
/** The thing of an id as `idOf` gives it, or null if it does not stand there now. */
export function thingOf(land: Land, id: string): Standing | null {
  const put = putBy(land, id), m = put ? null : /^(\w+)\.(-?\d+)\.(-?\d+)\.(\d+)$/.exec(id);
  // (no land is so wide that it has plots farther out: such a number would stand for a plot that has another)
  if (!put && (!m || !LAYERS.includes(m[1] as Layer) || Math.max(Math.abs(+m[2]), Math.abs(+m[3])) >= 32768)) return null;
  const s = put ? strew(land, put.layer, Math.floor(put.thing.at[0] / PLOT), Math.floor(put.thing.at[1] / PLOT)) : strew(land, m![1] as Layer, Number(m![2]), Number(m![3]));
  for (let i = 0; i < s.count; i++) if (put ? s.names?.[i] === id : s.number[i] === Number(m![4]) && !s.names?.[i]) return taken(s, i);
  return null;
}

const heights = new WeakMap<Country, number>();
/** How much of the sky the crowns of a place shut out, 0 to 1, and how high they stand, metres: from how the woods are laid out and not from the trees, so that far country can be painted by it. */
export function treesOver(land: Land, x: number, z: number): [shut: number, high: number] {
  const l = lieOf(land), here = countriesAt(l, x, z), n = here.n, grove = groveAt(l, x, z);
  let shut = 0, high = 0;
  for (let m = 0; m < n; m++) {
    const c = l.countries[here.at[m]], list = c.kind.stand.trees, much = here.share[m] * (shutAt(c, grove) * 0.92 + c.lone);
    if (!list.length || much <= 0) continue;
    let tall = heights.get(c);
    if (tall === undefined) {
      let s = 0, t = 0;
      for (const [id, share] of list) (s += ((speciesOf(id).height[0] + speciesOf(id).height[1]) / 2) * share), (t += share);
      heights.set(c, (tall = (s / t) * 0.95));
    }
    const left = heightLeaves(l, c, x, z, heightOf(land, x, z));
    (shut += much * left), (high += much * left * tall * lerp(0.35, 1, left));
  }
  if (shut < 0.004) return [0, 0];
  const over = overWater(l, x, z);
  // (no tree stands in water but those that live there; over a brook the crowns of both banks meet)
  if (over < 0.3 && (bodyAt(land, x, z) !== NONE || riversAt(land, x, z).some((r) => r.width / 2 - r.far > 3.5)) && !l.countries[here.at[0]].kind.stand.trees.some(([id]) => (habitOf(id).brink?.[0] ?? 1) < over)) return [0, 0];
  if ((land.model.use && isKept(land, x, z, 1)) || barred(land, 'trees', x, z, 0.3, 3)) return [0, 0];
  return [clamp(shut * smooth(1.3, 0.8, read(land, l.slope, x, z))), high / shut];
}
