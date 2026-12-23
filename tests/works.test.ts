// Every kind of work does what its comment in the model says, to the last digit where it says so, and nothing outside itself.
import { describe, expect, it } from 'vitest';
import { bedAt, coverAt, groundAt, groundMesh, heightAt, iceAt, LATTICE, openAt, PlanError, rectangle, SURFACE_IDS, tileOf, wallsOf, waterAt, waterMesh, wildAt, withGone, withWorks, worksFor, type Land, type Tile, type V2, type Work } from '../src';
import { lay, rimmedOf, standsAt, turnTo } from '../src/land/sample';
import { ready } from '../src/land/works';
import { stream } from '../src/rng';
import { corners, drawn, fall, madeLand, mid, shore, up, vale } from './support/made';

const bareVale = vale(), hill = madeLand({ size: [256, 256], height: (x, z) => 20 + x * 0.12 + 3 * Math.sin(z / 30) });
const inside = (o: V2[], x: number, z: number): boolean => o.reduce((c, [ax, az], i) => { const [bx, bz] = o[(i + 1) % o.length]; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !c : c; }, false);
const areaOf = (o: V2[]): number => Math.abs(o.reduce((s, [x, z], i) => s + x * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * z, 0)) / 2;
/** Places inside a box, spread evenly. */
const places = ([x0, z0, x1, z1]: readonly number[], n: number): V2[] => Array.from({ length: n }, (_, k) => [x0 + ((k * 0.6180339) % 1) * (x1 - x0), z0 + ((k * 0.7548777) % 1) * (z1 - z0)]);
const boxOf = (o: V2[], by = 0): number[] => [Math.min(...o.map((p) => p[0])) - by, Math.min(...o.map((p) => p[1])) - by, Math.max(...o.map((p) => p[0])) + by, Math.max(...o.map((p) => p[1])) + by];
const within = (o: V2[], n = 900): V2[] => places(boxOf(o), n).filter(([x, z]) => inside(o, x, z));
const tilesOf = (l: Land, level: number, [x0, z0, x1, z1]: readonly number[]): Tile[] => {
  const s = LATTICE * l.step * 2 ** level, out: Tile[] = [];
  for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) out.push({ level, i, j });
  return out;
};
const on = (l: Land, ...works: Work[]): Land => withWorks(l, [...l.model.works, ...works]).land, without = (l: Land, id: string): Land => withWorks(l, l.model.works.filter((w) => w.id !== id)).land;
const flat = madeLand({ size: [256, 256], height: () => 20 }), level = (l: Land, x: number, z: number): number => waterAt(l, x, z)?.level ?? -Infinity;
/** The land that is made of a model that was kept. */
const kept = (base: Land, l: Land): Land => {
  const works = JSON.parse(JSON.stringify(l.model.works)) as Work[], bare: Land = { ...base, model: { ...base.model, works }, laid: [] };
  return { ...bare, laid: lay(bare, works) };
};
/** Where two lands are not the same, by the ground and the water. */
const other = (a: Land, b: Land, box: readonly number[], n: number, near = 1e-6): string[] => places(box, n).filter(([x, z]) => {
  const u = waterAt(a, x, z), v = waterAt(b, x, z);
  return Math.abs(heightAt(a, x, z) - heightAt(b, x, z)) > near || openAt(a, x, z) !== openAt(b, x, z) || u?.of !== v?.of || (u && Math.abs(u.level - v!.level) > near);
}).map(([x, z]) => `${x}, ${z}`);
type R = ReturnType<typeof stream>;
/** A work of any kind somewhere in a box. */
function anyWork(r: R, id: string, [x0, z0, x1, z1]: readonly number[]): Work {
  const p = (): V2 => [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)], o = (lo: number, hi: number): V2[] => rectangle(p(), lo + r() * (hi - lo), lo + r() * (hi - lo), r() * 3), line = (): V2[] => Array.from({ length: 2 + Math.floor(r() * 3) }, p), kind = Math.floor(r() * 8);
  if (kind === 0) return { id, kind: 'level', outline: o(5, 22), skirt: r() < 0.5 ? { slope: 20 + r() * 40 } : 1 + r() * 6, ...(r() < 0.3 ? { wall: 'limestone' } : {}) };
  if (kind === 1) return { id, kind: 'raise', outline: o(5, 22), by: (r() - 0.6) * 6, skirt: 1 + r() * 5 };
  if (kind === 2) return { id, kind: 'pool', outline: o(6, 20), depth: 0.8 + r() * 2, edge: r() * 3, ...(r() < 0.25 ? { wall: 'limestone' } : {}) };
  if (kind === 3) return { id, kind: 'pit', outline: o(3, 10), depth: 1 + r() * 3, ...(r() < 0.4 ? { water: 0.5 + r() } : {}) };
  if (kind === 4 || kind === 5) return { id, kind: 'channel', line: line(), width: 1.5 + r() * 3, depth: 0.8 + r(), sides: 0.5 + r() * 2, ...(r() < 0.6 ? { water: 'joins' as const } : r() < 0.7 ? { water: 0.3 + r() * 0.5 } : {}) };
  if (kind === 6) return { id, kind: 'way', line: line(), width: 2 + r() * 5, skirt: r() < 0.5 ? { slope: 30 } : 1 + r() * 3, surface: 'gravel', ...(r() < 0.3 ? { over: 'fill' as const } : r() < 0.3 ? { over: 'ford' as const } : {}) };
  return { id, kind: 'clear', outline: [[o(5, 22)]] };
}
const L: V2[] = [[-14.3, 8.2], [10.1, 3.4], [12.7, 14.9], [0.4, 17.2], [2.6, 27.3], [-10.8, 30.1]];

describe('a level', () => {
  it('is exactly level inside, on the triangles that are drawn, whichever way it is turned', () => {
    for (const [i, outline] of [rectangle([3.3, -40.7], 12, 8, 0.5), rectangle([60, 60], 9, 9, 0), L].entries()) for (const wall of [undefined, 'limestone']) {
      const l = on(hill, { id: `a${i}`, kind: 'level', outline, skirt: wall ? 0 : { slope: 30 }, y: 23.4, wall });
      const worst = Math.max(...within(outline).map(([x, z]) => Math.abs(groundAt(l, x, z) - 23.4)));
      expect(worst).toBeLessThan(2e-6);
      expect(Math.max(...within(outline).map(([x, z]) => Math.abs(heightAt(l, x, z) - 23.4)))).toBeLessThan(1e-9);
    }
  });
  it('takes the mean of what was there, says it, and falls back to the land under the slope it was given', () => {
    const outline = rectangle([20, 10], 14, 10, 0.3), { land: l, dirty } = withWorks(hill, [{ id: 'a', kind: 'level', outline, skirt: { slope: 30 } }]), y = l.laid[0].y!;
    const mean = within(outline).reduce((s, [x, z], _, a) => s + heightAt(hill, x, z) / a.length, 0);
    expect(y).toBeCloseTo(mean, 1);
    expect(l.model.works[0]).toMatchObject({ y });
    expect(dirty.length).toBe(1);
    // outside its box nothing is other than it was
    for (const [x, z] of places([-120, -120, 120, 120], 2000)) if (x < dirty[0][0] || x > dirty[0][2] || z < dirty[0][1] || z > dirty[0][3]) expect(heightAt(l, x, z)).toBe(heightAt(hill, x, z));
    const high = on(hill, { id: 'a', kind: 'level', outline, skirt: { slope: 30 }, y: 30 });
    let steep = 0;
    for (const [x, z] of places(high.laid[0].box, 4000)) steep = Math.max(steep, Math.hypot(heightAt(high, x + 0.1, z) - heightAt(high, x - 0.1, z), heightAt(high, x, z + 0.1) - heightAt(high, x, z - 0.1)) / 0.2);
    expect(steep).toBeLessThan(Math.tan(Math.PI / 6) * 1.25);
    expect(steep).toBeGreaterThan(0.5);
  });
  it('with a wall leaves the ground outside as it was, and has upright faces that close the step', () => {
    const outline = rectangle([20, 10], 14, 10, 0.3), l = on(hill, { id: 'a', kind: 'level', outline, skirt: 0, y: 23, wall: 'limestone' });
    for (const [x, z] of places([-20, -30, 60, 50], 3000)) if (!inside(outline, x, z)) expect(groundAt(l, x, z)).toBe(groundAt(hill, x, z));
    let area = 0;
    for (const t of tilesOf(l, 0, boxOf(outline))) {
      const w = groundMesh(l, t).groups[1]?.parts.limestone;
      for (let k = 0; w && k < w.index!.length; k += 3) {
        const [a, b, c] = corners(w, k), u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], e = w.index![k] * 3;
        expect(Math.abs(n[1])).toBeLessThan(1e-3);
        area += Math.hypot(...n) / 2;
        // it is seen from the side it says it faces
        if (Math.hypot(...n) > 1e-4) expect(n[0] * w.normal[e] + n[2] * w.normal[e + 2]).toBeGreaterThan(0);
      }
    }
    // (every metre of the edge has a face from the one height to the other, and a quarter of a metre of it in the ground)
    let want = 0;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 400; k++) {
      const [a, b] = [outline[i], outline[(i + 1) % 4]], t = (k + 0.5) / 400;
      want += (Math.hypot(b[0] - a[0], b[1] - a[1]) / 400) * (Math.abs(groundAt(hill, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) - 23) + 0.25);
    }
    expect(area).toBeGreaterThan(want * 0.99), expect(area).toBeLessThan(want * 1.01);
    const walls = wallsOf(l), length = walls.reduce((s, w) => s + w.line.slice(1).reduce((q, p, i) => q + Math.hypot(p[0] - w.line[i][0], p[1] - w.line[i][1]), 0), 0);
    expect(new Set(walls.map((w) => w.holds))).toEqual(new Set(['work', 'land']));
    expect(length).toBeGreaterThan(40), expect(length).toBeLessThanOrEqual(48 + 1e-6);
    for (const w of walls) w.line.forEach(([x, z], i) => {
      expect(w.top[i]).toBeGreaterThanOrEqual(w.foot[i]);
      expect(w.holds === 'work' ? w.top[i] : w.foot[i]).toBeCloseTo(23, 5);
      expect(w.holds === 'work' ? w.foot[i] : w.top[i]).toBeCloseTo(groundAt(hill, x, z), 1);
    });
  });
  it('shows nothing of the skirts of tiles over its floor', () => {
    const outline = rectangle([4, 0], 16, 12, 0.2), l = on(hill, { id: 'a', kind: 'pool', outline, depth: 2, edge: 0, wall: 'limestone' }), floor = l.laid[0].y! - 2, small = outline.map(([x, z]) => [4 + (x - 4) * 0.999, z * 0.999] as V2);
    for (const level of [0, 1]) for (const t of tilesOf(l, level, boxOf(outline))) {
      const { position: p } = groundMesh(l, t).groups[0].parts.ground, over: number[] = [];
      for (let k = 0; k < p.length; k += 3) if (inside(small, p[k], p[k + 2])) over.push(k / 3);
      const used = new Set(groundMesh(l, t).groups[0].parts.ground.index!);
      for (const k of over) if (used.has(k)) expect(p[k * 3 + 1]).toBeLessThan(floor + 1e-4);
    }
  });
  it('stays level from afar', () => {
    const outline = rectangle([20, 10], 30, 24, 0.3), l = on(hill, { id: 'a', kind: 'level', outline, skirt: { slope: 30 } }), y = l.laid[0].y!;
    for (const level of [1, 2]) for (const t of tilesOf(l, level, boxOf(outline))) {
      const at = drawn(groundMesh(l, t, { skirt: 0 }).groups[0].parts.ground);
      expect(Math.max(0, ...within(outline, 300).flatMap(([x, z]) => at(x, z).map((v) => Math.abs(v - y))))).toBeLessThan(0.05);
    }
  });
});

describe('a pit', () => {
  it('is cut along its outline at every level, to the last square centimetre', () => {
    const cuts: V2[][] = [rectangle([30.3, 20.2], 7, 5, 0.4), rectangle([-64, 0], 10, 6), L.map(([x, z]) => [x - 40, z - 90] as V2), rectangle([0, 64.5], 0.7, 0.4, 1), rectangle([80, -64], 30, 20, 0.9)];
    const l = on(hill, ...cuts.map((outline, i): Work => ({ id: `p${i}`, kind: 'pit', outline, depth: 3 }))), whole = cuts.reduce((s, o) => s + areaOf(o), 0);
    for (const level of [0, 1]) {
      let area = 0;
      for (const t of tilesOf(l, level, [-127, -127, 127, 127])) {
        const b = groundMesh(l, t, { skirt: 0 }).groups[0].parts.ground;
        for (let k = 0; k < b.index!.length; k += 3) area += up(corners(b, k)) / 2;
      }
      expect(256 * 256 - area).toBeCloseTo(whole, 2);
    }
    // the levels a place this small has no use for cut as well
    const wide = madeLand({ height: (x) => 20 + x * 0.05, works: l.model.works.slice(0, 3) }), lost = whole - areaOf(cuts[3]) - areaOf(cuts[4]);
    for (const level of [2, 3]) {
      let area = 0;
      for (const t of tilesOf(wide, level, [-255, -255, 255, 255])) {
        const b = groundMesh(wide, t, { skirt: 0 }).groups[0].parts.ground;
        for (let k = 0; k < b.index!.length; k += 3) area += up(corners(b, k)) / 2;
      }
      expect(512 * 512 - area).toBeCloseTo(lost, 1);
    }
  });
  it('has its floor under the ground at its edge, and leaves that as it was', () => {
    const outline = rectangle([30.3, 20.2], 7, 5, 0.4), l = on(hill, { id: 'p', kind: 'pit', outline, depth: 3, water: 2 }), y = l.laid[0].y!;
    for (const [x, z] of within(outline)) expect(groundAt(l, x, z)).toBeCloseTo(y - 3, 9), expect(openAt(l, x, z)).toBe(true);
    for (const [x, z] of places(boxOf(outline, 4), 500)) if (!inside(outline, x, z)) expect(groundAt(l, x, z)).toBe(groundAt(hill, x, z)), expect(openAt(l, x, z)).toBe(false);
    expect(y).toBeCloseTo(heightAt(hill, 30.3, 20.2), 0);
    expect(waterAt(l, 30.3, 20.2)).toMatchObject({ kind: 'pool', of: 'p' });
    expect(waterAt(l, 30.3, 20.2)!.depth).toBeCloseTo(1, 6);
    expect(waterMesh(l, { level: 0, i: 0, j: 0 })).toBeNull();
    const w = waterMesh(l, { level: 0, i: 0, j: 0 }, { pits: true })!.groups[0].parts.water;
    let area = 0;
    for (let k = 0; k < w.index!.length; k += 3) area += up(corners(w, k)) / 2;
    expect(area).toBeCloseTo(35, 3);
  });
  it('is dry beside a lake, that goes on under its bank, and under the lake where it is dug in its bed', () => {
    const cellar = (x: number): Land => on(bareVale, { id: 'cellar', kind: 'pit', outline: rectangle([x, 205], 3, 3), depth: 2.5 }), { level } = bareVale.lakes[0];
    for (const x of [30, 34]) expect(groundAt(cellar(x), x, 205), `${x}`).toBeLessThan(level), expect(waterAt(cellar(x), x, 205)).toBeNull();
    const l = cellar(14), at = drawn(waterMesh(l, { level: 0, i: 0, j: 3 })!.groups[0].parts.water);
    for (const [x, z] of [[14.3, 205.4], [15.2, 204.1], [12.8, 206.3]]) expect(waterAt(l, x, z)!.depth).toBeCloseTo(level - groundAt(l, x, z), 9), expect(at(x, z)).toEqual([expect.closeTo(level, 5)]);
  });
  it('is open in what was laid before it, and shut by a level that is laid over it afterwards', () => {
    const pit: Work = { id: 'p', kind: 'pit', outline: rectangle([0, 0], 6, 6), depth: 3, water: 1 };
    for (const wall of [undefined, 'limestone']) {
      const yard: Work = { id: 'yard', kind: 'level', outline: rectangle([0, 0], 20, 20), y: 22, skirt: 2, wall }, cellar = on(hill, yard, pit), filled = on(hill, pit, yard);
      expect(openAt(cellar, 0, 0)).toBe(true), expect(openAt(cellar, 8, 0)).toBe(false), expect(groundAt(cellar, 0, 0)).toBeCloseTo(19, 5);
      for (const [x, z] of within(rectangle([0, 0], 20, 20), 400)) expect(openAt(filled, x, z)).toBe(false), expect(groundAt(filled, x, z)).toBeCloseTo(22, 5), expect(heightAt(filled, x, z)).toBeCloseTo(22, 9), expect(waterAt(filled, x, z)).toBeNull();
      // and nothing of it is left in what is drawn
      const at = drawn(groundMesh(filled, { level: 0, i: 0, j: 0 }, { skirt: 0 }).groups[0].parts.ground);
      for (const [x, z] of within(rectangle([5, 5], 9.9, 9.9), 100)) expect(at(x, z)[0]).toBeCloseTo(22, 5);
      expect(waterMesh(filled, { level: 0, i: 0, j: 0 }, { pits: true })).toBeNull();
      // (what is taken up again leaves it as it was)
      expect(openAt(withWorks(filled, filled.model.works.slice(0, 1)).land, 0, 0)).toBe(true);
    }
  });
  it('is shut by a road where that runs over it and nowhere else, and by a mound or a yard laid over it not at all', () => {
    const outline = rectangle([0.3, 0.2], 12, 9, 0.2), pit: Work = { id: 'p', kind: 'pit', outline, depth: 3 }, road: Work = { id: 'road', kind: 'way', line: [[-40, -14], [-2, -1], [30, 4]], width: 4, skirt: 2, surface: 'gravel' }, l = on(hill, pit, road), half = [[-40, -14], [-2, -1], [30, 4]];
    const off = (x: number, z: number): number => Math.min(...[0, 1].map((i) => { const [[ax, az], [bx, bz]] = [half[i], half[i + 1]], d = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / d)); return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); }));
    let shut = 0;
    for (const [x, z] of within(outline, 1500)) if (Math.abs(off(x, z) - 2) > 0.05) {
      expect(openAt(l, x, z), `${x}, ${z}`).toBe(off(x, z) > 2), shut += off(x, z) < 2 ? 1 : 0;
      if (off(x, z) < 2) expect(Math.abs(groundAt(l, x, z) - heightAt(l, x, z))).toBeLessThan(0.1);
    }
    expect(shut).toBeGreaterThan(300);
    // the ground that is drawn is open just as far
    let gone = 256 * 256;
    for (const t of tilesOf(l, 0, [-127, -127, 127, 127])) for (let b = groundMesh(l, t, { skirt: 0 }).groups[0].parts.ground, k = 0; k < b.index!.length; k += 3) gone -= up(corners(b, k)) / 2;
    const fine = places(boxOf(outline), 40000).filter(([x, z]) => openAt(l, x, z)).length / 40000, [x0, z0, x1, z1] = boxOf(outline);
    expect(gone).toBeCloseTo(fine * (x1 - x0) * (z1 - z0), 0);
    const still = on(hill, pit, { id: 'm', kind: 'raise', outline: rectangle([0, 0], 30, 30), by: 2, skirt: 5 }, { id: 'y', kind: 'lay', outline: [[rectangle([0, 0], 30, 30)]], surface: 'gravel' });
    for (const [x, z] of within(outline, 200)) expect(openAt(still, x, z)).toBe(true);
  });
  it('is shut by a road that closes on itself also where its line begins, and by a canal as far as its slopes go', () => {
    const loop: Work = { id: 'o', kind: 'way', loop: true, line: [[-30, -20], [30, -20], [30, 20], [-30, 20]], width: 6, skirt: 2, surface: 'gravel' };
    for (const [x, z] of [[-30, -20], [30, -20]]) {
      const l = on(hill, { id: 'p', kind: 'pit', outline: rectangle([x, z], 14, 14), depth: 3 }, loop), [i, j] = [Math.sign(x), Math.sign(z)];
      // (out to the point of the corner, and not in the yard within it)
      for (const [a, b] of places([0, 0, 1, 1], 200)) expect(openAt(l, x + i * a * 2.95, z + j * b * 2.95), `corner ${x}, ${z}`).toBe(false), expect(openAt(l, x - i * (3.05 + a * 3.9), z - j * (3.05 + b * 3.9))).toBe(true);
    }
    const l = on(flat, { id: 'p', kind: 'pit', outline: rectangle([0, 0], 20, 20), depth: 4 }, { id: 'c', kind: 'channel', line: [[-40, 0], [40, 0]], width: 4, depth: 1.5, sides: 2, water: 0.4 });
    for (const [x, z] of places([-9.9, 0, 9.9, 9.9], 200)) expect(openAt(l, x, z)).toBe(z > 4);
    expect(level(l, 0, 0)).toBeGreaterThan(19), expect(level(l, 0, 2.5)).toBe(level(l, 0, 0)), expect(waterAt(l, 0, 5)).toBeNull();
  });
});

describe('a way', () => {
  const line: V2[] = [[-150, -90], [-90, -60], [-40, -48], [40, -52], [90, -40], [120, 10], [125, 80]], road: Work = { id: 'road', kind: 'way', line, width: 5, skirt: { slope: 30 }, surface: 'track', grade: 0.12 };
  /** Along a settled way: each point with the way it goes and whether it is open there. */
  const along = (l: Land): { at: V2; to: V2; y: number; open: boolean; s: number }[] => {
    const w = l.laid[l.laid.length - 1];
    let s = 0;
    return w.line!.map((at, i) => {
      const a = w.line![Math.max(0, i - 1)], b = w.line![Math.min(w.line!.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (i) s += Math.hypot(at[0] - a[0], at[1] - a[1]);
      return { at, to: [(b[0] - a[0]) / d, (b[1] - a[1]) / d], y: w.ys![i], s, open: !!w.crossings?.some((c) => s > c.from - 0.5 && s < c.to + 0.5) };
    });
  };
  it('is level across and no steeper than it was told', () => {
    const l = on(bareVale, { ...road, over: 'fill' }), pts = along(l);
    for (const [i, p] of pts.entries()) {
      if (i) expect(Math.abs(p.y - pts[i - 1].y) / (p.s - pts[i - 1].s)).toBeLessThan(0.1201);
      if (i < 3 || i > pts.length - 4) continue;
      for (const side of [-2.4, 2.4]) expect(Math.abs(groundAt(l, p.at[0] - p.to[1] * side, p.at[1] + p.to[0] * side) - p.y)).toBeLessThan(0.12);
    }
    // evened: it does not follow every swell
    const rise = (f: (p: V2) => number): number => pts.reduce((s, p, i) => s + (i ? Math.abs(f(p.at) - f(pts[i - 1].at)) : 0), 0);
    expect(rise(([x, z]) => heightAt(l, x, z))).toBeLessThan(rise(([x, z]) => heightAt(bareVale, x, z)));
  });
  it('leaves a gap where it comes to a river, tells it, and does nothing to the river', () => {
    const l = on(bareVale, road), c = l.laid[0].crossings!;
    expect(c.map((q) => q.of)).toEqual(['main', 'brook']);
    for (const q of c) {
      expect(q.over).toBeGreaterThan(0.7), expect(q.to - q.from).toBeLessThan(26);
      expect(waterAt(l, ...q.at)!.level).toBeCloseTo(q.level, 0);
    }
    // the turn a bridge has to have to go along the way
    const [a, b] = [line[2], line[3]];
    expect(Math.abs(c[0].turn - turnTo([b[0] - a[0], b[1] - a[1]]))).toBeLessThan(0.05);
    for (const r of bareVale.rivers) for (const [i, [x, z]] of r.line.entries()) if (i % 2 && Math.abs(z) < 250) {
      const was = waterAt(bareVale, x, z), is = waterAt(l, x, z);
      expect(is?.of, `${r.id} at ${x}, ${z}`).toBe(was?.of);
      expect(Math.abs(is!.depth - was!.depth)).toBeLessThan(0.05);
    }
    // and the way ends at the height the bridge begins
    for (const p of along(l)) if (!p.open && p.s > 6 && p.s < 380) expect(Math.abs(groundAt(l, ...p.at) - p.y)).toBeLessThan(0.15);
  });
  it('goes through a river as a ford, or over it as a dam', () => {
    const ford = on(bareVale, { ...road, over: 'ford' }), dam = on(bareVale, { ...road, over: 'fill' }), at = ford.laid[0].crossings![0].at;
    expect(waterAt(ford, ...at)!.depth).toBeGreaterThan(0.1), expect(waterAt(ford, ...at)!.depth).toBeLessThan(0.45);
    expect(waterAt(dam, ...dam.laid[0].crossings![0].at)).toBeNull();
    // (and a little way up and down it the river is what it was)
    for (const l of [ford, dam]) for (const d of [-14, 14]) expect(waterAt(l, mid(at[1] + d), at[1] + d)!.depth).toBeGreaterThan(0.9);
  });
  it('goes by the heights it was given, leans in its bends and closes', () => {
    const ys = [22, null, null, 26, null, 23], l = on(hill, { id: 'w', kind: 'way', line: [[-100, -50], [-60, -40], [-20, -50], [20, -30], [60, -50], [100, -40]], ys, width: 4, skirt: { slope: 35 }, surface: 'track', grade: 0.15 }), line = l.laid[0].work as Extract<Work, { kind: 'way' }>;
    line.ys!.forEach((y, i) => y !== null && expect(groundAt(l, line.line[i][0] * 0.999, line.line[i][1] * 0.999)).toBeCloseTo(y, 1));
    const ring: V2[] = Array.from({ length: 20 }, (_, k) => [50 * Math.cos(k * Math.PI / 10), 50 * Math.sin(k * Math.PI / 10)]), loop = on(hill, { id: 'o', kind: 'way', loop: true, line: ring, width: 8, skirt: { slope: 30 }, surface: 'asphalt', grade: 0.08, bank: ring.map(() => 0.2) }), w = loop.laid[0];
    expect(w.line![0]).toEqual(w.line![w.line!.length - 1]);
    expect(w.ys![0]).toBeCloseTo(w.ys![w.ys!.length - 1], 1);
    // (going round from +X towards +Z the middle is to the right, and a bank above 0 falls to the right)
    for (const [i, [x, z]] of ring.entries()) if (i % 3 === 0) expect((groundAt(loop, x * 1.05, z * 1.05) - groundAt(loop, x * 0.95, z * 0.95)) / 5).toBeCloseTo(Math.tan(0.2), 1);
  });
});

describe('dug water', () => {
  it('stands level, with a bank round it where the ground is lower', () => {
    const outline = rectangle([40, 30], 18, 12, 0.3), l = on(hill, { id: 'pond', kind: 'pool', outline, depth: 1.5, edge: 3 }), y = l.laid[0].y!;
    for (const [x, z] of within(rectangle([40, 30], 15.5, 9.5, 0.3))) expect(waterAt(l, x, z)).toMatchObject({ of: 'pond', level: y });
    expect(waterAt(l, 40, 30)!.depth).toBeCloseTo(1.5, 5);
    expect(waterAt(l, 40, 45)).toBeNull();
    // up to its own edge the ground holds it on every side
    const high = on(hill, { id: 'pond', kind: 'pool', outline, depth: 1.5, edge: 3, level: 27 }), c = [40, 30];
    for (const [a, b] of rectangle([40, 30], 19.5, 13.5, 0.3)) expect(groundAt(high, a, b)).toBeGreaterThan(27.05), expect(waterAt(high, a + (a - c[0]) * 3, b + (b - c[1]) * 3)).toBeNull();
  });
  it('takes the level of the lake or the sea it touches, and its tide', () => {
    const dock: Work = { id: 'dock', kind: 'pool', outline: rectangle([70, 172], 16, 34), depth: 3, edge: 0, wall: 'limestone' }, s = shore([dock]), now = { state: { tide: 1, flood: 0 }, lying: { frozen: 0 } } as never;
    expect(s.laid[0].y).toBe(0);
    expect(waterAt(s, 70, 160)).toMatchObject({ kind: 'pool', level: 0 });
    expect(waterAt(s, 70, 160, now)!.level).toBe(1);
    expect(waterAt(s, 70, 160)!.depth).toBeCloseTo(3, 6);
    const cove = on(bareVale, { id: 'cove', kind: 'pool', outline: rectangle([-40, 205], 40, 14), depth: 2, edge: 2 });
    expect(cove.laid[0].y).toBeCloseTo(fall(150), 5);
  });
  it('runs out where its rim is dug away afterwards, is drawn where it stands, and stands as it did when that is taken up again', () => {
    const box = [-34, -16, 20, 16], digs: Work[] = [
      { id: 'dig', kind: 'raise', outline: rectangle([-9, 0], 8, 8), by: -3, skirt: 2 }, { id: 'dig', kind: 'level', outline: rectangle([-13, 0], 8, 8), y: 17.5, skirt: { slope: 40 } }, { id: 'dig', kind: 'level', outline: rectangle([-13, 0], 9, 8), y: 17.5, skirt: 0, wall: 'granite' },
      { id: 'dig', kind: 'channel', line: [[-4, 0], [-30, 2]], width: 2, depth: 1, sides: 1 }, { id: 'dig', kind: 'way', line: [[-12, -40], [-12, 40]], width: 5, skirt: 1, surface: 'gravel', ys: [17, 17] }];
    for (const wall of [undefined, 'limestone']) for (const dig of digs) {
      const a = on(hill, { id: 'pool', kind: 'pool', outline: rectangle([0, 0], 16, 12, 0.3), depth: 1.6, edge: wall ? 0 : 2, wall }), { land: b, dirty } = withWorks(a, [...a.model.works, dig]), was = a.laid[0].y!, what = `${dig.kind} ${wall ?? ''}`;
      // (what is dug is lower than the water was by more than a metre)
      const level = waterAt(b, 3, 0)?.level ?? -Infinity;
      expect(level, what).toBeLessThan(was - 0.5);
      for (const t of tilesOf(b, 0, box)) {
        const m = waterMesh(b, t)?.groups[0].parts.water, at = m?.index!.length ? drawn(m) : () => [], [x0, z0] = [t.i * LATTICE, t.j * LATTICE];
        for (const [x, z] of places([Math.max(box[0], x0), Math.max(box[1], z0), Math.min(box[2], x0 + LATTICE), Math.min(box[3], z0 + LATTICE)], 1500)) {
          const y = Math.max(-Infinity, ...at(x, z)), g = groundAt(b, x, z), w = waterAt(b, x, z);
          if (y > g + 0.02) expect(w?.level, `${what} at ${x}, ${z}`).toBeCloseTo(y, 3);
          if (w && w.depth > 0.02) expect(y, `${what} at ${x}, ${z}`).toBeCloseTo(w.level, 3);
        }
      }
      // where the pool ran out is to be drawn again, and it is as it was once the digging is filled
      expect(dirty.some((r) => r[0] < 8 && r[2] > 8), what).toBe(true);
      const c = withWorks(b, b.model.works.slice(0, 1)).land;
      expect(waterAt(c, 3, 0), what).toEqual(waterAt(a, 3, 0)), expect(c.model.works[0], what).toEqual(a.model.works[0]);
    }
  });
  it('of a canal and of a ditch with its pool runs out too where a bank is dug away, and is drawn as it is told', () => {
    // (a canal stood 3 m in the air where its bank was gone, and a ditch from a pool went on over falling ground as if it had one)
    const canal: Work = { id: 'canal', kind: 'channel', line: [[-60, -20], [0, 0], [60, 10]], width: 3, depth: 1.2, sides: 2, water: 0.4 }, pool: Work = { id: 'pool', kind: 'pool', outline: rectangle([0, 0], 16, 12, 0.3), depth: 1.6, edge: 2 }, ditch: Work = { id: 'ditch', kind: 'channel', line: [[-4, 0], [-30, 2]], width: 2, depth: 1, sides: 1, water: 'joins' };
    const dig = (x: number, z: number, by = -3): Work => ({ id: 'dig', kind: 'raise', outline: rectangle([x, z], 9, 7), by, skirt: 2 }), full = on(hill, pool, ditch);
    expect(level(full, 3, 0)).toBeCloseTo(on(hill, pool).laid[0].y!, 3), expect(level(full, -20, 1.2)).toBeCloseTo(level(full, 3, 0), 3);
    for (const [name, works] of Object.entries({ canal: [canal, dig(0, -4)], shallow: [canal, dig(0, -4, -1)], full: [pool, ditch], 'by the ditch': [pool, ditch, dig(-22, 5)], 'by the pool': [pool, ditch, dig(0, -9)] })) {
      const l = on(hill, ...works), box = [-40, -24, 40, 24];
      if (works.length > 2) expect(level(l, 3, 0), name).toBeLessThan(level(full, 3, 0) - 0.5), expect(level(l, -20, 1.2), name).toBeLessThan(level(full, 3, 0) - 0.5);
      for (const t of tilesOf(l, 0, box)) {
        const m = waterMesh(l, t)?.groups[0].parts.water, at = m?.index!.length ? drawn(m) : () => [], [x0, z0] = [t.i * LATTICE, t.j * LATTICE];
        for (const [x, z] of places([Math.max(box[0], x0), Math.max(box[1], z0), Math.min(box[2], x0 + LATTICE), Math.min(box[3], z0 + LATTICE)], 2500)) {
          const y = Math.max(-Infinity, ...at(x, z)), g = groundAt(l, x, z), w = waterAt(l, x, z);
          if (y > g + 0.1) expect(Math.abs((w?.level ?? -Infinity) - y), `${name} at ${x}, ${z}`).toBeLessThan(0.16);
          if (w && w.depth > 0.1) expect(Math.abs(y - w.level), `${name} at ${x}, ${z}`).toBeLessThan(0.16);
        }
      }
    }
  });
  it('stands as it did beside what digs nothing, and no lower than what is dug beside it', () => {
    for (const width of [2, 4]) for (const sides of [0, 1, 3]) {
      const canal = on(flat, { id: 'canal', kind: 'channel', line: [[-60, 0], [60, 0]], width, depth: 1.6, sides, water: 0.4 }), was = [-50, 0, 6, 50].map((x) => waterAt(canal, x, 0)), o = rectangle([6, 0], 12, 12), bank = width / 2 + Math.max(1, sides);
      const by: Work[] = [{ id: 'x', kind: 'clear', outline: [[o]] }, { id: 'x', kind: 'lay', outline: [[o]], surface: 'gravel' }, { id: 'x', kind: 'cover', outline: o, y: 20, height: 4 }, { id: 'x', kind: 'raise', outline: o, by: 0.5, skirt: 1 }, ...[2, 4].map((off): Work => ({ id: 'x', kind: 'level', outline: rectangle([6, bank + off + 3], 8, 6), y: 20, skirt: 2 }))];
      for (const [i, w] of by.entries()) for (const [k, x] of [-50, 0, 6, 50].entries()) if (i !== 3 || k !== 2) expect(waterAt(on(canal, w), x, 0), `${width} wide, ${sides}, ${w.kind}`).toEqual(was[k]);
      const low = on(canal, { id: 'x', kind: 'level', outline: rectangle([6, bank + 4], 8, 6), y: 19.4, skirt: 2 });
      expect(level(low, 6, 0)).toBeGreaterThan(19.2), expect(level(low, 6, 0)).toBeLessThan(19.4);
    }
  });
  it('of ponds over one another stands level, and goes down by one hole through a long chain of them', () => {
    const ponds = (n: number, wall?: string): Work[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, kind: 'pool', outline: rectangle([-90 + i * 10, 0], 11, 10), depth: 2.5, edge: wall ? 0 : 1, wall })), hole = (x: number): Work => ({ id: 'hole', kind: 'raise', outline: rectangle([x, 0], 9, 7), by: -2, skirt: 2 });
    for (const wall of [undefined, 'limestone']) for (const n of [2, 3, 18]) {
      const l = on(flat, ...ponds(n, wall)), y = level(on(flat, ...ponds(1, wall)), -90, 0);
      for (let i = 0; i < n; i++) expect(level(l, -90 + i * 10, 0), `${i} of ${n}`).toBeCloseTo(y, 6);
      if (!wall) for (const x of [-97, -90 + n * 10 - 3]) for (let i = 0, low = on(l, hole(x)); i < n; i++) expect(level(low, -90 + i * 10, 0)).toBeLessThan(y - 1.5), expect(level(low, -90 + i * 10, 0)).toBeCloseTo(level(low, -90, 0), 6);
    }
    // lengths of canal, each led on from the last: the hole at the far end is told in all of them
    const lengths = Array.from({ length: 13 }, (_, i): Work => ({ id: `c${i}`, kind: 'channel', line: [[-120 + i * 18, 0], [-101 + i * 18, 0]], width: 3, depth: 2.5, sides: 1, water: 'joins' })), l = on(flat, { id: 'p', kind: 'pool', outline: rectangle([-120, 0], 8, 8), depth: 2.5, edge: 1 }, ...lengths, hole(116));
    for (let i = 0; i < 13; i++) expect(level(l, -111 + i * 18, 0), `${i}`).toBeCloseTo(level(l, 105, 0), 6);
    expect(level(l, 0, 0)).toBeLessThan(18.5), expect(level(l, 0, 0)).toBeGreaterThan(17);
  });
  it('runs out into a pit as into any hole, and is told in none but one that has water of its own', () => {
    const pool: Work = { id: 'pool', kind: 'pool', outline: rectangle([0, 0], 12, 12), depth: 1.5, edge: 1 }, canal: Work = { id: 'pool', kind: 'channel', line: [[-30, 0], [30, 0]], width: 4, depth: 1.5, sides: 1, water: 0.4 };
    for (const water of [pool, canal]) for (const [at, size] of [[[2, water === pool ? 7 : 3], 5], [[1.5, 0.5], 0.6]] as [V2, number][]) {
      const a = on(flat, water), y = level(a, -3, 0), pit = (more = {}): Work => ({ id: 'pit', kind: 'pit', outline: rectangle(at, size, size), depth: 3, ...more }), what = `${water.kind}, a pit of ${size}`;
      const deep = on(a, pit()), shallow = on(a, pit({ y: y + 0.5, depth: 1 })), wet = on(a, pit({ y: 20, water: 1 }));
      expect(waterAt(deep, -3, 0), what).toBeNull(), expect(level(shallow, -3, 0), what).toBeCloseTo(y - 0.5 - 0.12, 6), expect(level(wet, -3, 0), what).toBeCloseTo(19, 1);
      expect(waterAt(deep, ...at)).toBeNull(), expect(waterAt(shallow, ...at)).toBeNull(), expect(waterAt(wet, ...at)).toMatchObject({ of: 'pit', level: 19 });
      expect(waterAt(without(deep, 'pit'), -3, 0)).toEqual(waterAt(a, -3, 0));
    }
  });
  it('is held by what is left of its bank beside a cellar or a walled yard, however little, and runs out where one cuts through it', () => {
    const pool: Work = { id: 'pool', kind: 'pool', outline: rectangle([0, 0], 12, 12), depth: 1.5, edge: 1 }, canal: Work = { id: 'pool', kind: 'channel', line: [[-30, 0], [30, 0]], width: 4, depth: 1.5, sides: 1, water: 0.4 };
    // (from the edge of a pond, and from where the side of a canal comes up to the ground)
    for (const [water, edge] of [[pool, 6], [canal, 3.5]] as [Work, number][]) for (const kind of ['pit', 'level'] as const) for (const turn of [0, 0.35]) for (const [gap, holds] of [[0.4, true], [0.8, true], [1.5, true], [-0.6, false]] as const) {
      const a = on(flat, water), reach = 2.5 * (Math.cos(turn) + Math.sin(turn)), at: V2 = [1.3, edge + gap + reach], hole = (kind === 'pit' ? { id: 'hole', kind, outline: rectangle(at, 5, 5, turn), depth: 2.5 } : { id: 'hole', kind, outline: rectangle(at, 5, 5, turn), y: 17.5, skirt: 0, wall: 'granite' }) as Work, l = on(a, hole), what = `${water.kind}, ${kind} turned ${turn}, ${gap} m off`;
      if (holds) expect(waterAt(l, ...at), what).toBeNull(), expect(places([-4, edge, 7, edge + gap + 6], 400).filter(([x, z]) => groundAt(l, x, z) < 18 && waterAt(l, x, z)), what).toEqual([]);
      holds ? expect(waterAt(l, -2, 0), what).toEqual(waterAt(a, -2, 0)) : expect(waterAt(l, -2, 0)?.depth ?? 0, what).toBeLessThan(0.2);
    }
  });
  it('runs out where the bank before a yard is cut anywhere along it, however thin it is, and where a narrow end of the yard comes through', () => {
    const yard = (outline: V2[]): Work => ({ id: 'yard', kind: 'level', outline, y: 17.5, skirt: 0, wall: 'granite' });
    const pond: Work = { id: 'pond', kind: 'pool', outline: [[20, 20], [32.15, 20], [32.15, 32], [20, 32]], depth: 1.5, edge: 1 }, spill: Work = { id: 'spill', kind: 'channel', line: [[30.5, 27], [34, 27]], width: 1.2, depth: 1, sides: 0.3 }, beside = yard([[32.8, 22], [38, 22], [38, 30], [32.8, 30]]);
    expect(level(on(flat, pond, beside), 25, 25)).toBeCloseTo(level(on(flat, pond), 25, 25), 6);
    for (const works of [[pond, beside, spill], [pond, spill, beside]]) expect(waterAt(on(flat, ...works), 25, 25)).toBeNull();
    for (const [x, z] of places([6, -3, 7, 3], 40)) for (const reach of [0.2, 0.6, 1]) expect(waterAt(on(flat, { id: 'pond', kind: 'pool', outline: [[-6, -6], [x, -6], [x, 6], [-6, 6]], depth: 1.5, edge: 0.5 }, yard(rectangle([x - reach + 2.5, z], 5, 0.8))), 0, 0), `${reach} m in at ${x}, ${z}`).toBeNull();
  });
  it('is drawn over a floor in walls that lies in it', () => {
    for (const [w, d, turn] of [[0.8, 3, 0], [3, 3, 0], [3, 3, 0.5]]) {
      const l = on(flat, { id: 'pond', kind: 'pool', outline: rectangle([30, 30], 12, 12), depth: 1.5, edge: 0.5 }, { id: 'yard', kind: 'level', outline: rectangle([30.5, 30.5], w, d, turn), y: 18.4, skirt: 0, wall: 'granite' }), seen = drawn(waterMesh(l, { level: 0, i: 0, j: 0 })!.groups[0].parts.water);
      for (const [x, z] of places([25, 25, 35, 35], 500)) expect(seen(x, z)[0], `${w} by ${d}, at ${x}, ${z}`).toBeCloseTo(level(l, x, z), 4);
    }
  });
  it('is held by a bank wherever the land falls away, down to where that meets the ground', () => {
    for (const slope of [0.2, 0.35, 0.5, 0.7]) for (const line of [[[-60, 0], [60, 0]], [[-60, 0], [0, 10], [60, 0]]] as V2[][]) {
      const land = madeLand({ size: [256, 256], height: (_, z) => 60 - z * slope }), { land: l, dirty } = withWorks(land, [{ id: 'canal', kind: 'channel', line, width: 4, depth: 1.2, sides: 1.5, water: 0.4 }]), what = `${line.length} points at ${slope}`;
      let step = 0;
      for (const x of [-70, 0.2, 5.3]) for (let z = -5, was = heightAt(l, x, z); z < 60; z += 0.01) step = Math.max(step, Math.abs(was - (was = heightAt(l, x, z + 0.01))));
      expect(step, what).toBeLessThan(0.05);
      for (const [x, z] of places([-100, -40, 100, 70], 3000)) if (!dirty.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])) expect(heightAt(l, x, z), what).toBe(heightAt(land, x, z));
    }
    // and beside what it is joined to as well: a pond on the way of a ditch, and a ditch from one to a lower one
    const slope = madeLand({ size: [256, 256], height: (x, z) => 20 + x * 0.06 - z * 0.12 }), pond = (id: string, x: number): Work => ({ id, kind: 'pool', outline: rectangle([x, 0], 12, 12), depth: 1.5, edge: 1 }), ditch: Work = { id: 'ditch', kind: 'channel', line: [[-27, 0], [17, 0]], width: 2, depth: 1, sides: 1, water: 'joins' };
    for (const works of [[pond('a', -30), pond('b', 20), ditch], [pond('a', -30), { ...ditch, line: [[-27, 0], [30, 0]] } as Work, pond('b', 20)]]) {
      const l = on(slope, ...works), [a, b] = [level(l, -30, 0), level(l, 20, 0)];
      expect(a).toBeCloseTo(l.laid[0].y!, 6), expect(b).toBeCloseTo(l.laid.find((q) => q.work.id === 'b')!.y!, 6);
      for (let x = -40; x <= 40; x++) for (let z = -12; z <= 12; z++) {
        const w = waterAt(l, x, z);
        // (nowhere does it stand upright)
        if (w && w.depth > 0.1) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(Math.max(groundAt(l, x + i, z + j), level(l, x + i, z + j)), `${w.of} at ${x}, ${z}`).toBeGreaterThan(w.level - 0.25);
      }
      for (let x = -28; x < 18; x += 2) expect(waterAt(l, x, 0), `${x}`).not.toBeNull();
    }
  });
  it('of a ditch between two ponds runs out into what is dug across it or into a pond that has run out, and is left standing nowhere', () => {
    const lands = { level: flat, falling: madeLand({ size: [256, 256], height: (x) => 20 + x * 0.002 }), rising: madeLand({ size: [256, 256], height: (x) => 20 - x * 0.002 }) }, pond = (id: string, x: number): Work => ({ id, kind: 'pool', outline: rectangle([x, 0], 12, 12), depth: 1.5, edge: 1 });
    const digs: Work[] = [{ id: 'dig', kind: 'level', outline: rectangle([0, 0], 10, 14), y: 15, skirt: 2 }, { id: 'dig', kind: 'raise', outline: rectangle([5, 0], 10, 10), by: -3, skirt: 2 }, { id: 'dig', kind: 'pit', outline: rectangle([-24, 0], 4, 4), depth: 3 }, { id: 'dig', kind: 'raise', outline: rectangle([-24, 0], 8, 8), by: -2.5, skirt: 2 }];
    for (const [name, land] of Object.entries(lands)) for (const dig of digs) {
      const l = on(land, pond('a', -18), pond('b', 18), { id: 'ditch', kind: 'channel', line: [[-16, 0], [16, 0]], width: 3, depth: 1, sides: 1, water: 'joins' }, dig), what = `${name}, ${dig.kind} at ${boxOf((dig as { outline: V2[] }).outline)}`;
      // (what is dug through the ditch lets out what stands over its bed at either end)
      if (dig === digs[0]) for (const [x, y] of [[-18, 18.75], [0, 15.2], [18, 18.75]]) expect(level(l, x, 0), `${what}, ${x}`).toBeLessThan(y);
      for (let x = -14; x <= 14; x++) for (let z = -1; z <= 1; z++) {
        const w = waterAt(l, x, z);
        if (w && w.depth > 0.1) for (const i of [-1, 1]) expect(Math.max(groundAt(l, x + i, z), level(l, x + i, z)), `${what}: ${w.of} at ${x}, ${z}`).toBeGreaterThan(w.level - 0.8);
      }
    }
  });
  it('goes with the tide or the flood of what it is open to, through whatever else was dug between', () => {
    const at = (tide: number, flood: number): never => ({ state: { tide, flood }, lying: { frozen: 0 } }) as never;
    const s = on(shore(), { id: 'basin', kind: 'pool', outline: rectangle([-30, 122], 16, 44), depth: 2, edge: 1 }, { id: 'ditch', kind: 'channel', line: [[-30, 104], [-30, 76]], width: 3, depth: 1, sides: 1, water: 'joins' }, { id: 'dock', kind: 'pool', outline: rectangle([-42, 116], 12, 12), depth: 2, edge: 0, wall: 'granite' });
    for (const [x, z, of] of [[-30, 120, 'basin'], [-30, 90, 'ditch'], [-44, 116, 'dock']] as const) expect(waterAt(s, x, z, at(0.8, 0))).toMatchObject({ of, level: 0.8 }), expect(waterAt(s, x, z, at(0, 0.5))).toMatchObject({ of, level: 0 });
    for (const t of tilesOf(s, 0, [-46, 112, -38, 120])) {
      const m = waterMesh(s, t, { now: at(0.8, 0) })?.groups[0].parts.water;
      if (m && t.i === -1 && t.j === 1) expect(drawn(m)(-44, 116)[0]).toBeCloseTo(0.8, 5);
    }
    // what falls to the sea is drowned from its lower end up, and not lifted as it lies; and what is dug by the mouth of a river has the river's tide
    const f = on(shore(), { id: 'pond', kind: 'pool', outline: rectangle([-40, 90], 12, 12), depth: 1.5, edge: 1 }, { id: 'ditch', kind: 'channel', line: [[-40, 94], [-40, 125]], width: 3, depth: 1, sides: 1, water: 'joins' }, { id: 'dock', kind: 'pool', outline: rectangle([-33, 106], 14, 8), depth: 1.5, edge: 1 });
    for (const [x, z] of [[-40, 90], [-40, 100], [-40, 106], [-30, 106], [-40, 112], [-40, 120]]) for (const tide of [0.8, 1.5]) expect(level({ ...f }, x, z), `${x}, ${z}`).toBeLessThanOrEqual(waterAt(f, x, z, at(tide, 0))!.level), expect(waterAt(f, x, z, at(tide, 0))!.level, `${x}, ${z} at ${tide}`).toBeCloseTo(Math.max(level(f, x, z), tide), 5);
    const bed = (z: number): number => 14 * Math.sin((z + 53) / 30);
    for (const z of [116, 124]) for (const tide of [0.8, 2]) {
      const b = on(shore(), { id: 'basin', kind: 'pool', outline: rectangle([bed(z) + 11, z], 16, 10), depth: 2, edge: 1 });
      expect(waterAt(b, bed(z) + 14, z, at(tide, 0)), `${z} at ${tide}`).toMatchObject({ of: 'basin' }), expect(waterAt(b, bed(z) + 14, z, at(tide, 0))!.level).toBeCloseTo(Math.max(level(b, bed(z) + 14, z), tide), 5), expect(waterAt(b, bed(z), z, at(tide, 0))!.level).toBeCloseTo(Math.max(level(b, bed(z), z), tide), 5);
    }
    // (a pond by itself has neither, nor has a ditch that is led from it)
    const p = on(flat, { id: 'pond', kind: 'pool', outline: rectangle([0, 0], 12, 12), depth: 1.5, edge: 1 }, { id: 'ditch', kind: 'channel', line: [[4, 0], [30, 0]], width: 3, depth: 1, sides: 1, water: 'joins' });
    for (const x of [0, 20]) expect(waterAt(p, x, 0, at(1, 1))!.level).toBe(level(p, x, 0));
  });
  it('stands the same whichever is asked about first', () => {
    const land = madeLand({ size: [256, 256], height: (x, z) => 20 + x * 0.03 + 1.2 * Math.sin(z / 30) });
    for (const seed of [87, 104, 161, ...Array.from({ length: 12 }, (_, i) => i + 1)]) {
      const r = stream(seed, 'order'), at = Array.from({ length: 4 }, (_, i): V2 => [-45 + i * 30 + r() * 8, (r() - 0.5) * 30]), works: Work[] = at.map((p, i) => ({ id: `pool${i}`, kind: 'pool', outline: rectangle(p, 10 + r() * 6, 10 + r() * 6, r()), depth: 2, edge: 1 }));
      for (let i = 0; i < 3; i++) works.push({ id: `ditch${i}`, kind: 'channel', line: [at[i], at[i + 1]], width: 3, depth: 1.2, sides: 1, water: 'joins' });
      for (let i = 0; i < 2; i++) {
        const p = at[Math.floor(r() * 4)], a = r() * 6.28;
        works.push({ id: `hole${i}`, kind: 'raise', outline: rectangle([p[0] + 9 * Math.cos(a), p[1] + 9 * Math.sin(a)], 8, 8), by: -1 - r() * 2, skirt: 2 });
      }
      const l = on(land, ...works), wets = l.laid.filter((q) => q.y !== undefined || q.wet).map((q) => ready(q, l.step)), asked = [...at, ...l.laid.flatMap((q) => q.line ?? [])], told = wets.map((first) => ((m) => (standsAt(m, first), asked.map(([x, z]) => level(m, x, z))))({ ...l }));
      for (const t of told) expect(t, `${seed}`).toEqual(told[0]);
    }
  });
  it('runs down a channel and never up, and is level with what it joins', () => {
    const ditch = on(hill, { id: 'ditch', kind: 'channel', line: [[-60, -20], [0, 0], [60, 10]], width: 2, depth: 1.2, sides: 2, water: 0.5 }), wet = ditch.laid[0] as { wet?: Float32Array };
    const steps = Array.from(wet.wet!, (v, i) => (i ? v - wet.wet![i - 1] : 0));
    expect(steps.every((v) => v >= 0) || steps.every((v) => v <= 0)).toBe(true);
    expect(waterAt(ditch, 0, 0)!.depth).toBeGreaterThan(0.5);
    expect(waterAt(ditch, 0, 12)).toBeNull();
    const cut = on(bareVale, { id: 'leat', kind: 'channel', line: [[mid(60), 60], [mid(60) + 40, 70], [mid(60) + 60, 90]], width: 3, depth: 1.2, sides: 2, water: 'joins' });
    expect(waterAt(cut, mid(60) + 40, 70)!.level).toBeCloseTo(fall(60), 1);
  });
});

describe('the others', () => {
  it('raise, lay, clear, cover and put as they say', () => {
    const o = rectangle([0, 0], 40, 40), l = on(hill, { id: 'mound', kind: 'raise', outline: o, by: 3, skirt: 15 });
    expect(heightAt(l, 0, 0) - heightAt(hill, 0, 0)).toBeCloseTo(3, 6);
    expect(heightAt(l, 21, 0)).toBe(heightAt(hill, 21, 0));
    const still = on(hill, { id: 'a', kind: 'lay', outline: [[o]], surface: 'gravel' }, { id: 'b', kind: 'clear', outline: [[o]] }, { id: 'c', kind: 'cover', outline: o, y: 20, height: 3 }, { id: 'd', kind: 'put', things: [{ id: 't', kind: 'oak', at: [3, 4] }] });
    for (const [x, z] of within(o, 300)) expect(groundAt(still, x, z)).toBe(groundAt(hill, x, z));
  });
  it('lie one over another in the order they stand', () => {
    const o = rectangle([0, 0], 40, 40), mound: Work = { id: 'mound', kind: 'raise', outline: o, by: 3, skirt: 15 }, pad: Work = { id: 'pad', kind: 'level', outline: rectangle([0, 0], 10, 10), y: 20, skirt: { slope: 40 } };
    expect(heightAt(on(hill, mound, pad), 0, 0)).toBe(20);
    expect(heightAt(on(hill, pad, mound), 0, 0)).toBe(23);
    expect(bedAt(on(hill, pad, mound), 0, 0)).toBe(23), expect(wildAt(on(hill, pad), 0, 0)).toBe(wildAt(hill, 0, 0));
  });
});

describe('on ice', () => {
  it('does all it does on earth: the ice is cut and filled as ground is, and where a work goes down to the rock there is none', () => {
    const top = (x: number, z: number): number => 60 + x * 0.1 + 2 * Math.sin(z / 30), land = (ice: number): Land => madeLand({ size: [256, 256], soil: 0, height: (x, z) => top(x, z) - ice, ice: () => ice }), thick = land(40), thin = land(1.5), box = [-60, -60, 60, 60];
    expect(iceAt(thick, 3, 4)).toBeCloseTo(40, 3);
    const o = rectangle([0, 0], 14, 10, 0.3), each: Work[] = [
      { id: 'a', kind: 'level', outline: o, y: 61, skirt: { slope: 30 } }, { id: 'a', kind: 'level', outline: o, y: 57, skirt: 0, wall: 'granite' }, { id: 'a', kind: 'way', line: [[-40, 0], [40, 6]], width: 4, skirt: 2, surface: 'track', ys: [60, 60] }, { id: 'a', kind: 'raise', outline: o, by: 3, skirt: 2 }, { id: 'a', kind: 'raise', outline: o, by: -3, skirt: 2 },
      { id: 'a', kind: 'pit', outline: o, depth: 3 }, { id: 'a', kind: 'pool', outline: o, depth: 1.5, edge: 1 }, { id: 'a', kind: 'channel', line: [[-40, 0], [40, 6]], width: 4, depth: 1.5, sides: 1, water: 0.4 }];
    for (const w of each) {
      const [a, b] = [on(thick, w), on(thin, w)], y = w.kind === 'level' ? w.y! : w.kind === 'way' ? 60 : undefined;
      expect(Math.max(...within(o, 50).map(([x, z]) => Math.abs(groundAt(a, x, z) - heightAt(thick, x, z)))), w.kind).toBeGreaterThan(0.5);
      if (y !== undefined) expect(groundAt(a, 0.3, w.kind === 'way' ? 3 : 0.2), w.kind).toBeCloseTo(y, 1);
      if (w.kind === 'pool' || w.kind === 'channel') expect(waterAt(a, 0.3, w.kind === 'channel' ? 3 : 0.2)!.depth, w.kind).toBeCloseTo(1.5, 1);
      // (the same ground whatever the ice, which is what is left between that and the rock)
      expect(other(a, b, box, 1500, 1e-3), w.kind).toEqual([]);
      for (const [q, ice] of [[a, 40], [b, 1.5]] as const) for (const [x, z] of within(o, 100)) {
        const g = openAt(q, x, z) ? heightAt(thick, x, z) : heightAt(q, x, z), rock = top(x, z) - ice;
        expect(bedAt(q, x, z) + iceAt(q, x, z)).toBeCloseTo(heightAt(q, x, z), 9), expect(iceAt(q, x, z), w.kind).toBeCloseTo(Math.max(0, g - rock), 0);
        if (g < rock - 0.1) expect(iceAt(q, x, z)).toBe(0), expect([...coverAt(q, x, z)].some(([id]) => SURFACE_IDS[id] === 'glacier'), `${w.kind}, what lies there`).toBe(false);
      }
    }
    for (let seed = 1; seed <= 6; seed++) {
      const r = stream(seed, 'ice'), works = Array.from({ length: 7 }, (_, i) => anyWork(r, `w${i}`, box)), a = on(thick, ...works), b = on(thin, ...works);
      expect(other(a, b, box, 600, 0.01), `${seed}`).toEqual([]), expect(other(a, kept(thick, a), box, 200)).toEqual([]);
    }
  });
});

describe('works that come and go', () => {
  const house = (k: number, at: V2): Work => ({ id: `h${k}`, of: `h${k}`, kind: 'level', outline: rectangle(at, 10, 8, k * 0.1), skirt: { slope: 30 } });
  it('change only what they touch, and keep the tiles and the heights of all else', () => {
    const a = withWorks(bareVale, [house(1, [-80, 60]), house(2, [-60, 66])]).land, all: Tile[] = tilesOf(a, 0, [-255, -255, 255, 255]), was = all.map((t) => tileOf(a, t));
    const { land: b, dirty } = withWorks(a, [...a.model.works, house(3, [-68, 74])]), s = LATTICE * a.step;
    let kept = 0;
    all.forEach((t, k) => {
      const r = [t.i * s, t.j * s, (t.i + 1) * s, (t.j + 1) * s], met = dirty.some((d) => d[0] <= r[2] && d[2] >= r[0] && d[1] <= r[3] && d[3] >= r[1]), is = tileOf(b, t);
      if (!met) expect(is).toEqual(was[k]);
      if (is === was[k]) kept++;
    });
    expect(kept).toBeGreaterThan(all.length - 5);
    for (const [x, z] of places([-250, -250, 250, 250], 4000)) if (!dirty.some((d) => x >= d[0] && x <= d[2] && z >= d[1] && z <= d[3])) expect(heightAt(b, x, z)).toBe(heightAt(a, x, z));
    expect(b.laid[0].y).toBe(a.laid[0].y), expect(b.laid[1].y).toBe(a.laid[1].y);
    // the first one goes: the others stay at the heights they had, though the ground they were settled on has changed
    const c = withWorks(b, b.model.works.slice(1));
    expect(c.land.laid.map((l) => l.y)).toEqual(b.laid.slice(1).map((l) => l.y));
    expect(c.dirty.length).toBeGreaterThan(0);
    const none = withWorks(b, []).land;
    for (const [x, z] of places([-120, 30, -30, 110], 500)) expect(groundAt(none, x, z)).toBe(groundAt(bareVale, x, z));
  });
  it('are the same land from the model that is kept, whatever has gone from under them', () => {
    const terrace: Work = { id: 'terrace', kind: 'level', outline: rectangle([-80, 60], 30, 24), y: heightAt(bareVale, -80, 60) + 6, skirt: { slope: 30 } }, over: Work[] = [
      { id: 'road', kind: 'way', line: [[-140, 60], [-20, 62]], width: 4, skirt: { slope: 30 }, surface: 'gravel' }, { id: 'ditch', kind: 'channel', line: [[-120, 74], [-40, 76]], width: 2, depth: 1, sides: 2, water: 0.4 }, house(1, [-84, 40]), { id: 'far', kind: 'way', line: [[60, -200], [120, -190]], width: 4, skirt: 2, surface: 'gravel' }];
    const all = withWorks(bareVale, [terrace, ...over]).land, { land: l, dirty } = withWorks(all, all.model.works.slice(1)), again = withWorks(bareVale, JSON.parse(JSON.stringify(l.model.works)) as Work[]).land;
    expect(heightAt(all, -80, 60) - heightAt(l, -80, 60)).toBeGreaterThan(3);
    for (const [x, z] of [...places([-150, 20, -10, 110], 3000), ...places([50, -210, 130, -180], 100)]) expect(heightAt(l, x, z)).toBe(heightAt(again, x, z)), expect(waterAt(l, x, z)).toEqual(waterAt(again, x, z));
    // (the house keeps the height it was built at, and what is nowhere near is not laid again)
    expect(l.laid[2].y).toBe(all.laid[3].y), expect(l.laid[3]).toBe(all.laid[4]), expect(dirty.some((d) => d[0] > 0)).toBe(false);
  });
  it('are the same land from the model that is kept after anything that is done with them, and what `dirty` leaves out is as it was', () => {
    const pond: Work = { id: 'pond', kind: 'pool', outline: rectangle([0, 0], 16, 12), depth: 3, edge: 2 }, hole = (at: V2): Work => ({ id: 'hole', kind: 'raise', outline: rectangle(at, 9, 9), by: -2, skirt: 2 }), one: Work = { id: 'one', kind: 'channel', line: [[-5, 0], [-60, 0]], width: 3, depth: 2, sides: 1, water: 'joins' }, two: Work = { ...one, id: 'two', line: [[-58, 0], [-60, 60]] };
    // a ditch led from a pond that had run out, and the hole filled that did it, which is nowhere near the ditch
    const filled = without(on(flat, pond, hole([10, 0]), one), 'hole');
    expect(level(filled, 0, 0)).toBeCloseTo(level(on(flat, pond), 0, 0), 9), expect(level(filled, -40, 0)).toBeCloseTo(level(filled, 0, 0), 6), expect(other(filled, kept(flat, filled), [-70, -20, 20, 20], 800)).toEqual([]);
    // a hole at the end of a ditch that comes from a ditch from a pond: all three are to be drawn again
    const a = on(flat, pond, one, two), { dirty } = withWorks(a, [...a.model.works, hole([-60, 62])]);
    for (const [x, z] of [[0, 0], [-30, 0], [-59, 30]]) expect(dirty.some((r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]), `${x}, ${z}`).toBe(true);
    // what lay under a road is laid over it
    const terrace: Work = { id: 'terrace', kind: 'level', outline: rectangle([0, 0], 40, 40), y: 26, skirt: { slope: 30 } }, over = on(flat, terrace, { id: 'road', kind: 'way', line: [[-80, 0], [80, 0]], width: 4, skirt: { slope: 30 }, surface: 'gravel' }), under = withWorks(over, [...over.model.works].reverse()).land;
    expect(other(under, kept(flat, under), [-80, -30, 80, 30], 2000)).toEqual([]);
    // and by chance: laid, taken up, moved in the list and sent through JSON
    const river = vale(), lands: [Land, number[]][] = [[hill, [-60, -60, 60, 60]], [river, [-40, 100, 60, 220]], [river, [-40, -60, 60, 20]], [shore(), [-50, 90, 60, 200]]];
    for (let seed = 1; seed <= 24; seed++) {
      const [base, box] = lands[seed % 4], r = stream(seed, 'chain'), wide = [box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30];
      let l = base;
      for (let step = 0; step < 8; step++) {
        const works = step === 6 ? (JSON.parse(JSON.stringify(l.model.works)) as Work[]) : [...l.model.works], how = step < 4 ? 0 : r();
        if (how < 0.3) works.push(anyWork(r, `w${step}`, box), anyWork(r, `v${step}`, box));
        else if (how < 0.65) works.splice(Math.floor(r() * works.length), 1);
        else works.splice(Math.floor(r() * works.length), 0, ...works.splice(Math.floor(r() * works.length), 1));
        const { land: next, dirty: d } = withWorks(l, works), what = `chain ${seed}, step ${step}`;
        expect(other(next, kept(base, next), wide, 250), what).toEqual([]);
        expect(other(next, l, wide, 250).filter((p) => ((q) => !d.some((b) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3]))(p.split(', ').map(Number))), what).toEqual([]);
        l = next;
      }
    }
  });
  it('are the same land from the model that is kept where dug water hangs together', () => {
    const land = madeLand({ size: [256, 256], height: (x, z) => 20 + x * 0.03 + 1.2 * Math.sin(z / 30) }), box = [-90, -60, 90, 60];
    for (let seed = 1; seed <= 20; seed++) {
      const r = stream(seed, 'water'), at = Array.from({ length: 5 }, (_, i): V2 => [-70 + i * 35 + r() * 8, (r() - 0.5) * 60]), one = (): V2 => at[Math.floor(r() * 5)];
      let l = land;
      for (let step = 0; step < 11; step++) {
        const works = [...l.model.works], k = r(), id = `w${step}`, p = one(), q = one(), a = r() * 6.3;
        if (step > 4 && r() < 0.6) works.splice(Math.floor(r() * works.length), 1);
        else if (k < 0.35) works.push({ id, kind: 'pool', outline: rectangle(p, 10 + r() * 8, 10 + r() * 8, r()), depth: 1 + r(), edge: 1 + r(), ...(r() < 0.2 ? { wall: 'limestone' } : {}) });
        else if (k < 0.7) works.push({ id, kind: 'channel', line: p === q ? [p, [p[0] + 20, p[1] + 20]] : [p, q], width: 2 + r() * 2, depth: 1, sides: 1, water: r() < 0.8 ? 'joins' : 0.4 });
        else works.push(r() < 0.3 ? { id, kind: 'pit', outline: rectangle([p[0] + Math.cos(a) * 7, p[1] + Math.sin(a) * 7], 4, 5, a), depth: 1 + r() * 2 } : { id, kind: 'raise', outline: rectangle([p[0] + Math.cos(a) * 9, p[1] + Math.sin(a) * 9], 8, 8), by: -1 - r() * 2, skirt: 2 });
        const { land: next, dirty } = withWorks(l, works), what = `chain ${seed}, step ${step}`;
        expect(other(next, kept(land, next), box, 250), what).toEqual([]);
        expect(other(next, l, box, 250).filter((s) => ((c) => !dirty.some((b) => c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3]))(s.split(', ').map(Number))), what).toEqual([]);
        l = next;
      }
    }
  });
  it('are the same land after a journey through JSON, and laid all at once', () => {
    const a = withWorks(bareVale, [house(1, [-80, 60]), house(2, [-60, 66])]).land, works = JSON.parse(JSON.stringify(a.model.works)) as Work[], b = withWorks(bareVale, works).land, c = withWorks(a, works);
    for (const [x, z] of places([-120, 30, -30, 110], 800)) expect(heightAt(b, x, z)).toBe(heightAt(a, x, z));
    expect(c.dirty).toEqual([]);
  });
  it('are quick to add to a town', () => {
    const l = madeLand({ size: [1024, 1024], cell: 4, height: (x, z) => 20 + x * 0.04 + 4 * Math.sin(z / 60) }), town = withWorks(l, Array.from({ length: 300 }, (_, k) => house(k, [-400 + (k % 20) * 40, -300 + Math.floor(k / 20) * 40]))).land;
    rimmedOf(town, { level: 0, i: 0, j: 0 });
    let best = Infinity;
    for (let k = 0; k < 5; k++) {
      const t = performance.now(), { land: next } = withWorks(town, [...town.model.works, house(900 + k, [410, 410])]);
      best = Math.min(best, performance.now() - t);
      expect(next.laid.length).toBe(301);
    }
    expect(best).toBeLessThan(40);
    // with a canal through it that is wet from end to end as well (every house was held against every length of it, which took two seconds)
    const wet = withWorks(town, [{ id: 'canal', kind: 'channel', line: Array.from({ length: 21 }, (_, i): V2 => [-480 + i * 48, -300 + i * 30 + (i % 2) * 14]), width: 5, depth: 1.5, sides: 1.5, water: 0.4 }, ...town.model.works]).land;
    best = Infinity;
    for (let k = 0; k < 5; k++) {
      const t = performance.now(), { land: next } = withWorks(wet, [...wet.model.works, house(900 + k, [410, 410])]);
      best = (waterAt(next, 0, 0), Math.min(best, performance.now() - t));
    }
    expect(best).toBeLessThan(100);
  });
  it('are refused with what is wrong with them, and only what is new is looked at', () => {
    const o = rectangle([0, 0], 10, 8), good: Work = { id: 'a', kind: 'level', outline: o, skirt: 2 }, wrong = (...works: unknown[]): string => {
      try {
        withWorks(hill, works as Work[]);
      } catch (e) {
        expect(e).toBeInstanceOf(PlanError), expect((e as PlanError).conflicts.length).toBeGreaterThan(0);
        return (e as Error).message;
      }
      return '';
    };
    expect(wrong(good)).toBe('');
    expect(wrong({ id: 'x', kind: 'levle', outline: o })).toMatch(/`works\[0\]` is a work: its `kind` is one of level, way.*"levle"/);
    expect(wrong(good, { id: 'x', kind: 'level', outline: o })).toMatch(/`works\[1\]\.skirt` is missing/);
    expect(wrong({ id: 'x', kind: 'lay', outline: o, surface: 'gravel' })).toMatch(/`works\[0\]\.outline` is a list of outlines.*\[\[ring\]\]/);
    expect(wrong({ id: 'x', kind: 'clear', outline: [o] })).toMatch(/`works\[0\]\.outline\[0\]\[0\]` is a ring, not a point/);
    expect(wrong({ id: 'x', kind: 'lay', outline: [[o]], surface: 'gravle' })).toMatch(/no surface of ground "gravle".*gravel/);
    expect(wrong({ id: 'x', kind: 'put', things: [{ id: 't', kind: 'okapi', at: [0, 0] }] })).toMatch(/no plant or rock "okapi"/);
    expect(wrong({ ...good, y: NaN })).toMatch(/`works\[0\]\.y` is a number, not "NaN"/);
    expect(wrong(good, { ...good, y: 20 })).toMatch(/two works are called "a"/);
    expect(wrong(null)).toMatch(/`works\[0\]` is a work/), expect(wrong(undefined)).toMatch(/`works\[0\]` is a work/);
    expect(() => withWorks(hill, good as unknown as Work[])).toThrow(/`works` is a list/);
    // (a road goes out over the edge a little, but not to the end of the world)
    expect(wrong({ id: 'r', kind: 'way', line: [[0, 0], [300, 0]], width: 4, skirt: 2, surface: 'gravel' })).toBe('');
    expect(wrong({ id: 'r', kind: 'way', line: [[0, 0], [9999, 0]], width: 4, skirt: 2, surface: 'gravel' })).toMatch(/`works\[0\]\.line` goes to \[9999,0\], more than 512 m outside the place, which is 256 x 256 m/);
    // (a click without a drag)
    for (const w of [{ kind: 'way', width: 4, skirt: 2, surface: 'gravel' }, { kind: 'channel', width: 3, depth: 1, sides: 1, water: 'joins' }]) expect(wrong({ id: 'x', line: [[3, 4], [3, 4], [3, 4]], ...w })).toMatch(/`works\[0\]\.line` goes nowhere: all its points are at \[3,4\]/), expect(wrong({ id: 'x', line: [[3, 4], [3, 4], [9, 4]], ...w })).toBe('');
    for (const outline of [[[3, 4], [3, 4], [3, 4]], [[0, 0], [10, 5], [20, 10]]]) for (const w of [{ kind: 'level', skirt: 2 }, { kind: 'pit', depth: 2 }, { kind: 'pool', depth: 2, edge: 1 }, { kind: 'raise', by: 2, skirt: 1 }, { kind: 'cover', y: 20, height: 3 }]) expect(wrong({ id: 'x', outline, ...w })).toMatch(/`works\[0\]\.outline` has nothing inside it/);
    // what was in the land before stays, whatever it is
    const old = { ...hill, model: { ...hill.model, works: [] as Work[] }, laid: on(hill, good).laid.map((l) => ({ ...l, work: { ...l.work, colour: 'red' } as unknown as Work })) }, works = old.laid.map((l) => l.work);
    expect(withWorks(old, [...works, { id: 'b', kind: 'clear', outline: [[o]] }]).land.laid.length).toBe(2);
    expect(withWorks(old, JSON.parse(JSON.stringify(works)) as Work[]).dirty).toEqual([]);
  });
  it('tell the walls of those that are asked for', () => {
    const l = on(hill, ...[0, 1, 2].map((k): Work => ({ id: `t${k}`, kind: 'level', outline: rectangle([k * 30 - 30, 0], 12, 12), skirt: 0, wall: 'limestone' }))), all = wallsOf(l);
    expect(new Set(all.map((w) => w.of)).size).toBe(3);
    expect(wallsOf(l, (q) => q.work.id === 't1')).toEqual(all.filter((w) => w.of === 't1'));
  });
  it('keep the ground when only a thing goes', () => {
    const { land: l, dirty } = withGone(hill, [{ layer: 'trees', at: [3, 4] }]);
    expect(dirty).toEqual([[2, 3, 4, 5]]);
    expect(rimmedOf(l, { level: 0, i: 0, j: 0 })).toBe(rimmedOf(hill, { level: 0, i: 0, j: 0 }));
    expect(withGone(l, []).dirty).toEqual([[2, 3, 4, 5]]);
    // (the same after a journey through JSON, and one more felled is one place)
    const again = JSON.parse(JSON.stringify(l.model.gone)) as typeof l.model.gone;
    expect(withGone(l, again).dirty).toEqual([]), expect(withGone(l, [...again, { layer: 'rocks', at: [3, 4] }]).dirty).toEqual([[2, 3, 4, 5]]);
  });
});

describe('a structure on the ground', () => {
  const from = { bounds: { min: [-6, -2.6, -4], max: [6, 9, 4] } as { min: [number, number, number]; max: [number, number, number] }, ground: [{ kind: 'earth' as const, of: 'yard', shape: [[[[-6, 4], [6, 4], [6, 9], [-6, 9]] as V2[]]] }], pits: [{ of: 'cellar', outline: [[-5, -3], [5, -3], [5, 3], [-5, 3]] as V2[], depth: 2.6 }], spaces: [{ id: 'hall', storey: 0, y: 0, height: 2.7, outline: [[-6, -4], [6, -4], [6, 4], [-6, 4]] as V2[] }, { id: 'loft', storey: 1, y: 2.7, height: 2.4, outline: [[-6, -4], [6, -4], [6, 4], [-6, 4]] as V2[] }] };
  it('gets level ground, an open cellar, its yard and a roof, turned as it is', () => {
    const works = worksFor(from, { id: 'inn', at: [30, 20], turn: Math.PI / 2 }), l = on(hill, ...works), y = l.laid[0].y!;
    expect(works.map((w) => w.kind)).toEqual(['level', 'clear', 'pit', 'lay', 'cover']);
    expect(works.every((w) => w.of === 'inn') && new Set(works.map((w) => w.id)).size === works.length).toBe(true);
    // (its front, to +Z, looks to +X when it is turned by a quarter)
    expect(groundAt(l, 33.9, 14.1)).toBeCloseTo(y, 5), expect(groundAt(l, 33.9, 25.9)).toBeCloseTo(y, 5);
    expect(openAt(l, 32.9, 24.9)).toBe(true), expect(openAt(l, 33.1, 20)).toBe(false), expect(groundAt(l, 30, 20)).toBeCloseTo(y - 2.6, 5);
    const yard = works.find((w) => w.kind === 'lay') as Extract<Work, { kind: 'lay' }>;
    expect(Math.max(...yard.outline[0][0].map((p) => p[0]))).toBeCloseTo(39, 9);
  });
  it('leaves the cellar of the next house in the row open, and its own under a pond', () => {
    const house = { ...from, bounds: { min: [-5.2, -2.6, -3.2], max: [5.2, 9, 3.2] } as typeof from.bounds, ground: [{ kind: 'water' as const, of: 'pond', shape: [[[[-5, 1], [5, 1], [5, 3.2], [-5, 3.2]] as V2[]]] }] };
    const l = on(hill, ...worksFor(house, { id: 'a', at: [20, 20] }), ...worksFor(house, { id: 'b', at: [30.4, 20] }));
    for (const x of [20, 30.4]) for (const [a, b] of within(rectangle([x, 20], 9.98, 5.98), 300)) expect(openAt(l, a, b), `${a}, ${b}`).toBe(true);
  });
  it('may stand on legs over the land as it is', () => {
    const l = on(hill, ...worksFor({ bounds: from.bounds }, { id: 'pier', at: [30, 20], apron: false }));
    for (const [x, z] of places([20, 10, 40, 30], 200)) expect(groundAt(l, x, z)).toBe(groundAt(hill, x, z));
  });
});
