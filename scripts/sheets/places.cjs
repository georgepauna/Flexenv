// Every kind of place twice: from the air, and from where one would stop and look. Six places a sheet, `places-valleys` and so on; where to
// stand is in places.json, which `npx tsx scripts/support/views.ts` writes.
const { seed, views } = require('./places.json'), at = (hour) => ({ day: 172, hour, weather: 'fair' });
const GROUPS = {
  green: ['hills', 'downs', 'meadow', 'plains', 'steppe', 'moor'],
  valleys: ['valley', 'river', 'greatriver', 'highlands', 'lakeland', 'jungle'],
  wet: ['delta', 'marsh', 'oasis', 'savanna', 'reef', 'ocean'],
  shores: ['coast', 'bay', 'cliffs', 'island', 'archipelago', 'atoll'],
  mountains: ['range', 'plateau', 'fjord', 'falls', 'gorge', 'volcano'],
  bare: ['glacier', 'icefield', 'dunes', 'mesa', 'canyon', 'badlands'],
  strange: ['karst', 'craters', 'crater', 'spires'],
};
module.exports = Object.fromEntries(Object.entries(GROUPS).map(([name, places]) => [`places-${name}`, { cols: 4, w: 420, h: 270, cells: places.flatMap((place) => {
  const { air, eye } = views[place], request = { place, seed };
  return [
    { what: `${place}, from the air`, request, eye: { ...air, to: [0, 0] }, look: 'natural', quality: 'low', state: at(8.5) },
    { what: `${place}, standing in it`, request, eye: { ...eye, up: 1.7 }, look: 'natural', quality: 'low', state: at(9.5) },
  ];
}) }]));
