// A bridge at a crossing: how far it reaches and where its deck is. The land leaves a gap in the way and says where, how
// wide and how far a deck must go to end where a foot can step onto it; what goes over it is the game's.
import type { Floors, GameData, P3 } from '../../src';

export type Crossing = GameData['crossings'][number];
export interface Bridge {
  /** The middle of its deck. */
  at: P3;
  turn: number;
  long: number;
  wide: number;
}
/** (Its planks lie on the way's end, which would come up between them if both were of one height.) */
export function bridgeAt({ at: [x, y, z], turn, reach: [back, on], wide }: Crossing): Bridge {
  const off = (on - back) / 2;
  return { at: [x + Math.sin(turn) * off, y + 0.05, z + Math.cos(turn) * off], turn, long: on + back, wide: wide + 0.5 };
}
/** The decks as floors of the game's own: what `floorAt` and `footing` take last. */
export const decksOf = (bridges: readonly Bridge[]): Floors => (x, z, from) => {
  for (const { at, turn, long, wide } of bridges) {
    const dx = x - at[0], dz = z - at[2], s = Math.sin(turn), k = Math.cos(turn);
    if (Math.abs(dx * k - dz * s) <= wide / 2 && Math.abs(dx * s + dz * k) <= long / 2 && at[1] <= from + 0.6) return { y: at[1], on: 'deck', surface: 'deadwood' };
  }
  return null;
};
