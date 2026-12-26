// What a game is given and asks: held to the ground it is drawn on, to the things that are strewn, and to plain sums done
// the long way round.
import { describe, expect, it } from 'vitest';
import { collidersIn, derive, floorAt, groundAt, groundTriangles, heightAt, heightfield, inside, keepOut, openAt, parcelsOf, PLOT, prepare, prepared, rayGround, rayThings, reach, sees, shape, thingsNear, waterAt, withGone, withWorks, type Collider, type Land, type P3, type V2, type Work } from '../src';
import { within } from '../src/fields';
import { isKnown, isTold, reachIn } from '../src/game/bodies';
import { goingOf } from '../src/game/going';
import { pointAt, spotOf } from '../src/game/wild';
import { roll2 } from '../src/rng';
import { modelOf } from './support/cover';
import { drawn } from './support/made';
import { hills, island, vale, farm, farms, square, dry, river, places, long, cornersOf, topOf, heightsOf, spent } from './support/played';

describe('country ahead', () => {
  it('is made ready a piece at a time, the nearest first, and then costs nothing to ask about', () => {
    const land = { ...hills() }, at: V2 = [700, -700];
    let left = prepare(land, at, 60), n = 1;
    // (nothing is left of what is near long before all is done)
    for (; left > 0 && n < 2000; n++) {
      const now2 = prepare(land, at, 60);
      expect(now2).toBeLessThan(left);
      left = now2;
    }
    expect(left).toBe(0);
    expect(n).toBeGreaterThan(8);
    // (every plot that a question about a place there could come to, whatever square of ground the place is in)
    const goes = reachIn(land) + 9;
    for (let a = 0; a < 6.28; a += 0.02) for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const [x, z] = [at[0] + 60 * Math.cos(a), at[1] + 60 * Math.sin(a)].map((v, k) => v + [ex, ez][k] * (goes - 8));
      expect(isTold(land, Math.floor(x / PLOT), Math.floor(z / PLOT)) || isKnown(land, Math.floor(x / PLOT), Math.floor(z / PLOT)), `${x} ${z}`).toBe(true);
    }
    let sum = 0;
    expect(spent(() => places(400, 60).forEach(([x, z]) => (sum += floorAt(land, at[0] + x, at[1] + z))))).toBeLessThan(60);
    expect(sum).toBeGreaterThan(0);
    expect(prepare(land, at, 60)).toBe(0);
    expect([prepared(land, at, 60), prepared(land, [-700, 700], 60)]).toEqual([true, false]);
    expect(prepare(land, [-700, 700], 60)).toBeGreaterThan(0);
    // a house far off leaves it ready, and one that is near only what is about it to do
    const house = (x: number, z: number): Land => withWorks(land, [{ id: 'house', kind: 'level', outline: square(x, z, 10), skirt: 2 }]).land, near = house(at[0] + 32 - (at[0] % 64), at[1] + 32 - (at[1] % 64));
    expect([prepared(house(-100, 100), at, 60), prepared(near, at, 60)]).toEqual([true, false]);
    expect(prepare(near, at, 60)).toBeLessThan(n / 2);
    // what it made ready is what there is
    const [x, z] = at;
    expect(collidersIn(land, [x - 40, z - 40, x + 40, z + 40])).toEqual(collidersIn({ ...hills() }, [x - 40, z - 40, x + 40, z + 40]));
  });
  it('comes to an end however far off it is asked about: what is nearest is made ready, as much as is kept', () => {
    const land = shape(modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: -60 }], undefined, { size: 2048, seed: 3, waters: { sea: true } })), at: V2 = [300, 100];
    let left = Infinity, n = 0;
    for (; left > 0 && n < 5000; n++) {
      const now2 = prepare(land, at, 4000);
      expect(now2).toBeLessThan(left);
      left = now2;
    }
    expect([left, prepared(land, at, 4000), prepared(land, at, 800), prepared(land, [-900, -900], 100)]).toEqual([0, true, true, false]);
  });
  it('is never made ready much at a time, whatever has to be known of a land first', () => {
    const m = modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 1024, seed: 5, use: { share: 0.8, parcel: 60, crops: [['pasture', 1]], bounds: 'hedge', lay: 'patch' } }), land = shape(m), again = shape(m);
    const stepsOf = (l: Land): number[] => { const steps: number[] = []; for (let left = 1; left > 0; ) steps.push(spent(() => void (left = prepare(l, [100, 60], 30)))); return steps; };
    // (twice, and of each step the shorter: a machine that has much else to do holds one up now and then, and not the same one twice)
    const once = stepsOf(land), twice = stepsOf(again), steps = once.map((s, i) => Math.min(s, twice[i]));
    expect(twice.length).toBe(once.length);
    // (the first is the ground between the points of the raster, which is made whole)
    const [first, ...rest] = steps, all = rest.reduce((a, b) => a + b, first);
    expect(Math.max(...rest) / all).toBeLessThan(0.15);
    expect(parcelsOf(land)).toEqual(parcelsOf(shape(m)));
  });
});

describe('rays', () => {
  it('come to the ground where it is', () => {
    const land = hills();
    let hits = 0;
    places(300, 380).forEach(([x, z], i) => {
      const from: P3 = [x, groundAt(land, x, z) + 0.5 + roll2(1, i, 0) * 30, z], a = roll2(1, i, 1) * 7, way: P3 = [Math.cos(a), -0.02 - roll2(1, i, 2) * 0.6, Math.sin(a)], l = long(way), met = rayGround(land, from, way, 200);
      // the long way round: a tenth of a metre at a time
      let far = -1;
      for (let s = 0; s <= 200 && far < 0; s += 0.1) if (from[1] + (way[1] / l) * s < groundAt(land, from[0] + (way[0] / l) * s, from[2] + (way[2] / l) * s)) far = s;
      if (far < 0) return void expect(met === null || met.far > 199.8).toBe(true);
      hits++;
      expect(met).not.toBeNull();
      expect(met!.far).toBeLessThan(far + 0.12);
      // (never short of it but where it goes through a crest thinner than the long way sees)
      expect(met!.far).toBeGreaterThan(far - 0.2);
      expect(Math.abs(met!.at[1] - (from[1] + (way[1] / l) * met!.far))).toBeLessThan(0.02);
      expect(long(met!.normal)).toBeCloseTo(1, 5);
      expect(met!.normal[1]).toBeGreaterThan(0);
    });
    expect(hits).toBeGreaterThan(150);
    expect(rayGround(land, [0, 500, 0], [0, 1, 0], 1000)).toBeNull();
    expect(rayGround(land, [0, 5000, 0], [0, -1, 0], 10000)!.at[1]).toBeCloseTo(groundAt(land, 0, 0), 3);
  });
  it('come to the first thing before them, as every thing asked one by one would say', () => {
    const land = hills(), all = collidersIn(land, [-160, -160, 160, 160]), corners = new Map(all.map((c) => [c, cornersOf(c)])), hit = (c: Collider, p: P3): boolean => (c.shape === 'cylinder' ? Math.hypot(p[0] - c.at[0], p[2] - c.at[2]) <= c.radius : inside(corners.get(c)!, p[0], p[2])) && p[1] >= heightsOf(c)[0] && p[1] <= topOf(c, p[0], p[2]);
    let hits = 0;
    places(400, 110, 9).forEach(([x, z], i) => {
      const a = roll2(2, i, 1) * 7, from: P3 = [x, groundAt(land, x, z) + 1, z], way: P3 = [Math.cos(a), 0, Math.sin(a)], met = rayThings(land, from, way, 45), near = all.filter((c) => {
        // (of what reaches to both sides of the ray, and only that, can any be met)
        const off = corners.get(c)!.map((q) => (q[0] - x) * way[2] - (q[1] - z) * way[0]);
        return Math.min(...off) < 0.1 && Math.max(...off) > -0.1 && Math.hypot(corners.get(c)![0][0] - x, corners.get(c)![0][1] - z) < 60;
      });
      let far = -1;
      for (let s = 0; s <= 45 && far < 0; s += 0.05) if (near.some((c) => hit(c, [x + way[0] * s, from[1], z + way[2] * s]))) far = s;
      if (far < 0) return void expect(met === null || met.far > 0).toBe(true);
      hits++;
      expect(met).not.toBeNull();
      expect(met!.far).toBeLessThan(far + 0.01);
    });
    expect(hits).toBeGreaterThan(10);
    const c = all.find((q) => q.shape === 'cylinder' && q.role === 'post')!, [foot] = heightsOf(c);
    if (c.shape !== 'cylinder') throw new Error('a trunk is a cylinder');
    const met = rayThings(land, [c.at[0] - c.radius - 1.5, foot + 1.6, c.at[2]], [1, 0, 0], 10)!;
    expect([met.of, +met.far.toFixed(4), +met.normal[0].toFixed(3)]).toEqual([c.of, 1.5, -1]);
  });
  it('say what sees what', () => {
    const land = dry((x) => 10 + 12 * Math.exp(-(x * x) / 400), [{ id: 'w', kind: 'put', things: [{ id: 'block', kind: 'boulder', at: [100, 0], scale: 2 }] }]);
    expect(sees(land, [-80, 12, 0], [80, 12, 0])).toBe(false);
    expect(sees(land, [-80, 30, 0], [80, 30, 0])).toBe(true);
    expect(sees(land, [-80, 12, 0], [-30, 20, 0])).toBe(true);
    expect(sees(land, [92, 11, 0], [108, 11, 0])).toBe(false);
    expect(sees(land, [92, 11, 0], [108, 11, 0], false)).toBe(true);
  });
});

describe('the ground for a physics engine', () => {
  const tile = { level: 0, i: 1, j: -1 }, T = (h: number[], u: number, v: number): number => (u + v <= 1 ? h[0] + (h[1] - h[0]) * u + (h[2] - h[0]) * v : h[3] + (h[2] - h[3]) * (1 - u) + (h[1] - h[3]) * (1 - v));
  it('is the ground that is walked, at the points and between them', () => {
    const land = hills(), h = heightfield(land, tile), S = (h.n - 1) * h.step;
    expect([h.heights.length, h.cut]).toEqual([h.n * h.n, false]);
    for (const [a, b] of places(500, 0.499)) {
      const x = h.at[0] + (a + 0.5) * S, z = h.at[1] + (b + 0.5) * S, u = (x - h.at[0]) / h.step, v = (z - h.at[1]) / h.step, i = Math.floor(u), j = Math.floor(v), y = (p: number, q: number): number => h.heights[q * h.n + p];
      expect(T([y(i, j), y(i + 1, j), y(i, j + 1), y(i + 1, j + 1)], u - i, v - j)).toBeCloseTo(groundAt(land, x, z), 3);
    }
  });
  it('is triangles where a wall stands or a pit is open: what is walked, to the edge, and nothing over the pit', () => {
    const turn = 0.4, at = (x: number, z: number): V2 => [30 + x * Math.cos(turn) + z * Math.sin(turn), 28 - x * Math.sin(turn) + z * Math.cos(turn)], ring = (w: number, d: number): V2[] => square(0, 0, w, d).map((p) => at(...p));
    const land = dry((x) => 20 + x * 0.12, [{ id: 'yard', kind: 'level', outline: ring(24, 16), y: 24, skirt: 0, wall: 'limestone' }, { id: 'cellar', kind: 'pit', outline: ring(6, 5), y: 24, depth: 2.5 }]), tile0 = { level: 0, i: 0, j: 0 }, { position, index } = groundTriangles(land, tile0), on = drawn({ position, index } as Parameters<typeof drawn>[0]);
    expect(heightfield(land, tile0).cut).toBe(true);
    let open = 0, yard = 0;
    for (const [a, b] of places(3000, 31.9)) {
      const x = a + 32, z = b + 32, h = on(x, z);
      if (openAt(land, x, z)) open++, expect(h, `${x}, ${z}`).toEqual([]);
      else {
        if (Math.abs(groundAt(land, x, z) - 24) < 1e-4) yard++;
        for (const y of h) expect(y, `${x}, ${z}`).toBeCloseTo(groundAt(land, x, z), 3);
        expect(h.length, `${x}, ${z}`).toBeGreaterThan(0);
      }
    }
    expect([open > 10, yard > 100]).toEqual([true, true]);
    for (let t = 0; t < index.length; t += 3) {
      const [p, q, r] = [0, 1, 2].map((e) => Array.from(position.subarray(index[t + e] * 3, index[t + e] * 3 + 3)));
      expect((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2])).toBeGreaterThan(0);
    }
    // and with nothing built it is the same ground as the heights
    const plain = groundTriangles(hills(), tile), h = heightfield(hills(), tile);
    expect([plain.index.length, plain.position.length]).toEqual([(h.n - 1) * (h.n - 1) * 6, h.n * h.n * 3]);
    expect(h.heights.every((y, k) => plain.position[k * 3 + 1] === y)).toBe(true);
  });
  it('is down at the floor where a pit is open', () => {
    const land = dry(undefined, [{ id: 'pit', kind: 'pit', outline: square(32, 32, 9), depth: 3 }]), h = heightfield(land, { level: 0, i: 0, j: 0 });
    expect(h.cut).toBe(true);
    expect(h.low).toBeCloseTo(7, 1);
    expect(floorAt(land, 32, 32)).toBeCloseTo(h.low, 5);
  });
});

describe('where a body can go', () => {
  const road: Work = { id: 'road', kind: 'way', line: [[-60, 0], [60, 0]], width: 4, skirt: 2, surface: 'track' };
  it('stops at a deep river, goes over its bridge and through its ford', () => {
    const west: V2 = [-100, 40], none = reach(river([]), west), bridge = reach(river([road]), west), shallow = reach(river([], 0.4), west), fast = reach(river([], 0.7, 3), west), swims = reach(river([]), west, { wade: Infinity });
    expect(none.share).toBeGreaterThan(0.45);
    expect(none.share).toBeLessThan(0.55);
    expect([none.has(-60, -90), none.has(60, 40)]).toEqual([true, false]);
    expect(bridge.has(60, 40)).toBe(true);
    expect([bridge.share > 0.95, shallow.share > 0.95, fast.share < 0.55, swims.share > 0.95]).toEqual([true, true, true, true]);
    expect(none.area / (512 * 512)).toBeCloseTo(0.5, 1);
  });
  it('stops at a cliff that is steeper than it climbs', () => {
    const land = dry((x) => 10 + Math.min(20, Math.max(0, x)));
    expect(reach(land, [-50, 0], { climb: 40 }).share).toBeLessThan(0.6);
    expect(reach(land, [-50, 0], { climb: 50 }).share).toBe(1);
  });
  it('stops at walls, at the edge of a pit and at hedges, and goes in by the way and by the gate', () => {
    const yard: Work = { id: 'yard', kind: 'level', outline: square(0, 0, 40), y: 11.2, skirt: 0, wall: 'limestone' }, ramp: Work = { id: 'ramp', kind: 'way', line: [[-70, 0], [-30, 0], [-10, 0]], ys: [null, 11.2, 11.2], width: 4, skirt: 2, surface: 'track' }, pit: Work = { id: 'pit', kind: 'pit', outline: square(60, 60, 30), depth: 1.2 };
    const shut = reach(dry(undefined, [yard, pit]), [-100, 40]), open = reach(dry(undefined, [yard, ramp]), [-100, 40]);
    expect([shut.has(100, 0), shut.has(0, 0), shut.has(60, 60), open.has(0, 0)]).toEqual([true, false, false, true]);
    expect(reach(dry(undefined, [yard]), [0, 0]).area).toBeLessThan(1700);
    // a field is come into by its gates, and by nothing else once something stands in every one of them
    const land = farm(), f = parcelsOf(land).filter((q) => q.bounds === 'hedge' && q.gates.length === 1).map((q) => ({ q, mid: q.outline.reduce(([a, b], p, _, l): V2 => [a + p[0] / l.length, b + p[1] / l.length], [0, 0]) })).filter(({ q, mid: [x, z] }) => inside(q.outline, x, z) && Math.hypot(x, z) < 180 && !waterAt(land, x, z)).slice(0, 3), from = derive(land).marks.at(-1)!.at, whole = reach(land, [from[0], from[2]]);
    expect(f.length).toBeGreaterThan(0);
    for (const { q, mid: m } of f) {
      const [gx, gz] = q.gates[0].at, y = groundAt(land, gx, gz) + 3, stop = withWorks(land, [{ id: 'stop', kind: 'level', outline: square(gx, gz, 9), y, skirt: 0, wall: 'granite' }]).land;
      expect(whole.has(...m), q.id).toBe(true);
      expect(reach(stop, m).area, q.id).toBeLessThan(whole.area / 4);
    }
  });
  it('goes in where a hedge was cleared or a bush of it felled, and nowhere else', () => {
    const land = farm(), q = parcelsOf(land).filter((f) => f.bounds === 'hedge' && f.gates.length === 1).find(({ outline, gates: [{ at: [x, z] }] }) => outline.every((p) => Math.hypot(...p) < 240 && !waterAt(land, ...p)) && Math.hypot(x, z) < 220)!, [gx, gz] = q.gates[0].at, m = q.outline.reduce(([a, b], p, _, l): V2 => [a + p[0] / l.length, b + p[1] / l.length], [0, 0]);
    const stop: Work = { id: 'stop', kind: 'level', outline: square(gx, gz, 9), y: groundAt(land, gx, gz) + 3, skirt: 0, wall: 'granite' }, shut = withWorks(land, [stop]).land, area = reach(shut, m).area;
    // (a bush of its hedge, far from the gate and from any other hedge)
    const row = thingsNear(shut, 'under', ...m, 90).filter((t) => t.kind === 'hedgebush').map((t): V2 => [t.at[0], t.at[2]]), bush = row.find(([x, z]) => within(q.outline, x, z, 2, true) < 1.3 && Math.hypot(x - gx, z - gz) > 20 && row.filter((p) => Math.hypot(p[0] - x, p[1] - z) < 8).length === 11)!;
    expect(reach(withGone(shut, [{ layer: 'under', at: bush }]).land, m).area).toBeGreaterThan(area * 2);
    expect(reach(withGone(shut, [{ layer: 'under', at: [bush[0] + 3 * Math.sign(m[0] - bush[0]), bush[1] + 3 * Math.sign(m[1] - bush[1])] }]).land, m).area).toBe(area);
    for (const [w, opens] of [[6, true], [0.4, false]] as const) expect(reach(withWorks(land, [stop, { id: 'gap', kind: 'clear', outline: [[square(...bush, w)]] }]).land, m).area > area * 2, `${w} m`).toBe(opens);
  });
  it('knows that a pool has run out, whatever was asked before', () => {
    const pool: Work = { id: 'pool', kind: 'pool', outline: square(0, 0, 24), depth: 2, edge: 1 }, dug: Work = { id: 'dug', kind: 'level', outline: square(20, 0, 20, 10), y: 8.2, skirt: 1, wall: 'granite' }, full = dry(undefined, [pool]);
    expect(reach(full, [-30, 0]).has(0, 0)).toBe(false);
    const { land } = withWorks(full, [pool, dug]), { land: again } = withWorks(land, [pool]);
    expect(waterAt(land, 0, 0)!.depth).toBeLessThan(0.9);
    expect(reach(land, [-30, 0]).has(0, 0)).toBe(true);
    expect(goingOf(land).deep).toEqual(goingOf(dry(undefined, [pool, dug])).deep);
    expect(reach(again, [-30, 0]).has(0, 0)).toBe(false);
  });
  it('knows the bank of a canal as far as it runs out into a hillside', () => {
    // (what was known of the wild land is kept where nothing was laid)
    const land = dry((_, z) => 30 + 0.35 * Math.max(-90, Math.min(90, z))), canal: Work = { id: 'canal', kind: 'channel', line: [[-60, 0], [0, 6], [60, 0]], width: 4, depth: 1.5, sides: 2.5, water: 0.8 };
    goingOf(land);
    const laid = withWorks(land, [canal]).land, g = goingOf(laid);
    let far = 0;
    for (let k = 0; k < g.high.length; k++) {
      const [x, z] = spotOf(g, k), y = heightAt(laid, x, z);
      if (Math.abs(x) > 50 || Math.abs(y - heightAt(land, x, z)) < 0.2) continue;
      far = Math.max(far, Math.abs(z)), expect(Math.abs(g.high[k] - y), `${x}, ${z}`).toBeLessThan(0.01);
    }
    expect(far).toBeGreaterThan(9);
  });
  it('comes into every field from where one begins, by a gate that is one', () => {
    // (of these a player began in a pen in the second and the third, and in the first four fields opened on nothing but one another)
    for (const land of [farms(5), farms(7), farms(5, 4)]) {
      const spawn = derive(land).marks.at(-1)!.at, come = reach(land, [spawn[0], spawn[2]]), fields = parcelsOf(land);
      expect(come.share).toBeGreaterThan(0.9);
      expect(fields.length).toBeGreaterThan(50);
      let gates = 0, free = 0;
      for (const { id, outline, box, gates: list } of fields) {
        const ground: V2[] = [];
        for (let x = box[0] + 1; x < box[2]; x += 2) for (let z = box[1] + 1; z < box[3]; z += 2) if (inside(outline, x, z)) ground.push([x, z]);
        expect(ground.filter((p) => come.has(...p)).length / ground.length, id).toBeGreaterThan(0.8);
        for (const { at: [x, z] } of list) {
          expect(within(outline, x, z, 9, true), `a gate of ${id}`).toBeLessThan(2.5);
          const y = groundAt(land, x, z), at = keepOut(land, [x, y, z], 0.3, 1.8);
          gates++, (free += at[0] === x && at[1] === z ? 1 : 0);
        }
      }
      expect(gates).toBeGreaterThan(fields.length);
      expect(free / gates).toBeGreaterThan(0.97);
    }
  });
  it('goes about in country full of hedges as far on a coarse raster as on a fine one', () => {
    // (a lane between two hedges is narrower than the four and eight metres from point to point of a large land)
    const { model } = farm(), whole = reach(farm(), [0, 0]).share, coarse = [4, 8].map((cell) => {
      const land = shape({ ...model, grid: { cell, step: 1 } }), { at } = derive(land).marks.find((m) => m.kind === 'spawn')!;
      return reach(land, [at[0], at[2]]).share;
    });
    for (const share of coarse) expect(share).toBeGreaterThan(whole - 0.15);
  });
  it('knows the ground as it is after many works, however they came and went, and how far their banks go', () => {
    const rough = (x: number, z: number): number => 30 + 14 * Math.sin(x / 31) * Math.cos(z / 37), wild = dry(rough), house = (i: number): Work => ({ id: `h${i}`, kind: 'level', outline: square(((i * 67) % 300) - 150, ((i * 41) % 300) - 150, 14), skirt: 3 }), lane = (i: number): Work => ({ id: `w${i}`, kind: 'way', line: [[-180, i * 23 - 90], [180, 90 - i * 31]], width: 4, skirt: { slope: 20 }, surface: 'track', grade: 0.05 });
    let land = wild;
    for (let i = 0; i < 12; i++) (land = withWorks(land, i % 4 === 3 ? land.model.works.filter((_, k) => k !== 1) : [...land.model.works, i % 3 ? house(i) : lane(i)]).land), goingOf(land);
    const g = goingOf(land), other = goingOf({ ...land, height: land.height.slice() });
    for (const k of ['high', 'deep', 'wide', 'built', 'shore'] as const) expect(g[k], k).toEqual(other[k]);
    let off = 0;
    for (const l of land.laid) if (l.line) for (const [q, [x, z]] of l.line.entries()) for (const side of [-1, 1]) {
      const k = pointAt(g, x, z + side * (l.work.kind === 'way' ? l.work.width / 2 + l.reaches![q] * 0.7 : 0));
      off = Math.max(off, Math.abs(g.high[k] - heightAt(land, ...spotOf(g, k))));
    }
    expect(off).toBeLessThan(1e-3);
  });
  it('comes to no point a rock stands on, if it is asked to look at them', () => {
    const land = dry(undefined, [{ id: 'w', kind: 'put', things: [{ id: 'block', kind: 'boulder', at: [40, 0], scale: 3 }] }]), plain = reach(land, [0, 0]), looked = reach(land, [0, 0], { things: true });
    expect([plain.has(40, 0), looked.has(40, 0), looked.has(40, 20)]).toEqual([true, false, true]);
    expect(looked.share).toBeGreaterThan(0.95);
  });
  it('goes from the place one begins to most of what has a name', () => {
    for (const land of [hills(), island(), vale()]) {
      const { marks } = derive(land), spawn = marks.find((m) => m.kind === 'spawn')!, r = reach(land, [spawn.at[0], spawn.at[2]]), dry = marks.filter((m) => m.kind !== 'lake'), come = dry.filter((m) => {
        for (let a = 0; a < 9; a++) if (r.has(m.at[0] + (a ? 9 * Math.cos(a) : 0), m.at[2] + (a ? 9 * Math.sin(a) : 0))) return true;
        return false;
      });
      expect(r.share).toBeGreaterThan(0.6);
      expect(come.length / dry.length).toBeGreaterThan(0.85);
    }
  });
});
