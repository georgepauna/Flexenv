// The sky through a day, in every weather and every look, over land.
const HILLS = { place: 'hills', seed: 3 }, ISLAND = { place: 'island', seed: 3, world: 'southseas' }, LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'];
const over = { at: [0, 100], up: 45, way: 20, tilt: 9, fov: 65 }, beach = { at: [0, 760], up: 9, way: 320, tilt: 9, fov: 65 };
const towards = (hour) => (hour < 5.5 || hour > 20 ? 170 : hour < 9 ? 80 : hour > 15 ? 285 : 30);
const day = (request, eye) => ({ cols: 4, w: 480, h: 300, cells: [5, 6, 8, 12, 17, 19, 21, 0].map((hour) => ({ what: `${hour} h`, quality: 'low', request, state: { hour, day: 172, weather: 'fair' }, eye: { ...eye, way: towards(hour) } })) });
const weathers = (...names) => ({ cols: 4, w: 480, h: 300, cells: names.map((weather) => ({ what: weather, quality: 'low', request: HILLS, state: { hour: 10.5, weather }, eye: { ...over, way: 130 } })) });
const looks = (what, state, way) => ({ cols: 3, w: 600, h: 370, cells: LOOKS.map((look) => ({ what: `${look}, ${what}`, look, quality: 'low', request: HILLS, state, eye: { ...over, way } })) });
module.exports = {
  skyhills: day(HILLS, over),
  skyisland: day(ISLAND, beach),
  skyweathers: weathers('clear', 'fair', 'cloudy', 'overcast', 'drizzle', 'rain', 'downpour', 'storm', 'gale', 'hail', 'flurries', 'snow'),
  skyhazes: weathers('blizzard', 'mist', 'fog', 'haze', 'dust', 'sandstorm', 'smog', 'ashfall', 'embers', 'spores'),
  skylooks: looks('a fair morning', { hour: 10, weather: 'fair' }, 20),
  skydusk: looks('dusk', { hour: 18.9, day: 172, weather: 'fair' }, 285),
  skynight: looks('by the moon', { hour: 23.5, day: 172, weather: 'clear' }, 195),
};
