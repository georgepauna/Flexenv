// What grows low: grass, crops, flowers, water plants and the plants of no world of ours. There are thousands of them in sight, so
// what each costs is agreed, and one is the same plant whatever it is drawn as.
import { describe, expect, it } from 'vitest';
import '../src/flora/ground';
import { GROWERS, SPECIES } from '../src/flora/registry';
import type { Species } from '../src/flora/types';
import { LOOKS, lookOf, type Look } from '../src/look';
import type { Buffers, Mesh } from '../src/mesh/types';
import { LEAF_SHAPES, surfaceInfo } from '../src/surface';
import { alike, heldOff, outlineOf, type Outline } from './support/outline';

const list = (s: string): string[] => s.split(' ');
const BY: Record<Species['layer'], string[]> = {
  grass: list('turf meadowgrass drytuft tussock marram sedge ricegrass wheat barley maize rice'),
  small: list('daisies poppies buttercups bluebells foxglove clover fireweed edelweiss yarrow lupin sunflowers desertbloom cottongrass mushrooms toadstools clubmoss lilypads cabbages glowbuds'),
  under: list('reeds cattails sedgeclump papyrus marramclump kelp seagrass coralfan coralhead coralbranch vines pods coilfern glowcap'),
  trees: list('capstalk bulbtree tendril spiretree crystaltree'),
};
const NAMES = Object.values(BY).flat(), mine = SPECIES.filter((s) => NAMES.includes(s.id)), of = (id: string): Species => mine.find((s) => s.id === id)!;
type Level = 0 | 1 | 2;
const LEVELS: Level[] = [0, 1, 2], VARIANTS = [0, 1, 2, 3, 4];
const mesh = (s: Species, v: number, look: Look, lod: Level): Mesh => GROWERS[s.form].mesh(s, v, { look, lod, shade: false }), plant = (s: Species, v: number) => GROWERS[s.form].plant(s, v);
const parts = (m: Mesh): [string, Buffers][] => m.groups.flatMap((g) => Object.entries(g.parts));
/** Triangles agreed for each level. */
const CROPS = list('wheat barley maize rice cabbages'), CORAL: Record<string, [number, number, number]> = { coralhead: [1500, 80, 15], coralbranch: [900, 240, 15], coralfan: [320, 60, 12], kelp: [450, 60, 12], vines: [500, 90, 12] };
const most = (s: Species): [number, number, number] => CORAL[s.id] ?? (s.layer === 'trees' ? [6000, 1200, 120] : list('pods coilfern glowcap').includes(s.id) ? [2000, 600, 80] : CROPS.includes(s.id) ? [260, 40, 12] : s.layer === 'grass' ? [110, 16, 4] : s.layer === 'small' ? [250, 60, 8] : [300, 60, 12]);

/** Every one of them, once: what is asked of all is asked in one go, for growing them all takes longer than looking at them. */
interface Grown {
  s: Species;
  v: number;
  look: Look;
  lod: Level;
  m: Mesh;
  at: string;
}
const ALL: Grown[] = mine.flatMap((s) => LOOKS.map((l) => lookOf(l.id)).flatMap((look) => LEVELS.flatMap((lod) => VARIANTS.map((v) => ({ s, v, look, lod, m: mesh(s, v, look, lod), at: `${s.id} ${v}, ${look.id}, level ${lod}` })))));
const each = (test: (g: Grown) => string | false | undefined): void => {
  const wrong: string[] = [];
  for (const g of ALL) {
    const w = test(g);
    if (w) wrong.push(`${g.at}: ${w}`);
  }
  expect(wrong.slice(0, 12)).toEqual([]);
};
const reach = (m: Mesh): { low: number; high: number; wide: number } => {
  let low = Infinity, high = -Infinity, wide = 0;
  for (const [, b] of parts(m)) for (let i = 0; i < b.position.length; i += 3) (low = Math.min(low, b.position[i + 1])), (high = Math.max(high, b.position[i + 1])), (wide = Math.max(wide, Math.hypot(b.position[i], b.position[i + 2])));
  return { low, high, wide };
};

describe('the list', () => {
  it('has every one of them on its layer, with a grower, and numbers that hold together', () => {
    expect(mine.map((s) => s.id).sort()).toEqual([...NAMES].sort());
    for (const [layer, ids] of Object.entries(BY)) for (const id of ids) {
      const s = of(id);
      expect(s.layer, id).toBe(layer);
      expect(GROWERS[s.form], id).toBeTruthy();
      for (const [least, greatest] of [s.height, s.warmth, s.rain, s.damp]) expect(least, id).toBeLessThan(greatest);
      expect(LEAF_SHAPES as readonly string[], id).toContain(s.leaf);
      expect(() => surfaceInfo(s.bark), id).not.toThrow();
      expect(s.says.length, id).toBeGreaterThan(20);
    }
  });
  it('knows what stands in water and how deep, and what floats', () => {
    for (const id of list('kelp seagrass coralfan coralhead coralbranch lilypads')) expect(of(id).under, id).toBeDefined();
    expect(of('lilypads').under).toEqual([0.2, 1.5]);
    expect(mine.filter((s) => s.p.floats).map((s) => s.id)).toEqual(['lilypads']);
    // what stands on the bottom is covered where it grows
    for (const s of mine) if (s.under && !s.p.floats) expect(s.under[0], s.id).toBeGreaterThanOrEqual(s.height[1] * 0.8);
  });
});
describe('one of them', () => {
  it('takes up the same whatever was asked for first, and no two are alike', () => {
    for (const s of mine) {
      const before = VARIANTS.map((v) => structuredClone(plant(s, v)));
      for (const v of VARIANTS) {
        expect(plant({ ...s, p: { ...s.p } }, v), s.id).toEqual(before[v]);
        expect(before[v].height).toBeGreaterThanOrEqual(s.height[0]);
        expect(before[v].height).toBeLessThanOrEqual(s.height[1]);
      }
      expect(new Set(before.map((p) => p.height)).size, s.id).toBe(VARIANTS.length);
    }
  });
  it('is drawn the same twice', () => {
    for (const id of list('meadowgrass poppies reeds vines capstalk coralhead')) for (const look of [lookOf('real'), lookOf('toon')]) expect(mesh(of(id), 1, look, 0), id).toEqual(mesh(of(id), 1, look, 0));
  });
  it('stops a body only where it is a trunk or a rock', () => {
    for (const s of mine) expect(plant(s, 1).solids.length > 0, s.id).toBe(s.layer === 'trees' || s.id === 'coralhead');
  });
});
describe('a stalk as thick as a trunk', () => {
  it('stops a body where it is drawn, in the finest look and in the fattest', () => {
    const bad: string[] = [];
    // (a tendril is five arms, each with a post of its own)
    for (const s of mine.filter((s) => s.layer === 'trees' && s.id !== 'tendril')) for (const v of VARIANTS) for (const id of ['real', 'toon'] as const) {
      const { stop, off } = heldOff(plant(s, v), mesh(s, v, lookOf(id), 0));
      if (Math.abs(off) > Math.max(0.07, stop * 0.17)) bad.push(`${s.id} ${v} in ${id}: stopped at ${stop.toFixed(2)}, drawn ${off.toFixed(2)} off that`);
    }
    expect(bad).toEqual([]);
  });
});
describe('its shape, in every look and at every level', () => {
  it('is numbers, and whole', () => {
    each(({ m }) => {
      for (const [name, b] of parts(m)) {
        const n = b.position.length / 3;
        if (!m.paints[name]) return `${name} has no paint`;
        if (b.normal.length !== n * 3 || b.uv?.length !== n * 2 || b.color?.length !== n * 3 || !b.sway) return `${name} is not whole`;
        for (const a of [b.position, b.normal, b.uv, b.color, b.sway]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return `${name} has a number that is none`;
        for (const i of b.index ?? []) if (i >= n) return `${name} points past its end`;
        for (let i = 0; i < b.normal.length; i += 3) if (Math.abs(Math.hypot(b.normal[i], b.normal[i + 1], b.normal[i + 2]) - 1) > 0.01) return `${name} has a normal not of length one`;
        for (let i = 0; i < b.color.length; i++) if (b.color[i] < 0 || b.color[i] > 60) return `${name} has a tint of ${b.color[i]}`;
      }
      return m.triangles <= 0 && 'nothing there';
    });
  });
  it('costs no more than was agreed', () => {
    each(({ s, lod, m }) => m.triangles > most(s)[lod] && `${m.triangles} triangles`);
    // from a step back one paint does for what is not lit from within, or a field is as many calls as it has colours
    each(({ s, lod, m }) => lod > 0 && parts(m).length > (s.id === 'crystaltree' && lod === 1 ? 3 : s.layer === 'trees' || list('pods coilfern glowcap glowbuds').includes(s.id) || (s.id === 'vines' && lod === 1) ? 2 : 1) && `${parts(m).length} parts`);
  });
  it('is as high and as broad as the plant says', () => {
    each(({ s, v, m }) => {
      const p = plant(s, v), r = reach(m), high = r.high / p.height, wide = r.wide / p.crown;
      if (high < 0.88 || high > 1.13) return `${high.toFixed(2)} of its height`;
      return (wide < 0.6 || wide > 1.35) && `${wide.toFixed(2)} of its breadth`;
    });
  });
  it('stands with its foot on the ground', () => {
    each(({ s, v, m }) => {
      const { low } = reach(m), h = plant(s, v).height;
      return (low < -0.09 * h || low > 0.06 * h) && `foot at ${(low / h).toFixed(2)} of its height`;
    });
  });
  it('faces outwards wherever only one side of it is seen', () => {
    each(({ m }) => {
      for (const [name, b] of parts(m)) if (!m.paints[name].both) {
        let bad = 0, all = 0;
        const idx = b.index ?? Array.from({ length: b.position.length / 3 }, (_, i) => i), P = b.position, N = b.normal;
        for (let t = 0; t < idx.length; t += 3) {
          const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [0, 1, 2].map((c) => P[j + c] - P[i + c]), w = [0, 1, 2].map((c) => P[k + c] - P[i + c]);
          const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], size = Math.hypot(f[0], f[1], f[2]);
          if (size < 1e-12) continue;
          all++;
          if ([0, 1, 2].reduce((d, c) => d + f[c] * (N[i + c] + N[j + c] + N[k + c]), 0) / size < -0.15) bad++;
        }
        if (bad > all * 0.01) return `${name}: ${bad} of ${all} triangles the wrong way round`;
      }
      return undefined;
    });
  });
  it('is held at its foot, and moves more the higher up', () => {
    each(({ s, v, m }) => {
      const h = plant(s, v).height;
      let foot = 0, top = 0;
      for (const [, b] of parts(m)) for (let i = 0; i < b.position.length / 3; i++) {
        const y = b.position[i * 3 + 1], w = Math.abs(b.sway![i * 3]);
        if (y < 0.02 * h) foot = Math.max(foot, w);
        else if (y > 0.7 * h) top = Math.max(top, w);
      }
      return (foot > 0.02 * h + 1e-6 && `its foot sways ${foot.toFixed(3)} m`) || (s.p.bend > 0 ? top <= foot && 'nothing at its top sways' : top > 0 && 'it is stiff, and sways');
    });
  });
  it('is painted with pictures and surfaces that there are', () => {
    each(({ look, m }) => {
      for (const [name, p] of Object.entries(m.paints)) {
        if (p.picture && !(LEAF_SHAPES as readonly string[]).includes(p.picture)) return `${name}: no picture "${p.picture}"`;
        if (p.picture && look.leaves !== 'cards' && look.leaves !== 'clumps' && look.grass !== 'tufts') return `${name}: a picture in a look that has none`;
        if (p.surface) surfaceInfo(p.surface);
        if (![p.color, ...(p.turns ?? [])].every((c) => c === null || /^#[0-9a-f]{6}$/.test(c))) return `${name}: a colour that is none`;
      }
      return undefined;
    });
  });
});
describe('a step farther off', () => {
  /** A plant at two levels, in as many places of a picture as a screen has for it where the one gives way to the other. */
  const pair = (id: string, look: Look, far: 1 | 2, season = 1): Outline[][] => [0, 1, 2].flatMap((v) => [0.3, 1.9].map((turn) => {
    const s = of(id), p = plant(s, v), side = Math.max(p.height, p.crown * 2) * 1.1, n = Math.max(6, Math.min(28, Math.round(side / (far === 1 ? 0.018 : 0.058))));
    return [far - 1, far].map((lod) => outlineOf(mesh(s, v, look, lod as Level), side, turn, { n, season }));
  }));
  const cover = (o: Outline): number => o.cover.reduce((a, b) => a + b, 0) / (o.n * o.n), total = (all: Outline[][], i: number): number => all.reduce((a, q) => a + cover(q[i]), 0), hue = (all: Outline[][], i: number): number[] => [0, 1, 2].map((k) => all.reduce((a, q) => a + q[i].color[k] * cover(q[i]), 0) / Math.max(total(all, i), 1e-6));
  const FLOWERS = list('daisies poppies buttercups bluebells foxglove clover fireweed yarrow lupin cottongrass');
  it('a meadow is as thick with flowers, and of one colour, for whoever walks through it, in every season', () => {
    const bad: string[] = [];
    for (const id of FLOWERS) for (const l of LOOKS) for (const far of [1, 2] as const) for (const season of [0, 1, 2, 3]) {
      const all = pair(id, lookOf(l.id), far, season), [a, b] = [total(all, 0), total(all, 1)], at = `${id}, ${l.id}, level ${far - 1} to ${far}, season ${season}`;
      if (!a || !b) { if (a || b) bad.push(`${at}: there at one and gone at the other`); continue; }
      const c = hue(all, 0), d = hue(all, 1), off = Math.max(...c.map((v, k) => Math.abs(d[k] - v) / Math.max(...c)));
      if (b / a < 0.8 || b / a > 1.25) bad.push(`${at}: ${(b / a).toFixed(2)} times the cover`);
      if (off > 0.2) bad.push(`${at}: from ${c.map((v) => v.toFixed(2))} to ${d.map((v) => v.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  });
  it('what stands in the water or on another world covers as much from afar as from a step back, and in one colour', () => {
    const bad: string[] = [];
    for (const id of list('reeds papyrus cattails sedgeclump marramclump seagrass coralfan coilfern tendril')) for (const l of LOOKS) {
      const all = pair(id, lookOf(l.id), 2), more = total(all, 1) / total(all, 0), c = hue(all, 0), d = hue(all, 1), off = Math.max(...c.map((v, k) => Math.abs(d[k] - v) / Math.max(...c)));
      if (more < 0.8 || more > 1.25 || off > 0.2) bad.push(`${id}, ${l.id}: ${more.toFixed(2)} times the cover, from ${c.map((v) => v.toFixed(2))} to ${d.map((v) => v.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  });
  it('corn stays ripe, and is no thicker than makes up for the stalks that are left out there', () => {
    const bad: string[] = [];
    for (const id of list('wheat barley rice')) for (const l of LOOKS) {
      const all = pair(id, lookOf(l.id), 2), more = total(all, 1) / total(all, 0), c = hue(all, 0), d = hue(all, 1);
      if (more < 0.8 || more > 1.7) bad.push(`${id}, ${l.id}: ${more.toFixed(2)} times the cover`);
      // (what is drawn in ink is lighter by as much as its lines take, and the picture read here is the plain one)
      if (l.id !== 'ink' && (d[0] / d[1] < (c[0] / c[1]) * 0.75 || Math.abs(d[1] / c[1] - 1) > 0.2)) bad.push(`${id}, ${l.id}: from ${c.map((v) => v.toFixed(2))} to ${d.map((v) => v.toFixed(2))}`);
    }
    expect(bad).toEqual([]);
  });
  it('has the outline it had, so far as stalks leave one', () => {
    const least: Record<string, number> = { tendril: 0.6, glowcap: 0.56, coilfern: 0.45, reeds: 0.42, papyrus: 0.42 }, bad: string[] = [];
    for (const [id, low] of Object.entries(least)) for (const l of LOOKS) {
      const all = pair(id, lookOf(l.id), 2), k = all.reduce((a, [p, q]) => a + alike(p, q), 0) / all.length;
      if (k < low) bad.push(`${id}, ${l.id}: ${k.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  });
});
describe('grass', () => {
  const none: Look = { ...lookOf('natural'), grass: 'none' };
  it('is not there where a look has none, and a mesh all the same', () => {
    for (const id of BY.grass.slice(0, 7)) for (const lod of LEVELS) {
      const m = mesh(of(id), 0, none, lod);
      expect(m.triangles).toBe(0);
      expect(parts(m)).toEqual([]);
    }
  });
  it('is blades, cards or spikes as the look has it', () => {
    const s = of('turf'), pictured = (grass: Look['grass'], lod: Level): boolean => Object.values(mesh(s, 0, { ...lookOf('natural'), grass }, lod).paints).some((p) => p.picture);
    expect([pictured('blades', 0), pictured('blades', 1), pictured('blades', 2)]).toEqual([false, false, true]);
    expect([pictured('tufts', 0), pictured('spikes', 0), pictured('spikes', 2)]).toEqual([true, false, false]);
  });
  it('is lit as the ground is: its light comes from above', () => {
    for (const id of BY.grass.slice(0, 7)) for (const [, b] of parts(mesh(of(id), 0, lookOf('real'), 0))) {
      let up = 0;
      for (let i = 1; i < b.normal.length; i += 3) up += b.normal[i];
      expect(up / (b.normal.length / 3), id).toBeGreaterThan(0.6);
    }
  });
});
describe('the year', () => {
  it('takes the flowers away in winter and leaves the grass', () => {
    const gone = (id: string, lod: Level): boolean => Object.values(mesh(of(id), 0, lookOf('natural'), lod).paints).some((p) => p.turns && p.turns[3] === null);
    for (const id of list('daisies poppies bluebells foxglove lupin')) for (const lod of LEVELS) expect(gone(id, lod), `${id} ${lod}`).toBe(true);
    for (const id of BY.grass.slice(0, 7)) for (const lod of LEVELS) expect(gone(id, lod), id).toBe(false);
  });
});
