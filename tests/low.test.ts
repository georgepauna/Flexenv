// Palms, shrubs, great leaves, succulents, canes and dead wood: every one of them, in every look, at every level.
import { describe, expect, it } from 'vitest';
import { LOOKS, plantMesh, plantOf, speciesOf, SPECIES, SURFACE_IDS, VARIANTS, type Mesh, type Plant, type Species } from '../src';
import { DRESS } from '../src/flora/low/species';
import { LEAF_SHAPES } from '../src/surface';
import { linearOf } from '../src/flora/trees/wood';
import { STALK } from '../src/flora/trees/crown';
import { alike, outlineOf, spans } from './support/outline';

const TREES = ['palm', 'datepalm', 'treefern', 'cycad', 'horsetail', 'bamboo', 'saguaro', 'joshua'];
const SHRUBS = ['hazel', 'hawthorn', 'elder', 'holly', 'juniper', 'gorse', 'broom', 'sage', 'heather', 'bilberry', 'dwarfbirch', 'dwarfwillow', 'lavender', 'oleander', 'creosote', 'thornbush', 'tumbleweed', 'seagrape', 'bramble', 'hedgebush'];
const FLESHY = ['banana', 'elephantear', 'fern', 'bracken', 'cycadlow', 'yucca', 'agave', 'aloe', 'pricklypear', 'barrelcactus'];
const LYING = ['log', 'stump', 'driftwood', 'termites'];
const ALL = [...TREES, ...SHRUBS, ...FLESHY, ...LYING];
/** Triangles at most, by level. */
const most = (id: string): readonly number[] => (TREES.includes(id) ? [3000, 700, 80] : id === 'fern' || id === 'bracken' ? [400, 120, 16] : ['agave', 'aloe', 'yucca', 'pricklypear', 'barrelcactus'].includes(id) ? [1200, 300, 40] : [1500, 350, 40]);
const LODS = [0, 1, 2] as const;

interface Seen {
  finite: boolean;
  inRange: boolean;
  low: number;
  high: number;
  wide: number;
  /** The share of its triangles that face away from their own normals. */
  astray: number;
  /** The most that anything at the ground moves in the wind, and the most that anything does. */
  slides: number;
  sways: number;
  dark: number;
  bright: number;
}
function look(m: Mesh): Seen {
  const s: Seen = { finite: true, inRange: true, low: Infinity, high: -Infinity, wide: 0, astray: 0, slides: 0, sways: 0, dark: Infinity, bright: 0 };
  let triangles = 0, away = 0;
  for (const g of m.groups) for (const b of Object.values(g.parts)) {
    const { position: p, normal: n, color: c, uv, sway, index } = b, count = p.length / 3;
    for (const a of [p, n, c, uv!, sway!]) for (const v of a) if (!Number.isFinite(v)) s.finite = false;
    for (let i = 0; i < count; i++) {
      (s.low = Math.min(s.low, p[i * 3 + 1])), (s.high = Math.max(s.high, p[i * 3 + 1])), (s.wide = Math.max(s.wide, Math.hypot(p[i * 3], p[i * 3 + 2])));
      (s.sways = Math.max(s.sways, sway![i * 3])), (s.dark = Math.min(s.dark, c[i * 3], c[i * 3 + 1], c[i * 3 + 2])), (s.bright = Math.max(s.bright, c[i * 3], c[i * 3 + 1], c[i * 3 + 2]));
      if (p[i * 3 + 1] <= 0) s.slides = Math.max(s.slides, Math.abs(sway![i * 3]), Math.abs(sway![i * 3 + 1]));
      if (Math.abs(Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) - 1) > 1e-3) s.finite = false;
    }
    const at = (t: number): number => (index ? index[t] : t), corners = index ? index.length : count;
    for (let t = 0; t < corners; t += 3) {
      const [i, j, k] = [at(t), at(t + 1), at(t + 2)];
      if (Math.max(i, j, k) >= count) { s.inRange = false; continue; }
      const u = [0, 1, 2].map((e) => p[j * 3 + e] - p[i * 3 + e]), v = [0, 1, 2].map((e) => p[k * 3 + e] - p[i * 3 + e]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(f[0], f[1], f[2]);
      if (l < 1e-9) continue;
      const lit = [0, 1, 2].reduce((d, e) => d + (f[e] * (n[i * 3 + e] + n[j * 3 + e] + n[k * 3 + e])) / l, 0);
      triangles++, lit < -0.02 && away++;
    }
  }
  s.astray = away / Math.max(1, triangles);
  return s;
}
const each = (ids: readonly string[], f: (s: Species, p: Plant, m: Mesh, name: string, lod: 0 | 1 | 2) => void, variants: readonly number[] = [0, 3]): void => {
  for (const id of ids) for (const variant of variants) for (const l of LOOKS) for (const lod of LODS) f(speciesOf(id), plantOf(id, variant), plantMesh(id, variant, { look: l, lod }), `${id} ${variant}, ${l.id}, level ${lod}`, lod);
};

describe('the low plants', () => {
  it('are all there, each with a grower, a place to live and a word of its own', () => {
    for (const id of ALL) {
      const s = SPECIES.find((x) => x.id === id)!;
      expect(s, id).toBeDefined();
      expect(s.layer, id).toBe(TREES.includes(id) ? 'trees' : 'under');
      for (const [a, b] of [s.height, s.warmth, s.rain, s.damp]) expect(a, id).toBeLessThan(b);
      expect(s.label.length > 2 && s.says.length > 20 && s.says.endsWith('.'), id).toBe(true);
      expect(LEAF_SHAPES as readonly string[], id).toContain(s.leaf);
      expect(SURFACE_IDS, id).toContain(s.bark);
      for (const c of s.leaves) if (c) expect(c, id).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(ALL.map((id) => speciesOf(id).says)).size).toBe(ALL.length);
  });
  it('take up what they are said to, whatever is asked for first', () => {
    for (const id of ALL) {
      const s = speciesOf(id), sizes = new Set<number>();
      for (let v = 0; v < VARIANTS; v++) {
        const before = JSON.stringify(plantOf(id, v));
        for (const l of LOOKS) plantMesh(id, v, { look: l, lod: 1 });
        const p = plantOf(id, v);
        expect(JSON.stringify(p), id).toBe(before);
        // (a yucca that does not flower this year is as high as its leaves)
        expect(p.height, id).toBeGreaterThanOrEqual(s.height[0] * (id === 'yucca' ? 0.3 : 1));
        expect(p.height, id).toBeLessThanOrEqual(s.height[1]);
        expect(p.trunk > 0 && p.crown > 0 && p.clear >= 0 && p.clear < p.height, id).toBe(true);
        sizes.add(p.height);
      }
      expect(sizes.size, id).toBe(VARIANTS);
    }
  });
  it('stop a body where wood or stone does, and nowhere else', () => {
    for (const id of ALL) for (let v = 0; v < VARIANTS; v++) {
      const p = plantOf(id, v), kinds = new Set(p.solids.map((s) => s.shape));
      if (['palm', 'datepalm', 'treefern', 'cycad', 'bamboo', 'saguaro', 'joshua', 'stump', 'termites'].includes(id)) expect([...kinds], id).toEqual(['cylinder']);
      if (['fern', 'bracken', 'hazel', 'heather', 'gorse', 'lavender'].includes(id)) expect(p.solids, id).toEqual([]);
      if (id === 'hedgebush') expect([...kinds]).toEqual(['box']);
      if (id === 'log') {
        // one can walk along it: a row of boxes no higher than it is, end to end
        expect([...kinds]).toEqual(['box']);
        expect(p.solids.length).toBeGreaterThan(2);
      }
      for (const s of p.solids) {
        if (s.shape !== 'box' && s.shape !== 'cylinder') throw new Error(`${id} stops a body with a ${s.shape}`);
        expect(s.at[1] + (s.shape === 'box' ? s.size[1] : s.height), id).toBeLessThanOrEqual(p.height * 1.001);
        expect(s.at[1], id).toBeGreaterThanOrEqual(-0.1);
      }
    }
  });
  it('are whole, within their budget, and one part from level 1 up', () => {
    each(ALL, (s, _, m, name, lod) => {
      const seen = look(m), parts = m.groups.flatMap((g) => Object.keys(g.parts));
      expect(seen.finite && seen.inRange, name).toBe(true);
      expect(m.triangles, name).toBeGreaterThan(8);
      expect(m.triangles, name).toBeLessThanOrEqual(most(s.id)[lod]);
      expect(m.lod, name).toBe(lod);
      expect(Object.keys(m.paints).sort(), name).toEqual([...parts].sort());
      if (lod) expect(parts.length, name).toBe(1);
      // a tint darkens its paint, or lights it a little: one far above 1 would be lost in a byte
      expect(seen.dark, name).toBeGreaterThanOrEqual(0);
      expect(seen.bright, name).toBeLessThan(1.8);
    });
  });
  it('face outward, stand on the ground and do not slide over it', () => {
    each(ALL, (_, p, m, name) => {
      const seen = look(m);
      expect(seen.astray, name).toBeLessThan(0.02);
      expect(seen.low, name).toBeGreaterThan(-0.12);
      expect(seen.low, name).toBeLessThan(Math.max(0.03, p.height * 0.03));
      expect(seen.slides, name).toBeLessThan(1e-6);
      expect(seen.sways, name).toBeLessThan(p.height * 0.2);
    });
  });
  it('are as high and as wide in one look and level as in another', () => {
    each(ALL.filter((id) => id !== 'hedgebush'), (s, p, m, name) => {
      // (a shrub is cards, from afar as large as its boughs, whose pictures leave the corners empty: it is measured by what is seen of them, at every level alike)
      const { high, wide } = s.form === 'shrub' ? spans(m) : look(m);
      expect(high / p.height, name).toBeGreaterThan(0.93);
      expect(high / p.height, name).toBeLessThan(1.07);
      expect(wide / p.crown, name).toBeGreaterThan(0.85);
      expect(wide / p.crown, name).toBeLessThan(1.12);
    });
  });
  it('make the same shape each time', () => {
    for (const id of ALL) {
      const a = plantMesh(id, 2, { look: LOOKS[1] }), b = plantMesh(id, 2, { look: LOOKS[1] });
      expect(JSON.stringify(a.paints), id).toBe(JSON.stringify(b.paints));
      for (const [k, part] of Object.entries(a.groups[0].parts)) expect(Buffer.compare(Buffer.from(part.position.buffer), Buffer.from(b.groups[0].parts[k].position.buffer)), id).toBe(0);
    }
  });
  it('wear pictures and surfaces that there are, and pictures only where leaves are drawn', () => {
    each(ALL, (_, __, m, name) => {
      for (const paint of Object.values(m.paints)) {
        if (paint.picture) expect(LEAF_SHAPES as readonly string[], name).toContain(paint.picture);
        if (paint.surface) expect(SURFACE_IDS, name).toContain(paint.surface);
        if (paint.picture) expect(name, name).not.toMatch(/toon|lowpoly/);
      }
    }, [0]);
  });
});

describe('through the year', () => {
  const leaves = (id: string, lod: 0 | 1 | 2) => plantMesh(id, 1, { look: LOOKS[1], lod }).paints.leaves;
  it('turn with the seasons near by and far off, or do not', () => {
    for (const id of ['hazel', 'hawthorn', 'elder', 'bilberry', 'dwarfbirch', 'dwarfwillow']) {
      expect(leaves(id, 0).turns![3], id).toBeNull();
      // (one paint holds the twigs too: a bare bush far off is a haze of them and not nothing)
      for (const lod of [1, 2] as const) expect(leaves(id, lod).turns!.every((c) => c), id).toBe(true);
    }
    for (const id of ['datepalm', 'elephantear', 'banana']) expect(leaves(id, 0).turns, id).toBeUndefined();
    const red = (hex: string): number => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(3, 5), 16);
    for (const lod of LODS) {
      expect(red(leaves('bracken', lod).turns![2]!), 'russet bracken').toBeGreaterThan(40);
      expect(red(leaves('bracken', lod).turns![1]!), 'green bracken').toBeLessThan(0);
    }
    // a heath in August is more purple than green, from any distance
    const heath = leaves('heather', 2).turns!;
    expect(red(heath[1]!)).toBeGreaterThan(30);
    expect(red(heath[0]!)).toBeLessThan(25);
  });
  it('gives every shrub a bark, and flowers only in pictures that there are', () => {
    for (const id of SHRUBS.filter((x) => x !== 'tumbleweed')) expect(DRESS[id], id).toBeDefined();
    for (const [id, d] of Object.entries(DRESS)) {
      expect(ALL, id).toContain(id);
      if (d.flower?.picture) expect(LEAF_SHAPES as readonly string[], id).toContain(d.flower.picture);
    }
  });
});

describe('a shrub from farther off', () => {
  /** What the vertices of a part that `mine` picks out look like in a season, as light. */
  const colours = (m: Mesh, season: number, mine: (tint: number[], uv: number[]) => boolean): number[][] => {
    const b = m.groups[0].parts.leaves, paint = m.paints.leaves, own = linearOf(paint.turns?.[season] ?? paint.color), out: number[][] = [];
    for (let i = 0; i < b.position.length / 3; i++) {
      const tint = [...b.color.slice(i * 3, i * 3 + 3)];
      if (mine(tint, [b.uv[i * 2], b.uv[i * 2 + 1]])) out.push(tint.map((v, k) => v * own[k]));
    }
    return out;
  };
  const drawn = SHRUBS.filter((id) => DRESS[id] && id !== 'hedgebush'), look = (id: string) => LOOKS.find((l) => l.id === id)!;
  it('keeps the colour of its own wood, where that lies at the plain spot of the leaves and does not turn', () => {
    for (const id of drawn) for (const l of ['natural', 'ink']) {
      const wood = linearOf(DRESS[id].bark), seen = colours(plantMesh(id, 0, { look: look(l), lod: 1 }), 1, (_, uv) => Math.hypot(uv[0] - STALK[0], uv[1] - STALK[1]) < 1e-4);
      // (its stems come first of what lies there)
      expect(seen.length, id).toBeGreaterThan(3);
      const [r, g, b] = seen[0], [R, G, B] = wood;
      expect(Math.abs(r / g / (R / G) - 1), `${id}, ${l}`).toBeLessThan(0.05);
      expect(Math.abs(b / g / (B / G) - 1), `${id}, ${l}`).toBeLessThan(0.05);
    }
  });
  it('has no violet wood in any season, where wood turns with the leaves', () => {
    for (const id of ['hazel', 'hawthorn', 'thornbush', 'dwarfbirch', 'elder']) for (const l of ['toon', 'lowpoly']) for (const season of [0, 1, 2, 3]) {
      const m = plantMesh(id, 0, { look: look(l), lod: 1 }), grey = (t: number[]): boolean => Math.max(...t) - Math.min(...t) < 0.02 * Math.max(...t);
      // (leaves have no tint but light and shade; and what is as dark as a shadow has no colour)
      const seen = colours(m, season, (t) => !grey(t)).filter((c) => c[1] > 0.004 || c[2] > 0.004);
      for (const [, g, b] of seen) expect(b, `${id}, ${l}, season ${season}`).toBeLessThan(g * 1.12);
    }
  });
  it('has the same outline from afar as from a step back, and a hedge is still of leaves', () => {
    const all: string[] = [];
    for (const id of SHRUBS.filter((x) => x !== 'tumbleweed')) {
      const p = plantOf(id, 0), side = Math.max(p.height * 1.1, p.crown * 2.3), k = Math.min(...[0.3, 1.9].map((turn) => { const [a, b] = ([1, 2] as const).map((lod) => outlineOf(plantMesh(id, 0, { look: look('natural'), lod }), side, turn)); return alike(a, b); }));
      if (k < 0.58) all.push(`${id}: ${k.toFixed(2)}`);
    }
    expect(all).toEqual([]);
    const hedge = plantMesh('hedgebush', 0, { look: look('natural'), lod: 2 });
    expect(hedge.paints.leaves.picture).toBeDefined();
  });
});
