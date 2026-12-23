// What a game is given and asks: held to the ground it is drawn on, to the things that are strewn, and to plain sums done
// the long way round.
import { describe, expect, it } from 'vitest';
import { boxed, collidersIn, derive, floorAt, footing, groundAt, groundTriangles, heightAt, heightfield, idOf, inside, keepOut, ledgesIn, levelAt, now, openAt, parcelsOf, plan, PLOT, prepare, prepared, rayGround, rayThings, reach, routeFor, sees, shape, sitesFor, stateOf, STEP, strew, thingOf, thingsNear, waterAt, withGone, withWorks, workFor, plantOf, type Collider, type Floor, type Land, type P3, type Rect, type V2, type Work } from '../src';
import { boundsNear, isGate, within, type Bound } from '../src/fields';
import { isKnown, isTold, reachIn } from '../src/game/bodies';
import { goingOf } from '../src/game/going';
import { pointAt, spotOf } from '../src/game/wild';
import { roll2 } from '../src/rng';
import { modelOf } from './support/cover';
import { drawn, fall, madeLand, mid, vale as valley } from './support/made';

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
/** Farms of small fields between hedges or walls, a brook or two among them. */
const farms = (seed: number, cell = 2): Land => {
  const m = modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 512, seed, use: { share: 0.8, parcel: 60, crops: [['pasture', 1]], bounds: seed % 3 ? 'hedge' : 'wall', lay: 'patch' } });
  return shape({ ...m, grid: { cell, step: 1 } });
};
const square = (x: number, z: number, w: number, d = w): V2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
let level: Land | null = null;
/** Dry land of any height, without making the rest of one each time: 512 m, of flat ground unless it is told, with the grain that all ground has. */
const dry = (height: (x: number, z: number) => number = () => 10, works: Work[] = []): Land => {
  const l = (level ??= madeLand({ height: () => 10 })), h = Float32Array.from(l.height, (_, k) => height((k % l.nx) * l.cell - 256, ((k / l.nx) | 0) * l.cell - 256));
  return withWorks({ ...l, height: h, low: Math.min(...h.subarray(0, 60000)), high: Math.max(...h.subarray(0, 60000)) }, works).land;
};
let stream: Land | null = null;
/** Two level banks with a river 8 m wide between them; `rough` is laid on the west one. */
const river = (works: Work[], depth = 1.8, speed = 0.8, rough: (x: number, z: number) => number = () => 0): Land => {
  const l = (stream ??= madeLand({ height: (x) => 10 - (Math.abs(x) < 5 ? 1.5 : 0), rivers: [{ id: 'r', line: [[0, -256], [0, 256]], level: [9.6, 9.2], width: 8 }] }));
  return withWorks({ ...l, height: l.height.map((h, k) => h + ((k % l.nx) * l.cell < 248 ? rough((k % l.nx) * l.cell - 256, ((k / l.nx) | 0) * l.cell - 256) : 0)), rivers: l.rivers.map((r) => ({ ...r, depth: r.depth.map(() => depth), speed: r.speed.map(() => speed) })) }, works).land;
};
/** Places by a rule, the same each time, within `by` metres of the middle. */
const places = (n: number, by: number, seed = 5): V2[] => Array.from({ length: n }, (_, i) => [(roll2(seed, i, 0) * 2 - 1) * by, (roll2(seed, i, 1) * 2 - 1) * by]);
const long = (a: ArrayLike<number>): number => Math.hypot(...Array.from(a));
const cornersOf = (c: Collider): V2[] => {
  if (c.shape === 'prism') return c.outline[0][0];
  if (c.shape === 'cylinder') return Array.from({ length: 12 }, (_, i): V2 => [c.at[0] + c.radius * Math.cos((i * Math.PI) / 6), c.at[2] + c.radius * Math.sin((i * Math.PI) / 6)]);
  return square(0, 0, c.size[0], c.size[2]).map(([x, z]): V2 => [c.at[0] + x * Math.cos(c.yaw) + z * Math.sin(c.yaw), c.at[2] - x * Math.sin(c.yaw) + z * Math.cos(c.yaw)]);
};
/** How high a collider's top is at a place: of a prism that lies with a slope, the plane through its corners. */
const topOf = (c: Collider, x: number, z: number): number => {
  if (c.shape !== 'prism' || !c.tops) return heightsOf(c)[1];
  const r = c.outline[0][0], h = c.tops, n = r.length, mx = r.reduce((s, p) => s + p[0], 0) / n, mz = r.reduce((s, p) => s + p[1], 0) / n, my = h.reduce((s, y) => s + y, 0) / n;
  let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0;
  r.forEach(([a, b], i) => ((xx += (a - mx) ** 2), (xz += (a - mx) * (b - mz)), (zz += (b - mz) ** 2), (xy += (a - mx) * (h[i] - my)), (zy += (b - mz) * (h[i] - my))));
  const d = xx * zz - xz * xz;
  return my + ((xy * zz - zy * xz) / d) * (x - mx) + ((zy * xx - xy * xz) / d) * (z - mz);
};
const heightsOf = (c: Collider): [number, number] => (c.shape === 'prism' ? [c.y - c.thick, c.y] : [c.at[1], c.at[1] + (c.shape === 'box' ? c.size[1] : c.height)]);
/** Milliseconds of the processor's own time: what else the machine does is not in it. */
const spent = (f: () => void): number => {
  const t = process.cpuUsage();
  f();
  const u = process.cpuUsage(t);
  return (u.user + u.system) / 1000;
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
    const land = hills(), post = collidersIn(land, [-128, -128, 128, 128]).find((c) => c.role === 'post')!, t = thingOf(land, post.of)!, [x, , z] = t.at, box: Rect = [x - 2, z - 2, x + 2, z + 2], other = { px: x < 0 ? 1 : -2, pz: z < 0 ? 1 : -2 }, all = collidersIn(land, other);
    const felled = withGone(land, [{ layer: t.layer, at: [x, z] }]).land;
    expect(collidersIn(land, box).some((c) => c.of === post.of)).toBe(true);
    expect(collidersIn(felled, box).some((c) => c.of === post.of)).toBe(false);
    expect(rayThings(felled, [x - 1.5, t.at[1] + 1.2, z], [1, 0, 0], 1.6)?.of).not.toBe(post.of);
    expect(collidersIn(withGone(felled, []).land, box).some((c) => c.of === post.of)).toBe(true);
    expect(collidersIn(felled, other)).toEqual(all);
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
  it('is a wall where a field has one: as high as a gate all along, and no higher than one climbs', () => {
    const land = farms(3), all = new Set<Bound>();
    for (let x = -240; x <= 240; x += 16) for (let z = -240; z <= 240; z += 16) for (const b of boundsNear(land, x, z)) if (b.kind === 'wall') all.add(b);
    let n = 0, up = 0, steep = 0;
    for (const { line } of all) for (let i = 0; i + 1 < line.length; i++) for (const t of [0.2, 0.5, 0.8]) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = groundAt(land, x, z), out: V2 = [-(bz - az) / l, (bx - ax) / l];
      const over = floorAt(land, x, z) - y;
      // (a gate, the bank of a brook; and where two meet the higher tells)
      if (over < 0.01 || boundsNear(land, x, z).some((b) => b.kind === 'wall' && b.line !== line && within(b.line, x, z, 2) < 2)) continue;
      n++, expect(over, `${x} ${z}`).toBeGreaterThan(0.8);
      if (over > 1.1) steep++, expect(over, `${x} ${z}`).toBeLessThan(1.35);
      // whoever goes straight at it is kept on his side, and stands on it once he is up there
      let [px, pz] = [x - out[0] * 1.5, z - out[1] * 1.5];
      for (let s = 0; s < 100; s++) [px, pz] = keepOut(land, [px + out[0] * 0.03, groundAt(land, px, pz), pz + out[1] * 0.03], 0.3, 1.8);
      if ((px - x) * out[0] + (pz - z) * out[1] > -0.5) up++;
      expect(floorAt(land, x, z, y + over - 0.3)).toBe(y + over);
    }
    // (but where it goes down to a brook, and ends there, and one goes round it)
    expect(n).toBeGreaterThan(300), expect(up / n).toBeLessThan(0.01), expect(steep / n).toBeLessThan(0.02);
    expect(ledgesIn(land, [-100, -100, 100, 100]).filter((l) => l.of.startsWith('stones')).length).toBeGreaterThan(100);
  });
  it('has the slope a rock lies with in its tops, and that is what is stood on', () => {
    const land = hills(), all = collidersIn(land, [-256, -256, 256, 256]).filter((c) => c.shape === 'prism' && c.tops);
    expect(all.length).toBeGreaterThan(20);
    let stood = 0, most = 0;
    for (const c of all) if (c.shape === 'prism') {
      const ring = c.outline[0][0], tops = c.tops!, mx = ring.reduce((s, p) => s + p[0], 0) / ring.length, mz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      expect(tops.length).toBe(ring.length);
      expect(Math.min(...tops) - 1e-6 <= c.y && c.y <= Math.max(...tops) + 1e-6, c.of).toBe(true);
      expect(Math.max(...tops) - Math.min(...tops), c.of).toBeLessThan(1.5);
      most = Math.max(most, Math.max(...tops) - Math.min(...tops));
      ring.forEach(([ax, az], i) => {
        // (all in one plane, and a foot near a corner is at the height that is told there, unless another solid is higher)
        const x = mx + (ax - mx) * 0.98, z = mz + (az - mz) * 0.98, y = topOf(c, x, z);
        expect(topOf(c, ax, az)).toBeCloseTo(tops[i], 4);
        if (y < groundAt(land, x, z)) return;
        expect(floorAt(land, x, z), c.of).toBeGreaterThan(y - 1e-3);
        stood += Math.abs(floorAt(land, x, z) - y) < 1e-3 ? 1 : 0;
      });
    }
    expect(stood).toBeGreaterThan(60);
    expect(most).toBeGreaterThan(0.05);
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

describe('a pit with a corner that goes into it', () => {
  it('has a wall along the whole of its edge', () => {
    // (a cellar with the trench of its stair; one goes at each metre of the edge from without, and from within)
    const ring: V2[] = [[-4, -3], [4, -3], [4, 1], [1, 1], [1.3, 4], [-4, 4]];
    for (const turn of [0, 0.4]) {
      const c = Math.cos(turn), s = Math.sin(turn), outline = ring.map(([a, b]): V2 => [a * c + b * s, b * c - a * s]), land = dry(undefined, [{ id: 'pit', kind: 'pit', outline, depth: 2 }]);
      outline.forEach(([x, z], i) => {
        const [u, v] = outline[(i + 1) % 6], l = Math.hypot(u - x, v - z), nx = (v - z) / l, nz = (x - u) / l;
        for (let d = 0.35; d < l - 0.3; d += 0.2) {
          const q: V2 = [x + ((u - x) * d) / l, z + ((v - z) * d) / l], side = inside(outline, q[0] + nx * 0.2, q[1] + nz * 0.2) ? 1 : -1, at = keepOut(land, [q[0] + nx * side * 0.1, 8, q[1] + nz * side * 0.1], 0.3, 1.8);
          expect((at[0] - q[0]) * nx * side + (at[1] - q[1]) * nz * side, `${turn}, edge ${i}, ${d.toFixed(1)}`).toBeGreaterThan(0.29);
        }
      });
    }
  });
});

describe('a town', () => {
  /** Yards with walls, cellars in them and terraces against one another, on a slope. */
  const house = (i: number): Work[] => {
    const x = (i % 7) * 21 - 66, z = Math.floor(i / 7) * 19 - 60;
    return [{ id: `yard${i}`, kind: 'level', outline: square(x, z, 20, 16), skirt: 0, wall: 'granite' }, ...(i % 3 ? [] : [{ id: `cellar${i}`, kind: 'pit', outline: square(x + (i % 2) * 6, z, 9, 7), depth: 2.4 } as Work])];
  };
  it('has the same walls and floors however it was built', () => {
    let land = dry((x, z) => 40 + x * 0.12 + z * 0.05);
    for (let i = 0; i < 28; i++) {
      land = withWorks(land, i % 6 === 5 ? land.model.works.filter((_, k) => k !== i % 4) : [...land.model.works, ...house(i)]).land;
      if (i % 9 === 8) land = withWorks(land, [...land.model.works.slice(2), ...land.model.works.slice(0, 2)]).land;
      expect(collidersIn(land, [-200, -200, 200, 200]).length).toBeGreaterThan(0);
    }
    const told = collidersIn(land, [-200, -200, 200, 200]), other = withWorks({ ...land, height: land.height.slice(), laid: [], model: { ...land.model, works: [] } }, land.model.works).land;
    expect(told.length).toBeGreaterThan(100);
    expect(told).toEqual(collidersIn(other, [-200, -200, 200, 200]));
  });
  it('keeps the walls that are there when a house is built beside them', () => {
    const land = dry((x, z) => 40 + x * 0.12 + z * 0.05, Array.from({ length: 28 }, (_, i) => house(i)).flat()), built = (l: Land): Collider[] => collidersIn(l, [-200, -200, 200, 200]).filter((c) => /^(yard|cellar)/.test(c.of)), had = new Set(built(land));
    const more = built(withWorks(land, [...land.model.works, { id: 'new', kind: 'level', outline: square(-66, -78, 12), skirt: 0, wall: 'granite' }]).land);
    // (the same objects, not worked out again: a town of hundreds would stand still for it)
    expect([...new Set(more.filter((c) => !had.has(c)).map((c) => c.of))].filter((id) => !['yard0', 'yard1', 'cellar0'].includes(id))).toEqual([]);
    expect(more.filter((c) => had.has(c)).length).toBeGreaterThan(had.size * 0.8);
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
    let t = Infinity;
    for (let i = 0; i < 12; i++) t = Math.min(t, spent(() => at.forEach(([x, z]) => (sum += floorAt(land, x, z, 100)))));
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

describe('floors of the game', () => {
  it('come before the ground, and are told as what they are', () => {
    const land = river([]), deck = { y: 10.4, on: 'bridge' }, stairs = { y: 9, on: 'cellar', surface: 'limestone' }, own = (x: number, z: number, from: number): Floor | null => (Math.abs(x) < 8 && Math.abs(z) < 2 && deck.y <= from + STEP ? deck : Math.abs(x + 40) < 3 && Math.abs(z) < 3 ? stairs : null);
    expect([floorAt(land, 0, 0, 10.2, undefined, own), floorAt(land, 0, 3, 10.2, undefined, own), floorAt(land, -40, 0, 9.1, undefined, own)]).toEqual([10.4, groundAt(land, 0, 3), 9]);
    // (whoever swims under a bridge is not lifted onto it)
    expect(floorAt(land, 0, 0, 8, undefined, own)).toBe(groundAt(land, 0, 0));
    const f = footing(land, 0, 0, 10.4, undefined, own), under = footing(land, 0, 0, 8, undefined, own);
    expect([f.y, f.on, f.sound, f.water]).toEqual([10.4, 'bridge', 'wood', undefined]), expect(under.water).toBeGreaterThan(1);
    expect(footing(land, -40, 0, 9.1, undefined, own)).toMatchObject({ y: 9, on: 'cellar', surface: 'limestone' });
    // in the rain a deck is as wet as what lies beside it
    const wet = now(land.model, stateOf(land.model, { weather: 'rain' }));
    expect(footing(land, 0, 0, 10.4, wet, own).grip).toBeLessThan(f.grip);
  });
});

describe('ledges', () => {
  it('are the edges of rocks and walls a body can get up onto, with floor behind them', () => {
    const land = dry((x) => 20 + x * 0.12, [{ id: 'yard', kind: 'level', outline: square(0, 0, 24, 16), y: 20, skirt: 0, wall: 'limestone' }]), all = ledgesIn(land, [-20, -20, 20, 20]).filter((l) => l.of === 'yard');
    // up into it at the low side, out of it at the high one
    expect(all.some((l) => l.a[0] < -11.9 && l.inward[0] > 0.99)).toBe(true);
    expect(all.some((l) => l.a[0] > 11.9 && l.inward[0] > 0.99)).toBe(true);
    // and out of a pit, all the way round
    const hole = dry(undefined, [{ id: 'pit', kind: 'pit', outline: square(0, 0, 6, 4), depth: 2 }]), out = ledgesIn(hole, [-10, -10, 10, 10]);
    expect(out.reduce((s, l) => s + long([l.b[0] - l.a[0], l.b[2] - l.a[2]]), 0)).toBeCloseTo(20, 3);
    for (const l of out) expect([l.of, Math.abs(l.a[1] - 10) < 0.2, l.inward[0] * (l.a[0] + l.b[0]) + l.inward[1] * (l.a[2] + l.b[2]) > 0, l.a[1] - floorAt(hole, 0, 0) > 1.7]).toEqual(['pit', true, true, true]);
    const rocks = ledgesIn(hills(), [-256, -256, 256, 256]);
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
    const m = modelOf({ warmth: 9, rain: 0.5 }, [{ kind: 'base', height: 40 }, { kind: 'rolls', height: 18, length: 480, crest: 0.2, rough: 0.3 }], undefined, { size: 1024, seed: 5, use: { share: 0.8, parcel: 60, crops: [['pasture', 1]], bounds: 'hedge', lay: 'patch' } }), land = shape(m), steps: number[] = [];
    for (let left = 1; left > 0; ) steps.push(spent(() => void (left = prepare(land, [100, 60], 30))));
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
  it('are where one can walk to, if that is asked', () => {
    // (a deep river between two banks, the far one the better ground)
    const land = river([], 1.8, 0.8, (x, z) => 0.9 * Math.sin(x / 9) * Math.cos(z / 11)), any = sitesFor(land, { width: 14, depth: 10, count: 3 }), near = sitesFor(land, { width: 14, depth: 10, count: 3, from: [-60, 0] });
    expect(any.some((s) => s.at[0] > 0)).toBe(true);
    expect(near.length).toBe(3);
    expect(near.every((s) => s.at[0] < 0)).toBe(true);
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
    // nor up a cliff all the way across, unless that is asked
    const cliff = dry((x) => 10 + Math.min(24, Math.max(0, x * 1.6)));
    expect(routeFor(cliff, [-80, 0], [80, 20])).toBeNull();
    expect(routeFor(cliff, [-80, 0], [80, 20], { steepest: 2 })!.steepest).toBeGreaterThan(1);
  });
  it('are found wherever one can go, on steep ground known only every eight metres too', () => {
    const land = madeLand({ size: [2048, 2048], cell: 8, height: (x, z) => 120 + 60 * Math.abs(((x / 160) % 2) - 1) + 12 * Math.sin(z / 25 + x / 40) }), from: V2 = [0, 0], can = reach(land, from);
    const to = Array.from({ length: 24 }, (_, i): V2 => [Math.cos(i * 0.7) * (200 + i * 30), Math.sin(i * 0.7) * (200 + i * 30)]).filter((p) => can.has(...p));
    expect(to.length).toBeGreaterThan(12);
    for (const p of to) expect(routeFor(land, from, p), `to ${p}`).not.toBeNull();
  });
  it('do not go along a sound from skerry to skerry, as one bridge too long for anybody', () => {
    const sound = madeLand({ sea: true, height: (x, z) => (Math.abs(x) > 80 || [-42, 0, 42].some((a) => Math.hypot(x - a, z) < 7) ? 6 : -5) });
    expect(routeFor(sound, [-150, 0], [150, 0], { span: 40 })).toBeNull();
    // (an island is no skerry: there one bridge ends and another begins)
    const isles = madeLand({ sea: true, height: (x, z) => (Math.abs(x) > 60 || (Math.abs(x) < 30 && Math.abs(z) < 40) ? 6 : -5) }), r = routeFor(isles, [-150, 0], [150, 0], { span: 40 })!, { crossings } = derive(withWorks(isles, r.works).land);
    expect(crossings.length).toBe(2);
    for (const c of crossings) expect(c.span).toBeLessThan(55);
  });
  it('use the ways that are there', () => {
    const road: Work = { id: 'road', kind: 'way', line: [[-200, 0], [200, 0]], width: 4, skirt: 2, surface: 'track' }, land = dry(undefined, [road]), r = routeFor(land, [-180, 60], [180, 60], { id: 'lane' })!;
    expect(r.works.map((w) => w.id)).toEqual(['lane', 'lane/2']);
    expect(r.works.reduce((s, w) => s + w.line.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - w.line[i - 1][0], p[1] - w.line[i - 1][1]) : 0), 0), 0)).toBeLessThan(230);
    expect(r.line.some(([x, z]) => Math.abs(x) < 60 && Math.abs(z) < 0.5) || r.line.some((p, i) => i > 0 && Math.abs(p[1]) < 0.5 && Math.abs(r.line[i - 1][1]) < 0.5)).toBe(true);
    expect(routeFor(land, [-150, 0], [150, 0])!.works).toEqual([]);
  });
  it('begin at a door in the midst of a great yard, and go round the yard of another', () => {
    const yard = (id: string, x: number, z: number): Work => ({ id, kind: 'level', outline: square(x, z, 44, 32), y: 10, skirt: 3 }), land = dry(undefined, [yard('hall', -120, 0), yard('barn', 0, 0), yard('mill', 120, 0)]);
    for (const [from, to] of [[[-120, 0], [120, 0]], [[-120, 0], [60, 90]], [[60, 90], [120, 0]]] as V2[][]) {
      const r = routeFor(land, from, to)!;
      expect(r, `${from} to ${to}`).not.toBeNull();
      expect([r.line[0], r.line.at(-1)]).toEqual([from, to]);
      expect(r.line.some(([x, z]) => inside(square(0, 0, 44, 32), x, z)), `${from} to ${to}`).toBe(false);
    }
  });
  it('to the door of a house come round it, and leave its cellar and a pit by the wayside open', () => {
    const house = (x: number, z: number, turn: number, works: Work[] = []): { land: Land; at: (a: number, b: number) => V2 } => {
      const at = (a: number, b: number): V2 => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)], ring = (a0: number, b0: number, a1: number, b1: number): V2[] => [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)];
      return { at, land: dry(undefined, [{ id: 'level', kind: 'level', outline: ring(-4, -3, 4, 3), margin: 0.5, y: 10, skirt: { slope: 26 } }, { id: 'cellar', kind: 'pit', outline: ring(-2, -2.4, 2, 0), depth: 2.2 }, ...works]) };
    };
    for (let i = 0; i < 12; i++) {
      const { land, at } = house(i * 1.3, i * 0.7, i * 0.55), door = at(0, 3 + [0.5, 1.5, 4][i % 3]), r = routeFor(land, i % 2 ? door : at(6 * (i - 6), -90), i % 2 ? at(6 * (i - 6), -90) : door)!, { land: laid } = withWorks(land, [...land.laid.map((l) => l.work), ...r.works]), c = Math.cos(i * 0.55), s = Math.sin(i * 0.55);
      const within = r.line.slice(1).some(([x, z], k) => Array.from({ length: 21 }, (_, q): V2 => [r.line[k][0] + ((x - r.line[k][0]) * q) / 20 - i * 1.3, r.line[k][1] + ((z - r.line[k][1]) * q) / 20 - i * 0.7]).some(([x, z]) => Math.abs(x * c - z * s) < 4 && Math.abs(x * s + z * c) < 3));
      expect(within, `house ${i}`).toBe(false);
      expect([[-1.8, -2.2], [1.8, -2.2], [0, -1.2], [-1.8, -0.2], [1.8, -0.2]].every(([a, b]) => openAt(laid, ...at(a, b))), `house ${i}`).toBe(true);
    }
    // (a grave is narrower than the points of the raster are apart)
    const { land } = house(150, 0, 0, [{ id: 'grave', kind: 'pit', outline: square(1, 1, 1.4), depth: 2 }]);
    expect(openAt(withWorks(land, [...land.laid.map((l) => l.work), ...routeFor(land, [-60, 1], [60, 1])!.works]).land, 1, 1)).toBe(true);
  });
  it('go along a lane between two rows of houses as wide as they are, and leave every yard and cellar beside it alone', () => {
    const rows = (gap: number): Work[] => Array.from({ length: 12 }, (_, i) => [-1, 1].flatMap((side): Work[] => [{ id: `y${side}.${i}`, kind: 'level', outline: square(i * 9 - 50, side * (gap / 2 + 5), 9, 10), y: 10, skirt: 1 }, { id: `c${side}.${i}`, kind: 'pit', outline: square(i * 9 - 50, side * (gap / 2 + 5), 6, 7), depth: 2 }])).flat();
    for (const gap of [1, 3, 4, 5, 6]) {
      const land = dry(undefined, rows(gap)), r = routeFor(land, [-5, 0], [-120, 40], { width: 3 });
      expect(!!r, `${gap} m`).toBe(gap >= 3);
      if (!r) continue;
      const { land: laid } = withWorks(land, [...land.model.works, ...r.works]), over = r.line.slice(1).some(([x, z], k) => Array.from({ length: 101 }, (_, q): V2 => [r.line[k][0] + ((x - r.line[k][0]) * q) / 100, r.line[k][1] + ((z - r.line[k][1]) * q) / 100]).some((p) => land.laid.some(({ work: w }) => w.kind === 'level' && inside(w.outline, ...p))));
      expect(over, `${gap} m`).toBe(false);
      for (const { work: w } of land.laid) if (w.kind === 'pit') expect(openAt(laid, (w.outline[0][0] + w.outline[2][0]) / 2, (w.outline[0][1] + w.outline[2][1]) / 2), `${gap} m, ${w.id}`).toBe(true);
    }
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
    // from a view one sees far, past what stands about it and past the woods before it
    for (const land of [hills(), island()]) for (const m of derive(land).marks.filter((q) => q.kind === 'view')) {
      if (land.model.waters.sea) expect(m.at[1], `${m.id} is a rock in the tide`).toBeGreaterThan(Math.min(4, land.high * 0.4) - 0.3);
      const eye: P3 = [m.at[0], m.at[1] + 1.65, m.at[2]], way: P3 = [m.facing![0], 0, m.facing![1]];
      expect(rayThings(land, eye, way, 9), m.id).toBeNull();
      expect(Math.min(...[-0.2, -0.1, 0, 0.1, 0.2].map((a) => rayGround(land, eye, [way[0] + way[2] * a, 0.1, way[2] - way[0] * a], 60)?.far ?? 60)), m.id).toBe(60);
    }
    const kinds = new Set(derive(island()).marks.map((m) => m.kind));
    for (const k of ['beach', 'headland', 'view', 'spawn'] as const) expect(kinds.has(k), k).toBe(true);
  });
  it('is on the ground or on the water, a fall too: where the river still stands at the lip', () => {
    const steps = shape(plan({ place: 'falls', world: 'medieval', seed: 1, size: 512 }).model), falls = derive(steps).marks.filter((m) => m.kind === 'fall');
    for (const land of [hills(), island(), steps]) for (const { id, at: [x, y, z] } of derive(land).marks) expect(Math.min(Math.abs(y - groundAt(land, x, z)), Math.abs(y - (waterAt(land, x, z)?.level ?? Infinity))), id).toBeLessThan(0.1);
    expect(falls.length).toBeGreaterThan(1);
    for (const { id, at, of } of falls) {
      const r = steps.rivers.find((q) => q.id === of)!, f = r.falls[Number(id.split('.').pop()) - 1];
      expect(Math.hypot(at[0] - r.line[f.at][0], at[2] - r.line[f.at][1]), id).toBeLessThan(3), expect(at[1], id).toBeGreaterThan(f.top - 0.11);
    }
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
  it('begins on no yard and in no pit, wherever on the spot they are laid, and with room about it', () => {
    const land = hills(), [x, , z] = derive(land).marks.at(-1)!.at;
    for (let i = 0; i < 60; i++) {
      const [u, v] = [x + (roll2(41, i, 0) - 0.5) * 16, z + (roll2(41, i, 1) - 0.5) * 16], outline = square(u, v, 3 + roll2(41, i, 2) * 9, 3 + roll2(41, i, 3) * 9), laid = withWorks(land, [i % 3 ? { id: 'yard', kind: 'level', outline, skirt: 1 } : { id: 'pit', kind: 'pit', outline, depth: 2 }]).land, { at } = derive(laid).marks.at(-1)!;
      expect([inside(outline, at[0], at[2]), keepOut(laid, at, 0.6, 1.8)], `${i}`).toEqual([false, [at[0], at[2]]]);
    }
  });
  it('keeps its place whatever is felled, the spot where one begins too, which only gives way to what is put in it', () => {
    for (const [warmth, seed] of [[26, 4], [9, 3]]) {
      const wild = shape(modelOf({ warmth, rain: 0.9 }, undefined, undefined, { size: 256, seed })), marks = derive(wild).marks, { at: [x, , z], facing: [fx, fz] = [0, 0] } = marks[marks.length - 1], gone = (['trees', 'under', 'rocks'] as const).flatMap((layer) => thingsNear(wild, layer, x, z, 14).map((t) => ({ layer, at: [t.at[0], t.at[2]] as V2 })));
      expect(gone.length).toBeGreaterThan(50), expect(derive(withGone(wild, gone).land).marks).toEqual(marks);
      const put = (at: V2): V2 => (([a, , b]): V2 => [a - x, b - z])(derive(withWorks(withGone(wild, gone).land, [{ id: 'cairn', kind: 'put', things: [{ id: 'cairn/stone', kind: 'boulder', at }] }]).land).marks.at(-1)!.at);
      expect(put([x - fx * 7, z - fz * 7])).toEqual([0, 0]), expect(Math.hypot(...put([x, z]))).toBeGreaterThan(1), expect(Math.hypot(...put([x, z]))).toBeLessThan(13);
    }
  });
  it('is plain data', () => {
    for (const land of [hills(), farm(), vale([{ id: 'road', kind: 'way', line: [[-150, 40], [150, 40]], width: 4, skirt: 2, surface: 'track' }])]) {
      const d = derive(land);
      expect(JSON.parse(JSON.stringify(d))).toEqual(d);
      expect(d.bounds.low).toBeLessThan(d.bounds.high);
      for (const r of d.rivers) {
        expect(r.line.length).toBe(r.width.length);
        expect([r.from, r.into].every((q) => ['spring', 'in', 'sea', 'ice', 'out'].includes(q) || d.rivers.some((o) => o.id === q) || d.lakes.some((o) => o.id === q)), `${r.id}: ${r.from} to ${r.into}`).toBe(true);
        for (let i = 1; i < r.line.length; i++) expect(r.line[i][1]).toBeLessThanOrEqual(r.line[i - 1][1] + 1e-4);
      }
    }
    expect(derive(farm()).parcels.length).toBeGreaterThan(8);
    const { crossings } = derive(vale([{ id: 'road', kind: 'way', line: [[-150, 40], [150, 40]], width: 4, skirt: 2, surface: 'track' }]));
    expect(crossings.map((c) => [c.id, c.way, c.of])).toEqual([['crossing/road.1', 'road', 'main']]);
    // a deck of the height it is told, as far as it is told, can be stepped onto from both banks
    for (const [x, sink] of [[0, 0], [0, 0.9]]) {
      const land = river([{ id: 'road', kind: 'way', line: [[-100, x], [100, x]], width: 4, skirt: 2, surface: 'track' }], 1.8, 0.8, () => -sink), [c] = derive(land).crossings, s = Math.sin(c.turn), k = Math.cos(c.turn);
      expect([c.wide, c.reach[0] >= c.span / 2, c.reach[1] >= c.span / 2]).toEqual([4, true, true]);
      for (const d of [-c.reach[0], c.reach[1]]) expect(c.at[1] - groundAt(land, c.at[0] + s * d, c.at[2] + k * d), `${sink} ${d}`).toBeLessThan(STEP);
    }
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
  it('is found in a small part of the time the land took, two kilometres of it', () => {
    // (beside work of its own kind, for machines differ in how they come by memory as much as in how they count. Each time as if for the first: what was found is kept by the land's heights)
    const land = hills(), first = (): void => void derive({ ...land, height: land.height.slice() });
    first(), first();
    expect(Math.min(...[0, 1, 2, 3].map(() => spent(first)))).toBeLessThan(0.3 * spent(() => void shape(land.model)));
  });
});
