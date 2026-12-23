// What bears a head of great leaves: palms, tree ferns, cycads, ferns, and the bananas and arums of the hot countries.
import type { P3, Solid } from '../../geom';
import { clamp, lerp, PI, pow, sin, smooth, TAU } from '../../maths';
import type { Sink } from '../../mesh/build';
import { roll2, stream, hash } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { crozier } from './fronds';
import { add, apart, arc, between, MET, combAlong, GOLD, grey, hoop, Kit, leafAlong, mass, postOf, reach, skin, stout, UP, way, whorl, type Along, type Arc, type Whorl } from './kit';

// ---- on a trunk ------------------------------------------------------------------------------------------
/** The head of leaves of each, as a whorl for leaves one metre long. */
const HEADS: Record<string, Whorl> = {
  palm: { rise: [1.35, -0.25], bend: [0.95, 1.15], long: [0.8, 1], late: 1.25 },
  datepalm: { rise: [1.42, -0.35], bend: [0.45, 0.85], long: [0.85, 0.95], late: 1.5 },
  treefern: { rise: [1.05, 0.1], bend: [1, 1.05], long: [0.8, 1], late: 1.15 },
  cycad: { rise: [1.35, 0.05], bend: [0.5, 0.85], long: [0.85, 1], late: 1.4 },
  cycadlow: { rise: [1.3, 0.2], bend: [0.75, 0.95], long: [0.9, 1], late: 1.2 },
};
interface Palm {
  plant: Plant;
  /** Its radius, before it swells anywhere. */
  trunk: number;
  /** The trunk, foot to heart. */
  line: P3[];
  /** Metres its longest leaf is, and how far the head reaches from the heart. */
  leaf: number;
  head: number;
}
/** How thick the trunk of a kind is along it, beside its radius, and how much stouter it is where all is chunk. */
const swells: Record<string, (t: number) => number> = {
  palm: (t) => lerp(1.55, 1, smooth(0, 0.09, t)) * lerp(1, 0.8, t),
  treefern: (t) => lerp(1.9, 0.9, smooth(0, 0.35, t)) * lerp(1, 1.35, smooth(0.6, 1, t)),
  datepalm: (t) => lerp(1.25, 1, smooth(0, 0.07, t)) * lerp(1, 1.12, smooth(0.75, 1, t)),
};
const swellOf = (s: Species) => swells[s.id] ?? ((t: number): number => lerp(1.1, 1, t));
const STOUT = 0.6;
const palms = new Map<string, Palm>();
/** How high and how wide a head is for leaves of one metre: what the trunk must be shorter by. */
const headOf = (form: string): { high: number; wide: number } => {
  let high = 0, wide = 0;
  for (const l of whorl(1, 24, HEADS[form])) for (const p of arc({ ...l.bent, veer: 0, at: [0, 0, 0] }, 12).line) (high = Math.max(high, p[1])), (wide = Math.max(wide, Math.sqrt(p[0] * p[0] + p[2] * p[2])));
  return { high, wide };
};
function palmOf(s: Species, variant: number): Palm {
  const key = `${s.id}/${variant}`, kept = palms.get(key);
  if (kept) return kept;
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), crown = (height * s.spread * r.range(0.93, 1.07)) / 2, head = headOf(s.id), leaf = crown / head.wide, top = height - leaf * head.high, trunk = (height * s.girth * r.range(0.9, 1.1)) / 2;
  // it grew towards the light and then up: a palm's lean is all in its lower half
  const lean = top * s.p.lean * r.range(0.5, 1), turn = r.range(0, TAU), wave = r.range(-0.35, 0.35), n = 12;
  const line = Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n, o = lean * (t * (2 - t)) * (1 - 0.15 * t), w = lean * wave * sin(t * PI); return add(add([0, top * t, 0], way(turn), o), way(turn + TAU / 4), w); });
  const thick = postOf(trunk * swellOf(s)(Math.min(1, MET / top)), STOUT) + (s.p.stubs ? 0.03 : 0), solids: Solid[] = [], rise = top * 0.95, pieces = Math.min(3, Math.ceil(lean / 0.7));
  // (one that leans is told in lengths, the first two as high as a man: that is where he meets it)
  const cuts = lean > 0.3 ? [0, 1, 2, ...Array.from({ length: pieces }, (_, i) => lerp(2, rise, (i + 1) / pieces))] : [0, rise];
  for (let i = 1; i < cuts.length; i++) {
    const [x, , z] = along(line, (cuts[i - 1] + cuts[i]) / 2 / top);
    solids.push({ shape: 'cylinder', at: [x, cuts[i - 1], z], radius: thick, height: cuts[i] - cuts[i - 1] });
  }
  const p: Palm = { trunk, plant: { species: s.id, variant, height, trunk: thick, crown: crown + Math.sqrt(line[n][0] * line[n][0] + line[n][2] * line[n][2]), clear: top - leaf * 0.25, solids }, line, leaf, head: crown };
  palms.set(key, p);
  return p;
}
const along = (line: P3[], t: number): P3 => { const x = clamp(t) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)); return between(line[i], line[i + 1], x - i); };

/** A trunk of stacked rings, each a little wider at its top, as the scars of old leaves leave it. */
function ringed(out: Sink, line: P3[], rings: number, sides: number, r: (t: number) => number, step: number, moves: (t: number) => P3, dark = 0.78): void {
  const at: P3[] = [], radii: number[] = [], tone: number[] = [];
  for (let i = 0; i < rings; i++) for (const k of step ? [0, 0.86] : [0]) {
    const t = (i + k) / rings;
    at.push(along(line, t)), radii.push(r(t) * (1 - step + 2 * step * k)), tone.push((k ? 1.08 : dark) * lerp(0.78, 1, smooth(0, 0.12, t)));
  }
  at.push(along(line, 1), add(along(line, 1), UP, r(1) * 0.9)), radii.push(r(1), 0), tone.push(0.8, 0.5);
  out.tube(at, radii, sides, (i) => moves(i / (at.length - 1)), (i) => grey(tone[i]));
}
/** A trunk with the bases of cut leaves standing out of it like shingles turned upside down, in crossing spirals. */
function stubbed(out: Sink, line: P3[], n: number, sides: number, r: (t: number) => number, size: number, moves: (t: number) => P3): void {
  const m = 6, tall = apart(line[0], line[line.length - 1]);
  out.tube([...Array.from({ length: m + 1 }, (_, i) => along(line, i / m)), add(line[line.length - 1], UP, r(1) * 0.8)], [...Array.from({ length: m + 1 }, (_, i) => r(i / m) * 0.94), 0], sides, (i) => moves(Math.min(1, i / m)), () => grey(0.5));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, foot = along(line, t), o = way(i * GOLD), x = way(i * GOLD + TAU / 4), rad = r(t), w = rad * size, h = Math.min((tall / n) * 7, w * 1.5), lit = lerp(0.72, 1.05, smooth(0, 0.12, t)), base = add(foot, UP, -h * 0.5), top = add(foot, UP, h * 0.5), edge = rad * (1.1 + 0.07 * ((i * 7) % 3));
    const v = (at: P3, wide: number, off: number, n0: P3, tone: number): number => out.vertex(add(add(at, o, off), x, wide), n0, [wide * 2, at[1]], grey(tone * lit), moves(t)), f = out.count, face = add([0, 0, 0], o), up: P3 = [o[0] * 0.3, 0.95, o[2] * 0.3];
    v(base, 0, rad * 0.9, face, 0.62), v(foot, w * 0.62, rad * 0.94, add(face, x, 0.7), 0.85), v(foot, -w * 0.62, rad * 0.94, add(face, x, -0.7), 0.85), v(top, w * 0.34, edge, add(face, x, 0.4), 1.12), v(top, -w * 0.34, edge, add(face, x, -0.4), 1.12);
    v(top, w * 0.34, edge, up, 1.25), v(top, -w * 0.34, edge, up, 1.25), v(top, 0, rad * 0.88, up, 0.45);
    // (way(turn + a quarter) runs anticlockwise from above, so `x` is to the right of one who looks at the trunk)
    out.tri(f, f + 1, f + 2), out.tri(f + 1, f + 3, f + 2), out.tri(f + 3, f + 4, f + 2), out.tri(f + 5, f + 7, f + 6);
  }
}

const leafy = (s: Species, k: Kit, a: Arc, wide: number, roll: number, age: number, sway: number): Along => {
  const total = a.gone[a.gone.length - 1], tone = lerp(1.06, 0.72, age) * (0.92 + 0.16 * roll);
  return {
    wide: () => wide,
    fold: () => s.p.fold * (1 - age * 0.7),
    hang: (t) => s.p.hang * (0.4 + 0.6 * age) * smooth(0, 0.35, t),
    // (dark where the leaves crowd at the heart)
    tint: (t, off) => grey(tone * lerp(0.5, 1, smooth(0, 0.45, t)) * lerp(1, 0.94, off)),
    moves: (t) => [sway + total * 0.06 * t * t, total * 0.03 * t * (k.lod ? 0.6 : 1), roll],
  };
};
/** The outline of a palm's leaf as a shape: a bare stalk, widest a little past it, and a point. */
const palmish = (wide: number, stalk = 0.12) => (t: number): number => wide * smooth(stalk * 0.4, stalk + 0.22, t) * pow(Math.max(0, 1 - pow(t, 3.2)), 0.7);

const headed: Grower = {
  plant: (s, variant) => palmOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, trunk, line, leaf, head } = palmOf(s, variant), k = new Kit(s, variant, look, lod), r = k.dice('leaves'), id = s.id;
    const bark = k.part('bark', { color: s.id === 'treefern' ? '#4a3a2b' : s.id === 'cycad' ? '#6a553e' : s.id === 'datepalm' ? '#7d6549' : '#8d7a60', varies: '#6f5e49', kind: 'matte', surface: s.bark }), leaves = k.leaves(), wood = stout(trunk, STOUT, k.chunk), heart = line[line.length - 1];
    const sway = (t: number): P3 => [p.height * 0.03 * t * t, 0, 0.3], top = sway(1)[0];
    const swell = (t: number): number => stout(trunk * swellOf(s)(t), STOUT, k.chunk);
    const sides = k.at(look.facet ? 6 : k.chunk > 0.7 ? 9 : 10, 5, 3), rows = Math.max(3, Math.round((apart(line[0], heart) / (k.by(0.34, 0.95) * (id === 'cycad' ? 0.6 : 1)))));
    if (lod) bark.tube(Array.from({ length: k.at(0, 5, 2) + 1 }, (_, i) => along(line, i / k.at(0, 5, 2))), Array.from({ length: k.at(0, 5, 2) + 1 }, (_, i) => swell(i / k.at(0, 5, 2))), sides, (i) => sway(i / k.at(0, 5, 2)), (i) => grey(lerp(0.7, 0.95, i / 3)));
    else if (s.p.stubs) stubbed(bark, line, Math.round(k.by(s.p.stubs, s.p.stubs * 0.45)), 8, swell, k.by(0.62, 0.95), sway);
    else ringed(bark, line, clamp(rows, 5, id === 'treefern' ? 12 : 20), sides, swell, id === 'treefern' ? k.by(0.05, 0.08) : k.by(0.035, 0.11), sway);

    // the leaves, from the one that stands to the ones that hang
    const many = Math.round(k.at(k.by(s.p.leaves, s.p.leaves * 0.36), k.by(s.p.leaves * 0.62, s.p.leaves * 0.34), s.layer === 'trees' ? (k.drawn ? Math.min(15, s.p.leaves * 0.62) : Math.min(8, s.p.leaves * 0.42)) : 5)), wide = leaf * s.p.wide * k.by(1, k.drawn ? 1.35 : 1.7) * k.at(1, 1.12, 1.4);
    const steps = k.at(look.facet ? 4 : k.drawn ? 8 : 6, k.drawn ? 4 : 3, 2);
    whorl(k.seed, many, HEADS[id]).forEach((l) => {
      const a = arc({ ...l.bent, long: l.bent.long * leaf, at: add(heart, way(l.bent.turn), wood * lerp(0.25, 0.72, l.age)) }, steps), o = leafy(s, k, a, wide, l.roll, l.age, top);
      if (k.drawn) leafAlong(leaves, a, { ...o, strips: k.at(many * steps * 8 < 2100 ? 2 : 1, 1, 0) });
      else if (lod === 2) leafAlong(leaves, a, { ...o, strips: s.layer === 'trees' ? 1 : 0, wide: (t) => palmish(wide, 0.05)(t) * 0.8 + 0.02 });
      else combAlong(leaves, a, lod ? 3 : Math.max(4, Math.round(s.p.teeth)), { ...o, wide: palmish(wide), cut: 0.55 });
    });
    reach(leaves, heart, head);
    if (lod < 2 && s.p.skirt) {
      const dead = k.part('skirt', { color: '#8a7049', varies: '#6d583c', kind: 'leaf', both: true, ...(k.drawn ? { picture: s.leaf } : {}) }), n = Math.round(k.at(k.by(s.p.skirt, s.p.skirt * 0.5), s.p.skirt * 0.35, 0));
      for (let i = 0; i < n; i++) {
        const turn = i * GOLD + r.range(-0.3, 0.3), a = arc({ at: add(add(heart, UP, -trunk), way(turn), wood * 0.6), turn, rise: -0.5 - 0.3 * roll2(k.seed, i, 51), bend: 0.95, late: 0.6, long: leaf * lerp(0.4, 0.62, roll2(k.seed, i, 50)) }, k.at(4, 2, 1)), o = leafy(s, k, a, wide * 0.62, roll2(k.seed, i, 52), 0.8, top);
        k.drawn ? leafAlong(dead, a, { ...o, hang: () => 0.6 }) : combAlong(dead, a, 4, { ...o, wide: palmish(wide * 0.62), cut: 0.5 });
      }
    }
    if (lod < 2) (fruits[id] ?? (() => {}))(k, heart, wood, leaf, top);
    return k.mesh({ height: p.height });
  },
};
const fruits: Record<string, (k: Kit, heart: P3, r: number, leaf: number, sway: number) => void> = {
  palm(k, heart, r, _leaf, sway) {
    const nuts = k.part('nuts', { color: k.chunk > 0.5 ? '#7a4c28' : '#7f7a35', varies: '#8c5a2e', kind: 'matte' }), n = k.at(k.chunk > 0.7 ? 4 : 6, 3, 0), size = k.by(0.15, 0.3);
    nuts.moves = [sway, 0, 0.3];
    for (let i = 0; i < n; i++) {
      const at = add(add(heart, way(i * GOLD + 0.5), r * 0.75 + size * (0.8 + 0.5 * roll2(k.seed, i, 61))), UP, -size * (0.6 + 1.6 * roll2(k.seed, i, 62)));
      mass(nuts, at, [size, 0, 0], [0, size * 1.2, 0], [0, 0, size], k.lod || k.look.facet ? 0 : 1, { tint: (q) => grey(lerp(0.55, 1.1, smooth(at[1] - size, at[1] + size, q[1]))) });
    }
  },
  datepalm(k, heart, r, leaf, sway) {
    const fruit = k.part('dates', { color: '#b06c2a', varies: '#7d431f', kind: 'matte' }), n = k.at(Math.round(k.by(8, 4)), 4, 0);
    fruit.moves = [sway, 0.02, 0.6];
    for (let i = 0; i < n; i++) {
      const turn = i * GOLD, a = arc({ at: add(heart, way(turn), r * 0.6), turn, rise: 0.35, bend: 1.9, long: leaf * 0.34 }, 2), end = a.line[2], w = k.by(0.12, 0.25), tall = k.by(3, 1.9);
      if (!k.lod) fruit.tube(a.line, [0.03, 0.025, 0.02], 3);
      // (a besom of strings, each hung with dates: narrow where it is tied, ragged below)
      mass(fruit, add(end, UP, -w * tall * 0.75), [w, 0, 0], [0, w * tall, 0], [0, 0, w], k.lod || k.look.facet ? 0 : 1, { lump: (v) => (1 - 0.35 * clamp(v[1])) * (1 + k.by(0.5, 0) * (roll2(k.seed + i, Math.round(v[0] * 9), Math.round(v[2] * 9)) - 0.5)), tint: (q) => grey(lerp(1.15, 0.6, smooth(end[1] - w * tall * 1.7, end[1], q[1])) * (1 + k.by(0.5, 0) * (roll2(k.seed, Math.round(q[1] * 31), Math.round((q[0] + q[2]) * 31)) - 0.5))) });
    }
  },
  treefern(k, heart, r, leaf, sway) {
    // young leaves, still rolled up
    if (k.lod) return;
    const young = k.part('croziers', { color: '#8c7a3c', varies: '#6f8a3a', kind: 'matte' }), n = k.chunk > 0.7 ? 3 : 5;
    for (let i = 0; i < n; i++) crozier(young, add(heart, way(i * GOLD + 1), r * 0.4), i * GOLD + 1, leaf * lerp(0.24, 0.42, roll2(k.seed, i, 70)), k.by(0.035, 0.08), 6, sway);
  },
  cycad(k, heart, r, leaf) {
    // the cone it bears instead of flowers
    const cone = k.part('cone', { color: '#b5803a', varies: '#a35f2c', kind: 'matte' }), h = leaf * 0.3, w = r * 0.5, rows = k.lod ? 2 : 5, sides = k.lod ? 4 : 8;
    skin(cone, Array.from({ length: rows + 1 }, (_, j) => hoop(add(heart, UP, h * (j / rows)), sides, (i) => (j === rows ? 0 : w * sin(0.75 + (j / rows) * 2.2) * (1 + ((i + j) % 2 && !k.lod ? 0.12 : 0))))), { round: true, tint: (j, i) => grey(((i + j) % 2 ? 1.1 : 0.7) * lerp(0.7, 1, j / rows)) });
  },
};
registerGrower('palm', headed);
