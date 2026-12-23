// A model made into land: its bones raised, worn by water, ice and frost, its rivers and lakes found, and what kind of country
// each part of it is. No chance is left here and no clock is read: the same model gives the same land to the last digit.
//
// The country round the place is worn first, on a coarse raster four times as wide; then the place, from a coarse raster to
// its own, each taking over what the last one came to. So great valleys are laid out while a step of the wear is cheap.
import { RULES, type Model } from '../model';
import { hash } from '../rng';
import { clamp, lerp } from '../maths';
import { comesIn, meet, outskirts, wideFrame } from './beyond';
import { fields } from './climate';
import { Flow } from './flow';
import { firnLine, laidOn, scour, standing, type Standing } from './ice';
import { formersOf, raise, steepness, type Frame } from './raise';
import { blur, cubic, grain, linear } from './raster';
import { carve, clayOf } from './rock';
import { keepSaid, refill, rivers, runDown } from './rivers';
import { lay } from './sample';
import type { Land } from './types';
import { bodies, hold, openOf, pools, shut } from './waters';
import { apron, bedsOf, cutBeds, edgeOf, lean, lift, seaOf, wear, type Ground, type WearOptions } from './wear';

export * from './types';
export { beyondAt } from './beyond';
export { firnLine } from './ice';
export { landFrom, packLand, printOf } from './pack';
export { bedAt, bodyAt, evenly, groundAt, heightAt, iceAt, LATTICE, ledgeAt, levelAt, normalAt, openAt, riverAt, riversAt, squareOpen, stepOf, tileOf, turnTo, wallsOf, waterAt, wildAt, withGone, withWorks, worksFor, type Footprint, type OnRiver, type Placed, type Wall } from './sample';
export { coverAt, type Cover, type CoverOptions } from './cover';

export interface ShapeOptions {
  /** Told how far it is, 0 to 1, and at what. */
  tell?: (share: number, what: string) => void;
  /** Make land of a model of other rules all the same: it will not be the land it was. */
  anyway?: boolean;
}
/** Points a raster has past the edge of the place while it is worn, so that nothing done at a raster's edge is seen. */
const PAST = 8;

export function shape(model: Model, o: ShapeOptions = {}): Land {
  if (typeof (model as Model | undefined)?.rules !== 'number' || !Array.isArray(model.forms)) throw new Error('this is no model: give it `plan(request).model`');
  if (model.rules !== RULES && !o.anyway) throw new Error(`this model was made for rules ${model.rules} and these are rules ${RULES}: its land would not be where it was`);
  const { cell } = model.grid, { size, age } = model, tell = o.tell ?? (() => {}), long = Math.max(...size), formers = formersOf(model), seed = hash(model.seed, 'wear');
  // (soft clay in beds is cut into gullies everywhere; hard rock and turf let the water run on for longer)
  const clay = clayOf(model), gully = lerp(1, 0.3, clay), much = 3.6 * age.water * Math.sqrt(age.water), how: Omit<WearOptions, 'turns' | 'much' | 'seed' | 'fill' | 'rise' | 'raw'> = { spring: (28 + long / 60) * (28 + long / 60) * gully * gully, long, beds: bedsOf(model), clay };
  type Worn = Ground & { raw: Float32Array };
  const start = (f: Frame): Worn => {
    const r = raise(formers, f), N = f.nx * f.nz;
    return { ...r, raw: Float32Array.from(r.h), sea: new Uint8Array(N), open: new Uint8Array(N), own: new Float32Array(N).fill(f.cell * f.cell) };
  };
  /** Settles where the sea stands, where water leaves and what comes in, with what the last raster found of it. */
  const settle = (g: Ground, from?: Worn): void => {
    g.sea = seaOf(g.h, g, model.waters.sea);
    const shut = keepSaid(model, g);
    if (from) {
      const flow = (runDown(from), new Flow(from.nx, from.nz).route(from.h, from)), area = flow.gather(from.own, new Float32Array(from.h.length)), i = (k: number): number => k % g.nx, j = (k: number): number => (k - (k % g.nx)) / g.nx, by = (2.6 * from.cell) / g.cell;
      // (what comes in by the side of a river that was said to come in there is that river, found on the other raster)
      for (const [k, a] of comesIn(from, flow, area, g)) if (!g.forced || (g.forced[k] < 0 && !shut.some((s) => g.forced![s] >= 0 && Math.max(Math.abs(i(s) - i(k)), Math.abs(j(s) - j(k))) < by))) (g.own[k] += a), shut.push(k);
    }
    g.open = openOf(g, shut, from ? from.cell * 1.5 : 0);
    // (a river that was said leaves where it was said to, whatever comes in beside it: shut in, its whole bed would be a lake)
    const rim = new Uint8Array(g.h.length);
    edgeOf(g.nx, g.nz, (k) => void (rim[k] = 1));
    for (const way of g.ways ?? []) if (rim[way[way.length - 1]]) g.open[way[way.length - 1]] = 1;
  };

  const bare = (g: Frame): Uint8Array => new Uint8Array(g.nx * g.nz);
  let last: Worn | null = null, wide: Worn | null = null, wideIce: Standing | null = null, comes: ((g: Ground) => [number, number][]) | null = null, scoured = age.ice <= 0, c = cell;
  while (c * 2 <= long / 128 && size.every((s) => Number.isInteger(s / (c * 2)))) c *= 2;
  if (model.beyond !== 'void') {
    tell(0.02, 'raising the country round');
    wide = start(wideFrame(model));
    outskirts(model, wide, wide.h), hold(model, wide), settle(wide);
    tell(0.08, 'wearing the country round');
    if (much > 0) wear(model, wide, { ...how, turns: 14, much, fill: 0.05, rise: 0.95, seed, raw: wide.raw });
    // (the ice comes when the valleys are there; the place's own valleys are scoured on a finer raster than this)
    const w = wide, before = { ...wide, h: Float32Array.from(wide.h) }, old = scour(model, wide, []);
    if (old) comes = (g) => comesIn(w, old.flow, old.fed, { ...g, sea: bare(g) });
    wideIce = standing(model, wide.h, wide, [], null), (last = before);
  }
  for (; ; c /= 2) {
    tell(c > cell ? 0.25 : 0.45, `raising at ${c} m`);
    const g = start({ nx: Math.round(size[0] / c) + 1 + 2 * PAST, nz: Math.round(size[1] / c) + 1 + 2 * PAST, cell: c }), { nx, nz } = g;
    if (last) {
      // what the wear has done so far, laid on finer bones; read a little askew, or its valleys would show the grid they were cut on
      const from = last, wx = grain(hash(model.seed, 'warp/x'), g, from.cell * 5, 0.5), wz = grain(hash(model.seed, 'warp/z'), g, from.cell * 5, 0.5), mx = (from.nx - 1) / 2, mz = (from.nz - 1) / 2;
      for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
        const x = (i - (nx - 1) / 2) * c, z = (j - (nz - 1) / 2) * c, u = x / from.cell + mx + wx[k] * 1.3, v = z / from.cell + mz + wz[k] * 1.3, was = cubic(from.raw, from.nx, from.nz, u, v), now = cubic(from.h, from.nx, from.nz, u, v), d = (now - was) / (2 * from.cell);
        // (where much was worn away, the small unevenness of the bones went with it)
        g.h[k] = now + (g.h[k] - was) / (1 + d * d);
        if (!scoured || age.ice <= 0) continue;
        (g.keep[k] = Math.max(g.keep[k], clamp(linear(from.keep, from.nx, from.nz, u, v)))), (g.rock[k] = Math.max(g.rock[k], clamp(linear(from.rock, from.nx, from.nz, u, v))));
      }
    }
    hold(model, g), settle(g, last ?? undefined);
    tell(c > cell ? 0.3 : 0.5, `wearing at ${c} m`);
    if (much > 0) wear(model, g, { ...how, turns: last ? (c > cell ? 8 : 5) : 14, much: last ? much * 0.25 : much, fill: last ? 0.15 : 0.05, rise: last ? 0.6 : 0.95, seed: hash(seed, `${c}`), raw: g.raw });
    if (!scoured && (c <= long / 256 || c <= cell)) {
      const was = Float32Array.from(g.h);
      scour(model, g, comes?.(g) ?? []), (scoured = true);
      refill(g, was);
      g.sea = seaOf(g.h, g, model.waters.sea);
      for (let k = 0; k < g.sea.length; k++) if (g.sea[k]) g.open[k] = 1;
      wear(model, g, { ...how, turns: 4, much: 0.12, fill: 0.1, rise: 0, seed: hash(seed, 'after the ice'), raw: g.raw });
    }
    if (much > 0) lift(g, g.raw, long, 1), apron(g, long, clamp(age.loose * 1.5) * (1 - clay));
    last = g;
    if (c <= cell) break;
  }
  const g = last!, { nx: mx } = g, nx = g.nx - 2 * PAST, nz = g.nz - 2 * PAST, N = nx * nz, cut = (f: Float32Array): Float32Array => {
    const p = new Float32Array(N);
    for (let j = 0; j < nz; j++) p.set(f.subarray((j + PAST) * mx + PAST, (j + PAST) * mx + PAST + nx), j * nx);
    return p;
  };
  tell(0.72, 'cutting the rock');
  // (what was drawn up may stand too steep for any rock, but where beds hold it)
  if (much > 0 && !how.beds) lean(g.h, g, () => steepness(60) * cell);
  // (loose country has no faces to cut)
  carve(model, g, (k) => clamp((much > 0 ? 1.6 * (0.95 - age.loose) : 0) + g.rock[k]));
  tell(0.75, 'finding the water');
  const late = raise(formers, { nx, nz, cell }, 'rock', cut(g.h)), more = (a: Float32Array, b: Float32Array): Float32Array => a.map((v, k) => Math.max(v, b[k]));
  const place: Worn = { nx, nz, cell, h: late.h, keep: more(late.keep, cut(g.keep)), rock: more(late.rock, cut(g.rock)), raw: g.raw, sea: new Uint8Array(0), open: new Uint8Array(0), own: new Float32Array(N).fill(cell * cell) };
  const windy = formers.some((f) => f.late === 'sand'), sand = windy ? Float32Array.from(place.h) : null;
  if (sand) {
    // (sand laid over ground slips where the two together stand too steep)
    const under = Float32Array.from(place.h), most = steepness(33) * cell;
    raise(formers, place, 'sand', place.h), sand.set(place.h);
    lean(sand, place, () => most);
    for (let k = 0; k < N; k++) if (place.h[k] > under[k]) place.h[k] = Math.max(under[k], sand[k]);
    for (let k = 0; k < N; k++) sand[k] = Math.max(0, place.h[k] - under[k]);
  }
  if (how.beds) {
    const flow = new Flow(nx, nz).route(place.h, { open: openOf({ ...place, sea: bare(place) }, [], 0) });
    cutBeds(place, how.beds, flow.gather(place.own, new Float32Array(N)), how.spring);
  }
  hold(model, place);
  const ice = iceNow(g, place, wideIce, wide);
  // (water runs over the ice, and what is cut or filled is ground)
  for (let k = 0; k < N; k++) place.h[k] += ice[k];
  settle(place, g);
  const lying = pools(model, place, ice), found = rivers(model, place, lying, ice);
  shut(place, lying, found);
  const body = bodies(place, lying.lakes, lying.lakeOf);
  tell(0.88, 'telling country from country');
  let farIce: Float32Array | undefined;
  if (wide) {
    // (valleys one point wide are too sharp for what is seen from afar)
    // what is laid last goes on past the edge too, as far as so coarse a raster can hold it
    raise(formers, wide, 'rock', wide.h);
    if (windy) raise(formers, wide, 'sand', wide.h);
    const { h } = wide, bed = blur(h, wide.nx, wide.nz, 1), top = wideIce?.top;
    if (top) farIce = top.map((y, k) => Math.max(0, y - h[k]));
    for (let k = 0; k < h.length; k++) h[k] = h[k] > 0 || !model.waters.sea ? lerp(h[k], bed[k], 0.7) + (farIce ? farIce[k] : 0) : h[k];
    meet(model, wide, place);
  }
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < N; k++) (high = Math.max(high, place.h[k])), (place.h[k] -= ice[k]), (low = Math.min(low, place.h[k]));
  const f = fields(model, place, ice, lying, found, wide);
  // (what the wind laid is loose to its foot)
  if (sand) for (let k = 0; k < N; k++) f.soil[k] = Math.max(f.soil[k], sand[k]);
  const land: Land = { model, nx, nz, cell, step: model.grid.step, height: place.h, ice, body, drain: Float32Array.from(lying.area, (a) => a / 1e6), soil: f.soil, damp: f.damp, open: f.open, kind: f.kind, rivers: found, lakes: lying.lakes, low, high, laid: [], ...(f.beyond ? { beyond: { ...f.beyond, ...(farIce ? { ice: farIce } : {}) } } : {}) };
  tell(0.97, 'laying works');
  const laid = lay(land, model.works);
  tell(1, 'done');
  return { ...land, laid };

  /** The ice that stands on the place, reckoned on a raster of some 256 points a side and laid on the ground of its own. */
  function iceNow(g: Ground, place: Ground, round: Standing | null, wide: Ground | null): Float32Array {
    if (firnLine(model.climate) > 9000) return new Float32Array(N);
    const by = Math.max(1, Math.round(long / 256 / cell)), past = Math.floor(PAST / by), frame: Frame = { nx: Math.floor((nx - 1) / by) + 1 + 2 * past, nz: Math.floor((nz - 1) / by) + 1 + 2 * past, cell: cell * by }, bed = new Float32Array(frame.nx * frame.nz);
    for (let j = 0, k = 0; j < frame.nz; j++) for (let i = 0; i < frame.nx; i++, k++) bed[k] = g.h[(PAST + (j - past) * by) * mx + PAST + (i - past) * by];
    const to = { ...frame, h: bed, sea: bare(frame) }, now = standing(model, bed, frame, round && wide ? comesIn(wide, round.run.flow, round.run.fed, to) : [], round);
    return now ? laidOn(now, place.h, place) : new Float32Array(N);
  }
}
