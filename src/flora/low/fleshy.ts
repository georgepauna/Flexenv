// Plants of dry country that keep their water in themselves: cacti, agaves, aloes, yuccas and the Joshua tree.
import type { P3, Solid } from '../../geom';
import { clamp, cos, lerp, pow, sin, smooth, TAU } from '../../maths';
import { ball, cross, unit, type Sink } from '../../mesh/build';
import { hash, roll2, stream } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { about, add, apart, arc, between, button, MET, dot, dyed, GOLD, grey, hoop, Kit, mass, postOf, ratio, skin, sliver, square, stout, UP, way, whorl, type Arc, type Whorl } from './kit';

// ---- ribbed columns --------------------------------------------------------------------------------------
/** A ribbed column along a line with a round end: two points to a rib, the crest light with its spines and the groove dark. */
function ribbed(out: Sink, line: P3[], r: (t: number) => number, ribs: number, rows: number, deep: number, tint: P3, moves: (p: P3) => P3): void {
  const n = line.length - 1, on = (t: number): P3 => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return between(line[i], line[i + 1], x - i); };
  // stations crowd towards the end, where it rounds off
  const all = line.reduce((s, p, i) => s + (i ? apart(p, line[i - 1]) : 0), 0), dome = clamp((r(1) * 1.25) / all, 0, 0.5), at = Array.from({ length: rows + 1 }, (_, i) => (i <= rows - 3 ? ((1 - dome) * i) / Math.max(1, rows - 3) : 1 - dome * [1, 0.62, 0.22, 0][i - rows + 3]));
  let x: P3 = [1, 0, 0];
  const cols = deep ? ribs * 2 : ribs;
  skin(out, at.map((t) => {
    const d = unit(add(on(Math.min(1, t + 0.02)), on(Math.max(0, t - 0.02)), -1));
    x = unit(add(x, d, -(x[0] * d[0] + x[1] * d[1] + x[2] * d[2])));
    const cap = t > 1 - dome ? Math.sqrt(Math.max(0, 1 - pow((t - 1 + dome) / dome, 2))) : 1;
    return hoop(on(t), cols, (i) => r(t) * cap * (deep ? (i % 2 ? 1 - deep : 1) : 1), x, cross(d, x));
  }), { round: true, uv: (j, i) => [(i / cols) * TAU * r(0.5), at[j] * all], tint: (j, i) => dyed(tint, (deep ? (i % 2 ? 0.55 : 1.18) : 0.95) * lerp(0.72, 1, smooth(0, 0.2, at[j]))), moves: (j) => moves(on(at[j])) });
}

interface Saguaro {
  plant: Plant;
  trunk: P3[];
  arms: { line: P3[]; r: number }[];
}
/** How thick a great cactus is a part of the way up it: it stands on a narrower foot. */
const column = (t: number): number => lerp(0.8, 1, smooth(0, 0.3, t)) * lerp(1, 0.86, smooth(0.55, 1, t));
const saguaros = new Map<string, Saguaro>();
function saguaroOf(s: Species, variant: number): Saguaro {
  const key = `${s.id}/${variant}`, kept = saguaros.get(key);
  if (kept) return kept;
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), trunk = (height * s.girth * r.range(0.9, 1.1)) / 2, n = [3, 2, 4, 1, 3][variant % 5], arms: Saguaro['arms'] = [], turn0 = r.range(0, TAU);
  // an arm goes out level from the ribs, turns up like a candlestick's and then races the trunk
  for (let i = 0; i < n; i++) {
    const o = way(turn0 + (i / n) * TAU + r.range(-0.5, 0.5)), y = height * r.range(0.34, 0.56), out = trunk * r.range(2.9, 3.8), top = y + (height - y) * r.range(0.42, 0.86), a = trunk * r.range(0.6, 0.76), low = y + trunk * 0.5;
    arms.push({ r: a, line: [add([0, y, 0], o, trunk * 0.5), add([0, y - trunk * 0.12, 0], o, out * 0.62), add([0, low - trunk * 0.12, 0], o, out * 0.93), add([0, low + trunk * 1.1, 0], o, out * 1.02), add([0, (low + top) / 2, 0], o, out * 1.04), add([0, top, 0], o, out * r.range(0.98, 1.06))] });
  }
  const crown = Math.max(trunk * 1.2, ...arms.map((a) => a.r + Math.max(...a.line.map((p) => Math.sqrt(p[0] * p[0] + p[2] * p[2]))))), solids: Solid[] = [{ shape: 'cylinder', at: [0, 0, 0], radius: postOf(trunk * column(MET / height), 0.16), height }];
  const made: Saguaro = { plant: { species: s.id, variant, height, trunk, crown, clear: height * s.clear, solids }, trunk: [[0, -0.05, 0], [0, height * 0.5, 0], [0, height, 0]], arms };
  saguaros.set(key, made);
  return made;
}
const saguaro: Grower = {
  plant: (s, variant) => saguaroOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, trunk, arms } = saguaroOf(s, variant), k = new Kit(s, variant, look, lod), body = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', surface: s.bark }), few = k.chunk > 0.7, fat = k.by(1, 1.16), moves = (q: P3): P3 => [p.height * 0.008 * pow(clamp(q[1] / p.height), 2), 0, 0];
    const moves0 = (): P3 => [p.height * 0.004, 0, 0], swell = (t: number) => p.trunk * fat * column(t);
    ribbed(body, trunk, swell, k.at(few ? 8 : 12, 6, 4), k.at(few ? 7 : 8, 5, 3), k.at(k.by(0.17, 0.2), 0, 0), [1, 1, 1], moves);
    for (const a of arms) if (lod === 2) body.tube([a.line[0], a.line[2], add(a.line[5], UP, -a.r), a.line[5]], [a.r, a.r * 1.15, a.r * 1.1, 0], 3, moves0, () => grey(0.92));
    else ribbed(body, a.line, (t) => a.r * fat * lerp(0.72, 1, smooth(0, 0.35, t)), k.at(few ? 6 : 7, 4, 3), k.at(6, 5, 3), k.at(k.by(0.16, 0.18), 0, 0), [1, 1, 1], moves);
    if (!lod) {
      // a crown of white flowers on the ends
      const flowers = k.part('flowers', { color: '#f3eedd', kind: 'matte' });
      for (const [j, end] of [trunk[2], ...arms.map((a) => a.line[5])].entries()) for (let i = 0; i < (few ? 3 : 5); i++) {
        const o = way(i * 1.257 + j, 0.5), size = p.trunk * k.by(0.3, 0.52);
        button(flowers, add(add(end, UP, -p.trunk * 0.34), o, (j ? arms[j - 1].r : p.trunk) * 0.62 * fat), unit(add(o, UP, 0.8)), size, 5, 0.35, [0.9, 0.86, 0.62]);
      }
    }
    return k.mesh(p);
  },
};
const plain = (s: Species, variant: number, solid = false): Plant => {
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), crown = (height * s.spread * r.range(0.92, 1.08)) / 2;
  return { species: s.id, variant, height, trunk: (height * s.girth) / 2, crown, clear: height * s.clear, solids: solid ? [{ shape: 'cylinder', at: [0, 0, 0], radius: crown * 0.74, height: height * 0.92 }] : [] };
};
const barrel: Grower = {
  plant: (s, variant) => plain(s, variant, true),
  mesh(s, variant, { look, lod }) {
    const p = barrel.plant(s, variant), k = new Kit(s, variant, look, lod), body = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', surface: s.bark }), few = k.chunk > 0.7, ribs = k.at(few ? 10 : 19, 8, 5), rows = k.at(few ? 6 : 8, 5, 3), deep = k.at(k.by(0.15, 0.2), 0, 0), cols = deep ? ribs * 2 : ribs, r0 = p.crown / k.at(1.22, 1.22, 1.03), lean = roll2(k.seed, 1, 1) * 0.1;
    // round as a cask, sunk a little at the crown, and it leans towards the sun
    const prof = (t: number): [number, number] => { const a = lerp(-0.85, TAU / 4 + 0.12, t); return [r0 * Math.max(0, cos(a)) * (t > 0.97 ? 0.35 : 1), p.height * (0.5 + 0.5 * sin(a)) * (t > 0.97 ? 0.965 : 1)]; }, from = prof(0)[1], at = (j: number, i: number): P3 => { const [r, y0] = prof(j / rows), y = ((y0 - from) / (p.height - from)) * p.height - 0.01, o = way((i / cols) * TAU); return add([y * lean, y, 0], o, r * (deep && i % 2 ? 1 - deep : 1)); };
    skin(body, Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => at(j, i % cols))), { round: true, tint: (j, i) => grey((deep ? (i % 2 ? 0.5 : 1.15) : 0.95) * lerp(0.6, 1.05, j / rows)) });
    if (lod < 2) {
      const spines = k.part('spines', { color: '#d9a05a', varies: '#c4563c', kind: 'matte', both: true }), l = p.crown * k.by(0.3, 0.36), wide = l * k.by(0.1, 0.3);
      for (let i = 0; i < cols; i += deep ? 2 : 1) for (let j = 1; j < rows; j++) {
        if (lod && (i + j) % 2) continue;
        const q = at(j, i), o = unit(add(add(q, [q[1] * lean, 0, 0], -1), [0, p.height * 0.42, 0], -1)), x = way((i / cols) * TAU + TAU / 4), v = unit(cross(o, x));
        for (const m of few || lod ? [0] : [-1, 1]) {
          const tip = add(add(add(q, o, l * 0.75), v, (m || 0.4) * l * 0.7), x, m * l * 0.2), f = spines.count;
          spines.vertex(add(q, x, wide), o, [0, 0], grey(0.75)), spines.vertex(add(q, x, -wide), o, [0, 0], grey(0.75)), spines.vertex(tip, o, [0, 0], grey(1.25)), dot(cross(x, add(tip, q, -1)), o) > 0 ? spines.tri(f + 1, f, f + 2) : spines.tri(f, f + 1, f + 2);
        }
      }
      const flowers = k.part('flowers', { color: '#e8b52c', varies: '#d8642c', kind: 'matte' }), many = k.at(few ? 5 : 9, 4, 0), top = prof((rows - 1) / rows);
      for (let i = 0; i < many; i++) { const o = way((i / many) * TAU, 0.9); button(flowers, add([p.height * lean, p.height * 0.97, 0], way((i / many) * TAU), top[0] * 0.75), o, p.crown * k.by(0.15, 0.24), 5, 0.4, [1.1, 0.8, 0.5]); }
    }
    return k.mesh(p);
  },
};

// ---- pads ------------------------------------------------------------------------------------------------
interface Pad {
  at: P3;
  up: P3;
  face: P3;
  size: number;
  gen: number;
}
const pads = new Map<string, { plant: Plant; list: Pad[] }>();
function padsOf(s: Species, variant: number): { plant: Plant; list: Pad[] } {
  const key = `${s.id}/${variant}`, kept = pads.get(key);
  if (kept) return kept;
  const plant = plain(s, variant), r = stream(hash(variant, s.id), 'pads'), kin: { of: number; a: number; z: number; spin: number; gen: number }[] = [], foot = Array.from({ length: 4 }, (_, i) => ({ turn: (i / 4) * TAU + r.range(-0.4, 0.4), lean: i ? r.range(0.5, 1) : 0.1, spin: r.range(-0.9, 0.9) }));
  // who bears whom is settled first: each pad has one to three more on its upper rim, turned a little about the way it grew
  for (let i = 0; i < 4; i++) kin.push({ of: -1, a: i, z: 1, spin: 0, gen: 0 });
  for (let q = 0; q < kin.length && kin.length < 19; q++) {
    const b = kin[q], n = b.gen > 3 ? 0 : b.gen < 1 ? 2 : r.weighted([[1, 3], [2, 3], [0, 1]] as const);
    for (let i = 0; i < n && kin.length < 19; i++) kin.push({ of: q, a: (n > 1 ? lerp(-0.75, 0.75, i / (n - 1)) : 0) + r.range(-0.3, 0.3), z: r.range(0.76, 0.94), spin: r.range(-0.9, 0.9), gen: b.gen + 1 });
  }
  const build = (size: number, open: number): Pad[] => {
    const list: Pad[] = [], spread = (v: P3): P3 => unit([v[0] * open, v[1], v[2] * open]), level = (f: P3, up: P3): P3 => unit(add(f, up, -dot(f, up)));
    for (const c of kin) {
      if (c.of < 0) { const w = way(foot[c.a].turn), up = spread(unit(add(UP, w, foot[c.a].lean))); list.push({ at: add([0, -0.03, 0], w, size * 0.3 * (c.a ? 1 : 0.2)), up, face: level(cross(way(foot[c.a].turn + foot[c.a].spin), UP), up), size, gen: 0 }); continue; }
      const b = list[c.of], x = cross(b.up, b.face), up = spread(unit(add(add(add([0, 0, 0], b.up, cos(c.a)), x, sin(c.a)), UP, 0.45)));
      list.push({ at: add(add(add(b.at, b.up, b.size * 0.5), x, sin(c.a) * b.size * 0.36), b.up, cos(c.a) * b.size * 0.43), up, face: level(about(b.face, up, c.spin), up), size: b.size * c.z, gen: c.gen });
    }
    return list;
  };
  // grown until it is as high and as wide as it is said to be
  let size = plant.height * 0.3, open = 1, list: Pad[] = [];
  for (let turn = 0; turn < 7; turn++) {
    list = build(size, open);
    let top = 0, wide = 0;
    for (const b of list) { const e = add(b.at, b.up, b.size * 0.98); (top = Math.max(top, e[1])), (wide = Math.max(wide, Math.sqrt(e[0] * e[0] + e[2] * e[2]) + b.size * 0.2)); }
    if (turn < 6) (size *= plant.height / top), (open = clamp((open * plant.crown) / wide / (plant.height / top), 0.5, 2.4));
  }
  const made = { plant, list };
  pads.set(key, made);
  return made;
}
/** A pad: an egg in outline, narrow at its foot, thick as a hand, its two faces a fan each. */
function pad(out: Sink, b: Pad, sides: number, thick: number, tone: number, moves: P3, wide = 0.4): void {
  const x = cross(b.up, b.face), mid = add(b.at, b.up, b.size * 0.5), edge = Array.from({ length: sides }, (_, i) => { const a = (i / sides) * TAU, c = cos(a), y = sin(a); return add(add(mid, x, c * b.size * wide * (1 + 0.16 * y)), b.up, y * b.size * 0.5); });
  out.moves = moves;
  for (const f of [1, -1]) {
    const n: P3 = [b.face[0] * f, b.face[1] * f, b.face[2] * f], first = out.count, put = (p: P3, off: number, m: P3, v: number) => out.vertex(add(p, n, off * thick), m, [p[0] + p[2], p[1]], grey(tone * v * lerp(0.8, 1.05, smooth(b.at[1], b.at[1] + b.size, p[1]))));
    put(mid, 1, n, 1);
    for (const p of edge) put(p, 0, unit(add(unit(add(p, mid, -1)), n, 1.2)), 1.16);
    const tri = (a: number, c: number, d: number) => (f > 0 ? out.tri(first + a, first + c, first + d) : out.tri(first + a, first + d, first + c));
    for (let i = 0; i < sides; i++) {
      const a = 1 + i, c = 1 + ((i + 1) % sides);
      tri(0, a, c);
    }
  }
}
const pricklypear: Grower = {
  plant: (s, variant) => padsOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, list } = padsOf(s, variant), k = new Kit(s, variant, look, lod), body = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', surface: s.bark, ...(lod === 2 ? { both: true } : {}) }), few = k.chunk > 0.7, fat = k.by(0.075, 0.13);
    const tone = (b: Pad, i: number) => lerp(0.72, 1.1, smooth(0, 1, (b.at[1] + b.size * 0.5) / p.height)) * (0.92 + 0.16 * roll2(k.seed, i, 3));
    if (lod === 2) {
      // from far off the same pads as leaves of five corners, seen from both sides
      const show = list.filter((_, i) => i < 3 || Math.floor((i * 10) / list.length) !== Math.floor(((i - 1) * 10) / list.length)).slice(-13);
      show.forEach((b, i) => {
        const x = cross(b.up, b.face), first = body.count;
        body.moves = [p.height * 0.015 * clamp(b.at[1] / p.height), 0, 0.5];
        for (const [u, v] of [[-0.17, 0.02], [0.17, 0.02], [0.4, 0.62], [0, 1], [-0.4, 0.62]]) body.vertex(add(add(b.at, x, u * b.size), b.up, v * b.size), unit(add(b.face, UP, 0.4)), [u, v], grey(tone(b, i) * lerp(0.8, 1.05, v)));
        for (const q of [1, 2, 3]) body.tri(first, first + q, first + q + 1);
      });
      return k.mesh(p);
    }
    list.forEach((b, i) => pad(body, b, k.at(few ? 9 : 10, 5, 4), b.size * fat, tone(b, i), [p.height * 0.015 * clamp(b.at[1] / p.height), 0, roll2(k.seed, i, 4)]));
    // red fruit and yellow flowers along the rims of the last pads
    const fruit = k.part('fruit', { color: '#b0304a', varies: '#c9572e', kind: 'matte' }), last = list.filter((b) => b.gen > 1 && !list.some((c) => c !== b && apart(c.at, add(b.at, b.up, b.size)) < b.size * 0.3)), gold = ratio('#e8b830', '#b0304a');
    let n = 0;
    for (const b of last) for (const a of [-0.55, 0.05, 0.6]) {
      if (n >= k.at(few ? 9 : 15, 5, 0) || roll2(k.seed, n + 40, Math.round(a * 9)) < 0.25) continue;
      n++;
      const x = cross(b.up, b.face), d = unit(add(add([0, 0, 0], b.up, cos(a)), x, sin(a))), at = add(add(add(b.at, b.up, b.size * 0.5), x, sin(a) * b.size * 0.42), b.up, cos(a) * b.size * 0.5), z = b.size * k.by(0.085, 0.13);
      fruit.moves = [p.height * 0.015, 0, 0], (fruit.tint = [1, 1, 1]);
      fruit.tube(lod ? [at, add(at, d, z * 2.2)] : [at, add(at, d, z * 1.2), add(at, d, z * 2)], lod ? [z, 0] : [z * 0.55, z, z * 0.6], k.at(5, 3, 3));
      if (!lod) (fruit.tint = n % 3 ? [0.8, 0.8, 0.8] : gold), button(fruit, add(at, d, z * 1.95), d, z * (n % 3 ? 0.65 : 1.3), 5, 0.3);
    }
    return k.mesh(p);
  },
};

// ---- rosettes of thick leaves ----------------------------------------------------------------------------
/** A fleshy leaf along an arc: hollow above, a keel below, and a dark spine for a tip. */
function fleshy(out: Sink, a: Arc, wide: (t: number) => number, thick: number, tint: (t: number) => P3, moves: (t: number) => P3, solid: boolean): void {
  const n = a.line.length - 1, at = (i: number, off: number, up: number): P3 => add(add(a.line[i], a.side[i], (off * wide(i / n)) / 2), a.up[i], up * thick * wide(i / n)), o = { tint: (j: number, i: number) => dyed(tint(j / n), i === 1 ? 0.86 : 1.08), moves: (j: number) => moves(j / n) };
  skin(out, a.line.map((_, i) => [at(i, -1, 0.35), at(i, 0, 0), at(i, 1, 0.35)]), o);
  if (solid) skin(out, a.line.map((_, i) => [at(i, 1, 0.35), at(i, 0, -1), at(i, -1, 0.35)]), { ...o, tint: (j) => dyed(tint(j / n), 0.72) });
}
const ROSES: Record<string, { w: Whorl; at: number; point: number; thick: number }> = {
  agave: { w: { rise: [1.45, 0.12], bend: [0.05, -0.35], long: [0.78, 1], late: 1 }, at: 0.42, point: 1, thick: 0.3 },
  aloe: { w: { rise: [1.3, 0.1], bend: [0.5, 0.75], long: [0.8, 1], late: 0.8 }, at: 0.12, point: 1.1, thick: 0.4 },
};
const rosette: Grower = {
  plant: (s, variant) => plain(s, variant),
  mesh(s, variant, { look, lod }) {
    const p = plain(s, variant), k = new Kit(s, variant, look, lod), rose = ROSES[s.id], leaves = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', surface: s.bark, both: true }), n = Math.round(k.at(k.by(s.p.leaves, s.p.leaves * 0.5), k.by(s.p.leaves * 0.62, s.p.leaves * 0.45), 8)), stem = p.height * s.p.stem, all = whorl(k.seed, n, rose.w);
    // the head fills what the stem and the flowers leave of its height
    let high = 0, wide = 0;
    for (const l of whorl(1, 24, rose.w)) for (const q of arc({ ...l.bent, veer: 0, at: [0, 0, 0] }, 10).line) (high = Math.max(high, q[1])), (wide = Math.max(wide, Math.sqrt(q[0] * q[0] + q[2] * q[2])));
    const kx = p.crown / wide, ky = (p.height * (1 - s.p.stem - s.p.flowers)) / high, broad = kx * s.p.wide * k.by(1, 1.4) * k.at(1, 1.15, 1.5), shape = (t: number): number => broad * (t < rose.at ? lerp(0.72, 1, t / rose.at) : Math.max(0, pow(1 - (t - rose.at) / (1 - rose.at), 0.8 * rose.point))), dark = ratio('#5a3a2c', s.leaves[1]);
    if (stem > 0.05) k.part('bark', { color: '#8a7a62', kind: 'matte', surface: 'palmbark' }).tube(lod === 2 ? [[0, -0.02, 0], [0, stem * 1.2, 0]] : [[0, -0.02, 0], [0, stem * 0.5, 0], [0, stem * 1.15, 0]], (lod === 2 ? [1, 1] : [1.15, 0.95, 1.1]).map((v) => v * p.trunk * k.by(1, 1.4)), k.at(7, 5, 3), undefined, (i) => grey(0.6 + 0.2 * i));
    all.forEach((l) => {
      const a0 = arc({ ...l.bent, at: [0, 0, 0] }, k.at(look.facet ? 3 : 4, 2, 1)), a: Arc = { ...a0, line: a0.line.map((q): P3 => [q[0] * kx + cos(l.bent.turn) * p.trunk * 0.3, stem + q[1] * ky, q[2] * kx - sin(l.bent.turn) * p.trunk * 0.3]) }, tone = lerp(1.08, 0.78, l.age) * (0.93 + 0.14 * l.roll);
      fleshy(leaves, a, lod === 2 ? (t) => broad * (1 - t) : shape, rose.thick * k.by(1, 1.35), (t) => (t > 0.96 && lod < 2 ? between(dark, grey(tone), 0.5) : grey(tone * lerp(0.42, 1.04, smooth(0, 0.55, t)))), (t) => [0.01 * t, 0, l.roll], lod < 1);
    });
    if (s.p.flowers && lod < 2) torches(k, p, stem);
    else if (s.p.flowers) k.part('flowers', { color: '#d9542c', kind: 'matte' }).tube([[0, stem, 0], [0, p.height * 0.8, 0], [0, p.height, 0]], [0.01 * p.height, 0.045 * p.height, 0], 3);
    return k.mesh(p);
  },
};
/** A candelabra of red spikes over a rosette. */
function torches(k: Kit, p: Plant, stem: number): void {
  const flowers = k.part('flowers', { color: '#dd5a2a', varies: '#e08a2e', kind: 'matte' }), stalk = ratio('#7c7a4a', '#dd5a2a'), n = k.at(k.chunk > 0.7 ? 3 : 5, 3, 0), h = p.height * 0.2;
  for (let i = 0; i < n; i++) {
    const o = way(i * GOLD + 0.4), side = i ? p.crown * lerp(0.2, 0.34, roll2(k.seed, i, 80)) : 0, top = p.height * (i ? lerp(0.84, 0.95, roll2(k.seed, i, 81)) : 1), foot: P3 = [0, stem, 0], elbow = add([0, (stem + top - h) * 0.55, 0], o, side * 0.7), base = add([0, top - h, 0], o, side), w = h * k.by(0.17, 0.27), sway: P3 = [p.height * 0.04, 0, roll2(k.seed, i, 82)];
    (flowers.moves = sway), (flowers.tint = stalk), flowers.tube([foot, elbow, base], [w * 0.4, w * 0.3, w * 0.25], 3);
    // (buds at the tip are red, the open flowers below them yellow)
    flowers.tube([add(base, UP, -h * 0.05), add(base, UP, h * 0.18), add(base, UP, h * 0.6), add(base, UP, h)], [w * 0.55, w, w * 0.72, 0], k.at(7, 4, 3), undefined, (q) => [[1.05, 1.7, 1.2], [1, 1.25, 1], [0.95, 0.85, 0.9], [0.8, 0.5, 0.7]][q] as P3);
  }
}

// ---- heads of swords -------------------------------------------------------------------------------------
/** A head of stiff narrow leaves all round a middle, `low` the least they look up (-1 a whole ball). A sword has a keel, so that it catches light on one side. */
function swords(out: Sink, at: P3, up: P3, r: number, n: number, wide: number, low: number, seed: number, tone: number, sway: number, dead?: P3): void {
  const x = square(up), y = cross(up, x);
  for (let i = 0; i < n; i++) {
    const u = lerp(1, low, (i + 0.5) / n), a = i * GOLD, s = Math.sqrt(Math.max(0, 1 - u * u)), d = unit(add(add(add([0, 0, 0], up, u), x, cos(a) * s), y, sin(a) * s)), old = smooth(0.1, -0.7, u), l = r * (0.86 + 0.14 * roll2(seed, i, 1)) * lerp(1, 0.86, old), c = cross(d, UP), side = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] > 0.01 ? unit(c) : x, over = cross(side, d);
    const t0 = dyed(dead ? between([1, 1, 1], dead, old) : [1, 1, 1], tone * lerp(0.42, 0.6, u * 0.5 + 0.5)), t1 = dyed(dead ? between([1, 1, 1], dead, old) : [1, 1, 1], tone * lerp(0.8, 1.12, u * 0.5 + 0.5)), foot = add(at, d, r * 0.08), w = (wide * r) / 2, f = out.count, m1: P3 = [sway + 0.02, 0.01, roll2(seed, i, 2)], m0: P3 = [sway, 0, m1[2]], face = unit(add(over, d, 0.3));
    out.vertex(add(foot, side, -w), unit(add(face, side, -0.5)), [0, 0], t0, m0), out.vertex(add(foot, side, w), unit(add(face, side, 0.5)), [1, 0], t0, m0), out.vertex(add(add(foot, d, l * 0.45), over, -w * 0.7), face, [0.5, 0.4], t1, m0), out.vertex(add(add(foot, d, l), UP, -l * 0.06 * (1 - u)), face, [0.5, 1], t1, m1);
    out.tri(f, f + 2, f + 3), out.tri(f + 2, f + 1, f + 3), out.tri(f, f + 1, f + 2);
  }
}
/** The same from afar, a triangle to a sword. */
function daggers(out: Sink, at: P3, r: number, n: number, seed: number, tone: number, sway: number): void {
  for (let i = 0; i < n; i++) {
    const u = lerp(0.95, -0.75, (i + 0.5) / n), a = i * GOLD + roll2(seed, i, 1), s = Math.sqrt(1 - u * u), d: P3 = [cos(a) * s, u, sin(a) * s], side = unit(cross(d, UP)), n0 = unit(add(d, UP, 0.5)), first = out.count;
    out.moves = [sway, 0, 0.5];
    for (const [k, l, t] of [[-2.2 / n, 0, 0.55], [2.2 / n, 0, 0.55], [0, 1, 1.05]]) out.vertex(add(add(at, side, k * r), d, l * r), n0, [k, l], grey(tone * t * lerp(0.8, 1.05, u * 0.5 + 0.5)));
    out.tri(first, first + 1, first + 2);
  }
}
/** The same as a cartoonist's burr: a ball whose faces are drawn out into points, but for those that look down farther than `low`, and turned by `turn` about the upright. */
function burr(out: Sink, at: P3, r: number, tone: number, sway: number, cuts: number, low: number, turn: number, dead?: P3): void {
  const { ways: all, faces } = ball(cuts), ways = turn ? all.map((v) => about(v, UP, turn)) : all;
  out.moves = [sway, 0, 0.5];
  for (const [a, b, c] of faces) {
    const m = unit(add(add(ways[a], ways[b]), ways[c]));
    if (m[1] < low) continue;
    const p = [a, b, c].map((q) => add(at, ways[q], r * 0.42)), tip = add(at, m, r), t = dyed(dead && m[1] < -0.2 ? dead : [1, 1, 1], tone * lerp(0.75, 1.1, m[1] * 0.5 + 0.5));
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
      const n = unit(cross(add(p[j], p[i], -1), add(tip, p[i], -1))), f = out.count;
      out.vertex(p[i], n, [0, 0], dyed(t, 0.6)), out.vertex(p[j], n, [1, 0], dyed(t, 0.6)), out.vertex(tip, n, [0.5, 1], t), out.tri(f, f + 1, f + 2);
    }
  }
}
const yucca: Grower = {
  // (without its flowers it is but the ball of leaves)
  plant(s, variant) {
    const p = plain(s, variant);
    return variant % 2 ? { ...p, height: p.crown * 1.42 } : p;
  },
  mesh(s, variant, { look, lod }) {
    const p = yucca.plant(s, variant), k = new Kit(s, variant, look, lod), leaves = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', both: true }), dead = ratio('#a58d5c', s.leaves[1]), blooms = variant % 2 === 0, r = p.crown, at: P3 = [0, r * 0.4, 0], solid = !k.drawn;
    if (solid && lod === 2) mass(leaves, at, [r * 0.8, 0, 0], [0, r * 0.8, 0], [0, 0, r * 0.8], 0, { tint: (_, n) => grey(lerp(0.7, 1.05, n[1] * 0.5 + 0.5)) });
    else if (solid) burr(leaves, at, r, 1, 0, k.at(1, 0, 0), -0.45, 0, dead);
    else swords(leaves, at, UP, r, k.at(Math.round(k.by(110, 60)), 26, 8), k.at(k.by(0.055, 0.085), 0.12, 0.24), -0.36, k.seed, 1, 0, dead);
    if (blooms) {
      const flowers = k.part('flowers', { color: '#f0e9d0', varies: '#e8dcc0', kind: 'matte' }), stalk = ratio('#8a8a50', '#f0e9d0'), w = p.height * k.by(0.012, 0.022), sway = (t: number): P3 => [p.height * 0.05 * t * t, 0, 0.4], from = p.height * 0.52, n = k.at(k.chunk > 0.7 ? 12 : 34, 8, 0);
      flowers.tint = stalk, lod < 2 && flowers.tube([[0, at[1], 0], [0, from, 0], [0, p.height * 0.97, 0]], [w, w * 0.9, w * 0.3], k.at(5, 3, 3), (i) => sway(i / 2));
      if (lod === 2) (flowers.tint = [1, 1, 1]), flowers.tube([[0, at[1], 0], [0, from, 0], [0, from + p.height * 0.1, 0], [0, p.height, 0]], [w, w, p.height * 0.034, 0], 3, undefined, (i) => (i < 2 ? stalk : [1, 1, 1]));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, o = way(i * GOLD), reach = p.height * 0.062 * sin(lerp(0.9, 2.9, t)) * k.by(1, 1.1), q = add([0, lerp(from, p.height * 0.98, t), 0], o, reach), z = p.height * k.by(0.021, 0.042) * k.at(1, 1.7, 1) * lerp(1.1, 0.7, t);
        flowers.tint = grey(1.05), flowers.moves = sway(t), button(flowers, add(q, UP, -z * 0.4), unit(add(o, UP, -0.7)), z, 5, -0.5, grey(0.8)), button(flowers, q, unit(add(o, UP, 0.9)), z * 0.95, 5, 0.9, grey(0.92));
      }
    }
    return k.mesh(p);
  },
};

interface Joshua {
  plant: Plant;
  limbs: { line: P3[]; r: [number, number] }[];
  heads: { at: P3; up: P3; r: number }[];
}
const joshuas = new Map<string, Joshua>();
function joshuaOf(s: Species, variant: number): Joshua {
  const key = `${s.id}/${variant}`, kept = joshuas.get(key);
  if (kept) return kept;
  const seed = hash(variant, s.id), r = stream(seed, 'size'), height = r.range(...s.height), trunk = (height * s.girth) / 2, crown0 = (height * s.spread * r.range(0.92, 1.08)) / 2, limbs: Joshua['limbs'] = [], heads: Joshua['heads'] = [], grown = stream(seed, 'forks');
  // it forks each time it has flowered, and each fork turns up again
  const go = (at: P3, d: P3, long: number, rad: number, gen: number): void => {
    const bent = unit(add(d, UP, 0.55)), mid = add(at, d, long * 0.5), end = add(mid, bent, long * 0.5), last = gen >= 4 || (gen >= 2 && grown.chance(gen === 2 ? 0.22 : 0.72));
    limbs.push({ line: [at, mid, end], r: [rad, rad * 0.82] });
    if (last) return void heads.push({ at: end, up: bent, r: 1 });
    const n = gen === 0 ? 3 : grown.chance(0.3) ? 3 : 2, x = square(bent), y = cross(bent, x), a0 = grown.range(0, TAU);
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU + grown.range(-0.35, 0.35), open = grown.range(0.55, 0.95); go(end, unit(add(add(add([0, 0, 0], bent, cos(open)), x, sin(open) * cos(a)), y, sin(open) * sin(a))), long * grown.range(0.62, 0.86), rad * 0.74, gen + 1); }
  };
  go([0, 0, 0], unit([grown.range(-0.08, 0.08), 1, grown.range(-0.08, 0.08)]), 1, 1, 0);
  let top = 0, wide = 0;
  for (const h of heads) (top = Math.max(top, h.at[1])), (wide = Math.max(wide, Math.sqrt(h.at[0] * h.at[0] + h.at[2] * h.at[2])));
  const head = Math.min(0.7, height * 0.115), ky = (height - head * 0.9) / top, kx = (crown0 - head) / wide, to = (p: P3): P3 => [p[0] * kx, p[1] * ky, p[2] * kx];
  for (const l of limbs) (l.line = l.line.map(to)), (l.r = [l.r[0] * trunk, l.r[1] * trunk]);
  for (const h of heads) (h.at = to(h.at)), (h.r = head * grown.range(0.9, 1.1));
  const bole = limbs[0], thick = postOf(lerp(bole.r[0] * 1.35, (bole.r[0] + bole.r[1]) / 2, clamp(MET / bole.line[1][1])), 0.55);
  const made: Joshua = { plant: { species: s.id, variant, height, trunk: thick, crown: crown0, clear: height * s.clear, solids: [{ shape: 'cylinder', at: [0, 0, 0], radius: thick, height: limbs[0].line[2][1] }] }, limbs, heads };
  joshuas.set(key, made);
  return made;
}
const joshua: Grower = {
  plant: (s, variant) => joshuaOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, limbs, heads } = joshuaOf(s, variant), k = new Kit(s, variant, look, lod), bark = k.part('bark', { color: '#7d6b58', varies: '#6b5a48', kind: 'matte', surface: s.bark }), leaves = k.part('leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', both: true }), dead = ratio('#9a8462', s.leaves[1]), fat = (r: number): number => stout(r, 0.55, k.chunk), sway = (y: number): number => 0.012 * p.height * pow(clamp(y / p.height), 2);
    const show = lod === 2 ? limbs.slice(0, 1) : limbs;
    for (const l of show) bark.tube(lod ? [l.line[0], l.line[2]] : l.line, (lod ? [l.r[0], l.r[1]] : [l.r[0], (l.r[0] + l.r[1]) / 2, l.r[1]]).map((v, i) => fat(v * (l === limbs[0] && !i ? 1.35 : 1))), k.at(l === limbs[0] ? 9 : look.facet || k.chunk > 0.7 ? 5 : 6, l === limbs[0] ? 5 : 3, 3), (i) => [sway((lod ? [l.line[0], l.line[2]] : l.line)[i][1]), 0, 0.5], (i) => grey(lerp(0.65, 1, i / 2)));
    if (!lod && k.drawn) {
      // last year's daggers hang down its limbs like a coat
      const coat = k.part('coat', { color: '#9a835f', varies: '#857052', kind: 'matte', both: true });
      limbs.slice(1).concat(limbs.slice(0, 1)).forEach((l, q) => {
        const m = l === limbs[0] ? 26 : 9;
        for (let i = 0; i < m; i++) {
          const t = (i + 0.5) / m, x = t * 2, j = Math.min(1, Math.floor(x)), a = l.line[j], b = l.line[j + 1], d = unit(add(b, a, -1)), u = square(d), w = cross(d, u), turn = i * GOLD, o = add(add([0, 0, 0], u, cos(turn)), w, sin(turn)), rad = fat(lerp(l.r[0], l.r[1], t)), at = add(between(a, b, x - j), o, rad * 0.9), side = cross(d, o), z = p.height * 0.042 * (0.8 + 0.5 * roll2(k.seed + q, i, 9)), tip = add(add(add(at, d, -z * 0.8), o, z * 0.42), UP, -z * 0.25), f = coat.count;
          coat.vertex(add(at, side, z * 0.16), unit(add(o, side, 0.4)), [0, 0], grey(0.62)), coat.vertex(add(at, side, -z * 0.16), unit(add(o, side, -0.4)), [1, 0], grey(0.62)), coat.vertex(tip, o, [0.5, 1], grey(1.12)), coat.tri(f, f + 1, f + 2);
        }
      });
    }
    if (lod === 2) {
      const fork = limbs[0].line[2], n = clamp(Math.floor((80 - k.spent) / heads.length) - 1, 2, 7), r = limbs[0].r[1];
      // (a limb to each head, a flat one, or it would hang in the air)
      for (const h of heads) sliver(bark, fork, h.at, r, [0.8, 0.9], [sway(h.at[1]), 0, 0.5]);
      heads.forEach((h, i) => daggers(leaves, h.at, h.r * 1.12, n, k.seed + i, lerp(0.85, 1.08, smooth(0.4, 1, h.at[1] / p.height)), sway(h.at[1])));
      return k.mesh(p);
    }
    const each = Math.floor((k.at(2900, 690, 0) - k.spent) / 3 / heads.length);
    heads.forEach((h, i) => {
      const at = add(h.at, h.up, h.r * 0.05), tone = lerp(0.85, 1.08, smooth(0.4, 1, h.at[1] / p.height));
      // (the living ones twice, the lesser with their points in the gaps of the others)
      if (!k.drawn && !lod) burr(leaves, at, h.r * 1.05, tone, sway(h.at[1]), 0, -0.8, 0, dead), burr(leaves, at, h.r * 0.92, tone * 0.92, sway(h.at[1]), 0, -0.2, 1.12);
      else swords(leaves, at, h.up, h.r, Math.min(k.at(Math.round(k.by(64, 38)), 14, 5), Math.max(5, each)), k.at(k.by(0.085, 0.12), k.by(0.2, 0.42), 0.4), -0.92, k.seed + i, tone, sway(h.at[1]), dead);
    });
    return k.mesh(p);
  },
};
registerGrower('saguaro', saguaro);
registerGrower('barrel', barrel);
registerGrower('pads', pricklypear);
registerGrower('rosette', rosette);
registerGrower('yucca', yucca);
registerGrower('joshua', joshua);
