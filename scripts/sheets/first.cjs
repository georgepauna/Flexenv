const LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'];
const looks = (request, eye, more = {}) => ({ cols: 3, w: 560, h: 350, cells: LOOKS.map((look) => ({ what: look, look, request, eye, ...more })) });
module.exports = {
  first: { cols: 2, w: 640, h: 400, cells: [
    { what: 'hills, from a man\'s height', request: { place: 'hills', seed: 3 } },
    { what: 'hills, from the air', request: { place: 'hills', seed: 3 }, eye: { at: [0, 500], up: 180, to: [0, 0] } },
    { what: 'island, from the air', request: { place: 'island', seed: 3, world: 'southseas' }, eye: { at: [0, 1200], up: 420, to: [0, 0] } },
    { what: 'rocks and trees', row: { kinds: ['oak', 'pine', 'boulder'], variants: [0, 1] } },
  ] },
  looks: looks({ place: 'hills', seed: 3 }, { at: [0, 100], up: 2, way: 20 }),
};
