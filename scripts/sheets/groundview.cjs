// The ground as it is drawn: underfoot, on a cliff, at a shore, from far off, at every level of its tiles, in every look, by day and by evening.
const hills = { place: 'hills', seed: 3 }, isle = { place: 'island', seed: 2 }, clear = (hour, more) => ({ hour, weather: 'clear', ...more }), low = { at: [0, 100], up: 1.7, way: 200, tilt: -12 }, shore = { at: [-402, 294], up: 1.7, way: 262, tilt: -8 };
const c = (what, request, eye, more) => ({ what, request, look: 'real', eye, state: clear(10), ...more });
module.exports = {
  groundview: { cols: 3, w: 480, h: 304, cells: [
    c('underfoot', hills, low),
    c('in the evening', hills, low, { state: clear(19) }),
    c('after rain', hills, low, { state: { hour: 12, weather: 'rain', wet: 1 } }),
    c('under snow', hills, low, { state: clear(11, { day: 20, snow: 0.25 }) }),
    c('a cliff', isle, { at: [674, -27], up: 2, way: 217, tilt: 12 }),
    c('a shore', isle, shore),
    c('from 200 m', hills, { at: [0, 420], up: 200, to: [0, 0] }),
    c('an island from the sea', isle, { at: [900, 900], up: 60, to: [0, 0] }),
    c('on a telephone', hills, low, { quality: 'phone' }),
  ] },
  groundlooks: { cols: 3, w: 480, h: 304, cells: ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'].map((look) => c(look, isle, shore, { look })) },
};
