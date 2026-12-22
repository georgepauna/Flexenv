// What a game is given and asks: held to the ground it is drawn on, to the things that are strewn, and to plain sums done
// the long way round.
import { describe, expect, it } from 'vitest';
import { boxed, collidersIn, derive, floorAt, footing, groundAt, heightAt, heightfield, idOf, inside, keepOut, ledgesIn, levelAt, now, parcelsOf, PLOT, rayGround, rayThings, reach, routeFor, sees, shape, sitesFor, stateOf, STEP, strew, thingOf, waterAt, withGone, withWorks, workFor, plantOf, type Collider, type Land, type P3, type Rect, type V2, type Work } from '../src';
import { boundsNear, isGate } from '../src/fields';
import { roll2 } from '../src/rng';
import { modelOf } from './support/cover';
import { fall, madeLand, mid, vale as valley } from './support/made';

// (lands with their forms said here, so that what the kinds of place are like today is nothing to these tests)
let rolling: Land | null = null, isle: Land | null = null, farmed: Land | null = null, green: Land | null = null;
/** Two kilometres of hills with woods and brooks up to 6 m wide. */
const hills = (): Land => (rolling ??= shape(modelOf({ warmth: 9, rain: 0.62 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 60, length: 620, crest: 0.3, rough: 0.35 }], undefined, { size: 2048, seed: 3 })));
/** A kilometre of sea with a mountain in it, its shore in bays and capes. */
const island = (): Land => (isle ??= shape(modelOf({ warmth: 14, rain: 0.6 }, [{ kind: 'base', height: 9 }, { kind: 'peak', at: [-30, 20], radius: 240, height: 110, shape: 'cone', rough: 0.4 }, { kind: 'coast', outline: Array.from({ length: 48 }, (_, i): V2 => {
  const a = (i * Math.PI) / 24, r = 330 * (1 + 0.16 * Math.sin(3 * a) + 0.08 * Math.cos(5 * a + 1));
  return [r * Math.cos(a), r * Math.sin(a)];
}), shore: 70, deep: 40, rough: 0.35 }], undefined, { size: 1024, seed: 3, waters: { sea: true } })));
const vale = (works: Work[] = []): Land => ((green ??= valley()), works.length ? withWorks(green, works).land : green);
const farm = (): Land => (farmed ??= shape(modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 512, use: { share: 0.8, parcel: 90, crops: [['pasture', 1]], bounds: 'hedge', lay: 'patch' } })));
const square = (x: number, z: number, w: number, d = w): V2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
let level: Land | null = null;
/** Dry land of any height, without making the rest of one each time: 512 m, of flat ground unless it is told, with the grain that all ground has. */
const dry = (height: (x: number, z: number) => number = () => 10, works: Work[] = []): Land => {
  const l = (level ??= madeLand({ height: () => 10 })), h = Float32Array.from(l.height, (_, k) => height((k % l.nx) * l.cell - 256, ((k / l.nx) | 0) * l.cell - 256));
  return withWorks({ ...l, height: h, low: Math.min(...h.subarray(0, 60000)), high: Math.max(...h.subarray(0, 60000)) }, works).land;
};
/** Places by a rule, the same each time, within `by` metres of the middle. */
const places = (n: number, by: number, seed = 5): V2[] => Array.from({ length: n }, (_, i) => [(roll2(seed, i, 0) * 2 - 1) * by, (roll2(seed, i, 1) * 2 - 1) * by]);
const long = (a: ArrayLike<number>): number => Math.hypot(...Array.from(a));
const cornersOf = (c: Collider): V2[] => {
  if (c.shape === 'prism') return c.outline[0][0];
  if (c.shape === 'cylinder') return Array.from({ length: 12 }, (_, i): V2 => [c.at[0] + c.radius * Math.cos((i * Math.PI) / 6), c.at[2] + c.radius * Math.sin((i * Math.PI) / 6)]);
  return square(0, 0, c.size[0], c.size[2]).map(([x, z]): V2 => [c.at[0] + x * Math.cos(c.yaw) + z * Math.sin(c.yaw), c.at[2] - x * Math.sin(c.yaw) + z * Math.cos(c.yaw)]);
};
const heightsOf = (c: Collider): [number, number] => (c.shape === 'prism' ? [c.y - c.thick, c.y] : [c.at[1], c.at[1] + (c.shape === 'box' ? c.size[1] : c.height)]);
const least = (times: number, f: () => void): number => {
  let best = Infinity;
  for (let i = 0; i < times; i++) {
    const t = performance.now();
    f(), (best = Math.min(best, performance.now() - t));
  }
  return best;
};

describe('what stops a body', () => {
  it('is a post where each tree stands, and every solid has a size and reaches into the ground', () => {
    const land = hills(), r: Rect = [-128, -128, 128, 128], all = collidersIn(land, r), posts = new Map(all.filter((c) => c.role === 'post').map((c) => [c.of, c]));
    let trees = 0;
    for (let pz = -2; pz < 2; pz++) for (let px = -2; px < 2; px++) {
      const s = strew(land, 'trees', px, pz);
      for (let i = 0; i < s.count; i++) if (plantOf(s.kinds[s.kind[i]], s.variant[i]).solids.length) {
        const c = posts.get(idOf(s, i));
        trees++;
        expect(c, idOf(s, i)).toBeDefined();
        if (c?.shape === 'cylinder') expect(Math.hypot(c.at[0] - s.at[i * 3], c.at[2] - s.at[i * 3 + 2])).toBeLessThan(0.6);
      }
    }
    expect(trees).toBeGreaterThan(60);
    const over = new Map<string, number>();
    for (const c of all) {
      const [foot, top] = heightsOf(c), [x, z] = cornersOf(c).reduce(([a, b], p, _, l): V2 => [a + p[0] / l.length, b + p[1] / l.length], [0, 0]);
      expect(top - foot, `${c.of} is so tall`).toBeGreaterThan(0.05);
      over.set(c.of, Math.min(over.get(c.of) ?? Infinity, foot - groundAt(land, x, z)));
      expect(cornersOf(c).flat().every(Number.isFinite)).toBe(true);
    }
    for (const [of, by] of over) expect(by, `${of} reaches the ground`).toBeLessThan(0.02);
  });
  it('is the same list by a box and by plots, each once, and the same objects each time', () => {
    const land = hills(), byPlot = [-2, -1, 0, 1].flatMap((pz) => [-2, -1, 0, 1].flatMap((px) => collidersIn(land, { px, pz }))), again = new Set(collidersIn(land, { px: 0, pz: 0 }));
    expect(new Set(byPlot).size).toBe(byPlot.length);
    expect(collidersIn(land, { px: 0, pz: 0 }).every((c) => again.has(c))).toBe(true);
    const inner = collidersIn(land, [-PLOT * 1.5, -PLOT * 1.5, PLOT * 1.5, PLOT * 1.5]), have = new Set(byPlot);
    expect(inner.length).toBeGreaterThan(20);
    expect(inner.filter((c) => !have.has(c))).toEqual([]);
  });
  it('is not worked out again where nothing was built', () => {
    const land = hills(), far = collidersIn(land, { px: -3, pz: -3 }), by = collidersIn(land, { px: 3, pz: 3 }), laid = withWorks(land, [{ id: 'yard', kind: 'level', outline: square(224, 224, 50), skirt: 4 }, { id: 'open', kind: 'clear', outline: [[square(224, 224, 60)]] }]).land, now2 = collidersIn(laid, { px: -3, pz: -3 });
    expect(far.length).toBeGreaterThan(0);
    expect(now2.length).toBe(far.length);
    expect(now2.every((c, i) => c === far[i])).toBe(true);
    expect(by.length).toBeGreaterThan(0);
    expect(collidersIn(laid, [200, 200, 248, 248]).filter((c) => c.of !== 'yard')).toEqual([]);
    expect(collidersIn(land, { px: 3, pz: 3 }).map((c) => c.of)).toEqual(by.map((c) => c.of));
  });
  it('goes with the tree that is felled, and comes back with it', () => {
    const land = hills(), all = collidersIn(land, { px: 1, pz: 1 }), post = collidersIn(land, [-300, -300, 300, 300]).find((c) => c.role === 'post')!, t = thingOf(land, post.of)!, [x, , z] = t.at, box: Rect = [x - 2, z - 2, x + 2, z + 2];
    const felled = withGone(land, [{ layer: t.layer, at: [x, z] }]).land;
    expect(collidersIn(land, box).some((c) => c.of === post.of)).toBe(true);
    expect(collidersIn(felled, box).some((c) => c.of === post.of)).toBe(false);
    expect(rayThings(felled, [x - 1.5, t.at[1] + 1.2, z], [1, 0, 0], 1.6)?.of).not.toBe(post.of);
    expect(collidersIn(withGone(felled, []).land, box).some((c) => c.of === post.of)).toBe(true);
    expect(collidersIn(felled, { px: 1, pz: 1 })).toEqual(all);
  });
  it('leaves nobody through a hedge but by its gates', () => {
    const land = farm(), seen = new Set<string>();
    let gone = 0, open = 0, gates = 0;
    for (const f of parcelsOf(land).filter((q) => q.bounds === 'hedge')) {
      gates += f.gates.length;
      for (const b of boundsNear(land, ...f.outline[0]).filter((q) => q.kind === 'hedge')) b.line.forEach(([ax, az], i) => {
        const name = `${ax},${az}`;
        if (!i || seen.has(name)) return;
        seen.add(name);
        const [bx, bz] = b.line[i - 1], l = Math.hypot(bx - ax, bz - az);
        let gap = 0;
        for (let s = 0; s < l; s += 0.15) {
          const x = ax + ((bx - ax) * s) / l, z = az + ((bz - az) * s) / l, [px, pz] = keepOut(land, [x, groundAt(land, x, z), z], 0.3, 1.8), free = px === x && pz === z;
          (gone += 0.15), (gap = free ? gap + 0.15 : 0);
          // (a hedge stands no nearer than this to its gates, nor in a brook)
          if (gap > 0.6 && !isGate(land, x, z) && !waterAt(land, x, z)) open += 0.15;
        }
      });
    }
    expect(gates).toBeGreaterThan(8);
    expect(gone).toBeGreaterThan(500);
    expect(open / gone, `${open.toFixed(1)} m of ${gone.toFixed(0)} m`).toBeLessThan(0.02);
  });
  it('is told in boxes that hold every prism', () => {
    for (const c of collidersIn(hills(), [-200, -200, 200, 200]).filter((q) => q.shape === 'prism')) {
      const b = boxed(c);
      if (b.shape !== 'box') throw new Error('a prism is no cylinder');
      for (const [x, z] of cornersOf(c)) {
        const dx = x - b.at[0], dz = z - b.at[2], u = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw), v = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
        expect(Math.max(Math.abs(u) - b.size[0] / 2, Math.abs(v) - b.size[2] / 2)).toBeLessThan(1e-6);
      }
      expect([b.at[1], b.at[1] + b.size[1]].map((v) => +v.toFixed(6))).toEqual(heightsOf(c).map((v) => +v.toFixed(6)));
    }
  });
  it('has a face along every wall of a work, in the higher side, and a floor behind it', () => {
    const land = dry((x) => 20 + x * 0.12, [{ id: 'yard', kind: 'level', outline: square(0, 0, 24, 16), y: 20, skirt: 0, wall: 'limestone' }, { id: 'cellar', kind: 'pit', outline: square(-4, 0, 5, 4), y: 20, depth: 2.5 }]);
    const all = collidersIn(land, [-20, -20, 20, 20]).filter((c) => c.of === 'yard' || c.of === 'cellar'), walls = all.filter((c) => c.role === 'wall'), floors = all.filter((c) => c.role === 'floor');
    expect(new Set(floors.map((c) => `${c.of} ${heightsOf(c)[1].toFixed(2)}`))).toEqual(new Set(['cellar 17.50', 'yard 20.00']));
    const under = (x: number, z: number): string[] => floors.filter((c) => inside(cornersOf(c), x, z)).map((c) => c.of);
    expect([under(-4, 0.1), under(8, 5), under(-10, -7), under(-6.4, 1.9), under(-6.6, 1.9), under(13, 0)]).toEqual([['cellar'], ['yard'], ['yard'], ['cellar'], ['yard'], []]);
    const area = (r: V2[]): number => Math.abs(r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * z, 0)) / 2;
    expect(floors.filter((c) => c.of === 'yard').reduce((s, c) => s + area(cornersOf(c)), 0)).toBeCloseTo(24 * 16 - 20, 3);
    // at the low side it stands inside the outline and is as high as the floor, at the high side outside it and as high as the land
    const at = (x: number, z: number): Collider | undefined => walls.find((c) => c.of === 'yard' && inside(cornersOf(c), x, z));
    expect(heightsOf(at(-11.85, 3)!)[1]).toBeCloseTo(20, 1);
    expect(at(-12.15, 3)).toBeUndefined();
    expect(heightsOf(at(12.15, 3)!)[1]).toBeCloseTo(21.42, 0);
    expect(at(11.85, 3)).toBeUndefined();
    // and the cellar is shut in all round
    for (let a = 0; a < 40; a++) {
      const hit = rayThings(land, [-4, 18.5, 0], [Math.cos(a / 6.2), 0, Math.sin(a / 6.2)], 10);
      expect(['cellar', 'yard']).toContain(hit?.of);
      expect(Math.max(Math.abs(hit!.at[0] + 4) / 2.5, Math.abs(hit!.at[2]) / 2)).toBeCloseTo(1, 2);
    }
  });
});

describe('what is underfoot', () => {
  const block: Work = { id: 'stones', kind: 'put', things: [{ id: 'block', kind: 'boulder', at: [0, 0], scale: 1.2 }, { id: 'log', kind: 'log', at: [20, 0] }] };
  it('is the ground, or the top of what stands there if a step takes one up to it', () => {
    const land = dry(undefined, [block]), c = collidersIn(land, [-3, -3, 3, 3]).filter((q) => q.of === 'block'), top = Math.max(...c.map((q) => heightsOf(q)[1])), y = floorAt(land, 0, 0);
    expect(y).toBeGreaterThan(10.4);
    expect(y).toBeLessThanOrEqual(top + 0.02);
    expect(floorAt(land, 0, 0, 10)).toBe(groundAt(land, 0, 0));
    expect(floorAt(land, 0, 0, y - STEP + 0.01)).toBeCloseTo(y, 6);
    expect(floorAt(land, 0, 0, y - STEP - 0.01)).toBeLessThan(y);
    const f = footing(land, 0, 0), g = footing(land, 8, 8);
    expect([f.on, g.on]).toEqual(['block', 'ground']);
    expect([f.sound, g.surface.length > 0, g.y]).toEqual(['rock', true, groundAt(land, 8, 8)]);
    const log = collidersIn(land, [15, -5, 25, 5]).find((q) => q.of === 'log')!, [lx, lz] = cornersOf(log).reduce(([a, b], p, _, l): V2 => [a + p[0] / l.length, b + p[1] / l.length], [0, 0]);
    expect([footing(land, lx, lz).on, footing(land, lx, lz).sound]).toEqual(['log', 'wood']);
  });
  it('is the ground where the ground is over one, so that a wall is a wall', () => {
    const land = dry((x) => (x > 4 ? 20 : 10));
    expect(floorAt(land, 30, 0, 10)).toBe(groundAt(land, 30, 0));
    expect(floorAt(land, 30, 0, 10)).toBeCloseTo(20, 1);
  });
  it('is deep in snow, slips in the wet, and is water where water is', () => {
    const land = vale(), m = land.model, at = (state: Parameters<typeof stateOf>[1], x = 90, z = 60): ReturnType<typeof footing> => footing(land, x, z, Infinity, now(m, stateOf(m, { day: 170, hour: 12, ...state })));
    const dry = at({ wet: 0, snow: 0 }), wet = at({ wet: 1, snow: 0 }), snow = at({ snow: 0.4, day: 20 });
    expect(wet.grip).toBeLessThan(dry.grip);
    expect(snow.surface).toBe('snow');
    expect(snow.sinks).toBeGreaterThan(0.15);
    expect(snow.pace).toBeLessThan(dry.pace * 0.8);
    expect(snow.y).toBe(dry.y);
    const river = footing(land, mid(0), 0), w = waterAt(land, mid(0), 0)!;
    expect(river.sound).toBe('water');
    expect(river.water).toBeCloseTo(w.depth, 5);
    expect(river.y + river.water!).toBeCloseTo(fall(0), 1);
  });
  it('is ice where ice bears', () => {
    const land = vale(), m = land.model, cold = now(m, stateOf(m, { day: 20, hour: 12, ice: 0.4 })), thin = now(m, stateOf(m, { day: 20, hour: 12, ice: 0.04 })), level = levelAt(land, 10, 205)!;
    const f = footing(land, 10, 205, level, cold), g = footing(land, 10, 205, level, thin);
    expect([f.on, f.sound]).toEqual(['frozen', 'ice']);
    expect(f.y).toBeCloseTo(level, 1);
    expect(floorAt(land, 10, 205, level, cold)).toBe(f.y);
    expect(g.on).toBe('ground');
    expect(g.water).toBeGreaterThan(1);
  });
  it('is told in under 5 microseconds', () => {
    const land = hills(), at = places(4000, 90);
    for (const [x, z] of at) floorAt(land, x, z, 100);
    let sum = 0;
    const t = least(12, () => at.forEach(([x, z]) => (sum += floorAt(land, x, z, 100))));
    expect(sum).toBeGreaterThan(0);
    expect((t / at.length) * 1000).toBeLessThan(5);
  });
  it('lets no body into a solid, and lets it slide along one', () => {
    const land = hills(), all = collidersIn(land, [-120, -120, 120, 120]).filter((c) => c.shape === 'cylinder' && c.role === 'post').slice(0, 60);
    expect(all.length).toBeGreaterThan(20);
    for (const c of all) if (c.shape === 'cylinder') {
      const x = c.at[0] + c.radius + 0.1, z = c.at[2], [px, pz] = keepOut(land, [x, groundAt(land, x, z), z], 0.3, 1.8);
      expect(Math.hypot(px - c.at[0], pz - c.at[2])).toBeGreaterThan(c.radius + 0.299);
    }
    const yard = dry(undefined, [{ id: 'yard', kind: 'level', outline: square(0, 0, 20), y: 13, skirt: 0, wall: 'limestone' }]);
    let [x, z] = [-14, 2];
    for (let i = 0; i < 100; i++) {
      (x += 0.05), (z += 0.05);
      [x, z] = keepOut(yard, [x, 10, z], 0.3, 1.8);
    }
    // it came to the wall and went on along it
    expect(x).toBeCloseTo(-10.3, 1);
    expect(z).toBeCloseTo(7, 1);
  });
});

describe('ledges', () => {
  it('are the edges of rocks and walls a body can get up onto, with floor behind them', () => {
    const land = dry((x) => 20 + x * 0.12, [{ id: 'yard', kind: 'level', outline: square(0, 0, 24, 16), y: 20, skirt: 0, wall: 'limestone' }]), all = ledgesIn(land, [-20, -20, 20, 20]).filter((l) => l.of === 'yard');
    // up into it at the low side, out of it at the high one
    expect(all.some((l) => l.a[0] < -11.9 && l.inward[0] > 0.99)).toBe(true);
    expect(all.some((l) => l.a[0] > 11.9 && l.inward[0] > 0.99)).toBe(true);
    const rocks = ledgesIn(hills(), [-400, -400, 400, 400]);
    expect(rocks.length).toBeGreaterThan(5);
    for (const [from, list] of [[land, all], [hills(), rocks]] as const) for (const l of list) {
      const m: P3 = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2, (l.a[2] + l.b[2]) / 2], d = Math.min(l.depth, 0.6) / 2, on = floorAt(from, m[0] + l.inward[0] * d, m[2] + l.inward[1] * d);
      expect(Math.hypot(...l.inward)).toBeCloseTo(1, 5);
      expect(Math.abs(l.inward[0] * (l.b[0] - l.a[0]) + l.inward[1] * (l.b[2] - l.a[2]))).toBeLessThan(1e-3 * long([l.b[0] - l.a[0], l.b[2] - l.a[2]]) + 0.02);
      expect(Math.abs(on - m[1]), `${l.of}: floor ${on.toFixed(2)}, ledge ${m[1].toFixed(2)}`).toBeLessThan(0.36);
      expect(m[1] - floorAt(from, m[0] - l.inward[0] * 0.7, m[2] - l.inward[1] * 0.7, m[1] - 0.75)).toBeGreaterThan(0.25);
    }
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
    const land = hills(), all = collidersIn(land, [-160, -160, 160, 160]), hit = (c: Collider, p: P3): boolean => {
      const [foot, top] = heightsOf(c);
      return p[1] >= foot && p[1] <= top && (c.shape === 'cylinder' ? Math.hypot(p[0] - c.at[0], p[2] - c.at[2]) <= c.radius : inside(cornersOf(c), p[0], p[2]));
    };
    let hits = 0;
    places(400, 110, 9).forEach(([x, z], i) => {
      const a = roll2(2, i, 1) * 7, from: P3 = [x, groundAt(land, x, z) + 1, z], way: P3 = [Math.cos(a), 0, Math.sin(a)], met = rayThings(land, from, way, 45), near = all.filter((c) => cornersOf(c).some((q) => Math.abs((q[0] - x) * way[2] - (q[1] - z) * way[0]) < 4));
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
  it('is down at the floor where a pit is open', () => {
    const land = dry(undefined, [{ id: 'pit', kind: 'pit', outline: square(32, 32, 9), depth: 3 }]), h = heightfield(land, { level: 0, i: 0, j: 0 });
    expect(h.cut).toBe(true);
    expect(h.low).toBeCloseTo(7, 1);
    expect(floorAt(land, 32, 32)).toBeCloseTo(h.low, 5);
  });
});

describe('where a body can go', () => {
  let stream: Land | null = null;
  const river = (works: Work[], depth = 1.8, speed = 0.8): Land => {
    const l = (stream ??= madeLand({ height: (x) => 10 - (Math.abs(x) < 5 ? 1.5 : 0), rivers: [{ id: 'r', line: [[0, -256], [0, 256]], level: [9.6, 9.2], width: 8 }] }));
    return withWorks({ ...l, height: l.height.slice(), rivers: l.rivers.map((r) => ({ ...r, depth: r.depth.map(() => depth), speed: r.speed.map(() => speed) })) }, works).land;
  };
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

describe('sites', () => {
  it('are level, dry, spread out and made flat by their works', () => {
    const land = hills(), sites = sitesFor(land, { width: 16, depth: 12, count: 6 });
    expect(sites.length).toBe(6);
    sites.forEach((s, i) => {
      expect(s.slope).toBeLessThan(12 * 1.6);
      expect(waterAt(land, s.at[0], s.at[2])).toBeNull();
      expect(s.toWater).toBeGreaterThan(8);
      expect(Math.hypot(...s.access)).toBeCloseTo(1, 5);
      expect(s.worth).toBeLessThanOrEqual(i ? sites[i - 1].worth : 1);
      for (const q of sites.slice(0, i)) expect(Math.hypot(q.at[0] - s.at[0], q.at[2] - s.at[2])).toBeGreaterThan(36);
    });
    const laid = withWorks(land, sites.flatMap((s, i) => workFor(s, `site${i}`))).land;
    sites.forEach((s, i) => {
      let cut = 0, fill = 0;
      const n = 24;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const u = ((a + 0.5) / n - 0.5) * s.width, v = ((b + 0.5) / n - 0.5) * s.depth, x = s.at[0] + u * Math.cos(s.turn) + v * Math.sin(s.turn), z = s.at[2] - u * Math.sin(s.turn) + v * Math.cos(s.turn), by = heightAt(land, x, z) - s.at[1], each = (s.width * s.depth) / (n * n);
        by > 0 ? (cut += by * each) : (fill -= by * each);
        if (Math.abs(u) < s.width / 2 - 1 && Math.abs(v) < s.depth / 2 - 1) expect(groundAt(laid, x, z)).toBeCloseTo(s.at[1], 2);
      }
      expect(Math.abs(cut - s.cut) + Math.abs(fill - s.fill)).toBeLessThan(0.35 * (cut + fill) + 4);
      expect(collidersIn(laid, [s.at[0] - 4, s.at[2] - 4, s.at[0] + 4, s.at[2] + 4]).filter((c) => c.role !== 'floor')).toEqual([]);
      expect(laid.laid.some((l) => l.work.id === `site${i}/level`)).toBe(true);
    });
    // what is built on is no longer there to be had
    for (const s of sitesFor(laid, { width: 16, depth: 12, count: 6 })) for (const q of sites) expect(Math.hypot(q.at[0] - s.at[0], q.at[2] - s.at[2])).toBeGreaterThan(10);
  });
  it('are near what they are asked near to, away from what they are to be away from, and other ones by another seed', () => {
    const land = hills(), at: V2 = [150, -100], near = sitesFor(land, { width: 10, depth: 8, count: 4, near: { at, within: 160 }, away: [{ at, by: 60 }] });
    expect(near.length).toBeGreaterThan(1);
    for (const s of near) {
      const d = Math.hypot(s.at[0] - at[0], s.at[2] - at[1]);
      expect(d).toBeGreaterThan(57);
      expect(d).toBeLessThan(163);
    }
    const one = sitesFor(land, { width: 10, depth: 8, count: 3, seed: 1 }), two = sitesFor(land, { width: 10, depth: 8, count: 3, seed: 2 });
    expect(sitesFor(land, { width: 10, depth: 8, count: 3, seed: 1 })).toEqual(one);
    expect(two).not.toEqual(one);
    for (const s of sitesFor(land, { width: 10, depth: 8, count: 3, clearOfTrees: true })) expect(collidersIn(land, [s.at[0] - 3, s.at[2] - 3, s.at[0] + 3, s.at[2] + 3]).filter((c) => c.role === 'post').length).toBeLessThan(2);
  });
  it('by the water have it before their front', () => {
    const land = island(), sites = sitesFor(land, { width: 14, depth: 10, count: 3, byWater: 'sea' });
    expect(sites.length).toBe(3);
    for (const s of sites) {
      const ahead = (d: number): boolean => waterAt(land, s.at[0] + Math.sin(s.turn) * (s.depth / 2 + d), s.at[2] + Math.cos(s.turn) * (s.depth / 2 + d)) !== null;
      expect([2, 5, 9, 14, 20].some(ahead)).toBe(true);
      expect(s.at[1]).toBeGreaterThan(0.99);
      expect(s.toWater).toBeLessThan(16);
    }
  });
  it('are none where there is no room', () => {
    expect(sitesFor(dry((x) => 300 + x), { width: 20, depth: 20, count: 3 })).toEqual([]);
  });
});

describe('ways', () => {
  it('go from one place to another no steeper than they may, dry but where they cross', () => {
    const land = hills(), { marks } = derive(land), spawn = marks.find((m) => m.kind === 'spawn')!, from: V2 = [spawn.at[0], spawn.at[2]];
    let crossed = 0, laidOut = 0;
    for (const to of [[-420, 380], [430, 420], [-300, -420], [440, -300]] as V2[]) {
      const r = routeFor(land, from, to, { width: 3, grade: 0.15 });
      expect(r, `to ${to}`).not.toBeNull();
      expect([r!.line[0], r!.line[r!.line.length - 1]]).toEqual([from, to]);
      expect(r!.long).toBeLessThan(Math.hypot(to[0] - from[0], to[1] - from[1]) * 2.2);
      expect(r!.works.length).toBe(1);
      const { land: laid } = withWorks(land, r!.works), way = laid.laid.find((l) => l.work.id === 'route')!, ys = way.ys!;
      laidOut++;
      let steep = 0, wet = 0, all = 0, s = 0;
      way.line!.forEach((p, i) => {
        if (!i) return;
        const q = way.line![i - 1], l = Math.hypot(p[0] - q[0], p[1] - q[1]);
        (s += l), all++, (steep = Math.max(steep, Math.abs(ys[i] - ys[i - 1]) / l));
        if (waterAt(laid, p[0], p[1]) && !(way.crossings ?? []).some((c) => s > c.from - 3 && s < c.to + 3)) wet++;
      });
      expect(steep).toBeLessThan(0.16);
      expect(wet / all).toBeLessThan(0.01);
      for (const c of way.crossings ?? []) {
        crossed++;
        expect(c.to - c.from).toBeLessThan(40);
      }
    }
    expect(laidOut).toBe(4);
    expect(crossed).toBeGreaterThan(0);
  });
  it('can be walked from end to end, with nothing on them', () => {
    const land = hills(), { marks } = derive(land), spawn = marks.find((m) => m.kind === 'spawn')!, s = sitesFor(land, { width: 14, depth: 10, near: { at: [spawn.at[0], spawn.at[2]], within: 500 }, away: [{ at: [spawn.at[0], spawn.at[2]], by: 200 }] })[0], r = routeFor(land, [spawn.at[0], spawn.at[2]], [s.at[0] + s.access[0] * 9, s.at[2] + s.access[1] * 9], { width: 3 })!, laid = withWorks(land, [...workFor(s), ...r.works]).land, way = laid.laid.find((l) => l.work.id === 'route')!, bridges = way.crossings ?? [];
    // the walker of docs/CONTRACT.md, told to go to the next point of the way each time
    let [x, z] = [spawn.at[0], spawn.at[2]], y = spawn.at[1], gone = 0, most = 0, steps = 0;
    way.line!.slice(1).forEach(([tx, tz], i) => {
      const [ax, az] = way.line![i], l = Math.hypot(tx - ax, tz - az);
      gone += l;
      if (bridges.some((c) => gone > c.from - 2 && gone - l < c.to + 2)) return void ([x, z, y] = [tx, tz, floorAt(laid, tx, tz)]);
      for (let k = 0; k < 40 && Math.hypot(tx - x, tz - z) > 0.12; k++, steps++) {
        const d = Math.hypot(tx - x, tz - z), [nx, nz] = keepOut(laid, [x + ((tx - x) / d) * 0.1, y, z + ((tz - z) / d) * 0.1], 0.3, 1.8), h = floorAt(laid, nx, nz, y);
        expect(h - y, `at ${nx.toFixed(1)}, ${nz.toFixed(1)}`).toBeLessThan(0.35);
        (x = nx), (z = nz), (y = h);
      }
      most = Math.max(most, Math.hypot(tx - x, tz - z));
    });
    expect(steps).toBeGreaterThan(1500);
    expect(most).toBeLessThan(0.13);
  });
  it('go square over a river, or round a lake, or nowhere', () => {
    const land = vale(), r = routeFor(land, [-150, 60], [170, 90], { width: 4 })!, laid = withWorks(land, r.works).land.laid[0], c = laid.crossings!.filter((q) => q.of === 'main');
    expect(c.length).toBe(1);
    // (the river is 8 m wide: gone over square, the gap is that and a bank of 6.3 m on each side)
    expect(c[0].to - c[0].from).toBeLessThan(26);
    const round = routeFor(land, [-110, 205], [130, 205], { span: 0 });
    expect(round === null || round.line.every(([x, z]) => waterAt(land, x, z)?.kind !== 'lake')).toBe(true);
    const sound = madeLand({ sea: true, height: (x) => (Math.abs(x) < 80 ? -5 : 6) });
    expect(routeFor(sound, [-150, 0], [150, 0])).toBeNull();
    expect(routeFor(sound, [-150, 0], [-120, 80])).not.toBeNull();
  });
  it('use the ways that are there', () => {
    const road: Work = { id: 'road', kind: 'way', line: [[-200, 0], [200, 0]], width: 4, skirt: 2, surface: 'track' }, land = dry(undefined, [road]), r = routeFor(land, [-180, 60], [180, 60], { id: 'lane' })!;
    expect(r.works.map((w) => w.id)).toEqual(['lane', 'lane/2']);
    expect(r.works.reduce((s, w) => s + w.line.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - w.line[i - 1][0], p[1] - w.line[i - 1][1]) : 0), 0), 0)).toBeLessThan(230);
    expect(r.line.some(([x, z]) => Math.abs(x) < 60 && Math.abs(z) < 0.5) || r.line.some((p, i) => i > 0 && Math.abs(p[1]) < 0.5 && Math.abs(r.line[i - 1][1]) < 0.5)).toBe(true);
    expect(routeFor(land, [-150, 0], [150, 0])!.works).toEqual([]);
  });
  it('are none to or from a place off the land', () => {
    expect(routeFor(dry(), [-150, 0], [900, 0])).toBeNull();
    expect(routeFor(dry(), [0, -5000], [150, 0])).toBeNull();
  });
});

describe('what has a name', () => {
  it('is where its kind says it is', () => {
    for (const land of [hills(), island()]) {
      const { marks } = derive(land), of = (k: string): typeof marks => marks.filter((m) => m.kind === k), [w, d] = land.model.size;
      for (const m of marks) {
        expect(Math.abs(m.at[0]) <= w / 2 && Math.abs(m.at[2]) <= d / 2, m.id).toBe(true);
        if (m.facing) expect(Math.hypot(...m.facing), m.id).toBeCloseTo(1, 4);
        expect(m.size, m.id).toBeGreaterThan(0);
      }
      expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
      expect(of('summit').length).toBeGreaterThan(0);
      for (const m of of('summit')) for (let a = 0; a < 8; a++) expect(heightAt(land, m.at[0] + 40 * Math.cos(a), m.at[2] + 40 * Math.sin(a)), m.id).toBeLessThan(m.at[1] + 1);
      for (const m of of('beach')) {
        const f = (d2: number): V2 => [m.at[0] + m.facing![0] * d2, m.at[2] + m.facing![1] * d2];
        expect([10, 18, 26].some((q) => waterAt(land, ...f(q)) !== null), `${m.id} has water before it`).toBe(true);
        expect(waterAt(land, ...f(-12)), `${m.id} has land behind it`).toBeNull();
      }
      for (const m of of('ford')) expect(waterAt(land, m.at[0], m.at[2])!.depth, m.id).toBeLessThan(0.8);
      for (const m of of('clearing')) expect(collidersIn(land, [m.at[0] - 5, m.at[2] - 5, m.at[0] + 5, m.at[2] + 5]).filter((c) => c.role === 'post').length, m.id).toBeLessThan(3);
      const [spawn, ...more] = of('spawn');
      expect(more).toEqual([]);
      expect(waterAt(land, spawn.at[0], spawn.at[2])).toBeNull();
      expect(spawn.at[1]).toBeCloseTo(groundAt(land, spawn.at[0], spawn.at[2]), 5);
      expect(keepOut(land, spawn.at, 0.6, 1.8)).toEqual([spawn.at[0], spawn.at[2]]);
      // (no trunk or rock is close before the eyes: in a wood there is always one somewhere)
      for (const a of [-0.08, 0, 0.08]) expect(rayThings(land, [spawn.at[0], spawn.at[1] + 1.65, spawn.at[2]], [spawn.facing![0] + spawn.facing![1] * a, 0, spawn.facing![1] - spawn.facing![0] * a], 10)).toBeNull();
      const e = 3, slope = Math.hypot(heightAt(land, spawn.at[0] + e, spawn.at[2]) - heightAt(land, spawn.at[0] - e, spawn.at[2]), heightAt(land, spawn.at[0], spawn.at[2] + e) - heightAt(land, spawn.at[0], spawn.at[2] - e)) / (2 * e);
      expect(slope).toBeLessThan(0.2);
    }
    const kinds = new Set(derive(island()).marks.map((m) => m.kind));
    for (const k of ['beach', 'headland', 'view', 'spawn'] as const) expect(kinds.has(k), k).toBe(true);
  });
  it('finds the pass between two hills, the ford of a river and a cove', () => {
    const two = dry((x, z) => 10 + 40 * Math.exp(-((x - 90) ** 2 + z * z) / 4000) + 30 * Math.exp(-((x + 90) ** 2 + z * z) / 4000)), pass = derive(two).marks.filter((m) => m.kind === 'pass'), tops = derive(two).marks.filter((m) => m.kind === 'summit');
    expect(tops.map((m) => Math.round(m.at[0] / 10) * 10)).toEqual([90, -90]);
    expect(pass.length).toBe(1);
    expect(Math.abs(pass[0].at[0])).toBeLessThan(16);
    expect(Math.abs(pass[0].facing![1])).toBeGreaterThan(0.9);
    const bay = madeLand({ sea: true, height: (x, z) => (Math.hypot(x, z - 40) < 40 || z > 40 ? -4 : 3 + Math.min(6, 0.05 * Math.hypot(x, z))) }), cove = derive(bay).marks.filter((m) => m.kind === 'cove');
    expect(cove.length).toBeGreaterThan(0);
    expect(Math.hypot(cove[0].at[0], cove[0].at[2])).toBeLessThan(30);
    expect(cove[0].facing![1]).toBeGreaterThan(0.8);
    const { marks } = derive(vale());
    expect(marks.filter((m) => m.kind === 'meeting').map((m) => m.of)).toEqual(['brook']);
    expect(marks.find((m) => m.id === 'mouth/main')!.at[1]).toBeCloseTo(fall(150), 1);
    expect(marks.find((m) => m.id === 'lake/mere')!.size).toBeGreaterThan(30);
  });
  it('keeps its name and its place whatever is built, but for what goes on the built ground', () => {
    const land = hills(), before = derive(land), s = sitesFor(land, { width: 20, depth: 20 })[0], spawn = before.marks.find((m) => m.kind === 'spawn')!, r = routeFor(land, [spawn.at[0], spawn.at[2]], [s.at[0] + s.access[0] * 14, s.at[2] + s.access[1] * 14])!, after = derive(withWorks(land, [...workFor(s), ...r.works]).land), rest = after.marks.filter((m) => m.kind !== 'crossing');
    expect(rest.map((m) => m.id)).toEqual(before.marks.map((m) => m.id));
    rest.forEach((m, i) => expect(Math.hypot(m.at[0] - before.marks[i].at[0], m.at[2] - before.marks[i].at[2]), m.id).toBeLessThan(m.kind === 'spawn' ? 14 : 1e-9));
    expect(after.crossings.map((c) => c.id)).toEqual(after.marks.filter((m) => m.kind === 'crossing').map((m) => m.id));
  });
  it('is plain data', () => {
    for (const land of [hills(), farm(), vale([{ id: 'road', kind: 'way', line: [[-150, 40], [150, 40]], width: 4, skirt: 2, surface: 'track' }])]) {
      const d = derive(land);
      expect(JSON.parse(JSON.stringify(d))).toEqual(d);
      expect(d.bounds.low).toBeLessThan(d.bounds.high);
      for (const r of d.rivers) {
        expect(r.line.length).toBe(r.width.length);
        for (let i = 1; i < r.line.length; i++) expect(r.line[i][1]).toBeLessThanOrEqual(r.line[i - 1][1] + 1e-4);
      }
    }
    expect(derive(farm()).parcels.length).toBeGreaterThan(8);
    const { crossings } = derive(vale([{ id: 'road', kind: 'way', line: [[-150, 40], [150, 40]], width: 4, skirt: 2, surface: 'track' }]));
    expect(crossings.map((c) => [c.id, c.way, c.of])).toEqual([['crossing/road.1', 'road', 'main']]);
    // a map of a river loses no more than its own width
    const land = hills(), long2 = land.rivers[0], line = derive(land).rivers[0].line;
    for (const [i, p] of long2.line.entries()) {
      let far = Infinity;
      for (let k = 1; k < line.length; k++) {
        const [ax, , az] = line[k - 1], [bx, , bz] = line[k], t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
        far = Math.min(far, Math.hypot(ax + (bx - ax) * t - p[0], az + (bz - az) * t - p[1]));
      }
      expect(far).toBeLessThan(Math.max(1, long2.width[i]));
    }
  });
  it('is little where all is sea, and still somewhere to begin', () => {
    const sea = shape(modelOf({ warmth: 14, rain: 0.6 }, [{ kind: 'base', height: -12 }], undefined, { size: 256, seed: 3, waters: { sea: true } })), d = derive(sea);
    expect(d.marks.map((m) => m.kind)).toEqual(['spawn']);
    expect(floorAt(sea, 0, 0)).toBeLessThan(0);
    expect(sitesFor(sea, { width: 10, depth: 10 })).toEqual([]);
    expect(routeFor(sea, [-60, 0], [60, 0])).toBeNull();
    expect(reach(sea, [0, 0]).share).toBe(0);
  });
  it('is found soon enough for two kilometres', () => {
    const land = hills();
    derive(land);
    // (each time as if for the first: what was found is kept by the land's heights. It is to take 200 ms at the most; a machine with other work gets twice that before this fails)
    expect(least(8, () => derive({ ...land, height: land.height.slice() }))).toBeLessThan(400);
  });
});
