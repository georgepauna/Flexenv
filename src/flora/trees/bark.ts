// The wood of a grown tree as a look and a level would have it: the trunk with its foot, ridges, buttresses and hollow;
// limbs, down to the twigs or only the few that carry the masses; what props it.
import type { P3 } from '../../geom';
import type { Look } from '../../look';
import { clamp, cos, exp, lerp, pow, sin, smooth, TAU } from '../../maths';
import { Sink } from '../../mesh/build';
import { noise2 } from '../../noise';
import { hash, roll2, stream } from '../../rng';
import { surfaceInfo } from '../../surface';
import { taper, type Frame, type Lobe, type Tree } from './grow';
import { dot, hexOf, less, lathe, long, mixed, pipe, plus, skin, tintTo } from './wood';

/** How high a foot reaches, metres: where flare and buttresses end. */
export const footOf = (t: Tree | { trunk: number; clear: number; height: number; p: { buttress: number } }): number => (t.p.buttress ? t.height * 0.2 : Math.min(t.clear * 0.8 + 0.3, t.trunk * 3.2));
const apart = (a: number, b: number): number => {
  const d = (((a - b) % TAU) + TAU + TAU / 2) % TAU;
  return Math.abs(d - TAU / 2);
};
/** How far out the trunk stands beside its radius, at an angle and a height. `rough` is how much of its bark is in the shape; below 0 it is seen from so far that its buttresses are but a wide foot. */
function trunkShape(t: Pick<Tree, 'p' | 'roots' | 'trunk' | 'clear' | 'height' | 'seed'>, rough: number): (angle: number, y: number) => number {
  const { p, roots, trunk } = t, foot = footOf(t), f = noise2(hash(t.seed, 'bark')), turn = roll2(t.seed, 3, 3) * TAU;
  return (a, y) => {
    let k = 1;
    const low = exp((-3.2 * Math.max(0, y)) / foot);
    if (p.buttress) {
      let fin = 0;
      for (const [w, s] of roots) { const d = apart(a, w) / 0.5; fin = Math.max(fin, s * Math.max(0, 1 - d * d)); }
      k += p.flare * low * (0.2 + 0.8 * fin) * (rough < 0 ? 4 : 1);
    } else {
      let ridge = 0;
      for (const [w, s] of roots) { const d = (apart(a, w) * roots.length) / TAU; ridge = Math.max(ridge, s * Math.max(0, 1 - d * d * 4)); }
      k += p.flare * low * (0.35 + 1.05 * ridge) + p.flare * 0.16 * ridge * exp((-1.1 * Math.max(0, y)) / foot);
    }
    if (p.split) k -= p.split * smooth(0.25, 1, cos(a * 3 + turn + (y / t.height) * p.twist * 6) * 0.5 + 0.5) * smooth(t.height * 0.55, t.height * 0.1, y);
    // (knots and bulges, where limbs were once)
    if (p.gnarl) k += p.gnarl * (f(cos(a) * 1.3 + 70, (y / trunk) * 0.42 + sin(a) * 1.3) * 0.9 + 0.35 * f(cos(a) * 3.1 + 20, (y / trunk) * 1.2 + sin(a) * 3.1)) * smooth(-0.2, 0.6, y);
    if (rough > 0) k += rough * p.ridge * (f(a * 5.1 + 40, y * 0.45) + 0.7 * f(cos(a) * 3.7 + 9, y * 0.8 + sin(a) * 3.7));
    // (a hollow opens to +Z, the way fronts face; an arch, deep enough to stand in)
    if (p.hollow) {
      const x = apart(a, -TAU / 4) / 0.5, h = y / (p.hollow * t.height);
      k = lerp(k, 0.24, smooth(1.05, 0.8, Math.sqrt(x * x + Math.max(0, h - 0.35) * Math.max(0, h - 0.35) * 2.4)));
    }
    return k;
  };
}
/** How thick a look draws wood of a radius: a trunk (`main`) gets no more than a hand stouter in the fattest of them, or what stops a body would not be what it sees. */
const stout = (r: number, main: boolean, chunk: number): number => r + Math.min(r * (main ? 0.45 : 1.5), 0.09) * chunk * chunk;
/** How far out a stem of a tree stands at a height, from its own middle: so many ways round (each `rotation.y` of +X), as it is drawn in a look midway between the finest and the fattest. */
export function girthOf(f: Frame, stem: number, y: number, ways: number): number[] {
  const n = f.stems.length || 1, r = stout(f.trunk * taper(f, y) * pow(1 / (n > 1 ? 0.7 * n : 1), 1 / f.p.pipe), true, 0.65), shape = trunkShape(f, 0);
  return Array.from({ length: ways }, (_, i) => r * (stem ? besides(f, y) : shape((i / ways) * TAU, y)));
}
/** Which way a root goes at so much of its length, 0 to 1: it winds, a wall of a buttress less than the back of a root. */
const rootWay = (f: Pick<Tree, 'roots' | 'seed'>, i: number, u: number, most: number): number => f.roots[i][0] + (roll2(f.seed, i, 72) - 0.5) * 2 * most * u * u;
/** What stands out from the foot of a trunk high enough to stop a leg: how far along each way it goes there, how high it is and how thick. */
export function wallsOf(f: Frame): { way: number; far: number; high: number; thick: number }[] {
  const { p, trunk, roots } = f;
  if (p.buttress) return roots.flatMap(([, s], i) => [0.45, 0.72].map((u) => ({ way: rootWay(f, i, u, 0.35), far: lerp(trunk * 0.55, trunk * (1 + p.buttress * s), u), high: footOf(f) * s * pow(1 - u, 1.7), thick: trunk * 0.35 })));
  if (!isRooted(p)) return [];
  return roots.flatMap(([a, s], i) => {
    if (isOpen(p, a)) return [];
    // (as far as the back of it is over a knee)
    const back = trunk * 0.24 * s * 1.3 * 2.1, u = back > 0.6 ? pow(1 - 0.45 / back, 1.25) : 0;
    return u ? [{ way: rootWay(f, i, u, 0.8), far: rootAt(f, s, u), high: 0.45 + (back - 0.45) * 0.4, thick: trunk * 0.45 * s }] : [];
  });
}
/** An arch of a stilted tree: how thick, and where it is at so much of the way from the trunk to the mud. */
export function stiltOf({ seed, height, trunk, axis }: Pick<Frame, 'seed' | 'height' | 'trunk' | 'axis'>, i: number): { up: number; thick: number; at: (s: number) => P3 } {
  const roll = (k: number, lo: number, hi: number): number => lerp(lo, hi, roll2(seed, i, k)), a = i * 2.399963 + roll(73, -0.2, 0.2), b = a + roll(74, -0.35, 0.35), up = height * roll(71, 0.1, 0.3), far = up * roll(75, 0.65, 1.05) + trunk, c = axis(up);
  return { up, thick: trunk * roll(76, 0.3, 0.45), at: (s) => { const w = lerp(a, b, s), d = far * (0.12 * s + 0.88 * Math.sqrt(s * (2 - s)) * s); return [c[0] * (1 - s) + cos(w) * d, up * (1 - s * s * 1.03), c[2] * (1 - s) + sin(w) * d]; } };
}
/** How deep a root that hangs from a limb goes, metres: so far out from the trunk the ground of the steepest slope it stands on lies that much lower. */
export const propDeep = (t: Pick<Tree, 's'>, x: number, z: number): number => 0.3 + (Math.sqrt(x * x + z * z) * sin((t.s.steep * TAU) / 360)) / cos((t.s.steep * TAU) / 360);
/** Whether the backs of its roots show round its foot, and how far out they are at so much of their length. */
const isRooted = (p: Tree['p']): boolean => p.flare >= 0.45 && !p.stilts && !p.buttress;
/** Whether a hollow opens there: it does so to +Z, the way fronts face. */
const isOpen = (p: Tree['p'], a: number): boolean => p.hollow > 0 && apart(a, -TAU / 4) < 0.8;
const rootAt = ({ p, trunk }: Pick<Tree, 'p' | 'trunk'>, s: number, u: number): number => { const from = trunk * (1 + p.flare * 0.75); return lerp(from * 0.6, from + (trunk * 1.3 + 0.35) * p.flare * (0.5 + s), u); };
/** The foot of a second and a third stem: it flares less than that of the first. */
const besides = (t: Pick<Tree, 'p' | 'trunk' | 'clear' | 'height'>, y: number): number => 1 + t.p.flare * 0.4 * exp((-3 * y) / footOf(t));
export interface Wood {
  /** No more triangles than this (about): the thinnest limbs are left out. */
  most: number;
  /** Limbs drawn, thickest first; how many sides the thickest has; how much line is spared, 0 none. */
  limbs: number;
  sides: number;
  least: number;
  spare: number;
  /** Masses that hide what is in them: a limb is not followed far into one, or, if the leaves will fall, no farther than out of the last. */
  within?: Lobe[];
  falls: boolean;
  /** How much of its length a limb has, 0 to 1. */
  reach: number;
  /** How much of the bark's roughness is in the shape. */
  rough: number;
  /** A limb begins on the line of its own as that is drawn, and not where it would run with nothing spared. */
  seated?: boolean;
  /** Its crown is open below: from afar the trunk goes on up into it, and near by its boughs, that were hidden, bend at more points (not one with fruit, which has no triangles to spare). */
  open?: boolean;
}
/** The place on a line that is nearest to a point. */
function onto(line: P3[], p: P3): P3 {
  let best = line[0], far = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const d = less(line[i + 1], line[i]), q = plus(line[i], d, clamp(dot(less(p, line[i]), d) / Math.max(dot(d, d), 1e-9))), e = less(p, q), l = dot(e, e);
    if (l < far) (far = l), (best = q);
  }
  return best;
}
/** A line with the points left out that lie near enough to it. */
function thinned(line: P3[], radii: number[], spare: number): number[] {
  const keep = [0], last = line.length - 1;
  const between = (a: number, b: number): void => {
    let far = 0, at = -1;
    const d = less(line[b], line[a]), l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
    for (let i = a + 1; i < b; i++) {
      const q = less(line[i], line[a]), k = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2), e = long(less(q, [d[0] * k, d[1] * k, d[2] * k])) + Math.abs(radii[i] - lerp(radii[a], radii[b], k)) * 0.4;
      if (e > far) (far = e), (at = i);
    }
    if (at < 0 || far < spare * (0.35 * radii[a] + 0.03)) return void keep.push(b);
    between(a, at), between(at, b);
  };
  between(0, last);
  return keep;
}
export function drawWood(t: Tree, to: Sink, look: Look, o: Wood): void {
  const { p, height, trunk, clear } = t, fat = look.chunk, wood = hexOf(p.wood), metres = surfaceInfo(t.s.bark).metres;
  const high = p.high < 0 ? null : tintTo(wood, hexOf(p.high)), moss = p.moss < 0 ? null : tintTo(wood, hexOf(p.moss)), base = p.foot < 0 ? null : tintTo(wood, hexOf(p.foot)), green = t.skirts.length && t.s.leaves[1] ? tintTo(wood, t.s.leaves[1]) : null, leafy = t.sites.length > 0;
  const shade = (at: P3, r: number, out: P3): P3 => {
    // (dark at the foot and among its own leaves, green or grey where its nature is)
    const u = clamp((at[1] - clear) / Math.max(1e-6, height - clear)), d = (0.62 + 0.38 * smooth(-0.1, trunk * 2.5, at[1])) * (leafy ? lerp(1, t.skirts.length ? 0.36 : 0.62, smooth(0, 0.25, u) * smooth(1.05, 0.6, u)) : 1) * (0.9 + 0.1 * out[1]);
    let c: P3 = [1, 1, 1];
    if (high) c = mixed(c, high, smooth(0.35, 0.62, at[1] / height));
    if (base) c = mixed(c, base, smooth(0.09, 0.02, at[1] / height) * 0.85 + 0.85 * smooth(trunk * 0.42, trunk * 0.12, r));
    // (the boughs of a spruce or a fir carry needles all along)
    if (green) c = mixed(c, green, 0.6 * smooth(trunk * 0.4, trunk * 0.15, r));
    if (moss) c = mixed(c, moss, smooth(0.15, 0.7, out[1] + 0.55 * smooth(height * 0.12, 0, at[1])) * 0.85);
    return [c[0] * d, c[1] * d, c[2] * d];
  };
  const shape = trunkShape(t, o.rough), foot = footOf(t), main = t.limbs.filter((l) => l.root).length;
  const hidden = (i: number): boolean => !!o.within?.some((l) => long([(t.x[i] - l.at[0]) / l.wide, (t.y[i] - l.at[1]) / l.high, (t.z[i] - l.at[2]) / l.wide]) < 0.6);
  // (a limb whose own limb is not drawn would hang in the air)
  const drawn = new Set<number>(), stem: P3[] = [], seat = new Map<number, P3>();
  t.limbs.slice(0, Math.max(main, o.limbs)).forEach(({ nodes: all, broken, root }, q) => {
    if ((o.rough < 0 && root && q > 1) || (!root && (to.idx.length > o.most * 3 || !(o.seated ? seat : drawn).has(all[0])))) return;
    const into = !o.within ? (root || o.reach === 1 ? -1 : Math.max(1, Math.floor(all.length * o.reach) - 1)) : root || o.falls ? all.reduce((e, i, k) => (hidden(i) ? k : e), -1) : all.findIndex(hidden), nodes = into < 0 ? all : all.slice(0, Math.max(into + 1, 2));
    if (into >= 0) all.forEach((i) => drawn.add(i));
    if (!root && o.within && into < (o.falls ? 1 : 2)) return;
    let line = nodes.map((i): P3 => [t.x[i], t.y[i], t.z[i]]), radii = nodes.map((i) => t.r[i]), move = nodes.map((i): P3 => [t.sway[i], 0, t.phase[i]]);
    if (!root) {
      if (radii[1] < o.least) return;
      all.forEach((i) => drawn.add(i));
      // (a limb begins inside its parent, a little thicker than it goes on: a collar)
      radii[0] = Math.min(radii[1] * 1.35, radii[0] * 0.92), (move[0] = [t.sway[nodes[0]], 0, t.phase[nodes[1]]]);
    }
    if (!broken && (nodes.length === all.length || (!root && (o.falls || o.reach < 1)))) radii[radii.length - 1] = root && t.s.form !== 'tiers' ? radii[radii.length - 1] : 0;
    let keep = thinned(line, radii, o.spare * (1 + fat) * (root ? 0.4 : o.open && o.sides > 5 && !t.p.fruit ? 0.35 : 1));
    // (seen from afar the trunk of a tree in leaf stops where it parts, but it does not lean the way its longest limb goes)
    if (root && o.rough < 0 && leafy) keep = [0, line.findIndex((c, i) => i > 0 && (c[1] >= Math.min(clear, t.lead) || i === line.length - 1)), line.findIndex((c, i) => i === line.length - 1 || c[1] >= (t.skirts.length ? clear * 1.6 : o.open ? clear + (height - clear) * 0.45 : Math.max(t.lead * 0.98, clear * 1.3)))].filter((k, i, l) => !i || k > l[i - 1]);
    const whole = line, girths = radii;
    (line = keep.map((i) => line[i])), (radii = keep.map((i) => (radii[i] ? stout(radii[i], root, fat) : 0))), (move = keep.map((i) => move[i]));
    let level = 0;
    if (root) {
      all.forEach((i) => drawn.add(i));
      if (!q) stem.push(...line);
      // the foot has rings of its own, and goes a little into the ground, which is never level
      const above = line.findIndex((c) => c[1] > foot), upto = above < 1 ? 1 : above, low = (o.sides > 12 ? [0, 0.05, 0.12, 0.22, 0.36, 0.55, 0.78, 1] : o.sides > 6 ? [0, 0.12, 0.35, 1] : o.sides > 3 ? [0, 0.3] : [0]).filter((k) => k * foot < line[line.length - 1][1] * 0.98 && (above < 0 || k * foot < line[upto][1])), at0 = line[0], r0 = radii[0];
      // (each as thick as the trunk is there: from the ground straight to the next point that was kept it would be too thin for what stops a body)
      const rings = low.map((k): [P3, number, P3] => { const y = k * foot, i = Math.max(1, whole.findIndex((c) => c[1] >= y)), h = clamp((y - whole[i - 1][1]) / Math.max(whole[i][1] - whole[i - 1][1], 1e-6)); return [mixed(whole[i - 1], whole[i], h), stout(lerp(girths[i - 1], girths[i], h), true, fat), [0, 0, 0.5]]; });
      const sunk = Math.min(0.6, trunk * 0.8);
      level = rings.length + 1;
      rings.unshift([[at0[0], -sunk, at0[2]], r0 * 1.04, [0, 0, 0.5]]);
      (line = rings.map((r) => r[0]).concat(line.slice(upto))), (radii = rings.map((r) => r[1]).concat(radii.slice(upto))), (move = rings.map((r) => r[2]).concat(move.slice(upto)));
    }
    else if (o.rough < 0) {
      // (a trunk of three points passes beside the place its limbs left it: they are put back on it)
      const k = Math.max(1, stem.findIndex((c, i) => i === stem.length - 1 || c[1] >= line[0][1]));
      line[0] = mixed(stem[k - 1], stem[k], clamp((line[0][1] - stem[k - 1][1]) / Math.max(stem[k][1] - stem[k - 1][1], 1e-6)));
    } else line[0] = seat.get(all[0]) ?? line[0];
    if (o.seated) nodes.forEach((i, k) => (k || root) && seat.set(i, onto(line, whole[k])));
    const thick = Math.max(...radii.slice(root ? 2 : 0)), sides = root ? o.sides : Math.max(3, Math.round(lerp(3, o.sides * 0.62, clamp(Math.sqrt(thick / trunk) * 1.15 - 0.2))));
    const inHollow = (a: number, y: number): boolean => p.hollow > 0 && y < p.hollow * height && shape(a, y) < 0.6;
    pipe(to, line, radii, {
      sides, level, metres: thick > 0.07 ? metres : undefined, moves: (i) => move[i], tint: (i, out, a) => { const c = shade(line[i], radii[i], out); return root && inHollow(a, line[i][1]) ? [c[0] * 0.16, c[1] * 0.15, c[2] * 0.15] : c; },
      ...(root ? { shape: (a: number, i: number) => (t.p.stems > 1 && q ? besides(t, line[i][1]) : shape(a, line[i][1])) } : {}), ...(broken ? { broken: Math.min(thick * (root ? 1.6 : 1.2), 0.9) } : {}),
    });
  });
  props(t, to, look, o, shade);
}
/** Roots over the ground, stilts, and what a fig lets down from its limbs. */
function props(t: Tree, to: Sink, look: Look, o: Wood, shade: (at: P3, r: number, out: P3) => P3): void {
  const { p, trunk, height } = t, r = stream(t.seed, 'props'), fat = 1 + look.chunk * 0.5, sides = Math.max(3, Math.round(o.sides * 0.3)), dim = (k: number): P3 => [k, k, k];
  if (p.stilts) for (let i = 0; i < p.stilts; i++) {
    // an arch from high on the trunk to the mud
    if (o.sides < 5 && i % 5) continue;
    const { thick, at } = stiltOf(t, i), many = o.sides > 12 ? 6 : o.sides > 4 ? 3 : 2, line = Array.from({ length: many + 1 }, (_, k): P3 => { const q = at(k / many); return [q[0], q[1] - (k === many ? 0.25 : 0), q[2]]; }), radii = line.map((_, k) => thick * fat * lerp(1, 0.62, k / many));
    pipe(to, line, radii, { sides, tint: (k) => dim(lerp(0.75, 0.5, k / many)), moves: () => [0, 0, 0.5] });
  }
  for (const [x, z] of o.sides < 5 ? t.props.slice(0, 4) : t.props) {
    // (each hangs from the nearest limb there is over it)
    let best = -1, least = Infinity;
    for (const l of t.limbs.slice(1, 40)) for (const i of l.nodes) {
      const d = (t.x[i] - x) * (t.x[i] - x) + (t.z[i] - z) * (t.z[i] - z) + (t.r[i] < 0.05 ? 4 : 0) + (t.y[i] < height * 0.25 ? 9 : 0);
      if (d < least) (least = d), (best = i);
    }
    if (best < 0) continue;
    const R = Math.min(trunk * r.range(0.13, 0.3), t.r[best] * 1.1) * fat, top: P3 = [lerp(x, t.x[best], 0.3), t.y[best], lerp(z, t.z[best], 0.3)], foot: P3 = [x, -propDeep(t, x, z), z], mid: P3 = [x + r.range(-0.2, 0.2), top[1] * 0.5, z + r.range(-0.2, 0.2)], far = o.sides < 5, line = far ? [foot, top] : [foot, [x, 0.12, z] as P3, mid, top];
    pipe(to, line, far ? [R * 1.2, R] : [R * 1.9, R * 1.15, R * 0.8, R * 0.7], { sides, tint: (k) => dim([0.55, 0.7, 0.85, 0.7][k]), moves: (k) => [k === line.length - 1 ? t.sway[best] : 0, 0, 0.5] });
  }
  if (p.buttress && o.sides > 4) for (const [i0, [, s]] of t.roots.entries()) {
    // a wall of wood from high on the trunk far out along the ground, thinner the higher
    const foot = footOf(t) * s, far = trunk * (1 + p.buttress * s), many = o.sides > 12 ? 8 : o.sides > 4 ? 4 : 2, thick = trunk * 0.13 * fat, rows: P3[][] = [];
    for (let i = 0; i <= many; i++) {
      const u = i / many, d = lerp(trunk * 0.55, far, u), w = rootWay(t, i0, u, 0.35), c = cos(w), z = -sin(w), top = foot * pow(1 - u, 1.7) + 0.02, h = thick * lerp(1, 0.7, u);
      rows.push(([[-1.7, -0.3], [-1.05, top * 0.3], [-0.6, top * 0.85], [0, top], [0.6, top * 0.85], [1.05, top * 0.3], [1.7, -0.3]] as const).map(([k, y]): P3 => [c * d - z * h * k, y, z * d + c * h * k]));
    }
    skin(to, rows, { tint: (q, out) => shade(q, trunk, out), moves: [0, 0, 0.5] });
  }
  if (o.sides > 12 && isRooted(p)) for (const [i, [a, s]] of t.roots.entries()) {
    // the backs of roots, going under
    if (isOpen(p, a)) continue;
    const R = trunk * 0.24 * s * fat, line: P3[] = [], radii: number[] = [];
    for (let k = 0; k <= 5; k++) {
      const u = k / 5, w = rootWay(t, i, u, 0.8), d = rootAt(t, s, u);
      const thick = R * lerp(1.4, 0.3, Math.sqrt(u));
      line.push([cos(w) * d, Math.max(-0.4, R * lerp(2.1, 0, pow(u, 0.8)) - thick * 1.05) + (k === 3 ? R * 0.15 * s : 0), -sin(w) * d]), radii.push(thick);
    }
    pipe(to, line, radii, { sides: 6, tint: (k, out) => { const c = shade(line[k], trunk, out); return [c[0] * 1.1, c[1] * 1.1, c[2] * 1.1]; }, moves: () => [0, 0, 0.5] });
  }
}
/** Fruit and berries through the crown. */
export function drawFruit(t: Tree, to: Sink, many: number, size: number, bulks: Lobe[] = []): void {
  // (where leaves are solid masses it sits on their skin: hung from a twig it would float beside them, or be shut in)
  const onto = (at: P3): P3 => {
    const all = bulks.map((l) => { const d = less(at, l.at), high = l.high * (d[1] < 0 ? 0.72 : 1); return { l, d, r: long([d[0] / l.wide, d[1] / high, d[2] / l.wide]) }; }), near = all.reduce((a, b) => (b.r < a.r ? b : a));
    return plus(near.l.at, near.d, 1 / Math.max(near.r, 0.05));
  };
  t.sites.slice(0, many).forEach((s, i) => {
    const hung = plus(plus(s.at, s.out, s.long * 0.12), [0, -s.long * 0.3, 0]), at = bulks.length ? onto(hung) : hung, w = size * lerp(0.8, 1.2, roll2(t.seed, i, 91));
    to.moves = [s.sway, s.long * 0.03, s.phase];
    lathe(to, [{ at: plus(at, [0, -w, 0]), wide: 0 }, { at: plus(at, [0, -w * 0.2, 0]), wide: w }, { at: plus(at, [0, w * 0.65, 0]), wide: w * 0.75 }, { at: plus(at, [0, w * 0.8, 0]), wide: 0 }], { sides: 5, tint: () => { const l = clamp(s.light + 0.1); return [l, l, l]; } });
  });
}
