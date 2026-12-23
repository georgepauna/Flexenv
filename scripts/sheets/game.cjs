// What a game is told, seen: where it says one begins and what is worth looking at, and works, with `floorAt` under the eye and the wall, the cellar and the pond where `collidersIn` and `ledgesIn` have them.
const sq = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
// a yard held up by a wall with a hole left in it for a cellar, a pond beside, and the way that comes to its gate
const works = [
  { id: 'yard', kind: 'level', outline: sq(0, 0, 24, 18), skirt: 0, wall: 'limestone' },
  { id: 'yard/clear', of: 'yard', kind: 'clear', outline: [[sq(0, 0, 24, 18)], [sq(20, -14, 30, 22)]], margin: 3 },
  { id: 'yard/cellar', of: 'yard', kind: 'pit', outline: sq(-5, -2, 7, 5), depth: 2.4 },
  { id: 'pond', kind: 'pool', outline: sq(24, 3, 12, 10), depth: 1.2, edge: 0, wall: 'granite' },
  { id: 'lane', kind: 'way', line: [[-70, 46], [-40, 34], [-18, 22], [0, 14], [22, 18], [60, 40]], width: 3.5, skirt: { slope: 32 }, surface: 'track', grade: 0.15, even: 0.6 },
];
const cell = (what, eye, more = {}) => ({ what, request: { place: 'hills', seed: 3, size: 512, use: false, works }, eye, state: { day: 172, hour: 9.5, weather: 'fair' }, quality: 'low', ...more }), mark = (what, place, id) => ({ what, request: { place, seed: 3, size: 1024 }, eye: { mark: id }, state: { day: 172, hour: 9.5, weather: 'fair' }, quality: 'low' });
module.exports = {
  game: { cols: 3, w: 480, h: 300, cells: [
    mark('where one begins in a valley: `spawn`', 'valley', 'spawn'),
    mark('the best of its views: `view1`', 'valley', 'view1'),
    cell('a yard with its wall, its cellar and its lane', { at: [12, 34], up: 12, to: [3, 0], tilt: -20 }),
    cell('the same for a cartoon', { at: [12, 34], up: 12, to: [3, 0], tilt: -20 }, { look: 'toon' }),
    cell('its wall from below: a ledge to get up onto', { at: [21, -17], up: 1.7, to: [10, -6], tilt: -2 }),
    cell('the hole left for a cellar: what stands in it brings its sides', { at: [3, 3], up: 1.7, to: [-6, -3], tilt: -18 }),
  ] },
};
