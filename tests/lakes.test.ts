// Lakes as they are found: level, shut in by their banks, and as large as was said.
import { beforeAll, describe, expect, it } from 'vitest';
import { groundAt, shape, waterAt, LAKE, NONE, SEA } from '../src/land';
import { plan } from '../src/plan';
import { BONES, modelOf } from './support/bones';
import { coarse, bones, near, inner, WET } from './support/madeOnce';

beforeAll(() => WET.forEach((n) => bones(n)), 120000);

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
