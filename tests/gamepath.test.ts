// A way for a body over the land as it is: somebody follows it by what a game has to move him, and gets there.
import { describe, expect, it } from 'vitest';
import { derive, floorAt, groundAt, inside, keepOut, openAt, plan, pathFor, rectangle, reach, routeFor, shape, thingsNear, waterAt, withGone, withWorks, type Collider, type Floors, type Land, type P3, type Path, type Request, type V2, type Work } from '../src';
import { boundsNear, isGate } from '../src/fields';
import { roll2 } from '../src/rng';
import { madeLand } from './support/made';

/** Somebody who goes along a way by `keepOut` and `floorAt` alone, two metres in a second: how far from its end he comes to a stop, how high, and how deep he has been in water. */
function walked(land: Land, from: V2 | P3, { line, long }: Path, own?: Floors): { short: number; deep: number; y: number } {
  let x = from[0], z = from[from.length - 1], y = floorAt(land, x, z, from.length === 3 ? from[1] : groundAt(land, x, z), undefined, own), at = 1, deep = 0;
  for (let t = 0; t < long * 40 + 200 && at < line.length; t++) {
    const [tx, tz] = line[at], d = Math.hypot(tx - x, tz - z);
    if (d < 0.05) {
      at++;
      continue;
    }
    const vx = (tx - x) / d, vz = (tz - z) / d, by = Math.min(d, 0.5), [nx, nz] = keepOut(land, [x + vx * Math.min(d, 0.033), y, z + vz * Math.min(d, 0.033)], 0.3, 1.8), h = floorAt(land, nx, nz, y, undefined, own);
    if (h - y > 0.35 || (!own?.(nx + vx * by, nz + vz * by, y) && floorAt(land, nx + vx * by, nz + vz * by, y, undefined, own) - y > 0.64)) break;
    (x = nx), (z = nz), (y = Math.max(h, y - 0.15)), (deep = Math.max(deep, (waterAt(land, x, z)?.level ?? -Infinity) - y));
  }
  const end = line[line.length - 1];
  return { short: Math.hypot(end[0] - x, end[1] - z), deep, y };
}
const spawnOf = (land: Land): V2 => (({ at }) => [at[0], at[2]] as V2)(derive(land).marks.find((m) => m.kind === 'spawn')!);
/** Whether somebody could stand there and take a step to each side. */
const roomy = (land: Land, [x, z]: V2): boolean => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].every(([a, b]) => {
  const y = groundAt(land, x + a, z + b), [px, pz] = keepOut(land, [x + a, y, z + b], 0.3, 1.8);
  return px === x + a && pz === z + b && Math.abs(y - groundAt(land, x, z)) < 0.6;
});

describe('a way for a body', () => {
  const country: [string, Request][] = [
    ['fields between hedges', { place: 'valley', world: 'medieval', seed: 1 }],
    ['a jungle on a mountain', { place: 'jungle', seed: 5 }],
    ['rocks over the sea', { place: 'cliffs', seed: 2 }],
    ['a north wood', { place: 'hills', world: 'norse', seed: 2 }],
    ['a delta', { place: 'delta', seed: 6, size: 1024 }],
  ];
  it.each(country)('is gone along to its end by whoever follows it: %s', (_, request) => {
    const land = shape(plan({ size: 640, ...request }).model), from = spawnOf(land), can = reach(land, from);
    let found = 0, asked = 0;
    const longer: number[] = [];
    for (let i = 0; i < 60 && asked < 12; i++) {
      const a = roll2(9, i, 0) * 2 * Math.PI, r = [50, 120, 260][i % 3], to: V2 = [from[0] + r * Math.cos(a), from[1] + r * Math.sin(a)];
      if (Math.max(Math.abs(to[0]), Math.abs(to[1])) > 310 || !can.has(...to) || (waterAt(land, ...to)?.depth ?? 0) > 0.5 || !roomy(land, to)) continue;
      asked++;
      const p = pathFor(land, from, to);
      if (!p) continue;
      found++;
      expect(Math.hypot(p.line.at(-1)![0] - to[0], p.line.at(-1)![1] - to[1]), `to ${to}`).toBeLessThan(1.6);
      expect(p.line[0]).toEqual(from);
      longer.push(p.long / Math.hypot(to[0] - from[0], to[1] - from[1]));
      const w = walked(land, from, p);
      expect(w.short, `to ${to}`).toBeLessThan(0.06);
      expect(w.deep, `to ${to}`).toBeLessThan(0.95);
    }
    // (some have a river or a cliff to go round, and most have none)
    expect(longer.sort((a, b) => a - b)[longer.length >> 1]).toBeLessThan(1.35);
    expect(asked).toBeGreaterThan(5);
    expect(found).toBeGreaterThan(asked - 2);
  });
  it('is the same whatever was asked before', () => {
    const at = (): Land => shape(plan({ place: 'hills', world: 'norse', seed: 2, size: 384 }).model), one = at(), two = at(), from = spawnOf(one), to: V2 = [-from[0] * 0.6 + 40, -from[1] * 0.6];
    pathFor(two, to, from, { radius: 0.5 }), pathFor(two, [0, 0], from);
    const p = pathFor(one, from, to);
    expect(p).not.toBeNull();
    expect(pathFor(two, from, to)).toEqual(p);
    expect(pathFor(one, from, to)).toEqual(p);
  });
  it('is straight where nothing is in the way, and goes round a wall of the game and in at its door', () => {
    const land = madeLand({ height: () => 10 }), wall = (x: number, z: number, w: number, d: number): Collider => ({ shape: 'box', at: [x, 10, z], size: [w, 3, d], yaw: 0, role: 'wall', of: 'hall', storey: 0 });
    const bare = (a: V2, b: V2): boolean => pathFor(land, a, b)!.line.length === 2;
    // (somewhere with room for a hall among what grows there)
    let c: V2 | null = null;
    for (let i = 0; i < 400 && !c; i++) {
      const [x, z] = [roll2(3, i, 0) * 400 - 200, roll2(3, i, 1) * 400 - 200], ring: V2[] = Array.from({ length: 12 }, (_, k): V2 => [x + 9 * Math.cos((k * Math.PI) / 6), z + 9 * Math.sin((k * Math.PI) / 6)]);
      if (keepOut(land, [x, 10, z], 0.6, 1.8)[0] === x && ring.every((p) => bare([x, z], p) && bare(p, ring[(ring.indexOf(p) + 1) % 12]))) c = [x, z];
    }
    const [x, z] = c!, out: V2 = [x, z - 8], hall = [wall(x, z - 4, 8.2, 0.2), wall(x - 4, z, 0.2, 8), wall(x + 4, z, 0.2, 8), wall(x - 2.4, z + 4, 3.2, 0.2), wall(x + 2.4, z + 4, 3.2, 0.2)], p = pathFor(land, [x, z], out, { solids: hall })!;
    expect(pathFor(land, [x, z], out)!.long).toBeCloseTo(8, 6);
    expect(p.long).toBeGreaterThan(17);
    expect(p.long).toBeLessThan(24);
    expect(p.line.some((q, i) => i > 0 && (q[1] - z - 4) * (p.line[i - 1][1] - z - 4) <= 0 && Math.abs(q[0] - x) < 1)).toBe(true);
    expect(walked(land, [x, z], p).short).toBeLessThan(0.06);
    // (nowhere nearer to a wall than half its own width)
    const near = Math.min(...p.line.slice(1).flatMap(([bx, bz], i) => Array.from({ length: 200 }, (_, k) => {
      const px = p.line[i][0] + ((bx - p.line[i][0]) * k) / 200, pz = p.line[i][1] + ((bz - p.line[i][1]) * k) / 200;
      return Math.min(...hall.map((h) => (h.shape === 'box' ? Math.hypot(Math.max(0, Math.abs(px - h.at[0]) - h.size[0] / 2), Math.max(0, Math.abs(pz - h.at[2]) - h.size[2] / 2)) : 9)));
    })));
    expect(near).toBeGreaterThan(0.27);
    // a body too wide for the door stays in, and one from the far side of a wall without a door out
    expect(pathFor(land, [x, z], out, { solids: hall, radius: 0.9 })).toBeNull();
    expect(pathFor(land, [x, z], out, { solids: [...hall, wall(x, z + 4, 8.2, 0.2)] })).toBeNull();
  });
  it('goes through no deeper water than it wades, and over a bridge that the game has', () => {
    const land = madeLand({ height: (x) => 10 - (Math.abs(x) < 5 ? 1.9 : 0), rivers: [{ id: 'r', line: [[0, -256], [0, 256]], level: [9.6, 9.2], width: 8, depth: 1.5, speed: 0.4 }] }), a: V2 = [-60, 10], b: V2 = [60, -20];
    expect(pathFor(land, a, b)).toBeNull();
    expect(pathFor(land, a, b, { wade: Infinity })!.long).toBeLessThan(130);
    const { land: laid } = withWorks(land, routeFor(land, a, b, { id: 'road' })!.works), [c] = derive(laid).crossings, dx = Math.sin(c.turn), dz = Math.cos(c.turn);
    expect(pathFor(laid, a, b)).toBeNull();
    const deck: Floors = (x, z) => {
      const s = (x - c.at[0]) * dx + (z - c.at[2]) * dz, off = Math.abs((z - c.at[2]) * dx - (x - c.at[0]) * dz);
      return s >= -c.reach[0] && s <= c.reach[1] && off < c.wide / 2 ? { y: c.at[1], on: 'bridge' } : null;
    }, p = pathFor(laid, a, b, { own: deck })!;
    expect(p.long).toBeLessThan(150);
    expect(p.line.some(([x, z], i) => i > 0 && [0.2, 0.4, 0.6, 0.8].some((t) => deck(x + (p.line[i - 1][0] - x) * t, z + (p.line[i - 1][1] - z) * t, 10) !== null))).toBe(true);
    expect(walked(laid, a, p, deck).short).toBeLessThan(0.06);
  });
  const bare: Work = { id: 'bare', kind: 'clear', outline: [[rectangle([0, 0], 500, 500)]] }, wall = (x: number, z: number, w: number, d: number, y = 10): Collider => ({ shape: 'box', at: [x, y, z], size: [w, 2.4, d], yaw: 0, role: 'wall', of: 'hall', storey: 0 });
  it('goes in and out of a house of two storeys and under a bridge, and upstairs for whoever says how high', () => {
    // (a stair goes up along the west wall, and over it the upper floor is open)
    const land = madeLand({ height: () => 10, works: [bare] }), stair = (x: number, z: number): boolean => x < -2.6 && z > -3 && z < 1.5, house = (stairs: boolean): Floors => (x, z, from) => {
      if (Math.abs(x) > 4 || Math.abs(z) > 4) return null;
      const ys = stairs && stair(x, z) ? [10 + Math.floor((1.5 - z) * 3.4) * 0.17] : [10, 12.6], low = ys.filter((y) => y <= from + 0.35), y = low.length ? Math.max(...low) : Math.min(...ys);
      return y < from + 1.8 ? { y, on: 'hall' } : null;
    }, own = house(true), solids = [10, 12.6].flatMap((y) => [wall(0, -4, 8.2, 0.2, y), wall(-4, 0, 0.2, 8, y), wall(4, 0, 0.2, 8, y), wall(-2.4, 4, 3.2, 0.2, y), wall(2.4, 4, 3.2, 0.2, y)]).concat({ ...wall(0, 4, 2, 0.2, 12.6), of: 'window' });
    for (const [a, b] of [[[0, 0], [0, 12]], [[0, 12], [0, 0]]] as V2[][]) {
      const p = pathFor(land, a, b, { own, solids })!;
      expect(p.long).toBeCloseTo(12, 5);
      expect(walked(land, a, p, own).short).toBeLessThan(0.06);
    }
    for (const [a, b] of [[[0, 10, 12], [2, 12.6, -2]], [[2, 12.6, -2], [0, 10, 12]], [[2, 10, -2], [2, 12.6, -2]]] as P3[][]) {
      const p = pathFor(land, a, b, { own, solids })!;
      expect(p, `${a} to ${b}`).not.toBeNull();
      expect(p.line.some((q) => stair(...q))).toBe(true);
      const w = walked(land, a, p, own);
      expect([w.short < 0.06, Math.abs(w.y - b[1]) < 0.1], `${a} to ${b}`).toEqual([true, true]);
    }
    expect(pathFor(land, [2, 12.6, -2], [0, 10, 12], { own: house(false), solids })).toBeNull();
    const deck: Floors = (_, z, from) => (Math.abs(z) < 1.5 && 16 < from + 1.8 ? { y: 16, on: 'bridge' } : null);
    for (const [a, b] of [[[0, 0], [0, 20]], [[0, 20], [0, 0]]] as V2[][]) expect(pathFor(land, a, b, { own: deck })?.long).toBeCloseTo(20, 5);
  });
  it('goes up a stair as steep as houses have them, over a cellar that lies under a room, and down into it', () => {
    // (rise and run of 22 cm; the upper floor is open over the stair, and the lower one over the flight that goes down beside it. As a structure tells them: the highest floor that can be stepped onto, or else the lowest there is)
    const pit = rectangle([-1.5, 0], 5, 7), land = madeLand({ height: () => 10, works: [bare, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 9, 9), y: 10, skirt: 1 }, { id: 'cellar', kind: 'pit', outline: pit, depth: 2.2 }] });
    const flight = (x: number, z: number, x0: number, from: number, down: number): number[] => (x > x0 && x < x0 + 0.9 && z > -1.3 && z < 1.3 ? [Math.max(7.8, from + down * 0.22 * Math.min(12, 1 + Math.floor((1.3 - z) / 0.22)))] : []), own: Floors = (x, z, from) => {
      if (Math.abs(x) > 4 || Math.abs(z) > 4) return null;
      const up = flight(x, z, 2.6, 10, 1), down = flight(x, z, -3.6, 10, -1), ys = [...up, ...down, ...(up.length ? [10] : down.length ? [] : [10, 12.64]), ...(inside(pit, x, z) ? [7.8] : [])], low = ys.filter((y) => y <= from + 0.35), y = low.length ? Math.max(...low) : Math.min(...ys);
      return y < from + 1.8 ? { y, on: 'hall' } : null;
    }, side = (x: number, y: number, l: number): Collider => ({ ...wall(x, 0, 0.1, l, y), of: 'rail' }), solids = [10, 12.64].flatMap((y) => [wall(0, -4, 8.2, 0.2, y), wall(-4, 0, 0.2, 8, y), wall(4, 0, 0.2, 8, y), wall(-2.4, 4, 3.2, 0.2, y), wall(2.4, 4, 3.2, 0.2, y)]).concat({ ...wall(0, 4, 2, 0.2, 12.64), of: 'window' }, side(2.5, 10, 2.6), side(-2.6, 7.8, 2.6), side(2.5, 12.64, 2.6));
    const out: P3 = [0, 10, 12], over: P3 = [-1, 10, -2.6], up: P3 = [-1, 12.64, 2], cellar: P3 = [0, 7.8, 2.5];
    for (const [a, b] of [[out, over], [over, out], [out, up], [up, out], [out, cellar], [cellar, out], [cellar, up]]) {
      const p = pathFor(land, a, b, { own, solids })!;
      expect(p, `${a} to ${b}`).not.toBeNull();
      const w = walked(land, a, p, own);
      expect([w.short < 0.06, Math.abs(w.y - b[1]) < 0.1], `${a} to ${b}`).toEqual([true, true]);
    }
  });
  it('goes down into a cellar and up again by a stair no wider than it must be, whichever way it lies', () => {
    // (a trench outside the house, a metre wide, that comes up to the ground; and an opening in the floor of a room 0.14 m over the ground, by a flight of 43 degrees)
    for (const [what, wide, rise, run, floor] of [['a trench', 1, 2.3 / 12, 0.25, 0], ['a flight in a room', 0.85, 2.29 / 12, 0.204, 0.14]] as const) for (let i = 0; i < 16; i++) {
      const turn = i * 0.41, c = Math.cos(turn), s = Math.sin(turn), to = (x: number, z: number): V2 => [x * c + z * s, z * c - x * s], low = 10 + floor - 12 * rise, end = 2.4, foot = end - 11 * run, x1 = 0.4 + wide;
      const pit = ([[-3, -1.6], [x1, -1.6], [x1, end], [0.4, end], [0.4, -0.5], [-3, -0.5]] as V2[]).map(([x, z]) => to(x, z)), land = madeLand({ height: () => 10, works: [bare, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 9, 9, turn), y: 10, skirt: 1 }, { id: 'cellar', kind: 'pit', outline: pit, y: 10, depth: 10 - low }] });
      const own: Floors = (px, pz, from) => {
        const x = px * c - pz * s, z = px * s + pz * c, ys = inside(pit, px, pz) ? [low, ...(x > 0.4 && z > foot ? [low + rise * Math.min(11, 1 + Math.floor((z - foot) / run))] : [])] : floor && Math.abs(x) < 4 && Math.abs(z) < 4 ? [10 + floor] : [];
        if (!ys.length) return null;
        const under = ys.filter((y) => y <= from + 0.35), y = under.length ? Math.max(...under) : Math.min(...ys);
        return y < from + 1.8 ? { y, on: 'hall' } : null;
      };
      const at = (x: number, y: number, z: number): P3 => [to(x, z)[0], y, to(x, z)[1]], out = at(7, 10, 8), cellar = at(-2, low, -1);
      for (const [a, b] of [[out, cellar], [cellar, out]]) {
        const p = pathFor(land, a, b, { own }), w = p && walked(land, a, p, own);
        expect([!!p, w && w.short < 0.06, w && Math.abs(w.y - (b === out ? groundAt(land, b[0], b[2]) : low)) < 0.1], `${what}, turned ${turn.toFixed(2)}, ${b === out ? 'up' : 'down'}`).toEqual([true, true, true]);
      }
    }
  });
  it('goes up and down a stair with a corner that is open under it and has no rail, and keeps to it', () => {
    const land = madeLand({ height: () => 10, works: [bare, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 30, 30), y: 10, skirt: 1 }] }), rise = 0.17, z0 = 1.5, x2 = 0.9 + 2.25, top = 10 + 17 * rise;
    // (seven steps along +Z, a landing, nine along +X, and a floor at 2.89 m)
    const tread = (x: number, z: number): number => (z < 0 || x < 0 ? 10 : x < 0.9 && z < z0 + 0.9 ? 10 + rise * Math.min(7, 1 + Math.floor(z / 0.25)) : x >= 0.9 && x < x2 && z > z0 && z < z0 + 0.9 ? 10 + rise * (8 + Math.floor((x - 0.9) / 0.25)) : x >= x2 && x < x2 + 3 && z > z0 - 1 && z < z0 + 2 ? top : 10);
    const own: Floors = (x, z, from) => ({ y: tread(x, z) <= from + 0.35 ? tread(x, z) : 10, on: 'house' });
    for (let i = 0; i < 12; i++) {
      const a: P3 = [-3 + i * 0.5, 10, -2.5], b: P3 = [x2 + 1.5, top, z0 + 0.4];
      for (const [s, e] of [[a, b], [b, a]]) expect(walked(land, s, pathFor(land, s, e, { own })!, own), `${s} to ${e}`).toMatchObject({ y: expect.closeTo(e[1], 1) });
    }
  });
  it('ends where it was asked to in a passage hardly wider than the body, whichever way that lies', () => {
    const land = madeLand({ height: () => 10, works: [bare, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 30, 30), y: 10, skirt: 1 }] });
    for (let i = 0; i < 24; i++) {
      const turn = i * 0.27, c = Math.cos(turn), s = Math.sin(turn), to = (x: number, z: number): V2 => [x * c + z * s, z * c - x * s], solids = [-0.5, 0.5].map((x): Collider => ({ ...wall(...to(x, 0), 0.2, 6), yaw: turn }) as Collider), b = to(0, (i % 5) - 2), p = pathFor(land, to(3, -6), b, { solids })!;
      expect(Math.hypot(p.line.at(-1)![0] - b[0], p.line.at(-1)![1] - b[1]), `turned ${turn.toFixed(2)}`).toBeLessThan(0.01);
    }
  });
  it('goes under a ceiling as low as the body is high, and not where a wall would meet its head on the way down a stair', () => {
    // (a lintel 1.85 m over the floor; and one 1.9 m over the lower of two floors a step apart)
    const land = madeLand({ height: () => 10, works: [bare, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 30, 30), y: 10, skirt: 1 }] }), wide = [wall(-5.5, 0, 9, 0.2), wall(5.5, 0, 9, 0.2)], lintel = (y: number): Collider => ({ ...wall(0, 0, 2, 0.2, y), of: 'lintel' }), own: Floors = (_, z) => ({ y: z > 0.05 ? 10.2 : 10, on: 'step' }), flat: Floors = () => ({ y: 10, on: 'floor' });
    for (const o of [{}, { own: flat }]) expect(pathFor(land, [0, -4], [0, 4], { solids: [...wide, lintel(11.85)], within: 3, ...o })).not.toBeNull();
    for (const [a, b] of [[-4, 4], [4, -4]]) expect(pathFor(land, [0, a], [0, b], { solids: [...wide, lintel(11.9)], own, within: 3 })).toBeNull(), expect(pathFor(land, [0, a], [0, b], { solids: [...wide, lintel(12.25)], own, within: 3 })).not.toBeNull();
  });
  it('goes round a floor that is a finger too high to step onto, with a hand to spare', () => {
    const land = madeLand({ height: () => 10, works: [bare] }), own: Floors = (x, z) => (Math.abs(x) < 1.5 && Math.abs(z) < 1 ? { y: 10.37, on: 'stoop' } : null);
    for (let i = 0; i < 24; i++) {
      const c = Math.cos(i * 0.26), s = Math.sin(i * 0.26), a: V2 = [c * 4, s * 4], b: V2 = [-c * 4 + s * 0.7, -s * 4 - c * 0.7], p = pathFor(land, a, b, { own })!;
      expect(walked(land, a, p, own).short, `${i}`).toBeLessThan(0.06);
    }
  });
  it('keeps as near to the straight line as was asked', () => {
    const land = madeLand({ height: () => 10, works: [bare] }), solids = [wall(0, 0, 30, 0.3)];
    for (const within of [2, 8, 14]) expect(pathFor(land, [0, -10], [0, 10], { solids, within }), `${within} m`).toBeNull();
    expect(Math.max(...pathFor(land, [0, -10], [0, 10], { solids, within: 16 })!.line.map((p) => Math.abs(p[0])))).toBeLessThan(16);
  });
  it('comes to no edge of a pit so near that whoever follows it falls in', () => {
    const land = madeLand({ height: () => 10, works: [bare, { id: 'pit', kind: 'pit', outline: rectangle([0, 0], 8, 6), depth: 3 }] });
    for (let i = 0; i < 90; i++) {
      const w = (i / 45) * Math.PI, u = w + Math.PI + ((i % 6) - 2.5) * 0.25, a: V2 = [9 * Math.cos(w), 9 * Math.sin(w)], b: V2 = [9 * Math.cos(u), 9 * Math.sin(u)], p = pathFor(land, a, b)!;
      expect(p.line.slice(1).some(([x, z], k) => Array.from({ length: 200 }, (_, q) => q / 200).some((t) => openAt(land, p.line[k][0] + (x - p.line[k][0]) * t, p.line[k][1] + (z - p.line[k][1]) * t))), `${a} to ${b}`).toBe(false);
      expect(walked(land, a, p).short, `${a} to ${b}`).toBeLessThan(0.06);
    }
  });
  it('goes to a stone and away from it again, standing against it', () => {
    // (some of them low enough to stand on, if only one were up there)
    const at = (i: number): V2 => [(i % 6) * 12 - 30, Math.floor(i / 6) * 12 - 24], land = madeLand({ height: (x, z) => 10 + 0.12 * x + 0.05 * z, works: [bare, { id: 'stones', kind: 'put', things: Array.from({ length: 24 }, (_, i) => ({ id: `s${i}`, kind: i % 2 ? 'boulder' : 'slab', at: at(i), scale: 0.22 + (i >> 1) * 0.03, turn: i })) }] }), home: V2 = [-60, -50];
    const lost: string[] = [];
    let against = 0;
    for (let i = 0; i < 24; i++) {
      const [x, z] = at(i);
      if (!pathFor(land, home, [x, z])) lost.push(`to ${i}`);
      for (let q = 0; q < 8; q++) {
        // (he walks at it until it stops him)
        const dx = Math.cos((q * Math.PI) / 4), dz = Math.sin((q * Math.PI) / 4);
        let p: V2 = [x + 4 * dx, z + 4 * dz], y = groundAt(land, ...p);
        for (let k = 0; k < 70; k++) {
          const n = keepOut(land, [p[0] - 0.05 * dx, y, p[1] - 0.05 * dz], 0.3, 1.8), h = floorAt(land, ...n, y);
          if (h - y > 0.35) break;
          (p = n), (y = Math.max(h, y - 0.15));
        }
        const from: P3 = [p[0], y, p[1]], way = pathFor(land, from, home);
        if (Math.hypot(p[0] - x, p[1] - z) > 0.5) against++;
        if (!way || walked(land, from, way).short > 0.06) lost.push(`from ${i} at ${p}`);
      }
    }
    expect(against).toBeGreaterThan(60);
    expect(lost).toEqual([]);
  });
  it('holds nobody up between stones and on ledges', () => {
    // (each of these ways was found and could not be followed: a stone just over a step high, or a rise of more than half a metre in half a one)
    const ways = ([[{ place: 'volcano', seed: 2, size: 1024 }, [-162.70030470224646, -32.8415574160543], [12.199373847159961, 40.623250279185086]], [{ place: 'karst', seed: 5, size: 1024 }, [109.87169523640901, -263.41518408942653], [133.8676990599803, -478.20984842826255]]] as [Request, V2, V2][]).flatMap(([request, a, b]) => {
      const land = shape(plan(request).model), p = pathFor(land, a, b);
      return p ? [walked(land, a, p).short] : [];
    });
    expect(ways.length).toBeGreaterThan(0);
    for (const short of ways) expect(short).toBeLessThan(0.06);
  });
  it('goes through a hedge where a length of it was cleared or felled', () => {
    const land = shape(plan({ place: 'valley', world: 'medieval', seed: 1, size: 640 }).model), hedges = new Set<ReturnType<typeof boundsNear>[number]>();
    for (let x = -300; x <= 300; x += 16) for (let z = -300; z <= 300; z += 16) for (const h of boundsNear(land, x, z)) if (h.kind === 'hedge') hedges.add(h);
    let tried = 0, cleared = 0, felled = 0;
    for (const { line } of hedges) {
      const [[ax, az], [x, z], [bx, bz]] = line.slice(2, 5), l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, p: V2 = [x - uz * 8 + ux * 9, z + ux * 8 + uz * 9], q: V2 = [x + uz * 8 + ux * 9, z - ux * 8 + uz * 9];
      if (tried > 7 || Math.max(Math.abs(x), Math.abs(z)) > 280 || waterAt(land, x, z) || [-6, -3, 0, 3, 6].some((d) => isGate(land, x + ux * d, z + uz * d)) || [...hedges].some((h) => h.line !== line && h.line.some((c) => Math.hypot(c[0] - x, c[1] - z) < 16)) || (pathFor(land, p, q)?.long ?? Infinity) < 60) continue;
      tried++;
      const gap = rectangle([x, z], 6, 4, Math.atan2(-uz, ux));
      if ((pathFor(withWorks(land, [...land.model.works, { id: 'gap', kind: 'clear', outline: [[gap]] }]).land, p, q)?.long ?? Infinity) < 40) cleared++;
      if ((pathFor(withGone(land, (['under', 'trees'] as const).flatMap((layer) => thingsNear(land, layer, x, z, 4).filter((t) => inside(gap, t.at[0], t.at[2])).map((t) => ({ layer, at: [t.at[0], t.at[2]] as V2 })))).land, p, q)?.long ?? Infinity) < 40) felled++;
    }
    expect(tried).toBeGreaterThan(5);
    expect([cleared, felled]).toEqual([tried, tried]);
  });
  it('is none up a cliff, nor off the land', () => {
    const land = madeLand({ height: (x) => 10 + Math.min(24, Math.max(0, x * 1.6)) });
    expect(pathFor(land, [-60, 0], [60, 10])).toBeNull();
    expect(pathFor(land, [-60, 0], [60, 10], { steepest: 2 })).not.toBeNull();
    expect(pathFor(land, [-60, 0], [900, 0])).toBeNull();
  });
});
