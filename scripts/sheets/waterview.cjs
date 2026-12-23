// Water as it is drawn, and what falls from the sky: the open sea by wind, still and running water, other liquids, ice, and
// weather, in the looks that draw them otherwise. Lakes and rivers are pinned, so that the eye stands by them whatever the seed.
const isle = { place: 'island', seed: 4, size: 1024 }, small = { place: 'hills', seed: 3, size: 512, use: false };
const lake = { ...small, constraints: [{ place: 'lake', at: [0, 0], radius: 80 }] }, river = { ...small, constraints: [{ place: 'river', width: 11, line: [[-40, -256], [-46, -150], [10, -70], [30, 0], [-14, 80], [-30, 160], [10, 256]] }] };
const falls = { place: 'falls', seed: 2 }, warm = (place) => ({ place, seed: 2 }), lava = { place: 'volcano', seed: 2, waters: { of: 'lava', tint: '#ff5a10', clear: 0.1 } };
const wind = (speed, to = [0.8, 0.6]) => ({ to, speed }), size = { w: 480, h: 300 };
const sea = [['calm', 1.5, 'clear'], ['wind', 9, 'fair'], ['storm', 19, 'gale']], looks = ['real', 'painted', 'toon'];
// so many metres down the river from the lip of the fall, where today's rules lay it
const FALL = (off) => [234 - 0.93 * off, 113 - 0.36 * off];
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
  // over pale sand the sea is turquoise and over the edge blue, from the air and from the beach, in each manner
  'water-warm': { cols: 3, ...size, cells: [
    { what: 'an atoll from the air', request: warm('atoll'), look: 'natural', quality: 'low', state: { hour: 8.5, weather: 'fair', time: 40 }, eye: { at: [-1043, 1043], up: 673, to: [0, 0] } },
    { what: 'a reef from the air', request: warm('reef'), look: 'natural', quality: 'low', state: { hour: 8.5, weather: 'fair', time: 40 }, eye: { at: [0, -737], up: 343, to: [0, 0] } },
    ...looks.slice(1).map((look) => ({ what: `a reef from the air, ${look}`, request: warm('reef'), look, quality: 'low', state: { hour: 8.5, weather: 'fair', time: 40 }, eye: { at: [0, -737], up: 343, to: [0, 0] } })),
    { what: 'the lagoon', request: warm('atoll'), look: 'real', quality: 'high', state: { hour: 11, weather: 'fair', time: 40 }, eye: { mark: 'beach', up: 2.2, tilt: -6 } },
    { what: 'open sea from the air', request: warm('ocean'), look: 'natural', quality: 'low', state: { hour: 8.5, weather: 'fair', time: 40 }, eye: { at: [2949, 0], up: 1289, to: [0, 0] } },
  ] },
  'water-falls': { cols: 3, ...size, cells: looks.flatMap((look) => [[95, 4, 17], [50, 3, 30]].map(([off, up, tilt]) => ({ what: `${off} m from a fall, ${look}`, request: falls, look, quality: 'medium', state: { hour: 11, weather: 'fair', time: 40 }, eye: { at: FALL(off), up, to: FALL(0), tilt } }))) },
  // what moves in it: one who wades, and a boat (which stands: its wake wants time to go by)
  'water-stirred': { cols: 3, ...size, cells: looks.map((look) => ({ what: `wading, ${look}`, request: isle, look, quality: 'high', state: { hour: 11, weather: 'fair', wind: wind(3), time: 40 }, eye: { at: [44.5, 166], up: 3.2, way: 40, tilt: -22 }, tread: [[47, 163, 0.5], [50, 158, 1.6]] })) },
  // what lies still or stiff: a marsh in summer, a lake of lava from its rim, a lake in the ice from above
  'water-stiff': { cols: 3, ...size, cells: [
    { what: 'a marsh', request: { place: 'marsh', seed: 2 }, look: 'natural', quality: 'medium', state: { hour: 11, day: 190, weather: 'fair', time: 40 }, eye: { at: [345, -385], up: 2.5, to: [373, -421], tilt: -10 } },
    { what: 'lava', request: lava, look: 'natural', quality: 'medium', state: { hour: 18, weather: 'fair', time: 40 }, eye: { mark: 'summit', up: 120, to: [0, 0] } },
    { what: 'a lake in the ice', request: { place: 'lakeland', seed: 2 }, look: 'natural', quality: 'medium', state: { hour: 11, day: 20, ice: 0.3, snow: 0.12, weather: 'fair', time: 40 }, eye: { at: [-700, 680], up: 45, to: [-574, 680] } },
  ] },
  'water-weather': { cols: 3, ...size, cells: [['downpour', 5], ['snow', 3], ['sandstorm', 14]].flatMap(([weather, speed]) => looks.map((look) => ({ what: `${weather}, ${look}`, request: river, look, quality: 'medium', state: { hour: 14, day: weather === 'snow' ? 15 : 190, weather, wind: wind(speed), time: 40 }, eye: { at: [15.9, 25.6], up: 1.8, way: 22, tilt: -6 } }))) },
};
