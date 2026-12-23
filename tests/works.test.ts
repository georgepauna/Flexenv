// Every kind of work does what its comment in the model says, to the last digit where it says so, and nothing outside itself.
import { describe, expect, it } from 'vitest';
import { bedAt, groundAt, groundMesh, heightAt, LATTICE, openAt, rectangle, tileOf, wallsOf, waterAt, waterMesh, wildAt, withGone, withWorks, worksFor, type Land, type Tile, type V2, type Work } from '../src';
import { rimmedOf, turnTo } from '../src/land/sample';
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
const on = (l: Land, ...works: Work[]): Land => withWorks(l, [...l.model.works, ...works]).land;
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
  it('stays open whatever is laid after it', () => {
    const outline = rectangle([0, 0], 6, 6), l = on(hill, { id: 'p', kind: 'pit', outline, depth: 3 }, { id: 'yard', kind: 'level', outline: rectangle([0, 0], 20, 20), skirt: 0, wall: 'limestone' });
    expect(openAt(l, 0, 0)).toBe(true), expect(openAt(l, 8, 0)).toBe(false);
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
  });
  it('keep the ground when only a thing goes', () => {
    const { land: l, dirty } = withGone(hill, [{ layer: 'trees', at: [3, 4] }]);
    expect(dirty).toEqual([[2, 3, 4, 5]]);
    expect(rimmedOf(l, { level: 0, i: 0, j: 0 })).toBe(rimmedOf(hill, { level: 0, i: 0, j: 0 }));
    expect(withGone(l, []).dirty).toEqual([[2, 3, 4, 5]]);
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
  it('may stand on legs over the land as it is', () => {
    const l = on(hill, ...worksFor({ bounds: from.bounds }, { id: 'pier', at: [30, 20], apron: false }));
    for (const [x, z] of places([20, 10, 40, 30], 200)) expect(groundAt(l, x, z)).toBe(groundAt(hill, x, z));
  });
});
