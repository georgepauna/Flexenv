// What one can do to the land: each tool says what it would lay at a place, as the works a game would, and what to draw
// under the pointer before it does.
import { groundAt, plantOf, rectangle, rockOf, ROCKS, SPECIES, type Land, type Standing, type V2, type Work } from '../../src';

export interface Slider {
  id: string;
  label: string;
  from: number;
  to: number;
  by: number;
  is: number;
  unit: string;
}
export interface Choice {
  id: string;
  label: string;
  of: [value: string, label: string][];
  is: string;
}
export interface Tool {
  id: string;
  label: string;
  says: string;
  sliders: Slider[];
  choices?: Choice[];
  /** What it lays at a place; `turn` faces it to who lays it. Of a road and of felling there is none: they need more than a place. */
  lay?: (land: Land, at: V2, turn: number, v: Record<string, number>, w: Record<string, string>, id: string) => Work[];
  /** The outline to show, where it is not that of the first work. */
  shows?: (at: V2, turn: number, v: Record<string, number>, w: Record<string, string>) => V2[];
}
const size = (is: number, to = 60): Slider => ({ id: 'size', label: 'Size', from: 4, to, by: 1, is, unit: 'm' });
const round = (at: V2, r: number, n = 24, uneven = 0): V2[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, q = r * (1 + uneven * (0.6 * Math.sin(a * 2 + at[0]) + 0.4 * Math.cos(a * 3 + at[1])));
  return [at[0] + Math.cos(a) * q, at[1] + Math.sin(a) * q];
});
const FLOORS: [string, string][] = [['track', 'Earth'], ['gravel', 'Gravel'], ['cobbles', 'Cobbles'], ['paving', 'Paving'], ['asphalt', 'Asphalt']];
const PUTS: [string, string][] = [['oak', 'Oak'], ['greatoak', 'Great oak'], ['spruce', 'Spruce'], ['pine', 'Pine'], ['birch', 'Birch'], ['cherry', 'Cherry in flower'], ['palm', 'Palm'], ['baobab', 'Baobab'], ['willow', 'Willow'], ['deadtree', 'Dead tree'], ['boulder', 'Boulder'], ['tor', 'Tor'], ['arch', 'Arch of rock'], ['spire', 'Rock needle'], ['crystal', 'Crystals'], ['capstalk', 'Capstalk']];

export const TOOLS: Tool[] = [
  {
    id: 'level', label: 'Yard', says: 'Level ground to build on. Its sides fall back to the land, or stand as walls.', sliders: [size(18, 80)],
    choices: [{ id: 'of', label: 'Laid with', of: [['', 'What grows there'], ...FLOORS], is: 'gravel' }, { id: 'side', label: 'Sides', of: [['bank', 'Banks of earth'], ['wall', 'Stone walls']], is: 'bank' }],
    lay: (land, at, turn, { size: s }, { side, of }, id) => {
      const outline = rectangle(at, s, s * 0.7, turn), wall = land.model.kinds[0]?.stone ?? 'granite';
      return [side === 'wall' ? { id, kind: 'level', outline, skirt: 1, wall } : { id, kind: 'level', outline, skirt: { slope: 32 } }, ...(of ? [{ id: `${id}/lay`, of: id, kind: 'lay' as const, outline: [[outline]], surface: of, edge: 0.5 }] : []), { id: `${id}/clear`, of: id, kind: 'clear', outline: [[outline]], margin: 1.5 }];
    },
  },
  {
    id: 'pit', label: 'Pit', says: 'A hole with upright sides. The land leaves it open; the boards and the floor are this page’s own.', sliders: [size(8, 40), { id: 'deep', label: 'Depth', from: 1, to: 12, by: 0.5, is: 3, unit: 'm' }, { id: 'water', label: 'Water in it', from: 0, to: 11, by: 0.5, is: 0, unit: 'm' }],
    lay: (_, at, turn, { size: s, deep, water }, __, id) => {
      const outline = rectangle(at, s, s * 0.8, turn);
      return [{ id, kind: 'pit', outline, depth: deep, ...(water > 0 ? { water: Math.max(0.2, deep - water) } : {}) }, { id: `${id}/clear`, of: id, kind: 'clear', outline: [[outline]], margin: 0.8 }];
    },
  },
  {
    id: 'pool', label: 'Pond', says: 'Water somebody dug, with sloping banks.', sliders: [size(16, 80), { id: 'deep', label: 'Depth', from: 0.4, to: 6, by: 0.2, is: 1.6, unit: 'm' }],
    lay: (_, at, __, { size: s, deep }, ___, id) => {
      const outline = round(at, s / 2, 28, 0.13);
      return [{ id, kind: 'pool', outline, depth: deep, edge: Math.min(s * 0.3, 2.5 + deep) }, { id: `${id}/clear`, of: id, kind: 'clear', outline: [[outline]], layers: ['trees', 'under', 'rocks', 'stones', 'small', 'grass'] }];
    },
  },
  {
    id: 'raise', label: 'Mound', says: 'Ground raised, or taken away.', sliders: [size(30, 160), { id: 'by', label: 'By', from: -12, to: 24, by: 0.5, is: 5, unit: 'm' }],
    lay: (_, at, __, { size: s, by }, ___, id) => (by ? [{ id, kind: 'raise', outline: round(at, s / 2, 28, 0.08), by, skirt: s * 0.42 }] : []),
  },
  { id: 'road', label: 'Road', says: 'From one place to another, by the easiest way there is. It leaves a gap at a river, and a bridge is laid there.', sliders: [{ id: 'wide', label: 'Width', from: 1.5, to: 9, by: 0.5, is: 4, unit: 'm' }, { id: 'grade', label: 'Steepest', from: 4, to: 35, by: 1, is: 12, unit: '%' }], choices: [{ id: 'of', label: 'Laid with', of: FLOORS, is: 'track' }] },
  { id: 'fell', label: 'Fell', says: 'A tree, a bush or a rock is taken away; of a tree the stump and the log stay.', sliders: [] },
  {
    id: 'put', label: 'Plant', says: 'One thing where you want it.', sliders: [{ id: 'scale', label: 'Scale', from: 0.4, to: 2, by: 0.1, is: 1, unit: '×' }], choices: [{ id: 'kind', label: 'What', of: PUTS.filter(([k]) => ROCKS.some((r) => r.id === k) || SPECIES.some((s) => s.id === k)), is: 'oak' }],
    lay: (_, at, turn, { scale }, { kind }, id) => [{ id, kind: 'put', things: [{ id: `${id}/${kind}`, kind, variant: Math.abs(Math.round(at[0] * 7 + at[1] * 13)) % 5, at, turn, scale }] }],
    shows: (at, _, { scale }, { kind }) => round(at, Math.max(0.6, (ROCKS.some((r) => r.id === kind) ? Math.max(...rockOf(kind, 0).size) / 2 : plantOf(kind, 0).crown) * scale)),
  },
];
/** What the felling of a tree leaves lying: its stump, and its trunk where it fell. */
export function felled(land: Land, t: Standing, id: string): Work[] {
  if (t.layer !== 'trees' || ROCKS.some((r) => r.id === t.kind)) return [];
  const p = plantOf(t.kind, t.variant), thick = p.trunk * t.scale, stump = plantOf('stump', 0), log = plantOf('log', 0), at: V2 = [t.at[0], t.at[2]], long = log.crown * 2;
  if (thick < 0.08) return [];
  // down the slope, as it would go
  const e = 2, gx = groundAt(land, at[0] + e, at[1]) - groundAt(land, at[0] - e, at[1]), gz = groundAt(land, at[0], at[1] + e) - groundAt(land, at[0], at[1] - e), l = Math.hypot(gx, gz), a = l > 0.05 ? Math.atan2(-gz, -gx) : t.turn, s = Math.min(2.6, Math.max(0.7, (thick * 0.8) / log.trunk)), far = (long * s) / 2 + thick + 0.4;
  return [{ id, kind: 'put', things: [{ id: `${id}/stump`, kind: 'stump', at, turn: t.turn, scale: Math.min(2, Math.max(0.35, thick / stump.trunk)) }, { id: `${id}/log`, kind: 'log', at: [at[0] + Math.cos(a) * far, at[1] + Math.sin(a) * far], turn: -a, scale: s }] }];
}
