// Whether a request makes sense by itself, before anything is planned: it may come out of a file, off the net or from a
// machine that writes JSON, so nothing about it is taken for granted. Everything wrong with it is said at once, by its path.
import { BIOMES } from '../catalogue/biomes';
import { AGES, CULTURES, GENRES, WORLDS } from '../catalogue/worlds';
import { PLACES } from '../catalogue/places';
import { SPECIES } from '../flora';
import type { V2 } from '../geom';
import { LOOKS } from '../look';
import { len } from '../maths';
import { ROCKS } from '../rocks';
import { HEAVENS } from '../sky/heavens';
import { WEATHERS } from '../sky/weather';
import { SURFACE_INFO } from '../surface/ids';

type Say = (what: string) => void;
type Check = (v: unknown, at: string, say: Say) => void;
/** Metres from the middle beyond which nothing is anywhere. */
const FAR = 1e6;

export const show = (v: unknown): string => {
  const s = typeof v === 'bigint' || typeof v === 'function' || typeof v === 'symbol' ? String(v) : (JSON.stringify(typeof v === 'number' && !Number.isFinite(v) ? String(v) : v) ?? 'undefined');
  return s.length > 48 ? `${s.slice(0, 45)}...` : s;
};
export const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

const num = (lo = -FAR, hi = FAR, what = 'a number'): Check => (v, at, say) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) say(`\`${at}\` is ${what}${lo > -FAR || hi < FAR ? ` from ${lo} to ${hi}` : ''}, not ${show(v)}`);
};
const word = (list: () => readonly string[], what: string): Check => (v, at, say) => {
  const all = list();
  if (typeof v !== 'string' || !all.includes(v)) say(`\`${at}\`: there is no ${what} ${show(v)}${all.length <= 60 ? `, there are ${all.join(', ')}` : near(v, all)}`);
};
/** The nearest words there are, for one that is spelt wrong. */
function near(v: unknown, all: readonly string[]): string {
  if (typeof v !== 'string' || v.length > 40) return '';
  const pairs = (s: string): Set<string> => new Set(Array.from({ length: s.length + 1 }, (_, i) => ` ${s} `.slice(i, i + 2))), own = pairs(v.toLowerCase()), like = all.map((w): [string, number] => {
    const p = pairs(w);
    return [w, [...p].filter((q) => own.has(q)).length / Math.max(p.size, own.size)];
  }).filter(([, s]) => s > 0.4).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return like.length ? `; ${like.map(([w]) => w).join(', ')} are near it` : '';
}
const words = (...of: string[]): Check => (v, at, say) => {
  if (typeof v !== 'string' || !of.includes(v)) say(`\`${at}\` is one of ${of.join(', ')}, not ${show(v)}`);
};
const name: Check = (v, at, say) => {
  if (typeof v !== 'string' || !v.trim() || v.length > 120) say(`\`${at}\` is a name, not ${show(v)}`);
};
const flag: Check = (v, at, say) => {
  if (typeof v !== 'boolean') say(`\`${at}\` is true or false, not ${show(v)}`);
};
const color: Check = (v, at, say) => {
  if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) say(`\`${at}\` is a colour as #rrggbb, not ${show(v)}`);
};
/** A list, each of whose things is checked; of a long one that is all wrong only the first few are told. */
const list = (item: Check, least = 0, what = 'thing', most = 20000): Check => (v, at, say) => {
  if (!Array.isArray(v)) return say(`\`${at}\` is a list, not ${show(v)}`);
  if (v.length < least) return say(`\`${at}\` needs ${count(least, what)} or more, and has ${v.length}`);
  if (v.length > most) return say(`\`${at}\` has ${v.length} ${what}s, more than the ${most} it may have`);
  let told = 0;
  for (let i = 0; i < v.length && told < 4; i++) item(v[i], `${at}[${i}]`, (s) => (told++, say(s)));
};
const point: Check = (v, at, say) => {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number' && Math.abs(x) <= FAR)) say(`\`${at}\` is a point [x, z] in metres, not ${show(v)}`);
};
const points = list(point, 2, 'point'), ring = list(point, 3, 'point'), isPoint = (v: unknown): boolean => Array.isArray(v) && typeof v[0] === 'number';
/** The point of a list that lies farthest from its first, and how far off that is. */
const farthest = (v: V2[]): [V2, number] => v.reduce<[V2, number]>((m, p) => ((d) => (d > m[1] ? [p, d] : m))(len(p[0] - v[0][0], p[1] - v[0][1])), [v[0], 0]);
const sound = (check: Check, v: unknown, at: string, say: Say): v is V2[] => {
  let ok = true;
  check(v, at, (s) => ((ok = false), say(s)));
  return ok;
};
/** Less than this is no length and no breadth, metres: a click without a drag. */
const LEAST = 0.01;
const line: Check = (v, at, say) => {
  if (sound(points, v, at, say) && farthest(v)[1] < LEAST) say(`\`${at}\` goes nowhere: all its points are at ${show(v[0])}`);
}, outline: Check = (v, at, say) => {
  if (!sound(ring, v, at, say)) return;
  const [a] = v, [b, far] = farthest(v);
  if (far < LEAST || v.every((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) < LEAST * far)) say(`\`${at}\` has nothing inside it: all its points lie on one line`);
};
/** Outlines with their holes. (A ring by itself is what is mostly given for one.) */
const mpoly: Check = (v, at, say) => (Array.isArray(v) && isPoint(v[0]) ? say(`\`${at}\` is a list of outlines, each a list of rings (\`[[ring]]\` for one without a hole), not a ring`) : list(list((r, p, tell) => (isPoint(r) ? tell(`\`${p}\` is a ring, not a point: \`${at}\` is \`[[ring]]\` for one without a hole`) : ring(r, p, tell)), 1, 'ring'), 1, 'outline')(v, at, say));
const either = (a: (v: unknown) => boolean, yes: Check, no: Check): Check => (v, at, say) => (a(v) ? yes : no)(v, at, say);
const isNumber = (v: unknown): boolean => typeof v === 'number';
/** A record: these fields, none else, and those of `need` there. */
const fields = (of: Record<string, Check>, ...need: string[]): Check => (v, at, say) => {
  if (!record(v)) return say(`\`${at || 'the request'}\` is a record of ${Object.keys(of).join(', ')}, not ${show(v)}`);
  const under = (k: string): string => (at ? `${at}.${k}` : k);
  for (const k of need) if (v[k] === undefined) say(`\`${under(k)}\` is missing`);
  for (const [k, x] of Object.entries(v)) if (x !== undefined) Object.hasOwn(of, k) ? of[k](x, under(k), say) : say(`${at ? `\`${at}\`` : 'a request'} has no \`${k}\`: it has ${Object.keys(of).join(', ')}`);
};
const pair = (first: Check, second: Check, what: string): Check => (v, at, say) => (Array.isArray(v) && v.length === 2 ? (first(v[0], `${at}[0]`, say), second(v[1], `${at}[1]`, say)) : say(`\`${at}\` is ${what}, not ${show(v)}`));

const ids = (all: () => readonly { id: string }[]) => (): string[] => all().map((x) => x.id), species = ids(() => SPECIES), rocks = ids(() => ROCKS), biome = word(ids(() => BIOMES), 'biome');
const surface = word(() => SURFACE_INFO.filter((s) => s.on === 'ground').map((s) => s.id), 'surface of ground'), wall = word(() => SURFACE_INFO.map((s) => s.id), 'surface');
const share = num(0, 1), shares = (of: () => string[], what: string): Check => list(pair(word(of, what), num(0, 1e6), `a ${what} and its share`), 0, 'pair', 200);
const loose = fields({ share, of: shares(rocks, 'form of rock') }, 'share', 'of');
const stand = fields({ close: share, trees: shares(species, 'plant'), under: shares(species, 'plant'), thick: share, small: shares(species, 'plant'), grass: shares(species, 'plant'), sward: share, rocks: loose, stones: loose });
const country = { biomes: list(biome, 1, 'biome', 60), stand, stone: surface };
const wind: Check = (v, at, say) => {
  const said: string[] = [];
  point(v, at, (s) => said.push(s));
  if (!said.length && Math.abs(len(...(v as [number, number])) - 1) > 1e-6) said.push(`\`${at}\` is a unit vector [x, z], and ${show(v)} is ${Math.round(len(...(v as [number, number])) * 1000) / 1000} long`);
  said.forEach(say);
};

const skirt = either(isNumber, num(0, 500), fields({ slope: num(1, 80) }, 'slope')), positive = num(0.01, FAR, 'a number of metres'), layer = words('trees', 'under', 'rocks', 'stones', 'small', 'grass');
const WORKS: Record<string, Check> = {
  level: of({ outline, y: num(), skirt, wall, margin: num(0, 100) }, 'outline', 'skirt'),
  way: of({ line, width: positive, skirt, surface, even: share, ys: list(either((v) => v === null, () => {}, num()), 0, 'height'), grade: num(0.001, 2), bank: list(num(-1, 1)), loop: flag, over: words('gap', 'ford', 'fill') }, 'line', 'width', 'skirt', 'surface'),
  pit: of({ outline, y: num(), depth: positive, water: num() }, 'outline', 'depth'),
  pool: of({ outline, level: num(), depth: positive, edge: num(0, 500), wall }, 'outline', 'depth', 'edge'),
  channel: of({ line, width: positive, depth: positive, sides: num(0, 500), water: either(isNumber, num(), words('joins')), surface }, 'line', 'width', 'depth', 'sides'),
  lay: of({ outline: mpoly, surface, edge: num(0, 500) }, 'outline', 'surface'),
  raise: of({ outline, by: num(-1000, 1000), skirt: num(0, 1000) }, 'outline', 'by', 'skirt'),
  clear: of({ outline: mpoly, layers: list(layer, 1, 'layer', 6), margin: num(0, 1000) }, 'outline'),
  cover: of({ outline, y: num(), height: positive }, 'outline', 'y', 'height'),
  put: of({ things: list(fields({ id: name, kind: word(() => [...species(), ...rocks()], 'plant or rock'), variant: num(0, 1e6), at: point, y: num(), turn: num(), scale: num(0.01, 100) }, 'id', 'kind', 'at')) }, 'things'),
};
function of(more: Record<string, Check>, ...need: string[]): Check {
  return fields({ id: name, of: name, kind: name, ...more }, 'id', ...need);
}
/** Metres past the edge of a place that somebody may still build: as far as the country round it is made as the place is. */
const PAST = 512;
/** Which works, of those that are `asked` about, go so far outside a place that nobody ever comes there: a road may go out over the edge, and is worked out metre by metre as far as it goes. */
export function strayWorks(works: unknown, size: readonly [number, number], asked: (i: number) => boolean = () => true): string[] {
  const far = (v: unknown): unknown[] | undefined => (isPoint(v) ? (Math.abs((v as number[])[0]) > size[0] / 2 + PAST || Math.abs((v as number[])[1]) > size[1] / 2 + PAST ? (v as unknown[]) : undefined) : Array.isArray(v) ? v.reduce<unknown[] | undefined>((f, p) => f ?? far(p), undefined) : undefined);
  return listed(works).flatMap((w, i) => {
    if (!record(w) || !asked(i)) return [];
    const key = w.line ? 'line' : w.outline ? 'outline' : 'things', p = far(key === 'things' && Array.isArray(w.things) ? w.things.map((t) => (record(t) ? t.at : null)) : w[key]);
    return p ? [`\`works[${i}].${key}\` goes to ${show(p)}, more than ${PAST} m outside the place, which is ${size.join(' x ')} m about its middle`] : [];
  });
}
const twice = (v: readonly unknown[], what: string, say: Say): void => {
  const seen = new Set<unknown>();
  for (const x of v) if (record(x) && typeof x.id === 'string') seen.has(x.id) ? say(`two ${what} are called ${show(x.id)}`) : seen.add(x.id);
};
const listed = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []), thingsOf = (works: readonly unknown[]): readonly unknown[] => works.flatMap((w) => (record(w) ? listed(w.things) : []));

const byKey = (key: string, all: Record<string, Check>, what: string): Check => (v, at, say) => {
  const k = record(v) ? v[key] : undefined;
  if (typeof k === 'string' && Object.hasOwn(all, k)) all[k](v, at, say);
  else say(`\`${at}\` is ${what}: its \`${key}\` is one of ${Object.keys(all).join(', ')}, not ${show(k)}`);
};

const at = point, soft = flag, PINS: Record<string, Check> = {
  peak: fields({ place: name, at, height: num(1, 9000), radius: num(5, 20000), soft }, 'at'), lake: fields({ place: name, at, radius: num(3, 8000), soft }, 'at', 'radius'),
  river: fields({ place: name, line, width: num(0.5, 400), soft }, 'line'), clearing: fields({ place: name, at, radius: num(2, 1000), soft }, 'at', 'radius'),
}, forbid = fields({ forbid: words('water', 'trees', 'steep'), within: ring, slope: num(1, 80), soft }, 'forbid', 'within');

const work = byKey('kind', WORKS, 'a work');
/** Looked at where it is laid down (`wrongWaters` of `plan.ts`). */
const later: Check = () => {};
const REQUEST = fields({
  place: word(ids(() => PLACES), 'place'), world: word(ids(() => WORLDS), 'world'), tags: list(word(() => [...AGES, ...CULTURES, ...GENRES], 'tag')), seed: num(-9e15, 9e15, 'a whole number'),
  size: either(isNumber, num(1, FAR), pair(num(1, FAR), num(1, FAR), 'metres a side, or [along x, along z]')),
  // (which parameters there are is the place's to say)
  params: (v, p, say) => void (record(v) || say(`\`${p}\` is a record of the place's parameters, not ${show(v)}`)),
  climate: fields({ warmth: num(-150, 80), swing: num(0, 60), rain: share, latitude: num(-90, 90), wind: fields({ to: wind, speed: num(0, 60) }, 'to', 'speed') }),
  country: fields(country), zones: list(fields({ ...country, id: name, outline: ring, fade: num(0, 5000), warmth: num(-100, 100), rain: num(-1, 1) }, 'id', 'outline'), 0, 'zone', 200),
  waters: fields({ of: words('water', 'lava', 'tar', 'acid', 'methane'), clear: num(0, 1000), tint: color, rivers: share, lakes: share, said: later, held: later }), beyond: words('same', 'sea', 'ranges', 'void'),
  heavens: either((v) => typeof v === 'string', word(() => Object.keys(HEAVENS), 'sky'), fields({
    air: num(0, 10), day: color, edge: color, dusk: color, tilt: num(0, 90), hours: num(0.1, 1e5), days: num(0.1, 1e6), gravity: num(0, 100),
    bodies: list(fields({ id: name, kind: words('sun', 'moon', 'planet'), size: num(0.001, 120), color, light: num(0, 100), lag: num(-1e5, 1e5), rings: flag, fixed: list(num(-1, 1), 3, 'number', 3) }, 'id', 'kind', 'size', 'color', 'light', 'lag'), 0, 'body', 40),
  })),
  step: (v, p, say) => void ([0.5, 1, 2].includes(v as number) || say(`\`${p}\` is 0.5, 1 or 2 metres, not ${show(v)}`)),
  constraints: list((v, p, say) => (record(v) && v.forbid !== undefined ? forbid(v, p, say) : byKey('place', PINS, 'a pin, or something that is forbidden')(v, p, say)), 0, 'constraint', 200),
  use: either((v) => v === false, () => {}, fields({ share, parcel: num(4, 2000), crops: list(pair(name, num(0, 1e6), 'a crop and its share'), 1, 'crop', 60), bounds: words('hedge', 'wall', 'ditch', 'trees', 'none'), lay: words('patch', 'strip', 'square', 'terrace') })),
  works: list(work), gone: list(fields({ layer, at }, 'layer', 'at'), 0, 'thing', 1e6),
  look: either((v) => typeof v === 'string', word(ids(() => LOOKS), 'look'), fields({ id: word(ids(() => LOOKS), 'look'), set: (v, p, say) => void (record(v) || say(`\`${p}\` is a record of sliders, not ${show(v)}`)), paints: (v, p, say) => (record(v) ? Object.entries(v).forEach(([k, c]) => (wall(k, p, say), color(c, `${p}.${k}`, say))) : say(`\`${p}\` is a record of surfaces and their colours, not ${show(v)}`)) }, 'id')),
  state: fields({ day: num(-1e6, 1e6), hour: num(0, 24), weather: word(() => Object.keys(WEATHERS), 'weather') }),
});

/** Everything that is wrong with a request, each said in a sentence; none if it can be planned. What the place it asks for makes of its parameters and its size is not looked at here. */
export function wrongWith(request: unknown): string[] {
  const all: string[] = [], say: Say = (s) => void (all.includes(s) || all.push(s));
  REQUEST(request, '', say);
  if (!record(request)) return all;
  twice(listed(request.works), 'works', say), twice(listed(request.zones), 'zones', say), twice(thingsOf(listed(request.works)), 'things', say);
  if (typeof request.seed === 'number' && !Number.isInteger(request.seed)) say(`\`seed\` is a whole number, not ${show(request.seed)}`);
  for (const [i, z] of listed(request.zones).entries()) for (const b of record(z) ? listed(z.biomes) : []) if (BIOMES.some((x) => x.id === b && x.only === 'made')) say(`\`zones[${i}].biomes\`: water, salt or the sea makes "${b}" where it is, and no zone can`);
  return all;
}
/** What is wrong with a list of works for a place so large, as far as those go that are `asked` about: each by itself, where it lies, and what two of the list have in common. */
export function wrongWorks(works: unknown, size: readonly [number, number], asked: (i: number) => boolean = () => true): string[] {
  const all: string[] = [], say: Say = (s) => void (all.includes(s) || all.push(s));
  if (!Array.isArray(works)) return [`\`works\` is a list, not ${show(works)}`];
  let some = false;
  works.forEach((w, i) => asked(i) && ((some = true), work(w, `works[${i}]`, say)));
  if (some) strayWorks(works, size, asked).forEach(say), twice(works, 'works', say), twice(thingsOf(works), 'things', say);
  return all;
}
