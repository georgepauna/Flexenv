// The promises the rest is built on: a model gives one land; a look changes nothing of it; what is drawn is what is walked;
// tiles agree whoever asks first.
import { describe, expect, it } from 'vitest';
import { groundAt, groundMesh, heightAt, LAYERS, LATTICE, lookOf, LOOKS, plan, plantOf, PLOT, shape, strew, type Strewn } from '../src';
import { landOf } from './support/lands';

const flat = (s: Strewn): string => JSON.stringify([s.count, [...s.kind].map((k) => s.kinds[k]), [...s.variant], [...s.at], [...s.turn], [...s.scale], [...s.tint], [...s.number]]);

describe('one model, one land', () => {
  it('is planned the same twice, and shaped the same twice, to the last digit', () => {
    const a = plan({ place: 'hills', seed: 7 }).model, b = plan({ place: 'hills', seed: 7 }).model;
    expect(a).toEqual(b);
    const x = shape(a), y = shape(JSON.parse(JSON.stringify(b)));
    for (const k of ['height', 'body', 'drain', 'soil', 'damp', 'ice', 'open', 'kind'] as const) expect(Buffer.from(x[k].buffer).equals(Buffer.from(y[k].buffer)), k).toBe(true);
    expect(y.rivers.length).toBe(x.rivers.length);
  });
  it('is the same land in every look', () => {
    const base = plan({ place: 'island', seed: 4, look: 'real' }).model, land = shape(base);
    for (const l of LOOKS) {
      const m = plan({ place: 'island', seed: 4, look: l.id }).model;
      expect({ ...m, look: null }).toEqual({ ...base, look: null });
    }
    const other = shape({ ...base, look: { id: 'toon' } });
    expect(Buffer.from(other.height.buffer).equals(Buffer.from(land.height.buffer))).toBe(true);
    for (const layer of LAYERS) expect(flat(strew(other, layer, 1, 1))).toBe(flat(strew(land, layer, 1, 1)));
    expect(plantOf('oak', 2)).toEqual(plantOf('oak', 2));
  });
});

describe('a look', () => {
  it('refuses a slider that no look has, and one set to what it cannot be', () => {
    const set = (k: string, v: number | string | boolean) => () => lookOf({ id: 'toon', set: { [k]: v } });
    for (const [k, v, why] of [['glow', 1, /no slider/], ['toString', 'x', /no slider/], ['shade', 'cell', /one of real, soft, cel/], ['leaves', 'card', /cards/], ['shadow', 'red', /#rrggbb/], ['bands', 9, /0 to 4/], ['bright', NaN, /goes from/], ['line', -1, /goes from/], ['facet', 1, /takes a boolean/]] as const) expect(set(k, v), k).toThrow(why);
    expect(set('grass', 'none')().grass).toBe('none'), expect(set('warm', -0.5)().warm).toBe(-0.5);
    // (and every look keeps to the same bounds)
    for (const { id, label: _, says: __, ...sliders } of LOOKS) expect(lookOf({ id, set: sliders })).toEqual(lookOf(id));
  });
});

describe('the ground', () => {
  const land = landOf({ place: 'hills', seed: 3 });
  it('is walked where it is drawn', () => {
    const m = groundMesh(land, { level: 0, i: 1, j: -1 }, { skirt: 0 }).groups[0].parts.ground, p = m.position, ix = m.index!;
    for (let t = 0; t < ix.length; t += 3 * 37) {
      // the middle of a triangle, on the triangle and on the ground
      const at = [0, 1, 2].map((c) => (p[ix[t] * 3 + c] + p[ix[t + 1] * 3 + c] + p[ix[t + 2] * 3 + c]) / 3);
      expect(Math.abs(groundAt(land, at[0], at[2]) - at[1])).toBeLessThan(1e-4);
    }
  });
  it('faces up: every triangle is wound the way it is seen from', () => {
    for (const level of [0, 2]) {
      const m = groundMesh(land, { level, i: 0, j: 0 }, { skirt: 0 }).groups[0].parts.ground, p = m.position, ix = m.index!;
      for (let t = 0; t < ix.length; t += 3) {
        const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], up = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
        expect(up).toBeGreaterThan(0);
      }
    }
  });
  it('meets itself at the edge of two tiles', () => {
    const s = LATTICE * land.step, a = groundMesh(land, { level: 0, i: 0, j: 0 }, { skirt: 0 }).groups[0].parts.ground.position, b = groundMesh(land, { level: 0, i: 1, j: 0 }, { skirt: 0 }).groups[0].parts.ground.position, east = new Map<number, number>();
    for (let i = 0; i < a.length; i += 3) if (a[i] === s) east.set(a[i + 2], a[i + 1]);
    let met = 0;
    for (let i = 0; i < b.length; i += 3) if (b[i] === s) expect(b[i + 1]).toBe(east.get(b[i + 2])), met++;
    expect(met).toBe(65);
  });
  it('is near the smooth land between the points of its lattice', () => {
    let worst = 0;
    for (let i = 0; i < 2000; i++) {
      const x = ((i * 37.77) % 800) - 400, z = ((i * 91.13) % 800) - 400;
      worst = Math.max(worst, Math.abs(groundAt(land, x, z) - heightAt(land, x, z)));
    }
    expect(worst).toBeLessThan(0.5);
  });
});

describe('what is strewn', () => {
  it('is the same whichever tile is asked for first, and stays in its tile', () => {
    const model = plan({ place: 'hills', seed: 5 }).model, a = shape(model), b = shape(model), tiles: [number, number][] = [[0, 0], [1, 0], [-1, 2], [0, 1]];
    for (const layer of LAYERS) {
      const one = tiles.map(([i, j]) => flat(strew(a, layer, i, j))), two = [...tiles].reverse().map(([i, j]) => flat(strew(b, layer, i, j))).reverse();
      expect(two).toEqual(one);
      const s = strew(a, layer, 1, 0);
      for (let i = 0; i < s.count; i++) {
        expect(s.at[i * 3]).toBeGreaterThanOrEqual(PLOT - 1e-3), expect(s.at[i * 3]).toBeLessThanOrEqual(2 * PLOT + 1e-3);
      }
    }
  });
});
