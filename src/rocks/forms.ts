// The forms there are, and the bones of each: the few great shapes that make a tor a tor and an arch an arch, in metres,
// from the form and the variant alone. What stops a body and where one can stand come from the same bones, so no look and no
// kind of stone changes them; those only work on the skin (`stone.ts`, `mesh.ts`).
import type { MPoly, P3, Ring, Solid, V2 } from '../geom';
import { atan2, clamp, cos, lerp, sin, smooth, smoother, TAU } from '../maths';
import { hash, stream, type Rng } from '../rng';
import { areaOf, clipped, cutBy, sectionAt } from './cut';
import { lump, plane, through, ways, type Field, type Planes } from './field';
import type { Rock, RockForm } from './types';

/** A side that is no plane: how far outside it a place is, and how far along it, level. */
export interface Face {
  d: Field;
  along: Field;
}
/** One great shape of a rock: what lies within all its sides. */
export interface Part {
  /** Its upright sides, which joints and beds come out in, and what slopes over it, which is worn and not broken, as beds lie along it. */
  walls: Planes;
  roof: Planes;
  faces?: Face[];
  /** How far its sides are eaten in at a place, metres. */
  eaten?: Field;
  /** A level top, left as it is by all that wears the sides; Infinity where there is none. */
  top: number;
  /** Half its least width: what rounding is measured by. */
  thick: number;
  /** The box it lies in: least and greatest x, y, z. */
  box: [number, number, number, number, number, number];
}
export interface Bones {
  size: P3;
  parts: Part[];
  /** How far the rock goes under the ground, and all it takes up in plan, under it too. */
  low: number;
  reach: [number, number, number, number];
  /** How big a block it breaks into, how far one stands back from the next at the most, which way its beds dip. */
  unit: number;
  bite: number;
  turn: number;
  /** How far its parts run into one another, metres; how much of its stone's roundness it takes, and of its own beside. */
  melt: number;
  wear: number;
  round: number;
  /** How much its joints gape, 0 to 1. */
  open: number;
  /** A block that came from somewhere: no columns stand in it, and its skin is worn. */
  loose?: boolean;
  /** Swells of its faces, metres. */
  swell: number;
  solids: Solid[];
  tops: Rock['tops'];
  /** How far in from an edge a level top is still level, and how many square metres of one are worth telling of. */
  inset: number;
  least: number;
  /** Made of separate pieces, each cut by planes: a heap, a cluster. The greatest first. */
  pieces?: Planes[];
  /** Fewer and plainer pieces for the two levels farther off; where there are none, one skin is drawn over them all. */
  fewer?: [Planes[] | undefined, Planes[] | undefined];
}
type Draft = Partial<Bones> & { parts: Part[] };
type Make = (r: Rng, size: P3, form: RockForm, variant: number) => Draft;

// ---- parts cut by planes --------------------------------------------------------------------------------
const NOWHERE: Part['box'] = [-1e9, -1e9, -1e9, 1e9, 1e9, 1e9];
const cutPart = (planes: Planes, top: number, thick: number): Part => {
  const walls: Planes = [], roof: Planes = [];
  for (let i = 0; i < planes.length; i += 4) (planes[i + 1] > 0.62 ? roof : walls).push(...planes.slice(i, i + 4));
  return { walls, roof, top, thick, box: NOWHERE };
};
const planesOf = (p: Part): Planes => [...p.walls, ...p.roof];
/** Upright planes round a middle, each `lean` radians in from the upright: the sides of a stack, a floe, a ledge. */
function round(r: Rng, count: number, at: V2, hx: number, hz: number, lean: () => number, loose = 0.14, y = 0): Planes {
  const out: Planes = [], from = r() * TAU;
  for (let i = 0; i < count; i++) {
    const a = from + ((i + (r() - 0.5) * 0.7) / count) * TAU, c = cos(a), s = sin(a), far = Math.sqrt(c * c * hx * hx + s * s * hz * hz) * r.range(1 - loose, 1), b = lean();
    out.push(...through([c * cos(b), sin(b), s * cos(b)], [at[0] + c * far, y, at[1] + s * far]));
  }
  return out;
}
/** The four sides of a block turned by `yaw`, each `lean` in from upright, `cuts` of its corners off. */
function block(r: Rng, at: V2, hx: number, hz: number, yaw: number, lean: () => number, cuts = 1, y = 0): Planes {
  const out: Planes = [];
  for (let i = 0; i < 4; i++) {
    const a = yaw + (i * TAU) / 4 + (r() - 0.5) * 0.16, h = i & 1 ? hz : hx, b = lean();
    out.push(...through([cos(a) * cos(b), sin(b), sin(a) * cos(b)], [at[0] + cos(a) * h, y, at[1] + sin(a) * h]));
  }
  for (let i = 0; i < cuts; i++) {
    const a = yaw + ((r.int(0, 3) + 0.5) * TAU) / 4 + (r() - 0.5) * 0.5, far = Math.abs(cos(a - yaw)) * hx + Math.abs(sin(a - yaw)) * hz, b = lean() * 1.5;
    out.push(...through([cos(a) * cos(b), sin(b), sin(a) * cos(b)], [at[0] + cos(a) * far * r.range(0.72, 0.9), y, at[1] + sin(a) * far * r.range(0.72, 0.9)]));
  }
  return out;
}
/** A block that has come down and lies out from the middle one way, its middle `y` high. */
function fallenBlock(r: Rng, way: number, farX: number, farZ: number, w: number, y: number): Part {
  const c = cos(way) * farX, s = sin(way) * farZ;
  return cutPart(ways(r, 9, 0.6).flatMap((n) => plane(n, w * r.range(0.8, 1.3) + n[0] * c + n[1] * y + n[2] * s)), Infinity, w);
}
/** A plane over the top, falling by `slope` radians towards `way`. */
const roof = (way: number, slope: number, at: P3): Planes => through([sin(slope) * cos(way), cos(slope), sin(slope) * sin(way)], at);
const floorAt = (y: number): Planes => [0, -1, 0, -y];

const boxed = (p: Part, low: number): Part['box'] => {
  const q = cornersOf([...planesOf(p), ...floorAt(low), 0, 1, 0, Math.min(p.top, 1e3)]), of = (a: number, pick: (...v: number[]) => number): number => pick(...q.map((c) => c[a]));
  return [of(0, Math.min), of(1, Math.min), of(2, Math.min), of(0, Math.max), of(1, Math.max), of(2, Math.max)];
};
/** The box that parts cut by planes take up over the ground, and the same parts drawn out to fill the size they are to have. */
function fitted(parts: Part[], size: P3): { parts: Part[] } {
  const lo: P3 = [Infinity, 0, Infinity], hi: P3 = [-Infinity, 0, -Infinity];
  for (const p of parts) for (const q of cornersOf([...planesOf(p), 0, -1, 0, 0, ...(p.top < Infinity ? [0, 1, 0, p.top] : [])])) for (const a of [0, 1, 2]) (lo[a] = Math.min(lo[a], q[a])), (hi[a] = Math.max(hi[a], q[a]));
  const k: P3 = [size[0] / (hi[0] - lo[0]), size[1] / hi[1], size[2] / (hi[2] - lo[2])], cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  return { parts: parts.map((p) => cutPart(drawnOut(planesOf(p), k, [-cx * k[0], 0, -cz * k[2]]), p.top * k[1], p.thick * Math.min(k[0], k[2]))) };
}
/** Planes after their stone is made `k` times as great each way and moved. */
function drawnOut(p: Planes, k: P3, by: P3): Planes {
  const out: Planes = [];
  for (let i = 0; i < p.length; i += 4) {
    const n: P3 = [p[i] / k[0], p[i + 1] / k[1], p[i + 2] / k[2]];
    out.push(...plane(n, p[i + 3] + n[0] * by[0] + n[1] * by[1] + n[2] * by[2]));
  }
  return out;
}
const cornersOf = (p: Planes): P3[] => {
  const c = cutBy(p), used = new Set(c.faces.flatMap((f) => f.ring));
  return c.at.filter((_, i) => used.has(i));
};
function volumeOf(p: Planes): number {
  const { at, faces } = cutBy(p);
  let v = 0;
  for (const { ring } of faces) for (let i = 1; i + 1 < ring.length; i++) {
    const a = at[ring[0]], b = at[ring[i]], c = at[ring[i + 1]];
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

// ---- what stops a body, and where it can stand --------------------------------------------------------------
const highest = (p: Planes): number => cornersOf(p).reduce((h, q) => Math.max(h, q[1]), -Infinity);
const middle = (ring: Ring): V2 => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
/** How high the skin stands over a place, as the planes that face up have it. */
const heightOver = (p: Planes, x: number, z: number, top: number): number => {
  let y = top;
  for (let i = 0; i < p.length; i += 4) if (p[i + 1] > 0.05) y = Math.min(y, (p[i + 3] - p[i] * x - p[i + 2] * z) / p[i + 1]);
  return y;
};
/** How far the sides of two outlines lie apart, at the most. */
const apart = (a: Ring, b: Ring): number => {
  let far = 0;
  for (let i = 0; i < 12; i++) {
    const c = cos((i * TAU) / 12), s = sin((i * TAU) / 12), out = (r: Ring): number => r.reduce((m, p) => Math.max(m, p[0] * c + p[1] * s), -Infinity);
    far = Math.max(far, Math.abs(out(a) - out(b)));
  }
  return far;
};
/** A part as level slabs one on another, each the outline half way up its stretch: as tall as its sides stay upright, and where they slope no taller than `step`, so that what is seen is nowhere more than half of that from what stops one. */
function solidsOf(p: Part, step: number): Solid[] {
  // (a hand wider than it is, or a foot set on its very rim would come down beside it)
  const planes = planesOf(p), wider = moved(planes, Math.min(0.04, p.thick * 0.05)), top = Math.min(p.top, highest(planes)), n = Math.max(1, Math.ceil(top / step - 0.2)), h = top / n, out: Solid[] = [], at = (y: number): Ring => sectionAt(wider, y);
  for (let i = 0, j; i < n; i = j) {
    const first = at(h * i);
    for (j = i + 1; j < n && apart(first, at(h * (j + 1))) < step; ) j++;
    const outline = at((h * (i + j)) / 2);
    // (what comes to a ridge or a point is met half way up to it)
    const y = j < n || p.top < Infinity ? h * j : h * (j - (j - i > 1 ? 0.1 : 0.25));
    if (areaOf(outline) > 0.02) out.push({ shape: 'prism', outline: [[outline]], y, thick: y - h * i });
  }
  return out;
}
/** How tall the slabs are that stop a body on a rock so high: what one can step up, where it is small enough to be climbed. */
const stepOf = (H: number): number => clamp(H * 0.075, 0.3, 1.2);
/** The level tops of parts, in from their edges by as much as those may be worn, less what a higher part stands on. */
function topsOf(parts: Part[], inset: number, least: number): Rock['tops'] {
  const out: Rock['tops'] = [];
  for (const p of parts) if (p.top < Infinity && p.walls.length) {
    let ring = sectionAt([...moved(p.walls, -insetOf(p, inset)), ...moved(p.roof, -0.05)], p.top);
    for (const q of parts) if (q !== p && q.walls.length && q.top > p.top && ring.length) {
      const planes = moved(planesOf(q), inset * 0.9);
      if (!sectionAt(planes, p.top + 0.02).length) continue;
      // (cut along whichever side of the higher part leaves the most: all of it, if they do not meet)
      let best: Ring = [];
      for (let i = 0; i < planes.length; i += 4) if (Math.abs(planes[i + 1]) < 0.97) {
        const left = clipped(ring, -planes[i], -planes[i + 2], planes[i + 1] * p.top - planes[i + 3]);
        if (areaOf(left) > areaOf(best)) best = left;
      }
      ring = best;
    }
    if (areaOf(ring) > least) out.push({ outline: ring, y: p.top });
  }
  return out;
}
export const insetOf = (p: Part, inset: number): number => Math.min(inset, p.thick * 0.6);
const moved = (p: Planes, by: number): Planes => p.map((v, i) => (i % 4 === 3 ? v + by : v));

// ---- the forms ------------------------------------------------------------------------------------------------
const FORMS: Record<string, Make> = {
  boulder(r, [X, H, Z], form, variant) {
    // worn to a loaf; or a block still, its corners off; or split, sheer on one side and long on the other
    const kind = variant % 3, deep = H * form.sunk, half = (H + deep) / 2, flat = kind === 1 || r.chance(0.4), boxy = kind === 1 ? 0.6 : 0.15, way = r() * TAU, planes: Planes = roof(way, kind === 2 ? r.range(0.3, 0.45) : r.range(0.03, 0.2), [0, H * (kind === 2 ? 0.86 : 0.95), 0]);
    if (kind === 2) planes.push(...through([-cos(way), 0.12, -sin(way)], [(-cos(way) * X) / 3.2, H / 2, (-sin(way) * Z) / 3.2]));
    // (it lies on its broadest side: what faces down is kept out from under it)
    for (const n of ways(r, r.int(10, 14), 0.55)) planes.push(...plane(n, lerp(Math.sqrt(n[0] * n[0] * X * X * 0.27 + n[1] * n[1] * half * half * 1.05 + n[2] * n[2] * Z * Z * 0.27), (Math.abs(n[0]) * X + Math.abs(n[2]) * Z) * 0.42 + Math.abs(n[1]) * half * 0.9, boxy) * r.range(0.82, 1.03) * (n[1] < 0 ? 1 - 0.35 * n[1] : 1) + n[1] * (H - half)));
    const top = flat ? H * r.range(0.9, 0.97) : Infinity, f = fitted([cutPart(planes, top, Math.min(X, Z) / 2)], [X, H, Z]);
    return { ...f, low: -deep, solids: solidsOf(f.parts[0], stepOf(H)), inset: 0.13 * Math.min(X, Z) + 0.04, least: 0.12, unit: Math.min(X, Z) * 0.8, bite: 0, wear: 0.62, round: 0.07, swell: 0.04 * Math.min(X, H, Z), open: 0, loose: true };
  },
  cobble(r, [X, H, Z], form) {
    const deep = H * form.sunk, half = (H + deep) / 2, planes: Planes = [];
    for (const n of ways(r, r.int(12, 15), 0.4)) planes.push(...plane(n, Math.sqrt(n[0] * n[0] * X * X * 0.26 + n[1] * n[1] * half * half + n[2] * n[2] * Z * Z * 0.26) * r.range(0.86, 1) + n[1] * (H - half)));
    const f = fitted([cutPart(planes, Infinity, Math.min(X, Z) / 2)], [X, H, Z]);
    return { ...f, low: -deep, solids: solidsOf(f.parts[0], H), tops: [], unit: X, bite: 0, wear: 0.3, round: 0.45, swell: 0.035 * H, loose: true };
  },
  slab(r, [X, H, Z]) {
    // a plate that lies on its low end, the other propped up on a lump of its own stone
    const thick = H * r.range(0.4, 0.55), way = r.chance(0.5) ? 0 : TAU / 2, slope = (H - thick * 0.9) / X, tilt = slope / Math.sqrt(1 + slope * slope), n: P3 = [tilt * cos(way + TAU / 2), Math.sqrt(1 - tilt * tilt), 0], planes: Planes = round(r, r.int(6, 8), [0, 0], X * 0.52, Z * 0.52, () => r.range(-0.12, 0.2), 0.18, H / 2);
    planes.push(...through(n, [0, H - (X / 2) * slope, 0]), ...through([-n[0] + (r() - 0.5) * 0.08, -n[1], (r() - 0.5) * 0.08], [0, H - (X / 2) * slope - thick, 0]));
    const e = cos(way), prop: Planes = [...block(r, [e * X * r.range(0.16, 0.24), (r() - 0.5) * Z * 0.2], X * 0.11, Z * r.range(0.2, 0.28), (r() - 0.5) * 0.6, () => r.range(0.05, 0.25), 2), ...roof(way + TAU / 2, slope, [e * X * 0.2, H * 0.62, 0])];
    const f = fitted([cutPart(planes, Infinity, thick / 2), cutPart(prop, Infinity, X * 0.11)], [X, H, Z]), P = planesOf(f.parts[0]), tops: Rock['tops'] = [];
    const wide = 0.13 / slope;
    if (wide > 0.35) {
      const x = e * X * 0.22, part = clipped(clipped(sectionAt(moved(P.slice(0, -8), -0.32), H * 0.8), 1, 0, x + wide / 2), -1, 0, -(x - wide / 2));
      if (areaOf(part) > 0.25) tops.push({ outline: part, y: heightOver(P, x, 0, H) });
    }
    return { ...f, low: -H * 0.35, solids: f.parts.flatMap((p) => solidsOf(p, 0.3)), tops, unit: Z * 0.5, bite: thick * 0.12, wear: 0.4, round: 0.02, swell: 0.03 * H, turn: 0, loose: true };
  },
  crag(r, [X, H, Z], form) {
    const yaw = (r() - 0.5) * 0.7, count = r.int(3, 5), fall = r() * TAU, slope = r.range(0.12, 0.45), first = r.range(-0.14, 0.14), side = r.chance(0.5) ? 1 : -1, lean = (): number => r.range(-0.03, 0.13), parts: Part[] = [];
    for (let i = 0; i < count; i++) {
      // the tallest off the middle; the others step down from it to either side
      const s = i === 0 ? 0 : i & 1 ? side : -side, along = first + s * r.range(0.2, 0.3) * (i > 2 ? 1.15 : 1), out = i === 0 ? r.range(-0.08, 0.02) : r.range(-0.16, 0.18), h = i === 0 ? 1 : r.range(0.3, 0.8) * (i > 2 ? 0.7 : 1), hx = X * (i === 0 ? r.range(0.2, 0.26) : r.range(0.13, 0.22)), hz = Z * (i === 0 ? r.range(0.32, 0.4) : r.range(0.2, 0.36));
      const at: V2 = [along * X * cos(yaw) - out * Z * sin(yaw), along * X * sin(yaw) + out * Z * cos(yaw)], level = i > 0 && r.chance(0.5), planes = block(r, at, hx, hz, yaw + (r() - 0.5) * 0.2, lean, r.int(1, 2));
      if (!level) planes.push(...roof(fall + (r() - 0.5) * 0.5, slope * r.range(0.7, 1.4), [at[0], H * h * 0.94, at[1]]));
      if (i === 0) planes.push(...roof(fall + TAU / 2 + (r() - 0.5), slope * r.range(1.5, 2.6), [at[0] - cos(fall) * hx * 0.5, H * h * 0.97, at[1] - sin(fall) * hz * 0.5]));
      parts.push(cutPart(planes, level ? H * h : Infinity, Math.min(hx, hz)));
    }
    // what has come down lies at its foot
    for (let i = r.int(1, 3); i > 0; i--) {
      const w = r.range(0.06, 0.1) * Math.min(X, Z);
      parts.push(fallenBlock(r, r() * TAU, X * 0.42, Z * 0.42, w, w * 0.4));
    }
    const f = fitted(parts, [X, H, Z]);
    return { ...f, low: -H * form.sunk, turn: -yaw, solids: f.parts.flatMap((p) => solidsOf(p, stepOf(H))), inset: 0.45, unit: clamp(H * 0.27, 0.7, 2), bite: clamp(Math.min(X, Z) * 0.05, 0.12, 0.35), wear: 0.35, round: 0.01, swell: 0.02 * H };
  },
  outcrop(r, [X, H, Z], form, variant) {
    // beds one on another, broken off along the side they face; behind it their backs go down into the turf, and in every other one they all dip that way
    const n = H > 1.5 ? 3 : 2, yaw = (r() - 0.5) * 0.35, parts: Part[] = [], front = (x: number): P3 => [x * cos(yaw), 0, x * sin(yaw)];
    const dip = variant & 1 ? r.range(0.14, 0.26) : 0, side = r.chance(0.5) ? 1 : -1;
    let hx = X * 0.5, hz = Z * 0.5, cx = 0, face = Z * 0.46;
    for (let i = 0; i < n; i++) {
      const h = H * ((i + 1) / n + (i < n - 1 ? (r() - 0.5) * 0.16 : 0)), cz = face - hz, planes = round(r, r.int(6, 8), [cx, cz], hx, hz, () => r.range(0, 0.22), 0.14), p = front(cx);
      planes.push(...through([-sin(yaw), r.range(-0.1, 0.05), cos(yaw)], [p[0], 0, p[2] + face]), ...roof(-TAU / 4 + (r() - 0.5) * 0.5, r.range(0.16, 0.3), [cx, h, face - hz * r.range(0.7, 0.95)]));
      if (r.chance(0.6)) planes.push(...through([(r() - 0.5) * 1.4, 0.1, 1], [cx + (r.chance(0.5) ? 1 : -1) * hx * 0.6, 0, face - hz * 0.12]));
      if (dip) planes.push(...roof(-TAU / 4 + yaw, dip, [cx, h, face]));
      parts.push(cutPart(planes, dip ? Infinity : h, Math.min(hx, hz)));
      // (each goes back from the one under it, and more at one end than at the other)
      const less = r.range(0.5, 0.8);
      (cx += side * hx * (1 - less) * r.range(0.4, 1.15)), (face -= Z * r.range(0.04, 0.17)), (hx *= less), (hz *= r.range(0.62, 0.8));
    }
    const f = fitted(parts, [X, H, Z]);
    return { ...f, low: -Math.max(0.6, H * form.sunk), turn: yaw - TAU / 4, solids: f.parts.flatMap((p) => solidsOf(p, 0.3)), inset: 0.45, unit: clamp(H * 0.8, 0.9, 2), bite: clamp(H * 0.09, 0.08, 0.25), wear: 0.35, round: 0.01, swell: 0.012 * H };
  },
  tor(r, [X, H, Z], form) {
    // piles of blocks between joints that weather has opened, each block worn round where it stands
    const piles = X > H * 0.8 ? 2 : 1, yaw = (r() - 0.5) * 0.6, parts: Part[] = [];
    for (let p = 0; p < piles; p++) {
      const wide = X / (piles === 2 ? 2.05 : 1.15), n = p ? r.int(1, 2) : clamp(Math.round(H / (wide * r.range(0.5, 0.75))), 3, 5), cx = piles === 2 ? (p ? 1 : -1) * X * 0.245 : 0;
      let y = -H * form.sunk, hx = wide * 0.52, hz = Z * 0.5;
      const whole = H * (p ? r.range(0.42, 0.72) : 1), first = y;
      for (let i = 0; i < n; i++) {
        const top = first + (whole - first) * ((i + 1 + (i < n - 1 ? (r() - 0.5) * 0.3 : 0)) / n), at: V2 = [cx + (r() - 0.5) * hx * 0.3, (r() - 0.5) * hz * 0.3], last = i === n - 1, planes = block(r, at, hx, hz, yaw + (r() - 0.5) * 0.3, () => r.range(-0.08, 0.1), 2, (y + top) / 2);
        // (each stands on the last with a little of a rock to it)
        planes.push(...through([(r() - 0.5) * 0.1, -1, (r() - 0.5) * 0.1], [at[0], y, at[1]]));
        if (!last) planes.push(...through([(r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08], [at[0], top, at[1]]));
        else if (r.chance(0.5)) planes.push(...roof(r() * TAU, r.range(0.3, 0.5), [at[0], top + hx * 0.1, at[1]]));
        parts.push(cutPart(planes, last ? top : Infinity, Math.min(hx, hz, (top - y) / 2)));
        (y = top - H * 0.008), (hx *= r.range(0.78, 1.02)), (hz *= r.range(0.76, 1));
      }
    }
    const f = fitted(parts, [X, H, Z]);
    return { ...f, low: -H * form.sunk, turn: -yaw, solids: f.parts.flatMap((p) => blockSolid(p)), inset: 0.7, unit: H * 0.42, bite: H * 0.02, wear: 0.6, round: 0.3, swell: 0.012 * H };
  },
  spire(r, [X, H, Z], form) {
    // a bundle of pinnacles between upright joints, the tallest in the middle of it
    const yaw = r() * TAU, count = r.int(3, 5), parts: Part[] = [];
    for (let i = 0; i < count; i++) {
      const a = yaw + (i / (count - 1)) * TAU + (r() - 0.5) * 0.5, far = i ? r.range(0.2, 0.3) : 0.03, at: V2 = [cos(a) * far * X, sin(a) * far * Z], h = i ? H * r.range(0.26, 0.74) : H, foot = i ? r.range(0.17, 0.24) : r.range(0.27, 0.33), tip = foot * (i ? r.range(0.3, 0.55) : r.range(0.2, 0.36)), lean = ((foot - tip) * X) / h;
      const planes = round(r, r.int(5, 7), at, foot * X, foot * Z, () => lean * r.range(0.7, 1.25), 0.12);
      planes.push(...roof(a + (r() - 0.5), r.range(0.5, 0.95), [at[0], h * 0.985, at[1]]), ...roof(a + TAU / 2 + (r() - 0.5), r.range(0.7, 1.1), [at[0], h * 0.985, at[1]]));
      parts.push(cutPart(planes, Infinity, foot * Math.min(X, Z)));
    }
    // it stands in what has fallen from it
    parts.push(cutPart([...round(r, 8, [0, 0], X * 0.5, Z * 0.5, () => r.range(0.6, 0.9), 0.16), ...roof(r() * TAU, 0.12, [0, H * 0.07, 0])], Infinity, X * 0.3));
    for (let i = r.int(3, 6); i > 0; i--) parts.push(fallenBlock(r, r() * TAU, X * 0.4, Z * 0.4, X * r.range(0.03, 0.075), X * 0.03));
    const f = fitted(parts, [X, H, Z]);
    return { ...f, low: -H * form.sunk, turn: yaw, solids: f.parts.slice(0, count + 1).flatMap((p) => solidsOf(p, stepOf(H))), tops: [], unit: X * 0.26, bite: X * 0.04, open: 0.35, wear: 0.3, round: 0.01, swell: X * 0.012 };
  },
  stack(r, [X, H, Z], form, variant) {
    // a tower the sea has cut off: storeys of the cliff's own beds, each fallen back from the one under it and most on one side, the head broken aslant,
    // eaten in at its foot, on the shelf that is left of the cliff
    const kind = variant % 3, slim = kind === 1 ? 0.3 : kind === 2 ? 0.4 : 0.34, deep = kind === 2 ? 0.29 : slim, tilt = r() * TAU, cuts: Planes[] = [], tops: number[] = [], storeys = kind === 1 ? 3 : 2, back = r() * TAU;
    let hx = X * slim, hz = Z * deep, cx = 0, cz = 0;
    for (let i = 0; i < storeys; i++) {
      const last = i === storeys - 1, top = last ? H : H * ((i + r.range(0.75, 1.2)) / storeys), way = back + (r() - 0.5) * 1.6, planes = round(r, r.int(8, 10), [cx, cz], hx, hz, () => (r.chance(0.3) ? r.range(0.14, 0.3) : r.range(-0.03, 0.12)), 0.2, top * 0.6);
      // (a shoulder where a piece of it went down)
      for (let k = r.int(1, 2); k > 0; k--) {
        const a = way + (k === 1 ? 0 : r.range(1.6, 4.4)), b = r.range(0.45, 0.8), h = top * r.range(0.72, 0.92);
        planes.push(...through([cos(a) * cos(b), sin(b), sin(a) * cos(b)], [cx + cos(a) * hx * 0.8, h, cz + sin(a) * hz * 0.8]));
      }
      planes.push(...roof(way, last ? r.range(0.2, 0.5) : r.range(0.05, 0.3), [cx, last ? top * 0.985 : top, cz]));
      if (last) planes.push(...roof(way + r.range(2, 4), r.range(0.4, 0.8), [cx, top, cz]));
      cuts.push(planes), tops.push(Infinity);
      const less = r.range(0.62, 0.84);
      (cx -= cos(way) * hx * (1 - less) * 0.8), (cz -= sin(way) * hz * (1 - less) * 0.8), (hx *= less), (hz *= r.range(0.66, 0.88));
    }
    if (kind !== 1) {
      // what still leans on it, of the cliff that was
      const a = tilt + 1 + r(), h = H * r.range(0.22, 0.55);
      cuts.push([...round(r, r.int(6, 7), [cos(a) * X * 0.25, sin(a) * Z * 0.25], X * r.range(0.16, 0.22), Z * r.range(0.16, 0.22), () => r.range(0.04, 0.2), 0.16), ...roof(a + (r() - 0.5), r.range(0.4, 0.8), [cos(a) * X * 0.26, h, sin(a) * Z * 0.26])]), tops.push(Infinity);
    }
    const shelf = [...round(r, 8, [0, 0], X * 0.5, Z * 0.5, () => r.range(0.25, 0.5), 0.2), ...roof(r() * TAU, 0.03, [0, H * 0.028, 0])], fallen = Array.from({ length: r.int(3, 5) }, () => fallenBlock(r, r() * TAU, X * 0.42, Z * 0.42, X * r.range(0.035, 0.07), H * 0.03));
    const f = fitted([...cuts.map((p, i) => cutPart(p, tops[i], Math.min(X, Z) * (i ? 0.2 : Math.min(slim, deep)))), cutPart(shelf, Infinity, X * 0.3), ...fallen], [X, H, Z]), eaten = Math.min(X, Z) * r.range(0.05, 0.085), up = H * r.range(0.13, 0.2), towers = f.parts.slice(0, cuts.length), base = f.parts[cuts.length];
    const notch: Field = (_x, y) => eaten * (1 - smooth(up * 0.35, up, y));
    return { ...f, parts: [...towers.map((p) => ({ ...p, eaten: notch })), ...f.parts.slice(cuts.length)], low: -H * form.sunk, turn: tilt, solids: [...towers.flatMap((p) => solidsOf(p, stepOf(H))), ...solidsOf(base, 0.5)], inset: X * 0.07, least: 1, unit: clamp(H * 0.16, 1.8, 5.5), bite: X * 0.03, open: 0.5, wear: 0.35, round: 0.012, swell: X * 0.014 };
  },
  serac(r, [X, H, Z], form) {
    // fins of ice between crevasses, all leaning the way the glacier goes over its edge, on what they have not yet parted from
    const yaw = (r() - 0.5) * 0.5, count = r.int(2, 4), fall = r.range(0.05, 0.16) * (r.chance(0.5) ? 1 : -1), parts: Part[] = [], tall = r.int(0, count - 1);
    for (let i = 0; i < count; i++) {
      const w = X / count, at: V2 = [-X / 2 + w * (i + 0.5), (r() - 0.5) * Z * 0.2], h = H * (i === tall ? 1 : r.range(0.45, 0.88)), hx = w * r.range(0.5, 0.6), hz = Z * r.range(0.34, 0.48), planes: Planes = [];
      for (let k = 0; k < 4; k++) {
        const a = yaw + (k * TAU) / 4 + (r() - 0.5) * 0.24, c = cos(a), q = sin(a), b = r.range(0.01, 0.09) + fall * c;
        planes.push(...through([c, b, q], [at[0] + c * (k & 1 ? hz : hx), 0, at[1] + q * (k & 1 ? hz : hx)]));
      }
      const x = at[0] - fall * h, way = r() * TAU;
      planes.push(...through([cos(way) * 0.9, r.range(0.1, 0.35), sin(way) * 0.9], [x + cos(way) * hx * 0.7, h * 0.62, at[1] + sin(way) * hz * 0.6]), ...roof(way + r.range(2, 4), r.range(0.3, 0.8), [x, h * 0.95, at[1]]), ...roof(way + (r() - 0.5), r.range(0.4, 1), [x, h * 0.97, at[1]]));
      parts.push(cutPart(planes, Infinity, Math.min(hx, hz)));
    }
    parts.push(cutPart([...round(r, 7, [0, 0], X * 0.5, Z * 0.46, () => r.range(0.08, 0.3), 0.12), ...roof(r() * TAU, 0.2, [0, H * 0.24, 0])], Infinity, Math.min(X, Z) * 0.4), fallenBlock(r, r() * TAU, X * 0.44, Z * 0.46, X * 0.07, H * 0.02), fallenBlock(r, r() * TAU, X * 0.44, Z * 0.46, X * 0.05, H * 0.02));
    const f = fitted(parts, [X, H, Z]);
    return { ...f, low: -H * form.sunk, turn: -yaw, solids: f.parts.slice(0, count + 1).flatMap((p) => solidsOf(p, stepOf(H))), tops: [], unit: X * 0.3, bite: X * 0.025, open: 0.5, wear: 0.25, round: 0.01, swell: 0.014 * X };
  },
  iceblock(r, [X, H, Z], form) {
    const yaw = (r() - 0.5) * 0.6, tilt = r.range(0, 0.22), way = r() * TAU, level = tilt < 0.11, planes = block(r, [0, 0], X * 0.45, Z * 0.45, yaw, () => r.range(-0.12, 0.16), 2, H / 2);
    if (!level) planes.push(...roof(way, tilt, [0, H * 0.94, 0]));
    planes.push(...roof(r() * TAU, r.range(0.5, 0.9), [0, H * 1.18, 0]), ...ways(r, 4, 0.8).flatMap((n) => plane(n, Math.sqrt(n[0] * n[0] * X * X * 0.25 + n[1] * n[1] * H * H * 0.36 + n[2] * n[2] * Z * Z * 0.25) * 1.12 + n[1] * H * 0.5)));
    const f = fitted([cutPart(planes, level ? H : Infinity, Math.min(X, Z) * 0.45)], [X, H, Z]);
    return { ...f, low: -H * form.sunk, turn: -yaw, solids: solidsOf(f.parts[0], stepOf(H)), inset: 0.08 * Math.min(X, Z) + 0.08, least: 0.2, unit: X * 0.7, bite: 0.05 * Math.min(X, Z), wear: 0.35, round: 0.03, swell: 0.025 * X };
  },
  iceberg(r, [X, H0, Z], _form, variant) {
    // seven parts in eight are under water, whatever it looks like over it
    const table = variant % 3 === 1, H = table ? Math.min(H0, 9 + 0.05 * X) : H0, parts: Part[] = [], a = r() * TAU;
    if (table) parts.push(cutPart(round(r, r.int(8, 10), [0, 0], X / 2, Z / 2, () => r.range(-0.02, 0.05), 0.24), H, Math.min(X, Z) / 2));
    else {
      const n = r.int(2, 4);
      for (let i = 0; i < n; i++) {
        // sheer on the side that broke last, and a long back on the other, that was once level with the sea
        const b = a + (i / n) * TAU + (r() - 0.5) * 0.6, far = i ? 0.24 : 0.1, h = i ? H * r.range(0.32, 0.74) : H, at: V2 = [cos(b) * X * far, sin(b) * Z * far], hx = X * r.range(0.26, 0.35), hz = Z * r.range(0.26, 0.35), steep = b + (r() - 0.5) * 1.4;
        parts.push(cutPart([...round(r, r.int(6, 8), at, hx, hz, () => r.range(0.02, 0.36), 0.2), ...roof(steep + TAU / 2, r.range(0.35, 0.65), [at[0] + cos(steep) * hx * 0.45, h, at[1] + sin(steep) * hz * 0.45]), ...roof(steep + r.range(1, 2), r.range(0.4, 0.9), [at[0], h * 0.98, at[1]])], Infinity, Math.min(hx, hz)));
      }
      parts.push(cutPart([...round(r, 9, [0, 0], X * 0.46, Z * 0.46, () => r.range(0.3, 0.8), 0.22), ...roof(a + 1, 0.16, [0, H * 0.09, 0])], Infinity, X * 0.4));
    }
    const f = fitted(parts, [X, H, Z]), over = f.parts.reduce((v, p) => v + volumeOf([...planesOf(p), ...floorAt(0), ...(p.top < Infinity ? [0, 1, 0, p.top] : [])]), 0) * (table ? 1 : 0.82);
    // the foot: a little wider than what shows, drawn in as it goes down, and as deep as it has to be to carry it
    const foot = round(r, 10, [0, 0], X * 0.57, Z * 0.57, () => r.range(-0.1, 0), 0.1), under = (y: number): Planes => [...foot, ...[0.4, 2.1, 4.2].flatMap((c) => through([cos(c), -1.1, sin(c)], [cos(c) * X * 0.36, y, sin(c) * Z * 0.36])), ...floorAt(y)];
    let least = -H * 9, most = -H * 0.5;
    for (let i = 0; i < 12; i++) {
      const y = (least + most) / 2;
      volumeOf([...under(y), 0, 1, 0, 0]) > over * 6 ? (least = y) : (most = y);
    }
    const low = most, base = cutPart([...under(low), ...roof(a, 0.02, [0, -H * 0.03 - X * 0.012, 0])], Infinity, X * 0.4), worn: Field = (_x, y) => (y > 0 ? H * 0.05 * (1 - smooth(H * 0.02, H * 0.1, y)) : 0);
    return { size: [X, H, Z], parts: [...f.parts.map((p, i) => (table || i < f.parts.length - 1 ? { ...p, eaten: worn } : p)), base], low, reach: [-X * 0.64, -Z * 0.64, X * 0.64, Z * 0.64], turn: a, solids: [...f.parts.flatMap((p) => solidsOf(p, table ? H : H * 0.12)), { shape: 'prism', outline: [[sectionAt(planesOf(base), low * 0.35)]], y: 0, thick: -low }], inset: X * 0.07, least: 4, unit: X * 0.16, bite: X * 0.014, open: 0.4, wear: 0.2, round: 0.005, swell: X * 0.006, melt: X * 0.01 };
  },
  floe(r, [X, H, Z]) {
    const f = fitted([cutPart(round(r, r.int(8, 11), [0, 0], X / 2, Z / 2, () => r.range(-0.05, 0.05), 0.26), H, Math.min(X, Z) * 0.12)], [X, H, Z]), low = -H * 6;
    return { ...f, low, solids: [{ shape: 'prism', outline: [[sectionAt(planesOf(f.parts[0]), 0)]], y: H, thick: H - low }], inset: X * 0.03 + 0.15, unit: X * 0.4, bite: X * 0.02, wear: 0.15, round: 0.01, swell: X * 0.008 };
  },
  coralrock(r, [X, H, Z], form) {
    // an old reef the sea has let go of: gnawed in at its foot, a lid of spikes and holes
    const lean = (): number => r.range(-0.1, 0.12), f = fitted([cutPart(round(r, r.int(8, 10), [0, 0], X / 2, Z / 2, lean, 0.24, H * 0.6), H * 0.97, Math.min(X, Z) / 2), cutPart([...round(r, 8, [(r() - 0.5) * X * 0.2, (r() - 0.5) * Z * 0.2], X * 0.3, Z * 0.3, lean, 0.2, H * 0.6), ...roof(r() * TAU, 0.2, [0, H, 0])], Infinity, X * 0.3)], [X, H, Z]), eaten = Math.min(X, Z) * r.range(0.1, 0.17);
    const p = f.parts[0], worn: Part = { ...p, eaten: (x, y, z) => eaten * (1 - smooth(H * 0.18, H * 0.5, y)) * (0.75 + 0.5 * lump(x / X * 3, 3, z / Z * 3)) };
    return { ...f, parts: [worn, f.parts[1]], low: -H * form.sunk, solids: [{ shape: 'prism', outline: [[sectionAt(planesOf(p), H * 0.7)]], y: p.top, thick: p.top - H * 0.35 }, { shape: 'prism', outline: [[sectionAt(moved(planesOf(p), -eaten), H * 0.2)]], y: H * 0.35, thick: H * 0.35 }, ...solidsOf(f.parts[1], 0.3).slice(-1)], inset: Math.max(0.25, X * 0.08), unit: X * 0.3, bite: 0, wear: 0.3, round: 0.02, swell: 0.05 * Math.min(X, H) };
  },
  shard(r, [X, H, Z], form) {
    const planes: Planes = [...round(r, r.int(4, 6), [0, 0], X / 2, Z / 2, () => r.range(-0.4, 0.5), 0.3, H * 0.4), ...roof(r() * TAU, r.range(0.05, 0.3), [0, H * 0.9, 0]), ...roof(r() * TAU, r.range(0.4, 0.9), [0, H * 0.95, 0])], f = fitted([cutPart(planes, Infinity, Math.min(X, Z) / 2)], [X, H, Z]);
    return { ...f, low: -H * form.sunk, solids: solidsOf(f.parts[0], H), tops: [], unit: X * 0.4, bite: H * 0.1, wear: 0.08, round: 0, swell: 0.02 * H };
  },
  hoodoo(r, [X, H, Z]) {
    // soft beds worn to a neck under a lid of hard rock that keeps the rain off them
    const lid = H * r.range(0.13, 0.2), under = H - lid, lo = r.range(0.34, 0.46), hi = r.range(0.72, 0.82), foot = r.range(0.4, 0.47), waist = r.range(0.15, 0.19), head = r.range(0.24, 0.3), sway = X * 0.05, a0 = r() * TAU, seed = r() * 90;
    // how wide it is at a height, beside the whole: hard beds stand out of it as ledges, some all round, some on one side
    const wide = (t: number): number => (t < lo ? lerp(foot, waist * 1.25, smoother(0, lo, t) * 0.75 + (t / lo) * 0.25) : t < hi ? lerp(waist * 1.25, waist, smooth(lo, hi, t)) : lerp(waist, head, smooth(hi, 1, t))) * (1 + 0.24 * (smooth(-0.12, 0.12, lump(seed, t * 10, 1)) - 0.5));
    const midX = (y: number): number => sway * sin(a0 + (y / H) * 3), midZ = (y: number): number => sway * cos(a0 * 1.7 + (y / H) * 2.6);
    const neck: Part = {
      walls: [], roof: [], top: under + lid * 0.3, thick: X * waist, box: [-X * 0.56, -H, -Z * 0.56, X * 0.56, H, Z * 0.56],
      faces: [{
        d(x, y, z) {
          const t = clamp(y / under, -0.2, 1), u = (x - midX(y)) / X, v = (z - midZ(y)) / Z, l = Math.sqrt(u * u + v * v) + 1e-9, w = wide(clamp(t + 0.03 * lump((u / l) * 2 + seed, 3, (v / l) * 2))) * (1 + 0.3 * lump((u / l) * 1.1 + seed, y / H * 2, (v / l) * 1.1) + 0.12 * lump((u / l) * 3.2 + seed, y / H * 1.5, (v / l) * 3.2)) + Math.max(0, -t) * 0.3;
          return (l - w) * Math.min(X, Z) * 0.8;
        },
        along: (x, y, z) => atan2(z - midZ(y), x - midX(y)) * X * waist,
      }],
    };
    const y = under + lid / 2, slope = r() * TAU, planes = [...round(r, r.int(5, 7), [midX(H), midZ(H)], X * 0.46, Z * 0.46, () => r.range(-0.3, 0.4), 0.24, y), ...through([(r() - 0.5) * 0.24, -1, (r() - 0.5) * 0.24], [midX(H), under, midZ(H)]), ...roof(slope, r.range(0.2, 0.45), [midX(H), H, midZ(H)]), ...roof(slope + r.range(1.6, 4.4), r.range(0.4, 0.8), [midX(H) + cos(slope + 3) * X * 0.12, H * 1.01, midZ(H) + sin(slope + 3) * Z * 0.12])], f = fitted([cutPart(planes, H, lid / 2)], [X * 0.98, H, Z * 0.98]), at = (t: number): P3 => [midX(under * t), 0, midZ(under * t)], tube = (from: number, to: number): Solid => ({ shape: 'cylinder', at: [at((from + to) / 2)[0], under * from, at((from + to) / 2)[2]], radius: ((wide(from + 0.03) + wide(to - 0.03) + 2 * wide((from + to) / 2)) / 4) * ((X + Z) / 2), height: under * (to - from) });
    return { parts: [neck, f.parts[0]], low: -H * 0.08, reach: [-X * 0.56, -Z * 0.56, X * 0.56, Z * 0.56], turn: a0, solids: [tube(0, 0.15), tube(0.15, lo), tube(lo, 1), { shape: 'prism', outline: [[sectionAt(planesOf(f.parts[0]), y)]], y: H, thick: lid }], inset: X * 0.09, unit: H * 0.13, bite: X * 0.025, open: 0, wear: 0.6, round: 0.05, swell: X * 0.012 };
  },
  arch(r, [X, H, Z], _form, variant) {
    // a wall of rock with a hole worn through it: one leg stout, one lean, thinnest over the crown
    const fin = variant % 3 === 1, cx = X * r.range(-0.08, 0.08), hole = H * (fin ? r.range(0.5, 0.6) : r.range(0.62, 0.72)), spring = hole * r.range(0.25, 0.5), power = fin ? 5 : 2.6, tip = r.range(0.62, 0.8), bend = Z * 0.08, seed = r() * 90;
    let a = X * (fin ? r.range(0.2, 0.25) : r.range(0.27, 0.31)), lean = r.range(-0.1, 0.1), skew = r.range(-0.14, 0.14);
    // how far out from its middle the rock goes at a height, and how far the hole does
    const over = (y: number): number => {
      const t = clamp(y / (H * 1.06)), p = power === 5 ? t * t * t * t * t : t * t * Math.sqrt(t);
      return (X / 2) * (1 - 0.06 * smooth(0, H * 0.4, y)) * Math.sqrt(Math.max(0, 1 - p));
    };
    const inner = (y: number, s: 1 | -1): number => cx + lean * y + s * a * Math.sqrt(Math.max(0, 1 - (y > spring ? ((y - spring) / (hole - spring)) * ((y - spring) / (hole - spring)) : 0)));
    // neither leg may be so lean that weather would have had it down
    const leanest = (): number => Math.min(...[0, 0.2, 0.4, 0.6, 0.75].flatMap((t) => ([-1, 1] as const).map((s) => over(hole * t) + s * (skew * hole * t - inner(hole * t, s)))));
    for (let i = 0; i < 12 && leanest() < X * 0.17; i++) (a *= 0.97), (lean *= 0.7), (skew *= 0.7);
    const face = (y: number): number => (Z / 2) * lerp(1, tip, smooth(0, H * 0.95, y));
    const opening = (x: number, y: number, z: number): number => {
      // (wider towards both faces, as wind leaves it)
      const flare = 1 + 0.16 * Math.min(1.5, (z * z) / (Z * Z * 0.25)), u = (x - cx - lean * y) / (a * flare), v = y > spring ? (y - spring) / ((hole - spring) * (0.6 + 0.4 * flare)) : 0;
      return (Math.sqrt(u * u + v * v) - 1) * Math.min(a, hole - spring) * 0.9 + 0.05 * X * lump(x / X * 4 + seed, y / X * 4, 2) * 0.5;
    };
    const side = (s: 1 | -1): Face => ({ along: (x) => x, d: (x, y, z) => s * (z - bend * lump(x / X * 3 + seed, y / H, 9)) - face(y) * (1 - 0.24 * lump(x / X * 3.6, y / X * 3.6, seed * s)) });
    const wall: Part = {
      walls: [], roof: [], top: H, thick: Math.min(Z * tip * 0.5, H - hole), box: [-X * 0.56, -H, -Z * 0.62, X * 0.56, H, Z * 0.62],
      faces: [side(1), side(-1), { along: (_x, _y, z) => z, d: (x, y) => (x - skew * y - over(y)) * 0.8 }, { along: (_x, _y, z) => z, d: (x, y) => (skew * y - x - over(y)) * 0.8 }, { along: (_x, _y, z) => z, d: (x, y, z) => -opening(x, y, z) }],
    };
    const solids: Solid[] = [];
    // each leg to where the hole starts to close, a step of it on either side over that, and the beam
    const box = (x0: number, x1: number, y0: number, y1: number): Solid => ({ shape: 'box', at: [(x0 + x1) / 2, y0, 0], size: [x1 - x0, y1 - y0, 2 * face((y0 + y1) / 2) * 0.95], yaw: 0 }), y2 = lerp(spring, hole, 0.55);
    for (const s of [-1, 1] as const) for (const [y0, y1] of [[0, spring], [spring, y2], [y2, hole]]) {
      const m = (y0 + y1) / 2, p = inner(m, s), q = skew * m + s * over(m) * 0.97;
      if (Math.abs(q - p) > 0.3 && (q - p) * s > 0) solids.push(box(Math.min(p, q), Math.max(p, q), y0, y1));
    }
    const m = lerp(hole, H, 0.6), mid = Math.max(0.6, over(H) * 0.85 - Z * 0.17 - 0.3), deep = Math.max(0.25, face(H) * 0.8 - Z * 0.2), shift = skew * H;
    solids.push(box(skew * m - over(m), skew * m + over(m), hole, H));
    const fallen = Array.from({ length: r.int(3, 6) }, () => { const e = r.chance(0.5) ? 1 : -1, w = Z * r.range(0.07, 0.14); return fallenBlock(r, 0, e * X * r.range(0.38, 0.5), 0, w, w * 0.3); });
    return { parts: [wall, ...fallen], low: -H * 0.1, reach: [-X * 0.56, -Z * 0.62, X * 0.56, Z * 0.62], turn: 0, solids, tops: [{ outline: [[shift - mid, -deep], [shift + mid, -deep], [shift + mid, deep], [shift - mid, deep]], y: H }], unit: H * 0.2, bite: Z * 0.085, open: 0.15, wear: 0.5, round: 0.06, swell: Z * 0.05 };
  },
  drift(r, [X, H, Z]) {
    // what the wind let fall: a long back to it, a sharp crest, a hollow face behind
    const s = r.chance(0.5) ? 1 : -1, crest = r.range(0.05, 0.3), curl = r.range(0.25, 0.6), seed = r() * 90;
    // (it is asked for wider than it is, until it is known where it runs out)
    let mid: V2 = [0, 0], wide: V2 = [1, 1];
    const high = (x0: number, z0: number): number => {
      const x = mid[0] + x0 * wide[0], z = mid[1] + z0 * wide[1], v = z / (Z / 2), u = (s * x) / (X / 2), q = 1 - v * v;
      if (q <= 0 || u < -1 || u > 1) return -0.4 * H * Math.max(1, Math.abs(u), Math.abs(v));
      const c = crest - curl * v * v, up = u < c ? smooth(-1, c + 0.12, u) : 0, down = u >= c ? ((1 - smooth(c - 0.15, lerp(c, 1, 0.75), u)) / (1 - smooth(c - 0.15, lerp(c, 1, 0.75), c))) * smooth(-1, c + 0.12, c) : 0;
      const h = H * 1.06 * q * Math.sqrt(q) * (u < c ? up : down) * (1 + 0.1 * lump(x / X * 4 + seed, 1, z / Z * 3)) - 0.06 * H;
      // (where it runs out it goes into the ground, not along it)
      return h < 0 ? h * 6 : h;
    };
    const box = [0, 0, 0, 0];
    for (let j = -30; j <= 30; j++) for (let q = -30; q <= 30; q++) if (high((q * X) / 60, (j * Z) / 60) > 0) (box[0] = Math.min(box[0], q)), (box[1] = Math.max(box[1], q)), (box[2] = Math.min(box[2], j)), (box[3] = Math.max(box[3], j));
    (mid = [((box[0] + box[1]) * X) / 120, ((box[2] + box[3]) * Z) / 120]), (wide = [(box[1] - box[0] + 1) / 60, (box[3] - box[2] + 1) / 60]);
    const solids = [0.25, 0.55, 0.85].map((t, i): Solid => {
      // where it is higher than that, as an outline
      const ring: Ring = [], n = 14;
      let mx = 0, mz = 0, k = 0;
      for (let j = -10; j <= 10; j++) for (let q = -10; q <= 10; q++) if (high((q * X) / 20, (j * Z) / 20) > t * H * 0.9) (mx += (q * X) / 20), (mz += (j * Z) / 20), k++;
      (mx /= k || 1), (mz /= k || 1);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU;
        let far = 0;
        for (let d = 0; d < 1; d += 0.02) if (high(mx + cos(a) * d * X, mz + sin(a) * d * Z) > (t - 0.15) * H) far = d;
        ring.push([mx + cos(a) * far * X, mz + sin(a) * far * Z]);
      }
      return { shape: 'prism', outline: [[hullOf(ring)]], y: H * t, thick: H * (i ? 0.3 : 0.25) };
    });
    return { parts: [{ walls: [], roof: [], faces: [{ along: (x) => x, d: (x, y, z) => (y - high(x, z)) * 0.8 }], top: Infinity, thick: H, box: [-X, -H, -Z, X, H * 1.2, Z] }], low: -0.25 * H - 0.05, reach: [-X * 0.52, -Z * 0.52, X * 0.52, Z * 0.52], solids, tops: [], unit: X, bite: 0, wear: 1, round: 0, swell: 0 };
  },
  column(r, [X, H, Z], form) {
    // six-sided columns, as basalt parts when it cools, broken off at unequal heights that fall away from the tallest
    const wide = clamp(X * r.range(0.085, 0.115), 0.34, 0.62), n = Math.ceil(Math.max(X, Z) / wide) + 2, seed = Math.floor(r() * 1000), way = r() * TAU, off = r.range(0.1, 0.42), fall = r.range(0.75, 1.4), peak: V2 = [cos(way) * X * off, sin(way) * Z * off], step = H * r.range(0.05, 0.08), at: V2[] = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) at.push([(i + 0.5 * (j & 1)) * wide + 0.16 * wide * lump(i * 0.77 + seed, j * 0.77, 0.5), j * wide * 0.866 + 0.16 * wide * lump(i * 0.77, j * 0.77 + seed, 7.5)]);
    const inEdge = (p: V2): number => len2(p[0] / (X / 2 - wide * 0.45), p[1] / (Z / 2 - wide * 0.45)) + 0.13 * lump(p[0] / X * 5 + seed, p[1] / X * 5, 3), kept = at.filter((p) => inEdge(p) < 1), pieces: { planes: Planes; h: number }[] = kept.map((p, k) => {
      const planes: Planes = [];
      for (const q of at) if (q !== p && Math.abs(q[0] - p[0]) < wide * 1.7 && Math.abs(q[1] - p[1]) < wide * 1.7) planes.push(...plane([q[0] - p[0], 0, q[1] - p[1]], (q[0] * q[0] + q[1] * q[1] - p[0] * p[0] - p[1] * p[1]) / 2 - 0.022 * wide * Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]))));
      const far = len2((p[0] - peak[0]) / X, (p[1] - peak[1]) / Z), h = Math.max(step, Math.round((H * (1 - fall * far - (inEdge(p) > 0.75 ? 0.12 : 0)) + H * 0.12 * lump(k * 1.7, seed, 3)) / step) * step + step * 0.3 * lump(k * 3.1, 2, seed));
      return { planes, h };
    }).sort((a, b) => b.h - a.h);
    // (few break off level: all but the five that are to be stood on lean a little)
    const parts = pieces.map(({ planes, h }, i) => (i < 5 ? cutPart(planes, h, wide / 2) : cutPart([...planes, ...roof(r() * TAU, r.range(0, 0.14), raised(middle(sectionAt(planes, 0)), h))], Infinity, wide / 2)));
    const f = fitted(parts, [X, H, Z]), high = pieces.map((p) => (p.h * f.parts[0].top) / pieces[0].h), outlines = f.parts.map((p) => sectionAt(planesOf(p), 0));
    // (what stops a body is rings of like height: a shape for each column would be too many)
    const solids: Solid[] = [], tops = f.parts.slice(0, 5).map((p) => ({ outline: sectionAt(moved(planesOf(p), -wide * 0.12), 0), y: p.top })), low = -H * form.sunk;
    const over = (t: number): Ring => hullOf(outlines.filter((_, i) => high[i] >= H * t).flat());
    let from = 0;
    const rows = Math.ceil(H / 0.55);
    for (let i = 1; i <= rows; i++) {
      const t = i / rows, ring = over(t - 0.5 / rows);
      if (ring.length > 2) solids.push({ shape: 'prism', outline: [[ring]], y: H * t, thick: H * t - from }), (from = H * t);
    }
    for (const t of tops) solids.push({ shape: 'prism', outline: [[t.outline]], y: t.y, thick: Math.min(t.y, H * 0.3) });
    return { ...f, low, solids, tops, unit: wide, bite: 0, wear: 0.1, round: 0, swell: 0, pieces: f.parts.map((p) => [...planesOf(p), ...floorAt(low), ...(p.top < Infinity ? [0, 1, 0, p.top] : [])]), fewer: [bundled(outlines, high, 3, wide * 1.4, low), [0.35, 0.66, 0.95].map((t) => [...walled(over(t)), ...floorAt(low), 0, 1, 0, H * Math.min(1, t + 0.05)])] };
  },
  crystal(r, [X, H, Z], form) {
    // six-sided prisms from one root, each ended by six slants that do not quite meet
    const n = r.int(6, 10), a0 = r() * TAU, low = -H * form.sunk, list: Planes[] = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 2.4, splay = i ? r.range(0.25, 0.85) * Math.min(1, 0.45 + i * 0.1) : r.range(0, 0.12), long = H * (i ? r.range(0.35, 0.8) * (1 - 0.04 * i) : 1), wide = H * (i ? r.range(0.06, 0.11) : r.range(0.11, 0.15)), d: P3 = [sin(splay) * cos(a), cos(splay), sin(splay) * sin(a)], foot: P3 = [cos(a) * X * 0.06 * (i ? 1 : 0), low * 0.6, sin(a) * Z * 0.06 * (i ? 1 : 0)];
      const e: P3 = [cos(splay) * cos(a), -sin(splay), cos(splay) * sin(a)], g: P3 = [-sin(a), 0, cos(a)], spin = r() * TAU, planes: Planes = [...through([-d[0], -d[1], -d[2]], [foot[0], foot[1], foot[2]])];
      const end: P3 = [foot[0] + d[0] * (long - foot[1]), foot[1] + d[1] * (long - foot[1]), foot[2] + d[2] * (long - foot[1])];
      for (let k = 0; k < 6; k++) {
        const b = spin + (k / 6) * TAU, c = cos(b), s = sin(b), o: P3 = [e[0] * c + g[0] * s, e[1] * c + g[1] * s, e[2] * c + g[2] * s], w = wide * r.range(0.86, 1.08), slant = r.range(0.75, 0.95);
        planes.push(...through(o, [foot[0] + o[0] * w, foot[1] + o[1] * w, foot[2] + o[2] * w]), ...through([o[0] * slant + d[0], o[1] * slant + d[1], o[2] * slant + d[2]], [end[0] - d[0] * wide * r.range(0, 0.35), end[1] - d[1] * wide * r.range(0, 0.35), end[2] - d[2] * wide * r.range(0, 0.35)]));
      }
      list.push(planes);
    }
    const f = fitted(list.map((p) => cutPart(p, Infinity, H * 0.08)), [X, H, Z]);
    return { ...f, low, solids: f.parts.slice(0, 5).flatMap((p) => solidsOf(p, stepOf(H))), tops: [], unit: H, bite: 0, wear: 0, round: 0, swell: 0, pieces: f.parts.map((p) => planesOf(p)) };
  },
  iceshard(r, [X, H, Z], form) {
    const n = r.int(2, 4), a0 = r() * TAU, low = -H * form.sunk, list: Planes[] = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * TAU) / n + (r() - 0.5), far = i ? 0.24 : 0.04, at: V2 = [cos(a) * far * X, sin(a) * far * Z], h = H * (i ? r.range(0.35, 0.75) : 1), w = r.range(0.16, 0.26);
      list.push([...round(r, r.int(4, 5), at, X * w * (i ? 1 : 1.2), Z * w, () => r.range(0.1, 0.4), 0.2), ...roof(a, r.range(0.6, 1), [at[0], h * 0.9, at[1]]), ...roof(a + r.range(2, 4), r.range(0.8, 1.2), [at[0], h * 0.95, at[1]]), ...floorAt(low)]);
    }
    const f = fitted(list.map((p) => cutPart(p, Infinity, X * 0.2)), [X, H, Z]), pieces = f.parts.map((p) => planesOf(p)).sort((a, b) => volumeOf(b) - volumeOf(a));
    return { ...f, low, solids: f.parts.flatMap((p) => solidsOf(p, 0.3)), tops: [], unit: X, bite: 0, wear: 0, round: 0, swell: 0, pieces, fewer: [undefined, pieces.slice(0, 3)] };
  },
  rubble(r, [X, H, Z], form) {
    // the greatest under the rest, and each a little into those it lies on
    const n = r.int(11, 16), list: Planes[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + r() * 0.7, far = i < 3 ? 0.13 + 0.1 * i : Math.sqrt((i - 2) / (n - 2)) * r.range(0.62, 0.86), at: V2 = [(cos(a) * far * X) / 2, (sin(a) * far * Z) / 2], w = Math.min(X, Z) * (i < 3 ? r.range(0.17, 0.21) : r.range(0.075, 0.15)), h = Math.max(w * 0.3, H * (i < 3 ? 0.62 : 0.85 * (1 - far)) * r.range(0.8, 1)), sq: P3 = [r.range(0.85, 1.25), r.range(0.6, 0.85), r.range(0.8, 1.15)];
      list.push(ways(r, r.int(8, 11), 0.6).flatMap((k) => plane(k, Math.sqrt(k[0] * k[0] * sq[0] * sq[0] + k[1] * k[1] * sq[1] * sq[1] + k[2] * k[2] * sq[2] * sq[2]) * w * r.range(0.72, 1) + k[0] * at[0] + k[1] * (h - w * 0.25) + k[2] * at[1])));
    }
    return heap(list, [X, H, Z], form, 0.3);
  },
  shingle(r, [X, H, Z], form) {
    const n = r.int(26, 34), list: Planes[] = [], plain: Planes[] = [];
    for (let i = 0; i < n; i++) {
      const far = Math.sqrt((i + 0.5) / n) * 0.9, a = i * 2.399963 + r() * 0.5, w = Math.min(X, Z) * r.range(0.055, 0.105) * (1.15 - far * 0.3), at: V2 = [(cos(a) * far * X) / 2, (sin(a) * far * Z) / 2], turn = r() * TAU, long = r.range(1.05, 1.5), flat = H * r.range(0.3, 0.42), y = H * r.range(0.12, 0.5) * (1 - 0.5 * far * far), c = cos(turn), s = sin(turn), lx = (r() - 0.5) * 0.4, lz = (r() - 0.5) * 0.4;
      const pebble = (count: number, loose: number): Planes => ways(r, count, loose).flatMap((k) => {
        const u = k[0] * c + k[2] * s, v = -k[0] * s + k[2] * c, q = k[1] + lx * k[0] + lz * k[2];
        return plane(k, Math.sqrt(u * u * w * w * long * long + q * q * flat * flat + v * v * w * w) * r.range(0.93, 1.02) + k[0] * at[0] + k[1] * y + k[2] * at[1]);
      });
      list.push(pebble(13, 0.25));
      if (i % 2) plain.push(pebble(8, 0.1));
    }
    const mound = ways(r, 12, 0.1).flatMap((k) => plane(k, Math.sqrt(k[0] * k[0] * X * X * 0.25 + k[1] * k[1] * H * H * 0.5 + k[2] * k[2] * Z * Z * 0.25)));
    return { ...heap(list, [X, H, Z], form, 1), fewer: [plain, [mound]] };
  },
  drystone(r, [X, H, Z], form) {
    // courses of stones, each as deep as the wall, which draws in as it goes up; along its top a row of them on edge; and what is packed behind the joints
    const low = -H * form.sunk, draws = (0.26 * Z) / H, off = (by: number): number => (r() - 0.5) * by;
    /** A stone in its place, no side of it quite true, `into` the wall from its face, and a corner of it off. */
    const stone = (x0: number, x1: number, y0: number, y1: number, into: number, by = 0.2): Planes => {
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, deep = Z / 2 - (draws / 2) * y - into, side = (s: number): Planes => through([off(by), draws / 2 + off(by), s], [x, y, s * (deep - r() * by * 0.2)]), a = r.chance(0.5) ? 1 : -1, b = r.chance(0.5) ? 1 : -1;
      return [...through([1, off(by), off(by)], [x1, y, 0]), ...through([-1, off(by), off(by)], [x0, y, 0]), ...through([off(by), 1, off(by)], [x, y1, 0]), ...through([off(by), -1, off(by)], [x, y0, 0]), ...side(1), ...side(-1), ...(by ? through([a, off(1.2), b], [a > 0 ? x1 - (x1 - x0) * 0.12 : x0 + (x1 - x0) * 0.12, y, b * (deep - 0.02)]) : [])];
    };
    const laid = (rows: number, long: number, edge: number, gap: number): Planes[] => {
      const list: Planes[] = [];
      let y = low;
      const row = (n: number, from: number, top: () => number): void => {
        for (let k = from, x = 0; x < 1; k++) {
          const to = k + 1 < n - 0.3 ? (k + 1 + off(0.6)) / n : 1;
          list.push(stone((x - 0.5) * X + gap, (to - 0.5) * X - gap, y + gap, top() - gap, 0)), (x = to);
        }
      };
      for (let i = 1; i <= rows; i++) {
        const to = H * 0.8 * ((i + (i < rows ? off(0.4) : 0)) / rows);
        row(Math.round(X / (long * (1.25 - (0.45 * i) / rows))), i & 1 ? 0 : -0.5, () => to), (y = to);
      }
      row(Math.round(X / edge), 0, () => H * (1 - 0.08 * r()));
      return [...list, stone(0.05 - X / 2, X / 2 - 0.05, low, H * 0.86, 0.07, 0)];
    };
    const f = fitted(laid(4, 0.36, 0.17, 0.006).map((p) => cutPart(p, Infinity, Z / 2)), [X, H, Z]);
    return { ...f, low, wear: 0, unit: X, loose: true, pieces: f.parts.map((p) => planesOf(p)), fewer: [laid(2, 0.7, 0.36, -0.02), [stone(-X / 2, X / 2, low, H, 0, 0)]], solids: [{ shape: 'box', at: [0, 0, 0], size: [X, H, Z * 0.9], yaw: 0 }], tops: [{ outline: [[-X * 0.48, -Z * 0.3], [X * 0.48, -Z * 0.3], [X * 0.48, Z * 0.3], [-X * 0.48, Z * 0.3]], y: H }] };
  },
};
function heap(list: Planes[], size: P3, form: RockForm, wear: number): Draft {
  const f = fitted(list.map((p) => cutPart(p, Infinity, size[0] * 0.1)), size), parts = f.parts.slice(), order = parts.map((p, i) => [volumeOf(planesOf(p)), i]).sort((a, b) => b[0] - a[0]), H = size[1], over = (t: number): MPoly => [[hullOf(parts.flatMap((p) => sectionAt(planesOf(p), H * t)))]];
  return { ...f, parts, low: -H * form.sunk - 0.05, pieces: order.map(([, i]) => planesOf(parts[i])), solids: H > 0.2 ? [{ shape: 'prism', outline: over(0.32), y: H * 0.45, thick: H * 0.45 }, { shape: 'prism', outline: over(0.66), y: H * 0.8, thick: H * 0.35 }] : [], tops: [], unit: size[0], bite: 0, wear, round: 0, swell: 0 };
}
const raised = (p: V2, y: number): P3 => [p[0], y, p[1]];
const len2 = (x: number, z: number): number => Math.sqrt(x * x + z * z);
/** Columns drawn together by threes: each with those next to it that are nearest its own height. */
function bundled(outlines: Ring[], high: number[], by: number, near: number, low: number): Planes[] {
  const at = outlines.map(middle), left = new Set(at.keys()), out: Planes[] = [];
  for (const i of at.keys()) if (left.has(i)) {
    const set = [...left].filter((j) => len2(at[j][0] - at[i][0], at[j][1] - at[i][1]) < near).sort((a, b) => Math.abs(high[a] - high[i]) - Math.abs(high[b] - high[i]) || a - b).slice(0, by), ring = hullOf(set.flatMap((j) => outlines[j])), h = i ? set.reduce((s, j) => s + high[j], 0) / set.length : high[0], planes: Planes = [...floorAt(low), 0, 1, 0, h];
    set.forEach((j) => left.delete(j));
    out.push([...planes, ...walled(ring)]);
  }
  return out;
}
/** Upright planes along a ring, once it has lost those of its corners that add least, down to six. */
function walled(ring: Ring): Planes {
  const left = ring.slice();
  while (left.length > 6) {
    const adds = left.map((q, k) => areaOf([left[(k + left.length - 1) % left.length], q, left[(k + 1) % left.length]]));
    left.splice(adds.indexOf(Math.min(...adds)), 1);
  }
  return left.flatMap((q, k) => {
    const n = left[(k + 1) % left.length];
    return through([n[1] - q[1], 0, q[0] - n[0]], [q[0], 0, q[1]]);
  });
}
/** A block of a pile: from its own foot to its own top, a little in from where its edges are worn. */
const blockSolid = (p: Part): Solid[] => {
  const all = cornersOf([...planesOf(p), 0, 1, 0, Math.min(p.top, 1e3)]).map((q) => q[1]), lo = Math.min(...all), hi = Math.max(...all);
  return [{ shape: 'prism', outline: [[sectionAt(moved(planesOf(p), -p.thick * 0.06), (lo + hi) / 2)]], y: hi, thick: hi - Math.max(0, lo) }];
};
/** The outline round a set of plan points. */
function hullOf(points: V2[]): Ring {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: V2[]): V2[] => {
    const out: V2[] = [];
    for (const q of l) {
      while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (q[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (q[0] - out[out.length - 2][0]) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.slice().reverse())];
}

const f = (id: string, label: string, says: string, layer: RockForm['layer'], size: RockForm['size'], sunk: number, more: Partial<RockForm> = {}): RockForm => ({ id, label, says, layer, size, sunk, ...more });
export const ROCKS: RockForm[] = [
  f('boulder', 'Boulder', 'A block worn round, a few of its faces still flat', 'rocks', [[1.2, 3.2], [0.8, 2.2], [1.1, 2.8]], 0.25),
  f('slab', 'Slab', 'A tilted plate, one end propped up', 'rocks', [[2, 4.5], [0.7, 1.5], [1.6, 3.2]], 0.35),
  f('crag', 'Crag', 'Broken rock: blocks between joints, stepping down from the tallest', 'rocks', [[4, 9], [3, 8], [3.5, 7]], 0.12),
  f('outcrop', 'Outcrop', 'Beds of rock that come out of the ground, a broken face on one side', 'rocks', [[5, 12], [0.9, 2.8], [4, 9]], 0.4),
  f('tor', 'Tor', 'Great worn blocks piled one on another', 'rocks', [[4, 9], [4, 10], [3.2, 6]], 0.06),
  f('hoodoo', 'Hoodoo', 'A neck of soft rock under a lid of hard', 'rocks', [[2.6, 6.5], [5, 18], [2.5, 6]], 0.08),
  f('spire', 'Spire', 'A bundle of pinnacles', 'rocks', [[7, 14], [15, 40], [6.5, 13]], 0.06),
  f('arch', 'Arch', 'A wall of rock worn through: one walks under it', 'rocks', [[11, 30], [8, 21], [3.4, 7.5]], 0.1),
  f('stack', 'Sea stack', 'A tower the sea has cut off from its cliff', 'rocks', [[9, 24], [15, 45], [8, 20]], 0.1),
  f('column', 'Basalt columns', 'Six-sided columns broken off at unequal heights', 'rocks', [[2.8, 6.5], [1.5, 6], [2.6, 5.5]], 0.1),
  f('crystal', 'Crystals', 'Six-sided prisms from one root', 'rocks', [[1.2, 4.5], [1.4, 5.5], [1.2, 4.2]], 0.15, { of: 'crystal' }),
  f('serac', 'Serac', 'Leaning fins of ice between crevasses', 'rocks', [[4, 11], [4, 14], [3.5, 8]], 0.1, { of: 'glacier' }),
  f('iceblock', 'Block of ice', 'A fallen block, its edges melted a little', 'rocks', [[1.2, 3.4], [0.9, 2.4], [1.1, 3]], 0.15, { of: 'glacier' }),
  f('iceberg', 'Iceberg', 'A table or a peak of ice, seven parts in eight of it under water', 'rocks', [[22, 85], [9, 28], [18, 65]], 4, { of: 'glacier', floats: true }),
  f('floe', 'Floe', 'A plate of sea ice', 'rocks', [[4, 14], [0.18, 0.5], [3.5, 11]], 6, { of: 'ice', floats: true }),
  f('drift', 'Snow drift', 'What the wind let fall: a long back, a sharp crest', 'rocks', [[3, 9], [0.5, 1.7], [4, 12]], 0.12, { of: 'snow' }),
  f('coralrock', 'Coral rock', 'An old reef the sea has let go of: pitted, gnawed in at its foot', 'rocks', [[1.8, 6], [1, 3], [1.6, 5]], 0.15, { of: 'reef' }),
  f('cobble', 'Stone', 'A loose stone, worn smooth', 'stones', [[0.18, 0.5], [0.1, 0.32], [0.16, 0.42]], 0.25),
  f('shard', 'Shard', 'A splinter with sharp edges', 'stones', [[0.22, 0.75], [0.08, 0.3], [0.16, 0.5]], 0.2),
  f('rubble', 'Rubble', 'A small heap of broken stone', 'stones', [[0.9, 2.2], [0.28, 0.7], [0.8, 2]], 0.15),
  f('shingle', 'Shingle', 'A patch of flat pebbles', 'stones', [[0.8, 1.7], [0.06, 0.11], [0.7, 1.5]], 0.4),
  f('drystone', 'Dry-stone wall', 'A length of the wall round a field, laid without mortar, stones on edge along its top', 'stones', [[1.36, 1.44], [0.93, 0.98], [0.62, 0.7]], 0.4),
  f('iceshard', 'Splinters of ice', 'Broken ice that stands on end', 'stones', [[0.4, 1.3], [0.25, 0.95], [0.35, 1.1]], 0.15, { of: 'ice' }),
];
const MADE = new Map<string, Make>(Object.entries(FORMS)), kept = new Map<string, Bones>();
export function rockForm(id: string): RockForm {
  const it = ROCKS.find((x) => x.id === id);
  if (!it) throw new Error(`no form of rock "${id}"`);
  return it;
}
/** The size of a variant: small and great ones by turns, each a little out of proportion in a way of its own. */
function sizeOf(form: RockForm, variant: number): P3 {
  const r = stream(hash(variant, form.id), 'size'), t = variant * 0.6180339887 + 0.37, big = t - Math.floor(t);
  return form.size.map(([lo, hi]) => lerp(lo, hi, clamp(0.68 * big + 0.32 * r()))) as P3;
}
/** Kept, as it is asked for at every stone of a tile; nobody may write in it. */
export function bonesOf(id: string, variant: number): Bones {
  const key = `${id}/${variant}`;
  if (!kept.has(key)) {
    const form = rockForm(id), size = sizeOf(form, variant), d = (MADE.get(form.like ?? id) ?? FORMS.boulder)(stream(hash(variant, id), 'bones'), size, form, variant), [X, H, Z] = size;
    const b: Bones = { size, low: -H * form.sunk, reach: [-X * 0.56, -Z * 0.56, X * 0.56, Z * 0.56], unit: X, bite: 0, turn: 0, melt: 0, open: 1, wear: 0.5, round: 0, swell: 0, solids: [], inset: 0.3, least: 0.25, ...d, tops: d.tops ?? topsOf(d.parts, d.inset ?? 0.3, d.least ?? 0.25) };
    b.parts = b.parts.map((p) => (p.box === NOWHERE ? { ...p, box: boxed(p, b.low) } : p));
    kept.set(key, b);
  }
  return kept.get(key)!;
}
