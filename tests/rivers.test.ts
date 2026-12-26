// Rivers as they are found: down to what they say they run into, in the lowest ground there is, and over what they fall.
import { beforeAll, describe, expect, it } from 'vitest';
import type { V2 } from '../src/geom';
import { groundAt, heightAt, shape, waterAt, LAKE, NONE, SEA } from '../src/land';
import { cubic } from '../src/land/raster';
import type { Model } from '../src/model';
import { plan } from '../src/plan';
import { BONES, modelOf } from './support/bones';
import { coarse, bones, levelOf, near, inner, WET } from './support/madeOnce';

beforeAll(() => WET.forEach((n) => bones(n)), 120000);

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
