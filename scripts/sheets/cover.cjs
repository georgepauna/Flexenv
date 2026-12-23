// What lies and grows on the land: every kind of country at a man's height, some from the air, the banks of rivers, fields.
const climate = (warmth, swing, rain, latitude) => ({ warmth, swing, rain, latitude });
const wild = (biome, c, more = {}) => ({ place: 'hills', seed: 5, size: 512, params: { relief: 50 }, climate: c, country: { biomes: [biome] }, use: false, ...more });
const COUNTRIES = {
  covercold: {
    'ice cap': wild('icecap', climate(-14, 12, 0.5, 72)), snowfield: wild('snowfield', climate(-11, 12, 0.7, 68)), 'high rock': wild('highrock', climate(-7, 13, 0.25, 60)),
    tundra: wild('tundra', climate(-6, 14, 0.5, 68)), alpine: wild('alpine', climate(-2, 11, 0.6, 47)), boreal: wild('boreal', climate(2, 13, 0.65, 62)),
  },
  covermild: {
    woodland: wild('woodland', climate(9, 9, 0.62, 48)), grassland: wild('grassland', climate(9, 9, 0.47, 48)), heathland: wild('heathland', climate(7, 8, 0.8, 55)),
    rainwood: wild('rainwood', climate(9, 6, 0.95, 48)), drywood: wild('drywood', climate(16, 8, 0.33, 40)), 'cold grassland': wild('coldsteppe', climate(2, 18, 0.27, 47)),
  },
  coverdry: {
    prairie: wild('prairie', climate(14, 13, 0.24, 40)), sagebrush: wild('sagebrush', climate(8, 14, 0.13, 40), { country: { biomes: ['sagebrush'], stone: 'redrock' } }), semidesert: wild('semidesert', climate(19, 11, 0.13, 32), { country: { biomes: ['semidesert'], stone: 'redrock' } }),
    desert: wild('desert', climate(24, 10, 0.03, 25)), savanna: wild('savanna', climate(25, 4, 0.33, 4)), gumwood: wild('gumwood', climate(17, 7, 0.35, -33)),
  },
  coverwet: {
    monsoon: wild('monsoon', climate(24, 5, 0.62, 15)), jungle: wild('jungle', climate(26, 2, 0.95, 2)), islandwood: wild('islandwood', climate(25.5, 2, 0.8, 10)),
    karstwood: wild('karstwood', climate(20, 8, 0.7, 25), { country: { biomes: ['karstwood'], stone: 'limestone' } }), cherrywood: wild('cherrywood', climate(13, 11, 0.7, 35)), 'dragon tree heath': wild('dragonheath', climate(19, 4, 0.25, 28)),
  },
  covertended: {
    parkland: wild('parkland', climate(10, 9, 0.55, 50)), orchard: wild('orchard', climate(10, 9, 0.52, 47)), burnt: wild('burnt', climate(11, 9, 0.4, 44)),
    volcanic: wild('volcanic', climate(8, 8, 0.5, 50), { country: { biomes: ['volcanic'], stone: 'basalt' } }), primeval: wild('primeval', climate(20, 6, 0.7, 20)), 'old enchanted wood': wild('elderwood', climate(11, 8, 0.7, 48)),
  },
  coverodd: {
    'thorn country': wild('thornland', climate(24, 5, 0.12, -10)),
    gloomwood: wild('gloomwood', climate(6, 8, 0.8, 52)), deadland: wild('deadland', climate(15, 12, 0.15, 35)), barren: wild('barren', climate(-10, 15, 0, 20)), redwaste: wild('redwaste', climate(-10, 15, 0, 20)),
    crystalwaste: wild('crystalwaste', climate(-4, 12, 0.2, 20)), otherworld: wild('otherworld', climate(16, 5, 0.6, 20)),
  },
};
const river = (biome, c) => ({ place: 'plains', seed: 3, size: 512, climate: c, country: { biomes: [biome, 'riparian'] }, use: false, waters: { rivers: 0, lakes: 0, said: [{ line: [[-256, -40], [-90, 30], [40, -30], [150, 24], [256, 0]], width: 13 }] } });
const BANKS = {
  'a moor': river('heathland', climate(7, 8, 0.8, 55)), 'cold grassland': river('coldsteppe', climate(4, 18, 0.27, 47)), woodland: river('woodland', climate(9, 9, 0.62, 48)),
  desert: river('semidesert', climate(19, 11, 0.13, 32)), savanna: river('savanna', climate(25, 4, 0.33, 4)), jungle: river('jungle', climate(26, 2, 0.95, 2)),
};
const farm = (seed, c, use, more = {}) => ({ place: 'hills', seed, size: 768, climate: c, params: { relief: 60 }, use: { share: 0.55, ...use }, ...more });
const CORN = [['wheat', 3], ['pasture', 4], ['plough', 2]], FARMS = {
  'fields thrown together, hedged': farm(15, climate(9, 9, 0.5, 48), { parcel: 55, crops: CORN, bounds: 'hedge', lay: 'patch' }),
  'long acres': farm(16, climate(9, 9, 0.5, 48), { parcel: 60, crops: CORN, bounds: 'hedge', lay: 'strip' }),
  'square fields and avenues': farm(17, climate(12, 12, 0.45, 44), { parcel: 100, crops: [...CORN, ['maize', 2]], bounds: 'trees', lay: 'square' }),
  'terraces along the hill': farm(18, climate(14, 11, 0.75, 34), { parcel: 28, crops: [['paddy', 5], ['plough', 1]], bounds: 'none', lay: 'terrace' }),
  'vines, olives and walls': farm(19, climate(13.5, 9, 0.42, 43), { parcel: 50, crops: [['vines', 3], ['olive', 2], ['wheat', 1]], bounds: 'wall', lay: 'patch' }),
  orchards: farm(20, climate(10, 9, 0.5, 47), { parcel: 60, crops: [['apple', 2], ['cherry', 1], ['pasture', 2]], bounds: 'hedge', lay: 'patch' }),
};
const cells = (of, eye, more = {}) => Object.entries(of).map(([what, request]) => ({ what, request, eye, quality: 'low', state: { hour: 10, weather: 'fair' }, ...more }));
module.exports = {
  ...Object.fromEntries(Object.entries(COUNTRIES).map(([name, of]) => [name, { cols: 3, w: 480, h: 300, cells: cells(of, { mark: 'view', up: 1.8, tilt: -2 }) }])),
  coverbanks: { cols: 3, w: 480, h: 300, cells: cells(BANKS, { at: [-60, 75], up: 12, to: [20, -10] }) },
  coverair: { cols: 3, w: 480, h: 300, cells: cells(COUNTRIES.covermild, { at: [0, 200], up: 90, to: [0, 0] }) },
  fields: { cols: 2, w: 800, h: 460, cells: cells(FARMS, { at: [0, 230], up: 95, to: [0, 20] }) },
};
