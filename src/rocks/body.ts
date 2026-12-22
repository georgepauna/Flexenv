// The field of a rock: its bones as its stone, broken along its joints and worn, as a hand of a certain look would cut it.
import { clamp, smax, smin } from '../maths';
import { insetOf, type Bones } from './forms';
import { chip, lump, type Field } from './field';
import { jointsOf, type Nature, type Side } from './stone';

/** What a look does to stone. */
export interface Hand {
  /** How much small relief is made as shape. */
  fine: number;
  /** How much its faces swell and are broken into lesser ones. */
  wave: number;
  /** How much larger its blocks are than in life; how much of its wear shows on its edges, and how much rounder they are made. */
  bold: number;
  wear: number;
  soft: number;
}
export interface Body {
  d: Field;
  /** How many metres the field may say too much by. */
  slack: number;
  bed: Field;
}
/** `cell` is how fine the skin will be cut, metres: nothing is made that it could not show. */
export function bodyOf(b: Bones, k: Nature, h: Hand, seed: number, cell: number): Body {
  const { parts, low, melt } = b, unit = b.unit * h.bold, bite = b.bite * k.bite, n = parts.length, rounds = parts.map((p) => ((b.round + b.wear * k.wear * 0.5) * h.wear + h.soft) * p.thick);
  const j = bite > 0 && k.breaks !== 'none' && !(b.loose && k.breaks === 'columns') ? jointsOf(k, unit, b.turn, seed, bite, (0.12 * k.wear * h.wear + 0.6 * h.soft) * Math.min(unit * Math.min(...k.apart), cell * 8), cell, b.open) : null;
  const size = Math.max(b.size[0], b.size[1] * 0.5), wave = Math.max(b.unit, cell * 3), small = Math.max(Math.min(b.unit * 0.42, size * 0.15), Math.min(cell * 2.6, size * 0.2)), ox = (seed & 255) * 0.31, oy = ((seed >>> 8) & 255) * 0.31;
  const swell = h.wave * b.swell * (0.4 + k.lumps), flat = h.wave * b.swell * k.chips * 1.2, sharp = h.fine * small * k.chips * 0.12, soft = h.fine * small * k.lumps * 0.06, holes = h.fine * k.pits * Math.min(0.16 * b.unit, 0.03 * size + 0.02), loose = swell + flat + 2 * sharp + soft + holes, shell = bite + loose, deep = -1.7 * shell - 1.5 * Math.max(unit * k.gap, cell);
  // (a piece no greater than a block has no joints left in it)
  const split = parts.map((p) => !!p.faces || p.thick * 2 > unit * 0.6);
  // each side's planes one after another, and what its joints have to know of it
  const first = parts.map(() => 0), sides: Side[][] = parts.map((p, i) => [...Array(p.walls.length / 4).keys()].map((q) => j?.sideOf(i * 3 + q, [p.walls[q * 4], p.walls[q * 4 + 1], p.walls[q * 4 + 2]]) ?? { salt: 0, along: [1, 0], beds: true })), loops = parts.map((p, i) => (p.faces ?? []).map((_, q): Side => ({ salt: i * 3 + q + 5, along: [1, 0], beds: true })));
  let total = 0;
  parts.forEach((p, i) => ((first[i] = total), (total += p.walls.length / 4 + (p.faces?.length ?? 0) + p.roof.length / 4)));
  // (a level top is kept a little wider than it is said to be, for the whole is yet to be drawn to its size)
  const spare = cell * 0.5 + 0.015 * Math.max(b.size[0], b.size[2]) + 0.2 * b.inset;
  // how round a level top's edge may go without lowering what is said to be level
  const lip = parts.map((p, i) => Math.min(rounds[i], 0.3 * p.thick, Math.max(0.1, insetOf(p, b.inset) - bite - 0.5 * spare)));
  // (and what is level is rough by a hand's breadth at the most, however large the rock)
  const level = Math.min(0.4, 0.1 / (2 * sharp + soft + 1.4 * holes + 1e-9));
  // Whatever crack or pit runs in under what is said to be level is stopped by a wedge of whole stone, narrower the deeper it goes.
  const keys = b.tops.filter((t) => parts.some((p) => p.top === t.y)).map(({ outline: o, y }) => ({
    y, edges: o.flatMap((q, i) => {
      const w = o[(i + 1) % o.length], dx = w[0] - q[0], dz = w[1] - q[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
      return [dz / l, -dx / l, (dz * q[0] - dx * q[1]) / l];
    }),
  }));
  const E = new Float64Array(total), lids = new Float64Array(n), walls = new Float64Array(n), share = new Float64Array(n).fill(1), frail = 1 / (7 * (bite + Math.max(unit * k.gap, cell)));
  // the two sides a place is farthest out of, as they are met
  let out = 0, next = 0, s = 0;
  const met = (e: number, round: number): void => {
    s = out < -1e8 ? e : smax(s, e, round);
    if (e > out) (next = out), (out = e);
    else if (e > next) next = e;
  };
  const d: Field = (x, y, z) => {
    let best = 1e9;
    for (let i = 0; i < n; i++) {
      const p = parts[i], q = p.box, a = Math.max(q[0] - x, x - q[3], q[2] - z, z - q[5], y - q[4], q[1] - y);
      if (a > best + shell) {
        lids[i] = a;
        continue;
      }
      let o = first[i], s = -1e9, across = 0;
      for (let c = 0; c < p.walls.length; c += 4) {
        const e = (E[o++] = p.walls[c] * x + p.walls[c + 1] * y + p.walls[c + 2] * z - p.walls[c + 3]);
        if (e > s) s = e;
        if (e < across) across = e;
      }
      // (how thick it is here: as far as the side farthest off)
      if (p.walls.length) share[i] = across * frail < -1 ? 1 : -across * frail;
      if (p.faces) for (const f of p.faces) if ((E[o++] = f.d(x, y, z)) > s) s = E[o - 1];
      if (p.eaten) s += p.eaten(x, y, z);
      walls[i] = s;
      for (let c = 0; c < p.roof.length; c += 4) {
        const e = (E[o++] = p.roof[c] * x + p.roof[c + 1] * y + p.roof[c + 2] * z - p.roof[c + 3]);
        if (e > s) s = e;
      }
      if (y - p.top > s) s = y - p.top;
      if ((lids[i] = s) < best) best = s;
    }
    // what is not near the skin is told by the bones alone
    if (best > shell) return Math.max(best - loose, low - y);
    if (best < deep) return Math.max(best - deep * 0.95, low - y);
    const least = best + shell;
    // (broad flat pieces for stone that breaks, swells for stone that wears)
    const big = swell * lump(x / wave + ox, y / wave + oy, z / wave) + (flat ? flat * chip(x / wave * 1.3 + oy, y / wave * 1.1, z / wave * 1.3 + ox) : 0);
    (best = 1e9), j?.at(x, y, z);
    let ragged = 0, calm = 1;
    for (let i = 0; i < n; i++) {
      if (lids[i] > least) continue;
      const p = parts[i], add = big + (p.eaten ? p.eaten(x, y, z) : 0), r = rounds[i], m = walls[i] - (p.eaten ? add - big : 0) - shell - r;
      let o = first[i];
      s = out = next = -1e9;
      for (const q of sides[i]) {
        const e = E[o++];
        if (e > m) met(j && split[i] ? j.broken(e + add, q, x * q.along[0] + z * q.along[1], share[i]) : e + add, r);
      }
      for (let q = 0; q < loops[i].length; q++) {
        const e = E[o++];
        if (e > m) met(j && split[i] ? j.broken(e + add, loops[i][q], p.faces![q].along(x, y, z), 1) : e + add, r);
      }
      for (let c = 0; c < p.roof.length; c += 4) met(E[o++] + big, r);
      if (p.top < Infinity) {
        // (a roof that falls away from it as gently as a floor would, rounded, lower it a long way in)
        const wall = out, e = y - p.top + Math.min(0.05, swell) * (0.5 + 0.5 * lump(x / wave * 1.7 + oy, 0.5, z / wave * 1.7 + ox));
        met(e, p.roof.length ? Math.min(lip[i], 0.25) : lip[i]);
        if (s < best) calm = e > wall ? level : 1;
      } else if (s < best) calm = 1;
      if (s < best) ragged = clamp(1 - (out - next) / (small * 0.8));
      best = melt > 0 ? smin(best, s, melt) : s < best ? s : best;
    }
    if (best < small && best > -small) {
      // edges chip more than faces do
      if (sharp) best += calm * sharp * ((1 + ragged) * chip(x / small + ox, (y / small) * 1.13 + oy, z / small + 3.3) + 0.35 * ragged);
      if (soft) best += calm * soft * lump((x / small) * 0.8 + oy, (y / small) * 0.8, (z / small) * 0.8 + ox);
      if (holes) best += calm * holes * Math.max(0, lump((x / small) * 1.35 + 7, (y / small) * 1.6 + ox, (z / small) * 1.35 + oy) * 1.8 - 0.4);
    }
    if (best > -0.2) for (const t of keys) {
      const under = t.y - y;
      if (under < -0.3 || under > 1.5 + cell) continue;
      let e = 0.06 - under;
      for (let i = 0; i < t.edges.length; i += 3) e = Math.max(e, t.edges[i] * x + t.edges[i + 1] * z - t.edges[i + 2] - spare + 0.4 * Math.max(0, under));
      if (e < best) best = e;
    }
    return Math.max(best, low - y);
  };
  return { d, slack: sharp * 2 + soft + holes + (swell + flat) * 0.5, bed: j ? j.bed : () => 0 };
}
