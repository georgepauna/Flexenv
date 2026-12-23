// Where to stand to see each place: from the air over its low side, and at a man's height from level ground where the most is
// before one, far and high or over water, with nothing against the face. A rule that changed moves the land from under a view,
// so they are looked for again: `npx tsx scripts/support/views.ts [seed]` writes scripts/sheets/places.json for the sheets.
import { writeFileSync } from 'node:fs';
import { groundAt, plan, PLACES, shape, waterAt, type Land } from '../../src';

interface Views {
  /** Over the land, looking at its middle: metres over the ground there. */
  air: { at: [number, number]; up: number };
  /** Degrees from north by the east, and upward. */
  eye: { at: [number, number]; way: number; tilt: number };
}
const TURN = Math.PI * 2, top = (l: Land, x: number, z: number): number => Math.max(groundAt(l, x, z), waterAt(l, x, z)?.level ?? -Infinity);
/** Before the greatest fall of a land, on dry level ground below it with the whole of it in sight; null where there is none worth it. */
export function beforeFall(l: Land): Views['eye'] | null {
  const falls = l.rivers.flatMap((r) => r.falls.map((f) => ({ p: r.line[f.at], tall: f.top - f.foot, wide: r.width[f.at], ...f, on: r.line[Math.min(r.line.length - 1, f.at + 6)] }))).sort((a, b) => b.tall * b.wide - a.tall * a.wide), f = falls[0];
  if (!f || f.tall < 5) return null;
  const down = Math.atan2(f.on[0] - f.p[0], -(f.on[1] - f.p[1]));
  let best = -Infinity, eye: Views['eye'] | null = null;
  for (let a = -9; a <= 9; a++) for (let r = 1.2; r < 5; r *= 1.12) {
    const far = r * (f.tall + f.wide * 0.6), t = down + a * 0.13, x = f.p[0] + Math.sin(t) * far, z = f.p[1] - Math.cos(t) * far, y = groundAt(l, x, z);
    if (Math.abs(x) > l.model.size[0] / 2 - 4 || Math.abs(z) > l.model.size[1] / 2 - 4 || (waterAt(l, x, z)?.level ?? -Infinity) > y || y > f.foot + f.tall * 0.5) continue;
    let seen = 0;
    for (const h of [0.1, 0.4, 0.7, 1]) {
      let clear = true;
      for (let q = 0.04; q < 0.94 && clear; q += 0.03) clear = y + 1.7 + (f.foot + f.tall * h - y - 1.7) * q > top(l, x + (f.p[0] - x) * q, z + (f.p[1] - z) * q);
      if (clear) seen++;
    }
    const score = seen - Math.abs(a) * 0.05 - Math.abs(r - 2.2) * 0.35 - Math.hypot(groundAt(l, x + 4, z) - groundAt(l, x - 4, z), groundAt(l, x, z + 4) - groundAt(l, x, z - 4)) * 0.2;
    if (score > best) (best = score), (eye = { at: [Math.round(x), Math.round(z)], way: Math.round(((t * 360) / TURN + 540) % 360), tilt: Math.round((Math.atan2(f.foot + f.tall * 0.55 - y - 1.7, far) * 360) / TURN) });
  }
  return eye;
}
function viewsOf(l: Land): Views {
  const [w, d] = l.model.size, S = Math.min(w, d), inside = (x: number, z: number): boolean => Math.abs(x) < w / 2 - 4 && Math.abs(z) < d / 2 - 4;
  let low: [number, number] = [0, 1], least = Infinity;
  for (let a = 0; a < 8; a++) {
    const u = Math.cos((a / 8) * TURN), v = Math.sin((a / 8) * TURN);
    let tips = 0;
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) tips += top(l, (i / 15) * w, (j / 15) * d) * (i * u + j * v);
    if (tips < least) (least = tips), (low = [u, v]);
  }
  let best = -Infinity, eye: Views['eye'] = { at: [0, 0], way: 0, tilt: 0 };
  for (let i = 1; i < 22; i++) for (let j = 1; j < 22; j++) {
    const x = (i / 22 - 0.5) * w * 0.9, z = (j / 22 - 0.5) * d * 0.9, y = groundAt(l, x, z);
    if ((waterAt(l, x, z)?.level ?? -Infinity) > y || Math.hypot(groundAt(l, x + 6, z) - groundAt(l, x - 6, z), groundAt(l, x, z + 6) - groundAt(l, x, z - 6)) > 1.4) continue;
    for (let a = 0; a < 16; a++) {
      let far = -1, water = 0, ridges = 0, face = 0;
      for (const side of [-0.3, 0, 0.3]) for (let r = 12, seen = -1, t = (a / 16) * TURN + side; r < S * 0.8; r *= 1.12) {
        const X = x + Math.sin(t) * r, Z = z - Math.cos(t) * r;
        if (!inside(X, Z)) break;
        const h = top(l, X, Z), rise = (h - y - 1.7) / r;
        if (r < 90 && rise > 0.06) face++;
        if (r > 90) far = Math.max(far, rise);
        if (rise > seen) {
          if (rise > seen + 0.01) ridges++;
          if (h > groundAt(l, X, Z)) water++;
          seen = rise;
        }
      }
      const score = Math.min(far, 0.4) * 5 + Math.min(water, 12) * 0.16 + Math.min(ridges, 9) * 0.12 - face * 0.5 + (Math.hypot(x / w, z / d) < 0.4 ? 0.3 : 0);
      if (score > best) (best = score), (eye = { at: [Math.round(x), Math.round(z)], way: a * 22.5, tilt: Math.round(Math.min(12, Math.max(-3, (Math.atan(far) * 360) / TURN / 2.6))) });
    }
  }
  return { air: { at: [Math.round(low[0] * w * 0.72), Math.round(low[1] * d * 0.72)], up: Math.round(S * 0.3 + (l.high - l.low) * 0.5) }, eye: (l.model.place === 'falls' && beforeFall(l)) || eye };
}
if (/views\.ts$/.test(process.argv[1] ?? '')) {
  const seed = Number(process.argv[2] ?? 2), of: Record<string, Views> = {};
  for (const p of PLACES) {
    const { model } = plan({ place: p.id, seed });
    of[p.id] = viewsOf(shape({ ...model, grid: { ...model.grid, cell: model.grid.cell * 4 }, beyond: 'void' }));
  }
  writeFileSync(new URL('../sheets/places.json', import.meta.url), `{\n  "seed": ${seed},\n  "views": {\n${Object.entries(of).map(([id, v]) => `    "${id}": ${JSON.stringify(v)}`).join(',\n')}\n  }\n}\n`);
}
