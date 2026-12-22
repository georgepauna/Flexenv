// Land as it was raised and worn, with nothing on it that hides its shape: from the air, and from a man's height.
const at = (hour) => ({ day: 172, hour, weather: 'clear' }), hills = (seed, more = {}) => ({ place: 'hills', seed, ...more }), island = (seed, more = {}) => ({ place: 'island', seed, ...more });
module.exports = {
  land: { cols: 2, w: 720, h: 420, cells: [
    { what: 'hills from the air, light from the side', request: hills(2), eye: { at: [0, 620], up: 260, to: [0, 0] }, state: at(7) },
    { what: 'hills across a valley', request: hills(2), eye: { at: [40, 200], up: 60, to: [-60, -200] }, state: at(8) },
    { what: 'high hills', request: hills(3, { params: { relief: 130 } }), eye: { at: [0, 560], up: 240, to: [0, 0] }, state: at(7) },
    { what: 'and what lies past their edge', request: hills(3, { params: { relief: 130 } }), eye: { at: [380, 380], up: 170, way: 135, tilt: -9 }, state: at(8) },
    { what: 'an island', request: island(2, { params: { peak: 380 } }), eye: { at: [900, 1100], up: 480, to: [0, 0] }, state: at(8) },
    { what: 'its mountain from its shore', request: island(2, { params: { peak: 380 } }), eye: { at: [0, 520], up: 12, to: [0, 0], tilt: 14 }, state: at(9) },
  ] },
};
