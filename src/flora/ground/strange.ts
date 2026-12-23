// What grows on no world of ours. It is one kind of life and not a heap of odd shapes: a stalk with five ribs that wind as it
// grows; whatever it bears is set the golden angle on from the last; flesh is thin, dusky at the root and paler at the rim;
// a growing tip curls up tight; and it shines where it grows or breathes, along rims, seams and pores.
import type { P3, Solid } from '../../geom';
import { clamp, cos, exp, lerp, pow, sin, smooth, TAU } from '../../maths';
import { cross, unit, type Sink } from '../../mesh/build';
import { across, add, along, arc, between, dim, dome, few, form, give, grow, hex, lathe, linear, mix, over, petals, ribbon, ring, rows, sideOf, skin, stalks, tone, way, type Bunch, type Give, type Put, type Grown, type Stalk } from './parts';

const UP: P3 = [0, 1, 0];
const RIBS = 5;
const GOLD = 2.39996323;
/** Its paints: the hard stalk, the thin flesh, and what shines. */
const stalkOf = (b: Bunch): Put => b.part('stalk', { color: hex(b.s.p.stalk), varies: '#51506a', kind: 'matte', surface: 'chitin' });
const fleshOf = (b: Bunch): Put => b.part('flesh', { color: b.s.leaves[1], varies: b.s.leaves[0], kind: 'leaf', both: true });
const glowOf = (b: Bunch): Put => b.part('glow', { color: hex(b.s.p.glow), varies: hex(b.s.p.glow2), kind: 'glow', both: true });
/** A stalk's thickness in a look. */
const stemOf = (b: Bunch): number => b.stem * (1 + STOUT * b.c);
const own = (b: Bunch, color: number): P3 => over(linear(color), linear(b.s.leaves[1]));
/** So many at each level; a chunky look has fewer near by. */
const at = (b: Bunch, near: number, mid: number, far: number): number => (b.lod === 2 ? far : b.lod === 1 ? mid : few(near, Math.max(mid, Math.round(near * 0.5)), b.c));
/** Sides of a ribbed thing: a whole number of times round its ribs near by. */
const sides = (b: Bunch, near: number, mid: number, far: number): number => (b.lod === 2 ? far : b.lod ? mid : RIBS * (b.c > 0.6 || b.look.facet ? Math.max(2, near - 2) : near));
const bow = (from: P3, to: P3, high: number, n: number, bend: P3): P3[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  return add(add(between(from, to, t), bend, sin(t * TAU / 2)), UP, high * t * (1 - t));
});
/** A stalk with ribs that wind round it and spread at its foot like toes. */
function trunk(b: Bunch, line: readonly P3[], radius: (t: number) => number, round: number, g: Give, o: { toes?: number; wind?: number; deep?: number; from?: number } = {}): void {
  const k = stalkOf(b), n = line.length - 1, deep = (o.deep ?? 0.14) * lerp(0.6, 1, b.look.rough) * (b.lod === 2 ? 0 : 1), wind = o.wind ?? 1.5, toes = o.toes ?? 0;
  // (its foot has rings of its own, or toes would be a cone as high as the first piece of the line, and the wider the fewer pieces a look has)
  const at = [0, ...(toes && b.lod < 2 ? [0.03, 0.07].filter((t) => t < 0.8 / n) : []), ...Array.from({ length: n }, (_, i) => (i + 1) / n)];
  skin(k, rows(at.map((t) => along(line, t).at), (i, a) => {
    const t = at[i], crest = b.lod ? 0 : cos(a * RIBS);
    return radius(t) * k.fat * (1 + deep * crest) * (1 + toes * exp(-t * 16) * (1 + 0.55 * crest));
  }, round, (i) => (b.lod === 2 ? 0 : wind * at[i])), { give: g, tint: (t, u) => dim(mix([1, 1, 1], [1.25, 1.05, 1.2], t), lerp(0.55, 1.12, clamp(t * 1.6 + (o.from ?? 0.05))) * (b.lod ? 1 : lerp(0.72, 1.22, 0.5 + 0.5 * cos(u * TAU * RIBS)))) });
}
/** A line of light in the crease between two ribs of such a stalk. */
function seams(b: Bunch, line: readonly P3[], radius: (t: number) => number, wide: number, from: number, to: number, g: Give, wind = 1.5): void {
  if (b.lod) return;
  const k = glowOf(b), n = line.length - 1, first = Math.round(from * n), last = Math.round(to * n), deep = 0.14 * lerp(0.6, 1, b.look.rough), lines = rows(line, (i) => radius(i / n) * (1 - deep * 0.8), RIBS, (i) => wind * (i / n) + TAU / 2 / RIBS);
  for (let j = 0; j < RIBS; j++) {
    const path = lines.slice(first, last + 1).map((r) => r[j]);
    path.slice(0, -1).forEach((q, i) => {
      const e = path[i + 1], mid = line[first + i], n1 = unit(add(q, mid, -1)), w = (t: number): number => wide * sin(clamp(t, 0.04, 0.96) * (TAU / 2)), side = unit(cross(unit(add(e, q, -1)), n1));
      ribbon(k, [add(q, n1, wide * 0.3), add(e, n1, wide * 0.3)], side, { wide: [w(i / (path.length - 1)), w((i + 1) / (path.length - 1))], tint: () => tone(1), give: g });
    });
  }
}
/** A cap: a thin dome with a wavy rim, gills under it, and a line of light where the two meet. `size` its radius, `high` from rim to crown. */
function cap(b: Bunch, top: P3, axis: P3, size: number, high: number, neck: number, round: number, g: Give, seed: number, great: boolean): void {
  const k = fleshOf(b), { p } = b.s, rim = own(b, p.rim), gill = own(b, p.gill), wave = (a: number): number => (b.lod === 2 ? 0 : cos(a * RIBS + seed) * 0.6 + 0.4 * cos(a * 3 + seed * 2.7)), profile: [number, number, number][] = b.lod === 2 ? [[neck * 0.7, 0.16, 0], [1, -0.02, 0], ...(great ? ([[0.62, 0.72, 0]] as [number, number, number][]) : []), [0, 1, 0]] : great ? [[neck, 0.3, 0], [0.55, 0.14, 0.3], [0.95, -0.1, 1], [1, -0.03, 1], [0.93, 0.26, 0.7], [0.74, 0.62, 0.35], [0.42, 0.9, 0.1], [0, 1, 0]] : [[neck, 0.25, 0], [0.97, -0.08, 1], [1, 0, 1], [0.76, 0.6, 0.4], [0, 1, 0]];
  const [u, v] = across(axis), under = b.lod === 2 ? 1 : great ? 3 : 2, turned = (f: number, y: number, w: number, a: number): P3 => add(add(add(top, axis, high * (y + 0.12 * w * wave(a))), u, cos(a) * size * f * (1 + 0.05 * w * wave(a + 1))), v, sin(a) * size * f * (1 + 0.05 * w * wave(a + 1)));
  skin(k, profile.map(([f, y, w]) => Array.from({ length: round }, (_, j) => turned(f, y, w, (j / round) * TAU))), {
    give: g, flutter: 0.02, up: b.lod === 2 ? 0.35 : 0, tint: (t, w) => {
      const i = Math.round(t * (profile.length - 1)), odd = Math.round(w * round) % 2;
      return i < under ? dim(gill, lerp(0.42, 0.95, i / under) * (b.lod || !odd ? 1 : 0.62)) : dim(mix(rim, tone(1), smooth(0.98, 0.45, profile[i][0])), lerp(0.88, 1.1, (i - under) / Math.max(1, profile.length - under)) * (b.lod || !odd ? 1.05 : 0.93));
    },
  });
  if (b.lod === 2 && !great) return;
  // (seen from far off the line is broader, or it would be lost)
  const wide = [0.05, 0.09, 0.16][b.lod], edge = (y: number): P3[] => Array.from({ length: round }, (_, j) => turned(1.006, -0.045 + y, 1, (j / round) * TAU));
  if (!b.lod || great) skin(glowOf(b), [edge(-wide), edge(0.01)], { give: g, tint: () => tone(1) });
}
/** How much stouter a stalk is where all is chunk. */
const STOUT = 0.18;
/** The height at which a body meets a stalk, metres: what spreads does so towards the ground. */
const MET = 0.6;
/** The way a stalk bends: the second thing its shape is asked (the first is how the wind finds it). */
const bentTo = (g: Grown): number => { const r = g.dice('shape'); r(); return r() * TAU; };
/** The stalk of a form: its line in so many pieces, how thick it is along it and how far its toes spread, both beside its own thickness, and how it winds. */
interface Stem {
  line: (g: Grown, n: number) => P3[];
  thick: (t: number) => number;
  toes: number;
  wind?: number;
}
const CAP: Stem = {
  line: (g, n) => { const { height: h, crown: R } = g.size, a = bentTo(g); return bow([0, 0, 0], [cos(a) * R * 0.12, h - R * g.s.p.round, sin(a) * R * 0.12], 0, n, [cos(a + 2) * h * 0.035, 0, sin(a + 2) * h * 0.035]); },
  thick: (t) => 1.12 - 0.45 * t + 0.35 * smooth(0.82, 1, t), toes: 1.1,
};
const BULB: Stem = {
  line: (g, n) => { const h = g.size.height, a = bentTo(g); return bow([0, 0, 0], [cos(a) * h * 0.05, h * 0.6, sin(a) * h * 0.05], 0, n, [cos(a + 1.8) * h * 0.04, 0, sin(a + 1.8) * h * 0.04]); },
  thick: (t) => 1.1 - 0.55 * t, toes: 1.2,
};
const SPIRE: Stem = {
  line: (g, n) => { const h = g.size.height, a = bentTo(g); return bow([0, 0, 0], [cos(a) * h * 0.02, h, sin(a) * h * 0.02], 0, n, [cos(a + 2) * h * 0.012, 0, sin(a + 2) * h * 0.012]); },
  thick: (t) => (t > 0.999 ? 0 : 1.1 * pow(1 - t, 0.8) + 0.08), toes: 1.3, wind: 4,
};
const CRYSTAL: Stem = {
  line: (g, n) => { const a = bentTo(g), w = g.stem * 0.4; return bow([0, 0, 0], [0, g.size.height * 0.27, 0], 0, n, [cos(a) * w, 0, sin(a) * w]); },
  thick: (t) => 1.05 - 0.3 * t, toes: 1.2,
};
/** What stops a body: a post as thick as the stalk is a little below a man's chest, midway between the looks and where the stalk is as it bends, and a low wall along each toe. `tall`: how much of the stalk's height the post has. */
const post = (o: Stem, tall: number) => (g: Grown): Solid[] => {
  const line = o.line(g, 12), top = line[12][1], t = MET / top, [x, , z] = along(line, 0.75 / top).at, r = g.stem * (1 + STOUT / 2) * o.thick(t), spread = o.toes * exp(-t * 16), out = (crest: number): number => r * (1 + 0.12 * crest) * (1 + spread * (1 + 0.55 * crest)), far = out(1);
  return [{ shape: 'cylinder', at: [x, 0, z], radius: out(-0.4), height: top * tall }, ...Array.from({ length: RIBS }, (_, i): Solid => { const a = (i / RIBS) * TAU + (o.wind ?? 1.5) * t; return { shape: 'box', at: [x + (cos(a) * far) / 2, 0, z - (sin(a) * far) / 2], size: [far, 2, far * 0.36], yaw: a }; })];
};

form('capstalk', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, H = R * p.round, r = b.dice('shape'), g = give(p.bend * h, h, r()), a0 = r() * TAU, w = stemOf(b), top: P3 = [cos(a0) * R * 0.12, h - H, sin(a0) * R * 0.12], line = CAP.line(b, at(b, 14, 7, 2)), thick = (t: number): number => w * CAP.thick(t);
  trunk(b, line, thick, sides(b, 4, 8, 4), g, { toes: CAP.toes });
  seams(b, line, thick, w * 0.12, 0.08, 0.62, g);
  const axis = unit([-cos(a0) * 0.1, 1, -sin(a0) * 0.1]);
  cap(b, top, axis, R * 0.96, H, (w * 0.95) / R, at(b, 40, 20, 9), g, r() * 6, true);
  // young ones stand out from the stalk, higher as they are younger
  const young = b.lod === 2 ? 2 : at(b, 4, 3, 2);
  for (let i = 0; i < young; i++) {
    const t = 0.3 + 0.13 * i + 0.05 * r(), a = a0 + 1.5 + i * GOLD, size = R * lerp(0.36, 0.2, i / 4) * lerp(0.85, 1.15, r()) * lerp(1, 1.15, b.c), from = along(line, t).at, out = add(add(from, way(a), size * 0.95 + w), UP, size * 0.75), lean = unit(add(UP, way(a), 0.35)), twig = bow(from, out, -size * 0.8, at(b, 5, 2, 1), [0, 0, 0]);
    if (b.lod < 2) trunk(b, twig, (q) => size * lerp(0.17, 0.1, q), b.lod ? 4 : 10, g, { deep: 0.08, from: t });
    cap(b, out, lean, size, size * 0.62, 0.14, at(b, 20, 10, 4), g, r() * 6, false);
  }
  if (b.lod === 2) return;
  // pores in a winding row over the crown of it, and threads that hang from the rim to feel the wind
  const pores = at(b, 26, 11, 0), [u, v] = across(axis), light = glowOf(b);
  for (let i = 0; i < pores; i++) {
    const f = Math.sqrt((i + 0.6) / pores) * 0.8, a = i * GOLD, y = lerp(1, 0.52, pow(f / 0.8, 2.2)), n = unit(add(add(axis, u, cos(a) * f * 0.7), v, sin(a) * f * 0.7)), size = R * lerp(0.032, 0.013, f) * lerp(1, 1.5, b.c) * (b.lod ? 1.4 : 1);
    dome(light, add(add(add(add(top, axis, H * y), u, cos(a) * R * 0.96 * f), v, sin(a) * R * 0.96 * f), n, -size * 0.1), n, size, size * 0.5, b.lod ? 3 : 5, 1, { give: g, tint: (t) => tone(0.7 + 0.35 * t) });
  }
  const flesh = fleshOf(b), pale = own(b, p.rim), threads = at(b, 22, 9, 0);
  for (let i = 0; i < threads; i++) {
    const a = (i / threads) * TAU + r() * 0.2, l = h * lerp(0.06, 0.2, r() * r()) * (i % 3 ? 0.7 : 1.2), q = add(add(top, way(a), R * 0.93), UP, -0.08 * H), path: P3[] = [0, 0.35, 0.7, 1].map((t) => [q[0] - cos(a) * l * 0.12 * t * t, q[1] - l * t, q[2] - sin(a) * l * 0.12 * t * t]), hang: Give = (y) => add(g(top[1]), [h * 0.03 * clamp((q[1] - y) / l), 0.03 * clamp((q[1] - y) / l), 0]);
    ribbon(flesh, b.lod ? [path[0], path[3]] : path, sideOf(a), { wide: b.lod ? [R * 0.035, 0] : [R * 0.03, R * 0.016, R * 0.01, R * 0.006], tint: (t) => dim(pale, lerp(0.7, 1.15, t)), give: hang });
    if (!b.lod && i % 2 === 0) dome(light, add(path[3], UP, R * 0.012), [0, -1, 0], R * 0.013 * lerp(1, 1.5, b.c), R * 0.035, 4, 1, { give: hang, tint: () => tone(1) });
  }
}, post(CAP, 0.9));

/** A bladder full of light gas, ribbed as the stalk is, with its seams alight. */
function bulb(b: Bunch, foot: P3, axis: P3, l: number, r: number, g: Give, big: boolean): void {
  const k = fleshOf(b), tip = own(b, b.s.p.rim), profile: [number, number][] = b.lod === 2 ? [[0, 0], [1, 0.45], [0, 1]] : b.lod ? [[0.1, 0], [0.86, 0.24], [1, 0.48], [0.5, 0.8], [0, 1]] : [[0.12, 0], [0.55, 0.08], [0.9, 0.24], [1, 0.44], [0.86, 0.63], [0.52, 0.81], [0.17, 0.92], [0, 1]], round = b.lod === 2 ? (big ? 5 : 4) : b.lod ? 8 : sides(b, big ? 4 : 3, 8, 4), ribs = (a: number): number => (b.lod ? 1 : 1 + 0.07 * cos(a * RIBS)), wind = 0.5;
  const line = profile.map(([, y]) => add(foot, axis, l * y)), shape = rows(line, (i, a) => profile[i][0] * r * ribs(a), round, (i) => wind * profile[i][1]);
  skin(k, shape, { give: g, flutter: 0.03, tint: (t, u) => dim(mix(tone(0.78), tip, smooth(0.25, 1, t)), (b.lod ? 1 : lerp(0.84, 1.12, 0.5 + 0.5 * cos(u * TAU * RIBS))) * lerp(0.75, 1.1, t)) });
  // seams from its foot nearly to its tip; far off they are one bright band round its foot
  if (b.lod) {
    if (big || b.lod < 2) lathe(glowOf(b), foot, axis, b.lod === 2 ? [[r * 0.35, l * 0.08], [r * 0.85, l * 0.32]] : [[r * 0.5, l * 0.1], [r * 0.93, l * 0.26]], b.lod === 2 ? 4 : 6, { give: g, tint: () => tone(0.9) });
    return;
  }
  const light = glowOf(b), path = rows(line, (i) => profile[i][0] * r * 0.965, RIBS, (i) => wind * profile[i][1] + TAU / 2 / RIBS);
  for (let j = 0; j < RIBS; j++) for (let i = 1; i < 6; i++) {
    const q = path[i][j], e = path[i + 1][j], n = unit(add(add(q, e), line[i], -2)), side = unit(cross(unit(add(e, q, -1)), n)), wide = (f: number): number => r * 0.085 * lerp(1, 1.5, b.c) * sin(clamp((f - 0.6) / 5.8, 0.02, 1) * (TAU / 2));
    ribbon(light, [add(q, n, r * 0.012), add(e, n, r * 0.012)], side, { wide: [wide(i), wide(i + 1)], tint: () => tone(1), give: g });
  }
  petals(stalkOf(b), add(foot, axis, -l * 0.01), axis, RIBS, { far: r * 0.95, wide: r * 0.62, cup: 0.75, droop: -0.5, tint: (t) => tone(lerp(0.8, 1.25, t)), give: g });
}
form('bulbtree', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, r = b.dice('shape'), g = give(p.bend * h, h, r()), a0 = r() * TAU, w = stemOf(b), knee: P3 = [cos(a0) * h * 0.05, h * 0.6, sin(a0) * h * 0.05], line = BULB.line(b, at(b, 12, 6, 2)), thick = (t: number): number => w * BULB.thick(t);
  trunk(b, line, thick, sides(b, 4, 7, 4), g, { toes: BULB.toes });
  seams(b, line, thick, w * 0.12, 0.08, 0.7, g);
  // the first goes straight up and is the greatest; each later one starts lower and reaches farther out
  const n = 7, seen = b.lod === 2 ? 5 : b.lod ? 7 : few(9, n, b.c);
  for (let i = 0; i < seen; i++) {
    const f = i / 9, a = a0 + i * GOLD, l = h * lerp(0.33, 0.17, f) * lerp(0.88, 1.08, r()), fat = l * p.fat * lerp(1, 1.15, b.c), start = along(line, i ? lerp(0.98, 0.52, f) : 1).at, reach = i ? Math.max(0, R * lerp(0.62, 1, r()) - fat) : 0, y = i ? lerp(h * 0.7, h * 0.36, f) + h * 0.06 * r() : h - l * 0.995, end: P3 = i ? [start[0] * 0.5 + cos(a) * reach, y, start[2] * 0.5 + sin(a) * reach] : [knee[0] * 1.2, y, knee[2] * 1.2], axis = unit(add(UP, way(a), i ? 0.22 : 0.03)), arm = bow(start, end, i ? -h * 0.22 : 0, at(b, i ? 8 : 5, 3, 1), [0, 0, 0]);
    trunk(b, arm, (t) => w * lerp(i ? 0.42 : 0.5, 0.2, t), b.lod === 2 ? 3 : b.lod ? 4 : 5 * (b.c > 0.6 ? 1 : 2), g, { deep: 0.1, from: 0.5 });
    bulb(b, end, axis, l, fat, g, i < (b.lod === 2 ? 2 : 5));
  }
}, post(BULB, 0.92));

/** The line of a growing tip: straight at first, then winding in on itself faster and faster, the more so the greater `late` is. As high as it is asked to be, `curl` radians in all; with the way to the inside of the curl at each point. */
function coil(foot: P3, yaw: number, high: number, lean: number, curl: number, late: number, n: number): { line: P3[]; inward: P3[] } {
  const out = [0], up = [0], turn = [lean], N = 60;
  for (let k = 0; k < N; k++) {
    const s = (k + 0.5) / N, t = 1 - pow(1 - s, 1.7), ds = 1 - pow(1 - (k + 1) / N, 1.7) - (1 - pow(1 - k / N, 1.7)), a = lean * (1 - t) + curl * pow(t, late);
    out.push(out[k] + sin(a) * ds), up.push(up[k] + cos(a) * ds), turn.push(a);
  }
  const l = high / Math.max(...up), pick = Array.from({ length: n + 1 }, (_, i) => Math.round((i / n) * N));
  return { line: pick.map((i): P3 => [foot[0] + cos(yaw) * out[i] * l, foot[1] + up[i] * l, foot[2] + sin(yaw) * out[i] * l]), inward: pick.map((i): P3 => [cos(yaw) * cos(turn[i]), -sin(turn[i]), sin(yaw) * cos(turn[i])]) };
}
const dist2 = (a: P3, b: P3): number => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]);
/** An arm of a coil tree on a knuckle `w` thick: how thick it is, which way it winds, and its line. */
function armOf(g: Grown, s: Stalk, i: number, w: number, n: number): { thin: number; yaw: number; line: P3[]; inward: P3[] } {
  const thin = w * lerp(1, 0.62, i / 5) * 0.62, yaw = i ? s.yaw : g.variant * 1.3;
  return { thin, yaw, ...coil(s.at, yaw, s.high - thin * 0.85, i ? 0.15 + 0.35 * s.out : 0.05, g.s.p.curl * (0.85 + 0.3 * s.own[0]), 5.5, n) };
}
form('tendril', (b) => {
  const { p } = b.s, h = b.size.height, w = stemOf(b), flesh = fleshOf(b), light = glowOf(b), rim = own(b, p.rim), segs = at(b, 30, 16, 20), foot = b.stem * 0.75;
  // a knuckle in the ground that they all come out of
  lathe(stalkOf(b), [0, -0.01 * h, 0], UP, b.lod === 2 ? [[w * 1.5, 0], [0, w * 0.9]] : [[w * 2, 0], [w * 1.75, w * 0.35], [w * 1.1, w * 0.85], [0, w * 1.1]], sides(b, 3, 7, 4), { give: () => [0, 0, 0], tint: (t, u) => tone(lerp(0.5, 0.95, t) * (b.lod ? 1 : lerp(0.75, 1.2, 0.5 + 0.5 * cos(u * TAU * RIBS)))) });
  for (const [i, s] of stalks(b, 5, foot, 0.42).entries()) {
    const g = give(p.bend * h, h, s.phase), { thin, yaw, line, inward } = armOf(b, s, i, w, segs), size = (t: number): number => thin * (1.25 * pow(1 - t, 0.85) + 0.1);
    if (b.lod === 2) {
      // far off the coil is a disc on the end of its arm
      const path = [0, 4, 8, 11, 13].map((j) => line[j]), eye = line[segs], r0 = Math.sqrt(dist2(eye, line[13])) * 1.15 * flesh.fat, side = sideOf(yaw), first = flesh.vertex(eye, side, [0, 0], tone(0.55), g(eye[1])), rim6 = Array.from({ length: 6 }, (_, j) => {
        const q = add(add(eye, way(yaw), cos((j / 6) * TAU) * r0), UP, sin((j / 6) * TAU) * r0);
        return flesh.vertex(q, side, [0, 0], rim, g(q[1]));
      });
      for (let j = 0; j < 6; j++) flesh.tri(first, rim6[j], rim6[(j + 1) % 6]);
      if (i < 2) trunk(b, path, (t) => size(t * 0.65), 3, g, { from: 0.1 });
      else ribbon(stalkOf(b), path, side, { wide: path.map((_, j) => 2.6 * size(j * 0.16)), tint: (t) => tone(0.6 + 0.4 * t), give: g });
      continue;
    }
    trunk(b, line, (t) => (t > 0.995 ? 0 : size(t)), b.lod ? 5 : 10, g, { deep: 0.08, wind: 0, toes: 0.5, from: 0.1 });
    // a crest of thin flesh down its back, and lamps along the inside of the curl
    const from = Math.round(segs * 0.18), back = line.slice(from, segs), wide = (j: number): number => size((j + from) / segs) * (1.1 + 0.5 * (j % 2)) * lerp(1, 1.2, b.c) * flesh.fat;
    const crest = back.map((q, j): P3[] => {
      const o = dim(inward[j + from], -1), r0 = size((j + from) / segs) * 0.85;
      return [add(q, o, r0), add(q, o, r0 + (j ? wide(j) : 0))];
    });
    skin(flesh, crest, { open: true, give: g, flutter: 0.03, tint: (t, u) => dim(mix(tone(0.8), rim, u), 0.9 + 0.2 * t) });
    for (let j = 0, m = at(b, 13, 5, 0); j < m; j++) {
      const t = lerp(0.3, 0.97, (j + 0.5) / m), f = t * segs, q = along(line, t).at, n1 = unit(between(inward[Math.floor(f)], inward[Math.min(segs, Math.floor(f) + 1)], f % 1)), r = size(t) * 0.52 * lerp(1, 1.25, b.c) * (b.lod ? 1.3 : 1);
      dome(light, add(q, n1, size(t) * 0.86), n1, r, r * 0.9, b.lod ? 3 : 6, b.lod ? 1 : 2, { give: g, tint: (v) => tone(0.75 + 0.3 * v) });
    }
  }
}, (g) => {
  // (the knuckle, and each arm where it is at the height of a chest)
  const w = g.stem * (1 + STOUT / 2);
  return [{ shape: 'cylinder', at: [0, 0, 0], radius: w * 1.5, height: w * 0.9 }, ...stalks(g, 5, g.stem * 0.75, 0.42).map((s, i): Solid => {
    const { thin, line } = armOf(g, s, i, w, 30), k = line.findIndex((q) => q[1] > 1), [x, , z] = line[Math.max(k, 0)];
    return { shape: 'cylinder', at: [x, 0, z], radius: thin * 1.3, height: g.size.height * 0.3 };
  })];
});

form('spiretree', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, r = b.dice('shape'), g = give(p.bend * h, h, r()), w = stemOf(b), a0 = [r(), r()][1] * TAU, line = SPIRE.line(b, at(b, 18, 8, 2)), thick = (t: number): number => w * SPIRE.thick(t);
  trunk(b, line, thick, sides(b, 3, 6, 3), g, { toes: SPIRE.toes, wind: SPIRE.wind });
  // one leaf that never stopped growing: it winds round from the foot to the tip, and its rim sags between its veins
  const turns = p.turns * lerp(1, 0.8, b.c), each = at(b, 20, 10, 4), n = Math.round(turns * each), flesh = fleshOf(b), rim = own(b, p.rim), shelf: P3[][] = [], lip: P3[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = lerp(0.13, 0.955, pow(t, 0.92)), { at: q } = along(line, u), a = a0 - t * turns * TAU, grow1 = smooth(0, 0.07, t), far = (thick(u) + (R - w) * pow(1 - t, 0.72) * (0.9 + 0.1 * cos(t * 40)) * grow1 + R * 0.05), sag = b.lod === 2 ? 0 : 0.5 + 0.5 * cos((i / each) * TAU * RIBS), out = way(a), drop = far * 0.2 + far * 0.07 * sag;
    const inner = add(q, out, thick(u) * 0.7), mid = add(add(q, out, far * 0.6), UP, far * 0.05), edge = add(add(q, out, far * (1 - 0.05 * sag)), UP, -drop * 0.55), low = add(add(q, out, far * (0.97 - 0.05 * sag)), UP, -drop * 1.25);
    shelf.push(b.lod === 2 ? [inner, edge] : [inner, mid, edge, low]);
    lip.push([low, add(low, UP, -far * [0.045, 0.06, 0.12][b.lod] * lerp(1, 1.4, b.c))]);
  }
  skin(flesh, shelf, { open: true, give: g, flutter: 0.02, up: 0.2, tint: (t, u) => dim(mix(tone(0.72), rim, smooth(0.25, 1, u)), lerp(0.82, 1.12, t)) });
  skin(glowOf(b), lip, { open: true, give: g, flutter: 0.02, tint: () => tone(1) });
}, post(SPIRE, 0.8));

/** A crystal: flat faces that meet in a point off its middle. */
function crystal(k: Sink, foot: P3, axis: P3, l: number, r: number, faces: number, turn: number, low: P3, high: P3): void {
  const base = ring(foot, axis, r * 0.72, faces, turn), neck = ring(add(foot, axis, l * 0.74), axis, r, faces, turn), tip = add(add(foot, axis, l), across(axis)[0], r * 0.25);
  for (let j = 0; j < faces; j++) {
    const n = (j + 1) % faces, k1 = 0.8 + 0.4 * ((j * 0.37 + turn) % 1), face = (...q: P3[]): void => {
      const f = unit(cross(add(q[1], q[0], -1), add(q[2], q[0], -1))), i = q.map((x) => k.vertex(x, f, [0, 0], dim(mix(low, high, clamp(((x[0] - foot[0]) * axis[0] + (x[1] - foot[1]) * axis[1] + (x[2] - foot[2]) * axis[2]) / l)), k1), [0, 0, 0]));
      k.tri(i[0], i[1], i[2]);
      if (i.length > 3) k.tri(i[0], i[2], i[3]);
    };
    face(base[j], base[n], neck[n], neck[j]), face(neck[j], neck[n], tip);
  }
}
form('crystaltree', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, r = b.dice('shape'), w = stemOf(b), still: Give = () => [0, 0, 0], a0 = r() * TAU, knee: P3 = [0, h * 0.27, 0], line = CRYSTAL.line(b, at(b, 10, 4, 1)), thick = (t: number): number => w * CRYSTAL.thick(t);
  trunk(b, line, thick, sides(b, 4, 6, 4), still, { toes: CRYSTAL.toes });
  seams(b, line, thick, w * 0.16, 0.06, 0.95, still);
  // the ribs come apart at the top and close like a hand on what has grown there
  for (let i = 0; i < (b.lod === 2 ? 3 : RIBS); i++) {
    const a = a0 + (i / (b.lod === 2 ? 3 : RIBS)) * TAU, tip: P3 = [cos(a) * R * 0.5, h * lerp(0.5, 0.62, r()), sin(a) * R * 0.5];
    trunk(b, arc3(add(knee, way(a), w * 0.35), add(tip, way(a), R * 0.12), tip, at(b, 8, 3, 1)), (t) => (t > 0.99 ? 0 : w * 0.42 * (1 - t) + w * 0.06), b.lod === 2 ? 3 : b.lod ? 4 : 5, still, { deep: 0.05, wind: 0, from: 0.35 });
  }
  const ice = b.lod === 2 ? fleshOf(b) : b.part('ice', { color: b.s.leaves[1], varies: b.s.leaves[0], kind: 'ice' }), glow = glowOf(b), low = own(b, p.root), fat = lerp(1, 1.3, b.c), n = b.lod === 2 ? 5 : b.lod ? 9 : few(15, 8, b.c), faces = b.lod === 2 ? 3 : b.lod ? 5 : 6, root: P3 = [0, h * 0.24, 0];
  crystal(ice, root, unit([cos(a0) * 0.05, 1, sin(a0) * 0.05]), (h - root[1]) / 0.9988, h * 0.075 * fat, faces, r(), low, tone(1.1));
  for (let i = 1; i < n; i++) {
    const f = i / 15, a = a0 + i * GOLD, up = lerp(1.25, 0.32, Math.sqrt(f)) + 0.15 * (r() - 0.5), l = Math.min((R * 0.98) / cos(up), h * lerp(0.6, 0.26, f)) * lerp(0.85, 1, r()), axis = way(a, up);
    crystal(ice, add(root, axis, w * 0.2), axis, l, h * lerp(0.055, 0.026, f) * fat, faces, r() * 3, low, mix(tone(1), own(b, p.rim), r()));
  }
  // small bright ones at the wrist, and some that have come up by its foot
  for (let i = 0, m = at(b, 8, 5, 3); i < m; i++) {
    const a = a0 + 1 + i * GOLD, axis = way(a, 0.55 + 0.4 * r());
    crystal(glow, add(root, axis, w * 0.7), axis, h * lerp(0.075, 0.13, r()), h * 0.014 * fat * [1, 1.3, 2][b.lod], b.lod ? 3 : 5, r(), tone(0.8), tone(1.05));
  }
  for (let i = 0, m = at(b, 6, 3, 0); i < m; i++) {
    const a = a0 + i * GOLD, d = R * lerp(0.3, 0.62, r()), axis = way(a, 1.2);
    crystal(i % 3 ? ice : glow, [cos(a) * d, -0.004 * h, sin(a) * d], axis, h * lerp(0.05, 0.12, r()), h * 0.017 * fat, b.lod ? 3 : 5, r(), low, tone(1));
  }
}, post(CRYSTAL, 1));
/** A bough by way of a place it bends towards. */
const arc3 = (a: P3, by: P3, c: P3, n: number): P3[] => Array.from({ length: n + 1 }, (_, i) => between(between(a, by, i / n), between(by, c, i / n), i / n));

// Eggs in a clutch: the ribs of a ripe one have come open, and what is in it shines.
form('pods', (b) => {
  const { p } = b.s, h = b.size.height, r = b.dice('shape'), flesh = fleshOf(b), light = glowOf(b), rim = own(b, p.rim), dark = own(b, p.stalk);
  for (const [i, s] of stalks(b, b.lod === 2 ? 3 : few(5, 3, b.c), b.size.crown * 0.62, 0.42).entries()) {
    const g = give(p.bend * h, h, s.phase), tall = s.high, R = tall * p.fat * lerp(0.9, 1.1, s.own[0]) * lerp(1, 1.12, b.c) * flesh.fat, axis = unit(add(UP, way(s.yaw), 0.32 * s.out)), open = i % 3 !== 2, round = b.lod === 2 ? 4 : b.lod ? 7 : sides(b, 4, 7, 4), body = open ? (b.lod === 2 ? 0.92 : 0.82) : 1;
    const profile: [number, number][] = b.lod === 2 ? [[0.62, -0.02], [1, 0.4], [open ? 0.6 : 0, body]] : b.lod ? [[0.6, -0.02], [1, 0.32], [0.84, 0.64], [open ? 0.6 : 0, body]] : [[0.55, -0.02], [0.86, 0.12], [1, 0.32], [0.93, 0.54], [0.74, 0.72], ...(open ? ([[0.6, 0.82]] as [number, number][]) : ([[0.4, 0.9], [0, 1]] as [number, number][]))], line = profile.map(([, y]) => add(s.at, axis, tall * y * (open ? 0.98 : 1)));
    skin(flesh, rows(line, (j, a) => profile[j][0] * R * (b.lod ? 1 : 1 + 0.1 * cos(a * RIBS)), round, (j) => 0.5 * profile[j][1]), { give: g, tint: (t, u) => dim(mix(dark, tone(1), smooth(0.05, 0.75, t)), (b.lod ? 1 : lerp(0.76, 1.18, 0.5 + 0.5 * cos(u * TAU * RIBS))) * lerp(0.62, 1.1, t)) });
    if (open) {
      const mouth = line[line.length - 1];
      dome(light, add(mouth, axis, -tall * 0.05), axis, R * 0.56, tall * 0.11, b.lod === 2 ? 3 : b.lod ? 5 : 10, b.lod ? 1 : 2, { give: g, tint: (t) => tone(0.85 + 0.2 * t) });
      if (b.lod < 2) petals(flesh, add(mouth, axis, -tall * 0.01), axis, RIBS, { far: tall * 0.3, wide: R * 0.86, cup: 1.35, droop: 0.75, from: R * 0.56, turn: s.own[1] * 6, end: b.lod ? 'point' : 'blunt', tint: (t) => mix(tone(0.95), rim, t), give: g });
    } else if (!b.lod) for (let j = 0; j < 9; j++) {
      const y = 0.45 + 0.05 * j, a = j * GOLD, d = R * 0.98 * Math.sqrt(1 - pow(clamp((y - 0.32) / 0.7), 2)), q = add(add(s.at, axis, tall * y), way(a), d), n = unit(add(way(a), axis, (y - 0.3) * 1.2));
      dome(light, add(q, n, -R * 0.03), n, R * 0.075, R * 0.05, 5, 1, { give: g, tint: () => tone(1) });
    }
    if (!b.lod && b.c < 0.7) for (let j = 0; j < 4; j++) ribbon(flesh, arc(s.at, s.yaw + j * 1.6 + r(), { long: R * 1.5 }, 1.1, 2, 3), sideOf(s.yaw + j * 1.6), { wide: [R * 0.3, R * 0.2, R * 0.1, 0], tint: () => dim(dark, 0.9), give: g, up: 0.3 });
  }
});

// A fern that never quite unrolls: pairs of leaflets up to where the coil is still shut.
form('coilfern', (b) => {
  const { p } = b.s, h = b.size.height, flesh = fleshOf(b), light = glowOf(b), rim = own(b, p.rim), rib = own(b, p.stalk), segs = at(b, 20, 9, 5);
  for (const [i, s] of stalks(b, b.lod === 2 ? 4 : few(8, 5, b.c), b.size.crown * 0.12, 0.6).entries()) {
    const g = give(p.bend * h, h, s.phase), yaw = s.yaw, w = h * p.stem * lerp(1, 1.9, b.c), { line, inward } = coil(s.at, yaw, s.high * 0.985, i ? 0.25 + 0.4 * s.out : 0.05, 7 + 2 * s.own[0], 3.6, segs), side = sideOf(yaw), long = h * p.leaf * lerp(1, 1.12, b.c);
    if (b.lod === 2) {
      ribbon(flesh, line, side, { wide: line.map((_, j) => (j === segs ? 0 : j ? long * 1.5 * (1 - j / segs) + w : w * 2)), tint: (t) => mix(tone(0.65), rim, t), give: g, up: 0.35 });
      continue;
    }
    skin(flesh, rows(line, (j) => (j === segs ? 0 : w * flesh.fat * (1.1 - 0.75 * (j / segs))), b.lod ? 3 : 4), { give: g, tint: (t) => mix(dim(rib, 0.9), rim, t * t) });
    // leaflets, longest a third of the way up; their edges curl under
    const m = b.lod ? 5 : few(10, 8, b.c);
    for (let j = 0; j < m; j++) {
      const t = lerp(0.14, 0.66, j / (m - 1)), f = t * segs, { at: q, to } = along(line, t), n = unit(dim(inward[Math.round(f)], -1)), l = long * sin(clamp(0.22 + 0.95 * (j / (m - 1)), 0, 1) * (TAU / 2) * 0.94 + 0.05), k1 = 0.9 + 0.2 * ((j * 0.37 + s.own[1]) % 1);
      for (const d of [-1, 1]) {
        const out = unit(add(add(dim(side, d), to, 0.35), n, -0.25)), mid = add(q, out, l * 0.5), end = add(add(q, out, l), n, -l * 0.22);
        ribbon(flesh, [q, mid, end], dim(to, d), { wide: [0, l * p.wide * (b.lod ? 1.7 : 1), 0], tint: (v) => dim(mix(tone(0.8), rim, v * v), k1), give: g, flutter: 0.015, up: 0.4 });
      }
    }
    const heart = line[segs];
    if (b.lod) dome(light, add(heart, UP, -h * 0.012), UP, h * 0.03, h * 0.04, 3, 1, { give: g, tint: () => tone(1) });
    else {
      lathe(light, add(heart, UP, -h * 0.02 * lerp(1, 1.5, b.c)), UP, [[0, 0], [h * 0.02 * lerp(1, 1.5, b.c), h * 0.02 * lerp(1, 1.5, b.c)], [0, h * 0.04 * lerp(1, 1.5, b.c)]], 5, { give: g, tint: () => tone(1) });
      for (let j = 0; j < 5; j++) {
        const t = lerp(0.68, 0.9, j / 4), f = Math.round(t * segs), n = dim(inward[f], -1);
        dome(light, add(line[f], n, w * (1.0 - 0.75 * t)), n, w * 0.6, w * 0.5, 4, 1, { give: g, tint: () => tone(1) });
      }
    }
  }
});

form('glowcap', (b) => {
  const { p } = b.s, h = b.size.height, light = glowOf(b);
  for (const [i, s] of stalks(b, b.lod === 2 ? 3 : b.lod ? 5 : few(8, 5, b.c), b.size.crown * 0.66, 0.35).entries()) {
    const g = give(p.bend * h, h, s.phase), R = s.high * p.r * lerp(0.85, 1.15, s.own[0]) * lerp(1, 1.15, b.c) * fleshOf(b).fat, H = R * p.round * lerp(0.9, 1.3, s.own[1]), line = arc(s.at, s.yaw, { high: s.high - H }, 0.1 + 0.4 * s.out, 0.05, at(b, 5, 2, 1)), top = line[line.length - 1], axis = unit(add(UP, way(s.yaw), 0.18)), w = s.high * p.stem * lerp(1, 1.4, b.c);
    trunk(b, line, (t) => w * lerp(1.15, 0.7, t), b.lod === 2 ? 3 : b.lod ? 4 : 5, g, { deep: 0, toes: 0.5, from: 0.1 });
    cap(b, top, axis, R, H, 0.2, b.lod === 2 ? 5 : b.lod ? 7 : i < 3 ? 15 : 10, g, s.phase * 6, false);
    // its gills shine: light falls in a pool round the clump
    lathe(light, add(top, axis, H * (b.lod ? 0.02 : 0.12)), dim(axis, -1), b.lod === 2 ? [[R * 0.86, 0], [0, H * 0.22]] : [[R * 0.8, 0], [R * 0.4, H * 0.12], [w * 0.8, H * 0.2]], b.lod === 2 ? 3 : b.lod ? 5 : 10, { give: g, tint: (t) => tone(lerp(0.95, 0.5, t)) });
  }
});

form('glowbuds', (b) => {
  const { p } = b.s, h = b.size.height, light = glowOf(b), flesh = fleshOf(b), n = b.lod === 2 ? 3 : b.lod ? 6 : few(7, 5, b.c);
  for (const s of stalks(b, n, b.size.crown * 0.7, 0.45)) {
    const g = give(p.bend * h, h, s.phase), l = h * p.long * lerp(0.8, 1.15, s.own[0]) * lerp(1, 1.4, b.c), R = l * 0.3, line = arc(s.at, s.yaw, { high: s.high - l * 0.9 }, 0.05 + 0.2 * s.out, 0.25 + 0.6 * s.own[1] * s.out, b.lod ? 1 : 3, 1.8), { at: top, to } = along(line, 1), axis = unit(add(to, UP, 0.5)), w = h * 0.018 * lerp(1, 1.8, b.c);
    if (b.lod === 2) {
      ribbon(light, [s.at, add(top, axis, l * 0.45), add(top, UP, l * 0.98)], sideOf(s.yaw), { wide: [0, R * 2.6, 0], tint: (t) => tone(t ? 1 : 0.1), give: g });
      continue;
    }
    ribbon(flesh, line, sideOf(s.yaw), { wide: line.map((_, j) => w * (b.lod ? 2 : 1.6) * (1 - 0.4 * (j / line.length))), tint: (t) => dim(own(b, p.stalk), 0.8 + 0.6 * t), give: g, up: 0.4 });
    lathe(light, top, axis, b.lod ? [[0, 0], [R, l * 0.36], [0, l]] : [[0, 0], [R, l * 0.34], [0, l]], b.lod ? 3 : 5, { give: g, tint: (t) => tone(lerp(0.7, 1.08, t)) });
    if (!b.lod) petals(flesh, top, axis, 3, { far: l * 0.62, wide: R * 1.5, cup: 0.95, droop: -0.4, turn: s.own[1] * 6, tint: (t) => tone(lerp(0.7, 1.1, t)), give: g });
  }
  // little coiled leaves at the foot
  if (b.lod < 2) for (const s of stalks(b, b.lod ? 4 : 6, b.size.crown * 0.55, 0.3, 'leaves')) ribbon(flesh, arc(s.at, s.yaw, { long: h * 0.5 }, 0.5, b.lod ? 1.7 : 3.4, b.lod ? 2 : 4).map((q): P3 => [q[0], Math.max(0, q[1]), q[2]]), sideOf(s.yaw), { wide: b.lod ? [0, h * 0.13, 0] : [h * 0.05, h * 0.11, h * 0.09, h * 0.05, 0].map((x) => x * lerp(1, 1.4, b.c)), tint: (t) => mix(tone(0.6), own(b, p.rim), t), give: give(p.bend * h, h, s.phase), up: 0.4 });
});

const AQUA = 0x86f5d8, AMBER = 0xffb765, ROSE = 0xff8fd0, STALK = 0x675273;
type Told = Parameters<typeof grow>[1];
/** What they all have in common: it wants damp and mild air, and the seasons are nothing to it. */
const strange = (x: Pick<Told, 'id' | 'label' | 'says' | 'height' | 'spread' | 'p'> & Partial<Told> & { flesh: string; varies: string }): Told => {
  const { flesh, varies, ...s } = x;
  return { tags: ['scifi', 'alien'], form: x.id, warmth: [2, 32], rain: [0.15, 1], damp: [0.1, 1], steep: 40, leaves: [varies, flesh, flesh, flesh], leaf: 'veil', ...s };
};
grow('trees',
  strange({ id: 'capstalk', label: 'Cap tree', says: 'A cap as wide as a house on a winding stalk, with young ones on its side and threads at its rim', height: [8, 17], spread: 0.94, girth: 0.105, clear: 0.55, flesh: '#8a4f8e', varies: '#6c5a9c', p: { round: 0.42, bend: 0.03, stalk: STALK, glow: AQUA, glow2: 0x9adcff, rim: 0x5fb0a8, gill: 0xc7a6cf } }),
  strange({ id: 'bulbtree', label: 'Bladder tree', says: 'Boughs held up by bladders of light gas, their seams alight', height: [6, 13], spread: 0.66, girth: 0.07, clear: 0.3, flesh: '#3f8a8c', varies: '#4a76a0', p: { fat: 0.43, bend: 0.06, stalk: STALK, glow: AMBER, glow2: ROSE, rim: 0xb58ac8 } }),
  strange({ id: 'tendril', label: 'Coil tree', says: 'Arms that stand up out of one knuckle and wind shut at the ends', height: [6, 14], spread: 0.98, girth: 0.12, clear: 0.1, flesh: '#a4567c', varies: '#8a4f8e', p: { curl: 8.2, bend: 0.05, stalk: 0x5d5378, glow: AQUA, glow2: 0x9adcff, rim: 0xe39a86 } }),
  strange({ id: 'spiretree', label: 'Spire tree', says: 'One leaf that winds round a mast from the ground to the tip and never stops growing', height: [11, 24], spread: 0.36, girth: 0.07, clear: 0.1, flesh: '#4f5f98', varies: '#5a4f94', p: { turns: 6.6, bend: 0.02, stalk: STALK, glow: ROSE, glow2: AMBER, rim: 0x6fc0b4 } }),
  strange({ id: 'crystaltree', label: 'Crystal tree', says: 'A hand of five horny fingers closed on crystals that it sweats out', height: [5, 13], spread: 0.7, girth: 0.12, clear: 0.25, warmth: [-40, 32], rain: [0, 1], damp: [0, 1], flesh: '#8fd4e2', varies: '#b7a0ec', p: { stalk: 0x5a4b66, glow: AQUA, glow2: 0x9adcff, rim: 0xc9a2ee, root: 0x5b4c9c } }),
);
grow('under',
  strange({ id: 'pods', label: 'Pods', says: 'A clutch of ribbed eggs; the ripe ones have come open and shine', height: [0.7, 1.5], spread: 1.45, girth: 0.3, flesh: '#7a6a9c', varies: '#5f7f94', p: { fat: 0.34, bend: 0.02, stalk: STALK, glow: AMBER, glow2: ROSE, rim: 0xe08c9a } }),
  strange({ id: 'coilfern', label: 'Coil fern', says: 'Fronds that never quite unroll, with a light in the heart of each coil', height: [0.8, 1.7], spread: 1.55, flesh: '#2f8078', varies: '#466f94', p: { stem: 0.017, leaf: 0.24, wide: 0.3, bend: 0.12, stalk: STALK, glow: AQUA, glow2: ROSE, rim: 0x8fd0a8 } }),
  strange({ id: 'glowcap', label: 'Lamp caps', says: 'Caps to the knee that light the ground under them', height: [0.35, 0.85], spread: 1.6, girth: 0.1, flesh: '#6a4a86', varies: '#4a6a90', p: { r: 0.36, round: 0.62, stem: 0.045, bend: 0.02, stalk: 0x9a86a6, glow: AQUA, glow2: 0x9adcff, rim: 0x5fb0a8, gill: 0xa8e8d8 } }),
);
grow('small', strange({ id: 'glowbuds', label: 'Light buds', says: 'Drops of light on wires, by the thousand where it is dark', height: [0.16, 0.34], spread: 1.25, flesh: '#4a7d84', varies: '#7a4f7e', p: { long: 0.24, bend: 0.25, stalk: STALK, glow: ROSE, glow2: AMBER, rim: 0x8fd0a8 } }));
