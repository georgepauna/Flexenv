// What is jointed or woven: a stand of bamboo, the giant horsetails of the coal forests, and a tumbleweed.
import type { P3 } from '../../geom';
import { clamp, cos, lerp, pow, sin, smooth, TAU } from '../../maths';
import { cross, unit } from '../../mesh/build';
import { noise3 } from '../../noise';
import { hash, roll2, stream } from '../../rng';
import { registerGrower } from '../registry';
import type { Grower, Plant, Species } from '../types';
import { about, add, arc, between, MET, dot, dyed, GOLD, grey, Kit, leafAlong, mass, postOf, sliver, spray, square, stout, UP, way } from './kit';

// ---- bamboo ----------------------------------------------------------------------------------------------
interface Culm {
  line: P3[];
  r: number;
}
const stands = new Map<string, { plant: Plant; culms: Culm[] }>();
function standOf(s: Species, variant: number): { plant: Plant; culms: Culm[] } {
  const key = `${s.id}/${variant}`, kept = stands.get(key);
  if (kept) return kept;
  const seed = hash(variant, s.id), r = stream(seed, 'size'), height = r.range(...s.height), crown = (height * s.spread * r.range(0.92, 1.08)) / 2, ring = height * 0.055, n = 17, culms: Culm[] = [];
  // the outer ones lean out and hang over at the tip; the middle one is the tallest
  for (let i = 0; i < n; i++) {
    const u = Math.sqrt(i / n), turn = i * GOLD + (roll2(seed, i, 1) - 0.5) * 0.6, tall = lerp(1, 0.78, u) * lerp(0.86, 1, i ? roll2(seed, i, 2) : 0.6), a = arc({ at: add([0, -0.05, 0], way(turn), ring * u), turn: turn + (roll2(seed, i, 3) - 0.5), rise: lerp(1.52, 1.4, u), bend: lerp(0.55, 1.25, u) * (0.75 + 0.5 * roll2(seed, i, 4)), late: 2.6, long: 1 }, 12);
    culms.push({ line: a.line.map((q): P3 => [q[0], q[1] * tall, q[2]]), r: height * 0.0052 * lerp(0.75, 1.1, roll2(seed, i, 5)) });
  }
  let top = 0, wide = 0;
  for (const c of culms) for (const q of c.line) (top = Math.max(top, q[1])), (wide = Math.max(wide, Math.sqrt(q[0] * q[0] + q[2] * q[2])));
  for (const c of culms) c.line = c.line.map((q, i): P3 => { const l = Math.sqrt(q[0] * q[0] + q[2] * q[2]) || 1, k = (l + (crown * 0.9 - ring) * pow(i / 12, 1.45) * (l / wide)) / l; return [q[0] * k, i ? (q[1] / top) * height * 0.985 : -0.05, q[2] * k]; });
  const made = { plant: { species: s.id, variant, height, trunk: ring, crown, clear: height * s.clear, solids: [{ shape: 'cylinder' as const, at: [0, 0, 0] as P3, radius: ring * 0.8, height: height * 0.6 }] }, culms };
  stands.set(key, made);
  return made;
}
const on = (line: readonly P3[], t: number): P3 => { const x = clamp(t) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)); return between(line[i], line[i + 1], x - i); };
const bamboo: Grower = {
  plant: (s, variant) => standOf(s, variant).plant,
  mesh(s, variant, { look, lod }) {
    const { plant: p, culms } = standOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, show = culms.slice(0, k.at(few ? 7 : Math.round(k.by(15, 10)), k.drawn ? 8 : 6, k.drawn ? 8 : 6)), cane = k.part('bark', { color: '#8a9c48', varies: '#b0a550', kind: 'matte', surface: s.bark }), leaves = k.leaves(), sway = (t: number): number => p.height * 0.075 * t * t, fat = k.by(1, 2.6);
    for (const [q, c] of show.entries()) {
      // a joint every so often: a pale ring under a dark one
      const joints = k.at(few ? 7 : 8, 3, 1), line: P3[] = [], radii: number[] = [], tone: number[] = [], taper = (t: number) => c.r * fat * k.at(1, 1.3, 2.2) * lerp(1, 0.28, pow(t, 1.4));
      if (lod) for (let i = 0; i <= joints; i++) line.push(on(c.line, i / joints)), radii.push(taper(i / joints)), tone.push(lerp(0.6, 1, i / joints));
      else for (let i = 0; i <= joints; i++) {
        const t = pow(i / joints, 0.92) * (few ? 0.92 : 1), dark = lerp(0.62, 1, smooth(0, 0.25, t));
        if (i) line.push(on(c.line, t - 0.006)), radii.push(taper(t) * (few ? 0.92 : 1)), tone.push(0.95 * dark);
        if (i < joints) line.push(on(c.line, t + 0.002)), radii.push(taper(t) * (few ? 1.32 : 1.3)), tone.push(1.3 * dark);
      }
      if (lod === 2) { sliver(cane, line[0], line[1], taper(0) * 0.8, [0.6, 1], [sway(1), 0, roll2(k.seed, q, 6)]); continue; }
      cane.tube(line, radii, k.at(few ? 6 : q < 9 ? 5 : 4, 3, 3), (i) => [sway(i / (line.length - 1)), 0, roll2(k.seed, q, 6)], (i) => grey(tone[i]));
    }
    if (k.drawn) {
      const total = Math.round(k.at(k.by(400, 440), 185, 36)), size = p.height * 0.105 * k.by(1, 1.2) * k.at(1, 1.7, 2.8);
      for (let i = 0; i < total; i++) {
        const c = culms[i % culms.length], u = roll2(k.seed, i, 10), t = lerp(0.42, 1, 1 - pow(u, 1.25) * 0.98), at = on(c.line, t), turn = i * GOLD + roll2(k.seed, i, 11), o = way(turn), away = at[0] * at[0] + at[2] * at[2] > 0.01 ? unit([at[0], 0, at[2]]) : o, d = unit(add(add(o, away, 0.35), UP, lerp(0.35, -0.75, roll2(k.seed, i, 12)))), reach = size * k.at(0.42, 0.42, 0.25) * roll2(k.seed, i, 13), foot = add(add(at, o, reach), d, lod ? -size * 0.35 : 0), out = unit(add(add(away, o, 0.5), UP, 0.35)), c1 = cross(d, out), v = lerp(0.5, 1.08, smooth(0.3, 1, foot[1] / p.height)) * (0.88 + 0.24 * roll2(k.seed, i, 14)), phase = roll2(k.seed, i % culms.length, 6);
        spray(leaves, foot, d, about(dot(c1, c1) > 0.02 ? unit(c1) : square(d), d, (roll2(k.seed, i, 15) - 0.5) * 1.5), size, size * 0.8, out, grey(v * 0.7), grey(v), [sway(t), 0, phase], [sway(t) + 0.03, 0.05, phase]);
      }
      return k.mesh(p);
    }
    // sprays of a few long leaves at the upper joints; far off they run together into a plume
    if (lod === 2) show.forEach((c, q) => {
      for (const [j, t] of [0.97, 0.74].entries()) for (let i = 0; i < 3; i++) {
        const roll = roll2(k.seed + q, j, i + 20), long = p.height * 0.21 * lerp(0.8, 1.1, roll) * (j ? 1 : 0.85), a = arc({ at: on(c.line, t * (few ? 0.92 : 1)), turn: i * GOLD + q + j, rise: lerp(0.75, 0.1, roll), bend: 1.35, long }, 2), first = leaves.count, v = lerp(0.72, 1.08, t) * (0.9 + 0.2 * roll);
        for (const [n, b, l] of [[0, 0, 0.6], [1, 1, 0.95], [2, 0, 1.05], [1, -1, 0.95]]) leaves.vertex(add(a.line[n], a.side[n], b * long * 0.17), a.up[n], [0.5 + b / 2, l], grey(v * l), [sway(t), 0.02, roll2(k.seed, q, 6)]);
        leaves.tri(first, first + 1, first + 2), leaves.tri(first, first + 2, first + 3);
      }
    });
    else show.forEach((c, q) => {
      const tiers = k.at([1, 0.88, 0.75, 0.6], [0.98, 0.74], []);
      for (const [j, t] of tiers.entries()) for (let i = 0; i < k.at(j ? 4 : 5, 4, 0); i++) {
        const roll = roll2(k.seed + q, j, i + 20), long = p.height * k.at(0.17, 0.21, 0) * lerp(0.8, 1.1, roll) * (j ? 1 : 0.85), a = arc({ at: on(c.line, t * (few ? 0.92 : 1)), turn: i * GOLD + q + j, rise: lerp(0.75, 0.1, roll), bend: 1.35, long }, k.at(3, 2, 1)), tone = lerp(0.72, 1.08, t) * (0.9 + 0.2 * roll);
        leafAlong(leaves, a, { wide: (u) => long * 0.27 * k.at(1, 1.75, 1) * (u < 0.35 ? lerp(0.15, 1, u / 0.35) : pow(1 - (u - 0.35) / 0.65, 0.8)), fold: () => 0.3, strips: k.at(1, 0, 0), tint: (u) => grey(tone * lerp(0.6, 1.05, u)), moves: (u) => [sway(t) + 0.03 * u, 0.04 * u, roll2(k.seed, q, 6)] });
      }
    });
    return k.mesh(p);
  },
};

// ---- horsetail -------------------------------------------------------------------------------------------
/** How thick a mast is a part of the way up it. */
const mast = (s: Species, height: number, t: number): number => ((height * s.girth) / 2) * lerp(1, 0.18, pow(t, 1.15)) * lerp(1.25, 1, smooth(0, 0.08, t));
const tailOf = (s: Species, variant: number): Plant => {
  const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height), trunk = postOf(mast(s, height, MET / height), 0.4);
  return { species: s.id, variant, height, trunk, crown: (height * s.spread * r.range(0.93, 1.07)) / 2, clear: height * s.clear, solids: [{ shape: 'cylinder', at: [0, 0, 0], radius: trunk, height: height * 0.8 }] };
};
const horsetail: Grower = {
  plant: tailOf,
  mesh(s, variant, { look, lod }) {
    const p = tailOf(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, stem = k.part('bark', { color: '#6f7d4a', varies: '#8a8050', kind: 'matte', surface: s.bark }), leaves = k.leaves(), joints = 15, sway = (t: number): number => p.height * 0.035 * t * t, bow = way(roll2(k.seed, 1, 1) * TAU), at = (t: number): P3 => add([0, p.height * 0.93 * t, 0], bow, p.height * 0.04 * t * t);
    // joints stand closer the higher up they are
    const y = (i: number): number => 1 - pow(1 - i / joints, 1.25), wide = (t: number): number => stout(mast(s, p.height, t), 0.4, k.chunk), line: P3[] = [], radii: number[] = [], tone: number[] = [];
    if (lod) for (let i = 0; i <= k.at(0, 5, 2); i++) { const t = i / k.at(1, 5, 2); line.push(at(t)), radii.push(wide(t) * k.at(1, 1, 1.4)), tone.push(lerp(0.65, 1, t)); }
    else for (let i = 0; i < joints; i++) {
      const a = y(i), b = y(i + 1), dark = lerp(0.65, 1, smooth(0, 0.2, a));
      line.push(at(a)), radii.push(wide(a) * (i ? 1.16 : 1)), tone.push(0.42 * dark);
      line.push(at(lerp(a, b, 0.14))), radii.push(wide(a) * 0.93), tone.push(1.12 * dark);
      if (i === joints - 1) line.push(at(b)), radii.push(wide(b)), tone.push(1);
    }
    stem.tube(line, radii, k.at(few || look.facet ? 7 : 9, 5, 3), (i) => [sway(line[i][1] / p.height), 0, 0.2], (i) => grey(tone[i]));
    // a whorl of thin branches at every joint of the upper stem, longest in the middle, each itself in joints with whorls of needles
    const from = 5, n = Math.round(k.at(k.by(14, 9), 7, 0));
    if (lod === 2) for (let i = from; i < joints; i++) {
      // far off each whorl is an open umbrella
      const t = y(i), u = (i - from) / (joints - from), r = p.crown * pow(sin(lerp(0.75, 2.75, u)), 0.8), foot = at(t), f = leaves.count, rim = p.height * (k.drawn ? lerp(0.01, 0.05, u) : lerp(0.05, 0.1, u));
      for (let j = 0; j < 5; j++) for (const [q, w] of [[0, 0], [1, 0], [1, 1]] as [number, number][]) { const o = way(((j + w) / 5) * TAU + i * 0.6); leaves.vertex(q ? add(add(foot, o, r), UP, rim) : foot, unit(add(UP, o, 0.7)), [q ? w : 0.5, q], grey(lerp(0.75, 1.05, u) * (q ? 1 : 0.6)), [sway(t), 0, 0.3]); }
      for (let j = 0; j < 5; j++) leaves.tri(f + j * 3, f + j * 3 + 1, f + j * 3 + 2);
    }
    else for (let i = from; i < joints; i++) {
      const t = y(i), u = (i - from) / (joints - from), long = p.crown * 0.92 * pow(sin(lerp(0.75, 2.75, u)), 0.8) * k.at(1, 1.02, 1.06), foot = at(t), r = wide(t);
      for (let j = 0; j < n; j++) {
        const roll = roll2(k.seed, i, j + 30), turn = (j / n) * TAU + i * 0.4 + (roll - 0.5) * 0.14, a = arc({ at: add(foot, way(turn), r * 0.6), turn, rise: lerp(0.35, 1.05, u), bend: lerp(1, 0.15, u), late: 1.1, long: long * lerp(0.92, 1.05, roll) }, k.at(few ? 3 : 4, 2, 1)), v = lerp(0.72, 1.08, u) * (0.9 + 0.2 * roll), moves = (q: number): P3 => [sway(t) + long * 0.06 * q * q, 0.02 * q, roll];
        const w = long * k.by(0.24, k.drawn ? 0.34 : 0.2) * k.at(1, 1.35, 2);
        if (k.drawn) leafAlong(leaves, a, { wide: () => w, fold: () => 0.35, strips: k.at(1, 0, 0), tint: (q) => grey(v * lerp(0.5, 1, smooth(0, 0.4, q))), moves });
        else {
          // (a string of beads, thinner and thinner)
          const m = a.line.length - 1;
          leaves.tube(a.line, a.line.map((_, q) => (q === m ? 0 : w * 0.42 * lerp(0.75, 0.5, q / m) * (q % 2 ? 1.15 : 1))), 3, (q) => moves(q / m), (q) => grey(v * lerp(0.6, 1.05, q / m)));
        }
      }
    }
    // the cone it seeds from
    if (lod < 2) { const cone = k.part('cone', { color: '#a88a4c', kind: 'matte' }), e = at(1), h = p.height * 0.075; cone.moves = [sway(1), 0, 0.2]; mass(cone, add(e, UP, h * 0.42), [h * 0.3 * k.by(1, 1.3), 0, 0], [0, h * 0.58, 0], [0, 0, h * 0.3 * k.by(1, 1.3)], lod || look.facet ? 0 : 1, { tint: (q) => grey(lerp(0.7, 1.1, smooth(e[1], e[1] + h, q[1]))) }); }
    else { const f = leaves.count, e = at(0.93); leaves.vertex(add(e, [0.35, 0, 0]), UP), leaves.vertex(add(e, [-0.18, 0, 0.3]), UP), leaves.vertex(add(e, [-0.18, 0, -0.3]), UP), leaves.vertex([e[0], p.height, e[2]], UP); for (const [a, b] of [[0, 2], [2, 1], [1, 0]]) leaves.tri(f + a, f + b, f + 3); }
    return k.mesh(p);
  },
};

// ---- tumbleweed ------------------------------------------------------------------------------------------
const tumbleweed: Grower = {
  plant(s, variant) {
    const r = stream(hash(variant, s.id), 'size'), height = r.range(...s.height);
    return { species: s.id, variant, height, trunk: height * 0.02, crown: (height * s.spread) / 2, clear: 0, solids: [] };
  },
  mesh(s, variant, { look, lod }) {
    const p = tumbleweed.plant(s, variant), k = new Kit(s, variant, look, lod), few = k.chunk > 0.7, twigs = k.part(k.drawn ? 'twigs' : 'leaves', { color: s.leaves[1], varies: s.leaves[0], kind: 'matte' }), mid: P3 = [0, p.height * 0.5, 0], rx = p.crown, ry = p.height * 0.5, wob = noise3(hash(k.seed, 'weave')), put = (d: P3, r: number): P3 => [d[0] * rx * r, mid[1] + d[1] * ry * r, d[2] * rx * r];
    // hoops of twig thrown round a ball, each a little out of true, and a woven heart that shuts out the light
    const hoops = k.at(few ? 11 : Math.round(k.by(14, 12)), k.drawn ? 5 : 6, 0), steps = k.at(look.facet ? 8 : few ? 11 : 10, 6, 0), thick = p.height * (k.drawn ? k.by(0.004, 0.008) : 0.022) * k.at(1, 1.6, 1);
    for (let q = 0; q < hoops; q++) {
      const u = 1 - (2 * (q + 0.5)) / hoops, a0 = q * GOLD, axis: P3 = [cos(a0) * Math.sqrt(1 - u * u), u, sin(a0) * Math.sqrt(1 - u * u)], x = square(axis), y = cross(axis, x), r = lerp(0.93, few ? 0.8 : 0.66, roll2(k.seed, q, 1)), part = few ? 1 : lerp(0.35, 0.75, roll2(k.seed, q, 3));
      const line = Array.from({ length: steps + 1 }, (_, i): P3 => { const a = (i / steps) * TAU * part + q, d = unit(add(add(add([0, 0, 0], x, cos(a)), y, sin(a)), axis, (few ? 0.6 : 0.9) * wob(cos(a) * 1.3 + q * 5.1, sin(a) * 1.3, q))); return put(d, r * (1 - 0.12 * Math.abs(wob(q * 3.3, cos(a), sin(a))))); });
      if (part === 1) line[steps] = line[0];
      twigs.tube(line, line.map((_, i) => thick * (0.8 + 0.4 * roll2(k.seed, q, i % steps + 9))), 3, undefined, (i) => grey(lerp(0.5, 1.1, smooth(0, p.height, line[i][1])) * lerp(0.8, 1.1, roll2(k.seed, q, 2))));
    }
    if (k.drawn) {
      const card = k.part('leaves', { color: blendTo(s), kind: 'leaf', both: true, picture: 'bare' }), n = k.at(Math.round(k.by(300, 230)), 80, 18), z = p.height * k.at(0.36, 0.44, 0.74);
      for (let i = 0; i < n; i++) {
        const u = 1 - (2 * (i + 0.5)) / n, d: P3 = [cos(i * GOLD) * Math.sqrt(1 - u * u), u, sin(i * GOLD) * Math.sqrt(1 - u * u)], lay = about(square(d), d, roll2(k.seed, i, 5) * TAU), up = unit(add(lay, d, lerp(0.15, 1.1, roll2(k.seed, i, 6)))), at = add(put(d, k.at(lerp(0.45, 0.9, roll2(k.seed, i, 7)), 0.8, 0.72)), up, -z * 0.5), c = cross(up, d), v = lerp(0.5, 1.1, smooth(0, p.height, at[1] + up[1] * z * 0.5));
        spray(card, [at[0], Math.max(at[1], Math.max(0, -up[1] * z)), at[2]], up, unit(c), z, z, d, grey(v * 0.8), grey(v), [0, 0, 0], [0.01, 0.01, roll2(k.seed, i, 8)]);
      }
    } else {
      // (its ends stick out all round, or it would be a ball of string)
      for (let i = 0; i < k.at(34, 12, 0); i++) {
        const u = 1 - (2 * (i + 0.5)) / k.at(34, 12, 1), w = Math.sqrt(1 - u * u), d: P3 = [cos(i * GOLD) * w, u, sin(i * GOLD) * w], lay = about(square(d), d, roll2(k.seed, i, 5) * TAU), a = put(d, 0.6), b = put(unit(add(d, lay, 0.32)), lerp(0.92, 1, roll2(k.seed, i, 6)));
        twigs.tube([a, b], [thick * 1.1, 0], 3, undefined, (q) => grey((q ? 1.2 : 0.7) * lerp(0.75, 1, smooth(0, p.height, b[1]))));
      }
      const heart = k.at(0.68, 0.76, 1);
      mass(twigs, mid, [rx * heart, 0, 0], [0, ry * heart, 0], [0, 0, rx * heart], lod === 2 || look.facet ? k.at(1, 0, 0) : 1, { tint: (_, n) => dyed([0.6, 0.52, 0.42], k.at(0.85, 1, 1.6) * lerp(0.6, 1.1, n[1] * 0.5 + 0.5)) });
    }
    return k.mesh(p);
  },
};
const blendTo = (s: Species): string => s.leaves[2] ?? s.leaves[1];
registerGrower('bamboo', bamboo);
registerGrower('horsetail', horsetail);
registerGrower('tumbleweed', tumbleweed);
