import { describe, expect, it } from 'vitest';
import { LEAF_SHAPES, SURFACE_AT, SURFACE_IDS, SURFACE_INFO, coverage, leafMips, leafPicture, looseOf, meanOf, palette, PLAIN, surfaceMaps, uncoloured, type LeafPicture, type MapOptions } from '../src/surface';

const STYLES: MapOptions['style'][] = ['real', 'painted', 'ink', 'flat'];
const linear = (v: number): number => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), shown = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const luma = (hex: string): number => [0.3, 0.59, 0.11].reduce((s, k, i) => s + k * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);

describe('surfaces', () => {
  // every surface in every manner once, small: what is asked of all of them is asked of these
  const all = SURFACE_IDS.flatMap((id) => STYLES.map((style) => ({ id, style, m: surfaceMaps(id, { size: 64, style }) })));

  it('draws every surface in every manner', () => {
    for (const { id, m } of all) {
      expect(m.color.length, id).toBe(64 * 64 * 4), expect(m.detail.length, id).toBe(64 * 64 * 4);
      expect(m.metres).toBe(SURFACE_INFO.find((s) => s.id === id)!.metres), expect(m.deep, id).toBeGreaterThanOrEqual(0), expect(Number.isFinite(m.deep), id).toBe(true);
    }
  });

  it('turns with the year where it grows, and is what it says it is in summer', () => {
    const turning = SURFACE_INFO.filter((i) => i.year);
    expect(turning.map((i) => i.id)).toEqual(expect.arrayContaining(['grass', 'meadow', 'pasture']));
    for (const i of turning) expect(i.year![1], i.id).toBe(i.color), expect(new Set(i.year).size, i.id).toBe(4);
  });
  it('has loose stone of whatever rock it comes from, as light and as coloured as that', () => {
    const rgb = (id: string): number[] => [1, 3, 5].map((i) => parseInt(SURFACE_INFO[SURFACE_AT[id]].color.slice(i, i + 2), 16)), red = (id: string): number => rgb(id)[0] / rgb(id)[2];
    for (const loose of ['gravel', 'pebbles', 'scree'] as const) {
      for (const { id } of SURFACE_INFO) expect(uncoloured(looseOf(loose, id)), `${loose} of ${id}`).toBe(loose);
      for (const [stone, id] of [['granite', loose], ['redrock', `red${loose}`], ['sandstone', `gold${loose}`], ['limestone', `pale${loose}`], ['basalt', `dark${loose}`]]) expect(looseOf(loose, stone)).toBe(id);
      expect(red(`red${loose}`)).toBeGreaterThan(red(loose) * 1.3), expect(red(`gold${loose}`)).toBeGreaterThan(red(loose) * 1.2);
      const light = (id: string): number => luma(SURFACE_INFO[SURFACE_AT[id]].color);
      expect(light(`pale${loose}`)).toBeGreaterThan(light(loose) + 30), expect(light(`dark${loose}`)).toBeLessThan(light(loose) - 25);
    }
    for (const id of ['grass', 'bark', 'redrock', 'redearth']) expect(uncoloured(id)).toBe(id);
  });
  it('repeats without a seam', () => {
    // the step over the edge beside the steps between all other neighbouring rows, in colour and in height
    for (const { id, style, m } of all) for (const down of [false, true]) {
      const n = m.size, steps = Array.from({ length: n }, (_, a) => {
        let s = 0;
        for (let b = 0; b < n; b++) for (let c = 0; c < 4; c++) s += Math.abs(m.color[(down ? a * n + b : b * n + a) * 4 + c] - m.color[(down ? ((a + 1) % n) * n + b : b * n + ((a + 1) % n)) * 4 + c]);
        return s / n / 4;
      }), seam = steps[n - 1], most = Math.max(...steps.slice(0, n - 1));
      expect(seam, `${id} ${style} ${down ? 'up' : 'across'}`).toBeLessThanOrEqual(most * 1.15 + 1);
    }
  });

  it('has the mean colour that far ground is painted in', () => {
    // in light and not in numbers, for that is how a picture shrinks far off
    for (const { id, style, m } of all) {
      const want = meanOf(id), n = m.size * m.size;
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += linear(m.color[i * 4 + c]);
        expect(Math.abs(shown(s / n) - want[c]), `${id} ${style} ${'rgb'[c]}`).toBeLessThan(5);
      }
    }
  });

  it('faces the way its heights fall', () => {
    for (const id of ['grass', 'dune', 'pebbles', 'granite', 'bark', 'paving', 'snow']) for (const style of ['real', 'painted'] as const) {
      const m = surfaceMaps(id, { size: 128, style }), n = m.size, h = (i: number, j: number) => m.color[(((j + n) % n) * n + ((i + n) % n)) * 4 + 3];
      let right = 0, wrong = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [c, d] of [[0, h(i + 1, j) - h(i - 1, j)], [1, h(i, j + 1) - h(i, j - 1)]] as const) {
        const f = m.detail[(j * n + i) * 4 + c] - 128;
        // (what is nearly level says nothing: a height is kept in 255 steps)
        if (Math.abs(d) < 5 || Math.abs(f) < 3) continue;
        f * d < 0 ? right++ : wrong++;
      }
      expect(right, `${id} ${style}`).toBeGreaterThan(200), expect(wrong / (right + wrong), `${id} ${style}`).toBeLessThan(0.02);
    }
  });

  it('is the same whenever it is asked for, and no two are alike', () => {
    for (const style of STYLES) {
      const a = surfaceMaps('granite', { size: 64, style }), b = all.find((q) => q.id === 'granite' && q.style === style)!.m;
      expect(same(a.color, b.color) && same(a.detail, b.detail), style).toBe(true);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].id === all[j].id || all[i].style === all[j].style) expect(same(all[i].m.color, all[j].m.color), `${all[i].id} ${all[i].style}, ${all[j].id} ${all[j].style}`).toBe(false);
  });

  it('says no to a size that would not wrap', () => {
    for (const size of [0, 4, 100, 192, 480]) expect(() => surfaceMaps('grass', { size, style: 'real' }), String(size)).toThrow(/power of two/), expect(() => leafPicture('oak', { size, style: 'real' }), String(size)).toThrow(/power of two/);
  });

  it('gives a light, a middle and a dark of each', () => {
    for (const id of SURFACE_IDS) {
      const p = palette(id);
      expect(luma(p.light), id).toBeGreaterThan(luma(p.mid)), expect(luma(p.mid), id).toBeGreaterThan(luma(p.dark));
    }
  });
});

describe('pictures on cards', () => {
  const all = LEAF_SHAPES.flatMap((name) => STYLES.map((style) => ({ name, style, p: leafPicture(name, { size: 128, style }) })));
  const LAID = ['lilypad', 'petal'], alpha = (p: LeafPicture, x: number, y: number): number => p.color[(Math.floor(y * p.size) * p.size + Math.floor(x * p.size)) * 4 + 3];
  const at = (name: string): number => LEAF_SHAPES.indexOf(name as (typeof LEAF_SHAPES)[number]);

  it('fills its square well, and never all of it', () => {
    for (const { name, style, p } of all) {
      const c = coverage(p), leafy = at(name) < at('sage'), one = at(name) >= at('palm') && at(name) < at('grass');
      expect(c, `${name} ${style}`).toBeGreaterThan(leafy ? 0.2 : one ? 0.18 : 0.09), expect(c, `${name} ${style}`).toBeLessThan(0.8);
    }
    // crowns are hung with these: taken together they are full
    const twigs = all.filter((q) => at(q.name) < at('spruce') && q.style === 'real').map((q) => coverage(q.p));
    expect(twigs.reduce((a, b) => a + b) / twigs.length).toBeGreaterThan(0.35);
  });

  it('stands with its foot at the middle of the lower edge', () => {
    for (const { name, style, p } of all) {
      if (LAID.includes(name)) continue;
      expect(alpha(p, 0.5, 0.001), `${name} ${style}: at the edge`).toBeGreaterThan(200);
      const i = (Math.floor(PLAIN[1] * p.size) * p.size + Math.floor(PLAIN[0] * p.size)) * 4;
      // and there it is white and whole, for what takes its colour from the paint alone
      for (let c = 0; c < 4; c++) expect(p.color[i + c], `${name} ${style}: the plain place`).toBeGreaterThan(245);
    }
  });

  it('reaches the top, and is not cut off at the sides', () => {
    for (const { name, style, p } of all) {
      const n = p.size;
      let top = 0, sides = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (p.color[(j * n + i) * 4 + 3] > 100) (top = Math.max(top, j)), i === 0 || i === n - 1 ? sides++ : 0;
      expect(top / n, `${name} ${style}`).toBeGreaterThan(0.72), expect(sides / n, `${name} ${style}`).toBeLessThan(0.1);
    }
  });

  it('has colour under what is cut away', () => {
    for (const { name, style, p } of all) {
      const n = p.size, c = p.color, light = (i: number) => c[i * 4] * 0.3 + c[i * 4 + 1] * 0.59 + c[i * 4 + 2] * 0.11;
      let beside = 0, off = 0, out = 0, seen = 0, a = 0, b = 0;
      for (let i = 0; i < n * n; i++) {
        c[i * 4 + 3] === 0 ? (out++, (a += light(i))) : c[i * 4 + 3] > 250 && (seen++, (b += light(i)));
        // a place just outside goes on as the edge beside it is
        if (i % n < n - 1 && (c[i * 4 + 3] === 0) !== (c[i * 4 + 7] === 0)) beside++, (off += Math.abs(light(i) - light(i + 1)));
      }
      expect(off / beside, `${name} ${style}: beside an edge`).toBeLessThan(30);
      // black there would show as a rim round every leaf far off; a pen draws that rim, and means it
      if (style !== 'ink') expect(a / out, `${name} ${style}`).toBeGreaterThan((b / seen) * 0.6);
    }
  });

  it('is the same whenever it is asked for', () => {
    for (const style of STYLES) for (const name of ['oak', 'spruce', 'daisy']) {
      const a = leafPicture(name, { size: 128, style }), b = all.find((q) => q.name === name && q.style === style)!.p;
      expect(same(a.color, b.color) && same(a.ways, b.ways), `${name} ${style}`).toBe(true);
    }
  });

  it('stays as full when it shrinks', () => {
    for (const name of ['oak', 'spruce', 'grass', 'pine', 'daisy']) {
      const p = leafPicture(name, { size: 128, style: 'real' }), mips = leafMips(p), full = coverage(p);
      expect(mips.map((m) => m.size)).toEqual([128, 64, 32, 16, 8, 4, 2, 1]), expect(mips[0]).toBe(p);
      for (const m of mips) if (m.size >= 16) expect(Math.abs(coverage(m) - full), `${name} at ${m.size}`).toBeLessThan(0.04);
    }
  });

  it('knows no other names', () => {
    expect(() => leafPicture('nothing', { size: 64, style: 'real' })).toThrow(/nothing/);
  });
});
