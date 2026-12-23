// The sky through a day, in every weather and every look, over land.
const HILLS = { place: 'hills', seed: 3 }, ISLAND = { place: 'island', seed: 3, world: 'southseas' }, LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'];
const over = { mark: 'view', up: 20, tilt: 13, fov: 65 }, beach = { mark: 'beach', up: 4, tilt: 11, fov: 65 };
const sheet = (cells) => ({ cols: 3, w: 560, h: 350, cells: cells.map((c) => ({ quality: 'low', request: HILLS, ...c, state: { day: 172, weather: 'fair', ...c.state }, eye: { ...over, ...c.eye } })) });
// (from the sun in the morning, across it at noon, into it from the afternoon on)
const day = (request, eye) => sheet([[9, 290], [12, 20], [17.5, 280], [19.3, 300], [20.05, 305], [20.6, 310]].map(([hour, way]) => ({ what: `${hour} h`, request, state: { hour }, eye: { ...eye, way } })));
const weathers = (...names) => sheet(names.map((weather) => ({ what: weather, state: { hour: 10.5, weather }, eye: { way: 130 } })));
const looks = (what, state, way) => sheet(LOOKS.map((look) => ({ what: `${look}, ${what}`, look, state, eye: { way } })));
module.exports = {
  skyhills: day(HILLS, over),
  skyisland: day(ISLAND, beach),
  skyweathers: weathers('clear', 'fair', 'cloudy', 'overcast', 'rain', 'storm'),
  skyhazes: weathers('mist', 'fog', 'haze', 'dust', 'smog', 'snow'),
  skylooks: looks('a fair morning', { hour: 10 }, 290),
  skydusk: looks('dusk', { hour: 19.5 }, 303),
  skynight: looks('by the moon', { hour: 23.5, weather: 'clear' }, 195),
  // how far one sees from the air
  skyfar: sheet(['clear', 'fair', 'cloudy', 'overcast', 'haze', 'rain'].map((weather) => ({ what: weather, request: { place: 'range', seed: 2 }, state: { hour: 10, weather }, eye: { mark: 'summit', up: 600, way: 30, tilt: -8 } }))),
  skyworlds: sheet(['rust', 'twins', 'ringed', 'airless', 'locked', 'violet'].map((heavens, i) => ({ what: heavens, request: { ...HILLS, heavens }, state: { hour: [16, 17.4, 14, 10, 10, 19][i] }, eye: { way: [250, 280, 320, 100, 20, 290][i], tilt: 20 } }))),
};
