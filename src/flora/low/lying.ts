// What is dead and lies, and the towers of termites: logs, stumps, driftwood.
import type { P3, Solid } from '../../geom';
import { clamp, cos, lerp, PI, pow, sin, smooth, TAU } from '../../maths';
import { cross, unit, type Sink } from '../../mesh/build';
import { noise3, type Noise3 } from '../../noise';
import { hash, roll2, stream } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { add, apart, arc, between, button, dyed, GOLD, grey, hoop, Kit, leafAlong, mass, ratio, skin, UP, way } from './kit';

const BARK = '#5e4a38', WOOD = '#b08a5a', MOSS = '#5f7a30';
/** A sawn or broken face: rings of the year, dark at the pith and the bark. `off` puts each point of it out along the grain: splinters, or a rotten hollow. */
function face(out: Sink, rim: P3[], mid: P3, n: P3, rings: number, off: (k: number, i: number) => number, tone: (k: number) => number, flip: boolean): void {
  const w = rim.length, rows = Array.from({ length: rings + 1 }, (_, j) => rim.map((p, i) => add(between(p, mid, j / rings), n, off(j / rings, i % (w - 1)))));
  skin(out, flip ? rows.map((r) => r.slice().reverse()) : rows, { round: true, uv: (j, i) => [rows[j][i][0] + rows[j][i][2], rows[j][i][1]], tint: (j) => grey(tone(j / rings)) });
}

// ---- a log -----------------------------------------------------------------------------------------------
interface Log {
  plant: Plant;
  long: number;
  /** Its middle line and how thick it is along it. */
  line: P3[];
  r: number[];
  stubs: { t: number; turn: number; long: number; r: number }[];
}
const logs = new Map<string, Log>();
function logOf(s: Species, variant: number): Log {
  const key = `${s.id}/${variant}`, kept = logs.get(key);
  if (kept) return kept;
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), long = height * s.spread * r.range(0.85, 1.1), r0 = height * 0.45, n = 7, bow = r.range(-0.05, 0.05) * long, line: P3[] = [], radii: number[] = [];
  // it lies along x, its foot at the left, sunk a little where it has lain
  for (let i = 0; i <= n; i++) { const t = i / n, rad = r0 * lerp(1, 0.78, t) * (1 + 0.05 * (r() - 0.5)); radii.push(rad), line.push([(t - 0.5) * long, rad - r0 * 0.06, bow * sin(t * PI)]); }
  const stubs = Array.from({ length: 3 }, (_, i) => ({ t: 0.32 + 0.22 * i + r.range(-0.06, 0.06), turn: [0.9, -0.75, 0.2][i] + r.range(-0.35, 0.35), long: r0 * r.range(0.25, 0.75), r: r0 * r.range(0.18, 0.28) })), solids: Solid[] = [], boxes = Math.max(2, Math.round(long / 1.2));
  for (let i = 0; i < boxes; i++) { const t = (i + 0.5) / boxes, x = t * n, q = Math.min(n - 1, Math.floor(x)), c = between(line[q], line[q + 1], x - q), rad = lerp(radii[q], radii[q + 1], x - q); solids.push({ shape: 'box', at: [c[0], 0, c[2]], size: [long / boxes, c[1] + rad * 0.97, rad * 1.7], yaw: 0 }); }
  const made: Log = { plant: { species: s.id, variant, height, trunk: r0, crown: long / 2, clear: 0, solids }, long, line, r: radii, stubs };
  logs.set(key, made);
  return made;
}
const log: Grower = {
  plant: (s, variant) => logOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, line, r, stubs } = logOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, bark = k.part('bark', { color: BARK, varies: '#6f5b47', kind: 'matte', surface: s.bark }), sides = k.at(few || look.facet ? 9 : 14, 7, 5), n = k.at(few ? 5 : 7, 4, 1), knots = noise3(hash(k.seed, 'bark')), moss = ratio(MOSS, BARK), hollow = variant % 3 === 1, rough = look.rough * (lod ? 0.3 : 1);
    const green = (y: number, x: number, z: number, up: number): number => smooth(0.25, 0.7, up * 0.75 + 0.95 * knots(x * 1.4 + 4, y * 2, z * 2.2)) * 0.92;
    const at = (i: number): { c: P3; r: number } => { const x = (i / n) * 7, q = Math.min(6, Math.floor(x)); return { c: between(line[q], line[q + 1], x - q), r: lerp(r[q], r[q + 1], x - q) }; }, X: P3 = [0, 1, 0], Y: P3 = [0, 0, 1];
    const rows = Array.from({ length: n + 1 }, (_, i) => { const { c, r: rad } = at(i); return hoop(c, sides, (j, a) => rad * (1 + rough * (0.045 * (j % 2 ? 1 : -1) + 0.2 * knots(c[0] * 1.1, cos(a) * 1.5, sin(a) * 1.5))) * (i === 0 ? 1.08 : 1), X, Y); });
    // the ends: one sawn or snapped in splinters, the other rotted hollow
    skin(bark, rows, { round: true, tint: (i, j) => { const q = rows[i][j], u = cos((j / sides) * TAU); return between(grey(lerp(0.5, 1, smooth(-0.9, 0.5, u))), dyed(moss, lerp(0.85, 1.1, roll2(k.seed, i, j % sides))), green(q[1], q[0], q[2], u) * ((look.leaves === 'facets' || look.leaves === 'shards') && u < 0.4 ? 0 : 1)); } });
    const wood = k.part('wood', { color: WOOD, varies: '#a5804f', kind: 'matte', surface: 'deadwood' }), ends = lod ? 1 : few ? 3 : 4;
    for (const [i, dir] of [[0, -1], [n, 1]] as [number, number][]) {
      const { c, r: rad } = at(i), snapped = i === n && !few, pit = hollow && i === 0 && !lod;
      face(wood, rows[i], c, [dir, 0, 0], ends, (q, j) => (pit ? -rad * 1.3 * smooth(0.18, 0.6, q) : snapped && !lod ? rad * 0.5 * (roll2(k.seed, Math.round(q * 9), j) - 0.3) * smooth(0, 0.3, q) * (1 - 0.5 * q) : 0), (q) => (pit ? lerp(0.95, 0.12, smooth(0.15, 0.7, q)) : lod ? 0.9 : [0.62, 1.12, 0.84, 1.08, 0.7][Math.round(q * ends)]), dir < 0);
    }
    if (lod === 2) return k.mesh(p);
    for (const b of stubs.slice(0, k.at(3, 1, 0))) {
      const { c, r: rad } = at(b.t * n), d = unit([0.35, cos(b.turn), sin(b.turn) * 1.1]), foot = add(c, d, rad * 0.7), tip = add(foot, d, b.long + rad * 0.3);
      bark.tube([foot, add(foot, d, rad * 0.4), tip], [b.r * 1.35, b.r, b.r * 0.82].map((v) => v * k.by(1, 1.25)), k.at(6, 4, 3), undefined, (q) => dyed(q ? [1, 1, 1] : [0.6, 0.6, 0.6], 0.9));
      if (!lod) button(wood, tip, d, b.r * 0.84 * k.by(1, 1.25), 6, look.leaves === 'cards' ? 0.7 : 0.08, grey(0.7));
    }
    if (!lod) {
      // brackets of fungus up one side, and cushions of moss
      const fungus = k.part('fungus', { color: '#c98a4c', varies: '#d9b07a', kind: 'matte', surface: 'fungus' }), many = few ? 3 : 7;
      for (let i = 0; i < many; i++) {
        const t = 0.12 + 0.05 * i + 0.1 * roll2(k.seed, i, 61) + (variant % 2) * 0.35, { c, r: rad } = at(t * n), a = 0.95 + 0.55 * roll2(k.seed, i, 62), q: P3 = add(c, [0, cos(a), sin(a)], rad * 0.96), z = p.height * k.by(0.13, 0.2) * (0.65 + 0.6 * roll2(k.seed, i, 63)), f = fungus.count, m = few ? 5 : 6;
        fungus.vertex(add(q, [0, z * 0.12, 0]), UP, [0, 0], grey(0.6)), fungus.vertex(add(q, [0, -z * 0.24, 0]), [0, -1, 0], [0, 0], grey(0.45));
        for (let j = 0; j <= m; j++) { const w = (j / m) * PI, e = add(q, [cos(w) * z, 0, sin(w) * z * 0.8]); fungus.vertex(e, unit([cos(w) * 0.4, 0.9, sin(w) * 0.4]), [0, 0], grey(1.15)), fungus.vertex(e, unit([cos(w) * 0.4, -0.7, sin(w) * 0.4]), [0, 0], grey(0.8)); }
        for (let j = 0; j < m; j++) fungus.tri(f, f + 4 + j * 2, f + 2 + j * 2), fungus.tri(f + 1, f + 3 + j * 2, f + 5 + j * 2);
      }
      const cushions = k.part('moss', { color: MOSS, varies: '#75883c', kind: 'matte', surface: 'moss' });
      for (let i = 0; i < (few ? 3 : 6); i++) {
        const { c, r: rad } = at((0.15 + 0.7 * roll2(k.seed, i, 65)) * n), a = (roll2(k.seed, i, 66) - 0.5) * 1.5, z = rad * lerp(0.35, 0.75, roll2(k.seed, i, 67)), u: P3 = [0, cos(a), sin(a)];
        mass(cushions, add(c, u, rad * 0.93), [z * 1.5, 0, 0], dyed(u, rad * k.by(0.13, 0.2)), dyed(cross([1, 0, 0], u), z), look.facet ? 0 : 1, { lump: (w) => 1 + 0.25 * knots(w[0] * 2 + i * 7, w[1], w[2] * 2), tint: (_, m) => grey(lerp(0.6, 1.1, m[1] * 0.5 + 0.5)) });
      }
      if (k.drawn && look.leaves === 'cards') {
        // a fern or two has seeded on it
        const fern = k.part('fern', { color: '#5f8f38', turns: ['#8fb548', '#5f8f38', '#7d8c3a', '#6a7a3c'], kind: 'leaf', both: true, picture: 'fern' }), { c, r: rad } = at((0.35 + 0.3 * roll2(k.seed, 9, 70)) * n), at0 = add(c, UP, rad * 0.95);
        for (let i = 0; i < 7; i++) leafAlong(fern, arc({ at: at0, turn: i * GOLD, rise: 1.15 - 0.07 * i, bend: 1.5, long: p.height * 0.62 }, 3), { wide: () => p.height * 0.24, strips: 0, tint: (t) => grey(lerp(0.55, 1, t)), moves: (t) => [0.02 * t, 0.01 * t, roll2(k.seed, i, 71)] });
      }
    }
    return k.mesh(p);
  },
};

// ---- a stump ---------------------------------------------------------------------------------------------
const stumpOf = (s: Species, variant: number): Plant => {
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), trunk = (height * s.girth * r.range(0.85, 1.15)) / 2;
  return { species: s.id, variant, height, trunk, crown: (height * s.spread * r.range(0.95, 1.05)) / 2, clear: 0, solids: [{ shape: 'cylinder', at: [0, 0, 0], radius: trunk * 1.05, height: height * 0.86 }] };
};
const stump: Grower = {
  plant: stumpOf,
  mesh(s, variant, { look, lod }) {
    const p = stumpOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, roots = 5 + (variant % 3), bark = k.part('bark', { color: BARK, varies: '#6f5b47', kind: 'matte', surface: s.bark }), wood = k.part('wood', { color: WOOD, varies: '#a5804f', kind: 'matte', surface: 'deadwood' }), sides = k.at(few || look.facet ? roots * 2 : roots * 4, roots * 2, 6), moss = ratio(MOSS, BARK), knots = noise3(hash(k.seed, 'bark')), turn0 = roll2(k.seed, 0, 1) * TAU;
    // the roots run out from it as ridges; the wood was cut from one side and tore away at the other
    const cutY = p.height * 0.86, ridge = (a: number): number => pow(0.5 + 0.5 * cos((a - turn0) * roots), 1.6), hs = k.at([-0.06, 0.03, 0.12, 0.3, 0.62, 1], [-0.06, 0.1, 0.35, 1], [-0.04, 0.3, 1]), flare = k.at([1, 0.86, 0.5, 0.2, 0.05, 0], [1, 0.55, 0.15, 0], [0.9, 0.2, 0]), step = (a: number): number => (cos(a - turn0 - 1) > 0.35 ? 0.13 : 0);
    const rows = hs.map((h, j) => hoop([0, Math.max(h, 0) * cutY + Math.min(0, h) * p.height, 0], sides, (_, a) => (p.trunk + (p.crown - p.trunk) * flare[j] * lerp(0.3, 1, ridge(a))) * (1 + (lod ? 0 : look.rough) * 0.09 * knots(cos(a) * 3, h * 2, sin(a) * 3)) * (j === hs.length - 1 ? 0.97 : 1)));
    rows[rows.length - 1] = rows[rows.length - 1].map((q, i) => add(q, UP, -cutY * step((i / sides) * TAU)));
    skin(bark, rows, { round: true, tint: (j, i) => { const a = (i / sides) * TAU, u = smooth(-0.4, 0.9, cos(a - turn0 + 2)) * (1 - 0.45 * hs[j]) * smooth(-0.15, 0.3, knots(cos(a) * 2.4, hs[j] * 3, sin(a) * 2.4)); return between(grey(lerp(0.55, 1, smooth(0, 0.6, hs[j])) * lerp(0.72, 1.08, ridge(a))), dyed(moss, 0.95), u * 0.95); } });
    const top = rows[rows.length - 1], rings = lod ? 1 : few ? 3 : 5;
    face(wood, top, [0, cutY, 0], UP, rings, () => 0, (q) => (lod ? 0.95 : q === 0 ? 0.55 : q > 0.99 ? 0.62 : Math.round(q * rings) % 2 ? 1.12 : 0.86), false);
    if (!lod) {
      // the strip that tore instead of being cut: a row of splinters
      const m = few ? 4 : 13, across = way(turn0 + 1 + TAU / 4), back = way(turn0 + 1);
      for (let i = 0; i < m; i++) {
        const u = i / (m - 1), mid = 1 - Math.abs(u - 0.5) * 1.5, foot = add(add([0, cutY * 0.94, 0], back, p.trunk * lerp(0.3, 0.42, roll2(k.seed, i, 4))), across, lerp(-0.72, 0.72, u) * p.trunk), high = cutY * 0.06 + (p.height - cutY) * (i === m >> 1 ? 1 : clamp(mid * lerp(0.35, 1.1, roll2(k.seed, i, 5)), 0.15, 1)), w = (p.trunk / m) * k.by(1.15, 1.3), lean = p.trunk * 0.09 * (roll2(k.seed, i, 6) - 0.5), tip = add(add(foot, UP, high), across, lean), wide = add([0, 0, 0], across, w), deep = add([0, 0, 0], back, w * k.by(0.35, 0.7)), f = wood.count;
        // a splinter: broad and thin, and it ends askew
        for (const [x, z, n] of [[-1, -1, -1], [1, -1, -1], [1, 1, 1], [-1, 1, 1]]) wood.vertex(add(add(foot, wide, x), deep, z), unit(add(dyed(back, n), across, x * 0.4)), [0, 0], grey(0.72));
        for (const n of [-1, 1]) wood.vertex(add(tip, wide, -0.55), dyed(back, n), [0, 1], grey(1.2)), wood.vertex(add(add(tip, wide, 0.5), UP, -high * 0.3), dyed(back, n), [1, 1], grey(1.12));
        wood.tri(f, f + 4, f + 1), wood.tri(f + 1, f + 4, f + 5), wood.tri(f + 2, f + 7, f + 3), wood.tri(f + 3, f + 7, f + 6), wood.tri(f + 1, f + 5, f + 2), wood.tri(f, f + 3, f + 6);
      }
    }
    return k.mesh(p);
  },
};

// ---- driftwood -------------------------------------------------------------------------------------------
const driftOf = (s: Species, variant: number): Plant => {
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), crown = (height * s.spread * r.range(0.88, 1.1)) / 2, thick = crown * 0.075;
  return { species: s.id, variant, height, trunk: thick, crown, clear: 0, solids: [{ shape: 'box', at: [-crown * 0.05, 0, 0], size: [crown * 1.4, height * 0.4, crown * 0.24], yaw: 0 }] };
};
const driftwood: Grower = {
  plant: driftOf,
  mesh(s, variant, { look, lod }) {
    const p = driftOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, wood = k.part('bark', { color: '#b3a894', varies: '#9c8f7d', kind: 'matte', surface: s.bark }), r = (i: number, j: number) => roll2(k.seed, i, j), wave = noise3(hash(k.seed, 'grain')), fat = k.by(1, 1.4), T = p.trunk * fat, flip = variant % 2 ? -1 : 1;
    // the trunk lies along x and lifts at one end, where a fork or two of it reach up; at the other its roots stand like a hand
    const n = 6, spine = Array.from({ length: n + 1 }, (_, i): P3 => { const t = i / n; return [lerp(-0.78, 0.7, t) * p.crown, T * lerp(1.1, 0.75, t) + p.height * 0.12 * smooth(0.45, 1, t), flip * p.crown * 0.1 * sin(t * 4.4 + r(0, 1))]; }), tone = (q: P3, v = 1): P3 => grey(v * lerp(0.6, 1.08, smooth(0, p.height * 0.7, q[1])) * (0.92 + 0.12 * wave(q[0] * 5, q[1] * 5, q[2] * 5)));
    const put = (line: P3[], from: number, to: number, sides: number): void => {
      const l = k.at(line, line.filter((_, i) => i % 2 === 0 || i === line.length - 1), [line[0], line[line.length >> 1], line[line.length - 1]]);
      wood.tube(l, l.map((_, i) => (i === l.length - 1 ? to * 0.25 : lerp(from, to, i / (l.length - 1)) * (lod || few ? 1 : 0.9 + 0.22 * r(i, Math.round(from * 999))))), k.at(sides, 4, 3), undefined, (i) => tone(l[i]));
    };
    put(spine, T * 1.15, T * 0.5, few ? 7 : 8);
    if (!lod) button(wood, spine[0], [-1, 0, 0], T * 1.1, 7, 0.5, grey(0.7));
    const limbs = k.at(few ? 3 : 5, 3, 1);
    for (let i = 0; i < limbs; i++) {
      const at = spine[Math.min(n - 1, 3 + (i % 3))], turn = flip * (i % 2 ? -1 : 1) * lerp(0.35, 1.1, r(i, 11)), reach = p.crown * lerp(0.34, 0.6, r(i, 12)), top = i ? p.height * lerp(0.35, 0.85, r(i, 13)) : p.height - T * 0.1, line = Array.from({ length: 5 }, (_, j): P3 => { const t = j / 4, o = way(turn + 0.7 * wave(i * 3.1, t * 1.6, 0.5)); return [at[0] + o[0] * reach * t, at[1] + (top - at[1]) * pow(t, i ? 0.8 : 1.1) + (j && j < 4 ? 0.05 * p.height * wave(t * 4, i, 1.5) : 0), at[2] + o[2] * reach * t]; });
      const over = Math.max(...line.map((q) => Math.sqrt(q[0] * q[0] + q[2] * q[2]))) / (p.crown * 0.99);
      put(over > 1 ? line.map((q): P3 => [at[0] + (q[0] - at[0]) / over, q[1], at[2] + (q[2] - at[2]) / over]) : line, T * lerp(0.7, 0.45, i / 5), T * 0.18, few ? 5 : 6);
    }
    const roots = k.at(few ? 5 : 8, 4, 1);
    for (let i = 0; i < roots; i++) {
      const a = (i / roots) * TAU + r(i, 21), d: P3 = [-0.35 - 0.4 * r(i, 22), cos(a), sin(a)], l = p.crown * lerp(0.14, 0.22, r(i, 23)), at = spine[0], end = add(at, unit(d), l), line = [add(at, [T * 0.8, 0, 0]), add(add(at, unit(d), l * 0.5), [T * 0.25, 0, 0]), add(end, UP, 0.12 * l)].map((q): P3 => [Math.max(q[0], -p.crown), clamp(q[1], T * 0.18, p.height * 0.93), q[2]]);
      put(line, T * 0.6, T * 0.2, 5);
    }
    return k.mesh(p);
  },
};

// ---- termites --------------------------------------------------------------------------------------------
interface Mound {
  plant: Plant;
  spires: { x: number; z: number; high: number; r: number }[];
}
const mounds = new Map<string, Mound>();
function moundOf(s: Species, variant: number): Mound {
  const key = `${s.id}/${variant}`, kept = mounds.get(key);
  if (kept) return kept;
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), crown = (height * s.spread * r.range(0.9, 1.1)) / 2, n = 7 + (variant % 3), spires: Mound['spires'] = [{ x: 0, z: 0, high: height, r: crown * 0.6 }];
  for (let i = 0; i < n; i++) { const t = i * GOLD + r.range(-0.3, 0.3), u = i / (n - 1), high = height * lerp(0.86, 0.24, u) * r.range(0.9, 1.08), w = crown * lerp(0.36, 0.27, u) * r.range(0.9, 1.15), o = way(t), out = (crown - w) * lerp(0.42, 1, pow(u, 0.7)); spires.push({ x: o[0] * out, z: o[2] * out, high, r: w }); }
  const made: Mound = { plant: { species: s.id, variant, height, trunk: crown * 0.6, crown, clear: 0, solids: [{ shape: 'cylinder', at: [0, 0, 0], radius: crown * 0.66, height: height * 0.45 }, { shape: 'cylinder', at: [0, height * 0.45, 0], radius: crown * 0.42, height: height * 0.45 }] }, spires };
  mounds.set(key, made);
  return made;
}
const termites: Grower = {
  plant: (s, variant) => moundOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, spires } = moundOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, earth = k.part('earth', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte', surface: s.bark }), lump: Noise3 = noise3(hash(k.seed, 'lumps'));
    const show = k.at(few ? spires.slice(0, 6) : spires, spires.filter((_, i) => i < 2 || i % 2 === 0).slice(0, 5), [0, 4, 5].map((i) => spires[i])), H = p.height;
    show.forEach((c, q) => {
      const sides = k.at(few || look.facet ? 8 : q > 3 ? 9 : 12, 6, 4), rows = k.at(few || look.facet ? 5 : q ? 6 : 9, 4, 2), lean = q ? 0.2 : 0.03;
      const prof = (t: number): number => (t > 0.995 ? 0 : pow(1 - pow(t, 2.6), 0.55) * lerp(1, 0.62, smooth(0, 0.8, t)) + 0.14 * (1 - smooth(0, 0.25, t)));
      const rings = Array.from({ length: rows + 1 }, (_, j) => { const t = 1 - pow(1 - j / rows, 1.35), y = t * c.high; return hoop([c.x * (1 - lean * t), y - (j ? 0 : 0.04), c.z * (1 - lean * t)], sides, (i, a) => c.r * prof(t) * (1 + (lod ? 0.4 : 1) * lerp(0.13, 0.26, look.rough) * (1.7 * lump((cos(a) * c.r) / H * 6 + q * 9, (y / H) * 3.4, (sin(a) * c.r) / H * 6) + 0.3 * (i % 2 ? 1 : -1) * smooth(0, 0.3, t)))); });
      skin(earth, rings, { round: true, tint: (j, i) => { const a = rings[j][i], y = a[1] / H; let near = 1; for (const o of show) if (o !== c && a[1] < o.high) near = Math.min(near, apart([a[0], 0, a[2]], [o.x, 0, o.z]) / (o.r * (1 - 0.6 * (a[1] / o.high)))); return grey(lerp(0.55, 1.08, smooth(0, 0.7, y)) * lerp(0.5, 1, clamp(near)) * (0.94 + 0.12 * roll2(k.seed + q, j, i % sides))); } });
    });
    return k.mesh(p);
  },
};
registerGrower('log', log);
registerGrower('stump', stump);
registerGrower('driftwood', driftwood);
registerGrower('termites', termites);
