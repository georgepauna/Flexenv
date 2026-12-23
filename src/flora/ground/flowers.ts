// Flowers, and small things that stand among them. One plant is a clump, for a flower alone is nothing in a field. Close to,
// its petals are petals; a step back a flower is a star of a few triangles in its own colours, and far off a fleck of them.
import type { P3 } from '../../geom';
import { clamp, cos, lerp, sin, TAU } from '../../maths';
import { unit, type Sink } from '../../mesh/build';
import { across, add, along, arc, dim, dome, few, form, give, grow, lathe, linear, mix, over, panel, petals, ribbon, ring, sideOf, skin, stalks, stem, tone, way, type Bunch, type Give, type Stalk } from './parts';

const UP: P3 = [0, 1, 0];
/** How many of its stalks a clump is drawn with, and how much fatter each is for it. */
const count = (b: Bunch, many: number, least: number): number => (b.lod === 2 ? Math.min(3, many) : b.lod === 1 ? Math.min(6, few(many, least, b.c)) : few(many, least, b.c));
const fat = (b: Bunch, most = 1.9): number => lerp(1, most, b.c) * (b.lod === 2 ? 1.35 : 1);
const green = (t: number): P3 => tone(lerp(0.5, 1.12, t));
const windOf = (b: Bunch, phase: number): Give => give(b.s.p.bend * b.size.height, b.size.height, phase);

/** A stalk, and what a flower on it needs to know: where its top is and which way that points. Too thin to be seen from far off. */
interface Top {
  line: P3[];
  at: P3;
  to: P3;
  g: Give;
}
function stalk(b: Bunch, s: Stalk, r: number, from: number, to: number, segs = 2, ease = 1.5): Top {
  const g = windOf(b, s.phase), line = arc(s.at, s.yaw, { high: s.high }, from, to, segs, ease), k = b.leaves(), w = r * lerp(1, 2.6, b.c);
  // (where there are many of them each is a gutter, seen from all sides like a pipe and half the triangles)
  if (!b.lod && b.s.p.stems > 2) ribbon(k, line, sideOf(s.yaw + s.own[0] * 3), { wide: line.map((_, i) => (i === segs ? 0 : w * 2)), tint: (t) => green(0.3 + 0.6 * t), give: g, up: 0.35, fold: 0.8 });
  else if (!b.lod) stem(k, line, line.map((_, i) => w * (1 - 0.35 * (i / segs))), 3, { give: g, tint: (t) => green(0.3 + 0.6 * t) });
  else if (b.lod === 1) ribbon(k, [line[0], line[segs]], sideOf(s.yaw), { wide: [w * 3, 0], tint: green, give: g, up: 0.5 });
  return { line, at: line[segs], to: along(line, 1).to, g };
}
/** Leaves that rise from its foot: `long` and `wide` in metres. */
function basal(b: Bunch, many: number, least: number, long: number, wide: number, from: number, to: number, foot: number, segs = 2): void {
  const k = b.leaves(), n = b.lod === 2 ? 2 : b.lod ? Math.min(5, few(many, least, b.c)) : few(many, least, b.c), r = b.dice('basal'), turn = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.4 + (r() - 0.5) * 0.7, l = long * lerp(0.7, 1.08, r()), w = wide * [1, 1.6, 2.4][b.lod] * lerp(1, 1.5, b.c), d = foot * r(), n1 = b.lod === 2 ? 1 : b.lod ? 2 : segs, line = arc([cos(a) * d, 0, sin(a) * d], a, { long: l }, from * lerp(0.8, 1.2, r()), to * lerp(0.85, 1.15, r()), n1), k1 = 0.86 + 0.28 * r();
    ribbon(k, line, sideOf(a), { wide: line.map((_, j) => (j === n1 ? 0 : n1 === 1 ? w : w * [b.lod ? 0 : 0.45, 1, 0.8][j])), tint: (t) => dim(green(0.15 + 0.85 * t), k1), give: windOf(b, r()), up: 0.6 });
  }
}
/** A flower from farther off: a star of a few triangles, then a fleck that shows its face to who looks from the side. */
function star(b: Bunch, k: Sink, at: P3, axis: P3, r: number, inner: P3, outer: P3, g: Give, cup = 0.3): void {
  if (b.lod < 2) return petals(k, at, axis, 5, { far: r, wide: r * 1.18, cup, end: 'wedge', tint: (t) => (t ? outer : inner), give: g });
  const [u] = across(axis), up = unit(add([0, 0.8, 0], axis, 0.6));
  const low = add(at, up, -r * 1.4);
  ribbon(k, [[low[0], Math.max(0, low[1]), low[2]], add(at, up, -r * 0.6), add(at, up, r * 0.2)], u, { wide: [0, r * 2, 0], tint: () => mix(inner, outer, 0.75), give: g, up: 0.5 });
}
const facing = (s: Stalk, to: P3, nod: number): P3 => unit(add(to, way(s.yaw + (s.own[0] - 0.5) * 1.6), nod * (0.55 + 0.9 * s.own[1])));

/**
 * A flower's grower. From a step back, where the look has pictures and there is one of it, it is two cards: crossed for a clump, each with
 * a spire of its own for what stands singly (`p.apart` is how wide that is, beside the crown). A picture has its own green, and its white petals take the flower's colour from
 * the height where they begin (`p.split`), or, where they hang to the sides of the leaves, from so far out (`p.aside`).
 */
const flower = (name: string, draw: (b: Bunch) => void): void => form(name, (b) => {
  const { split, apart, aside, late } = b.s.p, h = b.size.height, W = b.size.crown;
  // (`late`: the flowers of the picture are a good deal bigger than the plant's own, which shows at a middle distance)
  if (b.lod < (late ? 2 : 1) || !b.pictured || !split) return draw(b);
  const k = b.card(true), head = over(linear(b.s.p.head), [0.72, 0.72, 0.72]), leaf = tone(0.95), r = b.dice('cards'), turn = r() * TAU, wide = W * (apart ?? (late ? 1.45 : 1.9));
  for (let i = 0; i < 2; i++) {
    // (the lowest of a picture is its bare foot, which is white)
    const a = turn + i * (TAU / 4) + (r() - 0.5) * 0.4, off = W * (apart ? (i ? -0.6 : 0.52) : 0.2), high = h * (i ? (apart ? 0.8 : 0.93) : 1), at: P3 = [cos(a) * off, -0.05 * high, sin(a) * off], side = sideOf(a), g = windOf(b, r());
    const put = (u: [number, number], v: [number, number], c: P3): void => panel(k, at, side, wide, high * 1.05, u, v, c, g, h * 0.03);
    if (aside && (b.lod === 1 || !i)) put([0, aside], [0.05, 1], head), put([aside, 1 - aside], [0.05, 1], leaf), put([1 - aside, 1], [0.05, 1], head);
    else if (!aside) put([0, 1], [0.05, split], leaf), put([0, 1], [split, 1], head);
  }
});

// Petals round a disc.
flower('daisy', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), c = linear(p.head), disc = over(linear(p.disc), c), r = p.r * h * fat(b, p.fat), rays = Math.max(5, few(p.petals, Math.round(p.petals * 0.55), b.c)), roll = b.dice('petals');
  for (const s of stalks(b, count(b, p.stems, p.least), b.size.crown * p.foot, 0.5)) {
    const t = stalk(b, { ...s, high: s.high - r * (b.lod === 1 ? 0.55 : 0.12) }, p.stem, 0.03 + 0.15 * s.out, 0.1 + 0.5 * s.own[1]), axis = facing(s, t.to, p.nod), k1 = 0.94 + 0.1 * s.own[2], at = add(t.at, axis, -0.1 * r), size = r * (0.85 + 0.3 * s.own[0]), eye = size * p.eye;
    if (b.lod) {
      star(b, k, at, axis, size, disc, tone(k1), t.g, p.cup);
      continue;
    }
    petals(k, at, axis, rays, { far: b.c > 0.5 ? size : size - eye * 0.6, from: b.c > 0.5 ? 0 : eye * 0.6, wide: ((TAU * size) / rays) * p.broad, cup: p.cup + 0.25 * (s.own[2] - 0.5), droop: p.droop, turn: s.own[0] * 6, broadest: p.broadest, tint: (u) => tone(k1 * lerp(0.82, 1.04, u)), give: t.g, loose: p.loose ? roll : undefined });
    dome(k, add(at, axis, size * 0.02), axis, eye, eye * 0.55, b.c > 0.5 ? 5 : 6, 1, { give: t.g, tint: (u) => dim(disc, 0.72 + 0.4 * u) });
  }
  basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, 0.5, 1.5, b.size.crown * 0.5);
});

// A bowl of broad petals that overlap: its rim goes up and down between them.
flower('cup', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), c = linear(p.head), eye = over(linear(p.eye), c), r = p.r * h * fat(b, p.fat), sides = p.lobes * (b.c < 0.7 && p.stems > 7 ? 1 : 2);
  for (const s of stalks(b, count(b, p.stems, p.least), b.size.crown * p.foot, 0.5)) {
    const size = r * (0.82 + 0.34 * s.own[0]), t = stalk(b, { ...s, high: s.high - size * (b.lod ? 0.6 : 0.95) * p.deep }, p.stem, 0.03 + 0.12 * s.out, 0.1 + 0.55 * s.own[1]), axis = facing(s, t.to, p.nod), k1 = 0.9 + 0.18 * s.own[2], open = lerp(0.8, 1.15, s.own[1]);
    if (b.lod) star(b, k, add(t.at, axis, -0.1 * r), axis, size * 1.05, mix(eye, tone(1), 0.35), tone(k1), t.g, 0.62);
    // one in a few is a bud yet
    else if (p.bud && s.out > 0 && s.own[2] > 0.8) dome(b.leaves(), add(t.at, axis, -size * 0.3), axis, size * 0.36, size * 0.95, 4, 2, { give: t.g, tint: () => tone(0.95) });
    else {
      const turn = s.own[0] * 6, rim = ring(add(t.at, axis, size * 0.85 * p.deep), axis, (a) => size * open * lerp(1 - p.cut, 1.06, 0.5 + 0.5 * cos((a - turn) * p.lobes)), sides, turn).map((q, j) => (sides > p.lobes ? add(q, axis, (j % 2 ? -0.2 : 0.06) * size * p.deep) : q));
      skin(k, [ring(t.at, axis, 0, sides), ring(add(t.at, axis, size * 0.28 * p.deep), axis, size * 0.68 * open, sides, turn), rim], { give: t.g, up: 0.45, tint: (u, v) => (u < 0.1 ? eye : dim(tone(k1), lerp(0.66, 1.08, u) * (0.94 + 0.1 * cos(v * TAU * p.lobes)))) });
      dome(k, t.at, axis, size * p.knob, size * 0.42 * p.deep, 4, 1, { give: t.g, tint: () => over(linear(p.seed), c) });
    }
  }
  basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, 0.35, 1.35, b.size.crown * p.foot);
});

// Spires. `kind`: 1 long bells hanging open, 2 open flowers of four petals, 3 pea flowers in whorls, 4 little bells that hang from
// one side of a bowed stalk. They open from the foot up: what is at the top is smaller, closed and of the colour `tip`.
flower('spire', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), c = linear(p.head), tip = over(linear(p.tip), c), inside = over(linear(p.inside), c), n = count(b, p.stems, p.least), hung = p.kind === 4;
  for (const s of stalks(b, n, b.size.crown * p.foot, p.low)) {
    const t = stalk(b, s, p.stem, 0.02 + 0.1 * s.out, p.bow + 0.14 * s.own[1], hung ? 4 : 2, hung ? 2.4 : 1.4), g = t.g, size = p.r * h * fat(b, p.fat) * (0.75 + 0.25 * (s.high / h));
    if (b.lod) {
      const mid = along(t.line, lerp(p.from, 1, 0.3)), high = along(t.line, lerp(p.from, 1, 0.75)), low = along(t.line, p.from).at;
      if (b.lod === 2 || hung) ribbon(k, [low, mid.at, t.at], sideOf(s.yaw + s.own[0]), { wide: [0, size * 2.2, 0], tint: (u) => mix(tone(1), tip, u * 0.6), give: g, up: 0.5 });
      else skin(k, [ring(low, mid.to, 0, 3), ring(mid.at, mid.to, size * 1.25, 3), ring(high.at, high.to, size * 0.75, 3), ring(t.at, high.to, 0, 3)], { give: g, up: 0.35, tint: (u) => mix(tone(0.85 + 0.2 * u), tip, u * u * 0.7) });
      continue;
    }
    const many = Math.round((few(p.bells, Math.round(p.bells * p.keep), b.c) * s.high) / h);
    for (let j = 0; j < many; j++) {
      const f = j / many, q = along(t.line, lerp(p.from, 0.985, (j + 0.3) / many)), young = clamp((f - 0.45) / 0.55), one = size * lerp(1.08, p.kind === 3 ? 0.36 : 0.5, f), tint = mix(tone(0.92 + 0.16 * ((j * 0.37) % 1)), tip, young);
      if (p.kind === 1) {
        const a = s.yaw + (((j * 0.618) % 1) - 0.5) * TAU * 0.8, axis = way(a, lerp(-0.62, 0.35, young)), root = add(q.at, axis, one * 0.1);
        if (f > 0.45) dome(k, root, axis, one * lerp(0.6, 0.42, young), one * 1.2, 4, 1, { give: g, tint: () => tint });
        else lathe(k, root, axis, [[0, 0], [one * 0.45, one * 0.5], [one * 0.66, one * 1.65]], 4, { give: g, tint: (v) => mix(dim(tint, 0.82), mix(tint, inside, 0.45), v) });
      } else if (p.kind === 2) {
        const a = j * 2.4 + s.phase * 6, axis = way(a, lerp(0.1, 0.8, young));
        if (young > 0.5) petals(k, q.at, axis, 2, { far: one * 1.5, wide: one * 0.6, cup: 1.1, end: 'wedge', tint: () => tip, give: g });
        else petals(k, add(q.at, axis, one * 0.8), axis, 4, { far: one, wide: one * 1.05, cup: 0.35, turn: 0.4 + j, end: 'wedge', tint: (v) => (v ? tint : inside), give: g });
      } else if (p.kind === 3) petals(k, add(q.at, q.to, -0.3 * one), q.to, 6, { far: one * 1.2, wide: one * 0.95, cup: lerp(0.75, 1.2, young), turn: j * 0.5, end: 'wedge', tint: (v) => mix(dim(tint, 0.72), mix(tint, inside, 0.4 * (1 - young)), v), give: g });
      else {
        const a = s.yaw + (j % 2 ? 0.8 : -0.8) * lerp(1, 0.4, f), hook = add(add(q.at, way(a), one * 0.55), UP, -0.1 * one);
        lathe(k, hook, way(a, -1.2), j < 2 || b.c > 0.7 ? [[0, 0], [one * 0.4, one * 0.4], [one * 0.62, one * 1.5]] : [[0, 0], [one * 0.62, one * 1.5]], 4, { give: g, tint: (v) => mix(dim(tint, 0.85), mix(tint, inside, 0.5), v) });
      }
    }
    if (p.blades) for (let j = 0, m = b.lod ? 4 : few(p.blades, Math.round(p.blades * 0.55), b.c); j < m; j++) {
      const q = along(t.line, lerp(0.1, p.from + 0.05, (j + 0.5) / m)), a = j * 2.4 + s.phase * 6, l = h * p.leaf * lerp(1.05, 0.6, j / m);
      ribbon(b.leaves(), arc(q.at, a, { long: l }, 0.7, 1.7, 2), sideOf(a), { wide: [0, h * p.leafwide * lerp(1, 1.6, b.c), 0], tint: (v) => green(0.4 + 0.6 * v), give: g, flutter: 0.01, up: 0.5 });
    }
  }
  if (p.palm && b.lod < 2) {
    // leaves like a hand, each on a stalk of its own
    const r = b.dice('palms'), m = 3;
    for (let i = 0; i < m; i++) {
      const a = r() * 0.8 + (i / m) * TAU, l = h * lerp(0.24, 0.42, r()), line = arc([0, 0, 0], a, { long: l }, 0.35, 0.95, b.lod ? 1 : 2), g = windOf(b, r()), top = line[line.length - 1], k1 = 0.9 + 0.2 * r();
      ribbon(b.leaves(), line, sideOf(a), { wide: line.map((_, j) => (j ? 0.4 : 1) * p.stem * 1.6), tint: () => tone(0.7), give: g });
      petals(b.leaves(), top, unit(add(UP, way(a), 0.35)), b.lod ? 4 : b.c > 0.5 ? 5 : 6, { far: h * p.leaf, wide: h * p.leafwide * lerp(1, 1.4, b.c) * (b.lod ? 2 : 1), cup: 0.3, droop: 0.5, end: b.lod ? 'wedge' : 'point', tint: (v) => dim(green(0.35 + 0.65 * v), k1), give: g });
    }
  } else if (!p.blades || b.lod === 2) basal(b, p.leaves, 4, h * p.leaf, h * p.leafwide, p.kind === 1 ? 0.8 : 0.3, p.kind === 1 ? 1.75 : 1.5, b.size.crown * p.foot * 0.8);
});

// Flat heads of a hundred little flowers, each held up by ribs like an umbrella's.
flower('umbel', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), eye = over(linear(p.eye), linear(p.head)), r = p.r * h * fat(b, p.fat);
  for (const s of stalks(b, count(b, p.stems, p.least), b.size.crown * 0.5, 0.62)) {
    const t = stalk(b, { ...s, high: s.high * (b.lod ? 0.98 : 0.86) }, p.stem, 0.03 + 0.12 * s.out, 0.08 + 0.25 * s.own[1]), axis = unit(add(t.to, UP, 2)), size = r * lerp(0.7, 1.05, s.own[0]), rise = h * 0.12, k1 = 0.93 + 0.12 * s.own[2];
    if (b.lod === 2) star(b, k, t.at, axis, size, eye, tone(k1), t.g);
    else if (b.lod) dome(k, add(t.at, axis, -0.16 * size), axis, size, size * 0.3, 5, 1, { give: t.g, tint: (u) => mix(tone(k1 * 0.85), eye, u * 0.25), up: 0.5 });
    else for (let j = 0; j < 6; j++) {
      const a = (j * TAU) / 5 + s.phase * 6, d = j ? size * 0.68 : 0, top = add(add(t.at, axis, rise * (s.high / h) * (j ? 0.93 : 1) - 0.1 * d), way(a), d), part = size * (j ? 0.43 : 0.46) * lerp(1, 1.12, b.c);
      ribbon(b.leaves(), [t.at, top], sideOf(a), { wide: [p.stem * 1.2, p.stem * 0.8], tint: () => tone(0.95), give: t.g, up: 0.4 });
      dome(k, add(top, axis, -0.1 * part), axis, part, part * 0.42, 5, 1, { give: t.g, up: 0.4, tint: (u) => mix(tone(k1 * (0.78 + 0.05 * (j % 3))), eye, u * 0.3) }, );
    }
    if (!b.lod) for (let j = 0; j < 4; j++) {
      const q = along(t.line, 0.2 + 0.18 * j), a = j * 2.4 + s.phase * 9;
      ribbon(b.leaves(), arc(q.at, a, { long: h * p.leaf * (1 - 0.15 * j) }, 0.6, 1.6, 2), sideOf(a), { wide: [0, h * p.leafwide * lerp(1, 1.5, b.c), 0], tint: (v) => green(0.4 + 0.5 * v), give: t.g, up: 0.5 });
    }
  }
  basal(b, p.leaves, 3, h * p.leaf * 1.5, h * p.leafwide * 1.2, 0.5, 1.4, b.size.crown * 0.3);
});

flower('clover', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), pale = over(linear(p.eye), linear(p.head)), r = p.r * h * fat(b, 1.6), leaf = h * p.leaf * lerp(1, 1.5, b.c) * [1, 1.25, 2][b.lod], n = b.lod === 2 ? 2 : b.lod ? 6 : few(p.leaves, 7, b.c);
  for (const s of stalks(b, n, b.size.crown * 0.8, 0.55, 'leaves')) {
    const g = windOf(b, s.phase), line = arc(s.at, s.yaw, { high: s.high * 0.72 }, 0.1, 0.5, 1), at = line[1], axis = unit(add(UP, way(s.yaw), 0.3 + 0.3 * s.own[0])), k1 = 0.85 + 0.3 * s.own[1];
    if (b.lod === 2) {
      ribbon(b.leaves(), arc(s.at, s.yaw, { high: s.high * 0.8 }, 0.1, 0.8, 2), sideOf(s.yaw), { wide: [0, leaf * 1.7, 0], tint: green, give: g, up: 0.6 });
      continue;
    }
    if (!b.lod) ribbon(b.leaves(), line, sideOf(s.yaw), { wide: [0.003 * lerp(1, 2, b.c), 0], tint: () => tone(0.7), give: g });
    // three round leaflets with a pale mark across each
    petals(b.leaves(), at, axis, 3, { far: leaf, wide: leaf * 1.02, cup: 0.12, turn: s.phase * 6, end: b.lod ? 'wedge' : 'blunt', tint: (t) => dim([1, 1.02, 0.95], k1 * (t === 0 ? 0.7 : t < 1 ? 1.22 : 0.92)), give: g });
  }
  for (const s of stalks(b, b.lod === 2 ? 2 : few(p.stems, p.least, b.c), b.size.crown * 0.65, 0.75)) {
    const t = stalk(b, s, p.stem, 0.05, 0.3, 1), size = r * (0.85 + 0.3 * s.own[0]), at = add(t.at, UP, b.lod === 2 ? -0.2 * size : -0.9 * size);
    if (b.lod === 2) star(b, k, at, t.to, size * 1.1, tone(1), pale, t.g);
    else lathe(k, add(at, t.to, -size * 0.8), t.to, b.lod ? [[size * 0.9, size * 0.7], [0, size * 1.75]] : [[0, 0], [size * 0.95, size * 0.45], [size * 0.8, size * 1.25], [0, size * 1.75]], b.lod ? 4 : 5, { give: t.g, up: 0.2, tint: (u) => mix(dim(pale, 0.85), tone(1.02), u) });
  }
});

// A low cushion of fat little leaves, all but hidden for a week or two after rain.
flower('cushion', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), c = linear(p.head), disc = over(linear(p.disc), c), other = over(linear(p.other), c), r = p.r * h * fat(b, 1.5), R = b.size.crown;
  for (const s of stalks(b, b.lod === 2 ? 3 : b.lod ? 7 : few(p.stems, p.least, b.c), R * 0.86, 0.5)) {
    const d = Math.sqrt(s.at[0] * s.at[0] + s.at[2] * s.at[2]) / R, at: P3 = [s.at[0], h * (0.95 - 0.62 * d * d) * (0.9 + 0.1 * s.own[1]), s.at[2]], axis = unit(add(UP, way(s.yaw), 0.75 * d)), g = windOf(b, s.phase), size = r * lerp(0.8, 1.15, s.own[2]), tint = mix(tone(1), other, s.own[0] > 0.7 ? 1 : 0.25 * s.own[0]);
    if (b.lod) star(b, k, at, axis, size, mix(tint, disc, 0.45), tint, g);
    else petals(k, at, axis, b.c > 0.5 ? 5 : 7, { far: size, wide: size * (b.c > 0.5 ? 0.85 : 0.62), cup: 0.42, droop: 0.3, turn: s.own[1] * 6, tint: (t) => dim(tint, lerp(0.62, 1.05, t)), give: g }), dome(k, add(at, axis, size * 0.08), axis, size * lerp(0.26, 0.36, b.c), size * 0.16, b.c > 0.5 ? 5 : 4, 1, { give: g, tint: () => disc });
  }
  basal(b, p.leaves, 10, h * p.leaf, h * p.leafwide, 0.25, 1, R * 0.85);
});

form('sunflower', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), c = linear(p.head), disc = over(linear(p.disc), c), r = p.r * h * fat(b, 1.35), [s] = stalks(b, 1, 0, 1), g = windOf(b, s.phase), roll = b.dice('leaves');
  // it stands as high as the top of its flower, whose face hangs a little and looks south
  const nod = 0.12, axis: P3 = way(TAU / 4 + (s.own[0] - 0.5) * 0.7, nod), at: P3 = [0, h - r * 0.98, 0], neck = add(at, axis, -0.16 * r), line: P3[] = [[0, 0, -0.02 * h], [0, h * 0.4, -0.03 * h], [0, h * 0.75, -0.045 * h], [neck[0] * 0.6, neck[1] - 0.02 * h, neck[2] - 0.12 * r], neck], w = p.stem * lerp(1, 1.7, b.c);
  if (!b.lod) stem(b.leaves(), line, [w, w * 0.9, w * 0.75, w * 0.7, w * 0.8], 4, { give: g, tint: (t) => green(0.25 + 0.6 * t) });
  else ribbon(b.leaves(), [line[0], neck], [1, 0, 0], { wide: [w * 3, b.lod === 2 ? 0 : w * 1.6], tint: green, give: g, up: 0.3 });
  const many = b.lod === 2 ? 2 : b.lod ? 6 : few(p.leaves, 6, b.c);
  for (let i = 0; i < many; i++) {
    const t = lerp(0.14, 0.74, (i + 0.5) / many), a = i * 2.4 + roll() * 0.5, l = h * p.leaf * lerp(1.1, 0.75, t) * lerp(0.9, 1.1, roll()), lie = arc(add(along(line, t).at, way(a), w), a, { long: l }, 0.7, 2.6, b.lod ? 2 : 3), k1 = 0.85 + 0.3 * roll();
    ribbon(b.leaves(), b.lod === 2 ? [lie[0], lie[2]] : lie, sideOf(a), { wide: b.lod === 2 ? [l * 0.7, 0] : b.lod ? [0, l * 0.72, 0] : [l * 0.16, l * 0.95, l * 0.66, 0], tint: (v) => dim(green(0.45 + 0.5 * v), k1), give: g, flutter: 0.03, up: 0.35, fold: b.lod ? 0 : 0.2, rib: 1.25 });
  }
  const eye = r * p.eye, rays = few(p.petals, 11, b.c);
  if (b.lod === 2) return petals(k, at, axis, 4, { far: r * 1.15, wide: r * 1.63, cup: 0.1, turn: 0.4, end: 'wedge', tint: (t) => (t ? tone(1) : disc), give: g });
  if (!b.lod) petals(b.leaves(), add(at, axis, -0.06 * r), axis, 7, { far: r * 0.72, wide: r * 0.62, cup: -0.15, end: 'wedge', tint: () => tone(0.8), give: g });
  petals(k, at, axis, b.lod ? 8 : rays, { far: r - eye * 0.7, from: b.lod ? 0 : eye * 0.7, wide: b.lod ? r * 0.8 : ((TAU * r) / rays) * 0.95, cup: 0.22, droop: 0.2, end: b.lod ? 'wedge' : 'point', tint: (t, i) => tone(lerp(0.72, 1.02, t) * (i % 2 ? 1 : 0.9)), give: g });
  if (!b.lod) petals(k, add(at, axis, 0.03 * r), axis, Math.round(rays * 0.7), { far: r * 0.86 - eye * 0.7, from: eye * 0.7, wide: ((TAU * r) / rays) * 1.05, cup: 0.42, droop: 0.2, turn: 0.2, tint: (t) => tone(lerp(0.7, 1.06, t)), give: g });
  dome(k, add(at, axis, 0.03 * r), axis, eye, eye * 0.25, b.lod ? 6 : 9, b.lod ? 1 : 2, { give: g, tint: (t) => dim(disc, t < 0.2 ? 1.5 : t < 0.8 ? 0.85 : 1.2) });
});

// White wool on a wire.
flower('cotton', (b) => {
  const { p } = b.s, h = b.size.height, k = b.heads(p.head), shade = over(linear(p.eye), linear(p.head)), r = p.r * h * fat(b, 1.6);
  for (const s of stalks(b, count(b, p.stems, p.least), b.size.crown * 0.6, 0.6)) {
    const t = stalk(b, s, p.stem, 0.03 + 0.1 * s.out, 0.5 + 0.5 * s.own[1], 2, 2.4), size = r * (0.8 + 0.4 * s.own[0]);
    // a tuft hangs from the tip and is blown out to one side
    const down = unit(add([0, -1, 0], way(s.yaw), 0.35 + 0.3 * s.own[2])), top = add(t.at, down, -0.2 * size);
    if (b.lod === 2) star(b, k, add(top, down, size * 0.8), UP, size, tone(1), tone(1), t.g);
    else {
      lathe(k, add(top, down, size * 1.6), dim(down, -1), b.lod ? [[size * 0.7, size * 0.4], [0, size * 1.6]] : [[0, 0], [size * 0.62, size * 0.65], [0, size * 1.6]], b.lod ? 3 : 4, { give: t.g, flutter: 0.015, up: 0.55, tint: (u) => mix(tone(1.03), shade, u * u * 0.8) });
      if (!b.lod && b.c < 0.7) petals(k, top, down, 8, { far: size * 2.2, wide: size * 0.55, cup: 1.02, droop: -0.15, turn: s.phase * 6, tint: (u) => mix(shade, tone(1.08), u), give: t.g, up: 0.7, loose: b.dice(`wool${s.phase}`) });
    }
  }
  basal(b, p.leaves, 5, h * p.leaf, h * p.leafwide, 0.1, 0.9, b.size.crown * 0.5);
});

// Caps on stalks: all its colours are its own and none is the leaves'.
form('mushroom', (b) => {
  const { p } = b.s, h = b.size.height, k = b.part('body', { color: '#ffffff', ...(p.blooms ? { turns: ['#ffffff', '#ffffff', '#ffffff', null] } : {}), kind: 'matte' }), cap = linear(p.cap), gill = linear(p.gill), stipe = linear(p.stipe), brim = linear(p.brim), wart = linear(p.wart);
  stalks(b, b.lod === 2 ? Math.min(2, p.stems) : b.lod ? Math.min(3, p.stems) : few(p.stems, p.least, b.c), b.size.crown * p.foot, p.low).forEach((s, i) => {
    const near = !b.lod && i === 0 && p.warts > 0, round = b.c > 0.5, sides = b.lod === 2 ? 3 : near ? 10 : b.lod && !p.warts ? 4 : p.warts || i < 2 ? (round && !b.lod ? 7 : 6) : 5, tall = s.high, R = p.r * h * (tall / h) * lerp(1, p.fat, b.c) * lerp(0.85, 1.12, s.own[0]), H = R * p.round * lerp(0.9, 1.15, s.own[1]), lean = i ? 0.22 * s.own[2] : 0.05, g = windOf(b, s.phase);
    const line = arc(s.at, s.yaw, { high: tall - H * 0.85 }, lean, 0, b.lod ? 1 : 2), top = line[line.length - 1], axis = unit(add(UP, way(s.yaw), 0.05 + 0.25 * lean)), w = p.stem * h * (tall / h) * lerp(1, 1.7, b.c), k1 = 0.88 + 0.24 * s.own[0];
    if (b.lod === 2) {
      if (!i) ribbon(k, [line[0], top], [1, 0, 0], { wide: [w * 2.4, w * 2], tint: () => stipe, give: g, up: 0.4 });
      return lathe(k, top, axis, [[R, 0], [0, H * 0.85]], sides, { give: g, tint: () => mix(cap, wart, p.warts ? 0.12 : 0) });
    }
    stem(k, line, b.lod ? [w * 1.2, w] : [w * (p.warts ? 1.5 : 1.15), w, w * 0.85], near ? 5 : round && !b.lod ? 4 : 3, { give: g, tint: (t) => dim(stipe, lerp(0.55, 1, t)) });
    // from the gills out to the brim and over it to the crown
    const profile: [number, number, P3][] = [...(b.lod ? [] : ([[w * 0.8, H * 0.1, dim(gill, 0.6)]] as [number, number, P3][])), [R * 0.97, -H * 0.05, gill], ...(b.lod ? [] : ([[R, H * 0.05, brim]] as [number, number, P3][])), ...(near ? ([[R * 0.82, H * 0.5, cap]] as [number, number, P3][]) : []), [R * (near ? 0.48 : 0.7), H * (near ? 0.76 : 0.6), cap], [0, H * 0.85, cap]];
    lathe(k, top, axis, profile.map(([a, y]): [number, number] => [a, y]), sides, { give: g, tint: (t) => dim(b.lod && t === 0 ? brim : profile[Math.round(t * (profile.length - 1))][2], k1) });
    if (p.skirt && near) lathe(k, line[1], axis, [[w * 2.1, -0.05 * h], [w * 0.95, 0.06 * h]], 6, { give: g, tint: (t) => dim(wart, 0.72 + 0.25 * t) });
    if (p.warts) for (let j = 0, m = near ? few(11, 7, b.c) : b.lod ? 2 : 5; j < m; j++) {
      const f = 0.2 + 1.05 * Math.sqrt((j + 0.4) / m), a = j * 2.4 + s.phase * 6, n = unit(add(dim(axis, cos(f) * R), way(a), sin(f) * H)), size = R * lerp(0.2, 0.12, j / m) * lerp(1, 1.25, b.c), at = add(add(top, axis, H * 0.85 * cos(f) - 0.02 * R), way(a), R * sin(f));
      dome(k, at, n, size, size * 0.4, near ? 5 : 3, 1, { give: g, tint: (t) => dim(wart, 0.85 + 0.15 * t) });
    }
  });
});

// Little upright shoots shingled with scales: what woods were made of before there were woods, small now.
form('clubmoss', (b) => {
  const { p } = b.s, h = b.size.height, k = b.leaves(), cone = over(linear(p.head), linear(b.s.leaves[1]));
  b.whole = 'first';
  for (const s of stalks(b, b.lod === 2 ? 3 : b.lod ? 6 : few(p.stems, p.least, b.c), b.size.crown * 0.72, 0.5)) {
    const g = windOf(b, s.phase), line = arc(s.at, s.yaw, { high: s.high }, 0.5 * s.out + 0.05, 0.1, 3, 0.7), w = h * p.r * lerp(1, 1.7, b.c), club = s.own[0] > 0.35, tint = (t: number): P3 => (club && t > 0.72 ? cone : green(0.2 + 0.7 * t));
    if (b.lod) {
      ribbon(k, [line[0], line[1], line[3]], sideOf(s.yaw), { wide: [0, w * 2.6, 0], tint, give: g, up: 0.5 });
      continue;
    }
    stem(k, [line[0], line[2], line[3]], [w * 0.4, w * 0.45, 0], 3, { give: g, tint });
    for (let j = 0, m = b.c > 0.5 ? 3 : 4; j < m; j++) {
      const t = (j + 0.6) / m, q = along(line, t * 0.96);
      petals(k, q.at, q.to, b.c > 0.5 ? 4 : 5, { far: w * lerp(1.9, club && t > 0.7 ? 0.9 : 1.4, t), wide: w * 1.1, cup: 0.8, turn: j * 0.7, end: 'spike', tint: (v) => dim(tint(t), 0.65 + 0.5 * v), give: g });
    }
  }
});

// It floats: y = 0 is the face of the water (`p.floats`).
form('lilypad', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, k = b.leaves({}), c = linear(p.head), disc = over(linear(p.disc), c), warm = over(linear(p.under), linear(b.s.leaves[1])), n = b.lod === 2 ? 2 : b.lod ? 4 : few(p.pads, 4, b.c), r = b.dice('pads'), turn = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = turn + i * 2.4 + 0.3 * r(), size = R * lerp(0.46, 0.27, i / p.pads) * lerp(0.9, 1.1, r()) * lerp(1, 1.12, b.c), d = i ? Math.min(R - size, R * (0.42 + 0.3 * Math.sqrt(i / p.pads))) : R * 0.25, at: P3 = [cos(a) * d, 0.004 + 0.003 * i, sin(a) * d], open = a + r() * TAU, k1 = 0.86 + 0.28 * r(), old = r(), g = windOf(b, r());
    if (b.lod === 2) {
      ribbon(k, [add(at, way(open), -size), at, add(at, way(open), size)], sideOf(open), { wide: [0, size * 2, 0], tint: () => tone(k1), give: g });
      continue;
    }
    // a disc with a wedge cut out of it up to its stalk, its rim turned up a little
    const m = b.lod ? 6 : 9, cut = 0.22, at1 = (j: number, f: number, y: number): P3 => {
      const e = open + cut + (j / m) * (TAU - 2 * cut);
      return add(add(at, way(e), size * f * (1 + 0.03 * cos(e * 5 + old * 6))), UP, y);
    }, rows = (b.lod ? [1] : [0.86, 1]).map((f, i1) => Array.from({ length: m + 1 }, (_, j) => at1(m - j, f, i1 ? size * p.rim : 0)));
    skin(k, [rows[0].map(() => at), ...rows], { open: true, give: g, up: 0.6, tint: (t, u) => mix(dim([1, 1.02, 0.96], k1 * (t < 0.1 ? 1.25 : Math.round(u * m) % 2 ? 0.92 : 1.06)), warm, t > 0.9 ? 0.45 * old + 0.1 : 0) });
  }
  const head = b.heads(p.head);
  for (let i = 0, m = b.lod === 2 ? 1 : Math.min(2, p.stems); i < m; i++) {
    const a = turn + 1.1 + i * 2.6, size = Math.min(R * p.r * fat(b, 1.35), h / 0.75) * (i ? 0.72 : 1), at: P3 = [cos(a) * R * 0.5, Math.max(0.01, h * (i ? 0.8 : 1) - size * 0.72), sin(a) * R * 0.5], g = windOf(b, 0.4);
    if (b.lod === 2) petals(head, at, UP, 2, { far: size, wide: size * 1.8, cup: 0.8, end: 'wedge', tint: () => tone(1), give: g });
    else if (b.lod) star(b, head, at, UP, size, disc, tone(1), g, 0.8);
    else {
      stem(k, [[at[0], 0, at[2]], at], [size * 0.09, size * 0.12], 3, { give: g, tint: () => tone(0.7) });
      petals(head, at, UP, few(9, 7, b.c), { far: size, wide: size * 0.52, cup: 0.5, tint: (t) => mix(over(linear(p.eye), c), tone(1), t), give: g });
      petals(head, at, UP, few(7, 5, b.c), { far: size * 0.86, wide: size * 0.46, cup: 1, turn: 0.35, tint: (t) => mix(over(linear(p.eye), c), tone(1.02), t), give: g });
      dome(head, add(at, UP, size * 0.06), UP, size * 0.2, size * 0.22, 5, 1, { give: g, tint: () => disc });
    }
  }
});

const DIES = null;
grow('small',
  { id: 'daisies', label: 'Daisies', says: 'White rays round a yellow eye, thick on banks and in meadows', form: 'daisy', height: [0.22, 0.38], spread: 1.1, warmth: [-1, 18], rain: [0.3, 0.9], damp: [0.25, 0.8], leaves: ['#5f8238', '#5a7834', '#7a7238', DIES], leaf: 'daisy', p: { split: 0.38, late: 1, foot: 0.62, stems: 6, least: 4, petals: 12, r: 0.105, fat: 2.05, eye: 0.36, broad: 0.92, broadest: 0.76, cup: 0.12, droop: 0.3, nod: 0.55, stem: 0.0028, leaves: 9, leaf: 0.42, leafwide: 0.075, bend: 0.4, head: 0xf5f2e8, disc: 0xe2ae22, blooms: 1 } },
  { id: 'poppies', label: 'Poppies', says: 'Thin red bowls on hairy stalks, where the ground was turned', form: 'cup', height: [0.4, 0.62], spread: 1.2, warmth: [5, 21], rain: [0.15, 0.65], damp: [0.1, 0.6], leaves: ['#6a8644', '#6c8248', '#8c7e48', DIES], leaf: 'poppy', p: { split: 0.375, late: 1, foot: 0.45, stems: 6, least: 4, lobes: 4, r: 0.078, fat: 1.9, deep: 1, cut: 0.12, nod: 0.4, bud: 1, knob: 0.2, stem: 0.0026, leaves: 8, leaf: 0.5, leafwide: 0.06, bend: 0.55, head: 0xd8301c, eye: 0x2a0c10, seed: 0x5c6a3c, blooms: 1 } },
  { id: 'buttercups', label: 'Buttercups', says: 'Small cups of shining yellow over damp grass', form: 'cup', height: [0.26, 0.46], spread: 1.15, warmth: [-3, 17], rain: [0.4, 1], damp: [0.4, 0.95], leaves: ['#5c8034', '#567633', '#7c7438', DIES], leaf: 'buttercup', p: { split: 0.365, late: 1, foot: 0.6, stems: 8, least: 4, lobes: 5, r: 0.058, fat: 2.3, deep: 1, cut: 0.2, nod: 0.45, knob: 0.32, stem: 0.0022, leaves: 9, leaf: 0.42, leafwide: 0.075, bend: 0.45, head: 0xf2c414, eye: 0xb98a10, seed: 0xc9b020, blooms: 1 } },
  { id: 'bluebells', label: 'Bluebells', says: 'Bowed stalks hung with violet bells: a blue floor to a wood in spring', form: 'spire', height: [0.26, 0.42], spread: 1.4, warmth: [5, 14], rain: [0.45, 0.95], damp: [0.35, 0.85], leaves: ['#4f7a34', '#547634', '#8a7e40', DIES], leaf: 'bluebell', p: { split: 0.2, aside: 0.37, foot: 0.32, kind: 4, stems: 4, least: 3, from: 0.48, low: 0.72, bow: 1.75, bells: 7, keep: 0.72, r: 0.075, fat: 1.5, stem: 0.003, leaves: 9, leaf: 0.72, leafwide: 0.055, bend: 0.3, head: 0x5a55c4, tip: 0x5b4a9c, inside: 0x9a98e6, blooms: 1 } },
  { id: 'foxglove', label: 'Foxglove', says: 'A tall spire of purple gloves at the edge of a wood', form: 'spire', height: [0.9, 1.5], spread: 0.6, warmth: [4, 14], rain: [0.45, 0.95], damp: [0.3, 0.8], leaves: ['#5f8040', '#5f7c40', '#867a44', DIES], leaf: 'foxglove', p: { split: 0.185, apart: 0.62, foot: 0.3, kind: 1, stems: 2, least: 1, from: 0.38, low: 0.62, bow: 0.12, bells: 13, keep: 0.66, r: 0.037, fat: 1.55, stem: 0.008, leaves: 7, leaf: 0.27, leafwide: 0.09, bend: 0.2, head: 0xb8509a, tip: 0x9fae6c, inside: 0xf0d6e4, blooms: 2 } },
  { id: 'clover', label: 'Clover', says: 'Three leaves to a stalk and round heads that bees work', form: 'clover', height: [0.12, 0.2], spread: 2.2, warmth: [0, 24], rain: [0.3, 0.95], damp: [0.25, 0.85], leaves: ['#4f7c36', '#4a7234', '#6f7038', DIES], leaf: 'clover', p: { split: 0.55, stems: 5, least: 3, leaves: 11, r: 0.1, leaf: 0.17, stem: 0.002, bend: 0.25, head: 0xe6c3d2, eye: 0xb87a96, blooms: 5 } },
  { id: 'fireweed', label: 'Fireweed', says: 'Magenta spires, the first thing up after a fire or a felling', form: 'spire', height: [0.9, 1.5], spread: 0.46, warmth: [-8, 11], rain: [0.3, 0.95], damp: [0.25, 0.8], leaves: ['#5e8038', '#5c7838', '#a5562c', DIES], leaf: 'fireweed', p: { split: 0.45, apart: 0.72, foot: 0.48, kind: 2, stems: 4, least: 3, from: 0.58, low: 0.7, bow: 0.1, bells: 10, keep: 0.7, r: 0.026, fat: 1.7, stem: 0.005, blades: 9, leaves: 6, leaf: 0.13, leafwide: 0.026, bend: 0.3, head: 0xc83d92, tip: 0x8c2f5e, inside: 0xf0b4d8, blooms: 4 } },
  { id: 'edelweiss', label: 'Edelweiss', says: 'Stars of white felt on high dry ledges', form: 'daisy', height: [0.1, 0.19], spread: 1.3, warmth: [-7, 3], rain: [0.3, 0.8], damp: [0.15, 0.6], steep: 50, leaves: ['#8a9a74', '#84946e', '#8c8860', DIES], leaf: 'edelweiss', p: { split: 0.39, late: 1, foot: 0.6, stems: 5, least: 3, petals: 9, r: 0.21, fat: 1.6, eye: 0.3, broad: 0.95, broadest: 0.5, cup: 0.1, droop: 0.35, nod: 0.45, loose: 1, stem: 0.0028, leaves: 10, leaf: 0.5, leafwide: 0.1, bend: 0.15, head: 0xeeeee2, disc: 0xcdb95a, blooms: 4 } },
  { id: 'yarrow', label: 'Yarrow', says: 'Flat white heads over leaves like feathers, on dry grass', form: 'umbel', height: [0.42, 0.72], spread: 0.82, warmth: [-3, 24], rain: [0.12, 0.7], damp: [0.05, 0.6], leaves: ['#6c8248', '#6a7c48', '#8a7a48', DIES], leaf: 'yarrow', p: { split: 0.65, stems: 4, least: 3, r: 0.135, fat: 1.45, stem: 0.0035, leaves: 6, leaf: 0.2, leafwide: 0.045, bend: 0.3, head: 0xf0ece0, eye: 0xdccf98, blooms: 4 } },
  { id: 'lupin', label: 'Lupin', says: 'Dense blue candles over leaves like open hands', form: 'spire', height: [0.6, 1], spread: 0.75, warmth: [-3, 14], rain: [0.2, 0.8], damp: [0.15, 0.7], leaves: ['#5f8444', '#5b7a44', '#8a7c44', DIES], leaf: 'lupin', p: { split: 0.265, foot: 0.45, kind: 3, stems: 3, least: 2, from: 0.48, low: 0.7, bow: 0.06, bells: 11, keep: 0.73, r: 0.062, fat: 1.35, stem: 0.006, palm: 1, leaves: 0, leaf: 0.15, leafwide: 0.05, bend: 0.2, head: 0x5a58c8, tip: 0x8f9ac8, inside: 0xd8c8ee, blooms: 1 } },
  { id: 'sunflowers', label: 'Sunflower', says: 'A great yellow face taller than a man', form: 'sunflower', height: [1.5, 2.3], spread: 0.43, girth: 0.02, warmth: [9, 26], rain: [0.15, 0.6], damp: [0.15, 0.6], leaves: ['#64863a', '#5f7c38', '#8a7438', DIES], leaf: 'sunflower', p: { petals: 17, r: 0.095, eye: 0.5, stem: 0.016, leaves: 9, leaf: 0.2, bend: 0.1, head: 0xf8bc12, disc: 0x4a2a14, blooms: 4 } },
  { id: 'desertbloom', label: 'Desert flowers', says: 'Bright stars on a grey cushion, a week after rain', form: 'cushion', height: [0.11, 0.2], spread: 2.6, warmth: [12, 30], rain: [0, 0.25], damp: [0, 0.35], leaves: ['#87925e', '#8a8f60', '#96895e', '#8c8460'], leaf: 'desertbloom', p: { split: 0.235, late: 1, stems: 9, least: 6, r: 0.2, leaves: 24, leaf: 0.8, leafwide: 0.16, bend: 0.12, head: 0xe04a94, disc: 0xf6d34a, other: 0xf39a2c, blooms: 1 } },
  { id: 'cottongrass', label: 'Cotton grass', says: 'White wool nodding over a bog', form: 'cotton', height: [0.28, 0.5], spread: 1.05, warmth: [-9, 10], rain: [0.45, 1], damp: [0.7, 1], leaves: ['#6d8442', '#71803f', '#9a6a3a', DIES], leaf: 'cottongrass', p: { split: 0.55, stems: 7, least: 4, r: 0.06, stem: 0.0022, leaves: 11, leaf: 0.6, leafwide: 0.022, bend: 0.5, head: 0xf7f5ee, eye: 0xd6cdb8, blooms: 1 } },
  { id: 'mushrooms', label: 'Mushrooms', says: 'A huddle of brown caps in the leaf mould', form: 'mushroom', height: [0.09, 0.17], spread: 1.12, girth: 0.1, warmth: [-3, 26], rain: [0.45, 1], damp: [0.45, 1], leaves: ['#a0744a', '#a0744a', '#a0744a', DIES], leaf: 'round', p: { stems: 5, least: 4, foot: 0.6, low: 0.42, r: 0.29, round: 0.62, fat: 1.25, stem: 0.06, bend: 0, cap: 0x9a6638, brim: 0xc99a66, gill: 0xd9c3a0, stipe: 0xdccdb0, wart: 0xffffff, blooms: 5 } },
  { id: 'toadstools', label: 'Toadstools', says: 'Red caps with white warts, and nobody eats them twice', form: 'mushroom', height: [0.17, 0.32], spread: 1.1, girth: 0.12, warmth: [-3, 16], rain: [0.45, 1], damp: [0.4, 0.95], leaves: ['#b8281a', '#b8281a', '#b8281a', DIES], leaf: 'round', p: { stems: 2, least: 2, foot: 0.62, low: 0.55, r: 0.39, round: 0.62, fat: 1.12, stem: 0.062, warts: 1, skirt: 1, bend: 0, cap: 0xc02a18, brim: 0xd8492a, gill: 0xf0e6d0, stipe: 0xf0e8d8, wart: 0xfbf6ea, blooms: 5 } },
  { id: 'clubmoss', label: 'Clubmoss', says: 'Shingled green shoots with a yellow club to each, older than flowers', form: 'clubmoss', height: [0.14, 0.26], spread: 1.5, warmth: [-4, 26], rain: [0.45, 1], damp: [0.45, 1], leaves: ['#5f8a38', '#577c34', '#5f7836', '#5c6f36'], leaf: 'cypress', p: { stems: 8, least: 5, r: 0.07, bend: 0.06, head: 0xc2b45a } },
  { id: 'lilypads', label: 'Water lily', says: 'Round leaves flat on still water, and a white flower that shuts at night', form: 'lilypad', height: [0.11, 0.17], spread: 9, warmth: [2, 30], rain: [0, 1], damp: [0, 1], under: [0.2, 1.5], leaves: ['#4f7a3c', '#4a7038', '#86703a', DIES], leaf: 'lilypad', p: { floats: 1, pads: 6, stems: 2, r: 0.2, rim: 0.05, bend: 0.04, head: 0xf8eef0, eye: 0xe8a8bc, disc: 0xf2c030, under: 0x8a3c30, blooms: 4 } },
);
