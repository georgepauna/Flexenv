// What a paint is in light and through the year, whoever draws it: how dull it is, how much light comes through it, how much a pen has to
// say about it, and whether anything of it is there at a time of the year.
import type { Paint } from '../mesh/types';

/** How dull it is and how much of a metal; how much light comes through it, 0 (stone) to 1, and what that does to the red, the green and the blue of it; whether as through a leaf, and then it holds snow as a crown does; and how much of a drawn look's lines are drawn round it: 1 all of them, two thirds its outline and its boldest folds, a third its outline alone, 0 none and no shade in corners either. */
export interface Nature {
  rough: number;
  metal: number;
  through: [much: number, red: number, green: number, blue: number];
  leafy: boolean;
  lines: number;
}
const LEAF = [1.25, 1.1, 0.55] as const;
const KINDS: Record<Paint['kind'], { rough: number; metal?: number; through?: Nature['through'] }> = {
  matte: { rough: 0.92 }, ground: { rough: 0.95 }, water: { rough: 0.12 }, metal: { rough: 0.42, metal: 0.85 }, glow: { rough: 0.6 },
  leaf: { rough: 0.72, through: [0.8, ...LEAF] }, ice: { rough: 0.2, through: [0.7, 0.55, 0.95, 1.25] }, glass: { rough: 0.07, through: [1, 1, 1.05, 1.15] },
};
/** Leaves that are blades: no line is drawn round them, or a meadow would be black. */
const BLADES = ['grass', 'drygrass', 'sedge', 'wheat', 'rice', 'seagrass', 'cottongrass'];
export function natureOf({ kind, picture }: Pick<Paint, 'kind' | 'picture'>): Nature {
  const { rough, metal = 0, through = [0, ...LEAF] } = KINDS[kind];
  return { rough, metal, through, leafy: kind === 'leaf', lines: picture ? (BLADES.includes(picture) ? 0 : 0.34) : kind === 'leaf' ? 0.67 : 1 };
}

/**
 * Of a paint that turns with the year (`Lying.year`): whether anything of it is there, on the earliest of its plants or on the latest; and whether all of it is, on all of them. By the rule that the shaders have (`turnedAt` in `src/three/air.ts`):
 * one season gives way to the next in the middle third between them.
 */
export function leavesNow(turns: NonNullable<Paint['turns']>, year: number): { any: boolean; all: boolean } {
  let any = false, all = true;
  for (const by of [-0.63, -0.37]) {
    const y = year + by - Math.floor((year + by) / 4) * 4, i = Math.floor(y), a = turns[i & 3] !== null, b = turns[(i + 1) & 3] !== null;
    any ||= (a && y - i < 0.68) || (b && y - i > 0.32), (all &&= (a || y - i >= 0.68) && (b || y - i <= 0.32));
  }
  return { any, all };
}
