// What grows low: every grass, crop, flower, water plant and plant of no world of ours, in rows by look and by level, and as a sward.
const KINDS = {
  grass: ['turf', 'meadowgrass', 'drytuft', 'tussock', 'marram', 'sedge', 'ricegrass'],
  crops: ['wheat', 'barley', 'rice', 'maize', 'vines', 'cabbages'],
  'small flowers': ['daisies', 'poppies', 'buttercups', 'bluebells', 'clover', 'edelweiss', 'yarrow', 'desertbloom', 'cottongrass'],
  'tall flowers': ['foxglove', 'lupin', 'fireweed', 'sunflowers'],
  'small things': ['mushrooms', 'toadstools', 'clubmoss', 'lilypads', 'glowbuds'],
  'by water': ['reeds', 'cattails', 'papyrus', 'sedgeclump', 'marramclump'],
  'under water': ['kelp', 'seagrass', 'coralfan', 'coralhead', 'coralbranch'],
  'trees of another world': ['capstalk', 'bulbtree', 'tendril', 'spiretree', 'crystaltree'],
  'low things of another world': ['pods', 'coilfern', 'glowcap'],
};
const inLook = (look) => ({ cols: 3, w: 620, h: 360, cells: Object.entries(KINDS).map(([what, kinds]) => ({ what: `${what}, ${look}`, look, row: { kinds, variants: [1] } })) });
const some = ['meadowgrass', 'daisies', 'poppies', 'foxglove', 'wheat', 'reeds'];
module.exports = {
  groundreal: inLook('real'),
  groundnatural: inLook('natural'),
  groundpainted: inLook('painted'),
  groundink: inLook('ink'),
  groundtoon: inLook('toon'),
  groundlowpoly: inLook('lowpoly'),
  // the same six plants at each level: a change of level should be hard to see from as far off as it happens
  groundlevels: { cols: 3, w: 620, h: 360, cells: ['real', 'painted', 'toon'].flatMap((look) => [0, 1, 2].map((lod) => ({ what: `${look}, level ${lod}`, look, row: { kinds: some, variants: [2], lod } }))) },
  groundtrees: { cols: 3, w: 620, h: 360, cells: ['natural', 'toon'].flatMap((look) => [0, 1, 2].map((lod) => ({ what: `${look}, level ${lod}`, look, row: { kinds: KINDS['trees of another world'], variants: [3], lod } }))) },
  groundseasons: { cols: 2, w: 700, h: 360, cells: [110, 200, 290, 15].map((day) => ({ what: `day ${day} of the year`, state: { day }, row: { kinds: ['meadowgrass', 'daisies', 'bluebells', 'cottongrass', 'wheat', 'vines', 'reeds'], variants: [1] } })) },
  // what the sea covers, from under it: `up` is told from the water's face
  reef: { cols: 2, w: 640, h: 400, cells: ['real', 'toon'].map((look) => ({ what: `a reef from under water, ${look}`, look, quality: 'low', state: { day: 172, hour: 11, weather: 'clear' }, request: { place: 'reef', seed: 2 }, eye: { at: [-96, -96], up: -2.6, way: 60, tilt: -14 } })) },
  // grass as it is met: land under it, and nothing in the way
  sward: { cols: 2, w: 720, h: 380, cells: ['natural', 'toon'].map((look) => ({ what: `meadows, ${look}`, look, state: { hour: 10, weather: 'fair' }, request: { place: 'hills', seed: 3, size: 256, use: false, country: { biomes: ['grassland'] }, climate: { warmth: 9, swing: 9, rain: 0.45, latitude: 48 } }, eye: { at: [10, 60], up: 1.8, way: 25 } })) },
};
