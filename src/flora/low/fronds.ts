// Great leaves that come straight from the ground, or near it: ferns, bracken, arums and bananas.
import type { P3 } from '../../geom';
import type { Look } from '../../look';
import { clamp, lerp, pow, smooth, TAU } from '../../maths';
import { unit, type Sink } from '../../mesh/build';
import { hash, roll2, stream } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { add, arc, between, combAlong, dyed, GOLD, grey, Kit, leafAlong, mass, ratio, STALK, UP, way, whorl, type Along, type Arc, type Bent, type Whorl } from './kit';

const sized = (s: Species, variant: number): Plant => {
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height);
  return { species: s.id, variant, height, trunk: (height * s.girth) / 2, crown: (height * s.spread * r.range(0.92, 1.08)) / 2, clear: height * s.clear, solids: [] };
};
/** Arcs drawn out to stand as high and reach as wide as is said, whatever they are made of. `reach` is taken from arcs that do not change with the look. */
function reachOf(all: Omit<Bent, 'at'>[]): { high: number; wide: number } {
  let high = 0, wide = 0;
  for (const l of all) for (const p of arc({ ...l, at: [0, 0, 0] }, 12).line) (high = Math.max(high, p[1])), (wide = Math.max(wide, Math.sqrt(p[0] * p[0] + p[2] * p[2])));
  return { high, wide };
}
const drawnOut = (a: Arc, kx: number, ky: number): Arc => {
  const line = a.line.map((p): P3 => [p[0] * kx, p[1] * ky, p[2] * kx]), k = Math.sqrt(kx * ky);
  return { line, side: a.side, up: a.up.map((u) => unit([u[0] / kx, u[1] / ky, u[2] / kx])), gone: a.gone.map((g) => g * k) };
};
/** A leaf's outline as a shape: a stalk, then a blade widest at `at` that runs out to a point. */
const bladed = (wide: number, stalk: number, at: number, point = 1) => (t: number): number => (t <= stalk ? wide * 0.03 : wide * (t < at ? pow((t - stalk) / (at - stalk), 0.55) : pow(Math.max(0, 1 - pow((t - at) / (1 - at), 1.7)), 0.8 * point)));

/** A pen draws round every leaflet, and small as those of a fern are, half of it is line: what lies between is the lighter for it. */
const inked = (look: Look): number => (look.surface === 'ink' ? 1.9 : 1);
/** Far off so many of all the leaves it has, one in a few from the youngest to the oldest: where they stood. */
const kept = (lod: number, n: number, few: number) => (_: unknown, i: number): boolean => lod < 2 || Math.floor((i * few) / n) !== Math.floor(((i - 1) * few) / n);
const FERN: Whorl = { rise: [1.42, 0.75], bend: [1, 1.55], long: [0.92, 1], late: 1.35 };
const fern: Grower = {
  plant: sized,
  mesh(s, variant, { look, lod }) {
    const p = sized(s, variant), k = new Kit(s, variant, look, lod), leaves = k.leaves(), reach = reachOf(whorl(1, 24, FERN).map((l) => ({ ...l.bent, veer: 0 }))), n = Math.round(k.by(k.at(14, 11, 11), k.at(6.6, 6, 6))), wide = p.crown * k.by(0.42, k.drawn ? 0.55 : 0.68) * k.at(1, 1.12, 1.5);
    whorl(k.seed, n, FERN).filter(kept(lod, n, 4)).forEach((l) => {
      const a = drawnOut(arc({ ...l.bent, at: add([0, 0, 0], way(l.bent.turn), 0.02) }, k.at(look.facet ? 4 : 5, 3, 2)), p.crown / reach.wide, p.height / reach.high), tone = lerp(1.08, 0.75, l.age) * (0.9 + 0.2 * l.roll) * inked(look);
      const o: Along = { wide: () => wide, fold: () => 0.25, hang: (t) => 0.25 * t, strips: k.at(1, 0, 0), tint: (t) => grey(tone * lerp(0.4, 1, smooth(0, 0.5, t))), moves: (t) => [p.height * 0.09 * t * t, 0.02 * t, l.roll] };
      k.drawn || lod === 2 ? leafAlong(leaves, a, k.drawn ? o : { ...o, wide: bladed(wide, 0, 0.4) }) : combAlong(leaves, a, lod ? 3 : 6, { ...o, wide: bladed(wide, 0.02, 0.38), cut: 0.5 });
    });
    if (!lod) {
      // the young ones, still rolled up
      const young = k.part('croziers', { color: '#a3a34e', varies: '#8c7a3c', kind: 'matte' }), many = k.chunk > 0.7 ? 2 : 3;
      for (let i = 0; i < many; i++) crozier(young, add([0, 0, 0], way(i * GOLD + 0.7), p.crown * 0.05), i * GOLD + 0.7, p.height * lerp(0.35, 0.6, roll2(k.seed, i, 70)), k.by(0.007, 0.03) * p.height, 4, 0, 3);
    }
    return k.mesh(p);
  },
};
/** A leaf still rolled up at its tip like a bishop's staff. */
export function crozier(out: Sink, foot: P3, turn: number, high: number, r: number, turns: number, sway = 0, sides = 4): void {
  const o = way(turn), line: P3[] = [foot, add(add(foot, UP, high * 0.6), o, high * 0.05)];
  for (let q = 0; q <= turns; q++) {
    const d = way(0, 2.4 - q * 1.05), l = high * 0.17 * (1 - q * 0.13);
    line.push(add(add(foot, UP, high * 0.86 + d[1] * l), o, high * 0.2 + d[0] * l));
  }
  out.tube(line, line.map((_, q) => r * lerp(1.1, 0.55, q / (line.length - 1))), sides, (q) => [sway + 0.01 * q, 0, 0.4]);
}

const bracken: Grower = {
  plant: sized,
  mesh(s, variant, { look, lod }) {
    const p = sized(s, variant), k = new Kit(s, variant, look, lod), leaves = k.leaves(), stalks = k.part('bark', { color: '#7d8a45', kind: 'matte' }), n = Math.round(k.by(k.at(6, 5, 5), 4)), long = p.crown * 0.92;
    for (let i = 0; i < n; i++) {
      const r = (q: number) => roll2(k.seed, i, q), turn = (i * TAU) / n + r(1) * 0.8, high = p.height * (i ? lerp(0.6, 0.92, r(2)) : 1), foot = add([0, 0, 0], way(turn + 0.4), p.crown * 0.12), a = arc({ at: foot, turn, rise: 1.5, bend: 1.55, late: 1.9, long: 1 }, 10), top = a.line.reduce((m, q) => Math.max(m, q[1]), 0);
      const reach = Math.max(...a.line.map((q) => Math.sqrt((q[0] - foot[0]) * (q[0] - foot[0]) + (q[2] - foot[2]) * (q[2] - foot[2])))), b: Arc = { ...a, line: a.line.map((q): P3 => [foot[0] + ((q[0] - foot[0]) / reach) * long * 0.88, (q[1] / top) * high, foot[2] + ((q[2] - foot[2]) / reach) * long * 0.88]) }, tone = lerp(0.88, 1.1, r(3)) * lerp(0.8, 1.05, high / p.height) * inked(look), sway = p.height * 0.06, moves = (t: number): P3 => [sway * t, 0.02 * t, r(4)];
      // the stalk stands bare, then opens into a leaf of three: one on, and pairs to its sides, each a small bracken itself
      const from = 4, cutAt = (j: number): Arc => ({ line: b.line.slice(j), side: b.side.slice(j), up: b.up.slice(j), gone: b.gone.slice(j).map((g) => g - b.gone[j]) }), main = cutAt(from), few = k.at(main, { line: [0, 2, 4, 6].map((q) => main.line[q]), side: [0, 2, 4, 6].map((q) => main.side[q]), up: [0, 2, 4, 6].map((q) => main.up[q]), gone: [0, 2, 4, 6].map((q) => main.gone[q]) }, ((at: number[]): Arc => ({ line: at.map((q) => main.line[q]), side: at.map((q) => main.side[q]), up: at.map((q) => main.up[q]), gone: at.map((q) => main.gone[q]) }))(k.drawn ? [0, 5] : [0, 3, 6]));
      if (lod < 2) stalks.tube(lod ? [b.line[0], b.line[5]] : [b.line[0], b.line[3], b.line[7]], (lod ? [1, 0.7] : [1.1, 0.95, 0.4]).map((v) => v * p.height * k.by(0.007, 0.017)), 3, (q) => moves(q / 3), (q) => grey(0.6 + 0.16 * q));
      const put = (c: Arc, wide: number, v: number, teeth: number): void => {
        const o: Along = { wide: () => wide, fold: () => 0.12, hang: (t) => 0.25 * t, strips: k.at(1, 0, 0), tint: (t) => grey(v * lerp(0.62, 1, t)), moves: (t) => moves(0.5 + 0.5 * t) };
        k.drawn || lod ? leafAlong(leaves, c, k.drawn ? o : { ...o, wide: bladed(wide, 0, 0.12) }) : combAlong(leaves, c, teeth, { ...o, wide: bladed(wide, 0, 0.12), cut: 0.5 });
      };
      put(few, long * (lod === 2 ? (k.drawn ? 1.28 : 1) : 0.62), tone, 4);
      if (lod === 2) { const f = leaves.count, w = dyed(b.side[4], p.height * 0.012); for (const [q, v] of [[add(foot, w, 1), 0.6], [add(foot, w, -1), 0.6], [b.line[4], 0.8]] as [P3, number][]) leaves.vertex(q, UP, STALK, grey(v)); leaves.tri(f, f + 1, f + 2); }
      if (lod < 2) for (const [j, w] of (lod ? [[1, 1]] : [[1, 1], [2, 0.74]]) as [number, number][]) for (const side of [-1, 1]) {
        const at = b.line[from + j], out = b.side[from + j], ahead = unit(add(b.line[from + j + 1], b.line[from + j], -1)), d = unit(add(add([0, 0, 0], out, side), ahead, 0.55)), c = arc({ at, turn: 0, rise: 0, bend: 0, long: 1 }, lod ? 1 : k.drawn && j === 1 ? 2 : 1), l = long * 0.55 * w, across = unit(add(ahead, d, -(ahead[0] * d[0] + ahead[1] * d[1] + ahead[2] * d[2])));
        put({ line: c.line.map((_, q) => { const t = q / (c.line.length - 1); return add(add(at, d, l * t), UP, l * (0.06 * t - 0.3 * t * t)); }), side: c.line.map(() => dyed(across, side > 0 ? -1 : 1) as P3), up: c.line.map(() => UP), gone: c.line.map((_, q) => (l * q) / (c.line.length - 1)) }, l * 0.62, tone * 0.92, 3);
      }
    }
    return k.mesh(p);
  },
};

const EAR: Whorl = { rise: [1.42, 0.95], bend: [0.5, 1.1], long: [1, 0.72], late: 1.6 };
const ear: Grower = {
  plant: sized,
  mesh(s, variant, { look, lod }) {
    const p = sized(s, variant), k = new Kit(s, variant, look, lod), leaves = k.leaves(), stalks = k.part('bark', { color: '#7f9a4c', varies: '#6d5a5c', kind: 'matte' }), n = Math.round(k.by(k.at(9, 7, 7), k.at(6, 5, 5))), blade = Math.min(p.crown * 0.95, p.height * 0.62), all = whorl(k.seed, n, EAR), reach = reachOf(whorl(1, 9, EAR).map((l) => ({ ...l.bent, veer: 0 })));
    all.forEach((l) => {
      const a = drawnOut(arc({ ...l.bent, at: add([0, 0, 0], way(l.bent.turn), 0.03) }, 4), (p.crown - blade * 0.7) / reach.wide, (p.height * 0.92) / reach.high), end = a.line[4], tone = lerp(1.05, 0.78, l.age) * (0.92 + 0.16 * l.roll), sway = p.height * 0.05, size = blade * lerp(0.82, 1, l.roll) * k.by(1, 1.12) * k.at(1, 1.04, 1.12);
      if (lod < 2) stalks.tube(lod ? [a.line[0], a.line[2], end] : a.line, (lod ? [1, 0.8, 0.5] : [1.3, 1, 0.85, 0.7, 0.5]).map((v) => v * p.height * k.by(0.013, 0.03)), k.at(4, 3, 3), (q) => [sway * (q / (lod ? 2 : 4)), 0, l.roll], (q) => grey(lerp(0.55, 1, q / (lod ? 2 : 4))));
      else { const f = leaves.count, w = dyed(way(l.bent.turn + 1.57), p.height * 0.016); for (const [q, v] of [[add([0, 0, 0], w, 1), 0.6], [add([0, 0, 0], w, -1), 0.6], [end, 0.8]] as [P3, number][]) leaves.vertex(q, UP, STALK, grey(v), [0, 0, 0]); leaves.tri(f, f + 1, f + 2); }
      // the blade hangs from its stalk's end by a third of the way along it, its tip outward and down
      const turn = l.bent.turn + (l.roll - 0.5) * 0.7, c = arc({ at: add(add(end, way(turn, 0.25 - 0.35 * l.age), -size * 0.26), UP, size * 0.02), turn, rise: 0.25 - 0.35 * l.age, bend: 0.95, late: 1.2, long: size }, k.at(5, 3, 2)), heart = (t: number) => size * 0.86 * (t < 0.24 ? lerp(0.5, 1, Math.sqrt(t / 0.24)) : pow(Math.max(0, 1 - pow((t - 0.24) / 0.76, 1.6)), 0.85));
      leafAlong(leaves, c, { wide: k.drawn ? () => size * 0.92 : heart, fold: (t) => 0.32 - 0.3 * t, strips: k.at(1, 1, 0), tint: (t, off) => grey(tone * lerp(0.82, 1, off) * lerp(0.85, 1.04, t)), moves: (t) => [sway, 0.03 * t, l.roll] });
    });
    return k.mesh(p);
  },
};

const BANANA: Whorl = { rise: [1.42, 0.45], bend: [0.75, 1.75], long: [0.9, 1], late: 1.5 };
const banana: Grower = {
  plant: sized,
  mesh(s, variant, { look, lod }) {
    const p = sized(s, variant), k = new Kit(s, variant, look, lod), leaves = k.leaves(), bark = k.part('bark', { color: '#8d8f55', varies: '#7a6a48', kind: 'matte' }), reach = reachOf(whorl(1, 16, BANANA).map((l) => ({ ...l.bent, veer: 0 })));
    // the plant, and its children round its foot
    const kids = k.at(2, 1, 0);
    for (let q = 0; q <= kids; q++) {
      const own = q ? lerp(0.42, 0.66, roll2(k.seed, q, 1)) : 1, turn0 = q * 2.5 + roll2(k.seed, 0, 2) * TAU, foot: P3 = q ? add([0, 0, 0], way(turn0), p.crown * 0.3) : [0, 0, 0], leaf = (p.crown * (q ? 0.66 : 1)) / reach.wide, top = p.height * own - leaf * reach.high * 1.02, heart = add(add(foot, UP, Math.max(top, p.height * own * 0.3)), way(turn0), q ? p.crown * 0.05 : 0), r = p.trunk * (q ? 0.65 : 1) * k.by(1, 1.5), sway = p.height * 0.03, tall = (p.height * own - heart[1]) / (leaf * reach.high);
      const n = Math.round(q ? k.at(k.by(5, 3), 3, 0) : k.at(k.by(10, 7), k.by(8, 6), 7)), wide = leaf * s.p.wide * k.by(1, k.drawn ? 1.1 : 1.05) * k.at(1, 1.05, 1.15);
      bark.tube(lod ? [foot, heart] : [foot, between(foot, heart, 0.15), between(foot, heart, 0.6), heart, add(heart, UP, leaf * 0.12)], (lod ? [1.2, 0.75] : [1.35, 1.1, 0.95, 0.8, 0.3]).map((v) => v * r), k.at(look.facet ? 6 : 8, 4, 3), (i) => [sway * (i / 4), 0, 0.2], (i) => (lod ? grey(0.8) : [[0.6, 0.55, 0.45], [0.85, 0.8, 0.7], [1, 1, 0.95], [0.95, 1.05, 0.8], [0.8, 1, 0.6]][i] as P3));
      whorl(k.seed + q * 77, n, BANANA).forEach((l) => {
        const a0 = arc({ ...l.bent, long: l.bent.long * leaf, at: [0, 0, 0] }, k.at(look.facet ? 5 : 7, 4, 2)), a: Arc = { ...a0, line: a0.line.map((v): P3 => add([v[0], v[1] > 0 ? v[1] * tall : v[1], v[2]], heart)) }, tone = lerp(1.1, 0.74, l.age) * (0.92 + 0.16 * l.roll);
        const o: Along = { wide: () => wide, fold: (t) => lerp(0.55, -0.1, t) * (1 - 0.6 * l.age), hang: (t) => 0.55 * l.age * t, strips: k.at(k.drawn && !q ? 2 : 1, 1, 0), tint: (t, off) => grey(tone * lerp(0.55, 1, smooth(0, 0.4, t)) * lerp(0.95, 1.02, off)), moves: (t) => [sway + leaf * 0.09 * t * t, leaf * 0.02 * t, l.roll] };
        if (k.drawn) leafAlong(leaves, a, o);
        else if (lod === 2) leafAlong(leaves, a, { ...o, wide: bladed(wide, 0, 0.45) });
        else combAlong(leaves, a, lod ? 3 : 5, { ...o, wide: bladed(wide, 0.1, 0.45, 0.8), cut: 0.24 });
      });
      if (q || lod === 2) continue;
      if (!lod) {
        const dead = k.part('skirt', { color: '#94744a', varies: '#7a5c38', kind: 'leaf', both: true, ...(k.drawn ? { picture: s.leaf } : {}) });
        for (let i = 0; i < k.by(3, 1.6); i++) {
          const a = arc({ at: add(add(heart, UP, -leaf * 0.03), way(i * GOLD + 2), r * 0.6), turn: i * GOLD + 2, rise: -0.35, bend: 1.05, late: 0.4, long: Math.min(leaf * 0.7, heart[1] * 0.85) }, 4), o: Along = { wide: () => wide * 0.6, hang: () => 0.75, tint: (t) => grey(lerp(0.7, 1, t)), moves: (t) => [sway, 0.03 * t, 0.7] };
          k.drawn ? leafAlong(dead, a, o) : combAlong(dead, a, 4, { ...o, wide: bladed(wide * 0.6, 0.05, 0.5), cut: 0.35 });
        }
      }
      if (variant % 2 === 0) bunch(k, heart, turn0 + 1.2, leaf, r, sway);
    }
    return k.mesh(p);
  },
};
/** A stalk that bends over with hands of fruit round it, and the great dark bud at its end. */
function bunch(k: Kit, heart: P3, turn: number, leaf: number, r: number, sway: number): void {
  const fruit = k.part('fruit', { color: '#a9b03c', varies: '#d9b83a', kind: 'matte' }), a = arc({ at: heart, turn, rise: 0.75, bend: 2.3, late: 0.9, long: leaf * 0.42 }, 8), size = leaf * k.by(0.075, 0.095), on = ratio('#6d2f4a', '#a9b03c');
  fruit.moves = [sway, 0.02, 0.3];
  fruit.tint = ratio('#7d8f3e', '#a9b03c'), fruit.tube([a.line[0], a.line[3], a.line[6], a.line[8]], [r * 0.24, r * 0.2, r * 0.16, r * 0.12], 4);
  const hands = k.at(k.chunk > 0.7 ? 3 : 4, 2, 0), each = k.at(k.chunk > 0.7 ? 5 : 7, 4, 0);
  for (let h = 0; h < hands; h++) {
    const at = a.line[8 - Math.round(h * (4 / hands)) - 1];
    for (let i = 0; i < each; i++) {
      const o = way((i / each) * TAU + h * 0.5), p0 = add(at, o, r * 0.1), p1 = add(add(at, o, size * 0.62), UP, size * 0.12), p2 = add(add(at, o, size * 0.85), UP, size * 0.85);
      fruit.tint = grey(lerp(0.75, 1.1, (h + 1) / hands)), fruit.tube([p0, p1, p2], [size * 0.16, size * 0.24, 0], 3);
    }
  }
  mass(fruit, add(a.line[8], UP, -size * 0.7), [size * 0.42, 0, 0], [0, size * 0.85, 0], [0, 0, size * 0.42], k.lod || k.look.facet ? 0 : 1, { lump: (w) => 1 - 0.25 * clamp(-w[1]), tint: () => on });
}
registerGrower('fern', fern);
registerGrower('bracken', bracken);
registerGrower('ear', ear);
registerGrower('banana', banana);
