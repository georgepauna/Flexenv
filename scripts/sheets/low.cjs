// What is neither a tree nor grass: palms, shrubs, great leaves, succulents, canes and dead wood, in rows by look, by level and by season.
const KINDS = {
  'heads of leaves': ['palm', 'datepalm', 'treefern', 'cycad'],
  'canes and candelabra': ['bamboo', 'horsetail', 'saguaro', 'joshua'],
  'shrubs of the north': ['hazel', 'hawthorn', 'elder', 'holly', 'juniper'],
  'moor and tundra': ['gorse', 'broom', 'heather', 'bilberry', 'dwarfbirch', 'dwarfwillow'],
  'dry and southern shrubs': ['oleander', 'creosote', 'thornbush', 'seagrape', 'sage', 'lavender'],
  'bramble, tumbleweed, hedge': ['bramble', 'tumbleweed', 'hedgebush'],
  'great leaves': ['banana', 'elephantear', 'cycadlow', 'fern', 'bracken'],
  'dry country': ['yucca', 'aloe', 'agave', 'pricklypear', 'barrelcactus'],
  'lying and dead': ['log', 'driftwood', 'stump', 'termites'],
};
const inLook = (look) => ({ cols: 3, w: 620, h: 360, cells: Object.entries(KINDS).map(([what, kinds]) => ({ what: `${what}, ${look}`, look, row: { kinds, variants: [0] } })) });
const levels = (look, rows) => ({ cols: 3, w: 620, h: 340, cells: rows.flatMap((what) => [0, 1, 2].map((lod) => ({ what: `${what}, ${look}, level ${lod}`, look, row: { kinds: KINDS[what], variants: [1], lod } }))) });
const turning = ['hazel', 'hawthorn', 'elder', 'broom', 'bracken', 'lavender', 'heather', 'bilberry', 'dwarfbirch'];
module.exports = {
  lowreal: inLook('real'),
  lownatural: inLook('natural'),
  lowpainted: inLook('painted'),
  lowink: inLook('ink'),
  lowtoon: inLook('toon'),
  lowlowpoly: inLook('lowpoly'),
  // a change of level should be hard to see from as far off as it happens
  lowlevels: levels('natural', Object.keys(KINDS)),
  lowlevelstoon: levels('toon', Object.keys(KINDS)),
  lowvariants: { cols: 2, w: 900, h: 340, cells: [['palm'], ['bamboo'], ['joshua'], ['hazel'], ['pricklypear'], ['thornbush']].map((kinds) => ({ what: `five of ${kinds[0]}`, row: { kinds, variants: [0, 1, 2, 3, 4] } })) },
  // the whole year, near by and across a clearing
  lowseasons: { cols: 2, w: 760, h: 300, cells: [110, 225, 290, 15].flatMap((day) => [0, 1].map((lod) => ({ what: `day ${day} of the year, level ${lod}`, state: { day }, row: { kinds: turning, variants: [1], lod } }))) },
};
