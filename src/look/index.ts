// How a place is drawn, from as real as code makes it to a cartoon. A look is data: a slider for each thing that sets one
// manner apart from another. It says nothing of the land. The same model in two looks is the same place: the same
// ground, the same trees in the same spots and the same colliders, so a game can change its look, or let its player
// change it, and nothing that was built or played there is touched (`tests/look.test.ts` holds it to that).

export interface Look {
  id: string;
  label: string;
  says: string;

  // ---- what things are made as
  /** Foliage: cards with leaves drawn on them, clumps of larger painted leaves, round masses, or faceted ones. */
  leaves: 'cards' | 'clumps' | 'blobs' | 'facets';
  /** How few and thick the shapes are: 0 every twig, 1 a trunk and a crown. */
  chunk: number;
  /** Every triangle flat, with an edge to it. */
  facet: boolean;
  /** How much of the small roughness of a rock, a trunk or a crown is made in its shape, 0 to 1. */
  rough: number;
  /** Grass: single blades, tufts drawn on cards, a few chunky spikes, or none. */
  grass: 'blades' | 'tufts' | 'spikes' | 'none';

  // ---- what they are made of
  /** How surfaces are drawn: as they are, as brush strokes, as inked lines on flat colour, or as flat colour. */
  surface: 'real' | 'painted' | 'ink' | 'flat';
  /** How strongly the picture of a surface shows on it, and its relief, 0 to 1. */
  grain: number;
  relief: number;

  // ---- how light falls on them
  /** As light does; softly wrapped round; or in steps. */
  shade: 'real' | 'soft' | 'cel';
  /** Steps of light, for `cel`, and how soft the edge between two is, 0 to 1. */
  bands: number;
  edge: number;
  /** What shadow is mixed with, and how much: a painter's shadow is blue, not black. */
  shadow: string;
  shadowed: number;
  /** How much lighter shade is kept than it is: 0 as it is, 1 twice as light. */
  fill: number;
  /** Light from the sky round the edge of what stands up, 0 to 1. */
  rim: number;
  /** Outlines: how wide, in pixels at 1080 lines, and of what colour. 0 for none. */
  line: number;
  lineColor: string;
  /** How much a line has of the colour of what it goes round, 0 to 1. */
  lineOwn: number;
  /** Hatching in the shade, 0 to 1. */
  hatch: number;

  // ---- colour
  saturation: number;
  contrast: number;
  /** Below 0 cooler, above 0 warmer. */
  warm: number;
  /** How far each surface's colour is drawn towards one plain, brighter colour of its own, 0 to 1. */
  poster: number;
  /** How exposure is laid out: as film does it, or not at all; and how bright, 1 being as the eye would settle on. */
  tone: 'film' | 'plain';
  bright: number;
  /** How much light spills from what is brighter than the picture can show, 0 to 1. */
  bloom: number;
  /** How far a brush smears the finished picture, 0 to 1: only where a machine has the time. */
  smear: number;

  // ---- air and water
  sky: 'real' | 'painted' | 'flat';
  clouds: 'real' | 'puffs' | 'strokes';
  water: 'real' | 'painted' | 'toon';
  /** How much of the haze of distance there is beside what there would be: 1 as real. */
  haze: number;
}

const look = (id: string, label: string, says: string, l: Omit<Look, 'id' | 'label' | 'says'>): Look => ({ id, label, says, ...l });
export const LOOKS: Look[] = [
  look('real', 'Real', 'As real as code makes it: leaves on twigs, wet rock, light through the air', {
    leaves: 'cards', chunk: 0, facet: false, rough: 1, grass: 'blades', surface: 'real', grain: 1, relief: 1, shade: 'real', bands: 0, edge: 1, shadow: '#1a2230', shadowed: 0, fill: 0, rim: 0, line: 0, lineColor: '#000000', lineOwn: 0, hatch: 0,
    saturation: 1, contrast: 1, warm: 0, poster: 0, tone: 'film', bright: 1.75, bloom: 0.35, smear: 0, sky: 'real', clouds: 'real', water: 'real', haze: 1,
  }),
  look('natural', 'Natural', 'The same country with its detail calmed: what a game of today for a wide range of machines looks like', {
    leaves: 'cards', chunk: 0.35, facet: false, rough: 0.6, grass: 'tufts', surface: 'real', grain: 0.7, relief: 0.7, shade: 'real', bands: 0, edge: 1, shadow: '#26304a', shadowed: 0.15, fill: 0.1, rim: 0, line: 0, lineColor: '#000000', lineOwn: 0, hatch: 0,
    saturation: 1.08, contrast: 1, warm: 0.05, poster: 0.15, tone: 'film', bright: 1.75, bloom: 0.3, smear: 0, sky: 'real', clouds: 'real', water: 'real', haze: 1,
  }),
  look('painted', 'Painted', 'Brush strokes, soft round light, blue shadows, leaves in clumps', {
    leaves: 'clumps', chunk: 0.55, facet: false, rough: 0.45, grass: 'tufts', surface: 'painted', grain: 0.85, relief: 0.35, shade: 'soft', bands: 0, edge: 1, shadow: '#3a4a86', shadowed: 0.45, fill: 0.75, rim: 0.12, line: 0, lineColor: '#000000', lineOwn: 0, hatch: 0,
    saturation: 1.22, contrast: 0.98, warm: 0.12, poster: 0.45, tone: 'plain', bright: 1.35, bloom: 0.35, smear: 0.8, sky: 'painted', clouds: 'real', water: 'painted', haze: 1.15,
  }),
  look('ink', 'Ink', 'A hand-inked comic, as Flexoid draws its people: heavy outlines, hatched shade, flat colour', {
    leaves: 'clumps', chunk: 0.6, facet: false, rough: 0.6, grass: 'spikes', surface: 'ink', grain: 0.9, relief: 0, shade: 'cel', bands: 3, edge: 0.12, shadow: '#2a3354', shadowed: 0.35, fill: 0.7, rim: 0, line: 3, lineColor: '#15130f', lineOwn: 0, hatch: 0.7,
    saturation: 1.05, contrast: 1.08, warm: 0, poster: 0.5, tone: 'plain', bright: 1.3, bloom: 0.0, smear: 0, sky: 'flat', clouds: 'puffs', water: 'toon', haze: 0.7,
  }),
  look('toon', 'Cartoon', 'Round crowns, fat trunks, bright colour in two or three steps of light', {
    leaves: 'blobs', chunk: 0.85, facet: false, rough: 0.15, grass: 'spikes', surface: 'flat', grain: 0.25, relief: 0, shade: 'cel', bands: 2, edge: 0.06, shadow: '#3f58a8', shadowed: 0.5, fill: 0.65, rim: 0.35, line: 1.2, lineColor: '#2b2a45', lineOwn: 0.55, hatch: 0,
    saturation: 1.25, contrast: 1.02, warm: 0.08, poster: 0.9, tone: 'plain', bright: 1.3, bloom: 0.25, smear: 0, sky: 'flat', clouds: 'puffs', water: 'toon', haze: 0.8,
  }),
  look('lowpoly', 'Low poly', 'Flat facets and few colours, each with an edge to it', {
    leaves: 'facets', chunk: 0.8, facet: true, rough: 0.5, grass: 'spikes', surface: 'flat', grain: 0, relief: 0, shade: 'soft', bands: 0, edge: 1, shadow: '#4a5a90', shadowed: 0.35, fill: 0.7, rim: 0.1, line: 0, lineColor: '#000000', lineOwn: 0, hatch: 0,
    saturation: 1.18, contrast: 1, warm: 0.06, poster: 0.8, tone: 'plain', bright: 1.35, bloom: 0.25, smear: 0, sky: 'flat', clouds: 'puffs', water: 'toon', haze: 1,
  }),
];

/** A look by id, with sliders of a model's or a caller's own over it. */
export function lookOf(from: string | { id: string; set?: Record<string, number | string | boolean> }): Look {
  const id = typeof from === 'string' ? from : from.id, base = LOOKS.find((l) => l.id === id);
  if (!base) throw new Error(`no look "${id}": there are ${LOOKS.map((l) => l.id).join(', ')}`);
  const set = typeof from === 'string' ? undefined : from.set;
  if (!set) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(set)) {
    if (!(k in base) || k === 'id' || k === 'label' || k === 'says') throw new Error(`a look has no slider "${k}"`);
    if (typeof v !== typeof (base as unknown as Record<string, unknown>)[k]) throw new Error(`the slider "${k}" takes a ${typeof (base as unknown as Record<string, unknown>)[k]}`);
    out[k] = v;
  }
  return out as unknown as Look;
}
