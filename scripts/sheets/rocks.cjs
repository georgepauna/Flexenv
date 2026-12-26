// Rocks: what they are, of stones that suit them; each look's hand on them; their three levels; the same bones in other stones.
const LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'], THREE = [0, 1, 2];
const GREAT = [['crag', 'granite'], ['tor', 'granite'], ['outcrop', 'limestone'], ['hoodoo', 'redrock'], ['spire', 'limestone'], ['arch', 'sandstone'], ['stack', 'chalk'], ['column', 'basalt'], ['coralrock', 'reef']];
const SMALL = [['boulder', 'granite'], ['slab', 'slate'], ['crystal', 'granite'], ['rubble', 'limestone'], ['shingle', 'granite'], ['drystone', 'granite']];
const ICE = ['serac', 'iceblock', 'iceberg', 'floe', 'drift', 'iceshard'];
const cell = (kind, stone, more = {}, row = {}) => ({ what: `${kind}, ${stone}`, look: 'natural', ...more, row: { kinds: [kind], variants: THREE, stone, ...row } });
const ORES = [['granite', 'copper'], ['granite', 'tin'], ['limestone', 'iron'], ['chalk', 'flint']], BEAR = ['boulder', 'crag', 'outcrop', 'tor'];
module.exports = {
  rocks: { cols: 3, w: 620, h: 330, cells: [...GREAT, ...SMALL].map(([k, s]) => cell(k, s)).concat(cell('cobble', 'granite', { what: 'cobble, shard, granite' }, { kinds: ['cobble', 'shard'], variants: [0, 1, 2, 3] })) },
  'rocks-ice': { cols: 2, w: 760, h: 360, cells: ICE.map((k) => cell(k, 'ice')) },
  'rocks-looks': { cols: 6, w: 330, h: 300, cells: [['boulder', 'granite'], ['crag', 'granite'], ['tor', 'granite'], ['arch', 'sandstone'], ['stack', 'limestone']].flatMap(([k, s]) => LOOKS.map((look) => cell(k, s, { what: `${k}, ${look}`, look }, { variants: [1] }))) },
  'rocks-levels': { cols: 3, w: 480, h: 280, cells: [['boulder', 'granite'], ['crag', 'granite'], ['spire', 'limestone'], ['arch', 'sandstone'], ['column', 'basalt'], ['iceberg', 'ice'], ['shingle', 'granite']].flatMap(([k, s]) => THREE.map((lod) => cell(k, s, { what: `${k}, level ${lod}` }, { variants: [1, 2], lod }))) },
  'rocks-ore': { cols: 4, w: 460, h: 300, cells: [...ORES, ['slate', 'copper'], ['slate', 'tin'], ['sandstone', 'iron'], ['redrock', 'copper']].flatMap(([s, ore]) => BEAR.map((k) => cell(k, s, { what: `${k}, ${s}, ${ore}` }, { variants: k === 'boulder' ? [0, 1] : [1], ore }))) },
  'rocks-ore-looks': { cols: 6, w: 330, h: 300, cells: ORES.flatMap(([s, ore]) => LOOKS.map((look) => cell('boulder', s, { what: `${ore}, ${look}`, look }, { variants: [1], ore }))) },
  'rocks-ore-levels': { cols: 3, w: 480, h: 280, cells: ORES.flatMap(([s, ore]) => THREE.map((lod) => cell('crag', s, { what: `${ore}, level ${lod}` }, { kinds: ['boulder', 'crag'], variants: [1], lod, ore }))) },
  'rocks-stones': { cols: 4, w: 460, h: 300, cells: ['granite', 'limestone', 'sandstone', 'slate', 'basalt', 'chalk', 'lava', 'redrock'].map((s) => cell('crag', s, { what: s }, { kinds: ['crag', 'boulder'], variants: [1] })) },
};
