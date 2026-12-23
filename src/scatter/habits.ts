// How things keep: which plants want shade or sun, which stand in drifts, which with their feet in water, where each form
// of rock comes to lie. What a species lives in (warmth, rain, damp, slope) is its own to say; this is how it lies about.
export interface Habit {
  /** -1 in the open only, 1 under trees only; 0 it does not mind. */
  shade: number;
  /** Metres across a drift of its own kind; 0 for what stands by itself and in no drift. */
  drift: number;
  /** Where water is near: the least and the greatest its foot stands over (above 0) or under (below 0) the water's level, metres. */
  brink?: [number, number];
  /** Lies along the ground and not up from it. */
  lies?: true;
  /** It is what is left of a tree: there is as much of it as there are trees. */
  wood?: true;
  /** How close two of it stand, beside where their crowns would touch. */
  tight: number;
  /** It creeps: what stands here is a colony so many times as wide as one plant, and together they cover the ground. */
  mat?: number;
}
const h = (shade: number, drift: number, tight = 0.8, more: Pick<Habit, 'brink' | 'lies' | 'mat' | 'wood'> = {}): Habit => ({ shade, drift, tight, ...more });
const PLAIN = h(0, 30);
const HABITS: Record<string, Habit> = {
  // shrubs and ferns
  hazel: h(0.25, 34), hawthorn: h(-0.4, 26), holly: h(0.5, 24), juniper: h(-0.3, 26), gorse: h(-0.9, 34, 0.7), broom: h(-0.7, 30, 0.75), sage: h(-0.8, 50, 1), heather: h(-0.7, 40, 0.58, { mat: 1.4 }), bilberry: h(0.4, 30, 0.56, { mat: 1.25 }), dwarfbirch: h(-0.6, 36, 0.62), dwarfwillow: h(-0.6, 30, 0.6, { mat: 1.1 }), lavender: h(-0.8, 18, 0.7, { mat: 1.2 }), creosote: h(-0.9, 70, 1.5),
  bramble: h(0.1, 24, 0.65), fern: h(0.8, 24, 0.6, { mat: 1.3 }), bracken: h(0.15, 36, 0.58, { mat: 1.15 }), banana: h(0.1, 22), elephantear: h(0.6, 20, 0.7), cycadlow: h(0.4, 26), thornbush: h(-0.6, 50, 1), seagrape: h(-0.5, 22, 0.7), oleander: h(-0.4, 18),
  log: h(0.5, 0, 1.6, { lies: true, wood: true }), stump: h(0.35, 0, 2, { wood: true }), driftwood: h(-1, 40, 1.4, { lies: true, brink: [0.25, 1.8] }), termites: h(-0.5, 0, 6), baobab: h(0, 0), cherry: h(-0.3, 44), tumbleweed: h(-1, 40, 1.4),
  // with their feet in water
  reeds: h(-0.7, 22, 0.55, { brink: [-0.75, 0.35] }), cattails: h(-0.7, 14, 0.6, { brink: [-0.5, 0.3] }), papyrus: h(-0.7, 18, 0.6, { brink: [-0.8, 0.3] }), sedgeclump: h(-0.4, 18, 0.7, { brink: [-0.12, 0.8] }), marramclump: h(-1, 26, 0.7), lilypads: h(-0.6, 14, 0.8, { brink: [-1.6, -0.25] }), mangrove: h(0, 40, 0.8, { brink: [-1.1, 0.6] }),
  // under it
  kelp: h(0, 40, 0.8), seagrass: h(0, 30, 0.55), coralbranch: h(0, 12, 0.6), coralhead: h(0, 16, 0.7), coralfan: h(0, 9, 0.7),
  // small things
  daisies: h(-0.8, 14), poppies: h(-0.9, 20), buttercups: h(-0.7, 18), bluebells: h(0.8, 30), foxglove: h(0.1, 9), clover: h(-0.6, 9), fireweed: h(-0.5, 22), mushrooms: h(0.9, 5), toadstools: h(0.8, 5), clubmoss: h(0.5, 10), cottongrass: h(-0.9, 18), edelweiss: h(-0.9, 6), yarrow: h(-0.7, 12), lupin: h(-0.7, 16), sunflowers: h(-1, 24), desertbloom: h(-1, 26), glowbuds: h(0.3, 10),
};
export const habitOf = (species: string): Habit => HABITS[species] ?? PLAIN;

/** Where a form of rock comes to lie. */
export interface Bed {
  /** Only where the ground is steep, or has rock standing over it; only where it is highest; in the sea off a cliff; afloat in water so many metres deep. */
  on?: 'steep' | 'top' | 'sea' | 'afloat';
  deep?: number;
  /** One stands alone or with a few, whatever a share says of loose rock. */
  lone?: true;
}
const BEDS: Record<string, Bed> = {
  tor: { on: 'top', lone: true }, hoodoo: { lone: true }, spire: { lone: true }, arch: { lone: true }, stack: { on: 'sea', lone: true }, outcrop: { on: 'steep' }, crag: { on: 'steep' }, serac: { on: 'steep' },
  iceberg: { on: 'afloat', deep: 14, lone: true }, floe: { on: 'afloat', deep: 1.5 },
};
const LOOSE: Bed = {};
export const bedOf = (form: string): Bed => BEDS[form] ?? LOOSE;

/** The grass that goes with a surface, where a country has it: so that the tufts are of the colour of the ground they stand on. */
export const TUFTS: Record<string, { of: string[]; much: number }> = {
  grass: { of: ['turf', 'meadowgrass', 'sedge'], much: 1 }, meadow: { of: ['meadowgrass', 'turf', 'sedge'], much: 1 }, pasture: { of: ['turf'], much: 1 }, drygrass: { of: ['drytuft', 'tussock', 'marram', 'meadowgrass'], much: 1 }, heath: { of: ['tussock', 'sedge', 'turf'], much: 0.7 }, lichen: { of: ['sedge', 'tussock'], much: 0.35 },
  jungle: { of: ['meadowgrass', 'sedge'], much: 0.4 }, moss: { of: ['sedge', 'turf'], much: 0.3 }, litter: { of: ['turf', 'meadowgrass'], much: 0.12 }, needles: { of: ['sedge', 'turf'], much: 0.06 }, dirt: { of: ['turf', 'drytuft'], much: 0.12 }, redearth: { of: ['drytuft', 'meadowgrass'], much: 0.18 }, gravel: { of: ['drytuft', 'sedge'], much: 0.06 }, peat: { of: ['sedge', 'tussock'], much: 0.3 }, mud: { of: ['sedge'], much: 0.18 },
  sand: { of: ['marram'], much: 0.5 }, coral: { of: ['marram'], much: 0.4 }, dune: { of: ['marram', 'drytuft'], much: 0.6 }, blacksand: { of: ['tussock'], much: 0.4 }, ash: { of: ['drytuft'], much: 0.25 }, cracked: { of: ['drytuft'], much: 0.2 }, wheat: { of: ['wheat'], much: 1 }, paddy: { of: ['rice'], much: 1 },
};
/** Surfaces that something has been sown on: nothing else stands there. */
export const SOWN = new Set(['wheat', 'paddy', 'plough']);
