// A bridge at a crossing: how far it reaches and where its deck is. The land leaves a gap in the way and says where and how
// wide; what goes over it is the game's.
import { groundAt, rectangle, STEP, withWorks, type GameData, type Land, type P3, type Work } from '../../src';

export type Crossing = GameData['crossings'][number];
export interface Bridge {
  /** The middle of its deck. */
  at: P3;
  turn: number;
  long: number;
  wide: number;
}
export function bridgeAt(land: Land, c: Pick<Crossing, 'at' | 'turn' | 'span' | 'way'>): Bridge {
  const top = c.at[1] + 0.06, way = land.laid.find((l) => l.work.id === c.way)?.work, s = Math.sin(c.turn), k = Math.cos(c.turn);
  // (its planks lie on the way's end, which would come up between them if both were of one height. It goes on over a lower bank until a foot can step up from it)
  const [back, on] = [-1, 1].map((e) => {
    let d = c.span / 2 + 0.8;
    while (d < c.span / 2 + 8 && top - groundAt(land, c.at[0] + s * d * e, c.at[2] + k * d * e) > STEP - 0.05) d += 0.4;
    return d;
  }), off = (on - back) / 2;
  return { at: [c.at[0] + s * off, top, c.at[2] + k * off], turn: c.turn, long: on + back, wide: (way?.kind === 'way' ? way.width : 3) + 0.5 };
}
/** The height of a deck under a foot at `from`, if there is one. */
export function deckAt(bridges: readonly Bridge[], x: number, z: number, from: number): number | null {
  for (const { at, turn, long, wide } of bridges) {
    const dx = x - at[0], dz = z - at[2], s = Math.sin(turn), k = Math.cos(turn);
    if (Math.abs(dx * k - dz * s) <= wide / 2 && Math.abs(dx * s + dz * k) <= long / 2 && at[1] <= from + 0.6) return at[1];
  }
  return null;
}
/** What is to be laid with a road so that no reeds grow up through its bridges: where it crosses water is known once it has been tried. */
export function cleared(land: Land, road: readonly Work[]): Work[] {
  const tried = withWorks(land, [...land.model.works, ...road]).land;
  return tried.laid.filter((l) => road.some((w) => w.id === l.work.id)).flatMap((l) => (l.crossings ?? []).map((c, i): Work => {
    const { at, turn, long, wide } = bridgeAt(tried, { at: [c.at[0], c.level + c.over, c.at[1]], turn: c.turn, span: c.to - c.from, way: l.work.id });
    return { id: `${l.work.id}/under${i + 1}`, of: l.work.id, kind: 'clear', outline: [[rectangle([at[0], at[2]], wide + 2.4, long + 1, turn)]] };
  }));
}
