// What stands in water, at its edge and under it.
import type { P3 } from '../../geom';
import { clamp, cos, lerp, pow, sin, TAU } from '../../maths';
import { ball, cross, unit } from '../../mesh/build';
import { fbm3 } from '../../noise';
import { hash, type Rng } from '../../rng';
import { sward } from './grass';
import { across, add, along, arc, between, dim, dome, few, form, give, grow, lathe, linear, mix, over, ribbon, sideOf, stalks, stem, tone, way, type Bunch, type Give } from './parts';

const UP: P3 = [0, 1, 0];
const shade = (t: number): P3 => tone(lerp(0.42, 1.12, t));
// A great clump of grass: the same blades as grass of a tuft's size, and more of them.
form('clump', (b) => sward(b, b.c > 0.5 || b.lod === 2 ? 'spikes' : 'blades'));

// Canes with leaves in two ranks, all blown to one side, and a plume that hangs the same way.
form('reed', (b) => {
  const { p } = b.s, h = b.size.height, bend = p.bend * h, k = b.leaves({}, true), c = over(linear(p.plume), linear(b.s.leaves[1])), fat = lerp(1, 2.2, b.c), n = b.lod === 2 ? 6 : b.lod ? 7 : few(p.stems, 6, b.c), lee = b.dice('lee')() * TAU;
  b.whole = 'first';
  for (const s of stalks(b, n, b.size.crown * 0.5, 0.68)) {
    const g = give(bend, h, s.phase), plume = h * p.long * (0.8 + 0.4 * s.own[0]), neck = s.high - plume * 0.55, line = arc(s.at, s.yaw, { high: neck }, 0.02 + 0.06 * s.out, 0.1 + 0.16 * s.own[1], 2, 1.6), w = p.stem * fat, k1 = 0.88 + 0.24 * s.own[2], a0 = lee + (s.own[0] - 0.5) * 0.9;
    ribbon(k, b.lod ? [line[0], line[2]] : line, sideOf(s.yaw), { wide: b.lod ? [w * (b.lod === 2 ? 9 : 4), 0] : [w * 1.4, w * 1.2, w * 0.7], tint: (t) => dim(shade(0.1 + 0.8 * t), k1), give: g, up: 0.45 });
    if (b.lod < 2) for (let j = 0, m = b.lod ? 3 : b.c > 0.5 ? 4 : 5; j < m; j++) {
      const t = lerp(0.24, 0.92, (j + 0.3) / m), a = a0 + (j % 2 ? 0.75 : -0.75), l = h * p.leaf * lerp(1.1, 0.75, t) * (0.85 + 0.3 * ((s.own[1] * 7 + j * 0.37) % 1));
      ribbon(k, arc(along(line, t).at, a, { long: l }, 0.35, 1.75, b.lod ? 1 : 2), sideOf(a), { wide: b.lod ? [h * p.leafwide * fat * 1.7, 0] : [h * p.leafwide * fat * 0.7, h * p.leafwide * fat, 0], tint: (v) => dim(shade(0.45 + 0.55 * v), k1), give: g, flutter: 0.05, up: 0.4 });
    }
    const top = line[2], m = b.lod ? 1 : 4;
    if (b.lod === 2) { ribbon(k, arc(add(top, UP, -0.1 * plume), a0, { high: s.high - neck + 0.1 * plume }, 0.4, 0.9, 1), sideOf(a0), { wide: [plume * 0.5, 0], tint: () => dim(c, k1), give: g, up: 0.45 }); continue; }
    for (let j = 0; j < m; j++) {
      const a = a0 + (j - 1.5) * 0.5 * (m > 1 ? 1 : 0), from = m > 1 ? 0.12 + 0.2 * j : 0.25;
      ribbon(k, arc(add(top, UP, m > 1 ? -0.04 * plume * j : 0), a, m > 1 ? { long: plume * (1 - 0.1 * j) } : { high: s.high - neck }, from, from + 1.3, 2), sideOf(a), { wide: [0, plume * (b.lod ? 0.42 : 0.2) * lerp(1, 1.6, b.c), 0], tint: (t) => dim(c, k1 * lerp(0.85, 1.15, t)), give: g, flutter: 0.03, up: 0.45 });
    }
  }
});

// Straps that stand straight up, and brown clubs among them.
form('cattail', (b) => {
  const { p } = b.s, h = b.size.height, bend = p.bend * h, k = b.leaves({}, true), club = b.part('clubs', { color: '#ffffff', kind: 'matte' }), brown = linear(p.club), pale = linear(p.tip), fat = lerp(1, 1.8, b.c);
  b.whole = 'first';
  const n = b.lod === 2 ? 4 : b.lod ? 9 : few(p.leaves, 9, b.c), m = b.lod === 2 ? 2 : b.lod ? 3 : few(p.stems, 4, b.c), segs = b.lod === 2 ? 1 : b.lod ? 2 : 3;
  for (const s of stalks(b, n, b.size.crown * 0.62, 0.62, 'straps')) {
    const over1 = s.own[2] > 0.8 && !b.lod, w = p.wide * fat * [1, 1.8, 5][b.lod];
    ribbon(k, arc(s.at, s.yaw, over1 ? { long: s.high * 0.72 } : { high: s.high * 0.93 }, 0.02 + 0.1 * s.out, over1 ? 1.65 : 0.2 + 0.25 * s.own[1], segs, 2.2), sideOf(s.yaw + s.own[0]), { wide: segs === 1 ? [w, 0] : segs === 2 ? [w * 0.6, w, 0] : [w * 0.8, w, w * 0.8, 0], tint: (t) => dim(shade(t), 0.88 + 0.24 * s.own[0]), give: give(bend, h, s.phase), flutter: 0.02, up: 0.45 });
  }
  for (const s of stalks(b, m, b.size.crown * 0.5, 0.82, 'clubs')) {
    const g = give(bend * 0.8, h, s.phase), l = h * p.long * (0.85 + 0.3 * s.own[0]), tip = h * 0.055, neck = s.high - l - tip, line = arc(s.at, s.yaw, { high: neck }, 0.02, 0.1 + 0.08 * s.own[1], 1), to = along(line, 1).to, r = p.fat * lerp(1, 1.55, b.c) * (b.lod === 2 ? 1.6 : 1), top = line[1], high = (s.high - top[1]) / Math.max(0.5, to[1]);
    ribbon(k, line, sideOf(s.yaw), { wide: [p.stem * fat * 2 * [1, 1.5, 3][b.lod], p.stem * fat * 1.6 * [1, 1.5, 3][b.lod]], tint: (t) => shade(0.2 + 0.6 * t), give: g, up: 0.45 });
    if (b.lod === 2) ribbon(club, [top, add(top, to, high * 0.5), add(top, to, high)], sideOf(s.yaw), { wide: [0, r * 3, 0], tint: () => brown, give: g, up: 0.35 });
    else lathe(club, top, to, b.lod ? [[r * 0.9, 0], [r, high * 0.72], [0, high]] : [[r * 0.5, 0], [r, high * 0.06], [r, high * 0.72], [r * 0.18, high * 0.79], [0, high]], b.lod ? 3 : 5, { give: g, tint: (t) => (t < 0.8 ? dim(brown, 0.85 + 0.3 * t) : pale) });
  }
});

// Three-sided stems with a mop of threads on each.
form('papyrus', (b) => {
  const { p } = b.s, h = b.size.height, bend = p.bend * h, k = b.leaves({}, true), fat = lerp(1, 1.9, b.c), n = b.lod === 2 ? 4 : b.lod ? 5 : few(p.stems, 5, b.c);
  b.whole = 'first';
  for (const s of stalks(b, n, b.size.crown * 0.45, 0.62)) {
    const g = give(bend, h, s.phase), r = h * p.r * (0.85 + 0.3 * s.own[0]), line = arc(s.at, s.yaw, { high: s.high - r * 0.62 }, 0.03 + 0.12 * s.out, 0.14 + 0.25 * s.out + 0.1 * s.own[1], 2, 1.6), w = p.stem * fat, k1 = 0.9 + 0.2 * s.own[2], { at, to } = along(line, 1);
    if (b.lod) ribbon(k, [line[0], at], sideOf(s.yaw), { wide: [w * (b.lod === 2 ? 5 : 3.4), b.lod === 2 ? 0 : w * 1.5], tint: (t) => dim(shade(0.1 + 0.8 * t), k1), give: g, up: 0.45 });
    else stem(k, [line[0], at], [w, w * 0.6], 3, { give: g, tint: (t) => dim(shade(0.1 + 0.8 * t), k1) });
    // threads go out all round, the lower ones hanging; far off they are a mop
    if (b.lod === 2) { for (const turn of [0, 1.57]) ribbon(k, [at, add(at, to, r * 0.6)], sideOf(s.yaw + turn), { wide: [0, r * 1.7], tint: (t) => dim([1.02, 1.05, 0.9], k1 * lerp(0.72, 1.2, t)), give: g, up: 0.5 }); continue; }
    const m = b.lod ? 7 : b.c > 0.5 ? 11 : 10, [u, v] = across(to);
    for (let j = 0; j < m; j++) {
      const f = (j + 0.5) / m, a = j * 2.4 + s.phase * 6, up = lerp(1.35, -0.25, pow(f, 0.8)), out = unit(add(add(dim(u, cos(a) * cos(up)), v, sin(a) * cos(up)), to, sin(up))), mid = add(at, out, r * 0.62), end = add(add(at, out, r * 1.02), UP, -0.3 * r * f), wide = r * (b.lod ? 0.3 : 0.075) * lerp(1, 2.2, b.c);
      ribbon(k, b.lod ? [at, end] : [at, mid, end], unit([-out[2], 0.001, out[0]]), { wide: b.lod ? [0, wide] : [wide * 0.5, wide, 0], tint: (t) => dim([1.02, 1.05, 0.9], k1 * lerp(0.72, 1.2, t)), give: g, flutter: 0.05, up: 0.5 });
    }
  }
});

// Long stalks from a holdfast up towards the light, with blades that stream from them. Water moves it far and slowly.
form('kelp', (b) => {
  const { p } = b.s, h = b.size.height, bend = p.bend * h, k = b.leaves({}, true), fat = lerp(1, 1.5, b.c), n = b.lod === 2 ? 2 : few(p.stems, 2, b.c), segs = b.lod === 2 ? 2 : b.lod ? 3 : 6, r = b.dice('blades'), lee = r() * TAU;
  b.whole = 'first';
  for (const s of stalks(b, n, b.size.crown * 0.3, 0.66)) {
    const g = give(bend, h, s.phase), w = p.stem * fat, line: P3[] = Array.from({ length: segs + 1 }, (_, i) => {
      const t = i / segs, wave = b.size.crown * 0.22 * t;
      return [s.at[0] + sin(t * 5 + s.phase * 6) * wave + cos(s.yaw) * t * b.size.crown * 0.25, s.high * (b.lod === 2 ? 0.92 : 0.88) * t, s.at[2] + cos(t * 4 + s.phase * 6) * wave + sin(s.yaw) * t * b.size.crown * 0.25];
    });
    if (b.lod) ribbon(k, line, sideOf(s.yaw), { wide: line.map((_, i) => (i === segs ? 0 : w * (b.lod === 2 ? 9 : 4))), tint: (t) => shade(0.1 + 0.8 * t), give: g, up: 0.4 });
    else stem(k, line, line.map((_, i) => (i === segs ? 0 : w * (1.4 - 0.7 * (i / segs)))), 3, { give: g, tint: (t) => shade(0.1 + 0.8 * t) });
    const m = b.lod === 2 ? 3 : b.lod ? 7 : few(p.blades, 11, b.c);
    for (let j = 0; j < m; j++) {
      const t = lerp(0.1, 1, (j + 0.6) / m), at = along(line, t).at, a = lee + (j % 2 ? 1 : -1) * 0.6 + (r() - 0.5) * 1.2, l = h * p.leaf * lerp(0.75, 1.15, t) * lerp(0.8, 1.15, r()), wide = l * p.leafwide * lerp(1, 1.5, b.c) * [1, 1.3, 1.7][b.lod], k1 = 0.8 + 0.4 * r(), wavy = r() * 6;
      if (b.lod) ribbon(k, arc(at, a, { long: l }, 0.7, 1.95, b.lod === 2 ? 1 : 2), sideOf(a), { wide: b.lod === 2 ? [wide, 0] : [0, wide, 0], tint: (v) => dim(shade(0.3 + 0.35 * t + 0.35 * v), k1), give: g, flutter: 0.08, up: 0.45 });
      else {
        // a blade is puckered along its edges, and hangs by a float full of air
        const leafline = arc(at, a, { long: l }, 0.85, 2.05, 3, 0.9).map((q, i) => add(q, sideOf(a), sin(i * 2.1 + wavy) * wide * 0.8));
        ribbon(k, leafline, sideOf(a), { wide: [wide * 0.35, wide, wide * 0.8, 0], tint: (v) => dim(shade(0.3 + 0.35 * t + 0.4 * v), k1), give: g, flutter: 0.09, up: 0.4 });
        if (j % 2 === 0) dome(k, add(at, way(a, 0.6), wide * 0.1), way(a, 0.6), wide * 0.2, wide * 0.5, 4, 1, { give: g, tint: () => [1.5, 1.3, 0.9] });
      }
    }
  }
});

/** A bough of coral; what grows from it is of the next `age`. */
interface Branch {
  line: P3[];
  from: number;
  to: number;
  age: number;
}
function branching(r: Rng, at: P3, way0: P3, long: number, thick: number, o: { ages: number; fork: number; spread: number; shrink: number; rise: number }, age = 0, out: Branch[] = []): Branch[] {
  const mid = add(at, way0, long * 0.5), to = unit(add(way0, UP, o.rise)), end = add(mid, to, long * 0.5), thin = thick * (age === o.ages ? 0.62 : 0.78);
  out.push({ line: [at, mid, end], from: thick, to: thin, age });
  if (age === o.ages) return out;
  const n = 2 + (r() < o.fork ? 1 : 0), [u, v] = across(to), turn = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU, next = unit(add(add(to, u, cos(a) * o.spread), v, sin(a) * o.spread));
    branching(r, i % 2 ? between(mid, end, 0.45 + 0.5 * r()) : end, next, long * o.shrink * lerp(0.8, 1.15, r()), thin, o, age + 1, out);
  }
  return out;
}
/** Moves and grows a set of boughs so that it stands as high as the plant and as wide. */
function fitted(b: Bunch, all: Branch[], wide: number): Branch[] {
  let top = 1e-6, out = 1e-6;
  for (const x of all) for (const q of x.line) (top = Math.max(top, q[1] + x.to)), (out = Math.max(out, Math.sqrt(q[0] * q[0] + q[2] * q[2])));
  const sy = b.size.height / top, sx = wide / out;
  return all.map((x) => ({ ...x, line: x.line.map((q): P3 => [q[0] * sx, q[1] * sy, q[2] * sx]) }));
}

// Antlers: boughs that fork in space, pale at the tips where they grow.
form('coralbranch', (b) => {
  const { p } = b.s, h = b.size.height, k = b.part('coral', { color: b.s.leaves[1], varies: b.s.leaves[0], kind: 'matte' }), tip = over(linear(p.tip), linear(b.s.leaves[1])), r = b.dice('boughs'), g: Give = give(0, h, 0), n = p.stems, all: Branch[] = [];
  b.whole = 'first';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r() * 0.8, lean = i ? lerp(0.35, 0.95, r()) : 0.1;
    branching(r, [cos(a) * 0.08, 0, sin(a) * 0.08], [cos(a) * sin(lean), cos(lean), sin(a) * sin(lean)], 0.42, 0.075, { ages: 2, fork: 0.35, spread: 0.75, shrink: 0.72, rise: 0.4 }, 0, all);
  }
  if (b.lod === 2) {
    for (const s of stalks(b, 6, 0.05, 0.75)) {
      const out = b.size.crown * 0.92 * s.out, end: P3 = [cos(s.yaw) * out, s.high, sin(s.yaw) * out];
      ribbon(k, [[0, 0, 0], between([0, 0, 0], end, 0.65), end], sideOf(s.yaw), { wide: [0, h * 0.45, 0], tint: (t) => mix(tone(0.55 + 0.5 * t), tip, t * 0.55), give: g });
    }
    return;
  }
  const thick = lerp(1, 1.75, b.c) * h * p.thick, seen = fitted(b, all, b.size.crown * 0.96).filter((x) => (b.lod ? x.age < 2 || x.line[2][1] > h * 0.55 : b.c < 0.6 || x.age < 2 || x.line[2][1] > h * 0.62));
  for (const x of seen) {
    const wide = thick * (x.from / 0.075), end = thick * (x.to / 0.075), lit = (y: number): number => lerp(0.45, 1.08, clamp(y / h + 0.1)), last = x.age === 2;
    const sides = b.lod ? 3 : last ? 4 : 5, line = b.lod ? [x.line[0], x.line[2]] : last ? [x.line[0], x.line[2], add(x.line[2], unit(add(x.line[2], x.line[1], -1)), end * 0.9)] : x.line, radii = b.lod ? [wide, last ? 0 : end] : last ? [wide, end * 1.05, 0] : [wide, (wide + end) / 2, end];
    stem(k, line, radii, sides, { give: g, tint: (t) => (last ? mix(tone(lit(lerp(line[0][1], line[line.length - 1][1], t))), tip, clamp(t * 1.6 - 0.5)) : tone(lit(lerp(line[0][1], line[line.length - 1][1], t)))) });
  }
});

// A lattice in one plane, set across the current like a sail: ribs that fork outward, and bars from each to the next.
form('coralfan', (b) => {
  const { p } = b.s, h = b.size.height, k = b.part('coral', { color: b.s.leaves[1], varies: b.s.leaves[0], kind: 'leaf', both: true }), pale = over(linear(p.tip), linear(b.s.leaves[1])), g = give(p.bend * h, h, b.dice('phase')()), fat = lerp(1, 1.7, b.c) * [1, 1.7, 1][b.lod], far = 1.12;
  b.whole = 'first';
  const fan = (name: string, turn: number, size: number, x0: number, rows: number): void => {
    const r = b.dice(name), R = (h * size) / 0.92, n = unit([sin(turn), 0.3, cos(turn)]), skew = r() - 0.5, put = (a: number, f: number): P3 => {
      const d = R * f * (1 - 0.13 * (0.5 + 0.5 * cos(a * 5 + skew * 9)) * f), x = sin(a) * d, z = (0.22 * x * x) / R;
      return [x0 + x * cos(turn) + z * sin(turn), cos(a) * d, -x * sin(turn) + z * cos(turn)];
    }, bar = (q: P3, e: P3, w0: number, w1: number, t: number): void => {
      const d = unit(add(e, q, -1)), side = unit([d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]);
      ribbon(k, [q, e], side, { wide: [w0, w1], tint: (u) => mix(tone(lerp(0.5, 1.05, t + u / rows)), pale, Math.max(0, t + u / rows - 0.7) * 1.6), give: g, up: 0.1 });
    };
    if (b.lod === 2) {
      // (ribs that broaden to the rim, and the water between them)
      for (let i = 0; i < 11; i++) bar(put(0, 0), put(lerp(-far, far, i / 10), i % 2 ? 0.8 : 1), 0, R * 0.16, 0.55);
      return;
    }
    let last: { a: number; q: P3 }[] = [{ a: 0, q: put(0, 0) }];
    for (let j = 1; j <= rows; j++) {
      const f = j / rows, m = Math.round(lerp(3, b.lod ? 6 : b.c > 0.5 ? 10 : 14, (j - 1) / Math.max(1, rows - 1))), open = far * lerp(0.62, 1, f), w0 = R * p.thick * fat * lerp(1, 0.32, (j - 1) / rows), w1 = R * p.thick * fat * lerp(1, 0.32, f);
      const now = Array.from({ length: m }, (_, i) => {
        const a = (((i + 0.5 + (r() - 0.5) * 0.55) / m) * 2 - 1) * open;
        return { a, q: put(a, f - (j === rows ? 0.1 : 0.45 / rows) * r()) };
      });
      now.forEach((x, i) => {
        let from = last[0];
        for (const y of last) if (Math.abs(y.a - x.a) < Math.abs(from.a - x.a)) from = y;
        bar(from.q, x.q, w0, w1, (j - 1) / rows);
        if (j > 1 && i + 1 < m && r() < (b.lod ? 0 : 0.72)) bar(x.q, now[i + 1].q, w1 * 0.62, w1 * 0.62, f - 0.5 / rows);
      });
      last = now;
    }
  };
  fan('great', 0.1, 1, 0, b.lod ? 4 : b.c > 0.5 ? 5 : 7);
  if (b.lod < 2) fan('small', 0.9, 0.6, b.size.crown * 0.22, b.lod ? 2 : 4);
});

// A boulder that grew: a dome whose skin is one long winding ridge and the groove beside it.
form('coralhead', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, drawnOn = b.look.grain > 0 && b.look.surface !== 'ink' && b.look.surface !== 'flat', k = b.part('coral', { color: b.s.leaves[1], varies: b.s.leaves[0], kind: 'matte', ...(drawnOn && { surface: 'braincoral' }) }), groove = over(linear(p.groove), linear(b.s.leaves[1])), lump = fbm3(hash(b.variant, 'coralhead'), { octaves: 2 }), warp = fbm3(hash(b.variant, 'coralmaze'), { octaves: 1 });
  b.whole = 'first';
  const still: Give = () => [0, 0, 0], lit = (y: number): number => lerp(0.5, 1.06, clamp(y / h)), plain = drawnOn ? tone(1) : mix(groove, tone(1), 0.72);
  if (b.lod === 2) return lathe(k, [0, 0, 0], UP, [[R * 0.94, 0], [R * 0.82, h * 0.62], [0, h]], 5, { give: still, tint: (t) => dim(plain, lit(t * h)) });
  // what is under its middle goes straight down into the ground
  const top = 0.3 + 0.7 * 1.01, on = (w: P3): P3 => {
    const flat = w[1] < 0 ? 1 / Math.max(0.35, Math.sqrt(w[0] * w[0] + w[2] * w[2])) : 1, r = 0.95 + 0.1 * lump(w[0] * 1.5, w[1] * 1.5, w[2] * 1.5) * (1 - Math.max(0, w[1]));
    return [w[0] * R * r * flat, Math.max(-0.02 * h, ((0.3 + w[1] * 0.7) * h * (0.96 + 0.04 * Math.max(0, w[1]))) / top), w[2] * R * r * flat];
  }, skinOf = (cuts: number): void => {
    const { ways, faces } = ball(cuts), at = ways.map(on), nor = ways.map(() => [0, 0, 0] as P3), seen = faces.filter((f) => f.some((i) => at[i][1] > 0));
    for (const f of seen) {
      const n = cross(add(at[f[1]], at[f[0]], -1), add(at[f[2]], at[f[0]], -1));
      for (const i of f) nor[i] = add(nor[i], n);
    }
    // (what is under the ground belongs to no face, and is left out)
    const made = new Map<number, number>(), put = (i: number): number => {
      const q = at[i], w = ways[i], far = Math.sqrt(w[0] * w[0] + w[2] * w[2]), round = far > 1e-6 ? (R * (1.57 - w[1] * (1 + 0.57 * w[1] * w[1]))) / far : 0;
      // (its skin is laid over it from the top down)
      if (!made.has(i)) made.set(i, k.vertex(q, unit(nor[i]), [w[0] * round, w[2] * round], dim(b.lod ? plain : tone(1.05), lit(q[1])), [0, 0, 0]));
      return made.get(i)!;
    };
    for (const f of seen) k.tri(put(f[0]), put(f[1]), put(f[2]));
  };
  skinOf(b.lod ? 1 : 2);
  // (a look that draws no grain has the maze as shape)
  if (b.lod || drawnOn) return;
  // the groove winds where a wandering field is nothing: a line to each small face it goes over
  const size = 6.5, field = (w: P3): number => {
    const d = 0.5 * warp(w[0] * 1.8 + 5, w[1] * 1.8, w[2] * 1.8), e = 0.5 * warp(w[2] * 1.8, w[0] * 1.8 + 9, w[1] * 1.8);
    return sin((w[0] + d) * size) + sin((w[1] + e) * size) + sin((w[2] + d - e) * size);
  }, { ways, faces } = ball(2), m = ways.map(field), wide = R * 0.085;
  for (const f of faces) {
    const x = [0, 1, 2].findIndex((i) => m[f[i]] > 0 !== m[f[(i + 1) % 3]] > 0 && m[f[i]] > 0 !== m[f[(i + 2) % 3]] > 0);
    if (x < 0) continue;
    const [a, c] = [1, 2].map((i) => unit(between(ways[f[x]], ways[f[(x + i) % 3]], clamp(m[f[x]] / (m[f[x]] - m[f[(x + i) % 3]]), 0.05, 0.95)))), q = dim(on(a), 1.012), e = dim(on(c), 1.012), to = add(e, q, -1), n = unit([a[0] / R, a[1] / h, a[2] / R]);
    if (Math.min(q[1], e[1]) > 0) ribbon(k, [add(q, to, -0.08), add(e, to, 0.08)], unit(cross(to, n)), { wide: [wide, wide], tint: () => dim(groove, lit(q[1])), give: still });
  }
}, ({ size }) => [{ shape: 'cylinder', at: [0, 0, 0], radius: size.crown * 0.82, height: size.height * 0.86 }]);

grow('under',
  { id: 'reeds', label: 'Reeds', says: 'Tall canes with brown plumes that hide the edge of any still water', form: 'reed', height: [1.9, 2.9], spread: 0.75, girth: 0.01, warmth: [-4, 30], rain: [0, 1], damp: [0.75, 1], leaves: ['#7d9648', '#74883f', '#b39b58', '#b8a470'], leaf: 'reed', p: { stems: 11, long: 0.14, plume: 0x94735a, leaf: 0.24, leafwide: 0.015, stem: 0.008, bend: 0.22 } },
  { id: 'cattails', label: 'Cattails', says: 'Brown clubs over straps of leaf, with their feet in the water', form: 'cattail', height: [1.5, 2.2], spread: 0.68, girth: 0.01, warmth: [-3, 27], rain: [0.1, 1], damp: [0.8, 1], leaves: ['#6d9044', '#678540', '#a58e50', '#ab9864'], leaf: 'cattail', p: { stems: 5, leaves: 18, wide: 0.024, long: 0.1, fat: 0.016, stem: 0.0045, club: 0x5b3a22, tip: 0xb7a06a, bend: 0.2 } },
  { id: 'sedgeclump', label: 'Sedge clump', says: 'A fountain of dark green blades out of black mud', form: 'clump', height: [0.65, 1.05], spread: 1.6, warmth: [-8, 24], rain: [0.35, 1], damp: [0.72, 1], leaves: ['#5f7d38', '#5f7636', '#93803e', '#867646'], leaf: 'sedge', p: { blades: 44, wide: 0.02, foot: 0.26, from: 0.05, to: 1.7, lean: 0.45, ease: 1.5, least: 0.55, bend: 0.3, sward: 0.92, seeds: 5, ear: 0x54391f, kind: 4, long: 0.18, nod: 0.6 } },
  { id: 'papyrus', label: 'Papyrus', says: 'Green mops on stems taller than a man, along slow rivers of the hot countries', form: 'papyrus', height: [2.1, 3.4], spread: 0.85, girth: 0.01, warmth: [15, 32], rain: [0, 1], damp: [0.78, 1], leaves: ['#7aa040', '#6f963a', '#7f963e', '#83933f'], leaf: 'papyrus', p: { stems: 8, r: 0.13, stem: 0.014, bend: 0.16 } },
  { id: 'marramclump', label: 'Marram clump', says: 'A great stiff tuft on the crest of a dune', form: 'clump', height: [0.65, 1.1], spread: 1.15, warmth: [2, 28], rain: [0, 0.9], damp: [0, 0.45], steep: 42, leaves: ['#8c9c68', '#8f9a66', '#a09a68', '#9c946c'], leaf: 'drygrass', p: { blades: 46, wide: 0.012, foot: 0.4, from: 0.02, to: 0.85, lean: 0.38, ease: 1.8, least: 0.5, bend: 0.32, sward: 0.93, seeds: 4, ear: 0xd2bf8c, kind: 2, long: 0.17, nod: 0.06 } },
  { id: 'kelp', label: 'Kelp', says: 'A forest that stands in cold water and streams with it', form: 'kelp', height: [3.4, 6], spread: 0.78, girth: 0.008, warmth: [-2, 17], rain: [0, 1], damp: [0, 1], under: [7.5, 24], leaves: ['#7a7430', '#6f6a2a', '#6a6028', '#665c2a'], leaf: 'kelp', p: { stems: 3, blades: 16, stem: 0.017, leaf: 0.29, leafwide: 0.14, bend: 0.22 } },
  { id: 'seagrass', label: 'Sea grass', says: 'Meadows under shallow water, combed by the tide', form: 'clump', height: [0.35, 0.75], spread: 1.25, warmth: [4, 30], rain: [0, 1], damp: [0, 1], under: [1, 9], leaves: ['#4f8a4a', '#4a7f46', '#5a7a40', '#55703e'], leaf: 'seagrass', p: { blades: 34, wide: 0.018, foot: 0.5, from: 0.03, to: 0.95, lean: 0.25, ease: 1.2, least: 0.5, bend: 0.4 } },
  { id: 'coralfan', label: 'Fan coral', says: 'A purple lattice as wide as a man\'s arms, set across the current', form: 'coralfan', height: [0.55, 1.15], spread: 1.75, warmth: [19, 32], rain: [0, 1], damp: [0, 1], under: [2, 20], steep: 60, leaves: ['#b8509a', '#8a3f9c', '#8a3f9c', '#8a3f9c'], leaf: 'veil', p: { thick: 0.04, tip: 0xe0a0d0, bend: 0.12 } },
  { id: 'coralhead', label: 'Brain coral', says: 'A dome with a maze over it, a hand\'s breadth for every ten years', form: 'coralhead', height: [0.3, 1.05], spread: 1.75, girth: 1.55, warmth: [19, 32], rain: [0, 1], damp: [0, 1], under: [1.6, 18], steep: 50, leaves: ['#8f9468', '#b5914a', '#b5914a', '#b5914a'], leaf: 'round', p: { groove: 0x5a6a38 } },
  { id: 'coralbranch', label: 'Antler coral', says: 'Thickets of blunt horns, pale where they grow', form: 'coralbranch', height: [0.4, 0.85], spread: 1.7, warmth: [20, 32], rain: [0, 1], damp: [0, 1], under: [1.2, 12], steep: 50, leaves: ['#e0a03c', '#d97f3e', '#d97f3e', '#d97f3e'], leaf: 'bare', p: { stems: 6, thick: 0.052, tip: 0xfae6c8 } },
);
