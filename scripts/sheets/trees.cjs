// Trees in rows on plain ground: every kind, one row to a look, the three levels beside each other, and the year.
const GROUPS = [
  ['oak', 'beech', 'maple', 'linden'], ['birch', 'ash', 'rowan', 'alder', 'redmaple'], ['willow', 'poplar', 'plane', 'ginkgo'], ['apple', 'cherry', 'olive', 'dragontree', 'mangrove'],
  ['eucalyptus', 'teak', 'kapok'], ['acacia', 'baobab', 'fig'], ['spruce', 'fir', 'larch', 'pine', 'cypress'], ['stonepine', 'cedar', 'yew', 'araucaria'], ['sequoia', 'greatoak'], ['deadtree', 'snag', 'burnttree'],
];
const LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'], SOME = ['oak', 'birch', 'spruce', 'stonepine', 'acacia'], FAR = ['oak', 'birch', 'willow', 'spruce', 'cedar', 'acacia'];
const YEAR = [['spring', 110], ['summer', 190], ['autumn', 290], ['winter', 15]];
module.exports = {
  trees: { cols: 2, w: 900, h: 330, cells: GROUPS.map((kinds) => ({ what: kinds.join(', '), look: 'natural', row: { kinds, variants: [0, 1, 2] } })) },
  treelooks: { cols: 2, w: 900, h: 330, cells: LOOKS.map((look) => ({ what: look, look, row: { kinds: SOME, variants: [0, 1] } })) },
  treelevels: { cols: 3, w: 620, h: 220, cells: LOOKS.filter((look) => look !== 'real').flatMap((look) => [0, 1, 2].map((lod) => ({ what: `${look}, level ${lod}`, look, row: { kinds: FAR, lod } }))) },
  treeyear: { cols: 2, w: 900, h: 260, cells: ['natural', 'toon'].flatMap((look) => YEAR.map(([what, day]) => ({ what: `${look}, ${what}`, look, state: { day }, row: { kinds: ['oak', 'birch', 'larch', 'cherry', 'ginkgo', 'spruce'] } }))) },
};
