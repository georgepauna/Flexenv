// What lies and grows on the land: kinds of country at a man's height and from the air.
const climate = (warmth, swing, rain, latitude) => ({ warmth, swing, rain, latitude });
const wild = (seed, c, more = {}) => ({ place: 'hills', seed, size: 768, climate: c, use: false, ...more });
const COUNTRIES = {
  'beech and oak wood': wild(5, climate(9, 9, 0.62, 48), { country: { biomes: ['woodland'] } }),
  'northern forest': wild(7, climate(2, 13, 0.65, 62), { country: { biomes: ['boreal'] } }),
  meadows: wild(3, climate(9, 9, 0.45, 48), { country: { biomes: ['grassland'] } }),
  heath: wild(13, climate(7, 8, 0.8, 55), { country: { biomes: ['heathland'] } }),
  'dry hills': wild(14, climate(16.5, 8, 0.32, 40), { country: { biomes: ['drywood'] } }),
  savanna: wild(9, climate(25, 4, 0.33, 4), { country: { biomes: ['savanna'] } }),
  'scrub desert': wild(12, climate(20, 11, 0.13, 30), { country: { biomes: ['semidesert'], stone: 'redrock' } }),
  'rain forest': wild(11, climate(26, 2, 0.95, 2), { country: { biomes: ['jungle'] } }),
  tundra: wild(8, climate(-6, 14, 0.5, 68), { country: { biomes: ['tundra'] } }),
  'old enchanted wood': wild(21, climate(11, 8, 0.7, 48), { country: { biomes: ['elderwood'] } }),
  'burnt land': wild(22, climate(11, 9, 0.4, 44), { country: { biomes: ['burnt'] } }),
  'cherry and pine hills': wild(23, climate(13, 11, 0.7, 35), { country: { biomes: ['cherrywood'] } }),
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
const cells = (eye, more = {}, of = COUNTRIES) => Object.entries(of).map(([what, request]) => ({ what, request, eye, state: { hour: 10, weather: 'fair' }, ...more }));
module.exports = {
  cover: { cols: 3, w: 560, h: 330, cells: cells({ at: [10, 60], up: 1.8, way: 25 }) },
  coverair: { cols: 3, w: 560, h: 330, cells: cells({ at: [0, 200], up: 90, to: [0, 0] }) },
  fields: { cols: 2, w: 800, h: 460, cells: cells({ at: [0, 230], up: 95, to: [0, 20] }, {}, FARMS) },
};
