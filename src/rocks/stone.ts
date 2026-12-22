// What each kind of stone does when weather has it: how its joints run and how far apart they are, how its beds wear, how
// round it goes, how it pits. A form says where there is stone (`forms.ts`); this says how it is broken, and never by more
// than the form allows, so that a rock takes up the same room whatever it is of.
import type { P3 } from '../geom';
import { cos, sin, smax } from '../maths';
import { lump, thrown } from './field';

export interface Nature {
  /** How it breaks: in blocks between joints; in six-sided columns; along no plane of its own. */
  breaks: 'blocks' | 'columns' | 'none';
  /** How far apart its joints are beside the form's own block: upright ones along a face, and those between its beds. */
  apart: [number, number];
  /** How its beds lie from level, radians. */
  dip: number;
  /** How far one block stands back from the next, and how open the joints are, beside the block. */
  bite: number;
  gap: number;
  /** How round its edges go: 0 as broken, 1 as a pebble. */
  wear: number;
  /** How much more its soft beds wear than its hard ones, 0 to 1. */
  beds: number;
  /** Swells and flat chips on its faces, and holes in them, 0 to 1 each. */
  lumps: number;
  chips: number;
  pits: number;
  /** How much lighter and darker its beds are by turns. */
  stripes: number;
}
const n = (breaks: Nature['breaks'], apart: Nature['apart'], dip: number, bite: number, gap: number, wear: number, beds: number, lumps: number, chips: number, pits: number, stripes: number): Nature => ({ breaks, apart, dip, bite, gap, wear, beds, lumps, chips, pits, stripes });
const NATURES: Record<string, Nature> = {
  granite: n('blocks', [1.1, 1.05], 0.06, 1, 0.035, 0.6, 0, 0.6, 0.6, 0, 0),
  limestone: n('blocks', [1.3, 0.5], 0.07, 1, 0.035, 0.3, 0.55, 0.4, 0.7, 0.5, 0.07),
  sandstone: n('blocks', [2.3, 0.46], 0.05, 0.8, 0.02, 0.5, 1, 0.5, 0.3, 0.1, 0.16),
  slate: n('blocks', [1.6, 0.2], 1.05, 1.1, 0.02, 0.08, 0, 0.1, 0.8, 0, 0.07),
  basalt: n('columns', [0.4, 1.4], 0, 1, 0.03, 0.18, 0, 0.15, 0.5, 0, 0),
  chalk: n('blocks', [1.2, 0.6], 0.03, 0.8, 0.02, 0.42, 0.4, 0.4, 0.8, 0.1, 0.05),
  lava: n('blocks', [0.8, 0.7], 0.1, 1.3, 0.04, 0.25, 0, 0.8, 1, 1, 0),
  ice: n('blocks', [1.4, 1.5], 0.12, 0.9, 0.02, 0.22, 0.1, 0.5, 0.45, 0, 0.04),
  snow: n('none', [1, 1], 0, 0, 0, 1, 0, 0, 0, 0, 0),
  coral: n('none', [1, 1], 0, 0, 0, 0.4, 0, 0.9, 0.5, 1, 0),
};
const LIKE: Record<string, string> = { redrock: 'sandstone', scree: 'granite', glacier: 'ice', firn: 'snow', salt: 'chalk', reef: 'coral', regolith: 'granite', rust: 'granite', ash: 'lava', blacksand: 'lava', chitin: 'basalt', mycelium: 'coral', dune: 'sandstone', sand: 'sandstone' };
/** The nature of a surface: of its own, of what it is like, or granite's. */
export const natureOf = (stone: string): Nature => NATURES[stone] ?? NATURES[LIKE[stone]] ?? NATURES.granite;

/** One side of a stone as its joints see it: which way along it runs level, and whether its beds come out in it or lie flat along it. */
export interface Side {
  salt: number;
  along: [number, number];
  beds: boolean;
}
export interface Joints {
  /** Says which place is spoken of. */
  at(x: number, y: number, z: number): void;
  /**
   * How far that place is from the skin of a side which, whole, would be `s` metres off: the side is parted in blocks, each set back
   * by a throw of its own, some with a crack between them. `t` is how far along the side the place is; `share` how much of all
   * that there is, 0 to 1: where stone is thin, little of it, or it would come apart.
   */
  broken(s: number, side: Side, t: number, share: number): number;
  sideOf(salt: number, n: P3): Side;
  /** Which bed a place is in, as a number of its own from -1 to 1. */
  bed(x: number, y: number, z: number): number;
}
const LINES = 256;
/**
 * The joints of a stone whose blocks are about `unit` metres. `turn` is which way its beds dip; `bite` the most metres
 * anything is set back; `round` rounds the blocks' edges; what is under a `cell` or so is left out, as no skin of that grain could show it.
 */
export function jointsOf(k: Nature, unit: number, turn: number, seed: number, bite: number, round: number, cell: number, open: number): Joints {
  const least = cell * 5, at = Math.max(k.apart[0] * unit, least), av = Math.max(k.apart[1] * unit, least), gap = k.gap * unit * open, far = bite + Math.max(gap, cell), deep = Math.max(gap * 1.5, Math.min(bite, Math.max(bite * 0.5, cell))), A = seed & 15, B = (seed >>> 5) & 15, ox = (seed & 1023) * 0.37, oz = ((seed >>> 10) & 1023) * 0.41;
  const up: P3 = [-sin(k.dip) * cos(turn), cos(k.dip), -sin(k.dip) * sin(turn)], columns = k.breaks === 'columns';
  // joints lie unevenly, each a little off its whole number; most of them are shut, and only a few gape
  const lines = (set: number): { at: Float64Array; gape: Float64Array } => ({ at: Float64Array.from({ length: LINES }, (_, i) => i - LINES / 2 + 0.24 * thrown(i, set + A, B + (i >> 4))), gape: Float64Array.from({ length: LINES }, (_, i) => { const w = 1.7 * thrown(i, B + 7, set + A + (i >> 4)) - 0.8 + 0.45 * open; return gap * w > cell * 0.25 ? Math.max(gap * w, cell * 0.75) : 0; }) });
  const T = lines(4), V = lines(2), soft = Float64Array.from({ length: LINES }, (_, i) => Math.max(0, thrown(i, B, A + 9 + (i >> 4)) + 0.15));
  // the cell a place is in along one way, and the next one if that is near: which they are, and how far off (below 0 within)
  const which = new Int32Array(4), away = new Float64Array(4);
  const cells = (p: number, size: number, l: typeof T, o: number): number => {
    let i = Math.floor(p + LINES / 2 + 0.5) | 0;
    i = i < 1 ? 1 : i > LINES - 3 ? LINES - 3 : i;
    if (p < l.at[i]) i--;
    const lo = (p - l.at[i]) * size, hi = (l.at[i + 1] - p) * size, first = lo < hi, d = first ? lo : hi, open = l.gape[first ? i : i + 1];
    (which[o] = i), (away[o] = open - d), (which[o + 1] = first ? i - 1 : i + 1), (away[o + 1] = d + open);
    return d > far ? 1 : 2;
  };
  let warp = 0, v = 0, nv = 1;
  const setBack = (salt: number, i: number, j: number): number => {
    const a = thrown(i + salt * 3, j * 5 + A, salt + B) * 0.5 + 0.5, t = (a > 0.68 ? 0.4 + (a - 0.68) * 1.8 : 0.08 * a) * (1 - 0.4 * k.beds) + k.beds * 0.7 * soft[j];
    const back = t > 1 ? bite : t * bite;
    return back < cell * 0.35 ? 0 : back;
  };
  const lay = (x: number, y: number, z: number): void => {
    // (the warp keeps a joint from being ruled with a ruler)
    warp = 0.13 * lump(x / unit / 2.1 + ox, y / unit / 2.1, z / unit / 2.1 + oz);
    v = (x * up[0] + y * up[1] + z * up[2]) / av + warp * Math.min(1, (unit / av) * 0.4);
  };
  return {
    at: (x, y, z) => (lay(x, y, z), void (nv = cells(v, av, V, 0))),
    sideOf(salt, m) {
      const l = Math.sqrt(m[0] * m[0] + m[2] * m[2]) || 1;
      return { salt, along: [-m[2] / l, m[0] / l], beds: Math.abs(m[0] * up[0] + m[1] * up[1] + m[2] * up[2]) < 0.8 };
    },
    broken(s, side, t, share) {
      const p = t / at + warp + side.salt * 7.31, m = cells(p, at, T, 2), h = side.beds && !columns ? nv : 1;
      let best = 1e9, core = 0;
      if (columns) {
        // six-sided, so what shows of each is a flat front between two slanted sides; each is broken off at heights of its own
        const slant = Math.min(at * 0.31, bite * 0.65) / 0.26;
        for (let i = 0; i < m; i++) {
          const c = which[2 + i], a = T.at[c], b = T.at[c + 1], f = Math.abs((p - a) / (b - a) - 0.5), q = v + thrown(c, A, side.salt) * 2, j = Math.floor(q) | 0, e = s + share * ((f > 0.24 ? (f - 0.24) * slant : 0) + bite * 0.4 * Math.max(0, thrown(c + side.salt, j, B) - 0.1)), g = i && away[3] > e ? away[3] : e;
          if (g < best) best = g;
        }
        return best;
      }
      for (let b = 0; b < h; b++) for (let i = 0; i < m; i++) {
        const e = s + share * setBack(side.salt, which[2 + i], side.beds ? which[b] : 1), o = side.beds && away[b] > away[2 + i] ? away[b] : away[2 + i], g = round > 0 ? smax(e, o, round) : e > o ? e : o;
        if (g < best) best = g;
        if (b === 0 && i === 0) core = e + deep * share;
      }
      return best < core ? best : core;
    },
    bed(x, y, z) {
      if (k.breaks !== 'blocks') return 0;
      lay(x, y, z), cells(v, av, V, 0);
      return thrown(which[0], B + 2, A) * 0.7 + 0.3 * lump(x * 0.3, v * 3, z * 0.3);
    },
  };
}
