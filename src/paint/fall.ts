// What falls from the sky or drifts through the air: rain, snow, hail, dust, ash, spores and embers, and what floats in water. It fills a box that goes with the eye and wraps
// round it, so there is as much of it wherever one goes. Where each drop and flake is follows from the state alone: the same moment has the same ones in the same places.
import { inside, type P3, type V2 } from '../geom';
import { groundAt, waterAt, type Land } from '../land';
import type { Look } from '../look';
import { clamp, smooth } from '../maths';
import { hash, stream } from '../rng';
import { treesOver } from '../scatter';
import { sweptBy, type State, type Weather, type Wind } from '../sky';
import { lightOf } from '../sky/tint';

export type Drifts = Exclude<Weather['falls'], 'none'> | 'motes';
/** `down` m/s; `size` metres across; `long` seconds of its way that are seen as one streak; `sway` metres to and fro; `blown` how much of the wind takes it; `box` metres a side that it fills near by; `much` of all there are; `form` 0 a streak, 1 a flake, 2 a soft mote, 3 a spark. */
interface Way { down: number; size: number; long: number; sway: number; blown: number; box: number; much: number; form: number; hides: number }
const WAYS: Record<Drifts, Way> = {
  rain: { down: 8.2, size: 0.0042, long: 0.05, sway: 0, blown: 0.85, box: 12, much: 0.5, form: 0, hides: 0.62 },
  hail: { down: 13, size: 0.011, long: 0.006, sway: 0, blown: 0.5, box: 12, much: 0.16, form: 1, hides: 0.95 },
  snow: { down: 1.15, size: 0.027, long: 0.013, sway: 0.22, blown: 0.9, box: 9, much: 1, form: 1, hides: 0.95 },
  dust: { down: 0.12, size: 0.006, long: 0.035, sway: 0.1, blown: 1, box: 9, much: 0.4, form: 0, hides: 0.4 },
  ash: { down: 0.5, size: 0.03, long: 0, sway: 0.35, blown: 0.8, box: 10, much: 0.45, form: 1, hides: 0.95 },
  spores: { down: 0.03, size: 0.045, long: 0, sway: 0.7, blown: 0.35, box: 11, much: 0.26, form: 2, hides: 0.8 },
  embers: { down: -0.8, size: 0.026, long: 0.012, sway: 0.5, blown: 0.8, box: 12, much: 0.33, form: 3, hides: 1 },
  motes: { down: 0.02, size: 0.006, long: 0, sway: 0.12, blown: 0, box: 6, much: 0.16, form: 2, hides: 0.5 },
};
/** Every second one fills a box so many times as wide, for what falls farther off. */
const WIDER = 3.1;
/** How many there are at the most of what falls, of splashes and of sheets, and metres a side of the boxes that the last two fill. */
export const FALLING = 40000;
const SPLASHES = 1100, SHEETS = 48, SPLASH_BOX = 22, SHEET_BOX = 70;

/** `at`: what it all goes on round, the eye. `calls`: draws a frame of this machine may take. `under`: the colour of the water that the eye is in, if it is. For a camera without perspective: metres a side of a box all of its picture is within, the middle of that, and how much larger what falls is shown. */
export interface FallAsk {
  at: P3;
  calls: number;
  look: Look;
  under?: P3;
  flat?: { box: number; at: P3; large: number };
}
/**
 * What a shader is told. `near` and `far`: how far all has come in each of the two boxes, 0 to 1 of its side; `goes` the way it goes, m/s; `size`, `long` and `sway` as above; `drawn` how a look draws it: 0 soft, 1 crisp, 2 with a pen; `hides` how much of what is behind it;
 * `open` whether a roof keeps it off; `turns` and `clock` seconds, less whole times 4096 and 1024 of them.
 */
export interface Falling {
  what: Drifts;
  many: number;
  near: P3;
  far: P3;
  box: number;
  wider: number;
  goes: P3;
  size: number;
  long: number;
  sway: number;
  form: number;
  drawn: number;
  hides: number;
  open: boolean;
  turns: number;
  clock: number;
  hue: P3;
  /** What rain and hail throw up from the ground: how many, in a box how wide, how high each goes, and where in that box the eye is. */
  splash?: { many: number; wide: number; size: number; hail: boolean; at: V2; hides: number };
  /** Whole sheets of dust or driven snow that go by on the wind. */
  sheets?: { many: number; wide: number; far: V2; hides: number; hue: P3 };
}
const part = (v: number): number => v - Math.floor(v), three = (of: (k: number) => number): P3 => [of(0), of(1), of(2)];
/** What is in the air at a moment, or nothing. */
export function fallOf(s: State, wind: Wind, o: FallAsk): Falling | null {
  const { weather: w, time } = s, { look, flat } = o, what: Drifts | null = o.under ? 'motes' : w.falls !== 'none' && w.hard > 0.01 ? w.falls : null;
  if (!what) return null;
  const g = WAYS[what], crisp = look.water === 'toon', painted = look.water === 'painted', pen = look.surface === 'ink' && look.line > 0, snow = what === 'snow', hail = what === 'hail', dust = what === 'dust', hard = o.under ? 0.7 : w.hard;
  // (snow that is driven is seen as streaks, and goes by in sheets)
  const driven = smooth(7, 16, wind.speed), [swept, gust] = sweptBy(wind), blows = wind.speed * gust * g.blown, [toX, toZ] = wind.to;
  const gone: P3 = [(wind.drift[0] + toX * swept) * g.blown, -g.down * time, (wind.drift[1] + toZ * swept) * g.blown], goes: P3 = [toX * blows, -g.down, toZ * blows];
  const strong = Math.min(1, o.calls / 2600 + 0.06), size = crisp ? (dust ? 1.6 : 2.6) : painted ? 1.9 : 1, few = crisp ? 0.34 : painted ? 0.6 : 1, large = flat ? flat.large : 1;
  const box = flat ? flat.box : g.box * (0.75 + 0.25 * strong), wider = flat ? 1 : WIDER, at = flat ? flat.at : o.at, come = (side: number): P3 => three((k) => part((gone[k] - at[k]) / side));
  const haze: P3 = w.haze ? lightOf(w.haze) : [1, 1, 1], u = o.under;
  const f: Falling = {
    what, many: Math.max(1, Math.round(FALLING * strong * g.much * few * (0.12 + 0.88 * hard))), near: come(box), far: come(box * wider), box, wider, goes,
    size: g.size * size * large * (snow ? 0.75 + 0.5 * hard : 1), long: g.long * large * (snow ? driven : 1) * (crisp ? 1.7 : 1), sway: g.sway, form: g.form, drawn: pen && !dust ? 2 : crisp ? 1 : 0, hides: crisp && !dust ? 0.9 : g.hides, open: !u, turns: time - Math.floor(time / 4096) * 4096, clock: time - Math.floor(time / 1024) * 1024,
    hue: dust ? haze : what === 'ash' ? [0.5, 0.48, 0.46] : what === 'spores' ? [0.55 + haze[0], 0.85 + haze[1], 0.4 + haze[2]] : u ? three((k) => u[k] * 2.2 + 0.05) : snow ? [1.5, 1.54, 1.6] : [0.95, 0.98, 1],
  };
  if (what === 'rain' || hail) {
    const wide = flat ? box : SPLASH_BOX;
    f.splash = { many: Math.max(1, Math.round(SPLASHES * strong * few * hard)), wide, size: (hail ? 0.26 : crisp ? 0.16 : 0.075) * large, hail, at: [part(o.at[0] / wide), part(o.at[2] / wide)], hides: crisp ? 0.9 : 0.6 };
  }
  const thick = dust ? hard : snow ? hard * driven * 1.4 : 0;
  if (thick > 0.02) {
    // (they go by more slowly than the wind, as what rolls does)
    const wide = Math.max(flat ? box : 0, SHEET_BOX), far: V2 = [part((gone[0] * 0.55 - o.at[0]) / wide), part((gone[2] * 0.55 - o.at[2]) / wide)];
    f.sheets = { many: Math.max(1, Math.round(SHEETS * (0.25 + 0.75 * strong) * (crisp ? 0.4 : 1))), wide, far, hides: (crisp ? 0.5 : 0.42) * thick, hue: dust ? [0.84, 0.78, 0.7] : [1.12, 1.13, 1.15] };
  }
  return f;
}
/** Where each of so many is in its box, 0 to 1 along x, y and z, and a number of its own: four numbers each. */
export function fallSeeds(seed: number, many: number): Float32Array {
  const r = stream(hash(seed, 'weather'), 'fall'), out = new Float32Array(many * 4);
  for (let i = 0; i < out.length; i++) out[i] = r();
  return out;
}

/** A small map of the ground near by tells each where it lands and what roof keeps it off: points a side, and metres between two (more where a picture without perspective is larger). */
export const PATCH = 64, CELL = 0.8;
/** Where the map round a place begins: its points are the same ones wherever the eye is. */
export const patchFrom = (x: number, z: number, cell: number): V2 => [Math.round(x / cell / 4) * 4 * cell - (PATCH * cell) / 2, Math.round(z / cell / 4) * 4 * cell - (PATCH * cell) / 2];
/**
 * Rows `from` to `to` of such a map, four numbers a point: the ground or the water that is highest there, how high a roof over it is, whether it is water, and how high the trees over it are with how shut they stand as what is over a whole number.
 * (How the trees stand is asked for at every fourth point each way: it is dear, and a wood goes on.)
 */
export function patchOf(land: Land, [x0, z0]: V2, cell: number, from: number, to: number, out: Float32Array): void {
  const side = PATCH * cell, roofs = land.laid.flatMap(({ work: w, box: b }) => (w.kind === 'cover' && b[0] < x0 + side && b[2] > x0 && b[1] < z0 + side && b[3] > z0 ? [w] : [])), woods = new Float64Array(PATCH / 4);
  for (let j = from; j < to; j++) {
    const z = z0 + (j + 0.5) * cell;
    if (j === from || !(j & 3)) for (let i = 0; i < woods.length; i++) {
      const [shut, high] = treesOver(land, x0 + (i * 4 + 2) * cell, z0 + ((j & ~3) + 2) * cell);
      woods[i] = shut > 0.05 ? Math.floor(high) + clamp(shut, 0, 0.99) : 0;
    }
    for (let i = 0; i < PATCH; i++) {
      const x = x0 + (i + 0.5) * cell, water = waterAt(land, x, z), y = Math.max(groundAt(land, x, z), water ? water.level : -1e4), k = (j * PATCH + i) * 4;
      let roof = -1e4;
      for (const r of roofs) if (r.y + r.height > Math.max(y, roof) && inside(r.outline, x, z)) roof = r.y + r.height;
      (out[k] = y), (out[k + 1] = roof), (out[k + 2] = water ? 1 : 0), (out[k + 3] = woods[i >> 2]);
    }
  }
}
