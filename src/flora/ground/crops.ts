// What people sow: a field of it is thousands of these side by side, so a plant fills its place and no more.
import type { P3 } from '../../geom';
import { clamp, cos, lerp, pow, sin, TAU } from '../../maths';
import { unit } from '../../mesh/build';
import { PLAIN } from '../../surface';
import { add, along, arc, dim, few, form, give, grow, lathe, linear, mix, over, petals, printed, ribbon, sideOf, skin, stalks, stem, tone, way } from './parts';

const UP: P3 = [0, 1, 0];
const straw = (t: number): P3 => tone(lerp(0.42, 1.08, t));

/** How dark a stand of it is, beside its picture. */
const CORN: Record<string, number> = { wheat: 0.76, rice: 0.8 };

// Corn: a stand of stalks with an ear to each. `nod` is how far an ear bows, `awn` how long its bristles are beside it, `loose`
// an ear that is a spray of grains and not a spike.
form('corn', (b) => {
  const { p } = b.s, h = b.size.height, k = b.leaves({}, true), c = over(linear(p.ear), linear(b.s.leaves[1])), ear = h * p.long, fat = lerp(1, 2, b.c), foot = b.size.crown * 0.52, n = b.lod === 2 ? 3 : b.lod ? 8 : few(p.stems, 7, b.c);
  b.whole = 'first';
  if (b.lod === 2 && b.pictured) {
    // (one card: a field has half as many of them from here on. Its ears are ripe before its leaves are)
    const light = printed(b.s.leaf, b.look.surface === 'ink'), w = b.size.crown * p.sheaf, ripe = p.loose ? mix(tone(1), c, 0.6) : tone(1);
    return ribbon(b.card(), [[0, 0, 0], [0, h * 0.5, 0], [0, h, 0]], sideOf(b.variant * 0.7), { wide: [w, w, w], tint: (t) => { const l = dim(light(t), CORN[b.s.leaf] ?? 1); return t > 0.9 ? [l[0] * ripe[0], l[1] * ripe[1], l[2] * ripe[2]] : l; }, give: give(p.bend * h, h, 0.3), up: 0.85 });
  }
  for (const s of stalks(b, n, foot, 0.8)) {
    const g = give(p.bend * h, h, s.phase), to = p.stoop * (0.6 + 0.8 * s.own[0]), end = to + p.nod * (0.6 + 0.8 * s.own[1]), k1 = 0.9 + 0.2 * s.own[2], neck = s.high - ear * Math.max(0.12, cos((to + end) / 2)), segs = p.stoop > 0.3 ? 2 : 1, line = arc(s.at, s.yaw, { high: neck }, 0.02 + 0.08 * s.out, to, segs, 2.5), w = p.stem * fat, wide = ear * p.wide * fat * (b.lod ? 1.35 : 1), side = sideOf(s.yaw + s.own[1] - 0.5);
    ribbon(k, b.lod ? [line[0], line[segs]] : line, side, { wide: b.lod ? [w * (b.lod === 2 ? 14 : 3.2), 0] : segs === 1 ? [w * 1.3, w * 0.8] : [w * 1.4, w * 1.1, w * 0.8], tint: (t) => dim(straw(t * 0.9), k1), give: g, up: 0.6 });
    const spike = arc(line[segs], s.yaw, { long: ear }, to, end, b.lod ? 2 : 3), grain = (t: number): P3 => dim(c, k1 * lerp(0.84, 1.12, t));
    if (b.lod) ribbon(k, spike, side, { wide: [0, wide * (b.lod === 2 ? 3 : 1.5), 0], tint: grain, give: g, up: 0.55 });
    else if (p.loose) for (let j = 0; j < 5; j++) {
      const q = along(spike, j * 0.19), a = s.yaw + (j % 2 ? 0.8 : -0.8) * (1 - 0.15 * j);
      ribbon(k, arc(q.at, a, { long: ear * (0.62 - 0.06 * j) }, end * 0.75, end + 0.5, 2), sideOf(a), { wide: [0, wide, 0], tint: grain, give: g, flutter: 0.012, up: 0.5 });
    } else {
      for (const turn of [0, 1.57]) ribbon(k, spike, sideOf(s.yaw + turn + s.own[1]), { wide: [0, wide, wide * 0.82, 0], tint: (t) => dim(grain(t), turn ? 0.9 : 1.04), give: g, up: 0.45 });
      // bristles stand out in a brush past the end of the ear
      if (p.awn && b.c < 0.7) for (let j = 0; j < 3; j++) {
        const q = along(spike, 0.3 + 0.3 * j), out = unit(add(q.to, way(s.yaw + j * 2.1), 0.22));
        ribbon(k, [q.at, add(q.at, out, ear * p.awn)], sideOf(s.yaw + j), { wide: [wide * 0.4, 0], tint: () => dim(c, 1.1), give: g, up: 0.6 });
      }
    }
  }
  const r = b.dice('leaves'), m = b.lod === 2 ? 1 : b.lod ? 5 : few(p.leaves, 7, b.c);
  for (let i = 0; i < m; i++) {
    const a = i * 2.4 + r(), d = foot * Math.sqrt(r()), w = h * p.leafwide * fat * [1, 2, 3.4][b.lod], k1 = 0.85 + 0.3 * r();
    ribbon(k, arc([cos(a) * d, h * p.sprout * r(), sin(a) * d], a + r(), { long: h * p.leaf * lerp(0.75, 1.1, r()) }, 0.12, p.arch * lerp(0.8, 1.15, r()), 2), sideOf(a), { wide: [0, w, 0], tint: (t) => dim(straw(0.25 + 0.7 * t), k1), give: give(p.bend * h, h, r()), flutter: 0.01, up: 0.6 });
  }
});

form('maize', (b) => {
  const { p } = b.s, h = b.size.height, k = b.leaves(), c = linear(b.s.leaves[1]), tassel = over(linear(p.tassel), c), husk = over(linear(p.husk), c), silk = over(linear(p.silk), c), r = b.dice('leaves'), g = give(p.bend * h, h, r()), turn = r() * TAU, w = p.stem * lerp(1, 1.7, b.c), top = h * 0.88, line: P3[] = [[0, 0, 0], [0.01 * h, top * 0.5, 0], [0, top, 0.01 * h]];
  b.whole = 'first';
  if (b.lod) ribbon(k, [line[0], line[2]], [1, 0, 0], { wide: [w * 3.4, w * 1.4], tint: (t) => straw(0.3 + 0.6 * t), give: g, up: 0.4 });
  else stem(k, line, [w, w * 0.85, w * 0.5], 4, { give: g, tint: (t) => straw(0.35 + 0.55 * t) });
  // leaves stand in two ranks, up one side and up the other, and arch over
  const n = b.lod === 2 ? 6 : b.lod ? 8 : few(p.leaves, 7, b.c), segs = b.lod === 2 ? 1 : b.lod ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4) / n, a = turn + (i % 2) * (TAU / 2) + (r() - 0.5) * 0.8, l = h * p.leaf * (1 - 0.9 * (t - 0.45) * (t - 0.45)) * lerp(0.88, 1.06, r()), wide = h * p.leafwide * lerp(1, 1.45, b.c) * [1, 1.35, 2.6][b.lod], k1 = 0.86 + 0.26 * r(), at = along(line, lerp(0.12, 0.93, t)).at, stand = lerp(0.42, 0.22, t);
    ribbon(k, b.lod === 2 ? [at, add(add(at, way(a), l * 0.8), UP, l * 0.1)] : arc(at, a, { long: l }, stand, lerp(2.7, 1.9, t) * lerp(0.9, 1.1, r()), segs, 0.9), sideOf(a), { wide: b.lod === 2 ? [wide, 0] : b.lod ? [0, wide, 0] : [wide * 0.6, wide, wide * 0.95, wide * 0.6, 0], tint: (v) => dim(straw(0.45 + 0.55 * v), k1), give: g, flutter: 0.04, up: 0.35, fold: b.lod ? 0 : 0.3, rib: 1.3 });
  }
  if (b.lod < 2) for (let i = 0; i < (b.lod ? 1 : 2); i++) {
    const a = turn + (i ? 0.4 : 3.5), at = add([0, h * (0.42 + 0.1 * i), 0], way(a), w * 0.8), axis = way(a, 1.12), l = h * 0.1 * lerp(1, 1.25, b.c), R = l * 0.24 * lerp(1, 1.3, b.c);
    lathe(k, at, axis, b.lod ? [[0, 0], [R, l * 0.4], [0, l]] : [[R * 0.5, 0], [R, l * 0.35], [R * 0.7, l * 0.8], [0, l]], b.lod ? 3 : 5, { give: g, tint: (t) => dim(husk, 0.8 + 0.3 * t) });
    if (!b.lod) petals(k, add(at, axis, l * 0.92), axis, 3, { far: l * 0.4, wide: l * 0.14, cup: 0.8, droop: 1.6, tint: () => silk, give: g });
  }
  const m = b.lod === 2 ? 2 : b.lod ? 3 : b.c > 0.5 ? 5 : 7;
  for (let i = 0; i < m; i++) {
    const a = turn + i * 2.4, up = i ? 0.45 + 0.25 * r() : 0, l = i ? h * 0.13 : h - top;
    ribbon(k, arc(add(line[2], UP, i ? -0.01 * h * i : 0), a, { long: l }, up * 0.6, up * 1.7, 2), sideOf(a), { wide: [0, h * 0.011 * lerp(1, 2.2, b.c) * [1, 2, 4][b.lod], 0], tint: () => tassel, give: g, flutter: 0.02, up: 0.5 });
  }
});

// A head shut tight in the middle, and round it broad blue-green leaves that cup it, paler along their ribs.
form('cabbage', (b) => {
  const { p } = b.s, h = b.size.height, R = b.size.crown, k = b.leaves(), r = b.dice('leaves'), heart = over(linear(p.heart), linear(b.s.leaves[1])), g = give(0, h, 0), n = b.lod === 2 ? 0 : b.lod ? 5 : few(p.leaves, 6, b.c), turn = r() * TAU, H = h * 0.94, w = R * 0.52;
  b.whole = 'first';
  if (b.lod === 2) return lathe(k, [0, 0, 0], UP, [[R * 0.8, h * 0.04], [0, h * 0.98]], 6, { give: g, up: 0.3, tint: (t) => mix(tone(0.8), heart, t) });
  lathe(k, [0, h * 0.08, 0], UP, b.lod ? [[w * 0.7, 0], [w, H * 0.5], [0, H * 0.98]] : [[w * 0.55, 0], [w, H * 0.35], [w * 0.92, H * 0.66], [w * 0.5, H * 0.92], [0, H * 0.98]], b.lod ? 5 : 8, { give: g, tint: (t, u) => dim(heart, lerp(0.6, 1.1, t) * (b.lod ? 1 : Math.round(u * 8) % 2 ? 0.92 : 1.05)) }, turn);
  for (let i = 0; i < n; i++) {
    const outer = i < n * 0.55 || b.lod > 0, a = turn + i * 2.4, l = R * (outer ? 1.02 : 0.8) * lerp(0.9, 1.05, r()), wide = l * (outer ? 1.05 : 1.15) * (b.lod ? 1.1 : 1), k1 = 0.88 + 0.24 * r(), foot = add([0, h * 0.03, 0], way(a), R * 0.1);
    if (b.lod) {
      ribbon(k, arc(foot, a, { long: l }, 1.15, 0.75, 2), sideOf(a), { wide: [0, wide, 0], tint: (t) => dim(tone(lerp(0.7, 1.1, t)), k1), give: g, up: 0.4 });
      continue;
    }
    // three across and four along: a spoon with a wavy lip
    const line = arc(foot, a, { long: l }, outer ? 1.25 : 0.75, outer ? 0.95 : 0.05, 3), side = sideOf(a), rows = line.map((q, j) => [-1, 0, 1].map((s) => add(add(q, side, (-s * wide * [0.12, 0.42, 0.5, 0.3][j])), UP, Math.abs(s) * [0, 0.1, 0.16, 0.05][j] * wide + (s && j > 1 ? (r() - 0.5) * 0.09 * wide : 0))));
    skin(k, rows, { open: true, give: g, up: 0.25, tint: (t, u) => dim(mix(tone(lerp(0.62, 1.08, t)), heart, u === 0.5 ? 0.75 - 0.4 * t : 0), k1) });
  }
});

// A vine on its stake and two wires, trained out to both sides along x, so that one meets the next in its row.
form('vine', (b) => {
  const { p } = b.s, h = b.size.height, W = b.size.crown, g = give(p.bend * h, h, 0.4), leaf = b.leaves({}, false), r = b.dice('shoots'), wire = h * 0.44, bark = linear(p.wood), stake = linear(p.stake), fat = lerp(1, 1.7, b.c);
  b.whole = 'first', (b.bare = '#6a5644');
  const far = b.lod === 2 && b.pictured ? b.card() : leaf, wood = b.lod === 2 ? far : b.part('wood', { color: '#6a5644', kind: 'matte', surface: 'bark' }), own = (x: P3): P3 => over(x, linear(b.lod === 2 ? b.s.leaves[1] : '#6a5644')), still = give(0, h, 0);
  const trunk: P3[] = [[0.03 * h, 0, 0.02 * h], [-0.02 * h, wire * 0.35, 0.05 * h], [0.045 * h, wire * 0.7, 0.02 * h], [0, wire, 0.03 * h]], w = p.stem * fat;
  if (b.lod) ribbon(wood, [trunk[0], [0, h * (b.lod === 2 ? 0.44 : 0.85), 0]], [1, 0, 0], { wide: [w * 2.6, w * 2], tint: () => own(bark), give: still });
  else {
    stem(wood, trunk, [w * 1.4, w, w * 1.1, w * 0.8], 5, { give: still, tint: (t) => dim(own(bark), lerp(0.7, 1.1, t)) });
    stem(wood, [[0, 0, -0.03 * h], [0, h * 0.97, -0.03 * h]], [h * 0.017 * fat, h * 0.015 * fat], 4, { give: still, tint: (t) => dim(own(stake), lerp(0.6, 1.05, t)) });
    for (const s of [-1, 1]) stem(wood, [trunk[3], [s * W * 0.32, wire * 1.06, 0.02 * h], [s * W * 0.82, wire * 1.02, 0]], [w * 0.75, w * 0.6, w * 0.3], 4, { give: still, tint: () => own(bark) });
    if (b.c < 0.7) for (const y of [wire, h * 0.78]) ribbon(wood, [[-W, y, -0.03 * h], [W, y, -0.03 * h]], UP, { wide: [0.005, 0.005], tint: () => own([0.12, 0.12, 0.12]), give: still });
  }
  const mass = (x: number): number => h * (1 - 0.1 * (x / W) * (x / W));
  if (b.lod === 2 && b.pictured) {
    // (its trunk lies at the plain spot of the leaves' picture)
    for (let i = 0; i < far.uv.length; i++) far.uv[i] = PLAIN[i % 2];
    // two shoots along the wires to either side, each as large as all that hangs there, leaning in over them like a roof
    for (const x of [-1, 1]) for (const z of [-1, 1]) ribbon(far, [[-x * W * 0.12, h * 0.68, z * 0.07 * h], [x * W * 1.02, h * 0.7, z * 0.07 * h]], unit([0, 1, -z * 0.35]), { wide: [h * 0.62, h * 0.62], tint: (t) => tone(lerp(0.9, 1.2, t) * (x * z < 0 ? 0.92 : 1.04)), give: g, flutter: 0.03, up: 0.35 });
    return;
  }
  if (b.lod === 2) {
    // a low wall of leaves, ragged on top
    for (const z of [-1, 1]) skin(leaf, [[-1, 0, 1].map((x): P3 => [x * z * W * 0.96, wire * 0.85, z * 0.11 * h]), [-1, 0, 1].map((x): P3 => [x * z * W * 0.92, h * (x ? 0.9 : 1), z * 0.03 * h])], { open: true, give: g, up: 0.3, tint: (t) => tone(lerp(0.6, 1.15, t)) });
    return;
  }
  if (!b.pictured) {
    // one loaf of leaves, lumpy, that joins the next along the row
    const A = W * 1.02, B = h * 0.27, C = h * 0.2, y = h * 0.735;
    leaf.blob([0, y, 0], b.look.facet || b.lod ? 1 : 2, (q) => {
      const x = Math.abs(q[0]) / A, u = Math.abs(q[1]) / B, v = Math.abs(q[2]) / C;
      return Math.min(1.04, 0.96 + 0.1 * sin(q[0] * 7.5 + 1 + b.variant) * cos(q[1] * 3 + q[2] * 2)) / pow(pow(x, 2.8) + pow(u, 2.8) + pow(v, 2.8), 1 / 2.8);
    }, (q) => tone(lerp(0.62, 1.14, clamp(0.5 + 0.5 * q[1] + 0.15 * q[2]))), (q) => g(y + q[1] * B));
  } else {
    const n = b.lod ? 20 : few(p.leaves, 36, b.c), size = h * p.leaf * lerp(1, 1.4, b.c) * (b.lod ? 1.7 : 1.1), sprays = b.card();
    for (let i = 0; i < n; i++) {
      const x = lerp(-1, 1, (i + r()) / n) * (W - size * 0.45), up = Math.sqrt(r()), y = lerp(wire * 0.92, mass(x) - size * 0.4, up), out = i % 2 ? 1 : -1, z = out * h * lerp(0.13, 0.035, up) * (0.5 + 0.7 * r()), a = out * (TAU / 4) + (r() - 0.5) * 1.9, shoot = i % 3 === 0, tilt = shoot ? 0.1 + 0.4 * r() : 1.75 + 0.6 * r(), k1 = lerp(0.62, 1.12, up) * (0.85 + 0.3 * r()), s = size * lerp(0.8, 1.15, r());
      // most hang from the wires over one another like tiles, their faces to the light; every third is a shoot that stands
      const line = arc([x, shoot ? Math.min(y, h - s * 0.85) : Math.min(h, y + s * 0.7), z], a, { long: s }, tilt, tilt + (shoot ? 0.5 : 0.95), 2);
      ribbon(sprays, line, sideOf(a), { wide: [s, s, s], tint: (t) => dim(tone(lerp(1.05, 1.3, t)), k1), give: g, flutter: 0.03, up: 0.35 });
    }
  }
  if (!b.lod) {
    const grape = b.part('grapes', { color: '#5b3a62', turns: ['#7f9a48', '#5b3a62', '#41224a', null], kind: 'matte' }), m = few(p.bunches, 5, b.c);
    for (let i = 0; i < m; i++) {
      const x = lerp(-0.78, 0.78, (i + 0.3 + 0.4 * r()) / m) * W, out = i % 2 ? 1 : -1, l = h * 0.105 * fat * lerp(0.85, 1.1, r()), R = l * 0.36;
      lathe(grape, [x, wire * 1.02 - l * 0.7, out * h * 0.1], UP, [[0, 0], [R * 0.62, l * 0.3], [R, l * 0.68], [0, l]], 5, { give: g, tint: (t, u) => tone(lerp(0.75, 1.15, t) * (Math.round(u * 5) % 2 ? 0.88 : 1.08)) }, i);
    }
  }
});

grow('grass',
  { id: 'wheat', label: 'Wheat', says: 'A stand of ripe corn, waist high', form: 'corn', height: [0.8, 1.05], spread: 1.1, warmth: [3, 24], rain: [0.15, 0.7], damp: [0.15, 0.65], steep: 14, leaves: ['#76933e', '#c4a04e', '#b18d48', null], leaf: 'wheat', p: { stems: 21, long: 0.115, sheaf: 1.8, wide: 0.18, stoop: 0.22, nod: 0.45, stem: 0.0055, leaves: 11, leaf: 0.6, leafwide: 0.014, sprout: 0.3, arch: 1.35, bend: 0.32, ear: 0xd6b060 } },
  { id: 'barley', label: 'Barley', says: 'Bowed ears with long bristles that run like water in a wind', form: 'corn', height: [0.65, 0.92], spread: 1.16, warmth: [0, 22], rain: [0.12, 0.65], damp: [0.12, 0.6], steep: 16, leaves: ['#80a04a', '#cbb06a', '#b89a5c', null], leaf: 'wheat', p: { stems: 15, long: 0.12, sheaf: 1.35, wide: 0.15, awn: 1.25, stoop: 0.5, nod: 1.3, stem: 0.005, leaves: 9, leaf: 0.55, leafwide: 0.014, sprout: 0.3, arch: 1.35, bend: 0.38, ear: 0xdcc484 } },
  { id: 'maize', label: 'Maize', says: 'Taller than a man, with leaves like straps and cobs in the crook of them', form: 'maize', height: [1.8, 2.5], spread: 0.7, girth: 0.02, warmth: [9, 28], rain: [0.25, 0.8], damp: [0.2, 0.7], steep: 14, leaves: ['#6b9438', '#567c30', '#b59a5a', null], leaf: 'maize', p: { stem: 0.016, leaves: 12, leaf: 0.42, leafwide: 0.048, bend: 0.14, tassel: 0xc9ae6a, husk: 0x9cb25a, silk: 0x8a4a2a } },
  { id: 'rice', label: 'Rice', says: 'Bright clumps standing in water, the ears hanging when it is ripe', form: 'corn', height: [0.6, 0.9], spread: 1.58, warmth: [14, 30], rain: [0.35, 1], damp: [0.6, 1], steep: 12, leaves: ['#74a03e', '#6f983a', '#c0a24c', null], leaf: 'rice', p: { stems: 9, long: 0.24, sheaf: 1.25, wide: 0.075, loose: 1, stoop: 0.45, nod: 1.6, stem: 0.004, leaves: 20, leaf: 0.95, leafwide: 0.016, sprout: 0.1, arch: 1.15, bend: 0.32, ear: 0xc9b45c } },
);
grow('small', { id: 'cabbages', label: 'Cabbages', says: 'A tight head in a ruff of blue-green leaves', form: 'cabbage', height: [0.26, 0.38], spread: 1.85, warmth: [2, 22], rain: [0.3, 0.9], damp: [0.3, 0.75], steep: 14, leaves: ['#7f9c68', '#6f9070', '#6c8a6c', '#758868'], leaf: 'round', p: { leaves: 11, heart: 0xa9c48a } });
grow('under', { id: 'vines', label: 'Vines', says: 'Grapes on a stake and wires; one meets the next along its row', form: 'vine', height: [1.5, 1.85], spread: 1.05, girth: 0.05, warmth: [8, 21], rain: [0.15, 0.6], damp: [0.1, 0.5], steep: 32, leaves: ['#7c9c40', '#5a7c34', '#b0692c', null], leaf: 'maple', p: { stem: 0.03, leaves: 52, leaf: 0.19, bunches: 7, bend: 0.03, wood: 0x5c4634, stake: 0x8a7860 } });
