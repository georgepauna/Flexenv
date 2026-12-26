// The land as it is made: the same everywhere, and each form and each kind of wear does what is said of it. (Its water: `rivers.test.ts`, `lakes.test.ts`.)
import { beforeAll, describe, expect, it } from 'vitest';
import { beyondAt, firnLine, heightAt, printOf, shape, waterAt, SEA, type Land } from '../src/land';
import { landFrom, packLand } from '../src/land/pack';
import { formersOf, raise } from '../src/land/raise';
import type { Model } from '../src/model';
import { plan } from '../src/plan';
import { BONES, modelOf } from './support/bones';
import { coarse, model, bones, near, share, slopeAt, inner, WET } from './support/madeOnce';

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
