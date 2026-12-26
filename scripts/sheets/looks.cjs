// The seven looks side by side: the same land, the same hour and the same eye in every one, so that what a look does and what it leaves alone can be seen.
const LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'];
const all = (request, eye, state = { hour: 10, weather: 'fair' }, more = {}) => ({ cols: 3, w: 560, h: 350, cells: LOOKS.map((look) => ({ what: look, look, quality: 'medium', request, eye, state, ...more })) });
const wood = { place: 'hills', seed: 5, size: 256, use: false, climate: { warmth: 9, swing: 9, rain: 0.65, latitude: 48 }, country: { biomes: ['woodland'] } };
const peaks = { place: 'hills', seed: 4, size: 512, world: 'norse', params: { relief: 130 } }, dunes = { place: 'hills', seed: 2, size: 512, world: 'nile', climate: { warmth: 26, swing: 9, rain: 0.03, latitude: 26 }, country: { biomes: ['desert'] } };
const hills = { place: 'hills', seed: 3, size: 512 }, coast = { place: 'island', seed: 3, size: 512, world: 'southseas' };
module.exports = {
  lookshills: all(hills, { at: [0, 60], up: 2, way: 20 }),
  lookscoast: all(coast, { at: [150, 120], up: 7, to: [40, -20] }),
  lookswood: all(wood, { at: [0, 30], up: 1.7, way: 10 }),
  lookspeaks: all(peaks, { at: [0, 200], up: 22, to: [0, -60] }),
  looksdunes: all(dunes, { at: [0, 120], up: 3, way: -20 }, { hour: 16.5, weather: 'clear' }),
  // as an isometric game sees them: by a camera without perspective, so many metres high
  looksflat: all(hills, { at: [60, 110], up: 70, to: [0, 30], wide: 60 }),
  // the same places as the moment changes them
  looksdusk: all(hills, { at: [0, 60], up: 2, way: -90 }, { hour: 18.6, weather: 'fair' }),
  looksnight: all(hills, { at: [0, 60], up: 2, way: 20 }, { hour: 23, day: 200, weather: 'clear' }),
  lookssnow: all(peaks, { at: [0, 200], up: 22, to: [0, -60] }, { hour: 11, day: 15, weather: 'clear' }),
  looksfall: all(wood, { at: [0, 30], up: 1.7, way: 10 }, { hour: 14, day: 290, weather: 'fair' }),
  looksmist: all(hills, { at: [0, 60], up: 9, way: 20 }, { hour: 7.5, weather: 'mist' }),
  looksrain: all(hills, { at: [0, 60], up: 2, way: 20 }, { hour: 14, weather: 'rain', wet: 1 }),
};
