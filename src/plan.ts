// A request made into a model: what the world, the place and the seed leave open is drawn, what was pinned is kept, and
// what cannot be is refused with the reason. No land is made here, but where something was pinned to the map: then a
// coarse one is tried, and what fails is rolled again.
import { bankOf, biomeOf, BIOMES } from './catalogue/biomes';
import { placeOf, PLACES, placesFor, type Bones, type ParamDef, type PlaceContext, type PlaceDef, type Weathers } from './catalogue/places';
import { tagsOf, worldOf, type World } from './catalogue/worlds';
import type { V2 } from './geom';
import { lookOf } from './look';
import { clamp, cos, len, pow, sin, TAU } from './maths';
import { RULES, type Climate, type Form, type Heavens, type Kind, type Liquid, type Model, type Stand, type Use, type Waters, type Work, type Zone } from './model';
import { record, show, strayWorks, wrongWith } from './planning/check';
import { LIQUIDS, ownOf, under, type Own } from './planning/own';
import { clashes, tryPins } from './planning/pins';
import { PlanError, type Param, type Planned, type Report, type Request } from './request';
import { hash, stream } from './rng';
import { HEAVENS, heavensOf } from './sky/heavens';

/** How often what was pinned to the map is tried with other land. */
const TRIES = 8;
/** The weather and the kinds of place where no world is asked for. */
const PLAIN: Required<Weathers> = { warmth: [8, 13], swing: [7, 11], rain: [0.45, 0.65], latitude: [42, 52] }, ANYWHERE = 'modern';
/** How people keep their land where a request asks for fields and its world has none. */
const FIELDS: Use = { share: 0.4, parcel: 65, crops: [['wheat', 3], ['pasture', 4], ['plough', 2]], bounds: 'hedge', lay: 'patch' };

/** What it is made for, settled once for however many tries. */
interface Settled {
  request: Request;
  seed: number;
  world?: World;
  own: Own;
  place: PlaceDef;
  size: V2;
  grid: Model['grid'];
}

export function plan(request: Request): Planned {
  const conflicts = wrongWith(request);
  if (!record(request as unknown)) throw new PlanError(conflicts);
  const whole = !conflicts.length, seed = typeof request.seed === 'number' && Number.isFinite(request.seed) ? request.seed : 1, world = typeof request.world === 'string' ? worldOf(request.world) : undefined, sides = sidesOf(request.size), found = placeFor(request, seed, world, sides);
  if (typeof found === 'string') throw new PlanError([...conflicts, ...(whole ? [found] : [])]);
  const place = found, ask = sides ?? [place.size.usual, place.size.usual];
  for (const s of new Set(ask)) if (!(s >= place.size.least && s <= place.size.most)) conflicts.push(`${place.label} is made from ${place.size.least} to ${place.size.most} m a side, not ${s} m`);
  // a whole number of tiles a side, and a raster fine enough for the place and coarse enough for the machine
  const size = ask.map((s) => Math.max(64, Math.round(s / 64) * 64)) as V2, long = Math.max(...size), cell = long <= 256 ? 1 : long <= 1024 ? 2 : long <= 2048 ? 4 : long <= 4096 ? 8 : 16;
  const settled: Settled = { request, seed, world, own: request.world === undefined ? (place.own ?? {}) : ownOf(request.world), place, size, grid: { cell, step: request.step ?? (long <= 4096 ? 1 : 2) } };
  if (record(request.waters as unknown)) conflicts.push(...wrongWaters(request.waters!, size));
  conflicts.push(...strayWorks(request.works, size));
  if (record(request.params as unknown)) conflicts.push(...wrongParams(place, request.params!, size));
  if (whole && request.look !== undefined) try {
    lookOf(request.look);
  } catch (e) {
    conflicts.push((e as Error).message);
  }
  // (pins that make no sense by themselves are not held against one another)
  const pins = conflicts.some((c) => c.includes('constraints')) ? [] : (request.constraints ?? []);
  conflicts.push(...clashes(pins, size));
  if (conflicts.length) throw new PlanError(conflicts);

  const report: Report = { chose: {}, attempts: 1, rolled: [], soft: [] };
  if (!pins.length) return { model: plain(modelOf(settled, seed, report.chose)), report };
  // the best of the tries is kept for what is only wished for: what was pinned hard must hold in it
  let best: { model: Model; chose: Report['chose']; missed: (string | null)[]; hard: number; soft: number } | null = null;
  for (let n = 0; n < TRIES; n++) {
    const chose: Report['chose'] = {}, bare = modelOf(settled, n ? hash(seed, `again/${n}`) : seed, chose), { model, missed } = tryPins(bare, pins, { thirsty: n >= TRIES / 2 && request.waters?.rivers === undefined && request.waters?.lakes === undefined });
    const hard = pins.filter((p, i) => !p.soft && missed[i]).length, soft = pins.filter((p, i) => p.soft && missed[i]).length;
    report.attempts = n + 1;
    if (!best || hard < best.hard || (hard === best.hard && soft < best.soft)) best = { model, chose, missed, hard, soft };
    if (!hard && !soft) break;
    report.rolled.push(...missed.flatMap((w) => (w ? [`${n + 1}: ${w}`] : [])));
  }
  if (best!.hard) throw new PlanError(best!.missed.flatMap((w, i) => (w && !pins[i].soft ? [`${w} (${TRIES} lands tried)`] : [])));
  (report.chose = best!.chose), (report.soft = pins.flatMap((constraint, i) => (constraint.soft ? [{ constraint, met: !best!.missed[i], ...(best!.missed[i] ? { why: best!.missed[i]! } : {}) }] : [])));
  return { model: plain(best!.model), report };
}
/** As it is after it was written down and read again: nothing in it is shared with the request, and nothing is there that JSON does not have. */
const plain = (model: Model): Model => JSON.parse(JSON.stringify(model)) as Model;

/** The sides asked for, if they are numbers at all. */
const sidesOf = (size: unknown): V2 | undefined => (typeof size === 'number' ? [size, size] : Array.isArray(size) && size.length === 2 && size.every((s) => typeof s === 'number') ? (size as V2) : undefined);
/** The kind of place asked for; or one the world is at home in that can be so large; or why there is none. */
function placeFor(request: Request, seed: number, world: World | undefined, sides?: V2): PlaceDef | string {
  if (request.place !== undefined) return PLACES.find((p) => p.id === request.place) ?? `there is no place ${show(request.place)}`;
  const all = placesFor(world?.id ?? ANYWHERE), fit = all.filter(([p]) => !sides || sides.every((s) => s >= p.size.least && s <= p.size.most));
  if (fit.length) return stream(seed, 'place').weighted(fit);
  return `none of the places of ${world?.label ?? 'the present day'} is made ${sides!.join(' x ')} m: ${all.map(([p]) => `${p.id} ${p.size.least} to ${p.size.most}`).join(', ')}`;
}

const tidy = (v: number): number => Math.round(v * 100) / 100;
/** How far a number of a place (its word, or its definition) goes at a size: what the seed draws it from, and what a request may say. Null for one that is no number, or that the place does not have. */
export function endsOf(of: PlaceDef | string, param: string, size: number | V2): { drawn: V2; may: V2 } | null {
  const place = typeof of === 'string' ? placeOf(of) : of, d: ParamDef | undefined = Object.hasOwn(place.params, param) ? place.params[param] : undefined;
  if (!d?.range) return null;
  const k = d.grows ? pow(clamp((typeof size === 'number' ? size : Math.min(...size)) / place.size.usual, 0.02, 50), d.grows) : 1, [a, b] = [d.range[0] * k, d.range[1] * k], small = Math.min(1, k * 1.25);
  return { drawn: [a, b], may: [tidy(Math.min((d.pin?.[0] ?? d.range[0] / 2) * small, a)), tidy(Math.max((d.pin?.[1] ?? d.range[1] * 2) * small, b))] };
}
function wrongParams(place: PlaceDef, given: Record<string, unknown>, size: V2): string[] {
  const out: string[] = [], names = Object.keys(place.params);
  for (const [name, v] of Object.entries(given)) {
    const d = Object.hasOwn(place.params, name) ? place.params[name] : undefined;
    if (v === undefined) continue;
    if (!d) out.push(`${place.label} has no parameter "${name}": it has ${names.join(', ') || 'none'}`);
    else if (d.range) {
      const [lo, hi] = endsOf(place, name, size)!.may, pair = Array.isArray(v);
      const ends = pair ? v : [v], fine = (pair ? v.length === 2 : true) && ends.every((x) => typeof x === 'number' && Number.isFinite(x));
      if (!fine) out.push(`"${name}" of ${place.label} is a number, or [least, most], not ${show(v)}`);
      else if (pair && v[0] > v[1]) out.push(`"${name}" of ${place.label}: ${show(v)} has its least after its most`);
      else if (d.whole && ends.some((x) => !Number.isInteger(x))) out.push(`"${name}" of ${place.label} is a whole number, not ${show(v)}`);
      else if (ends.some((x) => x < lo || x > hi)) out.push(`"${name}" of ${place.label} goes from ${lo} to ${hi}, not ${show(v)}`);
    } else if (d.of) {
      if (typeof v !== 'string' || !d.of.includes(v)) out.push(`"${name}" of ${place.label} is one of ${d.of.join(', ')}, not ${show(v)}`);
    } else if (typeof v !== 'boolean') out.push(`"${name}" of ${place.label} is true or false, not ${show(v)}`);
  }
  return out;
}
/** What is wrong with the rivers and lakes that are said. Whether the ground takes them is not asked: `constraints` are for that. */
function wrongWaters(w: NonNullable<Request['waters']>, size: V2): string[] {
  const out: string[] = [], names = new Set<string>(), point = (p: unknown): p is V2 => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Math.abs(v) <= 1e6), within = ([x, z]: V2): boolean => Math.abs(x) <= size[0] / 2 && Math.abs(z) <= size[1] / 2;
  const each = (list: unknown, key: string, fields: string[], f: (v: Record<string, unknown>, at: string) => void): void => {
    if (list === undefined) return;
    if (!Array.isArray(list) || list.length > 60) return void out.push(`\`waters.${key}\` is a list of 60 at the most, not ${show(list)}`);
    list.forEach((v: unknown, i) => {
      const at = `waters.${key}[${i}]`;
      if (!record(v)) return void out.push(`\`${at}\` is a record of ${fields.join(', ')}, not ${show(v)}`);
      for (const k of Object.keys(v)) if (!fields.includes(k)) out.push(`\`${at}\` has no \`${k}\`: it has ${fields.join(', ')}`);
      if (v.id !== undefined && (typeof v.id !== 'string' || !v.id.trim() || names.has(v.id))) out.push(`\`${at}.id\` is a name of its own, not ${show(v.id)}`);
      names.add(String(v.id)), f(v, at);
    });
  }, number = (v: unknown, at: string, lo: number, hi: number): boolean => (typeof v === 'number' && v >= lo && v <= hi) || (out.push(`\`${at}\` is a number of metres from ${lo} to ${hi}, not ${show(v)}`), false);
  each(w.said, 'said', ['id', 'line', 'width', 'depth'], (v, at) => {
    number(v.width, `${at}.width`, 0.5, 400), v.depth === undefined || number(v.depth, `${at}.depth`, 0.1, 40);
    const line = v.line;
    if (!Array.isArray(line) || line.length < 2 || line.length > 4000 || !line.every(point)) return void out.push(`\`${at}.line\` is two points [x, z] or more, not ${show(line)}`);
    if (!line.some(within)) out.push(`\`${at}\` is all outside the place, which is ${size.join(' x ')} m about its middle`);
    const twice = line.findIndex(([ax, az], i) => i + 1 < line.length && line.some((c, j) => j > i + 1 && j + 1 < line.length && across([ax, az], line[i + 1], c, line[j + 1])));
    if (twice >= 0) out.push(`\`${at}\` crosses itself after its point ${twice}, and water does not`);
  });
  const lakes: { at: V2; radius: number; name: string }[] = [];
  each(w.held, 'held', ['id', 'at', 'radius', 'level'], (v, at) => {
    const fine = number(v.radius, `${at}.radius`, 3, Math.min(...size) / 2);
    v.level === undefined || number(v.level, `${at}.level`, -500, 9000);
    if (!point(v.at) || !within(v.at)) return void out.push(`\`${at}.at\` is a point [x, z] of the place, not ${show(v.at)}`);
    if (!fine) return;
    const here = { at: v.at, radius: v.radius as number, name: at }, other = lakes.find((l) => len(l.at[0] - here.at[0], l.at[1] - here.at[1]) < l.radius + here.radius);
    if (other) out.push(`\`${at}\` and \`${other.name}\` lie over one another: two lakes are one`);
    lakes.push(here);
  });
  return out;
}
/** Whether two stretches of line cross. */
const across = (a: V2, b: V2, c: V2, d: V2): boolean => {
  const side = (p: V2, q: V2, r: V2): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
};
function paramsOf({ place, request, size }: Settled, seed: number): Record<string, Param> {
  const out: Record<string, Param> = {};
  for (const [name, d] of Object.entries(place.params)) {
    const r = stream(seed, `param/${place.id}/${name}`), g = request.params?.[name];
    const drawn = (lo: number, hi: number): number => (d.whole ? clamp(Math.round(lo - 0.49 + (hi - lo + 0.98) * r()), Math.ceil(lo), Math.max(Math.ceil(lo), Math.floor(hi))) : tidy(r.range(lo, hi)));
    out[name] = d.range ? (typeof g === 'number' ? g : drawn(...(Array.isArray(g) ? g : endsOf(place, name, size)!.drawn))) : d.of ? ((g as string | undefined) ?? r.pick(d.of)) : ((g as boolean | undefined) ?? r.chance(d.chance ?? 0.5));
  }
  return out;
}

/** The weather: the request's own over what the place and the world have in common, or the place's where they have nothing. */
function climateOf({ request, world, place }: Settled, seed: number, airless: boolean): Climate {
  const draw = (k: keyof Weathers): number => {
    const held = place.climate?.[k];
    let [lo, hi] = world ? world.climate[k] : (place.usual?.[k] ?? held ?? PLAIN[k]);
    if (held) [lo, hi] = Math.max(lo, held[0]) <= Math.min(hi, held[1]) ? [Math.max(lo, held[0]), Math.min(hi, held[1])] : held;
    return tidy(stream(seed, `climate/${k}`).range(lo, hi));
  }, r = stream(seed, 'climate/wind'), a = r() * TAU;
  return { warmth: draw('warmth'), swing: draw('swing'), rain: airless ? 0 : draw('rain'), latitude: draw('latitude'), wind: { to: [cos(a), sin(a)], speed: tidy(r.range(2, 6)) }, ...given(request.climate) };
}
/** The sky: Earth's (none said), the world's own, or the request's, which may change only some of either. */
function skyOf({ request, own, place }: Settled, seed: number): { name?: string; heavens?: Heavens } {
  const asked = request.heavens, name = typeof asked === 'string' ? asked : own.sky && stream(seed, 'sky').weighted(own.sky.filter(([s]) => HEAVENS[s].air > 0 || !((place.climate?.rain?.[0] ?? 0) > 0.05))), from = name && name !== 'earth' ? heavensOf(name) : undefined;
  if (typeof asked === 'object') return { name: name ?? 'its own', heavens: structuredClone({ ...(from ?? heavensOf({})), ...given(asked) }) };
  return from ? { name, heavens: structuredClone(from) } : {};
}

/** Biomes that live by water: nothing of the kind lives by lava, or where nothing lives. */
const BY_WATER = ['riparian', 'marsh', 'swampwood', 'mangrove', 'oasis'], BARE: Partial<Stand> = { close: 0, trees: [], under: [], thick: 0, small: [], grass: [], sward: 0 };
/** No ground of a drawing stands higher than this. */
const topOf = (forms: readonly Form[]): number => forms.reduce((s, f) => s + (f.kind === 'range' ? Math.max(...f.heights) : 'height' in f ? Math.max(0, f.height) : 0), 0);
/** The most rain there may be where a place has such country, unless its world has it anyhow. */
const DRY: Record<string, number> = { semidesert: 0.25, sagebrush: 0.3, prairie: 0.36, coldsteppe: 0.36 };
/** Which kinds of country it has. */
function kindsOf(s: Settled, bones: Bones, climate: Climate, waters: Waters, stone: string): Kind[] {
  const { request, own } = s, wanted = request.country?.biomes, warm = climate.warmth > 21, { rain } = climate, never = new Set([...(bones.never ?? []), ...(own.never ?? [])]), has = new Set([...(bones.has ?? []), ...(own.has ?? [])]);
  // (the dry hills of the south have gums where those of the north have olives, and dry islands of low latitudes dragon trees on their heights)
  const gums = !own.only && climate.latitude < -15 && climate.warmth > 11, dragons = !own.only && bones.beyond === 'sea' && climate.warmth > 15 && rain < 0.45 && Math.abs(climate.latitude) < 34;
  // (cactuses and Joshua trees are of one continent: scrub near the equator and south of it is thorn and aloe)
  const thorns = !own.only && climate.warmth > 15 && !bones.never?.includes('semidesert') && (climate.latitude < 22 || (rain < 0.35 && !!own.never?.includes('semidesert')));
  // (a dry rise where it rains is a dry meadow and no desert)
  if (!own.only) for (const id in DRY) if (rain > DRY[id] && !has.has(id)) never.add(id);
  if (gums) never.add('drywood');
  if (thorns) never.add('semidesert');
  const made: Record<string, boolean> = { gumwood: gums, dragonheath: dragons, thornland: thorns, beach: waters.sea && !warm, palmshore: waters.sea && warm, riparian: rain > 0.12, marsh: rain > 0.35, mangrove: waters.sea && warm && rain > 0.35, oasis: rain < 0.25 && climate.warmth > 14 };
  const natural = (id: string, only?: string): boolean => {
    if (BY_WATER.includes(id) && (waters.of !== 'water' || own.only)) return false;
    if (own.only) return own.only.includes(id) || (only !== undefined && (has.has(id) || made[id]));
    return !never.has(id) && (only === undefined || has.has(id) || !!made[id]);
  };
  const all = BIOMES.filter((b) => (wanted ? wanted.includes(b.id) : natural(b.id, b.only))), ids = new Set(all.map((b) => b.id));
  // (where rivers have banks, those of every country a river could run through, as high as this place goes)
  if (ids.has('riparian')) for (let y = 0, top = topOf(bones.forms); y <= top; y += 25) ids.add(bankOf(all.filter((b) => b.only !== 'made'), climate.warmth, rain, y));
  return BIOMES.filter((b) => ids.has(b.id)).map((b) => ({ biome: b.id, stand: { ...b.stand, ...bones.stand, ...own.stand, ...(own.only && !own.only.includes(b.id) ? BARE : {}), ...given(request.country?.stand) }, stone }));
}
/** What a request says of the water: each river and lake with a name, and a river with a depth. */
const watersOf = (w: Request['waters'] = {}): Partial<Waters> => ({
  ...w,
  said: w.said?.map((r, i) => ({ id: r.id ?? `said/${i + 1}`, line: r.line, width: r.width, depth: r.depth ?? tidy(clamp(0.35 * Math.sqrt(r.width), 0.3, 8)) })),
  held: w.held?.map((l, i) => ({ id: l.id ?? `held/${i + 1}`, at: l.at, radius: l.radius, ...(l.level === undefined ? {} : { level: l.level }) })),
});
/** What a request says of something, without what it names and leaves undefined. */
const given = <T extends object>(v: T | undefined): Partial<T> => Object.fromEntries(Object.entries(v ?? {}).filter(([, x]) => x !== undefined)) as Partial<T>;
/** What a drawing draws needs no more digits than a millimetre, and a kept model is read by people. */
const rounded = <T>(v: T): T => (typeof v === 'number' ? ((Math.round(v * 1000) / 1000 || 0) as T) : Array.isArray(v) ? (v.map(rounded) as T) : record(v) ? (Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, rounded(x)])) as T) : v);

function modelOf(settled: Settled, seed: number, chose: Report['chose']): Model {
  const { name: sky, heavens } = skyOf(settled, seed), s = { ...settled, own: under(settled.own, sky) }, { request, world, own, place, size, grid } = s, airless = heavens?.air === 0, climate = climateOf(s, seed, airless), params = paramsOf(s, seed), dry = !!own.dry && !request.waters;
  Object.assign(chose, { place: place.id, size: size.join(' x '), ...params, ...(sky ? { sky } : {}) });
  const c: PlaceContext = { size, least: Math.min(...size), seed, climate, dry, rng: (name) => stream(seed, `place/${name}`), num: (n) => params[n] as number, yes: (n) => params[n] as boolean, word: (n) => params[n] as string }, bones = rounded(place.bones(c));
  const stone = request.country?.stone ?? stream(seed, 'stone').weighted(own.stones ?? bones.stones ?? [['granite', 3], ['limestone', 2], ['sandstone', 1], ['slate', 1]]);
  const of: Liquid = request.waters?.of ?? (own.of && !bones.waters.sea ? stream(seed, 'liquid').weighted(own.of) : bones.waters.of);
  const waters: Waters = { ...bones.waters, ...own.water, ...(dry ? { rivers: 0, lakes: 0, said: [], held: [] } : {}), of, ...(of === 'water' ? {} : LIQUIDS[of]), ...given(watersOf(request.waters)) };
  const kinds = kindsOf(s, bones, climate, waters, stone), zones: Zone[] = [], patches = own.patch ?? (bones.wild || bones.forms.some((f) => f.kind === 'range') ? undefined : world?.patch), patch = patches && !request.country?.biomes ? stream(seed, 'patch').weighted(patches) : '', wild = kinds.filter((k) => biomeOf(k.biome).only !== 'made');
  for (const q of [...(patch ? [patchOf(c, patch)] : []), ...(bones.zones ?? []), ...(request.zones ?? [])]) {
    zones.push({ id: q.id, outline: q.outline, fade: q.fade ?? 24, ...(q.warmth === undefined ? {} : { warmth: q.warmth }), ...(q.rain === undefined ? {} : { rain: q.rain }) });
    // (a zone that names no country but changes something of it has the country of the place, changed)
    const list = q.biomes ? q.biomes.map((id): Kind => ({ biome: id, stand: { ...biomeOf(id).stand, ...(own.only && !own.only.includes(id) && id !== patch ? BARE : {}) }, stone })) : q.stand || q.stone ? wild : [];
    for (const k of list) kinds.push({ ...k, stand: { ...k.stand, ...given(q.stand) }, stone: q.stone ?? k.stone, zone: q.id });
  }
  const works: Work[] = [...(bones.things?.length ? [{ id: 'place', kind: 'put' as const, things: bones.things.map((t, i) => ({ id: `place/${t.kind}/${i + 1}`, ...t })) }] : []), ...(request.works ?? [])], use = useOf(s, bones, seed);
  chose.stone = stone;
  return {
    v: 1, rules: RULES, grid, place: place.id, ...(world ? { world: world.id } : {}), tags: [...new Set([...(world ? tagsOf(world) : []), ...(request.tags ?? [])])], seed, size, climate, forms: bones.forms, age: bones.age, waters,
    beyond: request.beyond ?? bones.beyond ?? 'same', kinds, zones, ...(use ? { use } : {}), ...(heavens ? { heavens } : {}), works, gone: request.gone ?? [], look: typeof request.look === 'string' ? { id: request.look } : (request.look ?? { id: 'natural' }),
    // (a morning in the middle of summer, on whichever half of the globe)
    state: { day: climate.latitude < -5 ? 355 : 172, hour: 10.5, weather: weatherOf(world, climate, airless, seed), ...given(request.state) },
  };
}
/** Another country in a part of the place, off its middle. */
function patchOf(c: PlaceContext, biome: string): NonNullable<Request['zones']>[number] {
  const r = c.rng('patch'), a = r() * TAU, R = c.least * r.range(0.16, 0.28), [x, z] = [cos(a) * c.size[0] * 0.27, sin(a) * c.size[1] * 0.27], f = r() * TAU, n = 18;
  return rounded({ id: 'place/patch', biomes: [biome], fade: 40, outline: Array.from({ length: n }, (_, i): V2 => {
    const t = (i / n) * TAU, q = R * (1 + 0.22 * sin(2 * t + f) + 0.13 * cos(3 * t - f));
    return [x + cos(t) * q, z + sin(t) * q];
  }) });
}
function useOf({ request, world }: Settled, bones: Bones, seed: number): Use | undefined {
  const w = world?.use, r = stream(seed, 'use');
  if (request.use === false || (!request.use && (!w || bones.wild))) return undefined;
  return { ...(w ? { share: tidy(r.range(...w.share)), parcel: tidy(r.range(...w.parcel)), crops: w.crops.map(([id, v]): [string, number] => [id, v]), bounds: r.pick(w.bounds), lay: r.pick(w.lay) } : FIELDS), ...given(request.use) };
}
/** The weather it is first seen in: of its world's, what can be where it is as it is. */
function weatherOf(world: World | undefined, { warmth, swing, rain }: Climate, airless: boolean, seed: number): string {
  if (airless) return 'clear';
  const can = (world?.weather ?? []).filter(([id]) => !((id === 'snow' && warmth + swing > 4) || ((id === 'dust' || id === 'sandstorm') && rain > 0.35)));
  return can.length ? stream(seed, 'weather').weighted(can) : 'fair';
}
