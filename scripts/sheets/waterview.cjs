// Water as it is drawn, and what falls from the sky: the open sea by wind, still and running water, other liquids, ice, and
// weather, in the looks that draw them otherwise. Lakes and rivers are pinned, so that the eye stands by them whatever the seed.
const isle = { place: 'island', seed: 4, size: 1024 }, small = { place: 'hills', seed: 3, size: 512, use: false };
const lake = { ...small, constraints: [{ place: 'lake', at: [0, 0], radius: 80 }] }, river = { ...small, constraints: [{ place: 'river', width: 11, line: [[-40, -256], [-46, -150], [10, -70], [30, 0], [-14, 80], [-30, 160], [10, 256]] }] };
const wind = (speed, to = [0.8, 0.6]) => ({ to, speed }), size = { w: 480, h: 300 };
const sea = [['calm', 1.5, 'clear'], ['wind', 9, 'fair'], ['storm', 19, 'gale']], looks = ['real', 'painted', 'toon'];
module.exports = {
  // from a swimmer's eye and from a mast, well outside the place: the sea there is the same sea
  'water-sea': { cols: 3, ...size, cells: [2, 50].flatMap((up) => sea.map(([what, speed, weather]) => ({ what: `${what}, ${up} m`, request: isle, look: 'real', quality: 'medium', state: { hour: 15, weather, wind: wind(speed), time: 40 }, eye: { at: [760, 200], up, way: 250, tilt: up > 9 ? -16 : -3 } }))) },
  'water-shore': { cols: 3, ...size, cells: looks.map((look) => ({ what: `the shore, ${look}`, request: isle, look, quality: 'medium', state: { hour: 10, weather: 'fair', wind: wind(6), time: 40 }, eye: { at: [420, 60], up: 9, to: [150, 0], tilt: -6 } })) },
  'water-still': { cols: 3, ...size, cells: [
    { what: 'a lake at dawn', request: lake, look: 'real', quality: 'high', state: { hour: 6.3, weather: 'clear', wind: wind(1), time: 40 }, eye: { at: [-97, 24], up: 1.8, way: 80, tilt: -4 } },
    { what: 'a river bend', request: river, look: 'real', quality: 'high', state: { hour: 11, weather: 'fair', wind: wind(3), time: 40 }, eye: { at: [15.9, 25.6], up: 2.4, way: 22, tilt: -12 } },
    { what: 'under water', request: { ...isle, waters: { clear: 16, tint: '#0d6f82' } }, look: 'real', quality: 'high', state: { hour: 12, weather: 'clear', wind: wind(4), time: 40 }, eye: { at: [44.5, 166], up: -2.2, way: 40, tilt: -6 } },
    { what: 'lava', request: { ...lake, waters: { of: 'lava', tint: '#ff5a10', clear: 0.1 } }, look: 'real', quality: 'medium', state: { hour: 20, weather: 'clear', wind: wind(3), time: 40 }, eye: { at: [-97, 24], up: 5, way: 80, tilt: -12 } },
    { what: 'a frozen lake', request: lake, look: 'real', quality: 'medium', state: { hour: 11, day: 20, ice: 0.3, snow: 0.05, weather: 'clear', wind: wind(4), time: 40 }, eye: { at: [-60, 20], up: 1.8, way: 80, tilt: -10 } },
    { what: 'tar', request: { ...lake, waters: { of: 'tar', tint: '#0d0b0a', clear: 0.05 } }, look: 'real', quality: 'medium', state: { hour: 15, weather: 'fair', wind: wind(3), time: 40 }, eye: { at: [-97, 24], up: 3, way: 80, tilt: -12 } },
  ] },
  'water-weather': { cols: 3, ...size, cells: [['downpour', 5], ['snow', 3], ['sandstorm', 14]].flatMap(([weather, speed]) => looks.map((look) => ({ what: `${weather}, ${look}`, request: river, look, quality: 'medium', state: { hour: 14, day: weather === 'snow' ? 15 : 190, weather, wind: wind(speed), time: 40 }, eye: { at: [15.9, 25.6], up: 1.8, way: 22, tilt: -6 } }))) },
};
