// How a land meets a structure and a body, as docs/CONTRACT.md says it. The siblings' shapes are written out here by hand
// and nothing of theirs is imported: what breaks this breaks a game that uses all three.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boxed, collidersIn, derive, floorAt, footing, groundAt, ledgesIn, now, reach, routeFor, shape, sitesFor, stateOf, strew, waterAt, withWorks, WORLDS, worksFor, type Collider, type Land, type Site } from '../src';
import { openAt } from '../src/land/sample';
import { modelOf } from './support/cover';

// ---- as Flexitect has it ----
type V2 = [number, number];
type P3 = [number, number, number];
type MPoly = V2[][][];
interface Of {
  role: 'wall' | 'lintel' | 'rail' | 'step' | 'post' | 'prop' | 'floor' | 'leaf';
  of: string;
  storey: number;
}
type HouseCollider = Of & ({ shape: 'box'; at: P3; size: P3; yaw: number } | { shape: 'cylinder'; at: P3; radius: number; height: number } | { shape: 'prism'; outline: MPoly; y: number; thick: number });
interface Walk {
  step: number;
  surfaces: { kind: 'floor' | 'step'; storey: number; y: number; shape: MPoly }[];
  stairs: { id: string; origin: P3; dir: P3; top: P3; rise: number; run: number; count: number; width: number }[];
}
interface House {
  bounds: { min: P3; max: P3 };
  colliders: HouseCollider[];
  walk: Walk;
  ground: { kind: 'earth' | 'paving' | 'water'; of: string; shape: MPoly }[];
  pits?: { of: string; outline: V2[]; depth: number; water?: number }[];
  spaces: { id: string; storey: number; y: number; height: number; outline: V2[] }[];
}
const rect = (x0: number, z0: number, x1: number, z1: number): V2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], poly = (r: V2[]): MPoly => [[r]];
/** A house of 8 by 6 m, its door in the front (+Z): a floor 0.3 m up with a step to it, a cellar under half of it with a flight down, an upper floor that stands out over the street, a yard behind with a pond. */
const HOUSE: House = {
  bounds: { min: [-4, -2.4, -9], max: [4, 6, 4.4] },
  colliders: [
    { shape: 'box', at: [-3.85, 0, 0], size: [0.3, 2.8, 6], yaw: 0, role: 'wall', of: 'west', storey: 0 },
    { shape: 'box', at: [3.85, 0, 0], size: [0.3, 2.8, 6], yaw: 0, role: 'wall', of: 'east', storey: 0 },
    { shape: 'box', at: [0, 0, -2.85], size: [8, 2.8, 0.3], yaw: 0, role: 'wall', of: 'back', storey: 0 },
    { shape: 'box', at: [-2.3, 0, 2.85], size: [3.4, 2.8, 0.3], yaw: 0, role: 'wall', of: 'front', storey: 0 },
    { shape: 'box', at: [2.3, 0, 2.85], size: [3.4, 2.8, 0.3], yaw: 0, role: 'wall', of: 'front', storey: 0 },
    { shape: 'cylinder', at: [3.4, 0, 3.6], radius: 0.3, height: 0.9, role: 'prop', of: 'barrel', storey: 0 },
    { shape: 'prism', outline: poly(rect(-4, -3, 4, 3)), y: 0.3, thick: 0.3, role: 'floor', of: 'floor', storey: 0 },
  ],
  walk: {
    step: 0.35,
    surfaces: [
      { kind: 'floor', storey: 0, y: 0.3, shape: [[rect(-3.7, -2.7, 3.7, 2.7), rect(-3, -2.2, -2, 1.2)], [rect(-0.6, 2.7, 0.6, 3)]] },
      { kind: 'step', storey: 0, y: 0.15, shape: poly(rect(-0.8, 3, 0.8, 3.3)) },
      { kind: 'floor', storey: -1, y: -2.3, shape: poly(rect(-3.7, -2.7, 0, 2.7)) },
      { kind: 'floor', storey: 1, y: 3.1, shape: poly(rect(-3.7, -2.7, 3.7, 4)) },
    ],
    stairs: [{ id: 'down', origin: [-2.5, -2.3, -2], dir: [0, 0, 1], top: [-2.5, 0.3, 1.2], rise: 0.2, run: 0.246, count: 13, width: 1 }],
  },
  ground: [{ kind: 'paving', of: 'path', shape: poly(rect(-0.8, 3.3, 0.8, 4.4)) }, { kind: 'earth', of: 'yard', shape: poly(rect(-4, -9, 4, -3)) }],
  pits: [{ of: 'cellar', outline: rect(-3.85, -2.85, 0.15, 2.85), depth: 2.4 }],
  spaces: [{ id: 'hall', storey: 0, y: 0.3, height: 2.5, outline: rect(-3.7, -2.7, 3.7, 2.7) }],
};
const inRing = (r: V2[], x: number, z: number): boolean => r.reduce((c, [ax, az], i) => {
  const [bx, bz] = r[(i + r.length - 1) % r.length];
  return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !c : c;
}, false), inPoly = (m: MPoly, x: number, z: number): boolean => m.some((p) => p.reduce((c, r) => c !== inRing(r, x, z), false));
/** Its own `groundAt`: the highest floor or tread one can step up to; where all are higher, the lowest; null where it has none. */
function structureAt(w: Walk, x: number, z: number, from = Infinity): number | null {
  const all = w.surfaces.filter((s) => inPoly(s.shape, x, z)).map((s) => s.y);
  for (const s of w.stairs) {
    const dx = x - s.origin[0], dz = z - s.origin[2], u = dx * s.dir[0] + dz * s.dir[2], v = Math.abs(dx * s.dir[2] - dz * s.dir[0]);
    if (v <= s.width / 2 && u >= 0 && u <= s.run * s.count) all.push(s.origin[1] + s.rise * Math.min(s.count, Math.floor(u / s.run) + 1));
  }
  if (!all.length) return null;
  const under = all.filter((y) => y <= from + w.step + 1e-6);
  return under.length ? Math.max(...under) : Math.min(...all);
}
/** Its own `placeGame`, as far as it is needed here. */
function placed(h: House, at: P3, turn: number, id: string): House {
  const c = Math.cos(turn), s = Math.sin(turn), p2 = ([x, z]: V2): V2 => [at[0] + x * c + z * s, at[2] - x * s + z * c], p3 = ([x, y, z]: P3): P3 => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c], shape = (m: MPoly): MPoly => m.map((p) => p.map((r) => r.map(p2)));
  return {
    ...h,
    colliders: h.colliders.map((k) => ({ ...(k.shape === 'box' ? { ...k, at: p3(k.at), yaw: k.yaw + turn } : k.shape === 'cylinder' ? { ...k, at: p3(k.at) } : { ...k, outline: shape(k.outline), y: k.y + at[1] }), of: `${id}/${k.of}` })),
    walk: { step: h.walk.step, surfaces: h.walk.surfaces.map((f) => ({ ...f, y: f.y + at[1], shape: shape(f.shape) })), stairs: h.walk.stairs.map((t) => ({ ...t, origin: p3(t.origin), top: p3(t.top), dir: [t.dir[0] * c + t.dir[2] * s, t.dir[1], -t.dir[0] * s + t.dir[2] * c] })) },
  };
}

// ---- as Flexoid has it ----
interface Vec {
  x: number;
  y: number;
  z: number;
}
type BodySolid = { at: Vec; size: Vec; yaw?: number } | { at: Vec; radius: number; height: number };
interface Terrain {
  ground(x: number, z: number, from?: number): number;
  near?(at: Vec, reach: number): { kind: 'ledge'; a: Vec; b: Vec; inward: Vec; depth: number }[];
  solids?(): BodySolid[];
}
const vec = (x: number, y: number, z: number): Vec => ({ x, y, z });

// ---- what a game writes between them: docs/CONTRACT.md has this very code ----
/** Higher over the feet than this a floor is gone under, and no wall. */
const HEAD = 1.8;
const underfoot = (land: Land, houses: Walk[]) => (x: number, z: number, from = Infinity): number => {
  for (const w of houses) {
    const y = structureAt(w, x, z, from);
    if (y !== null && y < from + HEAD) return y;
  }
  return floorAt(land, x, z, from);
};
function terrainOf(land: Land, houses: House[], about: V2, far: number): Terrain {
  const box: [number, number, number, number] = [about[0] - far, about[1] - far, about[0] + far, about[1] + far], stops = new Set(['wall', 'lintel', 'rail', 'post', 'prop']);
  const solids = [...collidersIn(land, box), ...houses.flatMap((h) => h.colliders)].filter((c) => stops.has(c.role)).map((c): BodySolid => {
    const b = boxed(c as Collider), at = vec(...b.at);
    return b.shape === 'box' ? { at, size: vec(...b.size), yaw: b.yaw } : { at, radius: b.radius, height: b.height };
  });
  const ledges = ledgesIn(land, box).map((l) => ({ kind: 'ledge' as const, a: vec(...l.a), b: vec(...l.b), inward: vec(l.inward[0], 0, l.inward[1]), depth: l.depth }));
  return { ground: underfoot(land, houses.map((h) => h.walk)), solids: () => solids, near: (at, r) => ledges.filter((l) => Math.hypot((l.a.x + l.b.x) / 2 - at.x, (l.a.z + l.b.z) / 2 - at.z) < r + 2) };
}

let hills: Land | null = null;
/** A kilometre of hills with woods and brooks. */
const country = (): Land => (hills ??= shape(modelOf({ warmth: 9, rain: 0.62 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 50, length: 560, crest: 0.3, rough: 0.35 }], undefined, { size: 1024, seed: 3 })));
let made: { wild: Land; land: Land; site: Site; house: House; door: V2; to: (x: number, z: number) => V2 } | null = null;
function village(): NonNullable<typeof made> {
  if (made) return made;
  const wild = country(), { min, max } = HOUSE.bounds, mid: V2 = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
  const site = sitesFor(wild, { width: max[0] - min[0] + 1, depth: max[2] - min[2] + 1 })[0];
  // (a site is told by its middle, and a house need not stand about its own)
  const c = Math.cos(site.turn), s = Math.sin(site.turn), at: P3 = [site.at[0] - mid[0] * c - mid[1] * s, site.at[1], site.at[2] + mid[0] * s - mid[1] * c], to = (x: number, z: number): V2 => [at[0] + x * c + z * s, at[2] - x * s + z * c];
  const works = worksFor(HOUSE, { id: 'house', at: [at[0], at[2]], turn: site.turn, y: at[1] }), once = withWorks(wild, works).land;
  const spawn = derive(once).marks.find((m) => m.kind === 'spawn')!, door = to(0, 5.6), lane = routeFor(once, [spawn.at[0], spawn.at[2]], door, { id: 'lane', width: 2.5 })!;
  return (made = { wild, land: withWorks(once, [...works, ...lane.works]).land, site, house: placed(HOUSE, at, site.turn, 'house'), door, to });
}

describe('a structure on the land', () => {
  it('has level ground to its bounds, its cellar open, its yard and its path laid, and nothing growing in it', () => {
    const { land, wild, site, to } = village(), y = site.at[1];
    for (let i = 0; i < 80; i++) {
      const u = -4 + 8 * ((i * 0.618) % 1), v = -9 + 13.4 * ((i + 0.5) / 80), [x, z] = to(u, v), cellar = u > -3.85 && u < 0.15 && v > -2.85 && v < 2.85;
      expect(openAt(land, x, z), `${u.toFixed(1)}, ${v.toFixed(1)}`).toBe(cellar);
      expect(Math.abs(groundAt(land, x, z) - (cellar ? y - 2.4 : y))).toBeLessThan(0.02);
    }
    expect(footing(land, ...to(0, 3.9)).surface).toBe('paving');
    expect(footing(land, ...to(1, -6)).surface).toBe('dirt');
    expect(openAt(wild, ...to(-2, 0))).toBe(false);
    for (const layer of ['trees', 'under', 'rocks', 'stones', 'grass'] as const) for (let pz = -8; pz < 8; pz++) for (let px = -8; px < 8; px++) {
      if (Math.hypot((px + 0.5) * 64 - site.at[0], (pz + 0.5) * 64 - site.at[2]) > 90) continue;
      const s = strew(land, layer, px, pz);
      for (let i = 0; i < s.count; i++) {
        const dx = s.at[i * 3] - to(0, 0)[0], dz = s.at[i * 3 + 2] - to(0, 0)[1], c = Math.cos(site.turn), n = Math.sin(site.turn), u = dx * c - dz * n, v = dx * n + dz * c;
        expect(u > -4 && u < 4 && v > -9 && v < 4.4, `${layer} at ${u.toFixed(1)}, ${v.toFixed(1)}`).toBe(false);
      }
    }
  });
  it('gives one list of colliders with the land, in the same words', () => {
    const { land, house, site } = village(), box: [number, number, number, number] = [site.at[0] - 30, site.at[2] - 30, site.at[0] + 30, site.at[2] + 30];
    // (that a land's colliders are the house's kind is for the compiler to say)
    const world: HouseCollider[] = [...house.colliders, ...collidersIn(land, box)];
    expect(world.every((c) => ['box', 'cylinder', 'prism'].includes(c.shape) && typeof c.of === 'string' && Number.isFinite(c.storey))).toBe(true);
    // the cellar's sides are the land's, for the house tells none; they end a hand under the edge, for who comes up its stair
    const sides = world.filter((c) => c.of === 'house/cellar' && c.role === 'wall');
    expect(sides.length).toBeGreaterThan(3);
    for (const c of sides) if (c.shape === 'box') expect([c.at[1] < site.at[1] - 2.3, Math.abs(c.at[1] + c.size[1] - (site.at[1] - 0.1)) < 0.05]).toEqual([true, true]);
  });
  it('can be come to from where one begins, and its lane ends at its door', () => {
    const { land, door } = village(), spawn = derive(land).marks.find((m) => m.kind === 'spawn')!, r = reach(land, [spawn.at[0], spawn.at[2]]);
    expect(r.has(...door)).toBe(true);
    expect(land.laid.find((l) => l.work.id === 'lane')!.line!.at(-1)!.map((v) => Math.round(v * 100))).toEqual(door.map((v) => Math.round(v * 100)));
  });
});

describe('a body on the land and in the house', () => {
  it('walks in from the lane, over the step, through the hall and down to the cellar, and never up through a floor', () => {
    const { land, house, site, to } = village(), ground = underfoot(land, [house.walk]), y0 = site.at[1], walk = (path: V2[], from: number): number[] => {
      let y = from;
      const out: number[] = [];
      path.slice(1).forEach(([bu, bv], i) => {
        const [au, av] = path[i], n = Math.ceil(Math.hypot(bu - au, bv - av) / 0.05);
        for (let k = 1; k <= n; k++) {
          const next = ground(...to(au + ((bu - au) * k) / n, av + ((bv - av) * k) / n), y);
          expect(Math.abs(next - y), `at ${(au + ((bu - au) * k) / n).toFixed(2)}, ${(av + ((bv - av) * k) / n).toFixed(2)}`).toBeLessThan(0.36);
          y = next;
        }
        out.push(Math.round((y - y0) * 100) / 100 + 0);
      });
      return out;
    };
    // under the upper storey that stands out over the street it is the paving one walks on, not the floor overhead
    expect(ground(...to(0, 3.7), y0)).toBeCloseTo(y0, 2);
    expect(walk([[0, 5], [0, 3.8], [0, 3.1], [0, 2.8], [0, 1.6], [-2.5, 1.6], [-2.5, -2.1], [-1, -2.4]], ground(...to(0, 5), y0 + 1))).toEqual([0, 0.15, 0.3, 0.3, 0.3, -2.3, -2.3]);
    // beside the house it is the land again
    expect(ground(...to(12, 0), y0)).toBe(floorAt(land, ...to(12, 0), y0));
  });
  it('has the terrain it asks for: ground, what is solid, what it can get up onto', () => {
    const { land, house, site } = village(), t = terrainOf(land, [house], [site.at[0], site.at[2]], 60), all = t.solids!();
    expect(t.solids!()[0]).toBe(all[0]);
    expect(all.length).toBeGreaterThan(house.colliders.length);
    for (const s of all) expect(('size' in s ? [s.at.x, s.at.y, s.at.z, s.size.x, s.size.y, s.size.z] : [s.at.x, s.at.y, s.at.z, s.radius, s.height]).every(Number.isFinite)).toBe(true);
    const rocks = ledgesIn(land, [-500, -500, 500, 500]), l = rocks[0], near = terrainOf(land, [], [l.a[0], l.a[2]], 20).near!(vec(l.a[0], l.a[1], l.a[2]), 3);
    expect(near.length).toBeGreaterThan(0);
    for (const n of near) expect([Math.abs(Math.hypot(n.inward.x, n.inward.z) - 1) < 1e-5, n.inward.y, n.depth > 0.2]).toEqual([true, 0, true]);
  });
  it('knows where it wades, where it swims and where it is carried', () => {
    const land = country(), [r, i] = land.rivers.flatMap((q) => q.line.map((_, k): [typeof q, number] => [q, k])).find(([q, k]) => q.width[k] > 3 && waterAt(land, ...q.line[k])?.kind === 'river')!, [x, z] = r.line[i], w = waterAt(land, x, z)!;
    expect(w.of).toBe(r.id);
    const feet = floorAt(land, x, z, w.level);
    expect(w.level - feet).toBeCloseTo(w.depth, 4);
    expect(Math.hypot(...w.flow)).toBeGreaterThan(0.05);
    // (0.55 of its height is where a body stops wading: 1 m for one of 1.8 m)
    expect(w.depth > 1.8 * 0.55 ? 'swims' : 'wades').toBe('wades');
  });
});

describe('the page that says all this', () => {
  it('names everything there is to ask', () => {
    const page = readFileSync(join(__dirname, '../docs/CONTRACT.md'), 'utf8'), index = readFileSync(join(__dirname, '../src/game/index.ts'), 'utf8');
    const names = [...index.matchAll(/^export (?:\{([^}]+)\}|function (\w+))/gm)].flatMap((m) => (m[1] ?? m[2]).split(',')).map((n) => n.trim()).filter((n) => n && !n.startsWith('type '));
    expect(names.length).toBeGreaterThan(15);
    expect(names.filter((n) => !page.includes(n))).toEqual([]);
    for (const kind of ['summit', 'pass', 'spring', 'mouth', 'meeting', 'fall', 'ford', 'beach', 'cove', 'headland', 'clearing', 'view', 'lake', 'crossing', 'spawn']) expect(page, kind).toContain(`\`${kind}\``);
  });
});

describe('what all three are told', () => {
  it('is the same hour, day and weather as numbers, and the same worlds by the same word', () => {
    const { land } = village(), clock = { time: 90, day: 172, hour: 21.5, weather: 'rain' }, n = now(land.model, stateOf(land.model, clock));
    // a lamp of a structure burns from 17.5 to 0.4 by that hour, and a cloak goes with this wind
    const burns = ([from, to]: [number, number], hour: number): boolean => (from <= to ? hour >= from && hour < to : hour >= from || hour < to);
    expect([n.state.hour, n.state.day, burns([17.5, 0.4], n.state.hour)]).toEqual([21.5, 172, true]);
    expect(JSON.parse(JSON.stringify(n.state))).toEqual(n.state);
    expect(Math.hypot(...n.wind.to)).toBeCloseTo(1, 5);
    expect(n.wind.speed).toBeGreaterThan(0);
    for (const id of ['norse', 'medieval', 'scifi']) expect(WORLDS.some((w) => w.id === id), id).toBe(true);
  });
});
