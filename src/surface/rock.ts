// Rock by what it is made of, and what is frozen. A face of rock is drawn as it breaks: blocks, beds or sheets, each a plane
// of its own, with what weather has done to them over that. Up the picture is up the cliff.
import { clamp, lerp, smooth, TAU } from '../maths';
import { lit, mix, rgb, type Rgb } from './colour';
import { cracks, near, row, type Recipe } from './earth';
import { COS, SIN, type Cells, type Sheet } from './sheet';

/** Blocks as rock parts into: each a plane tipped its own way, `step` metres in or out of its neighbours. */
function blocks(s: Sheet, name: string, every: number, o: { tall?: number; tip: number; step: number; even?: number; bend?: [Float32Array, Float32Array, number]; loose?: number }): { cells: Cells; plane: Float32Array; tone: Float32Array } {
  const cells = s.cells(name, every, { tall: o.tall, even: o.even ?? 0, bend: o.bend, loose: o.loose }), r = s.rng(name), { n, px, metres } = s, plane = new Float32Array(s.count), tone = new Float32Array(cells.count), tx = new Float32Array(cells.count), ty = new Float32Array(cells.count), up = new Float32Array(cells.count);
  for (let c = 0; c < cells.count; c++) (tx[c] = r.range(-o.tip, o.tip)), (ty[c] = r.range(-o.tip, o.tip)), (up[c] = r.range(-o.step, o.step)), (tone[c] = r.range(-1, 1));
  for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
    const c = cells.id[i];
    let dx = (p + 0.5) * px - cells.x[c], dy = (j + 0.5) * px - cells.y[c];
    dx -= Math.round(dx / metres) * metres, dy -= Math.round(dy / metres) * metres;
    plane[i] = up[c] + dx * tx[c] + dy * ty[c];
  }
  return { cells, plane, tone };
}
/** Beds laid one on another: how far each stands out, how light it is, and the way down to the nearest join. */
function beds(s: Sheet, name: string, thick: [number, number], bend: (i: number) => number): { out: Float32Array; tone: Float32Array; join: Float32Array; which: Int32Array; up: Float32Array } {
  const r = s.rng(name), { n, count, metres } = s, cuts: number[] = [0];
  while (cuts[cuts.length - 1] < metres) cuts.push(cuts[cuts.length - 1] + r.range(...thick));
  const k = metres / cuts[cuts.length - 1], many = cuts.length - 1, stand = Float32Array.from({ length: many }, () => r.range(-1, 1)), light = Float32Array.from({ length: many }, () => r.range(-1, 1)), out = new Float32Array(count), tone = new Float32Array(count), join = new Float32Array(count), which = new Int32Array(count), up = new Float32Array(count);
  for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
    let v = (((j + 0.5) / n) * metres + bend(i)) / k;
    v -= Math.floor(v / cuts[many]) * cuts[many];
    let lo = 0, hi = many;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      cuts[m] <= v ? (lo = m) : (hi = m);
    }
    const a = v - cuts[lo], b = cuts[lo + 1] - v;
    (which[i] = lo), (out[i] = stand[lo]), (tone[i] = light[lo]), (join[i] = Math.min(a, b) * k), (up[i] = a / (a + b));
  }
  return { out, tone, join, which, up };
}
/** Joints: long splits right through the rock, open in some places and closed in others. Each is told as `Sheet.joint` takes it. */
function joints(s: Sheet, list: readonly (readonly [number, number, number])[], bend: readonly [Float32Array, Float32Array], o: { wander: number; wide: number; deep: number; color: Rgb; dark: number }): void {
  const open = s.noise('open', 0.8, 3, 0.55);
  list.forEach(([a, b, off], q) => {
    const d = s.joint(a, b, off, bend[q % 2], o.wander), sign = q % 2 ? -1 : 1;
    for (let i = 0; i < s.count; i++) if (d[i] < o.wide * 3) {
      const gape = smooth(-0.12, 0.3, open[i] * sign), f = smooth(o.wide * gape + s.px * 0.8, o.wide * gape * 0.35, d[i]) * gape;
      s.over(i, f * o.dark, o.color), (s.h[i] -= f * o.deep + (1 - d[i] / (o.wide * 3)) * o.deep * 0.18 * gape);
    }
  });
}
/** Spots of lichen: ragged rounds, some within others. */
function lichens(s: Sheet, name: string, every: number, size: [number, number], colors: readonly Rgb[], much = 0.7): void {
  const rag = s.noise(`${name}rag`, size[1] * 0.5, 3, 0.6), patch = s.noise(`${name}patch`, 1.3, 2);
  s.scatter(name, every, (x, y, r) => {
    if (patch[s.pixel(x, y)] < r.range(-0.2, 0.4)) return;
    const q = r.range(...size), c = near(r, colors, 0.06);
    s.spot(x, y, q * 1.5, (i, dx, dy) => {
      const f = Math.sqrt(dx * dx + dy * dy) / q + rag[i] * 0.7, a = clamp((1 - f) * q / s.px + 0.5) * (0.7 + 0.3 * s.grain[i]) * lerp(0.75, 1, smooth(0.4, 0.95, f));
      if (a > 0) s.over(i, clamp(a * much), c, 1 + s.grain[i] * 0.1);
    });
  });
}
/** Streaks where water runs down. */
const streaks = (s: Sheet, c: Rgb, much: number, every = 0.35): void => {
  const a = s.noise('run', every, 3, 0.55, every * 9), b = s.noise('where', 1.6, 2);
  s.tint((i) => smooth(0.05, 0.6, a[i]) * smooth(-0.3, 0.4, b[i]) * much, c);
};

export const ROCK: Record<string, Recipe> = {
  granite(s) {
    const wx = s.noise('wx', 0.9, 3), wy = s.noise('wy', 0.9, 3), a = s.noise('swell', 2, 5, 0.5), d = s.noise('crystal', 0.07, 2, 0.8), e = s.noise('spar', 0.11, 2, 0.8), g = s.grain, big = s.flakes('sheet', 1.5, { tip: 0.35, cup: -0.35, bend: [wx, wy, 0.35] }), small = s.flakes('flake', 0.55, { tip: 0.45, cup: 0.4, bend: [wy, wx, 0.2] }), where = s.noise('where', 1.5, 2);
    s.wash((i) => 0.48 + a[i] * 0.42 + small[i] * 0.5, row('#635f5a', '#7b766f', '#8f8a82', '#a7a199'));
    s.raise((i) => big[i] * 0.34 + small[i] * 0.5 * smooth(-0.2, 0.35, where[i]) + a[i] * 0.12 + d[i] * 0.006 + g[i] * 0.004);
    // three minerals: dark mica, pale feldspar with some pink in it, and grey glass between
    for (let i = 0; i < s.count; i++) s.over(i, smooth(0.14, 0.42, e[i]) * 0.5, [190, 174, 162]), s.over(i, smooth(0.2, 0.42, d[i] + g[i] * 0.12) * 0.7, [48, 47, 49]), s.over(i, smooth(0.55, 1, -g[i]) * 0.3, [208, 202, 194]);
    joints(s, [[1, 0, 0.21], [0, 1, 0.65], [1, 2, 0.3]], [wx, wy], { wander: 0.4, wide: 0.022, deep: 0.05, color: rgb('#3f3b37'), dark: 0.8 });
    cracks(s, 'crack', { many: 5, long: 1.5, wide: 0.02, deep: 0.02, color: rgb('#45413d'), stray: 0.45, dark: 0.7 });
    lichens(s, 'lichen', 0.34, [0.05, 0.19], row('#a3a591', '#8c8f7c', '#b0a784', '#6a6a62'), 0.55), streaks(s, [84, 80, 74], 0.4);
    s.hollow = [0.05, 0.3];
  },
  limestone(s) {
    const wx = s.noise('wx', 0.7, 3), wy = s.noise('wy', 0.7, 3), a = s.noise('swell', 1.3, 5, 0.55), pit = s.noise('pit', 0.13, 3, 0.6), wave = s.noise('wave', 2.2, 3), l = beds(s, 'bed', [0.35, 1.3], (i) => wave[i] * 0.25 + wy[i] * 0.06), big = s.flakes('block', 1.1, { tall: 0.75, tip: 0.45, cup: -0.4, bend: [wx, wy, 0.2] }), small = s.flakes('flake', 0.32, { tip: 0.5, cup: 0.4, bend: [wy, wx, 0.1] }), run = s.noise('run', 0.14, 3, 0.55, 0.8);
    s.wash((i) => 0.52 + a[i] * 0.42 + l.tone[i] * 0.06 + pit[i] * 0.12 + small[i] * 0.7, row('#968e7b', '#b2aa96', '#c5beab', '#d9d3c2'));
    for (let i = 0; i < s.count; i++) {
      // rain eats round hollows and runnels in it, and opens some of the joins between its beds
      const hole = smooth(0.24, 0.6, pit[i]), join = smooth(0.05, 0.004, l.join[i]) * smooth(-0.1, 0.35, wx[i] + 0.15), groove = smooth(0.1, 0.5, run[i]) * smooth(0, 0.4, a[i] + 0.1);
      s.h[i] = big[i] * 0.4 + small[i] * 0.28 + l.out[i] * 0.045 * smooth(0, 0.05, l.join[i]) + a[i] * 0.1 - hole * 0.022 - join * 0.07 - groove * 0.025 + s.grain[i] * 0.003;
      s.over(i, join * 0.6, [104, 96, 81]), s.over(i, hole * 0.3, [146, 137, 118]), s.over(i, groove * 0.2, [138, 130, 114]);
    }
    joints(s, [[1, 0, 0.12], [2, 1, 0.55]], [wx, wy], { wander: 0.35, wide: 0.026, deep: 0.07, color: rgb('#5e5646'), dark: 0.75 });
    streaks(s, [132, 128, 116], 0.55), lichens(s, 'lichen', 0.42, [0.04, 0.14], row('#9a998b', '#dedbcc', '#cdb473'), 0.45);
    s.hollow = [0.05, 0.25];
  },
  sandstone: (s) => sandstone(s, { tones: row('#8c5a35', '#ab7145', '#c08655', '#d6a574'), pale: [226, 190, 142], dark: [104, 66, 42], stain: [120, 84, 60], much: 0.3 }),
  redrock: (s) => sandstone(s, { tones: row('#7a3820', '#97482a', '#ae5a36', '#c97b52'), pale: [216, 150, 108], dark: [84, 38, 26], stain: [70, 38, 32], much: 0.75 }),
  basalt(s) {
    const wx = s.noise('wx', 0.5, 3), wy = s.noise('wy', 0.5, 3), a = s.noise('swell', 1.1, 5, 0.55), big = s.flakes('column', 0.72, { tall: 1.25, tip: 0.55, cup: -0.35, bend: [wx, wy, 0.1] }), small = s.flakes('part', 0.36, { tall: 0.44, tip: 0.8, cup: -0.35, bend: [wy, wx, 0.05] }), chip = s.flakes('chip', 0.13, { tip: 0.7, cup: 0.4, bend: [wy, wx, 0.05] }), where = s.noise('where', 1.2, 2);
    s.wash((i) => 0.5 + a[i] * 0.4 + small[i] * 1.2 + chip[i] * 1.5 + s.grain[i] * 0.07, row('#353231', '#4a4745', '#5e5b57', '#78746d'));
    for (let i = 0; i < s.count; i++) s.h[i] = big[i] * 0.6 + small[i] * 0.62 + chip[i] * 0.45 * smooth(-0.25, 0.3, where[i]) + a[i] * 0.035 + s.grain[i] * 0.0025;
    // it shrank as it cooled, and parted upright
    joints(s, [[3, 0, 0.1], [3, 0, 0.44], [4, 1, 0.7], [0, 2, 0.3], [1, 3, 0.8]], [wx, wy], { wander: 0.16, wide: 0.018, deep: 0.05, color: rgb('#1f1d1c'), dark: 0.8 });
    // the bubbles there were in it
    s.scatter('bubble', 0.07, (x, y, r) => {
      const q = r.range(0.006, 0.017);
      if (a[s.pixel(x, y)] > 0) s.spot(x, y, q * 1.4, (i, dx, dy) => {
        const f = clamp((q - Math.sqrt(dx * dx + dy * dy)) / s.px + 0.5) * 0.8;
        s.over(i, f * 0.7, [30, 28, 27]), (s.h[i] -= f * q * 0.7);
      });
    });
    lichens(s, 'lichen', 0.42, [0.03, 0.13], row('#85877a', '#6d6f5e', '#a59a5c', '#9a9a90'), 0.5);
    s.hollow = [0.04, 0.2];
  },
  slate(s) {
    // sheets that split away along their grain and leave ragged ends
    const wx = s.noise('wx', 0.4, 4, 0.6), wy = s.noise('wy', 0.9, 3), a = s.noise('swell', 1.4, 4), g = s.noise('grain', 0.6, 3, 0.7, 0.035), big = blocks(s, 'sheet', 1.7, { tall: 0.42, tip: 0.05, step: 0.075, bend: [wx, wy, 0.16] }), thin = blocks(s, 'flake', 0.8, { tall: 0.13, tip: 0.05, step: 0.02, bend: [wx, wy, 0.11] });
    s.wash((i) => 0.48 + a[i] * 0.3 + g[i] * 0.28 + big.tone[big.cells.id[i]] * 0.13 + thin.tone[thin.cells.id[i]] * 0.1, row('#363b42', '#4a5057', '#5e656c', '#7d848a'));
    for (let i = 0; i < s.count; i++) {
      const e = smooth(0.022, 0.003, big.cells.edge[i]), f = smooth(0.012, 0.002, thin.cells.edge[i]);
      s.h[i] = big.plane[i] + thin.plane[i] + g[i] * 0.007 + a[i] * 0.05 - e * 0.03 - f * 0.01;
      s.over(i, e * 0.75, [34, 37, 42]), s.over(i, f * 0.45, [40, 44, 50]), s.over(i, smooth(0.25, 0.7, wy[i] + g[i] * 0.3) * 0.38, [128, 98, 70]);
    }
    cracks(s, 'quartz', { many: 3, long: 2.2, wide: 0.035, deep: -0.004, color: rgb('#c9ccca'), stray: 0.3, turn: 0.5, dark: 0.7 }), lichens(s, 'lichen', 0.5, [0.03, 0.12], row('#8f9487', '#a8a68c'), 0.45);
    s.hollow = [0.035, 0.16];
  },
  chalk(s) {
    const wx = s.noise('wx', 0.5, 3), wy = s.noise('wy', 0.5, 3), a = s.noise('swell', 1.5, 5, 0.55), wave = s.noise('wave', 2.4, 2), l = beds(s, 'bed', [0.9, 1.9], (i) => wave[i] * 0.2), big = s.flakes('block', 0.95, { tall: 0.7, tip: 0.5, cup: -0.3, bend: [wx, wy, 0.2] }), small = s.flakes('flake', 0.26, { tip: 0.55, cup: 0.45, bend: [wy, wx, 0.1] });
    s.wash((i) => 0.58 + a[i] * 0.45 + small[i] * 0.8 + l.tone[i] * 0.05, row('#c2bca8', '#d6d1c1', '#e6e3d8', '#f4f2ea'));
    for (let i = 0; i < s.count; i++) s.h[i] = big[i] * 0.4 + small[i] * 0.36 + a[i] * 0.08 + s.grain[i] * 0.002;
    joints(s, [[1, 0, 0.3], [2, 1, 0.6], [1, 2, 0.1]], [wx, wy], { wander: 0.4, wide: 0.014, deep: 0.03, color: rgb('#948c78'), dark: 0.55 });
    // flints, in rows along the beds
    s.scatter('flint', 0.17, (x, y, r) => {
      const i = s.pixel(x, y);
      if (l.join[i] < 0.06 && r() < 0.42) {
        const q = r.range(0.018, 0.06), t = r.range(-0.3, 0.3);
        s.chip({ x, y, r: q * 1.25, long: r.range(1.1, 1.9), turn: t, sides: 8, lift: s.h[i] - 0.01, high: q * 0.5, color: [222, 218, 206], speck: 0.05 }, r), s.chip({ x, y, r: q * 0.85, long: r.range(1.1, 1.6), turn: t, sides: 7, worn: false, lift: s.h[i] - 0.004, high: q * 0.35, color: near(r, row('#4a4b4d', '#5c5b58', '#3d3f43'), 0.1), speck: 0.06 }, r);
      }
    });
    streaks(s, [184, 176, 150], 0.5);
    s.hollow = [0.04, 0.22];
  },
  lava(s) {
    const { n, metres } = s, wx = s.noise('wx', 0.8, 3), a = s.noise('swell', 1.1, 4), fine = s.noise('skin', 0.06, 3, 0.7), pull = s.noise('pull', 2.4, 2, 0.4), torn = s.noise('torn', 0.9, 3), red = s.noise('red', 1.2, 3), lines = Math.round(metres / 0.17), g = s.grain;
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      // a skin that hardened first and was dragged into ropes by what still ran beneath
      const f = ((j + 0.5) / n) * lines + pull[i] * 15 + wx[i] * 1.4, w = Math.abs(f - Math.floor(f) - 0.5) * 2, rope = Math.sqrt(Math.max(0, 1 - w * w)), some = smooth(0.42, -0.2, torn[i]);
      s.h[i] = rope * 0.05 * some + a[i] * 0.17 + fine[i] * (0.004 + 0.012 * (1 - some)) + g[i] * 0.0015;
      s.over(i, 1, mix([30, 27, 26], mix([66, 60, 57], [98, 74, 62], smooth(0.05, 0.55, red[i])), clamp(0.22 + rope * 0.32 * some + (1 - some) * 0.2 + a[i] * 0.4 + fine[i] * 0.45 + g[i] * 0.1))), (s.k[i] = 0.78 - 0.24 * rope * some + fine[i] * 0.2);
    }
    // plates of it that broke, with gas holes at the edges
    joints(s, [[1, 1, 0.3], [2, -1, 0.75], [1, -2, 0.1]], [wx, a], { wander: 0.9, wide: 0.05, deep: 0.1, color: rgb('#0f0d0d'), dark: 0.9 }), cracks(s, 'crack', { many: 12, long: 0.8, wide: 0.022, deep: 0.03, color: rgb('#0e0c0c'), stray: 0.7 });
    s.scatter('hole', 0.09, (x, y, r) => {
      const q = r.range(0.008, 0.026);
      if (torn[s.pixel(x, y)] > 0.12) s.spot(x, y, q * 1.4, (i, dx, dy) => {
        const f = clamp((q - Math.sqrt(dx * dx + dy * dy)) / s.px + 0.5);
        s.over(i, f * 0.7, [14, 12, 12]), (s.h[i] -= f * q * 0.7);
      });
    });
    s.hollow = [0.03, 0.16];
  },
  chitin(s) {
    // plates that grew one from beneath the other, each with its rings of growth
    const { n, px, metres } = s, lines = 2 * Math.max(2, Math.round(metres / 1)), many = Math.max(3, Math.round(metres / 0.92)), tall = metres / lines, wide = metres / many, wx = s.noise('wx', 1.2, 2), wy = s.noise('wy', 1.2, 2), a = s.noise('swell', 0.8, 3), fine = s.noise('fine', 0.05, 2), r = s.rng('plate'), tone = Float32Array.from({ length: lines * many * 2 }, () => r.range(-1, 1));
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      const x = (p + 0.5) * px + wx[i] * 0.42, y = (j + 0.5) * px + wy[i] * 0.42;
      // of the plates that reach here, that of the highest row lies on top: its free edge hangs over the next
      let f = 1, who = 0;
      const deep = 2.25 * tall;
      for (let l = Math.floor((y + deep) / tall); l * tall >= y; l--) {
        const u = x / wide + (((l % 2) + 2) % 2) * 0.5, m = Math.floor(u), du = (u - m - 0.5) * 1.72, dv = (l * tall - y) / deep, d = Math.sqrt(du * du + dv * dv);
        if (d < 1) {
          (f = d), (who = (((l % lines) + lines) % lines) * many + (((m % many) + many) % many));
          break;
        }
      }
      const g = f * 7 + a[i] * 0.8, w = g - Math.floor(g), rim = smooth(0.9, 0.985, f), ring = smooth(0, 0.25, w) * smooth(1, 0.6, w);
      s.h[i] = 0.1 * f * f + ring * 0.008 + fine[i] * 0.002 - rim * rim * 0.025;
      s.over(i, 1, lit(mix(mix([40, 34, 54], [74, 60, 88], clamp(0.35 + f * 0.6 + a[i] * 0.3 + tone[who] * 0.12)), [70, 104, 112], smooth(0.35, 0.8, f + a[i] * 0.4) * 0.4), 0.86 + ring * 0.2));
      s.over(i, rim * 0.55, [150, 128, 146]), (s.k[i] = 0.4 + 0.18 * (1 - ring) + 0.2 * rim);
    }
    s.hollow = [0.05, 0.2];
  },

  // ---- what is frozen
  snow(s) {
    const a = s.noise('swell', 1.6, 3, 0.4), w = s.noise('wind', 0.6, 3, 0.45, 0.3), d = s.noise('fine', 0.04, 2), g = s.grain;
    s.raise((i) => a[i] * 0.07 + smooth(-0.35, 0.65, w[i]) * 0.02 + d[i] * 0.0012 + g[i] * 0.0006);
    s.wash((i) => 0.6 + a[i] * 0.2 + w[i] * 0.14 + d[i] * 0.05 + g[i] * 0.07, row('#cbd9ea', '#e0e9f4', '#f1f5fa', '#fdfeff'));
    // flakes that lie so that they catch the sun
    for (let i = 0; i < s.count; i++) if (g[i] > 1.1) (s.k[i] = 0.12), s.over(i, 0.8, [255, 255, 255]);
    s.hollow = [0.06, 0.2], s.bake = 0.2;
  },
  firn(s) {
    const wx = s.noise('wx', 0.35, 3), wy = s.noise('wy', 0.35, 3), cup = s.flakes('cup', 0.4, { tall: 0.3, tip: 0.18, cup: 0.6, bend: [wx, wy, 0.1] }), a = s.noise('swell', 1.2, 4), d = s.noise('fine', 0.045, 3, 0.7), g = s.grain;
    for (let i = 0; i < s.count; i++) {
      // the sun melts it into cups, and what dirt there was gathers on the edges between
      const up = clamp(0.35 + cup[i] * 7);
      s.h[i] = cup[i] * 0.62 + a[i] * 0.05 + d[i] * 0.005 + g[i] * 0.0012;
      s.over(i, 1, mix([190, 208, 226], [248, 251, 253], clamp(0.5 + up * 0.3 + a[i] * 0.3 + d[i] * 0.25 + g[i] * 0.06))), s.over(i, smooth(0.55, 1, up) * smooth(-0.1, 0.5, wx[i]) * 0.28, [156, 152, 146]);
      s.k[i] = 0.4 + 0.25 * up;
    }
    s.hollow = [0.04, 0.12], s.bake = 0.25;
  },
  glacier(s) {
    const wx = s.noise('wx', 1.2, 3), wy = s.noise('wy', 1.6, 3), a = s.noise('swell', 1.4, 4), d = s.noise('fine', 0.07, 3, 0.65), l = beds(s, 'band', [0.05, 0.34], (i) => wy[i] * 0.6 + wx[i] * 0.12), big = s.flakes('face', 1.6, { tall: 1.1, tip: 0.5, cup: 0.35, bend: [wx, wy, 0.3] }), small = s.flakes('scallop', 0.3, { tall: 0.22, tip: 0.25, cup: 0.5, bend: [wy, wx, 0.1] }), milk = s.noise('milk', 0.45, 4, 0.55);
    for (let i = 0; i < s.count; i++) {
      // clear ice is blue and what is full of bubbles white; they lie in bands as the snow of each year did
      const white = clamp(0.5 + l.tone[i] * 0.3 * smooth(0, 0.03, l.join[i]) + milk[i] * 0.42 + d[i] * 0.16 + small[i] * 0.9 + big[i] * 0.25);
      s.over(i, 1, white < 0.5 ? mix([92, 154, 186], [164, 203, 219], white * 2) : mix([164, 203, 219], [232, 243, 247], white * 2 - 1));
      s.h[i] = big[i] * 0.5 + small[i] * 0.3 + a[i] * 0.1 + d[i] * 0.005, (s.k[i] = 0.12 + 0.35 * white);
    }
    // deep splits, that show how blue it is within, and white ones that have closed again
    joints(s, [[1, 2, 0.2], [0, 1, 0.7], [2, -1, 0.5], [1, 3, 0.65], [3, -1, 0.1]], [wx, wy], { wander: 0.35, wide: 0.02, deep: 0.08, color: rgb('#3a86b0'), dark: 0.75 });
    cracks(s, 'crack', { many: 16, long: 1.5, wide: 0.016, deep: 0.004, color: rgb('#eef7fa'), stray: 0.3, dark: 0.8 });
    s.scatter('grit', 0.2, (x, y, r) => {
      const i = s.pixel(x, y), q = r.range(0.006, 0.018);
      if (l.tone[i] > 0.5) s.chip({ x, y, r: q, long: 1.3, turn: r() * TAU, sides: 5, worn: false, lift: s.h[i], high: q * 0.5, color: near(r, row('#7a8082', '#8a8880', '#666b6f'), 0.1), speck: 0.05 }, r);
    });
    s.hollow = [0.06, 0.3], s.bake = 0.3;
  },
  ice(s) {
    const a = s.noise('deep', 1.4, 4, 0.55), dust = s.noise('dust', 0.9, 5, 0.6), wind = s.noise('wind', 0.7, 3, 0.5, 0.16), g = s.grain, r = s.rng('crack');
    s.wash((i) => 0.5 + a[i] * 0.7, row('#4a7f97', '#6f9fb3', '#8db8c8', '#abcfd9'));
    for (let i = 0; i < s.count; i++) s.k[i] = 0.08;
    // cracks go down slantwise: a bright line, and a pale sheet fading away to one side of it
    for (let q = 0; q < 15; q++) {
      let x = r() * s.metres, y = r() * s.metres, t = r() * TAU;
      const parts = r.int(3, 7), side = r() < 0.5 ? 1 : -1, sheet = r.range(0.05, 0.24), bright = r.range(0.5, 1);
      for (let p = 0; p < parts; p++, t += r.range(-0.35, 0.35)) {
        const long = r.range(0.25, 0.75), dx = COS(t) * long, dy = SIN(t) * long;
        s.trace(x - dy / long * side * sheet * 0.5, y + dx / long * side * sheet * 0.5, dx, dy, 0, sheet, sheet, (i, c, across) => {
          const f = clamp(0.5 - across * 0.5 * side * (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : -Math.sign(dy)));
          s.over(i, c * f * f * 0.34 * bright, [214, 234, 240]);
        });
        s.trace(x, y, dx, dy, 0, 0.013, 0.01, (i, c) => (s.over(i, c * 0.85 * bright, [242, 250, 252]), (s.h[i] -= c * 0.0014)));
        (x += dx), (y += dy);
      }
    }
    // bubbles that froze on their way up
    s.scatter('bubble', 0.26, (x, y, q) => {
      if (a[s.pixel(x, y)] > -0.15) return;
      for (let w = 0, m = q.int(1, 5); w < m; w++) {
        const z = q.range(0.01, 0.042), bx = x + q.range(-0.1, 0.1), by = y + q.range(-0.1, 0.1);
        s.spot(bx, by, z, (i, dx, dy) => {
          const f = Math.sqrt(dx * dx + dy * dy) / z;
          s.over(i, clamp(((1 - f) * z) / s.px + 0.4) * (0.25 + 0.5 * f * f), [226, 240, 244]);
        });
      }
    });
    // a dusting of snow, blown into tails
    for (let i = 0; i < s.count; i++) {
      const f = smooth(0.1, 0.45, dust[i] * 0.85 + wind[i] * 0.4 + g[i] * 0.05);
      s.over(i, f * 0.88, [238, 244, 249]), (s.k[i] = lerp(s.k[i], 0.7, f)), (s.h[i] += f * 0.008 + g[i] * 0.0003 * f);
    }
    s.hollow = [0.05, 0.2], s.bake = 0.15;
  },
};
/** Beds of sand turned to stone: each with its own colour and its own fine slanting lines, worn back where it is soft. */
function sandstone(s: Sheet, o: { tones: readonly Rgb[]; pale: Rgb; dark: Rgb; stain: Rgb; much: number }): void {
  const wave = s.noise('wave', 2.6, 3), rag = s.noise('rag', 0.35, 4, 0.6), a = s.noise('swell', 1.1, 4), g = s.grain, l = beds(s, 'bed', [0.16, 0.95], (i) => wave[i] * 0.24 + rag[i] * 0.035), wx = s.noise('wx', 0.6, 3), wy = s.noise('wy', 0.6, 3), big = s.flakes('block', 1.3, { tall: 0.7, tip: 0.45, cup: -0.35, bend: [wx, wy, 0.22] }), small = s.flakes('flake', 0.4, { tall: 0.2, tip: 0.35, cup: 0.35, bend: [wy, wx, 0.1] }), { n, metres } = s, fine = s.noise('fine', 0.9, 3, 0.6, 0.06), open = s.noise('gape', 0.9, 2), lines = Math.round(metres * 18), lean = Math.round(metres * 5);
  for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
    const w = l.which[i], slant = w % 3 === 1 ? 1 : w % 3 === 2 ? -1 : 0, v = (lines * (j + 0.5) + slant * lean * (p + 0.5)) / n + wave[i] * 2 + rag[i] * 0.8, line = v - Math.floor(v), thin = smooth(0, 0.35, line) * smooth(1, 0.65, line);
    // some joins gape and some are no more than a change of colour
    const gape = smooth(-0.25, 0.3, open[i] + ((w * 7) % 5) * 0.16 - 0.3), join = smooth(0.012 + 0.04 * gape, 0.004, l.join[i]) * (0.25 + 0.75 * gape);
    const t = clamp(0.48 + l.tone[i] * 0.26 + a[i] * 0.25 + (thin - 0.5) * 0.12 + fine[i] * 0.2 + small[i] * 0.5 + g[i] * 0.05) * (o.tones.length - 1), e = Math.min(o.tones.length - 2, Math.floor(t));
    s.over(i, 1, mix(o.tones[e], o.tones[e + 1], t - e)), s.over(i, smooth(0.7, 1, l.tone[i]) * 0.28, o.pale), s.over(i, join * 0.55, o.dark);
    s.h[i] = l.out[i] * 0.07 + big[i] * 0.34 + small[i] * 0.24 + a[i] * 0.05 + thin * 0.006 + fine[i] * 0.012 + g[i] * 0.0022 - join * 0.075;
  }
  joints(s, [[1, 0, 0.35], [2, 0, 0.8]], [wx, rag], { wander: 0.3, wide: 0.024, deep: 0.08, color: o.dark, dark: 0.75 });
  // holes that wind and salt have hollowed
  s.scatter('hollow', 0.34, (x, y, r) => {
    if (l.out[s.pixel(x, y)] > -0.1 || a[s.pixel(x, y)] < 0) return;
    const q = r.range(0.03, 0.1);
    s.spot(x, y, q * 1.8, (i, dx, dy) => {
      const f = Math.sqrt((dx * dx) / 2.2 + dy * dy) / q + rag[i] * 0.5, d = clamp(1 - f * f);
      (s.h[i] -= d * q * 0.6), s.over(i, d * 0.4, o.dark);
    });
  });
  streaks(s, o.stain, o.much, 0.4), (s.hollow = [0.05, 0.28]);
}
