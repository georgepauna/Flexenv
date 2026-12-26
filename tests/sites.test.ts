// Where to build and which way to go, and what in a place has a name.
import { describe, expect, it } from 'vitest';
import { collidersIn, derive, floorAt, groundAt, heightAt, inside, keepOut, openAt, plan, rayGround, rayThings, reach, routeFor, shape, sitesFor, STEP, thingsNear, waterAt, withGone, withWorks, workFor, type Land, type P3, type V2, type Work } from '../src';
import { roll2 } from '../src/rng';
import { modelOf } from './support/cover';
import { fall, madeLand } from './support/made';
import { hills, island, vale, farm, square, dry, river, spent } from './support/played';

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
