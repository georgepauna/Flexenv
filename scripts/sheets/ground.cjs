// The ground and what was done to it, seen from near and from far. The works stand where they are put whatever the land under them
// has become; a cell that looks at a river looks at it from high enough to find it.
const box = ([x, z], w, d, turn = 0) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn)]);
const ring = ([x, z], a, b, n = 24) => Array.from({ length: n }, (_, k) => [x + a * Math.cos((k / n) * 2 * Math.PI), z + b * Math.sin((k / n) * 2 * Math.PI)]);
const hills = (...works) => ({ place: 'hills', seed: 3, works }), clear = (id, outline) => ({ id: `${id}/clear`, of: id, kind: 'clear', outline: [[outline]] }), state = { hour: 10, weather: 'fair' }, quality = 'low';
const ROAD = { id: 'road', kind: 'way', line: [[80, 90], [130, 60], [180, 30], [232, 2], [290, 0], [340, 30], [400, 40]], width: 6, skirt: { slope: 30 }, surface: 'track', grade: 0.1 };
const HAIRPINS = { id: 'pins', kind: 'way', line: [[-40, 60], [40, 70], [90, 60], [94, 70], [40, 86], [-10, 90], [-12, 100], [60, 112]], width: 5, skirt: { slope: 38 }, surface: 'gravel', grade: 0.12 };
const RING = { id: 'ring', kind: 'way', line: ring([0, 0], 70, 42), width: 9, loop: true, skirt: { slope: 30 }, surface: 'asphalt', grade: 0.09, bank: Array(24).fill(0.18) };
const PAD = [{ id: 'pad', kind: 'level', outline: box([0, 0], 26, 18, 0.4), skirt: { slope: 32 } }, { id: 'floor', kind: 'lay', outline: [[box([0, 0], 26, 18, 0.4)]], surface: 'paving' }];
const STEPS = [0, 1, 2].flatMap((k) => { const o = box([Math.sin(0.1) * (k * 13 - 13), Math.cos(0.1) * (k * 13 - 13)], 40 - k * 6, 13, 0.1); return [{ id: `step${k}`, kind: 'level', outline: o, skirt: 0, wall: 'limestone' }, clear(`step${k}`, o)]; });
const PIT = [{ id: 'yard', kind: 'level', outline: box([0, 0], 22, 16, 0.5), skirt: { slope: 30 } }, clear('yard', box([0, 0], 22, 16, 0.5)), { id: 'cellar', kind: 'pit', outline: box([0, 0], 9, 6, 0.5), depth: 2.6 }];
const DUG = [{ id: 'pond', kind: 'pool', outline: ring([-14, 0], 13, 8), depth: 1.6, edge: 3 }, { id: 'ditch', kind: 'channel', line: [[8, -40], [12, 0], [6, 45]], width: 2, depth: 1.2, sides: 2, water: 0.5 }, { id: 'basin', kind: 'pool', outline: box([28, 0], 12, 18, 0.2), depth: 2, edge: 0, wall: 'limestone' }];
const all = [ROAD, ...PAD, HAIRPINS], from = (up, to = [0, 0], at = [to[0] - 6, to[1] + up * 1.6]) => ({ at, up, to });
module.exports = {
  works: { cols: 2, w: 720, h: 420, cells: [
    { what: 'a level on a slope, and how it falls back to the land', request: hills(...PAD), eye: from(16), state, quality },
    { what: 'terraces that walls hold', request: hills(...STEPS), eye: from(18), state, quality },
    { what: 'a cellar open to the sky, cut along its outline', request: hills(...PIT), eye: from(11), state, quality },
    { what: 'a pond, a ditch and a basin with walls', request: hills(...DUG), eye: from(26), state, quality },
    { what: 'a road over the hills, open where it comes to a stream', request: hills(ROAD), eye: from(45, [232, 2]), state, quality },
    { what: 'the same by a ford', request: hills({ ...ROAD, over: 'ford' }), eye: from(14, [232, 2]), state, quality },
    { what: 'hairpins', request: hills(HAIRPINS), eye: from(45, [30, 85], [30, 170]), state, quality },
    { what: 'a ring that leans in its bends', request: hills(RING), eye: from(38), state, quality },
  ] },
  ground: { cols: 2, w: 720, h: 420, cells: [
    { what: 'the bank of a stream, from a man\'s height', request: hills(), eye: { at: [226, 14], up: 1.7, to: [236, -12] }, state, quality },
    { what: 'a stream from the air', request: hills(), eye: from(40, [232, 2]), state, quality },
    { what: 'where it comes to its lake', request: hills(), eye: from(40, [320, -110]), state, quality },
    { what: 'a lake and its shore', request: hills(), eye: from(5, [244, -330]), state, quality },
    { what: 'works from far off, on coarse tiles', request: hills(...all), eye: from(160, [120, 40]), state, quality },
    { what: 'an island and the sea', request: { place: 'island', seed: 3 }, eye: from(420), state, quality },
  ] },
};
