// The bones of the land: its forms laid one on another, before rain and frost have been at them. A form is a function of a
// place and of the ground under it, so it is the same on every raster it is laid on: the place's own, and the wide one round it.
import { boxOf, grown, type Rect, type V2 } from '../geom';
import { clamp, cos, exp, len, lerp, pow, sin, smax, smooth, smoother, tan, PI, TAU } from '../maths';
import type { Form, Model } from '../model';
import { fbm2, noise2, ridged2 } from '../noise';
import { hash, hash2, rng } from '../rng';
import { dunes } from './dunes';
import { Line } from './line';
import { cubic } from './raster';

/** A raster with its middle at the origin. */
export interface Frame {
  nx: number;
  nz: number;
  cell: number;
}
export const frameOf = (size: readonly [number, number], cell: number): Frame => ({ nx: Math.round(size[0] / cell) + 1, nz: Math.round(size[1] / cell) + 1, cell });

/** The ground at a place while the forms are laid. */
export interface Spot {
  h: number;
  /** How much of its height stands in peaks and ranges: they are the greater of one another where they meet, and do not pile up. */
  up: number;
  /** 0 to 1: a hollow that somebody asked for, which the wear shall not drain or fill. */
  keep: number;
  /** 0 to 1: rock that stands, however loose the rest of the country is. */
  rock: number;
}
export interface Former {
  /** All it reaches; left out, everything. */
  box?: Rect;
  /** Laid when the wear is done: rock that is what the wear of ages left, and sand that lies where the wind put it yesterday. */
  late?: 'rock' | 'sand';
  /** It is a valley. */
  cuts?: boolean;
  /** Shown the ground it will be laid on, where it must know more of that than the one place. */
  look?(at: (x: number, z: number) => number): void;
  lay(x: number, z: number, s: Spot): void;
}
export interface Raised extends Frame {
  h: Float32Array;
  keep: Float32Array;
  rock: Float32Array;
}

/** The forms of a model, made ready to lay. */
export function formersOf(model: Model): Former[] {
  const all: Former[] = [], spot: Spot = { h: 0, up: 0, keep: 0, rock: 0 };
  // the ground at a place as it is before a form is laid: what a valley is cut into, what a crater was struck in
  const under = (many: number, uncut = false) => (x: number, z: number): number => {
    (spot.h = 0), (spot.up = 0);
    for (let i = 0; i < many; i++) if (!all[i].late && !(uncut && all[i].cuts) && meets(all[i].box, x, z)) all[i].lay(x, z, spot);
    return spot.h;
  };
  model.forms.forEach((f, k) => {
    const seed = hash(model.seed, `form/${k}/${f.kind}`);
    if (f.kind === 'craters') craters(f, seed, model, (g) => all.push(g(under(all.length))));
    else if (f.kind !== 'beds') all.push(former(f, seed, model, under(all.length), under(all.length, true)));
    if (f.kind === 'peak' && f.shape === 'volcano' && f.crater) all.push(pit(f, seed));
  });
  // no country is dead level: enough of a swell for water to know which way to go
  const swell = fbm2(hash(model.seed, 'swell'), { octaves: 3, gain: 0.45 }), L = clamp(Math.max(...model.size) * 0.3, 90, 700);
  all.push({ lay: (x, z, s) => void (s.h += 0.7 * swell(x / L + 0.31, z / L + 0.57)) });
  return all;
}
const meets = (b: Rect | undefined, x: number, z: number): boolean => !b || (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]);

/** Lays forms on a raster. `h` given, over what is there. */
export function raise(formers: readonly Former[], frame: Frame, late?: Former['late'], from?: Float32Array): Raised {
  const { nx, nz, cell } = frame, N = nx * nz, hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2, h = from ?? new Float32Array(N), up = new Float32Array(N), keep = new Float32Array(N), rock = new Float32Array(N), s: Spot = { h: 0, up: 0, keep: 0, rock: 0 };
  // (tables of rock are what is left of one country: each is told from the plain, and none stands on another)
  const plain = late === 'rock' ? Float32Array.from(h) : h;
  for (const g of formers) {
    if (g.late !== late) continue;
    g.look?.((x, z) => cubic(plain, nx, nz, (x + hx) / cell, (z + hz) / cell));
    const b = g.box ?? [-Infinity, -Infinity, Infinity, Infinity], i0 = Math.max(0, Math.ceil((b[0] + hx) / cell)), i1 = Math.min(nx - 1, Math.floor((b[2] + hx) / cell)), j0 = Math.max(0, Math.ceil((b[1] + hz) / cell)), j1 = Math.min(nz - 1, Math.floor((b[3] + hz) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0, k = j * nx + i0; i <= i1; i++, k++) {
      (s.h = h[k]), (s.up = up[k]), (s.keep = keep[k]), (s.rock = rock[k]);
      g.lay(i * cell - hx, j * cell - hz, s);
      (h[k] = s.h), (up[k] = s.up), (keep[k] = s.keep), (rock[k] = s.rock);
    }
  }
  return { nx, nz, cell, h, keep, rock };
}

/** A line whose end lies outside the place goes on the way it was going, through all the country round. */
function goingOn(line: readonly V2[], [w, d]: readonly [number, number]): V2[] {
  const out = line.map((p): V2 => [p[0], p[1]]), more = 6 * Math.max(w, d), past = ([x, z]: V2): boolean => Math.abs(x) >= w * 0.499 || Math.abs(z) >= d * 0.499;
  const on = (a: V2, b: V2): V2 => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1;
    return [b[0] + (dx / l) * more, b[1] + (dz / l) * more];
  };
  if (out.length > 1 && past(out[0])) out.unshift(on(out[1], out[0]));
  if (out.length > 1 && past(out[out.length - 1])) out.push(on(out[out.length - 2], out[out.length - 1]));
  return out;
}

/** Raises a spot by `y`, but only by as much as that is over what stands there already. */
const over = (s: Spot, y: number): void => {
  if (y <= 0) return;
  const up = s.up > 0 ? smax(s.up, y, 0.4 * Math.min(s.up, y)) : y;
  (s.h += up - s.up), (s.up = up);
};
/** 1 on whole numbers, 0 half way between them. */
const fold = (p: number): number => Math.abs(2 * (p - Math.floor(p)) - 1);

function former(f: Exclude<Form, { kind: 'craters' | 'beds' }>, seed: number, model: Model, under: (x: number, z: number) => number, uncut: (x: number, z: number) => number): Former {
  const r = rng(seed), ox = r.range(-50, 50), oz = r.range(-50, 50);
  switch (f.kind) {
    case 'base':
      return { lay: (x, z, s) => void (s.h += f.height - (f.tilt ? f.tilt[0] * x + f.tilt[1] * z : 0)) };
    case 'rolls': {
      const o = { octaves: 6, gain: 0.28 + f.rough * 0.3 }, soft = fbm2(seed, o), sharp = ridged2(seed + 1, o), wx = fbm2(seed + 2, { octaves: 2 }), wz = fbm2(seed + 3, { octaves: 2 }), w = f.warp ?? 0, ring = f.within && new Line(f.within, true), fade = f.fade ?? 50, k = 0.62 / f.length;
      return {
        ...(f.within ? { box: boxOf(f.within) } : {}),
        lay(x, z, s) {
          const share = ring ? 1 - smooth(-fade, 0, ring.off(x, z)) : 1;
          if (share <= 0) return;
          let u = x * k + ox, v = z * k + oz;
          if (w > 0) {
            const a = wx(u * 0.8, v * 0.8) * w, b = wz(u * 0.8, v * 0.8) * w;
            (u += a), (v += b);
          }
          s.h += share * f.height * (f.crest <= 0 ? soft(u, v) * 1.9 : f.crest >= 1 ? sharp(u, v) * 2.2 - 1.1 : lerp(soft(u, v) * 1.9, sharp(u, v) * 2.2 - 1.1, f.crest));
        },
      };
    }
    case 'range': {
      const way = goingOn(f.line, model.size), more = way.length > f.line.length && way[1][0] === f.line[0][0] && way[1][1] === f.line[0][1] ? 1 : 0, tall = way.map((_, i) => f.heights[clamp(i - more, 0, f.heights.length - 1)]), line = new Line(way), W = f.width, wob = fbm2(seed + 9, { octaves: 3 }), crag = ridged2(seed, { octaves: 5, gain: 0.55 }), run = noise2(seed + 5), bend = noise2(seed + 6), apart = W * 0.62;
      // along the crest summits and saddles, and how rough it is there
      const crest = (a: number): number => 1 - f.rough * 0.42 * (1 - fold(a * 0.8 + run(a * 0.7, 3.3) * 0.5)) + f.rough * 0.1 * run(a * 2.3, 9.1), broken = (x: number, z: number, q: number): number => lerp(1, 0.66 + 0.5 * crag((x / W) * 2.1 + oz, (z / W) * 2.1 + ox), f.rough * smooth(1, 0.7, q));
      // (what is asked for is how high its highest summit in the place stands, and not what is left of that by chance)
      let most = 1, asked = 1;
      for (let i = 0; i + 1 < way.length; i++) for (let n = 0; n < 24; n++) {
        const t = n / 24, x = lerp(way[i][0], way[i + 1][0], t), z = lerp(way[i][1], way[i + 1][1], t), high = lerp(tall[i], tall[i + 1], smooth(0, 1, t));
        if (Math.abs(x) < model.size[0] / 2 && Math.abs(z) < model.size[1] / 2) (asked = Math.max(asked, high)), (most = Math.max(most, high * crest((line.gone[i] + (line.gone[i + 1] - line.gone[i]) * t) / W) * broken(x, z, 0)));
      }
      const whole = clamp(asked / most, 1, 1.7);
      return {
        box: grown(boxOf(way), W * 1.35),
        lay(x, z, s) {
          const wx = x + wob(x / W + ox, z / W + oz) * W * 0.34, wz = z + wob(z / W + ox + 40, x / W + oz) * W * 0.34, q = line.near(wx, wz) / W;
          if (q >= 1) return;
          const at = line.at, a = line.along / W, t = smooth(0, 1, line.t), high = lerp(tall[at], tall[at + 1], t);
          // down each side spurs, those of one side between those of the other
          const spur = smooth(0, 1, fold((line.along / apart) + (line.side > 0 ? 0 : 0.5) + bend(a * 1.3 + ox, line.side * 3.7) * 0.55)), ends = smooth(0, 0.6, Math.min(line.along, line.long - line.along) / W);
          // (drawn no steeper than country stands, or the first slip would take its top away)
          const steepest = Math.max(1.02, (0.86 * W) / Math.max(1, high)), steep = pow(1 - q, Math.min(steepest, lerp(1.9, lerp(2.5, 1.12, spur), ends))), old = (1 - smoother(0, 1, q)) * lerp(0.72, 1, spur), body = lerp(old, steep, f.sharp);
          over(s, high * whole * crest(a) * body * broken(x, z, q));
        },
      };
    }
    case 'peak':
      return f.shape === 'mesa' || f.shape === 'butte' ? table(f, seed) : peak(f, seed);
    case 'hollow': {
      const at = f.at, R = f.radius, edge = fbm2(seed, { octaves: 3 }), level = under(at[0], at[1]), flat = f.flat ?? 0.3, rim = f.rim ?? 0;
      return {
        box: [at[0] - R * 1.9, at[1] - R * 1.9, at[0] + R * 1.9, at[1] + R * 1.9],
        lay(x, z, s) {
          const dx = (x - at[0]) / R, dz = (z - at[1]) / R, q = len(dx, dz) * (1 + 0.32 * edge(dx * 1.1 + ox, dz * 1.1 + oz));
          if (q >= 1.7) return;
          s.h = lerp(s.h, level, 0.75 * (1 - smooth(0.2, 1.1, q))) - f.depth * (1 - smoother(flat, 1, q)) + rim * smooth(0.55, 1, q) * (1 - smooth(1, 1.7, q));
          s.keep = Math.max(s.keep, 1 - smooth(1, 1.25, q));
        },
      };
    }
    case 'shelf': {
      const ring = new Line(f.outline, true), b = boxOf(f.outline), wide = Math.sqrt((b[2] - b[0]) * (b[3] - b[1])), L = clamp(wide * 0.22, f.edge, f.edge * 14), bay = fbm2(seed, { octaves: 5, gain: 0.52 }), top = fbm2(seed + 1, { octaves: 4 }), n = Math.max(0, Math.round(f.steps ?? 0));
      return {
        box: grown(b, L * 0.4),
        lay(x, z, s) {
          const off = ring.off(x, z) + bay(x / L + ox, z / L + oz) * L * 0.42 * f.rough, t = clamp(-off / f.edge);
          if (t <= 0) return;
          let y = smoother(0, 1, t);
          if (n) {
            const p = t * n, i = Math.min(n - 1, Math.floor(p));
            y = (i + smooth(0.5, 1, p - i) * 0.86 + (p - i) * 0.14) / n;
          }
          s.h += f.height * y + f.rough * Math.min(4, f.height * 0.04) * top(x / 90 + ox, z / 90 + oz) * t;
          if (f.height > f.edge * 0.45) s.rock = Math.max(s.rock, smooth(0.02, 0.1, t) * smooth(1.0, 0.9, t) * smooth(0.45, 0.9, f.height / f.edge));
        },
      };
    }
    case 'valley': {
      // its floor is graded: the ground along the line, evened and never rising the way it falls, less the depth
      const way = goingOn(f.line, model.size), line = new Line(way), n = Math.max(8, Math.min(240, Math.round(line.long / Math.max(8, f.floor + f.sides * 0.25)))), along = Array.from({ length: n + 1 }, (_, i) => line.place((line.long * i) / n)), raw = along.map((p) => under(...p)), was = along.map((p, i) => uncut(...p) - raw[i]), usual = [...was].sort((a, b) => a - b)[n >> 2];
      // (where it joins another as deep it comes in on the floor of that, and digs no pit there)
      const joined = raw.map((y, i) => (was[i] > usual + 1 ? y + Math.min(was[i] - usual, f.depth) * smooth(0.4, 0.75, f.depth / (was[i] - usual)) : y)), span = Math.max(1, Math.round((n * Math.min(line.long, Math.max(...model.size))) / line.long / 7));
      const even = joined.map((_, i) => {
        let t = 0, m = 0;
        for (let k = Math.max(0, i - span); k <= Math.min(n, i + span); k++) (t += joined[k]), m++;
        return t / m;
      });
      const down = even[0] >= even[n];
      for (let i = 1; i <= n; i++) {
        const k = down ? i : n - i, last = down ? k - 1 : k + 1;
        even[k] = Math.min(even[k], even[last] - (0.0015 * line.long) / n);
      }
      const sway = fbm2(seed, { octaves: 3 }), side = fbm2(seed + 1, { octaves: 4, gain: 0.55 }), half = f.floor / 2, wide = half + f.sides, W = Math.max(f.floor, f.sides), sways = Math.min(f.floor * 0.3, f.sides * 0.18);
      return {
        cuts: true, box: grown(boxOf(way), wide * 1.35),
        lay(x, z, s) {
          const d = line.near(x + sway(x / W / 2 + ox, z / W / 2) * sways, z + sway(z / W / 2 + oz, x / W / 2 + 7) * sways);
          let q = (d - half) / f.sides;
          if (q >= 1.3) return;
          q *= 1 + 0.4 * side((x / f.sides) * 1.4 + ox, (z / f.sides) * 1.4 + oz) * smooth(0, 0.35, q);
          if (q >= 1) return;
          const p = (line.along / line.long) * n, i = Math.min(n - 1, Math.floor(p)), floor = lerp(even[i], even[i + 1], p - i) - f.depth, c = q <= 0 ? 0 : lerp(lerp(q, smooth(0, 1, q), 0.4), q * q * q * (1.35 - 0.35 * q), f.round);
          const y = q <= 0 ? floor : lerp(floor + Math.max(0, q) * 1.5, Math.max(s.h, floor), clamp(c));
          if (y < s.h) s.h = y;
        },
      };
    }
    case 'coast': {
      const ring = new Line(f.outline, true), S = f.shore, wob = fbm2(seed, { octaves: 7, gain: 0.58 }), pick = noise2(seed + 3), bed = fbm2(seed + 4, { octaves: 4 }), cliff = f.cliff ?? 0, face = fbm2(seed + 5, { octaves: 3 });
      return {
        lay(x, z, s) {
          const off = ring.off(x, z) + wob(x / (S * 4.4) + ox, z / (S * 4.4) + oz) * S * 2.6 * f.rough, m = -off;
          if (m >= S) return;
          // (cliffs stand on some stretches of the shore and beaches lie on others)
          const c = cliff <= 0 ? 0 : cliff >= 1 ? 1 : smooth(-0.16, 0.16, pick(x / (S * 2.3) + oz, z / (S * 2.3) + ox) + (cliff - 0.5) * 1.5);
          if (m > 0) {
            const beach = (2.8 * m) / (m + 13), soft = lerp(beach, s.h, smoother(0, 1, m / S));
            const ledge = 3 + 9 * (face(x / 60, z / 60) + 0.6), foot = -1 + 2.2 * smooth(0, ledge, m) + face(x / 9, z / 9) * 0.7, hard = lerp(foot, s.h, smoother(ledge, ledge + 3 + Math.max(0, s.h) * 0.22, m));
            // (what is under the sea already, an arm of it say, stays)
            s.h = lerp(s.h, lerp(soft, hard, c), smooth(-2, 1, s.h));
            s.rock = Math.max(s.rock, c * smooth(ledge * 0.6, ledge, m) * smooth(S * 0.9, S * 0.5, m));
          } else {
            const g = smooth(0, S * 2.6, off), sand = -0.045 * Math.min(off, 55), rock = -5 * smooth(0, 14, off) - 0.02 * Math.min(off, 100);
            s.h = Math.min(s.h, lerp(sand, rock, c)) - f.deep * lerp(g * g, g, c * 0.5) * (1 + 0.16 * bed(x / S + ox, z / S + oz));
          }
        },
      };
    }
    case 'dunes':
      return dunes(f, seed, model);
  }
}

/** How fast a cone falls away from its top, and how high of its height a volcano's crater is struck off. (One with a crater would have gone on above it by a fifth.) */
const slimOf = (f: Extract<Form, { kind: 'peak' }>): number => clamp((0.92 * f.radius) / (f.height * (f.crater ? 1.19 : 1)) - 0.5, 0.15, f.shape === 'volcano' ? 2.7 : 2.2);
const lipOf = (f: Extract<Form, { kind: 'peak' }>): number => (exp(-slimOf(f) * (f.crater ?? 0)) - exp(-slimOf(f))) / (1 - exp(-slimOf(f)));
/** The pit in the top of a volcano. It is laid when the wear is done: streams would have opened it on one side, as they do when the fire has been out for long. */
function pit(f: Extract<Form, { kind: 'peak' }>, seed: number): Former {
  const R = f.radius * f.crater!, [cx, cz] = f.at, deep = Math.min(0.6 * f.height, 0.75 * R), lobe = fbm2(seed + 6, { octaves: 4 }), n = fbm2(seed + 7, { octaves: 4 });
  let floor = 0;
  return {
    late: 'rock', box: [cx - R * 1.8, cz - R * 1.8, cx + R * 1.8, cz + R * 1.8],
    look(at) {
      // (the lowest of its rim says how high its floor lies)
      floor = Infinity;
      for (let i = 0; i < 24; i++) floor = Math.min(floor, at(cx + R * cos((i / 24) * TAU), cz + R * sin((i / 24) * TAU)));
      floor -= deep;
    },
    lay(x, z, s) {
      const dx = (x - cx) / R, dz = (z - cz) / R, w = len(dx, dz) * (1 + 0.25 * f.rough * lobe(dx * 0.8, dz * 0.8)), wall = smoother(0.4, 1.02, w), rim = s.h + 0.09 * R * smooth(1.8, 1, w) * (1 + 0.8 * n(dx * 2.1, dz * 2.1));
      s.h = lerp(Math.min(rim, floor + deep * 0.06 * n(dx * 4, dz * 4 + 9)), rim, wall);
      (s.keep = Math.max(s.keep, smooth(1.1, 0.9, w))), (s.rock = Math.max(s.rock, smooth(1.3, 1.05, w) * smooth(0.45, 0.65, w)));
    },
  };
}
function peak(f: Extract<Form, { kind: 'peak' }>, seed: number): Former {
  const r = rng(seed), R = f.radius, H = f.height, [cx, cz] = f.at, ox = r.range(-50, 50), oz = r.range(-50, 50), lobe = fbm2(seed + 1, { octaves: 4, gain: 0.55 }), rough = fbm2(seed + 2, { octaves: 5, gain: 0.55 }), crag = ridged2(seed + 3, { octaves: 5, gain: 0.55 });
  // the ridges of a horn, three to five, thrown round it
  const many = r.int(3, 5), turn = r() * TAU, arms: V2[] = Array.from({ length: many }, (_, i) => {
    const a = turn + ((i + r.range(-0.22, 0.22)) / many) * TAU;
    return [cos(a), sin(a)];
  });
  const crater = f.crater ?? 0, slim = slimOf(f), foot = exp(-slim), lip = lipOf(f), stands = crater > 0 && f.shape === 'volcano' ? Math.max(H * 0.5, H - 0.09 * R * crater) / lip : H;
  return {
    box: [cx - R * 1.5, cz - R * 1.5, cx + R * 1.5, cz + R * 1.5],
    lay(x, z, s) {
      const dx = x - cx, dz = z - cz, d = len(dx, dz), ux = d > 0 ? dx / d : 0, uz = d > 0 ? dz / d : 0, near = d / R;
      // its outline goes in and out by the way one looks from the top, and by the place
      const q = near * (1 + (0.3 * lobe(ux * 0.9 + ox, uz * 0.9 + oz) + 0.3 * lobe((x / R) * 1.7 + oz, (z / R) * 1.7 + ox)) * (0.25 + f.rough) * smooth(0.05, 0.6, near));
      if (q >= 1) return;
      const g = 1 - q, n = rough((x / R) * 3.1 + ox, (z / R) * 3.1 + oz);
      let y = 0, rock = 0;
      if (f.shape === 'dome') y = (1 - q * q) * (1 - q * q) * (1 + 0.22 * f.rough * n);
      else if (f.shape === 'shield') y = pow(g, 1.35) * (1 - 0.35 * q * g) * (1 + 0.14 * f.rough * n);
      else if (f.shape === 'cone') y = ((exp(-slim * q) - foot) / (1 - foot)) * (1 + 0.26 * f.rough * n * smooth(0, 0.3, q));
      else if (f.shape === 'horn') {
        let c = -1;
        for (const a of arms) c = Math.max(c, a[0] * ux + a[1] * uz);
        const ridge = smooth(0.55, 1, c);
        y = pow(g, Math.min(lerp(2.7, 1.25, ridge), Math.max(1.05, (1.25 * R) / H))) * lerp(1, 0.72 + 0.42 * crag((x / R) * 2.4 + ox, (z / R) * 2.4 + oz), f.rough * smooth(0, 0.15, q)), (rock = smooth(0.7, 0.4, q) * 0.8);
      } else if (f.shape === 'volcano') {
        // streams of old lava, broad and low, run down from the top
        const flow = rough(ux * 2.6 + ox, uz * 2.6 + q * 0.6 + oz);
        y = ((exp(-slim * q) - foot) / (1 - foot)) * (1 + f.rough * (0.2 * flow * smooth(crater, crater + 0.3, q) + 0.08 * n));
        // (no stream has worked back as far as its top yet)
        if (crater > 0) (y = Math.min(y, lip)), (s.keep = Math.max(s.keep, 0.9 * (1 - smooth(1.2, 3, q / crater))));
      }
      over(s, stands * y);
      s.rock = Math.max(s.rock, rock);
    },
  };
}

/**
 * A table or a tower of rock: a flat top, a sheer wall that goes in and out in bays and buttresses, a ledge where softer rock lies under
 * the hard, and what fell from it lying against its foot as steep as it can. The wear would make a hill of it: it is what the wear left.
 */
function table(f: Extract<Form, { kind: 'peak' }>, seed: number): Former {
  const r = rng(seed), R = f.radius, H = f.height, [cx, cz] = f.at, ox = r.range(-50, 50), oz = r.range(-50, 50), butte = f.shape === 'butte', lobe = fbm2(seed + 1, { octaves: 3, gain: 0.55 }), bay = fbm2(seed + 2, { octaves: 4, gain: 0.4 }), top = fbm2(seed + 3, { octaves: 3 });
  // how much of its height is fallen stone, how far that reaches, and the ledge over it
  const heap = Math.min(H * r.range(0.26, 0.38) * (butte ? 1.1 : 1), R * 0.34), reach = heap / 0.6, ledge = H > 60 ? H * r.range(0.1, 0.2) : 0, shelf = ledge > 0 ? Math.min(R * 0.12, ledge * r.range(0.6, 1.3)) : 0, T = Math.max(R * 0.16, R - reach - shelf), wall = Math.max(0.8, H * 0.05), long = clamp(T * 0.45, 14, 160);
  // (rough ones have had their edges eaten off, and are round over their walls)
  const head = 0.42 * smooth(0.78, 0.9, f.rough);
  let level = 0;
  return {
    late: 'rock', box: [cx - R * 1.6, cz - R * 1.6, cx + R * 1.6, cz + R * 1.6],
    look(at) {
      // (from the lower ground about it: another may stand against its side)
      const foot = Array.from({ length: 20 }, (_, i) => at(cx + R * 1.05 * cos((i / 20) * TAU), cz + R * 1.05 * sin((i / 20) * TAU))).sort((a, b) => a - b);
      level = f.top ?? H + (foot[0] + foot[1] + foot[2] + foot[3]) / 4;
    },
    lay(x, z, s) {
      const dx = x - cx, dz = z - cz, d = len(dx, dz), ux = d > 0 ? dx / d : 0, uz = d > 0 ? dz / d : 0;
      if (level <= s.h) return;
      // metres outside the edge of its top; the outline goes in and out by the way one looks from the middle, and by the place
      const wild = 0.25 + f.rough, e = d * (1 - 0.34 * wild * lobe(ux * 0.9 + ox, uz * 0.9 + oz)) - T + bay(x / long + oz, z / long + ox) * long * 0.5 * wild * smooth(0, 0.5 * T, d);
      let y = 0, rock = 1;
      if (e <= 0) (y = 1 - head * (1 + e / T) * (1 + e / T) + (0.012 * top(x / 70 + ox, z / 70 + oz) * Math.min(120, H)) / H), (rock = 0.35 + 0.65 * smooth(-10, 0, e));
      else {
        const low = heap / H, high = (heap + ledge) / H, gully = 1 + 0.4 * f.rough * bay(ux * 3.7 + oz, uz * 3.7 + ox);
        if (e < wall) y = lerp(1 - head, high, e / wall);
        else if (e < wall + shelf) y = lerp(high, low + 0.4 * (high - low), (e - wall) / shelf);
        else {
          const t = (e - wall - shelf) / (reach * gully), foot = shelf > 0 ? smooth(0, 0.06, t) : 1;
          if (t >= 1) return;
          (y = lerp(low + 0.4 * (high - low), low * (1 - t) * (1.12 - 0.12 * t), foot)), (rock = 0.9 * (1 - smooth(0, 0.14, t)));
        }
      }
      const up = s.h + (level - s.h) * y;
      if (up > s.h) (s.h = up), (s.rock = Math.max(s.rock, rock));
    },
  };
}

/** Pits, the oldest first: each blots out what was there, and the old ones have lost their edges. */
function craters(f: Extract<Form, { kind: 'craters' }>, seed: number, model: Model, put: (g: (under: (x: number, z: number) => number) => Former) => void): void {
  const [w, d] = model.size, ring = f.within && new Line(f.within, true), b = f.within ? boxOf(f.within) : ([-w / 2, -d / 2, w / 2, d / 2] as Rect), [lo, hi] = f.radius, all: { at: V2; R: number; age: number; seed: number }[] = [];
  const strike = (from: number, many: number, r: ReturnType<typeof rng>, where: () => V2): void => {
    for (let i = 0; i < many; i++) {
      const at = where(), u = r(), age = r();
      // small ones are many and great ones few, but one is as great as they come
      all.push({ at, R: i === 0 && from === 0 ? hi : lo / Math.sqrt(1 - u * (1 - (lo * lo) / (hi * hi))), age, seed: hash2(seed, from, i) });
    }
  };
  const r = rng(seed), some = (): V2 => {
    for (let t = 0; t < 40; t++) {
      const p: V2 = [r.range(b[0], b[2]), r.range(b[1], b[3])];
      if (!ring || ring.holds(...p)) return p;
    }
    return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  };
  strike(0, f.count, r, some);
  // (and as many to the same ground outside the place, where they are anywhere)
  if (!ring && model.beyond === 'same') {
    const o = rng(hash(seed, 'round'));
    strike(1, Math.min(600, f.count * 15), o, () => {
      const p: V2 = [o.range(-2, 2) * w, o.range(-2, 2) * d];
      return Math.abs(p[0]) < w / 2 && Math.abs(p[1]) < d / 2 ? [p[0] + (p[0] < 0 ? -w / 2 : w / 2), p[1]] : p;
    });
  }
  all.sort((p, q) => q.age - p.age || q.R - p.R);
  for (const c of all) put((under) => crater(c.at, c.R, 1 - c.age, c.seed, under));
}
function crater([cx, cz]: V2, R: number, fresh: number, seed: number, under: (x: number, z: number) => number): Former {
  const edge = fbm2(seed, { octaves: 3 }), n = fbm2(seed + 1, { octaves: 4 }), great = smooth(150, 420, R), sharp = smooth(0.1, 0.75, fresh);
  const deep = ((0.42 * R) / (1 + R / 700)) * lerp(0.38, 1, sharp), rim = 0.085 * R * lerp(0.22, 1, sharp) * lerp(1, 0.6, great), flat = lerp(0.05, 0.5, Math.max(great, 1 - sharp) * 0.9);
  let level = 0;
  for (let i = 0; i < 8; i++) level += under(cx + R * 0.9 * cos((i / 8) * TAU), cz + R * 0.9 * sin((i / 8) * TAU)) / 8;
  return {
    box: [cx - R * 2.8, cz - R * 2.8, cx + R * 2.8, cz + R * 2.8],
    lay(x, z, s) {
      const dx = (x - cx) / R, dz = (z - cz) / R, d = len(dx, dz);
      if (d >= 2.8) return;
      const q = d * (1 + 0.16 * edge(dx * 0.9, dz * 0.9 + 5)), a = clamp((q - flat) / (1 - flat)), wall = great > 0 ? lerp(a * a, (Math.floor(a * 3) + smooth(0.45, 1, a * 3 - Math.floor(a * 3))) / 3, great * 0.45 * sharp) : lerp(a * a, smooth(0, 1, a), 1 - sharp);
      if (q < 1) {
        const top = 0.3 * deep * great * (1 - smooth(0.02, 0.24, q * (1 + 0.5 * n(dx * 5, dz * 5)))) * lerp(0.6, 1, sharp);
        s.h = lerp(lerp(level, s.h, 0.3 + 0.7 * smooth(0.5, 1, q)) - deep, s.h + rim, wall) + top + n(dx * 4, dz * 4) * 0.03 * deep;
        s.keep = Math.max(s.keep, smooth(0.25, 0.5, fresh));
      } else {
        const q3 = 1 / (q * q * q);
        s.h += rim * q3 * (1 + 0.5 * n(dx * 3.3, dz * 3.3)) * smooth(2.7, 1.4, q);
      }
      s.up = 0;
    },
  };
}
/** Tangent of an angle in degrees. */
export const steepness = (degrees: number): number => tan((degrees * PI) / 180);
