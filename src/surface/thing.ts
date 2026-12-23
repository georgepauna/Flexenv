// What stands is made of: bark, dead wood, the skin of strange plants. Up the picture is up the trunk.
import { clamp, smooth, TAU } from '../maths';
import { lit, mix, type Rgb } from './colour';
import { fallen, near, row, type Recipe } from './earth';
import { COS, SIN, type Sheet } from './sheet';

/** Lines that run up a trunk, part and meet again: 0 in the furrow, 1 on the ridge. */
function furrows(s: Sheet, name: string, every: number, tall: number, bend: Float32Array, by: number): Float32Array {
  const a = s.noise(name, every, 1, 0.5, tall), out = new Float32Array(s.count), { n, px } = s, k = every / px;
  for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
    const q = bend[i] * by / px, v = s.at(a, p + q, j), w = s.at(a, p + q + 1, j) - s.at(a, p + q - 1, j), u = s.at(a, p + q, j + 1) - s.at(a, p + q, j - 1);
    // how far it is to where the noise is nothing, in widths of a ridge: so that a furrow is as wide wherever it runs
    out[i] = Math.min(1, Math.abs(v) / (Math.sqrt(w * w + u * u) * 0.5 * k + 0.12) * 1.6);
  }
  return out;
}
const spots = (s: Sheet, name: string, every: number, size: [number, number], colors: readonly Rgb[], much: number): void => {
  const rag = s.noise(`${name}rag`, size[1], 3, 0.6);
  s.scatter(name, every, (x, y, r) => {
    if (r() < 0.4) return;
    const q = r.range(...size), c = near(r, colors, 0.06);
    s.spot(x, y, q * 1.6, (i, dx, dy) => s.over(i, clamp((1 - Math.sqrt(dx * dx + dy * dy) / q - rag[i] * 0.8) * 4) * much * (0.8 + 0.2 * s.grain[i]), c, 1 + s.grain[i] * 0.06));
  });
};

export const THING: Record<string, Recipe> = {
  bark(s) {
    const bend = s.noise('bend', 0.2, 3), a = s.noise('swell', 0.3, 4), f1 = furrows(s, 'one', 0.075, 0.5, bend, 0.03), f2 = furrows(s, 'two', 0.04, 0.17, bend, 0.022), fibre = s.noise('fibre', 0.012, 3, 0.7, 0.1), scale = s.flakes('scale', 0.032, { tall: 0.06, tip: 0.6, cup: -0.4, bend: [bend, a, 0.02] }), g = s.grain;
    for (let i = 0; i < s.count; i++) {
      // ridges with rough scales on them, and between them furrows that part and meet
      const deep = smooth(0.34, 0.02, f1[i]), side = smooth(0.2, 0.02, f2[i]) * (1 - deep), up = 1 - deep * 0.85 - side * 0.2;
      s.h[i] = up * 0.019 + scale[i] * 0.6 * (1 - deep * 0.7) + fibre[i] * 0.0022 + a[i] * 0.004;
      s.over(i, 1, mix([46, 35, 27], mix([98, 79, 62], [146, 127, 106], clamp(0.42 + a[i] * 0.5 + fibre[i] * 0.45 + scale[i] * 26)), clamp(up * 1.02 + g[i] * 0.05)));
    }
    const moss = s.noise('moss', 0.22, 4, 0.6);
    s.tint((i) => smooth(0.12, 0.5, moss[i]) * 0.32 * (0.8 + 0.2 * g[i]), [112, 118, 72]);
    s.hollow = [0.007, 0.024], s.bake = 0.5;
  },
  pinebark(s) {
    const wx = s.noise('wx', 0.07, 3, 0.6), wy = s.noise('wy', 0.1, 3), c = s.cells('plate', 0.115, { tall: 0.25, even: 2, loose: 0.95, bend: [wx, wy, 0.03] }), a = s.noise('flake', 0.075, 3, 0.55, 0.16), b = s.noise('swell', 0.3, 3), r = s.rng('plate'), tone = Float32Array.from({ length: c.count }, () => r.range(-1, 1)), g = s.grain, fibre = s.noise('fibre', 0.014, 2, 0.6, 0.07);
    for (let i = 0; i < s.count; i++) {
      // each plate is a heap of thin flakes, and where one has gone a redder one shows
      const e = c.edge[i], in_ = clamp(e / 0.034), v = (a[i] * 0.95 + 0.5 + in_ * 0.55) * 4.5, step = Math.floor(v), f = v - step, lip = smooth(0.22, 0, f), deep = smooth(0.012, 0.002, e), t = ((((step * 5) % 7) + 7) % 7) / 6;
      s.h[i] = 0.005 + step * 0.0028 + in_ * 0.007 + f * 0.0008 + fibre[i] * 0.0007 - deep * 0.012 + g[i] * 0.0003;
      s.over(i, 1, lit(mix(mix([146, 92, 60], [122, 86, 64], t), [164, 132, 106], clamp(0.3 + b[i] * 0.6 + tone[c.id[i]] * 0.22 + fibre[i] * 0.4)), 0.84 + 0.15 * in_ + g[i] * 0.05)), s.over(i, lip * 0.42, [84, 52, 36]), s.over(i, deep * 0.88, [44, 29, 21]);
    }
    s.hollow = [0.006, 0.03], s.bake = 0.5;
  },
  birchbark(s) {
    const a = s.noise('swell', 0.3, 3), line = s.noise('line', 0.35, 3, 0.6, 0.02), fine = s.noise('fine', 0.05, 2, 0.6, 0.008), g = s.grain;
    s.wash((i) => 0.62 + a[i] * 0.4 + line[i] * 0.25 + fine[i] * 0.1 + g[i] * 0.03, row('#b0a595', '#cfc7b8', '#e2ddd1', '#f2efe7'));
    s.raise((i) => a[i] * 0.002 + line[i] * 0.0012 + fine[i] * 0.0004);
    // the pores: dashes that lie across
    s.scatter('pore', 0.036, (x, y, r) => {
      if (r() < 0.3) return;
      const long = r.range(0.008, 0.04) * (r() < 0.12 ? 2 : 1), c = near(r, row('#4c4038', '#6a5a4e', '#3a312c'), 0.1);
      s.trace(x, y, long, long * r.range(-0.03, 0.03), 0, 0.0028, 0.0022, (i, e, _, t) => {
        const f = e * Math.sqrt(4 * t * (1 - t));
        s.over(i, f * 0.8, c), (s.h[i] += f * 0.0012);
      });
    });
    // where it peels: a curl, with the tan of the under side
    s.scatter('peel', 0.2, (x, y, r) => {
      if (r() < 0.35) return;
      const long = r.range(0.05, 0.16), tall = r.range(0.006, 0.02), way = r.range(0, 60);
      s.trace(x, y, long, long * r.range(-0.05, 0.05), r.range(-0.04, 0.04), tall, tall * 0.6, (i, e, across, t) => {
        const f = e * smooth(0, 0.1, t) * smooth(1, 0.88, t) * (0.8 + 0.2 * SIN(t * 30 + way));
        s.over(i, f * smooth(1, 0.2, across + 0.3) * 0.7, [206, 168, 128]), s.over(i, f * smooth(0.4, 0.9, across) * 0.75, [92, 74, 60]), s.over(i, f * smooth(-0.4, -0.9, across) * 0.8, [248, 245, 238]), (s.h[i] += f * 0.0035 * (0.5 - across * 0.5));
      });
    });
    // black where a bough was, and where the trunk has split
    const rag = s.noise('scar', 0.02, 2);
    s.scatter('scar', 0.48, (x, y, r) => {
      if (r() < 0.45) return;
      const q = r.range(0.022, 0.055);
      s.spot(x, y, q * 2.4, (i, dx, dy) => {
        const u = Math.abs(dx) / (q * 1.7), v = dy / (q * 0.75), f = u + Math.abs(v + u * u * 0.9) + rag[i] * 0.55, d = clamp((1 - f) * 2.4);
        s.over(i, d * 0.92, lit([44, 38, 34], 1 + s.grain[i] * 0.25)), (s.h[i] += d * (0.002 + rag[i] * 0.003));
      });
    });
    s.hollow = [0.004, 0.02], s.bake = 0.3;
  },
  smoothbark(s) {
    const a = s.noise('swell', 0.4, 4), wave = s.noise('wave', 0.4, 2), line = s.noise('line', 0.3, 3, 0.6, 0.018), fine = s.noise('fine', 0.02, 3, 0.7), g = s.grain;
    s.wash((i) => 0.5 + a[i] * 0.55 + line[i] * 0.22 + fine[i] * 0.14 + g[i] * 0.04, row('#5f594f', '#777064', '#8c8578', '#a59e90'));
    s.raise((i) => a[i] * 0.005 + line[i] * 0.0016 + fine[i] * 0.0006 + smooth(0.2, 0.6, Math.abs(wave[i])) * 0.001);
    const lich = s.noise('lichen', 0.13, 4, 0.6), green = s.noise('green', 0.25, 4, 0.6);
    s.tint((i) => smooth(0.14, 0.24, lich[i]) * 0.42 * (0.85 + 0.15 * g[i]), [160, 158, 146]), s.tint((i) => smooth(0.1, 0.5, green[i]) * 0.4, [112, 120, 88]);
    // wrinkles where it was pressed, like those of an elephant's knee
    s.scatter('fold', 0.13, (x, y, r) => {
      if (r() < 0.45) return;
      const long = r.range(0.05, 0.16), k = r.range(-0.1, 0.1);
      s.trace(x, y, long, long * r.range(-0.06, 0.06), k, 0.005, 0.003, (i, e, across, t) => {
        const f = e * 4 * t * (1 - t);
        s.over(i, f * 0.42 * (1 - Math.abs(across)), [70, 64, 56]), (s.h[i] -= f * 0.0014 * (1 - Math.abs(across)));
      });
    });
    s.scatter('eye', 0.6, (x, y, r) => {
      const q = r.range(0.02, 0.04);
      s.spot(x, y, q * 2.2, (i, dx, dy) => {
        const f = Math.sqrt((dx * dx) / 2.4 + dy * dy) / q, ring = f * 4 - Math.floor(f * 4), d = smooth(1.5, 0.9, f);
        s.over(i, d * 0.45 * (ring < 0.4 ? 1 : 0.35), [72, 64, 55]), (s.h[i] += d * (0.004 * (1 - Math.abs(f - 0.8)) - (ring < 0.4 ? 0.0014 : 0)));
      });
    });
    s.hollow = [0.006, 0.03], s.bake = 0.35;
  },
  palmbark(s) {
    const { n, metres } = s, lines = Math.max(2, Math.round(metres / 0.092)), wave = s.noise('wave', 0.4, 2), rag = s.noise('rag', 0.05, 3, 0.6), fibre = s.noise('fibre', 0.008, 3, 0.75, 0.09), a = s.noise('swell', 0.3, 3), r = s.rng('ring'), tone = Float32Array.from({ length: lines }, () => r.range(-1, 1)), g = s.grain;
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      // each ring is what was left of a leaf: it stands out at its upper edge, and is torn there
      const t = ((j + 0.5) / n) * lines + wave[i] * 0.45 + rag[i] * 0.16, q = Math.floor(t), f = t - q, out = f * f * smooth(1, 0.9, f), seam = smooth(0.12, 0, f);
      s.h[i] = out * 0.013 + fibre[i] * 0.0024 + a[i] * 0.003 + g[i] * 0.0003;
      s.over(i, 1, mix(mix([88, 70, 50], [158, 138, 108], clamp(0.3 + f * 0.45 + fibre[i] * 0.6 + a[i] * 0.3 + tone[((q % lines) + lines) % lines] * 0.12)), [52, 40, 30], seam * 0.8));
    }
    s.hollow = [0.006, 0.026], s.bake = 0.5;
  },
  deadwood(s) {
    const { n } = s, bend = s.noise('bend', 0.5, 2, 0.5, 0.8), r = s.rng('knot'), sx = new Float32Array(s.count), knots = Array.from({ length: 3 }, (_, q) => ({ x: ((q + r.range(0.2, 0.8)) / 3) * s.metres, y: r() * s.metres, q: r.range(0.016, 0.034) }));
    // the grain flows round knots
    for (const k of knots) s.spot(k.x, k.y, k.q * 7, (i, dx, dy) => {
      const f = (dx * dx) / (k.q * k.q) + (dy * dy) / (k.q * k.q * 7);
      (sx[i] -= (dx / k.q) * k.q * 0.85 * (1 / (1 + f * f)));
    });
    const raw = s.noise('grain', 0.014, 3, 0.8, 0.45), wide = s.noise('wide', 0.07, 2, 0.5, 0.7), a = s.noise('swell', 0.35, 3), gr = new Float32Array(s.count), wd = new Float32Array(s.count);
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      const q = p + (sx[i] + bend[i] * 0.03) / s.px;
      (gr[i] = s.at(raw, q, j)), (wd[i] = s.at(wide, q, j));
    }
    s.wash((i) => 0.5 + gr[i] * 0.62 + wd[i] * 0.3 + a[i] * 0.25 + s.grain[i] * 0.04, row('#5a5046', '#857a6b', '#a3988a', '#beb5a7'));
    s.raise((i) => gr[i] * 0.0032 + wd[i] * 0.005 + a[i] * 0.004);
    for (const k of knots) s.spot(k.x, k.y, k.q * 2.4, (i, dx, dy) => {
      const f = Math.sqrt(dx * dx + (dy * dy) / 1.9) / k.q, ring = f * 5 + a[i] - Math.floor(f * 5 + a[i]), d = smooth(1.15, 0.8, f);
      s.over(i, d * 0.7, lit([94, 76, 60], 0.75 + ring * 0.5)), (s.h[i] += d * 0.003 - (f < 0.3 ? 0.004 : 0));
    });
    // it splits as it dries, along the grain
    s.scatter('split', 0.115, (x, y, q) => {
      if (q() < 0.35) return;
      const long = q.range(0.08, 0.42), w = q.range(0.0025, 0.008);
      s.trace(x, y, long * q.range(-0.04, 0.04), long, q.range(-0.02, 0.02), w, w * 0.4, (i, e, across, t) => {
        const f = e * Math.sqrt(4 * t * (1 - t)) * (1 - across * across * 0.4);
        s.over(i, f * 0.88, [44, 37, 31]), (s.h[i] -= f * w * 1.3);
      });
    });
    s.hollow = [0.004, 0.018], s.bake = 0.4;
  },
  bamboo(s) {
    const { n, metres } = s, line = s.noise('line', 0.012, 3, 0.6, 0.5), a = s.noise('swell', 0.25, 3), many = Math.max(1, Math.round(metres / 0.4)), g = s.grain;
    s.wash((i) => 0.5 + line[i] * 0.3 + a[i] * 0.55, row('#5f7434', '#76903e', '#8da552', '#a9b566'));
    for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
      const f = ((j + 0.5) / n) * many, d = (f - Math.round(f)) / many * metres, ring = smooth(0.013, 0.004, Math.abs(d)), under = smooth(0.0, 0.004, -d) * smooth(-0.045, -0.006, d), lip = smooth(0.0035, 0.001, Math.abs(d + 0.006));
      s.h[i] = line[i] * 0.0005 + ring * 0.0055 - lip * 0.003 + g[i] * 0.0001, s.over(i, under * 0.6, [214, 216, 186]), s.over(i, ring * 0.45, [150, 140, 88]), s.over(i, lip * 0.75, [74, 62, 38]);
      s.k[i] = 0.42 + under * 0.4;
    }
    spots(s, 'stain', 0.05, [0.002, 0.006], row('#4c4a26', '#6a5f34'), 0.55);
    s.hollow = [0.005, 0.02], s.bake = 0.3;
  },
  succulent(s) {
    const a = s.noise('swell', 0.25, 3), fine = s.noise('fine', 0.012, 2, 0.7), g = s.grain, every = s.metres / Math.max(2, Math.round(s.metres / 0.1));
    s.wash((i) => 0.5 + a[i] * 0.55 + fine[i] * 0.16 + g[i] * 0.03, row('#435e35', '#567444', '#6c8c56', '#8ca874'));
    s.raise((i) => a[i] * 0.004 + fine[i] * 0.0006);
    // cushions of thorns, set in rows that slant as they do on a pad
    const r = s.rng('thorn'), m = Math.round(s.metres / every);
    for (let j = 0; j < m * 2; j++) for (let i = 0; i < m; i++) {
      const x = (i + (j % 2) * 0.5) * every + r.range(-0.006, 0.006), y = (j * every) / 2 + r.range(-0.006, 0.006), q = 0.0085;
      s.spot(x, y, 0.036, (w, dx, dy) => {
        const f = Math.sqrt(dx * dx + dy * dy), up = smooth(0.036, 0.004, f), d = smooth(q, q * 0.4, f);
        (s.h[w] += up * 0.005), s.over(w, up * 0.18, [150, 178, 122]), s.over(w, d * 0.9, [208, 194, 156], 0.9 + g[w] * 0.12), (s.h[w] += d * 0.002);
      });
      for (let t = 0; t < 7; t++) {
        const b = (t / 7) * TAU + r(), long = r.range(0.014, 0.034);
        s.blade(x, y, COS(b) * long, SIN(b) * long, 0, 0.0021, 0.3, 0.012, 0.017, [120, 96, 66], [238, 226, 196], 0);
      }
    }
    for (let i = 0; i < s.count; i++) s.k[i] = 0.6;
    s.hollow = [0.005, 0.022], s.bake = 0.35;
  },
  fungus(s) {
    const a = s.noise('swell', 0.4, 3), streak = s.noise('streak', 0.02, 3, 0.65, 0.4), g = s.grain, rag = s.noise('rag', 0.03, 2);
    s.wash((i) => 0.5 + a[i] * 0.5 + streak[i] * 0.4 + g[i] * 0.03, row('#7a3a2a', '#984a35', '#b25f46', '#cc8460'));
    s.raise((i) => a[i] * 0.006 + streak[i] * 0.0012);
    for (let i = 0; i < s.count; i++) s.k[i] = 0.42 + streak[i] * 0.1;
    // what is left of the veil it came up in
    s.scatter('wart', 0.135, (x, y, r) => {
      if (r() < 0.22) return;
      const q = r.range(0.012, 0.034), c = near(r, row('#ead9ba', '#dcc6a2', '#f2e6cc'), 0.05);
      s.spot(x, y, q * 1.5, (i, dx, dy) => {
        const f = Math.sqrt(dx * dx + dy * dy) / q + rag[i] * 0.5, e = clamp(((1 - f) * q) / s.px + 0.5);
        if (e > 0) s.over(i, e, c, 0.82 + 0.24 * Math.sqrt(clamp(1 - f)) + g[i] * 0.05), (s.h[i] += e * (0.003 + 0.006 * Math.sqrt(clamp(1 - f)))), (s.k[i] += (0.85 - s.k[i]) * e);
      });
    });
    s.hollow = [0.006, 0.025], s.bake = 0.35;
  },
  leaf(s) {
    s.wash(() => 0, row('#1c2a12', '#1c2a12'));
    fallen(s, { every: 0.052, long: [0.06, 0.095], wide: [0.034, 0.05], forms: [0], colors: row('#4a6a2c', '#5a7c36', '#3f5c26', '#688a40', '#74934a', '#52702f'), layers: 5, curl: 0.3 });
    for (let i = 0; i < s.count; i++) s.k[i] = 0.62;
  },
  braincoral(s) {
    // one winding ridge, a fine line along its crest, and the green valley beside it
    const maze = s.noise('maze', 0.085, 2, 0.25), a = s.noise('swell', 0.4, 2), g = s.grain, comb = s.noise('comb', 0.006, 2, 0.7);
    for (let i = 0; i < s.count; i++) {
      const d = Math.abs(maze[i]), up = smooth(0.02, 0.13, d), crest = smooth(0.22, 0.3, d);
      s.h[i] = up * 0.011 - crest * 0.003 + comb[i] * up * (1 - up) * 0.006 + g[i] * 0.0003, s.k[i] = 0.6 + 0.25 * up;
      s.over(i, 1, mix(mix([74, 86, 44], [190, 148, 70], clamp(up + comb[i] * 0.35 + a[i] * 0.2)), [226, 196, 128], crest * 0.6), 1 + a[i] * 0.2 + g[i] * 0.05);
    }
    s.hollow = [0.006, 0.02], s.bake = 0.5;
  },
};
