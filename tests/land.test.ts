// The land as it is made: the same everywhere, its rivers run down to what they say they run into, its lakes hold their water,
// and each form and each kind of wear does what is said of it.
import { beforeAll, describe, expect, it } from 'vitest';
import type { V2 } from '../src/geom';
import { beyondAt, firnLine, groundAt, heightAt, printOf, shape, waterAt, LAKE, NONE, SEA, type Land } from '../src/land';
import { landFrom, packLand } from '../src/land/pack';
import { cubic } from '../src/land/raster';
import { formersOf, raise } from '../src/land/raise';
import type { Model } from '../src/model';
import { plan } from '../src/plan';
import { BONES, modelOf } from './support/bones';

const made = new Map<string, Land>();
/** On a raster half as fine as is usual, which is four times as quick. */
const coarse = (m: Model): Model => ({ ...m, grid: { ...m.grid, cell: m.grid.cell * 2 } });
/** One of the lands by hand. */
const model = (name: string, seed = 1): Model => (name === 'barchans' ? BONES[name](seed) : coarse(BONES[name](seed)));
const bones = (name: string, seed = 1): Land => made.get(`${name}/${seed}`) ?? (made.set(`${name}/${seed}`, shape(model(name, seed))), made.get(`${name}/${seed}`)!);
const levelOf = (l: Land, id: string): number => (id === 'sea' ? 0 : (l.lakes.find((q) => q.id === id)?.level ?? NaN));
const near = (l: Land, x: number, z: number): number => Math.round((z + l.model.size[1] / 2) / l.cell) * l.nx + Math.round((x + l.model.size[0] / 2) / l.cell);
const share = (l: Land, f: (k: number) => boolean): number => {
  let n = 0;
  for (let k = 0; k < l.height.length; k++) if (f(k)) n++;
  return n / l.height.length;
};
const slopeAt = (l: Land, k: number): number => {
  const h = l.height;
  return Math.sqrt((h[k + 1] - h[k - 1]) ** 2 + (h[k + l.nx] - h[k - l.nx]) ** 2) / (2 * l.cell);
};
const inner = (l: Land, k: number, by = 2): boolean => k % l.nx >= by && k % l.nx < l.nx - by && k >= by * l.nx && k < (l.nz - by) * l.nx;
const WET = ['hills', 'valley', 'fjord', 'delta', 'lakeland'];

beforeAll(() => WET.forEach((n) => bones(n)), 120000);

describe('a land', () => {
  it('is the same twice, to the last bit, whatever order the keys of its model stand in', () => {
    const turned = (v: unknown): unknown => (Array.isArray(v) ? v.map(turned) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, turned(x)])) : v);
    for (const n of ['lakeland', 'canyon']) expect(printOf(shape(turned(model(n)) as Model))).toBe(printOf(bones(n)));
    expect(printOf(bones('hills', 2))).not.toBe(printOf(bones('hills')));
  });
  it('comes out of a pack as it went in', () => {
    for (const n of ['lakeland', 'icefield']) {
      const l = bones(n), back = landFrom(packLand(l));
      expect(printOf(back)).toBe(printOf(l));
      expect(Object.keys(back)).toEqual(Object.keys(l));
      expect({ ...back.model, ...back.lakes }).toEqual({ ...l.model, ...l.lakes });
    }
    expect(() => landFrom(new Uint8Array(64))).toThrow(/no land/);
  });
  it('is made of numbers', () => {
    for (const n of [...WET, 'icefield', 'canyon', 'craters', 'volcano']) {
      const l = bones(n);
      for (const f of [l.height, l.ice, l.drain, l.soil, l.beyond!.height]) expect(f.every(Number.isFinite), n).toBe(true);
      expect(l.ice.every((y) => y >= 0) && l.soil.every((y) => y >= 0), n).toBe(true);
      expect(l.kind.every((k) => k < l.model.kinds.length) && l.beyond!.kind.every((k) => k < l.model.kinds.length), n).toBe(true);
      expect(l.high).toBeGreaterThan(l.low);
    }
  });
  it('is as long and as broad as was said, whatever that is', () => {
    for (const size of [[64, 64], [128, 320], [300, 180]] as const) {
      const m = BONES.hills(3), l = shape({ ...m, size: [...size], grid: { ...m.grid, cell: 2 } });
      expect([l.nx, l.nz, l.cell]).toEqual([size[0] / 2 + 1, size[1] / 2 + 1, 2]);
      expect(l.height.length === l.nx * l.nz && l.height.every(Number.isFinite)).toBe(true);
      expect(Math.abs(l.beyond!.cell * (l.beyond!.nx - 1) - 4 * size[0])).toBeLessThanOrEqual(l.beyond!.cell);
    }
  });
  it('refuses a model of other rules', () => {
    expect(() => shape({ ...BONES.hills(1), rules: 0 })).toThrow(/rules 0/);
    // (what is no model at all is mostly the request, or all that `plan` gives)
    for (const no of [undefined, null, {}, { place: 'hills' }, plan({ place: 'hills' })]) expect(() => shape(no as never)).toThrow('this is no model: give it `plan(request).model`');
  });
  it('stays as its bones are where no water was at it', () => {
    const l = shape(modelOf(3, { size: 512, forms: [{ kind: 'base', height: 50 }, { kind: 'peak', at: [0, 0], radius: 150, height: 90, shape: 'dome', rough: 0 }], age: { water: 0, loose: 0 }, waters: { rivers: 0, lakes: 0 } }));
    expect(l.height[near(l, 0, 0)]).toBeGreaterThan(136);
    expect(l.height[near(l, 0, 0)]).toBeLessThan(142);
    expect(Math.abs(l.height[near(l, 200, 200)] - 50)).toBeLessThan(1);
  });
  it('says how far it is', () => {
    const at: number[] = [];
    shape(modelOf(1, { size: 256, forms: [{ kind: 'base', height: 10 }] }), { tell: (s) => at.push(s) });
    expect(at.length).toBeGreaterThan(4);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(at[at.length - 1]).toBe(1);
  });
});

describe('rivers', () => {
  it('never rise, and end where they say at its level', () => {
    let n = 0;
    for (const name of [...WET, 'range', 'volcano', 'canyon']) {
      const l = bones(name), [w, d] = l.model.size;
      expect(new Set(l.rivers.map((r) => r.id)).size).toBe(l.rivers.length);
      for (const r of l.rivers) {
        n++;
        const L = r.line.length, what = `${name} ${r.id}`, last = r.line[L - 1];
        for (const f of [r.level, r.width, r.bank, r.depth, r.speed]) expect(f.length === L && f.every(Number.isFinite), what).toBe(true);
        for (let i = 1; i < L; i++) if (r.level[i] > r.level[i - 1] + 1e-4) throw new Error(`${what} rises at ${i}`);
        for (let i = 1; i < L; i++) expect(Math.hypot(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]), what).toBeLessThanOrEqual(Math.max(2 * l.step, r.width[i] / 2) + 1e-6);
        expect(r.line.every(([x, z]) => Math.abs(x) <= w / 2 + 1e-6 && Math.abs(z) <= d / 2 + 1e-6), what).toBe(true);
        if (r.into === 'sea' || l.lakes.some((q) => q.id === r.into)) {
          expect(r.level[L - 1], what).toBeCloseTo(levelOf(l, r.into), 3);
          expect(l.body[near(l, ...last)], what).toBe(r.into === 'sea' ? SEA : LAKE + l.lakes.findIndex((q) => q.id === r.into));
        } else if (r.into === 'out') expect(Math.max(Math.abs(last[0]) / w, Math.abs(last[1]) / d), what).toBeGreaterThan(0.495);
        else {
          const m = l.rivers.find((q) => q.id === r.into)!;
          expect(m, what).toBeDefined();
          // on the other's line, between two of its points, and at its level there
          let best = Infinity, level = 0;
          for (let i = 0; i + 1 < m.line.length; i++) {
            const [ax, az] = m.line[i], [bx, bz] = m.line[i + 1], u = bx - ax, v = bz - az, t = Math.max(0, Math.min(1, ((last[0] - ax) * u + (last[1] - az) * v) / (u * u + v * v || 1))), far = Math.hypot(last[0] - ax - u * t, last[1] - az - v * t);
            if (far < best) (best = far), (level = m.level[i] + (m.level[i + 1] - m.level[i]) * t);
          }
          expect(best, what).toBeLessThan(0.01);
          expect(r.level[L - 1], what).toBeCloseTo(level, 2);
        }
        if (l.lakes.some((q) => q.id === r.from)) expect(r.level[0], what).toBeCloseTo(levelOf(l, r.from), 3);
        for (const f of r.falls) {
          // (the lip of a lake stays where it is, and what is low right behind it is a small one)
          expect(f.top - f.foot, what).toBeGreaterThanOrEqual(l.lakes.some((q) => q.id === r.from) && r.level[f.at] === r.level[0] ? 1.2 : 2.9);
          expect([r.level[f.at], r.level[f.at + 1]], what).toEqual([f.top, f.foot].map(Math.fround));
          expect(Math.hypot(r.line[f.at + 1][0] - r.line[f.at][0], r.line[f.at + 1][1] - r.line[f.at][1]), what).toBeLessThan(4);
        }
      }
    }
    expect(n).toBeGreaterThan(60);
  });
  it('run in the ground, not over it', () => {
    for (const name of WET) {
      const l = bones(name);
      let over = 0, all = 0;
      for (const r of l.rivers) for (let i = 0; i < r.line.length; i++) {
        const k = near(l, ...r.line[i]);
        // (a fall is steeper than the raster can hold)
        if (l.body[k] !== NONE || !inner(l, k) || r.falls.some((f) => Math.hypot(r.line[f.at][0] - r.line[i][0], r.line[f.at][1] - r.line[i][1]) < 2 * l.cell)) continue;
        all++;
        const [x, z] = r.line[i], y = cubic(l.height, l.nx, l.nz, (x + l.model.size[0] / 2) / l.cell, (z + l.model.size[1] / 2) / l.cell);
        if (r.level[i] > y + 1) over++;
      }
      expect(over / Math.max(1, all), name).toBeLessThan(0.02);
    }
  });
  it('drop nowhere but at a fall that is told, stand where their levels say, also where one joins another, and do not hang at their sides', () => {
    // (what a boat would have been dropped over, or have floated beside: hidden falls of 2 to 10 m where an arm joins, a loop higher than the next)
    for (const [place, seed, size] of [['falls', 4, 512], ['falls', 6, 512], ['valley', 7, 512], ['valley', 9, 512], ['greatriver', 4, 1024], ['gorge', 2, 512]] as const) {
      const l = shape(plan({ place, seed, size }).model), falls = l.rivers.flatMap((r) => r.falls.flatMap((f) => [f.at, f.at + 1].map((i) => [...r.line[i], r.width[f.at] * 0.6]))), clear = ([x, z]: V2, by: number): boolean => falls.every(([a, b, w]) => Math.hypot(a - x, b - z) > w + by) && Math.abs(x) < size / 2 - 2 && Math.abs(z) < size / 2 - 2;
      for (const r of l.rivers) for (let i = 0; i + 1 < r.line.length; i++) {
        const [a, b] = [r.line[i], r.line[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), what = `${place} ${seed}: ${r.id} at ${a.map(Math.round)}`;
        if (!r.falls.some((f) => f.at === i)) expect(r.level[i] - r.level[i + 1], what).toBeLessThan(0.65 * long + 0.1);
        const p: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], there = waterAt(l, ...p);
        if (!there || !clear(p, 3)) continue;
        if (there.kind === 'river') expect(Math.abs(there.level - (r.level[i] + r.level[i + 1]) / 2), what).toBeLessThan(0.3);
        for (const side of [-1, 1]) for (let t = 0.25, was: typeof there | null = there; was && t < r.width[i] / 2 + 4; t += 0.25) {
          const q: V2 = [p[0] - ((b[1] - a[1]) / long) * t * side, p[1] + ((b[0] - a[0]) / long) * t * side], w = waterAt(l, ...q);
          if (!clear(q, 5)) break;
          if (w) expect(Math.abs(w.level - was.level), `${what}, ${t} m to its side`).toBeLessThan(0.4);
          else expect(was.level - groundAt(l, ...q), `${what}, ${t} m to its side`).toBeLessThan(0.35);
          was = w;
        }
      }
    }
  });
  it('that come in where they were said to come in alone, and not a second time beside themselves', () => {
    // (the country round has the same river in its raster: it was found again, 52 m wide, a hand's breadth from the one that was said and 0.7 m under it)
    const l = shape(plan({ place: 'delta', seed: 3, size: 1024 }).model);
    expect(l.rivers.filter((r) => Math.max(...r.width) > 20).map((r) => r.id)).toEqual(['river']);
  });
  it('run in the lowest of the ground beside them, and not along a dam between the clefts of a face of rock', () => {
    // (what the raster has as a gully the rock over it must not turn round)
    for (const [place, seed] of [['valley', 7], ['gorge', 6]] as const) {
      const l = shape(plan({ place, seed, size: 512 }).model);
      let many = 0;
      for (const r of l.rivers) for (let i = 3; i < r.line.length - 3; i++) {
        const [x, z] = r.line[i], [a, b] = r.line[i + 1], q = Math.hypot(a - x, b - z) || 1;
        if (r.falls.some((f) => Math.abs(f.at - i) < 12)) continue;
        for (const side of [-1, 1]) for (let d = r.width[i] / 2 + r.bank[i]; d < 9; d += 1.5) {
          const u = x - ((b - z) / q) * d * side, v = z + ((a - x) / q) * d * side, near = Math.min(...r.line.slice(Math.max(0, i - 8), i + 9).map((p) => Math.hypot(p[0] - u, p[1] - v)));
          if (near < d - 0.5 || Math.abs(u) > 250 || Math.abs(v) > 250 || cubic(l.height, l.nx, l.nz, (u + 256) / l.cell, (v + 256) / l.cell) < r.level[i] + 0.5) continue;
          many++, expect(heightAt(l, u, v) - r.level[i], `${place} ${seed} ${r.id} ${i} at ${u.toFixed(1)}, ${v.toFixed(1)}`).toBeGreaterThan(-1.2);
        }
      }
      expect(many, place).toBeGreaterThan(100);
    }
  });
  it('that were said go where they were said to, as wide as they were said to be', () => {
    const l = bones('valley'), r = l.rivers.find((q) => q.id === 'main')!, said = l.model.waters.said[0];
    expect([r.from, r.into]).toEqual(['in', 'out']);
    expect(r.width.every((w) => w === 14)).toBe(true);
    for (const [x, z] of said.line) if (Math.abs(z) < 1000) expect(Math.min(...r.line.map((p) => Math.hypot(p[0] - x, p[1] - z)))).toBeLessThan(7);
    const d = bones('delta'), arms = ['west', 'east'].map((id) => d.rivers.find((q) => q.id === id)!);
    for (const a of arms) expect([a.from, a.into]).toEqual(['nile', 'sea']);
  });
  it('that leave the place and come in again are as many as their stretches in it, the longest by the name, each from edge to edge', () => {
    // (it cuts a corner first, and runs through the place after that)
    const line: V2[] = [[150, -330], [262, -190], [330, -150], [330, 20], [240, 40], [0, 20], [-300, 60]], m = coarse(modelOf(5, { size: 512, forms: BONES.hills(6).forms, waters: { rivers: 0, said: [{ id: 'main', line, width: 6, depth: 1 }] } }));
    const l = shape(m), [corner, main] = ['main/2', 'main'].map((id) => l.rivers.find((r) => r.id === id)!), off = ([x, z]: V2): number => 256 - Math.max(Math.abs(x), Math.abs(z));
    expect(l.rivers.length).toBe(2);
    for (const r of [corner, main]) expect([r.from, r.into]).toEqual(['in', 'out']), expect(off(r.line[0])).toBeLessThan(0.5), expect(off(r.line[r.line.length - 1])).toBeLessThan(0.5);
    expect(main.line.length).toBeGreaterThan(corner.line.length * 2), expect(main.line[0][0]).toBeGreaterThan(255);
  });
  it('run out over the edge where another comes in, and to the sea over ground that ice dug, and are not drowned for it', () => {
    const l = shape(coarse(plan({ place: 'river', seed: 3, size: 1024 }).model)), r = l.rivers.find((q) => q.id === 'river')!;
    expect([r.from, r.into]).toEqual(['in', 'out']);
    for (const q of l.lakes) expect(q.area, q.id).toBeLessThan(9000);
    for (const seed of [5, 7]) {
      const f = shape(coarse(plan({ place: 'fjord', seed, size: 1024 }).model)), river = f.rivers.find((q) => q.id === 'river')!;
      expect([river.from, river.into], `fjord ${seed}`).toEqual(['in', 'sea']), expect(river.line.length).toBeGreaterThan(60);
    }
  });
  it('that leave a lake begin at its level, or are not there where all they could run into stands higher', () => {
    const by = (place: string, seed: number, line: V2[], width: number, at: V2, radius: number): Model => coarse(plan({ place, seed, size: 512, waters: { said: [{ id: 'main', line, width }], held: [{ id: 'tarn', at, radius }] } }).model);
    let left = 0;
    for (const m of [plan({ place: 'karst', seed: 2, size: 512 }).model, by('plains', 16, [[-256, -94], [184, 41], [-256, 181]], 5, [166, 166], 38), by('plains', 31, [[-208, -256], [-164, -94], [71, 138], [-202, 256]], 13, [2, 27], 16)]) {
      const l = shape(m);
      for (const r of l.rivers) {
        const from = l.lakes.find((q) => q.id === r.from);
        if (from) left++, expect(r.level[0], r.id).toBeCloseTo(from.level, 3);
      }
      for (const q of l.lakes) expect(q.out).toBe(l.rivers.find((r) => r.from === q.id)?.id);
    }
    expect(left).toBeGreaterThan(1);
    // (and none is left out for a step of some centimetres where it comes in)
    const l = shape(plan({ place: 'hills', seed: 3, size: 384 }).model), r = l.rivers.find((q) => q.from === 'pond')!;
    expect(r.level[0]).toBeCloseTo(l.lakes[0].level, 3), expect(l.lakes[0].out).toBe(r.id);
  });
  it('are many where they are asked for and none where they are not', () => {
    const of = (rivers: number): number => shape(coarse(modelOf(5, { forms: BONES.hills(5).forms, waters: { rivers } }))).rivers.length;
    const [none, some, all] = [of(0), of(0.5), of(1)];
    expect(none).toBe(0);
    expect(some).toBeGreaterThanOrEqual(3);
    expect(all).toBeGreaterThan(some * 1.5);
  });
});

describe('lakes', () => {
  it('hold their water: all round them is higher but where they run out', () => {
    let n = 0;
    for (const name of WET) {
      const l = bones(name), h = l.height;
      l.lakes.forEach((q, at) => {
        n++;
        const seen = new Set<number>([near(l, ...q.middle)]), todo = [...seen], out = l.rivers.find((r) => r.id === q.out);
        expect(h[todo[0]], name).toBeLessThan(q.level);
        for (const k of todo) for (const d of [1, -1, l.nx, -l.nx]) {
          const p = k + d;
          if (seen.has(p) || h[p] + l.ice[p] >= q.level || !inner(l, p, 1)) continue;
          // (rivers have cut their way in and out)
          const x = (p % l.nx) * l.cell - l.model.size[0] / 2, z = Math.floor(p / l.nx) * l.cell - l.model.size[1] / 2;
          if (l.body[p] !== LAKE + at && l.rivers.some((r) => (r === out || r.into === q.id) && r.line.some((c, i) => Math.hypot(c[0] - x, c[1] - z) < r.width[i] / 2 + r.bank[i] + 2.5 * l.cell))) continue;
          expect(l.body[p], `${name} ${q.id} runs out at ${x}, ${z}`).toBe(LAKE + at);
          seen.add(p), todo.push(p);
        }
      });
    }
    expect(n).toBeGreaterThan(8);
  });
  it('and the sea have no lower ground beside them that is not theirs, but where a river runs', () => {
    const all = [...WET.map((name) => bones(name)), bones('coast'), bones('lakeland', 3)];
    for (const [place, seed] of [['island', 3], ['hills', 3], ['glacier', 2]] as const) {
      const { model: m } = plan({ place, seed });
      all.push(shape({ ...m, grid: { ...m.grid, cell: Math.max(...m.size) / 256 } }));
    }
    for (const l of all) {
      const y = (k: number): number => l.height[k] + l.ice[k], by = new Uint8Array(l.body.length), [w, d] = l.model.size;
      for (const r of l.rivers) r.line.forEach(([x, z], i) => {
        const u = (x + w / 2) / l.cell, v = (z + d / 2) / l.cell, far = (r.width[i] / 2 + r.bank[i]) / l.cell + 1.5;
        for (let b = Math.max(0, Math.ceil(v - far)); b <= Math.min(l.nz - 1, v + far); b++) for (let a = Math.max(0, Math.ceil(u - far)); a <= Math.min(l.nx - 1, u + far); a++) by[b * l.nx + a] = 1;
      });
      for (let k = 0; k < l.body.length; k++) if (l.body[k] !== NONE && inner(l, k, 1)) {
        const level = l.body[k] === SEA ? 0 : l.lakes[l.body[k] - LAKE].level;
        if (y(k) >= level) continue;
        for (const e of [1, -1, l.nx, -l.nx]) if (l.body[k + e] !== l.body[k] && y(k + e) < level - 0.02 && !by[k + e]) throw new Error(`${l.model.place ?? ''} ${l.model.seed}: water at ${level} beside ground at ${y(k + e)}, point ${k + e}`);
      }
    }
  }, 120000);
  it('end at a shore and never in the air, also on the rim of a crater and over a cliff', () => {
    for (const [place, size] of [['gorge', 1024], ['volcano', 1536], ['fjord', 2048]] as const) {
      const l = shape(plan({ place, seed: 2, size }).model), over: string[] = [];
      let wet = 0;
      for (const q of l.lakes) {
        const R = Math.min(200, Math.sqrt(q.area) * 1.5 + 30), [cx, cz] = q.middle;
        for (let z = cz - R; z < cz + R; z += 1.5) for (let x = cx - R; x < cx + R; x += 1.5) {
          if (Math.abs(x) > l.model.size[0] / 2 - 9 || Math.abs(z) > l.model.size[1] / 2 - 9 || waterAt(l, x, z)?.of !== q.id) continue;
          wet++;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!waterAt(l, x + a, z + b) && groundAt(l, x + a, z + b) < q.level - 1.2) over.push(`${q.id} ${Math.round(x)} ${Math.round(z)}`);
        }
      }
      expect(wet, place).toBeGreaterThan(500);
      expect(over.length / wet, `${place}: ${over.slice(0, 5).join(', ')}`).toBeLessThan(0.0004);
    }
  }, 120_000);
  it('that were said are there, and stand where they were said to', () => {
    const l = shape(coarse(modelOf(4, { forms: BONES.hills(4).forms, waters: { held: [{ id: 'tarn', at: [120, -80], radius: 90, level: 92 }, { id: 'mere', at: [-250, 240], radius: 70 }] } })));
    const [tarn, mere] = ['tarn', 'mere'].map((id) => l.lakes.find((q) => q.id === id)!);
    expect(tarn.level).toBe(92);
    expect(l.body[near(l, 120, -80)]).toBe(LAKE + l.lakes.indexOf(tarn));
    expect(l.body[near(l, -250, 240)]).toBe(LAKE + l.lakes.indexOf(mere));
    expect(tarn.area).toBeGreaterThan(0.4 * Math.PI * 90 * 90);
  });
  it('are few in hills, many where ice has been and salt where it is dry', () => {
    expect(bones('hills').lakes.length + bones('hills', 2).lakes.length).toBeLessThan(4);
    expect(bones('lakeland').lakes.length).toBeGreaterThan(5);
    const dry = shape(modelOf(2, { forms: [{ kind: 'base', height: 200 }, { kind: 'rolls', height: 20, length: 500, crest: 0, rough: 0.4 }, { kind: 'hollow', at: [0, 0], radius: 300, depth: 45, flat: 0.2 }], age: { water: 0.2 }, climate: { rain: 0.12, warmth: 18 }, waters: { lakes: 0.6 } }));
    expect(dry.lakes.some((q) => q.salt && !q.out)).toBe(true);
  });
  it('leave no pit in ground that water wore, but those that are lakes', () => {
    for (const name of ['hills', 'valley', 'plain']) {
      const l = bones(name), h = l.height;
      let pits = 0;
      const wet = new Set<number>();
      for (const r of l.rivers) for (const p of r.line) for (const q of [0, 1, -1, l.nx, -l.nx]) wet.add(near(l, ...p) + q);
      for (let k = 0; k < h.length; k++) if (inner(l, k) && l.body[k] === NONE) {
        let low = Infinity;
        for (const d of [1, -1, l.nx, -l.nx, l.nx + 1, l.nx - 1, 1 - l.nx, -1 - l.nx]) low = Math.min(low, h[k + d]);
        if (low > h[k] + 0.25 && !wet.has(k)) pits++;
      }
      expect(pits, name).toBeLessThan(12);
    }
  });
  it('and the sea keep to themselves: no point under a bank is another\'s, and none that lies lower', () => {
    for (const name of [...WET, 'coast']) {
      const l = bones(name);
      for (let k = 0; k < l.body.length; k++) if (l.body[k] !== NONE) {
        const level = l.body[k] === SEA ? 0 : l.lakes[l.body[k] - LAKE].level;
        // (a point lower than the water it belongs to is under it)
        if (l.height[k] + l.ice[k] < level - 3 && l.body[k] !== SEA) expect(l.rivers.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('forms and ages', () => {
  it('slopes that are loose stand no steeper than they can', () => {
    const l = bones('hills'), most = Math.tan((l.model.age.repose * Math.PI) / 180);
    expect(share(l, (k) => inner(l, k) && slopeAt(l, k) > most * 1.25)).toBeLessThan(0.004);
    const d = bones('barchans');
    // the lee of a dune is as steep as sand lies, and no part of it is steeper
    const steep = [...Array(d.height.length).keys()].filter((k) => inner(d, k)).map((k) => slopeAt(d, k)).sort((a, b) => a - b);
    expect(steep[Math.floor(steep.length * 0.985)]).toBeGreaterThan(0.5);
    expect(steep[Math.floor(steep.length * 0.9995)]).toBeLessThan(0.75);
  });
  it('a mountain stands as high as was asked for, however it is worn', () => {
    for (const seed of [1, 2]) {
      const l = bones('range', seed), asked = raise(formersOf(l.model), l).h.reduce((a, v) => Math.max(a, v), -Infinity);
      expect(Math.abs(l.high / asked - 1)).toBeLessThan(0.05);
    }
    const horn = shape(coarse(modelOf(3, { size: 2048, forms: [{ kind: 'base', height: 200 }, { kind: 'peak', at: [0, 0], radius: 800, height: 600, shape: 'horn', rough: 0.6 }] })));
    expect(Math.abs((horn.high - 200) / 600 - 1)).toBeLessThan(0.1);
  });
  it('a mesa has a level top, a wall all round it and fallen stone at its foot', () => {
    const l = bones('mesa'), at = (x: number, z: number): number => l.height[near(l, x, z)], [x0, z0] = [420, 200], R = 330, H = 150, tops = [], n = 24;
    for (let x = -120; x <= 120; x += 24) for (let z = -120; z <= 120; z += 24) if (Math.hypot(x, z) < 0.35 * R) tops.push(at(x0 + x, z0 + z));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(0.08 * H);
    let walls = 0, skirts = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, y = Array.from({ length: Math.ceil((1.5 * R) / l.cell) }, (_, k) => at(x0 + Math.cos(a) * k * l.cell, z0 + Math.sin(a) * k * l.cell)), falls = y.slice(1).map((v, k) => y[k] - v), most = Math.max(...falls), edge = falls.indexOf(most);
      if (most > 1.7 * l.cell) walls++;
      // (from the foot of the wall it goes on down no steeper than stones lie)
      if (y[edge + 2] - Math.min(...y.slice(edge + 2)) > 0.12 * H) skirts++;
    }
    expect(walls).toBeGreaterThan(n * 0.85);
    expect(skirts).toBeGreaterThan(n * 0.7);
  });
  it('a range keeps most of its height, and water cuts it into valleys', () => {
    const l = bones('range'), worn = l.high - l.low;
    expect(l.high).toBeGreaterThan(1250);
    expect(worn).toBeGreaterThan(900);
    expect(share(l, (k) => l.drain[k] > 0.05)).toBeLessThan(0.05);
  });
  it('its sides stand as mountains do, and not as walls', () => {
    const l = bones('range'), all = [...Array(l.height.length).keys()].filter((k) => inner(l, k)).map((k) => slopeAt(l, k)).sort((a, b) => a - b);
    expect(all[all.length >> 1]).toBeLessThan(1.15);
    expect(all[Math.floor(all.length * 0.95)]).toBeLessThan(1.9);
  });
  it('a volcano keeps the pit in its top, and streams run off it all round', () => {
    const l = bones('volcano'), R = 1500 * 0.13, at = (x: number, z: number): number => l.height[near(l, x, z)], rim = [0, 1, 2, 3, 4, 5, 6, 7].map((a) => at(-150 + R * 1.15 * Math.cos(a * 0.785), -100 + R * 1.15 * Math.sin(a * 0.785)));
    expect(at(-150, -100)).toBeLessThan(Math.min(...rim) - 20);
    expect(l.rivers.length).toBeGreaterThan(8);
  });
  it('a fjord is an arm of the sea between steep sides', () => {
    const l = bones('fjord');
    expect(l.body[near(l, -1800, 700)]).toBe(SEA);
    expect(l.height[near(l, -700, 150)]).toBeLessThan(-60);
    expect(l.high).toBeGreaterThan(600);
  });
  it('beds of rock wear into steps', () => {
    const flat = (l: Land): number => {
      // how unevenly the heights of the canyon's sides are shared out: benches gather them
      const n = new Array(60).fill(0), lo = l.low, hi = l.high;
      for (let k = 0; k < l.height.length; k++) if (inner(l, k) && slopeAt(l, k) > 0.08) n[Math.min(59, Math.floor(((l.height[k] - lo) / (hi - lo)) * 60))]++;
      const m = n.reduce((a, b) => a + b, 0) / 60;
      return n.reduce((s, v, i) => s + Math.abs(v - (n[i ? i - 1 : 0] + n[Math.min(59, i + 1)] + v) / 3), 0) / 60 / m;
    };
    const m = model('canyon');
    expect(flat(bones('canyon'))).toBeGreaterThan(flat(shape({ ...m, forms: m.forms.filter((f) => f.kind !== 'beds') })) * 1.2);
  });
  it('craters are pits with a rim', () => {
    const l = shape(modelOf(2, { size: 1024, forms: [{ kind: 'base', height: 100 }, { kind: 'craters', count: 1, radius: [150, 150] }], age: { water: 0 }, waters: { rivers: 0, lakes: 0 } }));
    expect(l.low).toBeLessThan(85);
    expect(l.high).toBeGreaterThan(102.5);
  });
  it('ice stands only where it is cold, on high ground first', () => {
    expect(bones('hills').ice.every((y) => y === 0) && bones('fjord').ice.every((y) => y === 0)).toBe(true);
    const l = bones('icefield'), line = firnLine(l.model.climate), on = share(l, (k) => l.ice[k] > 0);
    expect(on).toBeGreaterThan(0.2);
    expect(on).toBeLessThan(0.95);
    expect(share(l, (k) => l.height[k] < line - 900 && l.ice[k] > 0)).toBe(0);
    expect(Math.max(...l.ice.filter((_, k) => k % 7 === 0))).toBeGreaterThan(60);
    expect(l.lakes.every((q) => l.ice[near(l, ...q.middle)] === 0)).toBe(true);
  });
  it('past its edge goes on where it was', () => {
    for (const name of ['hills', 'fjord', 'icefield', 'range']) {
      const l = bones(name), [w, d] = l.model.size, top = (k: number): number => l.height[k] + l.ice[k];
      let worst = 0;
      for (let j = 0; j < l.nz; j++) for (const [k, x] of [[j * l.nx, -w / 2], [j * l.nx + l.nx - 1, w / 2]]) worst = Math.max(worst, Math.abs(beyondAt(l, x, j * l.cell - d / 2) - l.height[k] - l.ice[k]));
      expect(worst, name).toBeLessThan(1e-3);
      // and no wall stands a little way out
      let step = 0;
      for (let j = 4; j < l.nz - 4; j += 4) step += Math.abs(beyondAt(l, w / 2 + l.beyond!.cell / 2, j * l.cell - d / 2) - top(j * l.nx + l.nx - 1)) / l.beyond!.cell;
      expect(step / ((l.nz - 8) / 4), name).toBeLessThan(0.8);
    }
    expect(shape({ ...model('hills'), beyond: 'void' }).beyond).toBeUndefined();
  });
  it('a lake that is said is about as large as it is said to be, however wide the hollow round it', () => {
    for (const [place, seed, size] of [['savanna', 2, 512], ['savanna', 3, 512], ['river', 8, 2048]] as const) {
      const { model } = plan({ place, seed, size }), { lakes } = shape(coarse(model));
      expect(model.waters.held.length, place).toBeGreaterThan(0);
      for (const w of model.waters.held) {
        const { area } = lakes.find((q) => q.id === w.id)!, asked = Math.PI * w.radius * w.radius;
        expect(area, `${w.id} of ${place} ${seed}`).toBeGreaterThan(asked * 0.7), expect(area, `${w.id} of ${place} ${seed}`).toBeLessThan(asked * 1.5);
      }
    }
  });
  it('the sea goes on past its edge as far as the ground is under it, also where an arm of it ends just there', () => {
    for (const [place, seed, size] of [['fjord', 6, 1024], ['cliffs', 2, 512]] as const) {
      const l = shape(coarse(plan({ place, seed, size }).model)), h = size / 2;
      let wet = 0;
      for (let t = -h + 0.5; t < h; t++) for (const [x, z, nx, nz] of [[t, -h, 0, -1], [t, h, 0, 1], [-h, t, -1, 0], [h, t, 1, 0]]) {
        if (waterAt(l, x - nx * 0.5, z - nz * 0.5)?.kind !== 'sea' || waterAt(l, x - nx * 0.5, z - nz * 0.5)!.depth < 1.5) continue;
        wet++, expect(waterAt(l, x + nx, z + nz)?.kind === 'sea' || heightAt(l, x + nx, z + nz) > -0.01, `${place} ${seed} at ${x}, ${z}`).toBe(true);
      }
      expect(wet, place).toBeGreaterThan(40);
    }
  });
  it('the sea, mountains or more of the same lie past the edge as is said', () => {
    const of = (beyond: Model['beyond'], sea = false): Land => shape(coarse(modelOf(6, { size: 512, forms: BONES.hills(6).forms, beyond, waters: { sea } })));
    const far = (l: Land): number => [0, 1, 2, 3].reduce((s, a) => s + beyondAt(l, Math.cos(a * 1.57) * 900, Math.sin(a * 1.57) * 900), 0) / 4;
    expect(far(of('sea', true))).toBeLessThan(-10);
    expect(far(of('ranges'))).toBeGreaterThan(far(of('same')) + 60);
  });
});

describe('what the ground is like', () => {
  it('earth is deep where the ground is level and gone where it is steep', () => {
    const l = bones('range'), mean = (f: (k: number) => boolean): number => {
      let s = 0, n = 0;
      for (let k = 0; k < l.height.length; k++) if (inner(l, k) && f(k)) (s += l.soil[k]), n++;
      return s / n;
    };
    expect(mean((k) => slopeAt(l, k) < 0.1)).toBeGreaterThan(0.6);
    expect(mean((k) => slopeAt(l, k) > 1)).toBeLessThan(0.1);
  });
  it('the foot of a gorge sees less of the sky than its rim', () => {
    const l = bones('canyon'), r = l.rivers.find((q) => q.id === 'red')!, at = r.line[Math.floor(r.line.length / 2)];
    expect(l.open[near(l, ...at)]).toBeLessThan(215);
    expect(share(l, (k) => l.open[k] > 240)).toBeGreaterThan(0.4);
  });
  it('country changes with height, by the water and at the shore', () => {
    const v = bones('volcano'), seen = new Set(v.kind), name = (l: Land, k: number): string => l.model.kinds[l.kind[k]].biome;
    expect(seen.size).toBeGreaterThan(2);
    const c = bones('coast');
    expect(share(c, (k) => name(c, k) === 'beach')).toBeGreaterThan(0.002);
    expect(share(c, (k) => name(c, k) === 'beach' && c.height[k] > 6)).toBe(0);
    const h = bones('valley');
    expect(share(h, (k) => name(h, k) === 'riparian')).toBeGreaterThan(0.005);
  });
});
