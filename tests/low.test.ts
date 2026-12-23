// Palms, shrubs, great leaves, succulents, canes and dead wood: every one of them, in every look, at every level.
import { describe, expect, it } from 'vitest';
import { LOOKS, plantMesh, plantOf, speciesOf, SPECIES, SURFACE_IDS, VARIANTS, type Mesh, type Plant, type Species } from '../src';
import { DRESS } from '../src/flora/low/species';
import { LEAF_SHAPES } from '../src/surface';
import { linearOf } from '../src/flora/trees/wood';
import { STALK } from '../src/flora/trees/crown';
import { alike, heldOff, outlineOf, spans } from './support/outline';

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
  it('stop it where their trunk is drawn, in the finest look and in the fattest', () => {
    const bad: string[] = [];
    for (const id of ['palm', 'datepalm', 'treefern', 'cycad', 'horsetail', 'saguaro', 'joshua', 'stump', 'barrelcactus', 'termites']) for (let v = 0; v < VARIANTS; v++) for (const l of LOOKS) if (l.id === 'real' || l.id === 'toon') {
      const { stop, off } = heldOff(plantOf(id, v), plantMesh(id, v, { look: l }), id === 'saguaro' || id === 'barrelcactus' ? ['leaves'] : undefined);
      if (Math.abs(off) > Math.max(0.07, stop * 0.12)) bad.push(`${id} ${v} in ${l.id}: stopped at ${stop.toFixed(2)}, drawn ${off.toFixed(2)} off that`);
    }
    expect(bad).toEqual([]);
  });
  it('are whole, within their budget, and one part from level 1 up', () => {
    each(ALL, (s, _, m, name, lod) => {
      const seen = look(m), parts = m.groups.flatMap((g) => Object.keys(g.parts));
      expect(seen.finite && seen.inRange, name).toBe(true);
      expect(m.triangles, name).toBeGreaterThan(8);
      expect(m.triangles, name).toBeLessThanOrEqual(most(s.id)[lod]);
      expect(m.lod, name).toBe(lod);
      expect(Object.keys(m.paints).sort(), name).toEqual([...parts].sort());
      // (but for a bush that is bare in winter: a step back its wood is still there without its leaves)
      const bare = lod === 1 && !!m.paints.leaves?.turns?.includes(null);
      if (lod) expect(parts.length, name).toBeLessThanOrEqual(bare ? 3 : 1), bare && expect(parts, name).toContain('bark');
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
  it('stand on their stems where leaves are shapes, as high off the ground from near as from a little farther', () => {
    const lowest = (m: Mesh, part: string): number => ((p) => p?.position.reduce((a, y, i) => (i % 3 === 1 ? Math.min(a, y) : a), Infinity) ?? Infinity)(m.groups[0].parts[part]);
    for (const { id, form } of SPECIES) if (form === 'shrub') for (const l of LOOKS.filter((k) => k.id === 'toon' || k.id === 'lowpoly')) for (let v = 0; v < 3; v++) {
      const [near, far] = ([0, 1] as const).map((lod) => plantMesh(id, v, { look: l, lod })), high = plantOf(id, v).height;
      for (const m of [near, far]) if (Math.min(lowest(m, 'leaves')) > high * 0.1) expect(lowest(m, 'bark'), `${id} ${v}, ${l.id}`).toBeLessThan(high * 0.05);
      // (from a little farther the wood of many is one with their leaves)
      if (lowest(near, 'bark') < 1 && lowest(far, 'bark') < 1) expect(Math.abs(lowest(near, 'leaves') - lowest(far, 'leaves')), `${id} ${v}, ${l.id}`).toBeLessThan(Math.max(0.05, high * 0.1));
    }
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
      // (bare a step back as it is near by, in every look: a level that kept its leaves stood green among bare ones sixteen metres off)
      for (const l of LOOKS) for (const lod of [0, 1] as const) { const m = plantMesh(id, 0, { look: l, lod }); expect(m.paints.leaves.turns![3], `${id}, ${l.id}, level ${lod}`).toBeNull(), expect(m.groups[0].parts.bark, `${id}, ${l.id}, level ${lod}`).toBeDefined(); }
      // (one paint holds the twigs too: a bare bush far off is a haze of them and not nothing, and as brown as they are)
      const far = leaves(id, 2).turns!, green = (hex: string): number => { const [r, g] = linearOf(hex); return g / r; };
      expect(far.every((c) => c), id).toBe(true);
      // (a paint may be raised and its tints darkened by as much: what is told is by how much greener summer is than winter)
      const by = green(far[1]!) / green(far[3]!), said = green(speciesOf(id).leaves[1]!) / green(DRESS[id].bark);
      if (!DRESS[id].flower) expect(by / said, id).toBeGreaterThan(0.85);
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
  const drawn = SHRUBS.filter((id) => DRESS[id] && id !== 'hedgebush'), look = (id: string) => LOOKS.find((l) => l.id === id)!;
  it('keeps the colour of its own wood all the year, for that lies at the plain spot of the leaves and does not turn', () => {
    // (in every look: where leaves are shapes and have no picture, wood that turned with them was too dark, or violet in May)
    for (const id of drawn) for (const l of LOOKS) {
      const m = plantMesh(id, 0, { look: l, lod: 1 });
      if (m.groups[0].parts.bark) { expect(m.paints.leaves.turns, `${id}, ${l.id}`).toContain(null), expect(m.paints.bark.turns).toBeUndefined(); continue; }
      const wood = linearOf(DRESS[id].bark), { uv, color } = m.groups[0].parts.leaves, paint = linearOf(m.paints.leaves.color), at: number[] = [];
      for (let i = 0; i < uv!.length / 2; i++) if (Math.hypot(uv![i * 2] - STALK[0], uv![i * 2 + 1] - STALK[1]) < 1e-4) at.push(i);
      // (its stems come first of what lies there)
      if (l.leaves === 'cards' || l.leaves === 'clumps' || DRESS[id].bare) expect(at.length, `${id}, ${l.id}`).toBeGreaterThan(3);
      if (!at.length) continue;
      const [r, g, b] = [0, 1, 2].map((k) => color[at[0] * 3 + k] * paint[k]), [R, G, B] = wood;
      expect(Math.abs(r / g / (R / G) - 1), `${id}, ${l.id}`).toBeLessThan(0.05);
      expect(Math.abs(b / g / (B / G) - 1), `${id}, ${l.id}`).toBeLessThan(0.05);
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
  it('is two or three clear masses where leaves are shapes, as it is near by, and not one lump', () => {
    const bad: string[] = [];
    for (const id of ['hazel', 'hawthorn', 'elder', 'gorse', 'sage', 'heather', 'bilberry', 'dwarfbirch', 'oleander', 'creosote', 'thornbush', 'seagrape', 'bramble', 'juniper']) for (const l of ['toon', 'lowpoly']) {
      const p = plantOf(id, 0), side = Math.max(p.height * 1.1, p.crown * 2.3), like = [0.3, 1.9].reduce((a, turn) => a + alike(...(([1, 2] as const).map((lod) => outlineOf(plantMesh(id, 0, { look: look(l), lod }), side, turn)) as [ReturnType<typeof outlineOf>, ReturnType<typeof outlineOf>])) / 2, 0);
      // (what hangs together by its corners is one mass)
      const { position, index } = plantMesh(id, 0, { look: look(l), lod: 2 }).groups[0].parts.leaves, of = new Map<string, string>(), root = (q: string): string => { while (of.get(q) !== q) q = of.get(q)!; return q; }, n = index?.length ?? position.length / 3, at = (t: number): string => { const i = (index ? index[t] : t) * 3; return [0, 1, 2].map((k) => position[i + k].toFixed(4)).join(); };
      for (let t = 0; t < n; t += 3) for (const q of [at(t), at(t + 1), at(t + 2)]) of.has(q) || of.set(q, q), of.set(root(q), root(at(t)));
      const size = new Map<string, number>();
      for (let t = 0; t < n; t += 3) size.set(root(at(t)), (size.get(root(at(t))) ?? 0) + 1);
      const masses = [...size.values()].filter((v) => v > 6).length;
      if (masses < 2 || masses > 3 || like < 0.58) bad.push(`${id}, ${l}: ${masses} masses, ${like.toFixed(2)} the outline it had`);
    }
    expect(bad).toEqual([]);
  });
});
describe('a low plant from farther off', () => {
  it('has the outline it had a step back, in every look', () => {
    // (canes and fronds that few triangles are left for come a little short)
    const least: Record<string, number> = { bamboo: 0.52, bracken: 0.55, thornbush: 0.58, joshua: 0.58, horsetail: 0.58, creosote: 0.6, elephantear: 0.6, fern: 0.6 }, bad: string[] = [];
    for (const [id, low] of Object.entries(least)) for (const l of LOOKS) {
      let like = 0, a = 0, b = 0;
      for (const v of [0, 1, 2]) for (const turn of [0.3, 1.9]) {
        const p = plantOf(id, v), [q, r] = ([1, 2] as const).map((lod) => outlineOf(plantMesh(id, v, { look: l, lod }), Math.max(p.height, p.crown * 2) * 1.1, turn));
        (like += alike(q, r) / 6), (a += q.cover.reduce((x, y) => x + y, 0)), (b += r.cover.reduce((x, y) => x + y, 0));
      }
      if (like < low || b / a < 0.75 || b / a > 1.33) bad.push(`${id}, ${l.id}: ${like.toFixed(2)}, ${(b / a).toFixed(2)} times the cover`);
    }
    expect(bad).toEqual([]);
  });
});
describe('a juniper', () => {
  it('grows another way in every plant: it stands, leans or lies out, and none is clipped', () => {
    const wide = Array.from({ length: VARIANTS }, (_, v) => { const p = plantOf('juniper', v); return (p.crown * 2) / p.height; }).sort((a, b) => a - b);
    expect(wide[0]).toBeLessThan(0.8);
    expect(wide.filter((w) => w > 1).length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < wide.length; i++) expect(wide[i] / wide[i - 1]).toBeGreaterThan(1.05);
    // how unlike its two sides are, seen from in front: a flame that somebody shears is the same on both
    for (let v = 0; v < VARIANTS; v++) for (const id of ['real', 'toon']) {
      const p = plantOf('juniper', v), l = LOOKS.find((x) => x.id === id)!, odd = Math.max(...[0.3, 1.9].map((turn) => { const o = outlineOf(plantMesh('juniper', v, { look: l }), Math.max(p.height, p.crown * 2) * 1.1, turn), back = { ...o, cover: o.cover.map((_, i) => o.cover[Math.floor(i / o.n) * o.n + (o.n - 1 - (i % o.n))]) }; return 1 - alike(o, back); }));
      expect(odd, `${v}, ${id}`).toBeGreaterThan(0.3);
    }
  });
});
