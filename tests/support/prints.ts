// Fingerprints of what the core makes: sixteen digits that are the same only where every number is, to the last bit. They hold
// the library to itself from one change to the next, and one written in another language to this one. `tests/prints.json` has
// them, each with what is asked for; docs/DEVELOPMENT.md says how they are reckoned and what the asks mean. The same in
// C++ is in native/src/test: a kind of ask that comes in here comes in there.
import * as env from '../../src/core';
import { doJob, type JobKind, type Land, type Model, type Request, type State, type V2 } from '../../src/core';
import * as maths from '../../src/maths';
import * as noise from '../../src/noise';
import { strewAround } from '../../src/mesh/around';
import { hash, hash2, rng, roll2 } from '../../src/rng';

const plain = (v: object): boolean => Object.getPrototypeOf(v) === Object.prototype;
/** A number of 64 bits is eaten low half first; 0 and -0 are one, and so is whatever is no number. What has no length of its own is told by it; the fields of an object go by the codes of their names, and one that is undefined is not there. */
export function print(v: unknown): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const eat = (n: number): void => {
    (a = Math.imul(a ^ n, 0x01000193)), (a ^= a >>> 15), (b = Math.imul(b ^ n, 0x85ebca6b)), (b ^= b >>> 13);
  };
  const one = new Float64Array(1), two = new Uint32Array(one.buffer), number = (n: number): void => {
    if (n !== n) return eat(0), eat(0x7ff80000);
    (one[0] = n + 0), eat(two[0]), eat(two[1]);
  };
  const see = (v: unknown): void => {
    if (v === undefined || v === null) eat(0);
    else if (typeof v === 'boolean') eat(v ? 1 : 2);
    else if (typeof v === 'number') number(v);
    else if (typeof v === 'string') {
      eat(v.length);
      for (let i = 0; i < v.length; i++) eat(v.charCodeAt(i));
    } else if (v instanceof Float32Array) {
      const w = new Uint32Array(v.buffer, v.byteOffset, v.length);
      eat(w.length);
      for (let i = 0; i < w.length; i++) eat(w[i] === 0x80000000 ? 0 : (w[i] & 0x7fffffff) > 0x7f800000 ? 0x7fc00000 : w[i]);
    } else if (v instanceof Float64Array) eat(v.length), v.forEach(number);
    else if (ArrayBuffer.isView(v)) {
      const n = v as Uint8Array;
      eat(n.length);
      for (let i = 0; i < n.length; i++) eat(n[i]);
    } else if (Array.isArray(v)) eat(v.length), v.forEach(see);
    else if (typeof v === 'object' && plain(v)) {
      const o = v as Record<string, unknown>, keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
      eat(keys.length);
      for (const k of keys) see(k), see(o[k]);
    } else throw new Error(`a ${typeof v === 'function' ? 'function' : v.constructor?.name} has no fingerprint`);
  };
  see(v);
  const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}

/** How a land is made: what is asked for, and what of the plan is other than it came out (a coarser raster; nothing round it). */
export interface LandAsk {
  request: Request;
  cell?: number;
  beyond?: Model['beyond'];
}
/** Numbers drawn for the arguments of a function: so many sets, each argument within its own range, set after set from `rng(seed)`. */
interface Draws {
  seed: number;
  count: number;
  within: [number, number][];
}
const drawn = ({ seed, count, within }: Draws): number[][] => {
  const r = rng(seed);
  return Array.from({ length: count }, () => within.map(([lo, hi]) => r.range(lo, hi)));
};
type Numbers = (...n: number[]) => number;
type Ask = Record<string, any>;
const MATHS = { acos: maths.acos, asin: maths.asin, atan: maths.atan, atan2: maths.atan2, cos: maths.cos, exp: maths.exp, len: maths.len, log: maths.log, pow: maths.pow, sin: maths.sin, smax: maths.smax, smin: maths.smin, smooth: maths.smooth, smoother: maths.smoother, tan: maths.tan } as unknown as Record<string, Numbers>;
const NOISE = { cells2: noise.cells2, fbm2: noise.fbm2, fbm3: noise.fbm3, noise2: noise.noise2, noise3: noise.noise3, ridged2: noise.ridged2 } as unknown as Record<string, (seed: number, o?: unknown) => (...n: number[]) => unknown>;
const modelOf = (request: Request): Model => env.plan(request).model;
const lands = new Map<string, Land>();
/** Made once for all that is asked of it. */
export function landOf(q: LandAsk): Land {
  const k = JSON.stringify(q);
  let l = lands.get(k);
  if (!l) {
    const model = modelOf(q.request);
    lands.set(k, (l = env.shape({ ...model, ...(q.cell ? { grid: { ...model.grid, cell: q.cell } } : {}), ...(q.beyond ? { beyond: q.beyond } : {}) })));
  }
  return l;
}
/** Places in a land, and some past its edge. */
const spots = (l: Land, { seed, count }: { seed: number; count: number }): V2[] => drawn({ seed, count, within: l.model.size.map((s) => [-0.55 * s, 0.55 * s]) as [number, number][] }) as V2[];
const coverOf = (l: Land, x: number, z: number, now?: env.Now): unknown => ((c) => ({ ids: c.ids, shares: c.shares }))(env.coverAt(l, x, z, { now }));
const job = (kind: JobKind) => (q: Ask, land?: Land): unknown => doJob(land!, kind, (q.look ? { ...q, look: env.lookOf(q.look) } : q) as never);
export const TABLES = { BIOMES: env.BIOMES, WORLDS: env.WORLDS, HEAVENS: env.HEAVENS, WEATHERS: env.WEATHERS, SPECIES: env.SPECIES, ROCKS: env.ROCKS, ORES: env.ORES, SURFACE_INFO: env.SURFACE_INFO, LOOKS: env.LOOKS };

/** What answers each kind of ask, from the bottom up: where several differ, the first is the one to look at. Of those `apart`, each field has a print of its own. */
export const MAKES: Record<string, { does: (q: Ask, land?: Land) => unknown; apart?: true }> = {
  maths: { does: (q) => Float64Array.from((q.at as number[][]) ?? drawn(q as Draws), (n) => MATHS[q.fn](...(n as unknown as number[]))) },
  rng: { does: (q) => ((r) => Float64Array.from({ length: q.count }, () => r()))(rng(q.seed)) },
  hash: { does: (q) => (q.names as string[]).map((n) => hash(q.seed, n)) },
  hash2: { does: (q) => ((s: number, far: number) => Array.from({ length: far * far }, (_, k) => [(k % far) - (far >> 1), ((k / far) | 0) - (far >> 1)]).flatMap(([i, j]) => [hash2(s, i, j), roll2(s, i, j)]))(q.seed, q.across) },
  noise: { does: (q) => ((f) => drawn(q as Draws).map((n) => ((v) => (typeof v === 'object' ? { ...v } : v))(f(...n))))(NOISE[q.fn](q.of, q.o)) },
  table: { does: (q) => TABLES[q.name as keyof typeof TABLES] },
  plan: { does: (q) => env.plan(q as Request), apart: true },
  weather: { does: (q) => ((m) => Array.from({ length: q.days }, (_, i) => env.weatherAt(m, i * q.every, (i * 5) % 24)))(modelOf(q.request)) },
  now: { does: (q) => ((m) => { const n = env.now(m, env.stateOf(m, q.state)), r = rng(7); return { ...n, seen: Array.from({ length: 64 }, () => { const a = r() * maths.TAU, y = r.range(-0.2, 1), c = Math.sqrt(1 - Math.min(1, y * y)); return env.skyAt(n.light.sky, [c * maths.cos(a), y, c * maths.sin(a)]); }) }; })(modelOf(q.request)), apart: true },
  // the pictures a sky is drawn from; and what of a moment it is told, look by look
  clouds: { does: () => ({ map: env.cloudPicture().data, block: env.cloudBlock(), high: env.highPicture(), stars: env.starField() }), apart: true },
  sky: { does: (q) => ((m) => { const n = env.now(m, q.goes ? env.advance(m, env.stateOf(m, q.state), q.goes) : env.stateOf(m, q.state)); return { told: ['real', 'painted', 'toon'].map((look) => env.skyTold(m, env.lookOf(look), n, 0.3)), clouds: env.cloudsTold(m, n), mood: env.cloudMood(n), state: n.state }; })(modelOf(q.request)), apart: true },
  // what falls: how a shader is told of it look by look, on a small machine and a large one, from over and under the water; and where each of it is
  fall: { apart: true, does: (q) => ((m) => { const n = env.now(m, env.stateOf(m, q.state)); return { falls: (q.looks as string[]).map((look) => (q.asks as Omit<env.FallAsk, 'look'>[]).map((o) => env.fallOf(n.state, n.wind, { ...o, look: env.lookOf(look) }))), seeds: env.fallSeeds(m.seed, 500) }; })(modelOf(q.request)) },
  land: { does: (_, l) => { const { model: _m, ...rest } = l!; return { ...rest, printOf: env.printOf(l!) }; }, apart: true },
  points: { apart: true, does: (q, l) => {
    const at = spots(l!, q as never), each = (f: (land: Land, x: number, z: number) => unknown): unknown[] => at.map(([x, z]) => f(l!, x, z));
    return { height: each(env.heightAt), ground: each(env.groundAt), bed: each(env.bedAt), ice: each(env.iceAt), body: each(env.bodyAt), normal: each(env.normalAt), open: each(env.openAt), water: each(env.waterAt), cover: at.map(([x, z]) => coverOf(l!, x, z)), country: each(env.countryAt) };
  } },
  ground: { does: job('ground'), apart: true }, country: { does: job('country'), apart: true }, rim: { does: job('rim') }, water: { does: job('water') }, sheets: { does: job('sheets'), apart: true },
  facetfalls: { apart: true, does: (_q, l) => env.fallFacets(l!) },
  facetland: { apart: true, does: (q, l) => ({ ground: env.groundFacets(l!, q.tile), water: env.waterFacets(l!, q.tile), ...Object.fromEntries((['trees', 'rocks'] as const).map((layer) => [`about ${layer}`, env.aboutOf(l!, strewAround(l!, layer, q.tile.i, q.tile.j))])) }) },
  strew: { does: job('strew') },
  // what a renderer knows of them besides: how large a kind is and how far off it is drawn, what is told of each that stands in a plot, and the grass of a square
  things: { apart: true, does: (q) => ((s) => ({ ...s, ranges: (q.fine as env.Fineness[]).map((f) => env.rangesOf(q.layer, s.high, f)), variants: (q.fine as env.Fineness[]).map((f) => env.variantsOf(q.layer, f)), bole: q.layer === 'trees' ? env.boleOf(q.kind) : undefined }))(env.sizesOf(q.layer, q.kind)) },
  coats: { apart: true, does: (q) => ({ nature: (q.kinds as env.Paint['kind'][]).flatMap((kind) => (q.pictures as (string | null)[]).map((p) => env.natureOf({ kind, picture: p ?? undefined }))), leaves: (q.turns as NonNullable<env.Paint['turns']>[]).map((t) => (q.years as number[]).map((y) => env.leavesNow(t, y))) }) },
  own: { apart: true, does: (q, l) => ({ own: env.ownOf(l!, strewAround(l!, q.layer, q.px, q.pz)), kinds: env.kindsIn(l!.model, q.layer) }) },
  tufts: { apart: true, does: (q, l) => ((s) => ({ heights: env.heightsIn(s, q.square), tufts: env.tuftsIn(l!, s, q.square, q.o) }))(strewAround(l!, q.layer, q.px, q.pz)) },
  moment: { apart: true, does: (q, l) => {
    const m = l!.model, n = env.now(m, env.stateOf(m, q.state as Partial<State>)), at = spots(l!, q as never), each = (f: (land: Land, x: number, z: number, n: env.Now) => unknown): unknown[] => at.map(([x, z]) => f(l!, x, z, n));
    return { snow: each(env.snowAt), wet: each(env.wetAt), puddle: each(env.puddleAt), frozen: each(env.frozenAt), wave: each(env.waveOver), facing: each(env.waveNormalOver), water: each(env.waterAt), gust: at.map(([x, z]) => env.gustAt(n, x, z)), cover: at.map(([x, z]) => coverOf(l!, x, z, n)) };
  } },
  patch: { does: (q, l) => ((out) => (env.patchOf(l!, env.patchFrom(q.at[0], q.at[1], q.cell), q.cell, 0, env.PATCH, out), out))(new Float32Array(env.PATCH * env.PATCH * 4)) },
  derive: { does: (_, l) => ({ ...env.derive(l!) }), apart: true },
  solids: { apart: true, does: (q, l) => ({ colliders: env.collidersIn(l!, q.rect), ledges: env.ledgesIn(l!, q.rect) }) },
  heightfield: { does: (q, l) => env.heightfield(l!, q.tile) },
  ways: { apart: true, does: (q, l) => {
    const { has: _, ...reach } = env.reach(l!, q.from), path = env.pathFor(l!, q.from, q.to), rays = spots(l!, { seed: 5, count: 60 });
    return { reach, path: path && { ...path }, route: env.routeFor(l!, q.from, q.to), sites: env.sitesFor(l!, { width: 12, depth: 9, count: 3 }), rays: rays.map(([x, z], i) => env.rayGround(l!, [x, env.heightAt(l!, x, z) + 30, z], [i % 2 ? 0.6 : 0, -0.8, i % 2 ? 0 : 0.6], 300)), sees: rays.map(([x, z]) => env.sees(l!, [q.from[0], env.heightAt(l!, q.from[0], q.from[1]) + 1.7, q.from[1]], [x, env.heightAt(l!, x, z) + 1.7, z])) };
  } },
  plantOf: { does: (q) => Array.from({ length: env.VARIANTS }, (_, i) => env.plantOf(q.species, i)) }, plant: { does: job('plant') },
  rockOf: { does: (q) => Array.from({ length: env.ROCK_VARIANTS }, (_, i) => env.rockOf(q.form, i)) }, rock: { does: job('rock') },
  facets: { apart: true, does: (q) => {
    if (q.of === 'sky') return env.skyFacets(!!q.shut);
    if (q.of === 'cloth') return env.shardCloth(q.side);
    const o = { look: env.lookOf(q.look), lod: Math.min(q.lod, 2), shade: !!q.shade }, m = q.of === 'rock' ? env.rockMesh(q.id, q.variant, q.stone, o as never) : env.plantMesh(q.id, q.variant, o as never);
    return q.lod > 2 ? env.farFacets(m, hash(q.variant, q.id)) : env.thingFacets(m, q.of === 'rock');
  } },
  surface: { does: job('surface') }, leaf: { does: job('leaf') },
};
export const KINDS = Object.keys(MAKES);

export interface Case {
  of: string;
  /** The land it is asked of, by its name in `Prints.lands`. */
  land?: string;
  ask: Ask;
}
export type Given = string | Record<string, string>;
/** What `tests/prints.json` is. */
export interface Prints {
  lands: Record<string, LandAsk>;
  cases: (Case & { gives: Given })[];
}
/** The print of nothing at all, and of an empty list: they say little. */
export const NOTHING: ReadonlySet<string> = new Set([print(null), print([])]);
/** What a case gives today. */
export function givenBy(c: Case, of: Prints['lands']): Given {
  const m = MAKES[c.of];
  if (!m) throw new Error(`no kind of ask "${c.of}"`);
  if (c.land !== undefined && !Object.hasOwn(of, c.land)) throw new Error(`no land "${c.land}"`);
  const v = m.does(c.ask, c.land === undefined ? undefined : landOf(of[c.land]));
  return m.apart && v ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, print(x)])) : print(v);
}
