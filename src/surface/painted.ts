// The same grounds as a painter of scenery lays them on. The rules that draw them as they are make a small study, with
// fewer and larger things in it; that is lit from the upper left, its tones are drawn towards seven of the surface's own
// (cool in the shade, warm in the light), and it is painted over with a broad, a middling and a fine brush, each stroke
// along the edge of what it paints.
import { clamp, lerp } from '../maths';
import { luma, meanOf, mix, tonesOf, type Rgb } from './colour';
import type { Recipe } from './earth';
import { uncoloured } from './ids';
import { COS, SIN, Sheet } from './sheet';

const STUDY = 128;
/** How much larger things are than they are; what is laid out by hand (paving, furrows) keeps its size, or it would no longer be that. */
const LARGER: Record<string, number> = {
  grass: 3.2, pasture: 3.2, meadow: 2.8, drygrass: 2.8, needles: 3.2, heath: 2.4, wheat: 2.6, paddy: 1.6, gravel: 2.6, cobbles: 1.6, paving: 1, plough: 1.25, cracked: 1.5, salt: 1.4, bamboo: 1, palmbark: 1.3, birchbark: 1.5, bark: 1.5, pinebark: 1.4,
  sandstone: 1.3, redrock: 1.3, granite: 1.5, limestone: 1.5, basalt: 1.5, slate: 1.5, chalk: 1.5, chitin: 1.2, ice: 1.3, glacier: 1.4, leaf: 2.1, litter: 2.2, reef: 1.5, succulent: 1.4, deadwood: 1.3, streambed: 1.6,
};
/** How much of a thing's own colour is kept beside the seven tones: much where many colours lie together. */
const OWN: Record<string, number> = { litter: 0.75, pebbles: 0.7, reef: 0.8, lichen: 0.7, heath: 0.75, jungle: 0.65, mycelium: 0.7, seabed: 0.7, succulent: 0.75, fungus: 0.85, birchbark: 0.8, ice: 0.7, glacier: 0.6, slate: 0.5, streambed: 0.6, paving: 0.6, cobbles: 0.55 };

export function painted(id: string, recipe: Recipe, s: Sheet, rough: number): void {
  const plain = uncoloured(id), small = new Sheet(STUDY, s.metres / (LARGER[plain] ?? 1.9), s.seed, rough), tones = tonesOf(id), own = OWN[plain] ?? 0.42, mean = meanOf(id), { count: sc, m: sm } = small;
  recipe(small), small.level(0.6);
  // ---- the study: how light each place is, and of what colour
  const open = small.open(), h = small.h, light = new Float32Array(sc), r = new Float32Array(sc), g = new Float32Array(sc), b = new Float32Array(sc);
  let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < sc; i++) (mr += small.r[i] / sc), (mg += small.g[i] / sc), (mb += small.b[i] / sc);
  const kr = mean[0] / mr, kg = mean[1] / mg, kb = mean[2] / mb, y = luma(mean);
  for (let j = 0, i = 0; j < STUDY; j++) for (let p = 0; p < STUDY; p++, i++) {
    const q = 0.5 / small.px, nx = (h[j * STUDY + ((p - 1) & sm)] - h[j * STUDY + ((p + 1) & sm)]) * q, ny = (h[((j - 1) & sm) * STUDY + p] - h[((j + 1) & sm) * STUDY + p]) * q, l = 1 / Math.sqrt(1 + nx * nx + ny * ny);
    (r[i] = small.r[i] * kr), (g[i] = small.g[i] * kg), (b[i] = small.b[i] * kb);
    light[i] = ((r[i] * 0.3 + g[i] * 0.59 + b[i] * 0.11) / y - 1) * 0.55 + (((-0.5 * nx + 0.52 * ny + 0.69) * l) - 0.69) * 0.62 - (1 - open[i]) * 0.55;
  }
  let lm = 0, lv = 0;
  for (let i = 0; i < sc; i++) lm += light[i] / sc;
  for (let i = 0; i < sc; i++) lv += ((light[i] - lm) * (light[i] - lm)) / sc;
  // (every surface uses the whole row of tones, the quiet ones less of it)
  const reach = 0.235 / Math.max(0.07, Math.sqrt(lv));
  for (let i = 0; i < sc; i++) light[i] = clamp(0.5 + (light[i] - lm) * reach);
  const soft = small.blur(light, small.px * 1.2, 1), broad = small.blur(light, small.px * 4, 2), turn = small.noise('turn', small.metres / 3, 2);
  const br = small.blur(r, small.px * 3, 1), bg = small.blur(g, small.px * 3, 1), bb = small.blur(b, small.px * 3, 1);
  const toneOf = (v: number, step: boolean): Rgb => {
    const t = clamp(v) * 6, a = step ? Math.min(6, Math.floor(t + 0.5)) : t, e = Math.min(5, Math.floor(a));
    return mix(tones[e], tones[e + 1], a - e);
  };
  const colorAt = (i: number, v: number, near_: boolean, step: boolean): Rgb => {
    const c = near_ ? [r[i], g[i], b[i]] as const : [br[i], bg[i], bb[i]] as const, l = 0.62 + 0.76 * v, t = toneOf(v, step);
    return [lerp(t[0], c[0] * l, own), lerp(t[1], c[1] * l, own), lerp(t[2], c[2] * l * (1.12 - 0.18 * v), own)];
  };
  // ---- the ground coat
  const { n, metres } = s, k = STUDY / n, rnd = s.rng('brush');
  for (let j = 0, i = 0; j < n; j++) for (let p = 0; p < n; p++, i++) {
    const x = (p + 0.5) * k - 0.5, w = (j + 0.5) * k - 0.5, q = (Math.round(w) & sm) * STUDY + (Math.round(x) & sm), v = small.at(soft, x, w), t = toneOf(v, false), l = 0.62 + 0.76 * v;
    s.r[i] = lerp(t[0], small.at(br, x, w) * l, own), s.g[i] = lerp(t[1], small.at(bg, x, w) * l, own), s.b[i] = lerp(t[2], small.at(bb, x, w) * l, own), (s.h[i] = small.at(h, x, w) * 0.4), (s.k[i] = small.k[q]);
  }
  // ---- the strokes
  const bristle = new Float32Array(64), thick = metres * 0.0007;
  const coat = (many: number, long: number, wide: number, much: number, near_: boolean, field: Float32Array, from: number): void => {
    for (let w = 0; w < many; w++) {
      const u = rnd(), v = rnd(), ci = Math.floor(u * STUDY), cj = Math.floor(v * STUDY), c = cj * STUDY + ci, d = near_ ? 1 : 2, at = (di: number, dj: number) => field[((cj + dj) & sm) * STUDY + ((ci + di) & sm)];
      const gx = at(d, 0) - at(-d, 0), gy = at(0, d) - at(0, -d), slope = Math.sqrt(gx * gx + gy * gy);
      const jag = rnd(), keep = rnd(), way = turn[c] * 4 + 0.6 + (jag - 0.5) * 0.5, bend = (rnd() - 0.5) * 0.22, slack = (rnd() - 0.5) * 0.07, size = 0.75 + 0.5 * rnd(), sw = rnd();
      if (keep > from + slope * 9) continue;
      let dx = COS(way), dy = SIN(way);
      if (slope > 0.03) {
        const s1 = dx * -gy + dy * gx < 0 ? -1 : 1, f = clamp(slope * 9);
        dx = lerp(dx, (-gy / slope) * s1, f), dy = lerp(dy, (gx / slope) * s1, f);
        const l = Math.sqrt(dx * dx + dy * dy) || 1;
        (dx /= l), (dy /= l);
      }
      const color = colorAt(c, field[c] + slack, near_, true), l = long * size * metres, ww = wide * size * metres;
      for (let q = 0; q < 64; q += 4) {
        const z = rnd();
        for (let e = 0; e < 4; e++) bristle[q + e] = z;
      }
      s.trace(u * metres - (dx * l) / 2, v * metres - (dy * l) / 2, dx * l, dy * l, bend, ww, ww * (0.55 + 0.5 * sw), (i, a, across, t) => {
        const hair = bristle[Math.min(63, Math.floor((across + 1) * 32))], dry = clamp((1 - t) * 3.2 + hair * 1.7 - 0.95), f = a * much * dry * clamp(t * 9);
        s.over(i, f, color, 0.93 + hair * 0.14), (s.h[i] += f * thick * (hair - 0.4));
      });
    }
  };
  coat(300, 0.2, 0.06, 0.6, false, broad, 0.6);
  coat(1300, 0.11, 0.029, 0.75, false, soft, 0.3);
  coat(3600, 0.055, 0.0135, 0.88, true, soft, 0.1);
  s.hollow = [metres / 60], s.bake = 0, s.even = 0.5;
}
