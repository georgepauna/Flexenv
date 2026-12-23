// What stands on the land as the view draws it: woods from inside, from their edge and from the air, grass at the foot, rocks on a slope.
const climate = (warmth, swing, rain, latitude) => ({ warmth, swing, rain, latitude });
const wild = (seed, c, biome, more = {}) => ({ place: 'hills', seed, size: 512, climate: c, use: false, country: { biomes: [biome] }, ...more });
const WOOD = wild(5, climate(9, 9, 0.62, 48), 'woodland'), MEADOW = wild(3, climate(9, 9, 0.45, 48), 'grassland'), BOREAL = wild(7, climate(2, 13, 0.65, 62), 'boreal', { size: 1024 }), SAVANNA = wild(9, climate(25, 4, 0.33, 4), 'savanna'), JUNGLE = wild(11, climate(26, 2, 0.95, 2), 'jungle');
const ROCKY = wild(4, climate(3, 10, 0.55, 46), 'alpine', { params: { relief: 235 } }), MARSH = wild(6, climate(10, 9, 0.8, 50), 'marsh');
const fair = { hour: 10, weather: 'fair' }, eye = { at: [10, 60], up: 1.7, way: 25, tilt: -3 }, meadow = { at: [60, 60], up: 1.7, way: 200, tilt: -4 }, air = { at: [0, 330], up: 110, to: [0, -60] };
const cell = (what, request, e, more = {}) => ({ what, request, eye: e, state: fair, look: 'natural', quality: 'medium', ...more });
// (all that stands at one level and no other: a machine to which everything is near, or nothing)
const only = (...plants) => ({ id: 'medium', texture: 256, ground: 96, plants, far: 1600, grass: 45, thick: 0.6, shadow: 2048, shade: 180, clouds: 0, mirror: false, finish: true, calls: 1200, spare: 5 });
const LEVELS = [['level 0', only(300, 400, 500)], ['level 1', only(0, 300, 500)], ['level 2', only(0, 0, 500)], ['pictures', only(0, 0, 0.01)]], PARK = wild(5, climate(9, 9, 0.5, 48), 'parkland'), group = { at: [60, 150], up: 7, to: [60, 80], tilt: 0, fov: 50 };
module.exports = {
  plantview: { cols: 2, w: 560, h: 330, cells: [
    cell('inside a wood', WOOD, eye), cell('a meadow from under a tree', MEADOW, meadow), cell('a rocky slope', ROCKY, { ...eye, tilt: 3 }), cell('savanna', SAVANNA, eye), cell('rain forest', JUNGLE, eye), cell('reeds by the water', MARSH, { at: [-112, -64], up: 1.7, way: 150, tilt: -4 }),
  ] },
  plantair: { cols: 2, w: 640, h: 380, cells: [cell('some ten thousand trees from the air', BOREAL, air), cell('by level: red, orange, yellow, and blue what is a picture', BOREAL, air, { levels: true })] },
  plantlevels: { cols: 2, w: 560, h: 330, cells: LEVELS.map(([what, quality]) => cell(what, PARK, group, { quality })) },
  plantedge: { cols: 2, w: 620, h: 380, cells: [
    cell('40 m before the edge of the place, looking out', { place: 'hills', seed: 2 }, { at: [470, 60], up: 1.7, way: 90 }), cell('over the edge from 60 m up', { place: 'hills', seed: 2 }, { at: [420, 60], up: 60, to: [620, 60] }),
    cell('a wood of 512 m from the air: it ends 256 m from the middle, and nobody sees where', WOOD, { at: [0, 330], up: 140, to: [0, -60] }), cell('along the edge', WOOD, { at: [254, 60], up: 3, way: 0 }),
  ] },
  plantlooks: { cols: 3, w: 480, h: 300, cells: ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'].map((look) => cell(look, MEADOW, meadow, { look })) },
  plantquality: { cols: 2, w: 560, h: 330, cells: ['phone', 'low', 'medium', 'high'].map((quality) => cell(quality, WOOD, eye, { quality })) },
  plantyear: { cols: 2, w: 560, h: 330, cells: [['spring', 110], ['summer', 190], ['autumn', 290], ['winter', 15]].map(([what, day]) => cell(what, WOOD, { at: [10, 60], up: 24, way: 25, tilt: -9 }, { state: { ...fair, day } })) },
};
