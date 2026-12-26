// What a body meets: what it is stopped by, what it stands on, and what it can get up onto.
import { describe, expect, it } from 'vitest';
import { boxed, collidersIn, floorAt, footing, groundAt, idOf, inside, keepOut, ledgesIn, levelAt, now, parcelsOf, PLOT, rayThings, stateOf, STEP, strew, thingOf, waterAt, withGone, withWorks, plantOf, type Collider, type Floor, type Land, type P3, type Rect, type V2, type Work } from '../src';
import { boundsNear, isGate, within, type Bound } from '../src/fields';
import { fall, mid } from './support/made';
import { hills, vale, farm, farms, square, dry, river, places, long, cornersOf, topOf, heightsOf, spent } from './support/played';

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
