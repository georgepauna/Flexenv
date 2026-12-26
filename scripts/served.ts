// What a server asks of a place in C++ (native/src/test/served.cpp: `flexenv.h` alone, no view) held to what the TypeScript says of it.
import { collidersIn, derive, floorAt, groundAt, LAYERS, ledgesIn, now, plan, shape, stateOf, thingOf, thingsNear, waterAt, withGone, withWorks, type Floors, type Land, type Request, type V2 } from '../src/index';

const square = (x: number, z: number, w: number, d = w): V2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
/** Fields with their hedges, works of every kind that stops a body, lakes that freeze, a sea, steep rock with streams in it; and what grows in two worlds. */
const REQUESTS: Request[] = [
  {
    place: 'hills', world: 'medieval', seed: 3, size: 512, works: [
      { id: 'yard', kind: 'level', outline: square(10, -20, 24, 16), skirt: 0, wall: 'limestone' }, { id: 'cellar', kind: 'pit', outline: square(6, -20, 5, 4), depth: 2.5 },
      { id: 'pond', kind: 'pool', outline: square(-40, 30, 18, 12), depth: 1.6, edge: 2 }, { id: 'road', kind: 'way', line: [[-80, 60], [0, 66], [80, 50]], width: 4, skirt: 2, surface: 'track' },
      { id: 'stones', kind: 'put', things: [{ id: 'block', kind: 'boulder', at: [30, 20], scale: 1.4 }, { id: 'log', kind: 'log', at: [44, 0] }] },
    ],
  },
  { place: 'lakeland', seed: 4, size: 512 }, { place: 'island', seed: 2, size: 512 }, { place: 'cliffs', seed: 5, size: 512 }, { place: 'valley', world: 'fantasy', seed: 6, size: 512 }, { place: 'downs', world: 'ironage', seed: 7, size: 512 },
];
export const asked = REQUESTS.map(({ works, ...request }) => JSON.stringify(request) + (works ? `\t${JSON.stringify(works)}` : ''));

/** As `things` in the C++: a tree felled, and a stump put where it stood. */
function thingsOf(land: Land): unknown {
  const tree = thingsNear(land, 'trees', 0, 0, 250)[0], [x, , z] = tree.at, far = (t: { at: readonly number[] }): number => (t.at[0] - x) * (t.at[0] - x) + (t.at[2] - z) * (t.at[2] - z);
  const here = (l: Land): unknown => ({ near: LAYERS.flatMap((layer) => thingsNear(l, layer, x, z, 30)).sort((a, b) => far(a) - far(b)), tree: thingOf(l, tree.id), solid: collidersIn(l, [x - 30, z - 30, x + 30, z + 30]) });
  const felled = withGone(land, [{ layer: tree.layer, at: [x, z] }]), cut = withWorks(felled.land, [...felled.land.model.works, { id: 'felled', kind: 'put', things: [{ id: 'felled/1', kind: 'stump', at: [x, z] }] }]);
  return { before: here(land), fell: felled.dirty, felled: here(felled.land), put: cut.dirty, cut: here(cut.land), saved: cut.land.model };
}
function toldOf(request: Request): unknown {
  const land = shape(plan(request).model), game = derive(land), [x0, z0, x1, z1] = game.bounds.rect, step = (x1 - x0) / 96, high = Math.floor(((z1 - z0) / (x1 - x0)) * 96) + 1;
  const winter = now(land.model, stateOf(land.model, { day: 15, hour: 9, weather: 'clear' })), near = [-90, -90, 90, 90] as const;
  const deck: Floors = (x, z, from) => (Math.abs(x) < 20 && Math.abs(z) < 20 && from > 40 ? { y: 40.5, on: 'deck' } : null), points = Array.from({ length: 97 * high }, (_, k): V2 => [x0 + (k % 97) * step, z0 + Math.floor(k / 97) * step]);
  const some = points.filter((_, k) => k % 7 === 0), ground = points.map(([x, z]) => groundAt(land, x, z));
  return {
    game, ground, water: points.map(([x, z]) => waterAt(land, x, z)?.level ?? null), winter: points.map(([x, z]) => waterAt(land, x, z, winter)?.level ?? null), wet: some.map(([x, z]) => waterAt(land, x, z, winter)),
    floors: some.flatMap(([x, z], k) => [floorAt(land, x, z), floorAt(land, x, z, ground[k * 7] + 0.4, winter), floorAt(land, x, z, 41, undefined, deck)]), colliders: collidersIn(land, [...near]), ledges: ledgesIn(land, [...near]), things: thingsOf(land),
  };
}
/** Where two of them are first other than one another. */
function other(a: unknown, b: unknown, at: string): string | null {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b ? null : `${at}: ${JSON.stringify(a)} in C++ and ${JSON.stringify(b)} in TypeScript`;
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    const is = other((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`);
    if (is) return is;
  }
  return null;
}
/** What the program said of each request, beside the TypeScript: what is wrong with it, and how much was looked at. */
export function held(said: string[], known: (what: string, make: () => string) => string = (_, make) => make()): { wrong: string[]; told: string } {
  const lines = said.flatMap((s) => s.trim().split(/\r?\n/)), wrong: string[] = [], n = { heights: 0, wet: 0, colliders: 0, ledges: 0, marks: 0, things: 0 };
  if (lines.length !== REQUESTS.length) return { wrong: [`${lines.length} answers to ${REQUESTS.length} requests: ${said.join('\n').slice(0, 300)}`], told: '' };
  REQUESTS.forEach((request, i) => {
    const a = JSON.parse(lines[i]), is = other(a, JSON.parse(known(`${i}`, () => JSON.stringify(toldOf(request)))), `${request.place}/${request.seed}`);
    if (is) wrong.push(is);
    const { before, felled } = a.things, of = before.tree.id, its = (at: typeof before): number => at.solid.filter((c: { of: string }) => c.of === of).length;
    if (!its(before) || its(felled) || felled.tree || felled.near.length !== before.near.length - 1) wrong.push(`${request.place}/${request.seed}: ${of} was felled and is not gone`);
    n.heights += a.ground.length, n.wet += a.water.filter((l: number | null) => l !== null).length, n.colliders += a.colliders.length, n.ledges += a.ledges.length, n.marks += a.game.marks.length, n.things += a.things.before.near.length;
  });
  return { wrong, told: `${REQUESTS.length} places as a server asks for them: ${n.heights} heights, ${n.wet} of them under water, ${n.colliders} colliders, ${n.ledges} ledges, ${n.marks} marks and ${n.things} things that grow and lie round a tree that is felled` };
}
