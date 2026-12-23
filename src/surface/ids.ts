// What ground, rock, bark and leaves are made of. This is the list and what a game needs to know of each; how each is
// drawn, and as what maps, is `src/surface/index.ts`.

/** What a game does with ground: how a foot sounds on it, how it holds, how far a foot goes in. */
export interface Ground {
  /** What footsteps on it sound like: a word for a game's sounds. */
  sound: 'grass' | 'leaves' | 'dirt' | 'mud' | 'sand' | 'gravel' | 'rock' | 'snow' | 'ice' | 'water' | 'wood' | 'ash' | 'crop' | 'paving';
  /** Grip: 1 dry earth, 0.1 wet ice. */
  grip: number;
  /** How fast a body goes on it beside firm ground, 0 to 1. */
  pace: number;
  /** How far a foot sinks, metres. */
  sinks: number;
}
export interface SurfaceInfo {
  id: string;
  label: string;
  /** Its mean colour, sRGB: what far ground is painted, and what an engine with no textures shows. */
  color: string;
  /** Another it varies towards from place to place. */
  varies: string;
  /** What of it grows turns with the year: its colour in spring, summer, autumn and winter. Its own is its summer's. */
  year?: [spring: string, summer: string, autumn: string, winter: string];
  /** Metres its picture covers before it repeats. */
  metres: number;
  /** Laid on ground, or on something that stands (bark, leaves). */
  on: 'ground' | 'thing';
  /** Lies on what is steep (rock), so it is drawn from the side as well as from above. */
  steep?: boolean;
  /** Dull 1 to wet and shining 0. */
  rough: number;
  ground?: Ground;
}
const g = (sound: Ground['sound'], grip = 1, pace = 1, sinks = 0): Ground => ({ sound, grip, pace, sinks });
const s = (id: string, label: string, color: string, varies: string, metres: number, rough: number, ground?: Ground, steep = false): SurfaceInfo => ({ id, label, color, varies, metres, rough, on: ground ? 'ground' : 'thing', ...(steep ? { steep } : {}), ...(ground ? { ground } : {}) });

export const SURFACE_INFO: SurfaceInfo[] = [
  // what grows or lies on earth
  s('grass', 'Short grass', '#5d7a38', '#7f8246', 2.5, 0.92, g('grass')),
  s('meadow', 'Long grass', '#6f8440', '#969250', 3, 0.94, g('grass', 1, 0.92, 0.02)),
  s('drygrass', 'Dry grass', '#a8965a', '#7f8248', 3, 0.95, g('grass')),
  s('litter', 'Fallen leaves', '#6b4e30', '#4a3a28', 2.5, 0.93, g('leaves', 0.95, 0.96, 0.02)),
  s('needles', 'Pine needles', '#5a4028', '#7d5c3a', 2, 0.94, g('leaves', 0.95, 0.98, 0.01)),
  s('moss', 'Moss', '#4b6528', '#77743a', 1.8, 0.97, g('grass', 0.85, 0.96, 0.02)),
  s('heath', 'Heather and turf', '#5e5238', '#75505a', 2.5, 0.95, g('grass', 1, 0.9, 0.02)),
  s('lichen', 'Tundra: moss, lichen and stones', '#7a7650', '#8c6a48', 2.2, 0.95, g('grass', 0.95, 0.94, 0.02)),
  s('jungle', 'Forest floor of the hot countries', '#4a4526', '#3f5a28', 2.5, 0.85, g('leaves', 0.9, 0.9, 0.03)),
  // earth
  s('dirt', 'Earth', '#6e5539', '#7f6848', 2.5, 0.93, g('dirt')),
  s('redearth', 'Red earth', '#96502f', '#a9683f', 2.5, 0.93, g('dirt')),
  s('mud', 'Mud', '#4a3a28', '#5a4a35', 2, 0.35, g('mud', 0.6, 0.65, 0.1)),
  s('cracked', 'Cracked clay', '#9c8566', '#87704f', 3, 0.9, g('dirt')),
  s('peat', 'Peat', '#33271b', '#463626', 2, 0.6, g('mud', 0.7, 0.75, 0.08)),
  // sand, stones
  s('sand', 'Beach sand', '#cdb68a', '#bba377', 3, 0.9, g('sand', 0.85, 0.85, 0.04)),
  s('wetsand', 'Wet sand', '#94805c', '#867350', 3, 0.35, g('sand', 0.9, 0.95, 0.02)),
  s('dune', 'Dune sand', '#d3a468', '#c48f55', 4, 0.92, g('sand', 0.75, 0.72, 0.08)),
  s('coral', 'Coral sand', '#ece0c4', '#dccfae', 3, 0.88, g('sand', 0.85, 0.85, 0.04)),
  s('blacksand', 'Volcanic sand', '#3a3735', '#4c4643', 3, 0.85, g('sand', 0.85, 0.85, 0.04)),
  s('gravel', 'Gravel', '#857d70', '#9a9080', 2, 0.9, g('gravel', 0.85, 0.94, 0.01)),
  s('pebbles', 'River pebbles', '#7d7a72', '#968c7c', 1.6, 0.7, g('gravel', 0.8, 0.88, 0.01)),
  s('scree', 'Scree', '#77726a', '#8a857c', 4, 0.92, g('gravel', 0.65, 0.72, 0.03), true),
  // and the same of red, golden, pale and dark stone (`looseOf` says which lies under which rock)
  s('redgravel', 'Red gravel', '#955f42', '#ab7555', 2, 0.9, g('gravel', 0.85, 0.94, 0.01)),
  s('redpebbles', 'Red pebbles', '#8c6350', '#a27a62', 1.6, 0.7, g('gravel', 0.8, 0.88, 0.01)),
  s('redscree', 'Red scree', '#96553a', '#b0704f', 4, 0.92, g('gravel', 0.65, 0.72, 0.03), true),
  s('goldgravel', 'Golden gravel', '#ad8c60', '#c2a376', 2, 0.9, g('gravel', 0.85, 0.94, 0.01)),
  s('goldpebbles', 'Golden pebbles', '#a38968', '#b79f7e', 1.6, 0.7, g('gravel', 0.8, 0.88, 0.01)),
  s('goldscree', 'Golden scree', '#ab8156', '#c49c6e', 4, 0.92, g('gravel', 0.65, 0.72, 0.03), true),
  s('palegravel', 'Pale gravel', '#b7af9b', '#ccc5b3', 2, 0.9, g('gravel', 0.85, 0.94, 0.01)),
  s('palepebbles', 'Pale pebbles', '#aea795', '#c4beae', 1.6, 0.7, g('gravel', 0.8, 0.88, 0.01)),
  s('palescree', 'Pale scree', '#b3ac99', '#c9c2b1', 4, 0.92, g('gravel', 0.65, 0.72, 0.03), true),
  s('darkgravel', 'Dark gravel', '#565350', '#686460', 2, 0.9, g('gravel', 0.85, 0.94, 0.01)),
  s('darkpebbles', 'Dark pebbles', '#55534f', '#696660', 1.6, 0.7, g('gravel', 0.8, 0.88, 0.01)),
  s('darkscree', 'Dark scree', '#52504d', '#66625d', 4, 0.92, g('gravel', 0.65, 0.72, 0.03), true),
  // rock, by what it is
  s('granite', 'Granite', '#807c77', '#96908a', 6, 0.85, g('rock'), true),
  s('limestone', 'Limestone', '#b5ad98', '#cbc4b0', 6, 0.88, g('rock'), true),
  s('sandstone', 'Sandstone', '#b77b4d', '#cf9a68', 6, 0.9, g('rock'), true),
  s('redrock', 'Red rock', '#a5512f', '#c1754a', 6, 0.9, g('rock'), true),
  s('basalt', 'Basalt', '#4a4846', '#5b5854', 5, 0.82, g('rock'), true),
  s('slate', 'Slate', '#565c63', '#6b7076', 5, 0.75, g('rock', 0.9), true),
  s('chalk', 'Chalk', '#dcd8ca', '#ebe8dc', 6, 0.92, g('rock'), true),
  s('lava', 'Young lava', '#2d2826', '#3f3733', 5, 0.8, g('rock', 1, 0.85), true),
  // cold
  s('snow', 'Snow', '#eef2f7', '#e0e8f2', 4, 0.75, g('snow', 0.6, 0.7, 0.18)),
  s('firn', 'Old packed snow', '#dde6ee', '#cfdbe6', 5, 0.55, g('snow', 0.5, 0.88, 0.04)),
  s('glacier', 'Glacier ice', '#a9c9d8', '#cfe2ea', 6, 0.25, g('ice', 0.18, 0.75), true),
  s('ice', 'Lake ice', '#9dbccb', '#c5d8e0', 6, 0.12, g('ice', 0.1, 0.7)),
  // left and strange
  s('ash', 'Ash', '#6a6663', '#7b7672', 3, 0.96, g('ash', 0.85, 0.85, 0.05)),
  s('salt', 'Salt flat', '#e2dccf', '#d3cab8', 4, 0.7, g('gravel', 0.95)),
  s('regolith', 'Dust of a bare world', '#8a7f78', '#9c9088', 3, 0.96, g('dirt', 0.9, 0.95, 0.02)),
  s('rust', 'Red dust', '#a5613c', '#b9764e', 3, 0.95, g('dirt', 0.9, 0.95, 0.02)),
  s('mycelium', 'Something that spreads', '#7a4f7e', '#4e7f84', 3, 0.7, g('grass', 0.95, 0.95, 0.03)),
  s('chitin', 'Something that hardened', '#3f3a4d', '#5c4a63', 5, 0.45, g('rock'), true),
  // kept by people
  s('wheat', 'Standing corn', '#c2a14e', '#b18f42', 3, 0.95, g('crop', 1, 0.75)),
  s('plough', 'Ploughed earth', '#5d432c', '#6f5438', 3, 0.95, g('dirt', 0.9, 0.82, 0.05)),
  s('pasture', 'Grazed grass', '#66853c', '#838a48', 3, 0.92, g('grass')),
  s('paddy', 'Paddy', '#5b7a35', '#4d6a3c', 3, 0.4, g('mud', 0.6, 0.6, 0.15)),
  s('track', 'A trodden way', '#8a7253', '#7a6447', 2.5, 0.93, g('dirt')),
  s('cobbles', 'Cobbles', '#77716a', '#8a837a', 2, 0.75, g('paving')),
  s('asphalt', 'Asphalt', '#46464a', '#525256', 4, 0.85, g('paving')),
  s('paving', 'Paving', '#a39a8a', '#8f8779', 3, 0.8, g('paving')),
  // bark, wood and leaves
  s('bark', 'Rough bark', '#5e4a38', '#6f5b47', 1.2, 0.95),
  s('pinebark', 'Plated bark', '#7a5138', '#8f6547', 1.2, 0.93),
  s('birchbark', 'Birch bark', '#d9d4c8', '#b9b2a4', 1, 0.8),
  s('smoothbark', 'Smooth bark', '#7f786c', '#938b7d', 1.2, 0.85),
  s('palmbark', 'Ringed bark', '#8a7558', '#75624a', 1, 0.93),
  s('deadwood', 'Dead wood', '#978b7b', '#7f7365', 1.2, 0.95),
  s('bamboo', 'Bamboo', '#7f9445', '#a3a552', 0.8, 0.5),
  s('succulent', 'Skin of a cactus', '#5f7d4a', '#74915a', 0.8, 0.7),
  s('fungus', 'Skin of a cap', '#a4563f', '#c98a5a', 1.5, 0.55),
  s('leaf', 'Leaves', '#4f7030', '#6f8a3c', 1, 0.75),
  // the beds of water
  s('seabed', 'Sand and weed of the sea bed', '#8d8a6a', '#6a7650', 4, 0.9, g('sand', 0.8, 0.5, 0.05)),
  s('reef', 'Coral reef', '#a08a72', '#b0685c', 3, 0.85, g('rock', 0.8, 0.6), true),
  s('streambed', 'Bed of a stream: stones and silt', '#6d6656', '#575648', 2, 0.7, g('water', 0.6, 0.6)),
  // stone that has lain in the weather by itself: no joint is left in it. A boulder has it in the colour of its own rock
  s('fieldstone', 'Worn stone', '#8a8680', '#a09a90', 3, 0.88, g('rock'), true),
  s('braincoral', 'Skin of a brain coral', '#b5914a', '#c9a04c', 0.8, 0.8),
];
const YEARS: Record<string, [string, string, string, string]> = {
  grass: ['#648a38', '#5d7a38', '#74763c', '#6d6a42'], meadow: ['#6f913c', '#6f8440', '#8f864a', '#847a50'], pasture: ['#6d9040', '#66853c', '#757c3e', '#6f7044'], drygrass: ['#9d9850', '#a8965a', '#ab915a', '#9c885a'],
  heath: ['#5e5a3a', '#5e5238', '#684f3a', '#544634'], lichen: ['#74764c', '#7a7650', '#8f6a42', '#786a50'],
};
for (const i of SURFACE_INFO) if (YEARS[i.id]) i.year = YEARS[i.id];
export const SURFACE_IDS: string[] = SURFACE_INFO.map((x) => x.id);
export const SURFACE_AT: Record<string, number> = Object.fromEntries(SURFACE_IDS.map((id, i) => [id, i]));
export const surfaceInfo = (id: string): SurfaceInfo => {
  const i = SURFACE_AT[id];
  if (i === undefined) throw new Error(`no surface "${id}"`);
  return SURFACE_INFO[i];
};
const HUES: Record<string, string> = { redrock: 'red', rust: 'red', redearth: 'red', sandstone: 'gold', limestone: 'pale', chalk: 'pale', salt: 'pale', coral: 'pale', basalt: 'dark', slate: 'dark', lava: 'dark', chitin: 'dark', blacksand: 'dark' };
/** What breaks off a rock and lies about under it is of that rock's colour: the loose surface that goes with a stone. */
export const looseOf = (loose: 'gravel' | 'pebbles' | 'scree', stone: string): string => (HUES[stone] ?? '') + loose;
/** The loose surface that another is a colour of; any other surface is its own. */
export const uncoloured = (id: string): string => id.replace(/^(red|gold|pale|dark)(?=gravel$|pebbles$|scree$)/, '');
