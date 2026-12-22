// Chance from a seed. Each group of decisions has its own stream, named: `stream(seed, 'rivers')`. What one group
// draws can then grow or shrink without moving what any other group drew from the same seed.
const WHOLE = 1 / 4294967296;
// The odd multipliers of MurmurHash3's last step: they spread one changed bit over the whole word.
const MIX_A = 0x85ebca6b, MIX_B = 0xc2b2ae35;

export interface Rng {
  /** From 0 up to 1, 1 left out. */
  (): number;
  range(lo: number, hi: number): number;
  /** A whole number, both ends included. */
  int(lo: number, hi: number): number;
  pick<T>(list: readonly T[]): T;
  chance(p: number): boolean;
  /** One of a list of [thing, share]; the shares need not come to 1. */
  weighted<T>(list: readonly (readonly [T, number])[]): T;
}

/** Tommy Ettinger's mulberry32: 32 bits of state, whole-number steps only, so the same on every machine. */
export function rng(seed: number): Rng {
  let state = seed | 0;
  const draw = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= (x + Math.imul(x ^ (x >>> 7), x | 61)) | 0;
    return ((x ^ (x >>> 14)) >>> 0) * WHOLE;
  };
  return Object.assign(draw, {
    range: (lo: number, hi: number) => lo + draw() * (hi - lo),
    int: (lo: number, hi: number) => Math.floor(lo + draw() * (hi - lo + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(draw() * list.length)],
    chance: (p: number) => draw() < p,
    weighted<T>(list: readonly (readonly [T, number])[]): T {
      let left = draw() * list.reduce((sum, one) => sum + one[1], 0);
      const hit = list.find((one) => (left -= one[1]) <= 0);
      // Rounding can leave a crumb after the last share.
      return (hit ?? list[list.length - 1])[0];
    },
  });
}

/** A seed for a named group of decisions. */
export function hash(seed: number, name: string): number {
  let h = seed ^ 0x9e3779b9;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), MIX_A);
  h = Math.imul(h ^ (h >>> 13), MIX_B);
  return (h ^ (h >>> 16)) >>> 0;
}

export const stream = (seed: number, name: string): Rng => rng(hash(seed, name));

/** A whole number from two whole numbers and a seed: what a place on a lattice is, whoever asks and in whatever order. */
export function hash2(seed: number, i: number, j: number): number {
  let h = (seed ^ Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), MIX_A);
  h = Math.imul(h ^ (h >>> 13), MIX_B);
  return (h ^ (h >>> 16)) >>> 0;
}
/** The same as a number from 0 up to 1. */
export const roll2 = (seed: number, i: number, j: number): number => hash2(seed, i, j) * WHOLE;
