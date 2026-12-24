// When, where and what kind of story. These words, their spelling and what each world stands for are shared with
// Flexoid (people) and Flexitect (structures) by convention: none of the three reads another, and a game that asks all
// of them for `norse` gets people, houses and country of one time and place. Do not rename one here alone: `tests/words.json`
// is the list all three hold, and `tests/words.test.ts` compares.
export const AGES = ['prehistoric', 'ancient', 'medieval', 'renaissance', 'sail', 'steam', 'machine', 'modern', 'scifi', 'wasteland'] as const;
export const CULTURES = ['europe', 'norse', 'mediterranean', 'nile', 'mideast', 'steppe', 'eastasia', 'southasia', 'southseas', 'africa', 'americas', 'frontier', 'alien'] as const;
export const GENRES = ['fantasy', 'horror'] as const;

export interface World {
  id: string;
  label: string;
  /** What its country is like: what this library makes of the world. */
  says: string;
  ages: string[];
  cultures: string[];
  genres: string[];
  /** The kinds of place it is at home in, by id of `PLACES`, and how often each is drawn where none is asked for. */
  places: [string, number][];
  /** The weather it has there, each number a range it is drawn from. */
  climate: { warmth: [number, number]; swing: [number, number]; rain: [number, number]; latitude: [number, number] };
  /** How its people keep the land, where they do. */
  use?: { share: [number, number]; parcel: [number, number]; crops: [string, number][]; bounds: ('hedge' | 'wall' | 'ditch' | 'trees' | 'none')[]; lay: ('patch' | 'strip' | 'square' | 'terrace')[] };
  /** Country its people made, which a part of a place may have, by share: a park, old orchards; `''` for none. */
  patch?: [string, number][];
  /** The weather it is first seen in, by share. */
  weather: [string, number][];
}

type Ws = World['places'];
const w = (id: string, label: string, ages: string, cultures: string, genres: string, says: string, places: Ws, climate: [number, number, number, number, number, number, number, number], more: Partial<World> = {}): World => ({
  id, label, says, ages: ages.split(' ').filter(Boolean), cultures: cultures.split(' ').filter(Boolean), genres: genres.split(' ').filter(Boolean), places,
  climate: { warmth: [climate[0], climate[1]], swing: [climate[2], climate[3]], rain: [climate[4], climate[5]], latitude: [climate[6], climate[7]] }, weather: [['fair', 3], ['clear', 2], ['overcast', 1]], ...more,
});
const OLD = 'medieval renaissance sail';
const FIELDS = { share: [0.25, 0.55] as [number, number], parcel: [40, 90] as [number, number], crops: [['wheat', 3], ['pasture', 4], ['plough', 2]] as [string, number][], bounds: ['hedge', 'wall'] as ('hedge' | 'wall')[], lay: ['patch', 'strip'] as ('patch' | 'strip')[] };

export const WORLDS: World[] = [
  w('stoneage', 'Stone age', 'prehistoric', '', '', 'Before fields: herds on open grass, ice on the skyline, forest nobody has cut', [['valley', 3], ['steppe', 3], ['hills', 2], ['glacier', 1], ['lakeland', 2], ['meadow', 1]], [-2, 7, 12, 18, 0.35, 0.6, 45, 58]),
  w('classical', 'Classical antiquity', 'ancient', 'mediterranean', '', 'Dry hills over a blue sea: olives, cypresses, pines and pale rock', [['coast', 4], ['bay', 3], ['hills', 3], ['island', 2], ['cliffs', 1], ['plateau', 1]], [15, 18, 7, 10, 0.25, 0.4, 35, 42], { use: { ...FIELDS, share: [0.15, 0.4], bounds: ['wall', 'none'], crops: [['wheat', 3], ['olive', 3], ['vines', 2], ['plough', 1], ['fig', 0.4]] }, weather: [['clear', 4], ['fair', 3]] }),
  w('nile', 'Kingdoms of the Nile', 'ancient', 'nile', '', 'A green strip along a great river, and the desert on both sides of it', [['greatriver', 5], ['delta', 2], ['oasis', 1]], [21, 26, 7, 10, 0.02, 0.08, 22, 31], { use: { ...FIELDS, share: [0.5, 0.8], lay: ['strip', 'square'], bounds: ['ditch'], crops: [['wheat', 4], ['barley', 2], ['plough', 1], ['datepalm', 1], ['cabbages', 0.6]] }, weather: [['clear', 6], ['haze', 1]] }),
  w('firstcities', 'The first cities', 'ancient', 'mideast', '', 'Flat silt between two rivers, reeds, palms, ditches and far bare hills', [['greatriver', 4], ['marsh', 2], ['delta', 2], ['plains', 2]], [19, 24, 10, 13, 0.1, 0.2, 30, 36], { use: { ...FIELDS, share: [0.4, 0.7], lay: ['strip', 'square'], bounds: ['ditch'], crops: [['barley', 4], ['wheat', 2], ['plough', 1], ['datepalm', 1.4], ['cabbages', 0.6]] }, weather: [['clear', 4], ['haze', 2]] }),
  w('ironage', 'Iron-age Europe', 'ancient', 'europe', '', 'Oak woods and open downs, small fields round the hill forts', [['downs', 4], ['hills', 3], ['valley', 2], ['moor', 2], ['plateau', 1]], [7, 11, 7, 10, 0.5, 0.7, 46, 56], { use: { ...FIELDS, share: [0.1, 0.3], parcel: [30, 60], crops: [['barley', 2], ['wheat', 1], ['pasture', 4], ['plough', 1]], bounds: ['wall', 'hedge'], lay: ['patch'] } }),
  w('medieval', 'Medieval Europe', 'medieval', 'europe', '', 'Strip fields, hedges, coppice and a river with willows', [['valley', 4], ['hills', 3], ['river', 3], ['downs', 2], ['lakeland', 1], ['highlands', 1], ['meadow', 1]], [7, 11, 8, 11, 0.45, 0.65, 45, 54], { use: { ...FIELDS, lay: ['strip', 'patch'], crops: [['wheat', 3], ['barley', 2], ['pasture', 4], ['plough', 2], ['apple', 0.8], ['cabbages', 0.4]] }, patch: [['', 5], ['parkland', 1], ['orchard', 1]] }),
  w('norse', 'The Norse north', 'medieval', 'norse', '', 'Fjords, spruce and birch, bare tops with snow on them', [['fjord', 5], ['coast', 1], ['valley', 1], ['range', 1], ['lakeland', 1]], [1, 5, 9, 13, 0.55, 0.75, 58, 67], { use: { ...FIELDS, share: [0.05, 0.15], bounds: ['wall', 'none'], lay: ['patch'], crops: [['pasture', 4], ['meadow', 2], ['barley', 1.4]] }, weather: [['fair', 2], ['overcast', 3], ['snow', 1], ['clear', 1]] }),
  w('fantasy', 'Fantasy realm', 'medieval renaissance', 'europe', 'fantasy', 'Everything a little more so: steep green mountains, falls, great old trees', [['valley', 3], ['range', 2], ['falls', 3], ['lakeland', 2], ['gorge', 1], ['meadow', 1.4], ['plateau', 1], ['crater', 0.6]], [9, 13, 6, 9, 0.55, 0.8, 42, 50], { use: { ...FIELDS, share: [0.05, 0.25] } }),
  w('caravan', 'Desert cities and caravans', OLD, 'mideast', '', 'Dunes, bare rock and palms where there is water', [['dunes', 4], ['oasis', 4], ['mesa', 1], ['canyon', 1]], [20, 27, 9, 12, 0.01, 0.08, 22, 34], { weather: [['clear', 6], ['sandstorm', 1], ['haze', 1]] }),
  w('steppe', 'Riders of the steppe', 'medieval renaissance', 'steppe', '', 'Grass to the skyline, a cold river, snow on mountains far off', [['steppe', 5], ['plains', 2], ['valley', 1]], [0, 6, 16, 22, 0.2, 0.32, 43, 51], { weather: [['clear', 3], ['fair', 3], ['storm', 1]] }),
  w('eastasia', 'Feudal East Asia', OLD, 'eastasia', '', 'Steep wooded hills in mist, terraced paddies, bamboo, cherry and pine', [['valley', 3], ['karst', 2], ['hills', 2], ['coast', 1], ['volcano', 1], ['falls', 1], ['gorge', 1]], [12, 17, 10, 13, 0.6, 0.85, 31, 38], { use: { ...FIELDS, share: [0.2, 0.45], parcel: [18, 40], bounds: ['none', 'ditch'], lay: ['terrace'], crops: [['paddy', 6], ['plough', 0.7], ['cabbages', 0.7]] }, weather: [['fair', 2], ['mist', 3], ['rain', 1]] }),
  w('southasia', 'Kingdoms of South Asia', OLD, 'southasia', '', 'Red earth and great trees, a broad river, hills under forest', [['greatriver', 3], ['plains', 2], ['jungle', 2], ['hills', 2], ['plateau', 1]], [24, 28, 4, 7, 0.45, 0.8, 9, 26], { use: { ...FIELDS, share: [0.3, 0.55], parcel: [25, 55], bounds: ['trees', 'none'], lay: ['patch', 'square'], crops: [['paddy', 4], ['wheat', 2], ['plough', 1.4]] }, weather: [['fair', 3], ['haze', 2], ['rain', 1]] }),
  w('southseas', 'The south seas', OLD + ' steam', 'southseas', '', 'Reefs, lagoons, palms, and green mountains straight out of the sea', [['atoll', 3], ['island', 4], ['archipelago', 3], ['volcano', 1], ['reef', 2]], [25, 28, 1, 3, 0.7, 0.95, -18, 12], { weather: [['fair', 5], ['clear', 2], ['storm', 1]] }),
  w('africa', 'Kingdoms south of the desert', OLD, 'africa', '', 'Tall grass, flat-topped thorns, baobabs and red termite earth', [['savanna', 6], ['plains', 1], ['greatriver', 1], ['jungle', 1], ['crater', 1], ['plateau', 1]], [23, 28, 3, 6, 0.25, 0.45, -15, 15], { weather: [['fair', 3], ['clear', 3], ['haze', 2], ['storm', 1]] }),
  w('americas', 'First peoples of the Americas', OLD + ' steam', 'americas', '', 'Mesas, canyons and pine ridges; prairie; forest that has no end', [['mesa', 3], ['canyon', 3], ['plains', 2], ['range', 1], ['jungle', 1], ['badlands', 1], ['plateau', 1]], [10, 20, 9, 13, 0.12, 0.4, 28, 45], { weather: [['clear', 4], ['fair', 3], ['storm', 1]] }),
  w('renaissance', 'Renaissance cities', 'renaissance', 'europe mediterranean', '', 'Vines, cypress avenues and mild hills with a town on each', [['hills', 5], ['valley', 2], ['river', 2], ['coast', 1], ['lakeland', 1]], [11, 15, 8, 10, 0.35, 0.55, 41, 47], { use: { ...FIELDS, share: [0.35, 0.6], lay: ['patch', 'square'], bounds: ['trees', 'hedge'], crops: [['vines', 3], ['wheat', 3], ['olive', 1.6], ['pasture', 2], ['plough', 1], ['cherry', 0.6]] }, patch: [['', 4], ['parkland', 1], ['orchard', 1]] }),
  w('sail', 'Age of sail', 'sail', 'europe', '', 'Chalk cliffs, coves, anchorages and wind', [['coast', 3], ['bay', 4], ['cliffs', 3], ['island', 2], ['ocean', 1], ['reef', 0.5]], [9, 14, 6, 8, 0.45, 0.65, 44, 53], { use: { ...FIELDS, share: [0.2, 0.45], crops: [['wheat', 3], ['pasture', 5], ['barley', 1], ['plough', 1.4], ['apple', 0.8]] }, patch: [['', 5], ['parkland', 1], ['orchard', 1]], weather: [['fair', 4], ['overcast', 2], ['storm', 1]] }),
  w('frontier', 'Frontier', 'steam', 'frontier europe', '', 'Dry grass, sage and red rock under a great sky', [['mesa', 4], ['plains', 3], ['canyon', 2], ['range', 1], ['badlands', 2], ['plateau', 1]], [10, 18, 11, 15, 0.12, 0.3, 32, 44], { weather: [['clear', 4], ['fair', 3], ['dust', 1]] }),
  w('gaslight', 'Gaslight and industry', 'steam', 'europe', '', 'Moor, slag and smoke; a brown river; walled fields on the hill', [['moor', 3], ['valley', 3], ['river', 2], ['hills', 2]], [7, 10, 6, 9, 0.6, 0.8, 50, 56], { use: { ...FIELDS, bounds: ['wall'], lay: ['patch', 'square'], crops: [['pasture', 5], ['meadow', 1], ['barley', 1], ['plough', 1]] }, patch: [['', 4], ['parkland', 1]], weather: [['smog', 3], ['overcast', 3], ['rain', 1]] }),
  w('gothic', 'Gothic horror', 'steam', 'europe', 'horror', 'Bare trees, black water, mist that does not lift', [['moor', 3], ['marsh', 3], ['highlands', 2], ['cliffs', 1], ['meadow', 0.6], ['gorge', 1]], [4, 8, 7, 10, 0.6, 0.85, 50, 58], { weather: [['mist', 4], ['overcast', 2], ['storm', 2]] }),
  w('interwar', 'Between the wars', 'machine', '', '', 'Hedged farmland, poplars along the road, a wide river', [['downs', 3], ['river', 3], ['plains', 2], ['coast', 1], ['range', 1], ['meadow', 1]], [8, 12, 8, 11, 0.4, 0.6, 43, 53], { use: { ...FIELDS, share: [0.4, 0.65], lay: ['patch', 'square'], bounds: ['hedge', 'trees'], crops: [['wheat', 3], ['pasture', 4], ['plough', 2], ['maize', 1], ['cabbages', 0.7], ['apple', 1]] }, patch: [['', 5], ['parkland', 1], ['orchard', 1]] }),
  w('modern', 'Present day', 'modern', '', '', 'Any country as it is now', [['valley', 2], ['coast', 2], ['hills', 2], ['range', 2], ['lakeland', 1], ['plains', 1], ['river', 1], ['island', 1], ['meadow', 1], ['plateau', 0.6]], [6, 16, 6, 12, 0.35, 0.7, 30, 52], { use: { ...FIELDS, share: [0.3, 0.6], parcel: [70, 160], lay: ['square', 'patch'], bounds: ['hedge', 'none', 'trees'], crops: [['wheat', 3], ['pasture', 3], ['maize', 2], ['plough', 1.4], ['meadow', 1], ['apple', 0.4]] }, patch: [['', 6], ['parkland', 1], ['orchard', 0.6]] }),
  w('scifi', 'Sci-fi', 'scifi', '', '', 'Another planet that people have come to: bare rock, thin air, a strange sky', [['craters', 3], ['crater', 2], ['plateau', 1], ['badlands', 2], ['mesa', 1], ['icefield', 2], ['volcano', 1], ['canyon', 1]], [-40, 5, 10, 25, 0, 0.1, 0, 60], { weather: [['clear', 3], ['dust', 2]] }),
  w('wasteland', 'Wasteland', 'wasteland', '', '', 'Dead trees, dust, cracked beds of lakes, craters and foul pools', [['badlands', 3], ['plains', 3], ['craters', 2], ['crater', 1], ['valley', 1], ['coast', 1]], [12, 22, 10, 14, 0.04, 0.2, 28, 48], { weather: [['haze', 3], ['dust', 2], ['overcast', 1], ['ashfall', 1]] }),
  w('alien', 'Alien', 'scifi', 'alien', '', 'Country that something else grew: caps, bulbs, tendrils and spires under another sun', [['spires', 4], ['lakeland', 2], ['valley', 2], ['archipelago', 1], ['crater', 1], ['reef', 1], ['plateau', 1]], [8, 28, 2, 8, 0.4, 0.9, 0, 40], { weather: [['clear', 2], ['mist', 2], ['spores', 2]] }),
];

export const worldOf = (id: string): World | undefined => WORLDS.find((x) => x.id === id);
export const tagsOf = (x: World): string[] => [...x.ages, ...x.cultures, ...x.genres];
/** Whether something tagged `tags` is at home in a world: the rule the three libraries share. */
export function belongs(tags: readonly string[], x: Pick<World, 'ages' | 'cultures' | 'genres'>): boolean {
  const ages = tags.filter((t) => (AGES as readonly string[]).includes(t)), cultures = tags.filter((t) => (CULTURES as readonly string[]).includes(t)), genres = tags.filter((t) => (GENRES as readonly string[]).includes(t));
  return (!ages.length || ages.some((a) => x.ages.includes(a))) && (!cultures.length || (!x.cultures.length && cultures.some((c) => c !== 'alien')) || cultures.some((c) => x.cultures.includes(c))) && genres.every((g) => x.genres.includes(g));
}
