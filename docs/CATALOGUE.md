# What there is

Written by `npm run catalogue` from the registries: change those, not this. Shares are out of a hundred. Metres, degrees Celsius; damp and rain go from 0 to 1.

|  | How many | Asked for as |
| --- | --- | --- |
| [Places](#places) | 40 | `place`, with `params` |
| [Worlds](#worlds) | 25 | `world` |
| [Kinds of country](#kinds-of-country) | 57 | `country.biomes`, `zones[].biomes` |
| [Plants](#plants) | 129 | `country.stand` |
| [Rocks and stones](#rocks-and-stones) | 23 | `country.stand.rocks`, `.stones` |
| [Surfaces](#surfaces) | 75 | `works[].surface`, `country.stone` |
| [Looks](#looks) | 7 | `look` |
| [Weathers](#weathers) | 22 | `state.weather` |
| [Skies](#skies) | 7 | `heavens`: `HEAVENS.<name>` |
| [Qualities](#qualities) | 5 | `quality` of a view |

## Places

A kind of place, and what of it can be pinned (a number), narrowed (`[least, most]`) or left to the seed.

### Hills: `hills`

Rolling country with streams between. 256 to 4096 m a side, 1024 where none is asked. Worlds: `stoneage`, `classical`, `ironage`, `medieval`, `eastasia`, `southasia`, `renaissance`, `gaslight`, `modern`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | From the valleys to the tops, metres | 45 to 120 |
| `broad` | From one top to the next, metres | 360 to 620 |
| `lie` | How they lie: `open` all over, `vale` on both sides of a stream's valley, `ridge` about one long hill, `bowl` round a hollow with a way out | `open`, `vale`, `ridge`, `bowl` |
| `pond` | Whether a pond lies among them | yes or no (yes 40 in 100) |

### Valley: `valley`

A river on a level floor between two high sides. 512 to 8192 m a side, 2048 where none is asked. Worlds: `stoneage`, `ironage`, `medieval`, `norse`, `fantasy`, `steppe`, `eastasia`, `renaissance`, `gaslight`, `modern`, `wasteland`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `walls` | From the river to the shoulders on both sides, metres | 130 to 330 |
| `floor` | How wide the level floor is, metres | 230 to 480 |
| `river` | How wide the river is, metres | 7 to 20 |
| `lie` | What shape it has: `through` from side to side, `meeting` where another valley comes in, `head` where it begins under high ground | `through`, `meeting`, `head` |

### Plains: `plains`

Level country to the skyline, a slow river, and a low rise to see it from. 512 to 8192 m a side, 2048 where none is asked. Worlds: `firstcities`, `steppe`, `southasia`, `africa`, `americas`, `frontier`, `interwar`, `modern`, `wasteland`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | From the low ground to the rises, metres | 5 to 18 |
| `river` | How wide the river is, metres; 0 for none | 5 to 24 |
| `rise` | What stands out of it: `bluff` a step beside the river, `knolls` a few low hills, `ridge` one long back | `bluff`, `knolls`, `ridge` |

### Steppe: `steppe`

Grass to the skyline, a cold river in its trench, mountains far off. 1024 to 16384 m a side, 4096 where none is asked. Worlds: `stoneage`, `steppe`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | From the hollows to the backs of the swells, metres | 10 to 32 |
| `river` | How wide the river is, metres; 0 for none | 8 to 26 |
| `mounds` | How many burial mounds stand on the high ground | 2 to 6 |
| `crags` | Whether a hill of bare rock stands out of the grass | yes or no (yes 60 in 100) |

### Downs: `downs`

Chalk hills: smooth dry valleys behind, a steep green scarp in front and a clay vale at its foot. 512 to 4096 m a side, 2048 where none is asked. Worlds: `ironage`, `medieval`, `interwar`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `scarp` | How high the scarp stands over the vale, metres | 70 to 150 |
| `combes` | How many dry valleys run down the long slope behind it | 3 to 5 |

### Moor: `moor`

High bare backs of heath, black pools between them, a crown of rock on the tops. 512 to 4096 m a side, 2048 where none is asked. Worlds: `ironage`, `gaslight`, `gothic`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | From the bogs to the tops, metres | 70 to 170 |
| `wet` | How much stands in pools, 0 to 1 | 0.3 to 0.9 |
| `edge` | Whether it ends on one side in a long step down | yes or no (yes 45 in 100) |

### Savanna: `savanna`

A great level of grass, hills of piled rock out of it, and a water hole all ways lead to. 512 to 8192 m a side, 2048 where none is asked. Brings its own weather: 18 to 30 °C, rain 0.2 to 0.5. Worlds: `africa`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `koppies` | How many hills of piled rock stand on it | 2 to 5 |
| `high` | How high they stand, metres | 18 to 55 |
| `hole` | Metres across the water hole; 0 for none | 50 to 120 |
| `river` | Whether a river comes through it, brown and slow | yes or no (yes 50 in 100) |

### Jungle: `jungle`

Steep little hills under a shut forest, a brown river, and a clearing beside it. 512 to 4096 m a side, 2048 where none is asked. Brings its own weather: 20 to 30 °C, rain 0.62 to 1. Worlds: `southasia`, `africa`, `americas`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | From the river to the tops, metres | 60 to 170 |
| `river` | How wide the river is, metres | 12 to 36 |
| `clearings` | How many clearings there are in the forest | 1 to 3 |

### Meadow: `meadow`

A glade with a brook and one great tree, and the wood all round it. 64 to 1024 m a side, 256 where none is asked. Worlds: `stoneage`, `medieval`, `fantasy`, `gothic`, `interwar`, `modern`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `open` | How much of it is open grass, 0 to 1 | 0.35 to 0.6 |
| `relief` | How far the ground goes up and down, metres | 3 to 11 |
| `water` | What water it has | `brook`, `pond`, `none` |
| `tree` | Whether a great tree stands in it by itself | yes or no (yes 70 in 100) |

### Lakeland: `lakeland`

Lakes with islands in them, low rock and wood between, a stream from each to the next. 512 to 4096 m a side, 2048 where none is asked. Worlds: `stoneage`, `medieval`, `norse`, `fantasy`, `renaissance`, `modern`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `lakes` | How much of what could hold water does, 0 to 1 | 0.6 to 1 |
| `relief` | From the shores to the tops, metres | 22 to 60 |
| `lie` | How the water lies: `great` one lake with islands and arms, `chain` long lakes one below another, `many` small ones everywhere | `great`, `chain`, `many` |

### River: `river`

A river in loops through its meadows, an island in it, and a steep bank on one side. 512 to 4096 m a side, 2048 where none is asked. Worlds: `medieval`, `renaissance`, `gaslight`, `interwar`, `modern`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `width` | How wide the river is, metres | 16 to 42 |
| `bends` | How far it swings from side to side: 0 straight, 1 in loops | 0.45 to 1 |
| `banks` | How high the country stands over its meadows, metres | 18 to 55 |
| `island` | Whether it parts round an island | yes or no (yes 60 in 100) |

### Great river: `greatriver`

A river too wide to swim, level land that it floods on both sides, and dry high ground past that. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `nile`, `firstcities`, `southasia`, `africa`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `width` | How wide the river is, metres | 110 to 240 |
| `plain` | How wide the level land along it is, metres, with the river | 1100 to 2000 |
| `high` | How high the ground past that stands over it, metres | 22 to 80 |
| `islands` | How many islands lie in the river | 1 to 3 |

### Delta: `delta`

Where a river comes apart into arms and builds flat land out into the sea. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `nile`, `firstcities`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `arms` | How many arms it has | 3 to 5 |
| `width` | How wide the river is before it parts, metres | 50 to 110 |

### Marsh: `marsh`

Reeds, black pools and winding water, with firm ground in few places and one way through. 256 to 4096 m a side, 1024 where none is asked. Brings its own rain: 0.8 to 1. Worlds: `firstcities`, `gothic`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `dry` | How much of it is firm ground, 0 to 1 | 0.25 to 0.55 |
| `creeks` | How many creeks wind through it | 2 to 4 |
| `wood` | Whether a part of it is drowned forest | yes or no (yes 40 in 100) |

### Oasis: `oasis`

A pool with palms round it, sand on every side, and rock behind for shade. 256 to 4096 m a side, 1024 where none is asked. Brings its own weather: 14 to 32 °C, rain 0 to 0.12. Worlds: `nile`, `caravan`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `pool` | Metres across the water | 70 to 170 |
| `dunes` | How high the sand stands round it, metres | 9 to 26 |
| `rock` | What stands over it: `cliff` a long wall of rock, `butte` one block, `none` sand alone | `cliff`, `butte`, `none` |

### Coast: `coast`

Open shore: long beaches, a headland or two, fields and dunes behind. 512 to 8192 m a side, 2048 where none is asked. Worlds: `classical`, `norse`, `eastasia`, `renaissance`, `sail`, `interwar`, `modern`, `wasteland`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high the country stands behind the shore, metres | 16 to 60 |
| `cliffs` | How much of the shore is cliff, 0 to 1 | 0.1 to 0.55 |
| `lie` | What it has: `heads` that stand out, a `river` that comes down to the sea, a `spit` of sand with quiet water behind | `heads`, `river`, `spit` |

### Bay: `bay`

A beach between two headlands: anchorage before it, level ground behind it, hills round that. 512 to 4096 m a side, 2048 where none is asked. Worlds: `classical`, `sail`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `mouth` | How wide it is open to the sea, beside the whole place, 0 to 1 | 0.24 to 0.46 |
| `heads` | How high the headlands stand, metres | 35 to 100 |
| `stream` | Whether a stream comes down into it | yes or no (yes 60 in 100) |
| `islet` | Whether an islet lies in its mouth | yes or no (yes 40 in 100) |

### Cliffs: `cliffs`

High land that ends at the sea in a wall, stacks before it, and one way down to a beach. 512 to 4096 m a side, 1024 where none is asked. Worlds: `classical`, `sail`, `gothic`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high the wall is, metres | 45 to 110 |
| `stacks` | How many stacks and skerries stand before it | 2 to 6 |

### Island: `island`

High ground out of the sea, a sheltered bay, beaches and cliffs all round. 512 to 8192 m a side, 2048 where none is asked. Worlds: `classical`, `southseas`, `sail`, `modern`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `peak` | How high it stands, metres | 130 to 400 |
| `cliffs` | How much of its shore is cliff, 0 to 1 | 0.1 to 0.6 |
| `shape` | What shape it has: `round` about one mountain, `long` along a ridge, `horseshoe` round a bay, `twins` two hills with low land between | `round`, `long`, `horseshoe`, `twins` |

### Archipelago: `archipelago`

Islands of every size with narrow water between them, one great enough to live on. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `southseas`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `islands` | How many islands there are, rocks not counted | 6 to 11 |
| `high` | How high the greatest stands, metres | 60 to 220 |

### Atoll: `atoll`

A ring of low sand islands on a reef, a shallow lagoon in it, and one pass to the open sea. 1024 to 8192 m a side, 2048 where none is asked. Brings its own weather: 20 to 31 °C. Worlds: `southseas`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `islets` | How many islands stand on the ring | 4 to 8 |
| `lagoon` | How deep the lagoon is, metres | 6 to 16 |
| `passes` | How many ways there are through the reef | 1 to 2 |

### Reef: `reef`

Shallow bright water over coral, lanes of sand between, a bank that stands dry, and the edge where it drops. 256 to 4096 m a side, 1024 where none is asked. Brings its own weather: 20 to 31 °C. Worlds: `southseas`, `sail`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `deep` | How deep the water over it is, metres | 4 to 9 |
| `bank` | Metres across the sand bank that stands out of the water; 0 for none | 90 to 180 |
| `edge` | How far down it drops at its edge, metres | 25 to 70 |

### Ocean: `ocean`

Open water to the horizon, with a mountain under it that may break the surface. 512 to 16384 m a side, 4096 where none is asked. Worlds: `sail`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `deep` | How deep it is, metres | 60 to 260 |
| `rock` | What comes up in it: `none`, `skerries` awash, `rock` with a landing place | `none`, `skerries`, `rock` |

### Highlands: `highlands`

Broad old mountains, bare on top, and a long glen between them with a loch in it. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `medieval`, `gothic`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | From the glen to the tops, metres | 320 to 700 |
| `loch` | How long the loch is, beside the whole glen, 0 (none) to 1 | 0.25 to 0.6 |
| `side` | Whether a second glen comes in from the side | yes or no (yes 60 in 100) |

### Mountain range: `range`

A chain of peaks with a pass over it, foothills before it and level ground at its foot. 1024 to 16384 m a side, 4096 where none is asked. Worlds: `norse`, `fantasy`, `americas`, `frontier`, `interwar`, `modern`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | From the foot to the peaks, metres | 800 to 1300 |
| `pass` | How high the pass is, beside the peaks, 0 to 1 | 0.3 to 0.5 |
| `lie` | How it stands: `wall` one chain from side to side, `massif` one great mountain and its arms, `pair` two chains with a long valley between | `wall`, `massif`, `pair` |

### Plateau: `plateau`

High level country with a steep edge, and a few ways up through the valleys cut in it. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `classical`, `ironage`, `fantasy`, `southasia`, `africa`, `americas`, `frontier`, `modern`, `scifi`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high it stands over the low ground, metres | 140 to 360 |
| `ways` | How many valleys are cut into its edge | 2 to 4 |
| `lie` | Where its edge runs: `front` across the place, `corner` round two sides, `table` all the way round | `front`, `corner`, `table` |

### Fjord: `fjord`

An arm of the sea between steep walls, falls from the valleys that hang over it, and flat green land at its head. 1024 to 8192 m a side, 4096 where none is asked. Brings its own rain: 0.35 to 1. Worlds: `norse`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `walls` | How high the walls stand over the water, metres | 420 to 820 |
| `wide` | How wide the water is, metres | 420 to 760 |
| `arm` | Whether a second arm leaves it | yes or no (yes 50 in 100) |

### Falls: `falls`

A broad river over the broken edge of the high ground in one leap or two, with a pool under it and green level land before it. 256 to 2048 m a side, 1024 where none is asked. Worlds: `fantasy`, `eastasia`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `drop` | How far the water falls, metres | 28 to 64 |
| `width` | How wide the river is, metres | 30 to 62 |
| `leaps` | In how many leaps it comes down | 1 to 2 |

### Gorge: `gorge`

A river far down between two walls, level ground on both rims, and a way in where it opens. 256 to 2048 m a side, 1024 where none is asked. Worlds: `fantasy`, `eastasia`, `gothic`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `deep` | From the rim to the river, metres | 60 to 140 |
| `wide` | How wide its floor is, metres | 18 to 40 |

### Glacier: `glacier`

A tongue of ice down its valley, peaks at its head, and bare stones, grey water and level gravel before it. 1024 to 8192 m a side, 4096 where none is asked. Brings its own weather: -1.5 to 4 °C, rain 0.35 to 1. Worlds: `stoneage`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `peaks` | How high the peaks stand over the ice, metres | 350 to 700 |
| `lake` | Whether a lake lies at the foot of the ice | yes or no (yes 60 in 100) |

### Icefield: `icefield`

Ice to the skyline, tops of buried mountains out of it, and the edge where it breaks. 1024 to 8192 m a side, 4096 where none is asked. Brings its own weather: -40 to -5 °C, rain 0.3 to 1. Worlds: `scifi`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `peaks` | How many tops stand out of the ice | 2 to 5 |
| `relief` | How far the ice goes up and down, metres | 40 to 110 |
| `edge` | What it ends at on one side: the `sea`, a wall of `mountains`, or `none` where it goes on | `sea`, `mountains`, `none` |

### Volcano: `volcano`

A cone with an open crater, black streams of old lava down its sides, and green low land that they missed. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `eastasia`, `southseas`, `scifi`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high it stands, metres | 450 to 850 |
| `crater` | How wide its crater is, beside the whole mountain, 0 to 1 | 0.1 to 0.16 |
| `flows` | How many streams of lava came down it that are still bare | 2 to 4 |
| `stands` | Where it stands: out of the `sea`, or on the `land` | `sea`, `land` |
| `lake` | Whether water stands in the crater, where rain is enough | yes or no (yes 35 in 100) |

### Dunes: `dunes`

A sea of sand: ridges a hundred metres high and kilometres long, small ones on their backs, hard flat pans between, and rock that shows through. 256 to 8192 m a side, 4096 where none is asked. Brings its own rain: 0 to 0.2. Worlds: `caravan`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high the greatest dunes stand, metres | 42 to 100 |
| `shape` | What the wind makes of them: `barchan` horned dunes on open ground, `line` long ridges, `star` great heaps | `barchan`, `line`, `star` |
| `pans` | How many hard flat pans lie between them | 1 to 3 |
| `rock` | Whether rock stands out of the sand | yes or no (yes 50 in 100) |

### Mesas: `mesa`

Flat-topped rocks and their fallen stones on a wide dry plain, with room to ride between. 512 to 8192 m a side, 4096 where none is asked. Worlds: `caravan`, `americas`, `frontier`, `scifi`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high the greatest stand, metres | 120 to 260 |
| `many` | How many tables and towers there are | 5 to 9 |
| `wash` | Whether a dry river bed winds between them | yes or no (yes 70 in 100) |

### Canyon: `canyon`

A river far below its rim, benches of rock between, side canyons that lead down, and a level floor to stand on. 1024 to 8192 m a side, 4096 where none is asked. Worlds: `caravan`, `americas`, `frontier`, `scifi`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `deep` | From the rim to the river, metres | 260 to 480 |
| `floor` | How wide the floor is, metres | 170 to 360 |
| `sides` | How many side canyons come into it | 3 to 5 |

### Badlands: `badlands`

Soft striped hills cut into a thousand gullies, with flat pale washes between them that lead everywhere. 256 to 4096 m a side, 1024 where none is asked. Worlds: `americas`, `frontier`, `scifi`, `wasteland`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `relief` | How high the hills stand over the washes, metres | 38 to 85 |
| `washes` | How many washes run through them | 2 to 4 |

### Karst: `karst`

Towers of limestone, green to their tops, out of flat fields with a slow river between them; or high bare rock full of sinks. 512 to 4096 m a side, 2048 where none is asked. Worlds: `eastasia`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `lie` | What the rain made of it: `towers`, or `sinks` in high ground | `towers`, `sinks` |
| `high` | How high the towers stand, or the high ground over its low edge, metres | 70 to 160 |
| `many` | How many towers or sinks there are | 24 to 44 |

### Cratered ground: `craters`

Pits of every age and size on pits, wide old plains between the great ones. 512 to 16384 m a side, 4096 where none is asked. Worlds: `scifi`, `wasteland`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `count` | How many craters show | 90 to 240 |
| `great` | Metres across the greatest | 900 to 1700 |
| `relief` | How far the ground under them goes up and down, metres | 30 to 110 |

### Crater: `crater`

One great ring wall with level ground inside it, a gap to come in by, and perhaps a lake. 512 to 8192 m a side, 2048 where none is asked. Worlds: `fantasy`, `africa`, `scifi`, `wasteland`, `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `wide` | Metres across from rim to rim | 950 to 1350 |
| `wall` | How high the wall stands over the floor, metres | 90 to 190 |
| `inside` | What lies in it: a `lake`, a `hill` in the middle, or `open` ground | `lake`, `hill`, `open` |

### Spires: `spires`

A wood of rock needles over green ground, passages between them, and an open floor in the midst. 256 to 4096 m a side, 1024 where none is asked. Worlds: `alien`.

| Parameter | What it is | Drawn from |
| --- | --- | --- |
| `high` | How high the greatest stand, metres | 55 to 120 |
| `close` | How close together they stand, 0 to 1 | 0.35 to 0.8 |
| `floor` | Metres across the open ground between them | 170 to 280 |

## Worlds

A world gives the place, the weather and the fields where a request leaves them open, and its tags, to which a request may add. The words are shared with Flexoid and Flexitect; `alien`, which is not of people, Flexoid leaves out.

| World |  | Places | Year, °C | Rain | Latitude | Fields | Seen first in |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Stone age: `stoneage` | Before fields: herds on open grass, ice on the skyline, forest nobody has cut | `valley` 25, `steppe` 25, `hills` 17, `lakeland` 17, `glacier` 8, `meadow` 8 | -2 to 7, summer to winter ± 12 to 18 | 0.35 to 0.6 | 45 to 58 | none | `fair` 50, `clear` 33, `overcast` 17 |
| Classical antiquity: `classical` | Dry hills over a blue sea: olives, cypresses, pines and pale rock | `coast` 29, `bay` 21, `hills` 21, `island` 14, `cliffs` 7, `plateau` 7 | 15 to 18, summer to winter ± 7 to 10 | 0.25 to 0.4 | 35 to 42 | 15 to 40 in 100; `wheat` 32, `olive` 32, `vines` 21, `plough` 11, `fig` 4; patch or strip; wall or none | `clear` 57, `fair` 43 |
| Kingdoms of the Nile: `nile` | A green strip along a great river, and the desert on both sides of it | `greatriver` 63, `delta` 25, `oasis` 13 | 21 to 26, summer to winter ± 7 to 10 | 0.02 to 0.08 | 22 to 31 | 50 to 80 in 100; `wheat` 47, `barley` 23, `plough` 12, `datepalm` 12, `cabbages` 7; strip or square; ditch | `clear` 86, `haze` 14 |
| The first cities: `firstcities` | Flat silt between two rivers, reeds, palms, ditches and far bare hills | `greatriver` 40, `marsh` 20, `delta` 20, `plains` 20 | 19 to 24, summer to winter ± 10 to 13 | 0.1 to 0.2 | 30 to 36 | 40 to 70 in 100; `barley` 44, `wheat` 22, `datepalm` 16, `plough` 11, `cabbages` 7; strip or square; ditch | `clear` 67, `haze` 33 |
| Iron-age Europe: `ironage` | Oak woods and open downs, small fields round the hill forts | `downs` 33, `hills` 25, `valley` 17, `moor` 17, `plateau` 8 | 7 to 11, summer to winter ± 7 to 10 | 0.5 to 0.7 | 46 to 56 | 10 to 30 in 100; `pasture` 50, `barley` 25, `wheat` 13, `plough` 13; patch; wall or hedge | `fair` 50, `clear` 33, `overcast` 17 |
| Medieval Europe: `medieval` | Strip fields, hedges, coppice and a river with willows | `valley` 27, `hills` 20, `river` 20, `downs` 13, `lakeland` 7, `highlands` 7, `meadow` 7 | 7 to 11, summer to winter ± 8 to 11 | 0.45 to 0.65 | 45 to 54 | 25 to 55 in 100; `pasture` 33, `wheat` 25, `barley` 16, `plough` 16, `apple` 7, `cabbages` 3; strip or patch; hedge or wall | `fair` 50, `clear` 33, `overcast` 17 |
| The Norse north: `norse` | Fjords, spruce and birch, bare tops with snow on them | `fjord` 56, `coast` 11, `valley` 11, `range` 11, `lakeland` 11 | 1 to 5, summer to winter ± 9 to 13 | 0.55 to 0.75 | 58 to 67 | 5 to 15 in 100; `pasture` 54, `meadow` 27, `barley` 19; patch; wall or none | `overcast` 43, `fair` 29, `snow` 14, `clear` 14 |
| Fantasy realm: `fantasy` | Everything a little more so: steep green mountains, falls, great old trees | `valley` 21, `falls` 21, `range` 14, `lakeland` 14, `meadow` 10, `gorge` 7, `plateau` 7, `crater` 4 | 9 to 13, summer to winter ± 6 to 9 | 0.55 to 0.8 | 42 to 50 | 5 to 25 in 100; `pasture` 44, `wheat` 33, `plough` 22; patch or strip; hedge or wall | `fair` 50, `clear` 33, `overcast` 17 |
| Desert cities and caravans: `caravan` | Dunes, bare rock and palms where there is water | `dunes` 40, `oasis` 40, `mesa` 10, `canyon` 10 | 20 to 27, summer to winter ± 9 to 12 | 0.01 to 0.08 | 22 to 34 | none | `clear` 75, `sandstorm` 13, `haze` 13 |
| Riders of the steppe: `steppe` | Grass to the skyline, a cold river, snow on mountains far off | `steppe` 63, `plains` 25, `valley` 13 | 0 to 6, summer to winter ± 16 to 22 | 0.2 to 0.32 | 43 to 51 | none | `clear` 43, `fair` 43, `storm` 14 |
| Feudal East Asia: `eastasia` | Steep wooded hills in mist, terraced paddies, bamboo, cherry and pine | `valley` 27, `karst` 18, `hills` 18, `coast` 9, `volcano` 9, `falls` 9, `gorge` 9 | 12 to 17, summer to winter ± 10 to 13 | 0.6 to 0.85 | 31 to 38 | 20 to 45 in 100; `paddy` 81, `plough` 9, `cabbages` 9; terrace; none or ditch | `mist` 50, `fair` 33, `rain` 17 |
| Kingdoms of South Asia: `southasia` | Red earth and great trees, a broad river, hills under forest | `greatriver` 30, `plains` 20, `jungle` 20, `hills` 20, `plateau` 10 | 24 to 28, summer to winter ± 4 to 7 | 0.45 to 0.8 | 9 to 26 | 30 to 55 in 100; `paddy` 54, `wheat` 27, `plough` 19; patch or square; trees or none | `fair` 50, `haze` 33, `rain` 17 |
| The south seas: `southseas` | Reefs, lagoons, palms, and green mountains straight out of the sea | `island` 31, `atoll` 23, `archipelago` 23, `reef` 15, `volcano` 8 | 25 to 28, summer to winter ± 1 to 3 | 0.7 to 0.95 | -18 to 12 | none | `fair` 63, `clear` 25, `storm` 13 |
| Kingdoms south of the desert: `africa` | Tall grass, flat-topped thorns, baobabs and red termite earth | `savanna` 55, `plains` 9, `greatriver` 9, `jungle` 9, `crater` 9, `plateau` 9 | 23 to 28, summer to winter ± 3 to 6 | 0.25 to 0.45 | -15 to 15 | none | `fair` 33, `clear` 33, `haze` 22, `storm` 11 |
| First peoples of the Americas: `americas` | Mesas, canyons and pine ridges; prairie; forest that has no end | `mesa` 25, `canyon` 25, `plains` 17, `range` 8, `jungle` 8, `badlands` 8, `plateau` 8 | 10 to 20, summer to winter ± 9 to 13 | 0.12 to 0.4 | 28 to 45 | none | `clear` 50, `fair` 38, `storm` 13 |
| Renaissance cities: `renaissance` | Vines, cypress avenues and mild hills with a town on each | `hills` 45, `valley` 18, `river` 18, `coast` 9, `lakeland` 9 | 11 to 15, summer to winter ± 8 to 10 | 0.35 to 0.55 | 41 to 47 | 35 to 60 in 100; `vines` 27, `wheat` 27, `pasture` 18, `olive` 14, `plough` 9, `cherry` 5; patch or square; trees or hedge | `fair` 50, `clear` 33, `overcast` 17 |
| Age of sail: `sail` | Chalk cliffs, coves, anchorages and wind | `bay` 30, `coast` 22, `cliffs` 22, `island` 15, `ocean` 7, `reef` 4 | 9 to 14, summer to winter ± 6 to 8 | 0.45 to 0.65 | 44 to 53 | 20 to 45 in 100; `pasture` 45, `wheat` 27, `plough` 12, `barley` 9, `apple` 7; patch or strip; hedge or wall | `fair` 57, `overcast` 29, `storm` 14 |
| Frontier: `frontier` | Dry grass, sage and red rock under a great sky | `mesa` 31, `plains` 23, `canyon` 15, `badlands` 15, `range` 8, `plateau` 8 | 10 to 18, summer to winter ± 11 to 15 | 0.12 to 0.3 | 32 to 44 | none | `clear` 50, `fair` 38, `dust` 13 |
| Gaslight and industry: `gaslight` | Moor, slag and smoke; a brown river; walled fields on the hill | `moor` 30, `valley` 30, `river` 20, `hills` 20 | 7 to 10, summer to winter ± 6 to 9 | 0.6 to 0.8 | 50 to 56 | 25 to 55 in 100; `pasture` 63, `meadow` 13, `barley` 13, `plough` 13; patch or square; wall | `smog` 43, `overcast` 43, `rain` 14 |
| Gothic horror: `gothic` | Bare trees, black water, mist that does not lift | `moor` 28, `marsh` 28, `highlands` 19, `cliffs` 9, `gorge` 9, `meadow` 6 | 4 to 8, summer to winter ± 7 to 10 | 0.6 to 0.85 | 50 to 58 | none | `mist` 50, `overcast` 25, `storm` 25 |
| Between the wars: `interwar` | Hedged farmland, poplars along the road, a wide river | `downs` 27, `river` 27, `plains` 18, `coast` 9, `range` 9, `meadow` 9 | 8 to 12, summer to winter ± 8 to 11 | 0.4 to 0.6 | 43 to 53 | 40 to 65 in 100; `pasture` 34, `wheat` 26, `plough` 17, `maize` 9, `apple` 9, `cabbages` 6; patch or square; hedge or trees | `fair` 50, `clear` 33, `overcast` 17 |
| Present day: `modern` | Any country as it is now | `valley` 15, `coast` 15, `hills` 15, `range` 15, `lakeland` 7, `plains` 7, `river` 7, `island` 7, `meadow` 7, `plateau` 4 | 6 to 16, summer to winter ± 6 to 12 | 0.35 to 0.7 | 30 to 52 | 30 to 60 in 100; `wheat` 28, `pasture` 28, `maize` 19, `plough` 13, `meadow` 9, `apple` 4; square or patch; hedge or none or trees | `fair` 50, `clear` 33, `overcast` 17 |
| Sci-fi: `scifi` | Another planet that people have come to: bare rock, thin air, a strange sky | `craters` 23, `crater` 15, `badlands` 15, `icefield` 15, `plateau` 8, `mesa` 8, `volcano` 8, `canyon` 8 | -40 to 5, summer to winter ± 10 to 25 | 0 to 0.1 | 0 to 60 | none | `clear` 60, `dust` 40 |
| Wasteland: `wasteland` | Dead trees, dust, cracked beds of lakes, craters and foul pools | `badlands` 27, `plains` 27, `craters` 18, `crater` 9, `valley` 9, `coast` 9 | 12 to 22, summer to winter ± 10 to 14 | 0.04 to 0.2 | 28 to 48 | none | `haze` 43, `dust` 29, `overcast` 14, `ashfall` 14 |
| Alien: `alien` | Country that something else grew: caps, bulbs, tendrils and spires under another sun | `spires` 33, `lakeland` 17, `valley` 17, `archipelago` 8, `crater` 8, `reef` 8, `plateau` 8 | 8 to 28, summer to winter ± 2 to 8 | 0.4 to 0.9 | 0 to 40 | none | `clear` 33, `mist` 33, `spores` 33 |

| World | Ages | Cultures | Genres |
| --- | --- | --- | --- |
| `stoneage` | `prehistoric` | any | any |
| `classical` | `ancient` | `mediterranean` | any |
| `nile` | `ancient` | `nile` | any |
| `firstcities` | `ancient` | `mideast` | any |
| `ironage` | `ancient` | `europe` | any |
| `medieval` | `medieval` | `europe` | any |
| `norse` | `medieval` | `norse` | any |
| `fantasy` | `medieval`, `renaissance` | `europe` | `fantasy` |
| `caravan` | `medieval`, `renaissance`, `sail` | `mideast` | any |
| `steppe` | `medieval`, `renaissance` | `steppe` | any |
| `eastasia` | `medieval`, `renaissance`, `sail` | `eastasia` | any |
| `southasia` | `medieval`, `renaissance`, `sail` | `southasia` | any |
| `southseas` | `medieval`, `renaissance`, `sail`, `steam` | `southseas` | any |
| `africa` | `medieval`, `renaissance`, `sail` | `africa` | any |
| `americas` | `medieval`, `renaissance`, `sail`, `steam` | `americas` | any |
| `renaissance` | `renaissance` | `europe`, `mediterranean` | any |
| `sail` | `sail` | `europe` | any |
| `frontier` | `steam` | `frontier`, `europe` | any |
| `gaslight` | `steam` | `europe` | any |
| `gothic` | `steam` | `europe` | `horror` |
| `interwar` | `machine` | any | any |
| `modern` | `modern` | any | any |
| `scifi` | `scifi` | any | any |
| `wasteland` | `wasteland` | any | any |
| `alien` | `scifi` | `alien` | any |

## Kinds of country

Every point of a land is of the kind whose weather is nearest its own. 38 are never there by weather alone: *made* ones lie where water or a shore makes them or where a place has them, *asked* ones only where a place or a request names them.

### Ice: `icecap`

-14 °C, damp 0.4. On its ground: `snow` 67, `firn` 33.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0.06 | `drift` 46, `iceblock` 23, `serac` 15, `boulder` 15 |
| Stones | 0.03 | `iceshard` 67, `shard` 33 |

### Lasting snow: `snowfield`

-11 °C, damp 0.62. On its ground: `snow` 73, `firn` 18, `gravel` 9.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0.14 | `crag` 30, `boulder` 30, `drift` 30, `outcrop` 9 |
| Stones | 0.12 | `shard` 67, `rubble` 33 |

### Bare high rock: `highrock`

-9.5 °C, damp 0.28. On its ground: `scree` 38, `gravel` 30, `lichen` 24, `firn` 8.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.02 | `dwarfwillow` |
| Flowers | 0.12 | `edelweiss` |
| Grass | 0.12 | `sedge` |
| Rocks | 0.45 | `crag` 37, `slab` 24, `boulder` 24, `outcrop` 15 |
| Stones | 0.6 | `shard` 50, `rubble` 38, `cobble` 13 |

### Tundra: `tundra`

-6 °C, damp 0.5. On its ground: `lichen` 58, `heath` 17, `moss` 14, `gravel` 10.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.42 | `dwarfbirch` 40, `dwarfwillow` 30, `bilberry` 20, `heather` 10 |
| Flowers | 0.4 | `cottongrass` 67, `fireweed` 17, `buttercups` 17 |
| Grass | 0.4 | `sedge` 75, `tussock` 25 |
| Rocks | 0.16 | `boulder` 61, `slab` 30, `outcrop` 9 |
| Stones | 0.25 | `cobble` 60, `shard` 20, `rubble` 20 |

### Mountain grass: `alpine`

-2 °C, damp 0.55. On its ground: `grass` 62, `meadow` 18, `lichen` 12, `gravel` 8.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.02 | `larch` 67, `pine` 33 |
| Under them | 0.14 | `juniper` 38, `bilberry` 38, `heather` 25 |
| Flowers | 0.85 | `buttercups` 38, `lupin` 25, `edelweiss` 13, `clover` 13, `fireweed` 13 |
| Grass | 0.85 | `turf` 60, `meadowgrass` 20, `tussock` 20 |
| Rocks | 0.2 | `boulder` 40, `crag` 27, `slab` 20, `outcrop` 13 |
| Stones | 0.25 | `cobble` 40, `shard` 40, `rubble` 20 |

### Northern forest: `boreal`

1 °C, damp 0.6. On its ground: `needles` 42, `moss` 42, `lichen` 8, `grass` 7.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.9 | `spruce` 50, `pine` 25, `birch` 13, `larch` 7, `rowan` 3, `snag` 2 |
| Under them | 0.46 | `bilberry` 62, `fern` 21, `juniper` 10, `log` 6, `stump` 1 |
| Flowers | 0.16 | `clubmoss` 50, `mushrooms` 25, `fireweed` 25 |
| Grass | 0.16 | `sedge` 50, `turf` 50 |
| Rocks | 0.16 | `boulder` 77, `slab` 15, `outcrop` 8 |
| Stones | 0.12 | `cobble` 86, `rubble` 14 |

### Cold grassland: `coldsteppe`

2 °C, damp 0.25. On its ground: `drygrass` 67, `grass` 27, `dirt` 7.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.01 | `birch` 67, `pine` 33 |
| Under them | 0.06 | `sage` 87, `juniper` 13 |
| Flowers | 0.8 | `yarrow` 55, `lupin` 28, `buttercups` 17 |
| Grass | 0.8 | `drytuft` 56, `tussock` 22, `meadowgrass` 14, `turf` 8 |
| Rocks | 0.05 | `boulder` 63, `slab` 21, `outcrop` 17 |
| Stones | 0.07 | `cobble` 50, `shard` 50 |

### Broadleaf woods: `woodland`

9 °C, damp 0.55. On its ground: `litter` 48, `grass` 26, `moss` 18, `dirt` 8.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.82 | `beech` 39, `oak` 31, `ash` 8, `maple` 8, `linden` 6, `birch` 6, `rowan` 2 |
| Under them | 0.24 | `bracken` 27, `hazel` 21, `fern` 16, `bramble` 12, `holly` 8, `hawthorn` 7, `elder` 4, `log` 3, `stump` 0 |
| Flowers | 0.42 | `bluebells` 57, `foxglove` 14, `mushrooms` 14, `buttercups` 14 |
| Grass | 0.42 | `turf` 67, `meadowgrass` 33 |
| Rocks | 0.05 | `boulder` |
| Stones | 0.05 | `cobble` |

### Meadows: `grassland`

9 °C, damp 0.42. On its ground: `meadow` 56, `grass` 42, `dirt` 1. Under its trees: `litter`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.08 | `oak` 44, `ash` 22, `maple` 11, `linden` 11, `beech` 11 |
| Under them | 0.03 | `hawthorn` 48, `bramble` 24, `gorse` 12, `hazel` 12, `elder` 4 |
| Flowers | 0.92 | `daisies` 30, `buttercups` 30, `clover` 22, `poppies` 11, `yarrow` 7 |
| Grass | 0.92 | `meadowgrass` 56, `turf` 44 |
| Rocks | 0.02 | `boulder` |
| Stones | 0.02 | `cobble` |

### Moor and heath: `heathland`

7 °C, damp 0.72. On its ground: `heath` 78, `peat` 11, `grass` 11.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.01 | `birch` 45, `pine` 32, `rowan` 23 |
| Under them | 0.66 | `heather` 81, `bilberry` 9, `bracken` 5, `gorse` 3, `juniper` 2 |
| Flowers | 0.45 | `cottongrass` 75, `clubmoss` 25 |
| Grass | 0.45 | `tussock` 55, `sedge` 27, `turf` 18 |
| Rocks | 0.12 | `boulder` 68, `slab` 20, `outcrop` 8, `tor` 3 |
| Stones | 0.1 | `cobble` 63, `shard` 37 |

### Cool rain forest: `rainwood`

9 °C, damp 0.85. On its ground: `moss` 71, `needles` 14, `litter` 14.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.95 | `fir` 36, `spruce` 22, `cedar` 13, `maple` 13, `sequoia` 6, `alder` 6, `snag` 4 |
| Under them | 0.55 | `fern` 72, `bilberry` 14, `hazel` 7, `log` 5, `stump` 1 |
| Flowers | 0.06 | `clubmoss` 60, `mushrooms` 40 |
| Grass | 0.06 | `sedge` |
| Rocks | 0.1 | `boulder` |
| Stones | 0.07 | `cobble` |

### Dry hills: `drywood`

16 °C, damp 0.3. On its ground: `drygrass` 60, `dirt` 24, `gravel` 16. Under its trees: `needles`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.26 | `olive` 37, `stonepine` 30, `oak` 25, `cedar` 5, `cypress` 3 |
| Under them | 0.2 | `broom` 34, `lavender` 27, `juniper` 22, `sage` 17 |
| Flowers | 0.6 | `poppies` 63, `daisies` 22, `yarrow` 16 |
| Grass | 0.6 | `drytuft` 87, `turf` 13 |
| Rocks | 0.18 | `boulder` 38, `slab` 38, `outcrop` 23 |
| Stones | 0.24 | `shard` 45, `cobble` 32, `rubble` 23 |

### Dry prairie: `prairie`

14 °C, damp 0.26. On its ground: `drygrass` 78, `meadow` 16, `dirt` 6.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.01 | `oak` 67, `pine` 33 |
| Under them | 0.08 | `sage` 70, `yucca` 23, `tumbleweed` 7 |
| Flowers | 0.85 | `yarrow` 54, `sunflowers` 18, `clover` 18, `lupin` 11 |
| Grass | 0.85 | `drytuft` 71, `meadowgrass` 29 |
| Rocks | 0.03 | `boulder` 67, `slab` 33 |
| Stones | 0.05 | `shard` 50, `cobble` 50 |

### Sagebrush desert: `sagebrush`

8 °C, damp 0.13. On its ground: `dirt` 52, `drygrass` 28, `gravel` 21.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.01 | `pine` |
| Under them | 0.17 | `sage` 82, `juniper` 10, `yucca` 5, `tumbleweed` 3 |
| Flowers | 0.3 | `yarrow` 50, `desertbloom` 50 |
| Grass | 0.3 | `drytuft` |
| Rocks | 0.12 | `boulder` 57, `slab` 29, `outcrop` 14 |
| Stones | 0.2 | `shard` 60, `cobble` 20, `rubble` 20 |

### Scrub desert: `semidesert`

20 °C, damp 0.1. On its ground: `dirt` 57, `gravel` 33, `drygrass` 10.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.02 | `saguaro` 60, `joshua` 40 |
| Under them | 0.13 | `creosote` 36, `sage` 29, `pricklypear` 12, `yucca` 7, `barrelcactus` 6, `agave` 6, `tumbleweed` 4 |
| Flowers | 0.14 | `desertbloom` |
| Grass | 0.14 | `drytuft` |
| Rocks | 0.18 | `boulder` 56, `slab` 28, `outcrop` 14, `hoodoo` 2 |
| Stones | 0.32 | `shard` 56, `cobble` 26, `rubble` 19 |

### Sand and stone desert: `desert`

24 °C, damp 0.03. On its ground: `dune` 83, `gravel` 17.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.01 | `thornbush` 56, `creosote` 28, `tumbleweed` 17 |
| Grass | 0.02 | `drytuft` |
| Rocks | 0.04 | `boulder` 40, `slab` 40, `outcrop` 20, `arch` 1 |
| Stones | 0.05 | `shard` 75, `cobble` 25 |

### Savanna: `savanna`

25 °C, damp 0.3. On its ground: `drygrass` 86, `redearth` 14. Under its trees: `dirt`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.06 | `acacia` 90, `baobab` 5, `fig` 5 |
| Under them | 0.05 | `thornbush` 91, `aloe` 6, `termites` 2 |
| Flowers | 0.85 | `yarrow` |
| Grass | 0.85 | `drytuft` 75, `meadowgrass` 25 |
| Rocks | 0.05 | `boulder` 78, `outcrop` 16, `tor` 6 |
| Stones | 0.04 | `cobble` |

### Monsoon woods: `monsoon`

24 °C, damp 0.58. On its ground: `jungle` 63, `grass` 29, `redearth` 7.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.7 | `teak` 45, `fig` 22, `bamboo` 22, `palm` 7, `kapok` 4 |
| Under them | 0.24 | `fern` 30, `banana` 24, `elephantear` 24, `thornbush` 15, `log` 5, `termites` 2 |
| Flowers | 0.4 | `clover` 67, `mushrooms` 33 |
| Grass | 0.4 | `meadowgrass` 67, `turf` 33 |
| Rocks | 0.06 | `boulder` |
| Stones | 0.05 | `cobble` |

### Rain forest: `jungle`

25 °C, damp 0.85. On its ground: `jungle` 68, `grass` 20, `moss` 9, `mud` 2.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.97 | `palm` 27, `fig` 21, `teak` 21, `treefern` 19, `kapok` 6, `bamboo` 5 |
| Under them | 0.7 | `elephantear` 36, `fern` 36, `banana` 24, `log` 4 |
| Flowers | 0.25 | `mushrooms` 50, `clubmoss` 50 |
| Grass | 0.25 | `meadowgrass` 67, `sedge` 33 |
| Rocks | 0.05 | `boulder` |
| Stones | 0.03 | `cobble` |

### Beach: `beach`

Made. 15 °C, damp 0.3. On its ground: `sand` 93, `pebbles` 7.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.03 | `marramclump` 80, `driftwood` 20 |
| Grass | 0.1 | `marram` |
| Rocks | 0.05 | `boulder` 63, `slab` 37 |
| Stones | 0.06 | `shingle` 67, `cobble` 33 |

### Palm shore: `palmshore`

Made. 26 °C, damp 0.45. On its ground: `coral` 89, `sand` 11.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.3 | `palm` |
| Under them | 0.1 | `seagrape` 68, `driftwood` 18, `marramclump` 14 |
| Grass | 0.06 | `marram` |
| Rocks | 0.03 | `coralrock` 75, `boulder` 25 |
| Stones | 0.03 | `shingle` 50, `cobble` 50 |

### River banks: `riparian`

Made. 10 °C, damp 0.8. On its ground: `grass` 52, `meadow` 41, `mud` 7.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.36 | `willow` 42, `alder` 42, `ash` 10, `birch` 5 |
| Under them | 0.3 | `reeds` 33, `sedgeclump` 26, `cattails` 13, `bramble` 9, `elder` 7, `hawthorn` 4, `hazel` 4, `fern` 4 |
| Flowers | 0.85 | `buttercups` 44, `lilypads` 33, `fireweed` 11, `clover` 11 |
| Grass | 0.85 | `meadowgrass` 40, `turf` 40, `sedge` 20 |
| Rocks | 0.05 | `boulder` |
| Stones | 0.1 | `cobble` 67, `shingle` 33 |

### Banks of a moor's burn: `burnside`

Made. 7 °C, damp 0.8. On its ground: `grass` 39, `heath` 33, `moss` 16, `peat` 11.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.05 | `rowan` 50, `birch` 33, `alder` 17 |
| Under them | 0.42 | `sedgeclump` 57, `heather` 25, `bracken` 13, `fern` 5 |
| Flowers | 0.75 | `cottongrass` 75, `buttercups` 25 |
| Grass | 0.75 | `tussock` 50, `sedge` 33, `turf` 17 |
| Rocks | 0.14 | `boulder` 80, `slab` 20 |
| Stones | 0.16 | `cobble` |

### Banks of a northern river: `northbank`

Made. 0 °C, damp 0.8. On its ground: `grass` 40, `moss` 40, `needles` 10, `lichen` 10.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.36 | `alder` 38, `birch` 38, `spruce` 15, `willow` 9 |
| Under them | 0.36 | `sedgeclump` 32, `dwarfwillow` 24, `dwarfbirch` 16, `reeds` 11, `fern` 8, `bilberry` 8 |
| Flowers | 0.6 | `fireweed` 43, `buttercups` 29, `cottongrass` 14, `lilypads` 14 |
| Grass | 0.6 | `sedge` 40, `turf` 40, `tussock` 20 |
| Rocks | 0.12 | `boulder` |
| Stones | 0.18 | `cobble` |

### Banks of a river through dry grass: `steppebank`

Made. 6 °C, damp 0.6. On its ground: `grass` 46, `drygrass` 32, `meadow` 18, `mud` 5.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.36 | `willow` 86, `plane` 7, `birch` 4, `ash` 3 |
| Under them | 0.26 | `reeds` 55, `sedgeclump` 27, `cattails` 9, `hawthorn` 5, `sage` 5 |
| Flowers | 0.9 | `yarrow` 43, `buttercups` 43, `fireweed` 13 |
| Grass | 0.9 | `meadowgrass` 56, `drytuft` 26, `sedge` 19 |
| Rocks | 0.02 | `boulder` |
| Stones | 0.05 | `cobble` |

### Banks of a river through dry hills: `drybank`

Made. 16 °C, damp 0.6. On its ground: `grass` 39, `drygrass` 35, `dirt` 14, `meadow` 12.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.3 | `plane` 45, `willow` 27, `alder` 16, `olive` 7, `stonepine` 5 |
| Under them | 0.32 | `reeds` 40, `oleander` 30, `sedgeclump` 14, `bramble` 10, `broom` 6 |
| Flowers | 0.7 | `poppies` 41, `buttercups` 29, `clover` 29 |
| Grass | 0.7 | `meadowgrass` 41, `drytuft` 29, `turf` 29 |
| Rocks | 0.1 | `boulder` 67, `slab` 33 |
| Stones | 0.22 | `cobble` 75, `shingle` 25 |

### Banks of a river through desert: `wadi`

Made. 20 °C, damp 0.35. On its ground: `dirt` 29, `gravel` 29, `sand` 25, `drygrass` 18.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.09 | `acacia` 69, `plane` 19, `datepalm` 11 |
| Under them | 0.2 | `thornbush` 30, `reeds` 30, `oleander` 20, `sage` 10, `creosote` 10 |
| Flowers | 0.3 | `desertbloom` |
| Grass | 0.3 | `drytuft` 67, `sedge` 33 |
| Rocks | 0.1 | `boulder` 75, `slab` 25 |
| Stones | 0.26 | `cobble` 75, `shingle` 25 |

### Banks of a savanna's river: `savannabank`

Made. 25 °C, damp 0.55. On its ground: `drygrass` 43, `grass` 34, `redearth` 15, `mud` 9. Under its trees: `dirt`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.34 | `acacia` 50, `fig` 50, `palm` 1 |
| Under them | 0.2 | `papyrus` 35, `reeds` 26, `thornbush` 21, `sedgeclump` 18 |
| Flowers | 0.75 | `lilypads` 67, `clover` 33 |
| Grass | 0.75 | `meadowgrass` 53, `drytuft` 47 |
| Rocks | 0.05 | `boulder` |
| Stones | 0.05 | `cobble` |

### Banks of a forest river: `junglebank`

Made. 25 °C, damp 0.9. On its ground: `jungle` 55, `mud` 18, `moss` 15, `grass` 13.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.76 | `fig` 30, `palm` 30, `treefern` 20, `bamboo` 16, `kapok` 3 |
| Under them | 0.6 | `elephantear` 32, `fern` 24, `banana` 19, `papyrus` 16, `reeds` 8 |
| Flowers | 0.3 | `lilypads` 75, `mushrooms` 25 |
| Grass | 0.3 | `sedge` 50, `meadowgrass` 50 |
| Rocks | 0.05 | `boulder` |
| Stones | 0.04 | `cobble` |

### Banks under bamboo: `bamboobank`

Made. 17 °C, damp 0.8. On its ground: `grass` 56, `meadow` 19, `moss` 19, `mud` 7.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.4 | `bamboo` 57, `willow` 28, `redmaple` 9, `fig` 6 |
| Under them | 0.28 | `reeds` 38, `fern` 28, `sedgeclump` 19, `cattails` 9, `elephantear` 6 |
| Flowers | 0.75 | `lilypads` 67, `clover` 17, `buttercups` 17 |
| Grass | 0.75 | `meadowgrass` 40, `turf` 40, `sedge` 20 |
| Rocks | 0.1 | `boulder` 75, `slab` 25 |
| Stones | 0.1 | `cobble` |

### Banks of black water: `blackbank`

Made. 6 °C, damp 0.9. On its ground: `peat` 30, `grass` 30, `litter` 22, `mud` 17.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.28 | `deadtree` 36, `alder` 29, `willow` 24, `snag` 12 |
| Under them | 0.36 | `reeds` 45, `sedgeclump` 27, `bramble` 18, `bracken` 9 |
| Flowers | 0.6 | `mushrooms` 50, `cottongrass` 50 |
| Grass | 0.6 | `sedge` 67, `tussock` 33 |
| Rocks | 0.08 | `boulder` |
| Stones | 0.06 | `cobble` |

### Marsh: `marsh`

Made. 10 °C, damp 0.95. On its ground: `mud` 36, `moss` 24, `peat` 24, `meadow` 15.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.08 | `deadtree` 33, `alder` 25, `willow` 17, `snag` 17, `birch` 8 |
| Under them | 0.56 | `reeds` 40, `sedgeclump` 40, `cattails` 20, `log` 1 |
| Flowers | 0.62 | `cottongrass` 43, `lilypads` 43, `buttercups` 14 |
| Grass | 0.62 | `sedge` 60, `tussock` 40 |
| Rocks | 0.01 | `boulder` |
| Stones | 0.01 | `cobble` |

### Swamp forest: `swampwood`

Made. 19 °C, damp 0.95. On its ground: `mud` 44, `litter` 24, `moss` 21, `peat` 12.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.85 | `alder` 33, `willow` 22, `fig` 22, `deadtree` 9, `snag` 9, `cypress` 7 |
| Under them | 0.4 | `fern` 37, `sedgeclump` 28, `reeds` 18, `elephantear` 13, `log` 4, `stump` 1 |
| Flowers | 0.2 | `lilypads` 75, `mushrooms` 25 |
| Grass | 0.2 | `sedge` |
| Rocks | 0.01 | `boulder` |
| Stones | 0.01 | `cobble` |

### Mangrove: `mangrove`

Made. 25 °C, damp 0.95. On its ground: `mud` 86, `wetsand` 14.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.9 | `mangrove` |
| Under them | 0.06 | `driftwood` 50, `sedgeclump` 50 |
| Rocks | 0.01 | `boulder` |
| Stones | 0.01 | `cobble` |

### Oasis: `oasis`

Made. 23 °C, damp 0.7. On its ground: `grass` 48, `dirt` 33, `sand` 19.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.5 | `datepalm` 83, `acacia` 8, `fig` 8 |
| Under them | 0.22 | `reeds` 36, `papyrus` 24, `oleander` 17, `thornbush` 12, `sedgeclump` 12 |
| Flowers | 0.6 | `lilypads` |
| Grass | 0.6 | `turf` 67, `sedge` 33 |
| Rocks | 0.04 | `boulder` |
| Stones | 0.05 | `cobble` |

### Salt flat: `saltflat`

Made. 18 °C, damp 0.05. On its ground: `salt` 78, `cracked` 22.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0 | `boulder` |
| Stones | 0.01 | `shard` |

### Kelp and sea grass: `seafloor`

Made. 10 °C, damp 1. On its ground: `seabed` 77, `sand` 15, `pebbles` 8.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.3 | `kelp` 50, `seagrass` 50 |
| Rocks | 0.12 | `boulder` 65, `slab` 22, `stack` 13 |
| Stones | 0.08 | `cobble` 50, `shingle` 50 |

### Frozen sea: `icesea`

Made. -12 °C, damp 1. On its ground: `seabed`.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0.3 | `floe` 93, `iceberg` 7 |

### Coral reef: `reef`

Made. 26 °C, damp 1. On its ground: `reef` 54, `coral` 36, `seabed` 11.

|  | How much | Of |
| --- | --- | --- |
| Under them | 0.42 | `coralbranch` 48, `coralfan` 24, `coralhead` 16, `seagrass` 11 |
| Rocks | 0.2 | `coralrock` |
| Stones | 0.06 | `shingle` |

### Black country: `volcanic`

Asked. 8 °C, damp 0.3. On its ground: `blacksand` 39, `lava` 39, `ash` 13, `moss` 9.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.01 | `birch` 50, `burnttree` 50 |
| Under them | 0.02 | `dwarfwillow` 63, `fern` 37 |
| Flowers | 0.08 | `clubmoss` |
| Grass | 0.08 | `tussock` |
| Rocks | 0.3 | `crag` 52, `boulder` 26, `slab` 13, `column` 9 |
| Stones | 0.4 | `shard` 50, `rubble` 50 |

### Parkland: `parkland`

Asked. 10 °C, damp 0.5. On its ground: `pasture` 57, `grass` 29, `meadow` 14. Under its trees: `litter`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.2 | `oak` 43, `linden` 17, `beech` 17, `plane` 9, `maple` 9, `cedar` 5 |
| Under them | 0.02 | `hawthorn` 65, `holly` 32, `stump` 3 |
| Flowers | 0.95 | `daisies` 50, `clover` 25, `buttercups` 25 |
| Grass | 0.95 | `turf` |
| Rocks | 0 | `boulder` |
| Stones | 0 | `cobble` |

### Old orchards: `orchard`

Asked. 10 °C, damp 0.52. On its ground: `meadow` 50, `pasture` 33, `grass` 17.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.42 | `apple` 61, `cherry` 37, `oak` 2 |
| Under them | 0.02 | `bramble` 50, `hawthorn` 50 |
| Flowers | 0.95 | `daisies` 30, `buttercups` 30, `clover` 30, `poppies` 10 |
| Grass | 0.95 | `meadowgrass` 67, `turf` 33 |
| Rocks | 0 | `boulder` |
| Stones | 0.01 | `cobble` |

### Cherry and pine hills: `cherrywood`

Asked. 13 °C, damp 0.66. On its ground: `moss` 34, `grass` 28, `needles` 24, `litter` 14.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.72 | `cherry` 53, `pine` 16, `redmaple` 13, `bamboo` 11, `cedar` 4, `ginkgo` 3 |
| Under them | 0.2 | `fern` 61, `juniper` 15, `bilberry` 15, `hazel` 9 |
| Flowers | 0.5 | `bluebells` 33, `clover` 33, `mushrooms` 33 |
| Grass | 0.5 | `turf` 80, `ricegrass` 20 |
| Rocks | 0.1 | `boulder` 80, `slab` 20 |
| Stones | 0.06 | `cobble` |

### Green island heart: `islandwood`

Asked. 25.5 °C, damp 0.72. On its ground: `jungle` 63, `grass` 22, `moss` 9, `redearth` 6.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.84 | `palm` 40, `fig` 24, `treefern` 24, `bamboo` 8, `kapok` 3 |
| Under them | 0.5 | `fern` 36, `banana` 27, `elephantear` 27, `seagrape` 9, `log` 2 |
| Flowers | 0.4 | `clubmoss` |
| Grass | 0.4 | `meadowgrass` 50, `turf` 50 |
| Rocks | 0.12 | `boulder` 67, `crag` 33 |
| Stones | 0.06 | `cobble` |

### Thorn country: `thornland`

Asked. 22 °C, damp 0.12. On its ground: `redearth` 44, `drygrass` 29, `dirt` 15, `gravel` 12.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.04 | `acacia` 96, `baobab` 4 |
| Under them | 0.12 | `thornbush` 82, `aloe` 16, `termites` 2 |
| Flowers | 0.34 | `desertbloom` 71, `yarrow` 29 |
| Grass | 0.34 | `drytuft` |
| Rocks | 0.12 | `boulder` 61, `slab` 21, `outcrop` 15, `tor` 3 |
| Stones | 0.16 | `shard` 50, `cobble` 50 |

### Gum woodland: `gumwood`

Asked. 17 °C, damp 0.36. On its ground: `drygrass` 48, `litter` 25, `dirt` 19, `redearth` 8. Under its trees: `litter`.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.34 | `eucalyptus` 89, `acacia` 10, `snag` 1 |
| Under them | 0.12 | `bracken` 34, `broom` 34, `thornbush` 17, `log` 14, `termites` 1 |
| Flowers | 0.6 | `yarrow` 50, `daisies` 50 |
| Grass | 0.6 | `drytuft` 75, `meadowgrass` 25 |
| Rocks | 0.1 | `boulder` 71, `slab` 24, `tor` 5 |
| Stones | 0.1 | `cobble` 50, `shard` 50 |

### Dry island heights: `dragonheath`

Asked. 19 °C, damp 0.27. On its ground: `drygrass` 52, `dirt` 28, `gravel` 21.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.12 | `dragontree` 86, `stonepine` 14 |
| Under them | 0.13 | `aloe` 38, `broom` 38, `lavender` 13, `juniper` 13 |
| Flowers | 0.5 | `poppies` 50, `yarrow` 50 |
| Grass | 0.5 | `drytuft` 83, `turf` 17 |
| Rocks | 0.2 | `boulder` 60, `crag` 20, `slab` 20 |
| Stones | 0.26 | `shard` 50, `rubble` 25, `cobble` 25 |

### Green stone towers: `karstwood`

Asked. 20 °C, damp 0.68. On its ground: `jungle` 30, `grass` 30, `moss` 24, `litter` 15.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.6 | `bamboo` 43, `fig` 26, `pine` 14, `redmaple` 9, `palm` 5, `ginkgo` 3 |
| Under them | 0.42 | `fern` 60, `banana` 17, `elephantear` 17, `hazel` 7 |
| Flowers | 0.6 | `clover` 33, `clubmoss` 33, `buttercups` 33 |
| Grass | 0.6 | `meadowgrass` 50, `turf` 50 |
| Rocks | 0.14 | `boulder` 56, `crag` 26, `slab` 19 |
| Stones | 0.08 | `cobble` 50, `rubble` 50 |

### Burnt land: `burnt`

Asked. 11 °C, damp 0.35. On its ground: `ash` 48, `dirt` 32, `needles` 10, `grass` 10.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.7 | `burnttree` 70, `snag` 20, `deadtree` 10 |
| Under them | 0.09 | `log` 60, `stump` 20, `bracken` 20 |
| Flowers | 0.12 | `fireweed` 91, `mushrooms` 9 |
| Grass | 0.12 | `drytuft` |
| Rocks | 0.1 | `boulder` |
| Stones | 0.1 | `cobble` |

### Before flowers: `primeval`

Asked. 20 °C, damp 0.65. On its ground: `moss` 44, `jungle` 44, `dirt` 11.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.66 | `treefern` 29, `araucaria` 26, `horsetail` 21, `cycad` 17, `ginkgo` 7 |
| Under them | 0.5 | `fern` 68, `cycadlow` 26, `log` 6 |
| Flowers | 0.05 | `clubmoss` |
| Grass | 0.05 | `sedge` |
| Rocks | 0.12 | `boulder` |
| Stones | 0.08 | `cobble` |

### Old enchanted wood: `elderwood`

Asked. 11 °C, damp 0.7. On its ground: `moss` 68, `litter` 19, `grass` 14.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.86 | `beech` 31, `greatoak` 16, `birch` 16, `yew` 16, `oak` 14, `rowan` 6 |
| Under them | 0.34 | `fern` 66, `hazel` 9, `bilberry` 9, `holly` 8, `log` 7, `stump` 1 |
| Flowers | 0.35 | `bluebells` 43, `toadstools` 26, `foxglove` 21, `mushrooms` 11 |
| Grass | 0.35 | `turf` |
| Rocks | 0.14 | `boulder` 80, `slab` 20 |
| Stones | 0.08 | `cobble` |

### Black wood: `gloomwood`

Asked. 6 °C, damp 0.78. On its ground: `litter` 44, `peat` 25, `moss` 22, `mud` 9.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.72 | `deadtree` 42, `yew` 20, `pine` 17, `snag` 13, `alder` 8 |
| Under them | 0.2 | `bramble` 52, `bracken` 26, `log` 10, `holly` 10, `stump` 2 |
| Flowers | 0.25 | `mushrooms` 67, `toadstools` 33 |
| Grass | 0.25 | `sedge` 50, `tussock` 50 |
| Rocks | 0.12 | `boulder` 65, `slab` 22, `crag` 13 |
| Stones | 0.1 | `cobble` 50, `shard` 50 |

### Dead land: `deadland`

Asked. 15 °C, damp 0.15. On its ground: `cracked` 38, `dirt` 38, `ash` 25.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.05 | `deadtree` 60, `snag` 30, `burnttree` 10 |
| Under them | 0.05 | `tumbleweed` 52, `thornbush` 35, `log` 9, `stump` 4 |
| Grass | 0.07 | `drytuft` |
| Rocks | 0.14 | `boulder` 40, `slab` 40, `crag` 20 |
| Stones | 0.22 | `shard` 50, `rubble` 50 |

### Bare world: `barren`

Asked. -10 °C, damp 0. On its ground: `regolith` 88, `ash` 12.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0.26 | `boulder` 57, `crag` 23, `slab` 20, `spire` 1 |
| Stones | 0.4 | `shard` 47, `cobble` 31, `rubble` 22 |

### Red waste: `redwaste`

Asked. -10 °C, damp 0. On its ground: `rust` 90, `blacksand` 8, `scree` 2.

|  | How much | Of |
| --- | --- | --- |
| Rocks | 0.26 | `boulder` 57, `crag` 23, `slab` 20, `spire` 1 |
| Stones | 0.4 | `shard` 47, `cobble` 31, `rubble` 22 |

### Crystal country: `crystalwaste`

Asked. -4 °C, damp 0.2. On its ground: `regolith` 49, `gravel` 34, `chitin` 17.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.05 | `crystaltree` |
| Under them | 0.02 | `glowcap` |
| Rocks | 0.3 | `crystal` 73, `crag` 26, `spire` 1 |
| Stones | 0.3 | `shard` |

### Something else's country: `otherworld`

Asked. 16 °C, damp 0.6. On its ground: `mycelium` 76, `chitin` 15, `dirt` 9.

|  | How much | Of |
| --- | --- | --- |
| Trees | 0.5 | `capstalk` 32, `bulbtree` 32, `tendril` 26, `spiretree` 11 |
| Under them | 0.32 | `coilfern` 43, `pods` 32, `glowcap` 26 |
| Rocks | 0.08 | `boulder` 79, `crystal` 21 |
| Stones | 0.1 | `cobble` |

## Plants

### Trees

| Plant |  | Metres tall | Year, °C | Rain | Damp | Steepest | Of |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Oak: `oak` | A short thick trunk, crooked limbs that reach out level, a wide crown in great lumps | 15 to 22 | 5 to 17 | 0.35 to 0.95 | 0.2 to 0.8 | 32° | any |
| Beech: `beech` | Smooth and grey as an elephant's leg, with a tall close crown that lets little light through | 22 to 30 | 5 to 14 | 0.45 to 0.95 | 0.3 to 0.7 | 34° | any |
| Birch: `birch` | Slender and white, dark at the foot, with fine twigs that hang and a crown full of sky | 14 to 21 | -4 to 12 | 0.3 to 0.9 | 0.25 to 0.85 | 36° | any |
| Maple: `maple` | A round close dome on a short straight trunk, and the best red and gold of the autumn | 14 to 21 | 3 to 14 | 0.4 to 0.95 | 0.3 to 0.75 | 32° | any |
| Red garden maple: `redmaple` | Small and spreading on several bent stems, its deep red leaves in level layers | 4.5 to 7.5 | 7 to 18 | 0.45 to 0.95 | 0.35 to 0.75 | 30° | any |
| Ash: `ash` | Tall and open, with limbs that sweep up at their ends and leaves that let the light down | 20 to 28 | 5 to 15 | 0.4 to 0.95 | 0.35 to 0.8 | 34° | any |
| Rowan: `rowan` | A small light tree of the hills, hung with orange berries at the end of summer | 6 to 11 | -3 to 12 | 0.35 to 0.95 | 0.25 to 0.8 | 42° | any |
| Linden: `linden` | A tall close dome, widest low down, with a skirt of leaves almost to the ground | 20 to 29 | 3 to 15 | 0.4 to 0.9 | 0.3 to 0.75 | 28° | any |
| Lombardy poplar: `poplar` | A green column, every bough climbing beside the trunk: what lines a road or a river | 22 to 32 | 4 to 18 | 0.3 to 0.9 | 0.3 to 0.9 | 25° | any |
| Weeping willow: `willow` | A broad crown that falls to the water in long curtains | 11 to 17 | 3 to 19 | 0.35 to 0.95 | 0.5 to 1 | 22° | any |
| Alder: `alder` | A dark pointed tree that stands with its feet wet | 13 to 20 | 1 to 15 | 0.4 to 1 | 0.55 to 1 | 28° | any |
| Plane: `plane` | The tree of southern squares: pale patched bark, heavy limbs and a high broad shade | 20 to 30 | 9 to 21 | 0.3 to 0.85 | 0.3 to 0.8 | 24° | any |
| Apple: `apple` | Low, round and crooked, pink in spring and red with fruit in autumn | 4 to 6.5 | 5 to 16 | 0.35 to 0.85 | 0.3 to 0.7 | 20° | any |
| Cherry: `cherry` | A spreading vase of limbs, for one week of spring nothing but blossom | 6 to 10 | 6 to 18 | 0.4 to 0.95 | 0.3 to 0.75 | 26° | any |
| Ginkgo: `ginkgo` | Older than the flowers: stiff boughs at odd angles, and pure gold for a week | 16 to 26 | 7 to 18 | 0.35 to 0.9 | 0.3 to 0.75 | 26° | any |
| Olive: `olive` | Grey and silver, on a trunk that age has split and wound like rope | 5 to 8.5 | 12 to 23 | 0.12 to 0.65 | 0.1 to 0.55 | 36° | any |
| Gum tree: `eucalyptus` | Pale and bare for most of its height, with thin leaves in tufts at the ends of long limbs | 24 to 40 | 11 to 27 | 0.2 to 0.9 | 0.1 to 0.7 | 34° | any |
| Umbrella pine: `stonepine` | A bare trunk with a flat green umbrella held up to the sun | 14 to 23 | 12 to 22 | 0.15 to 0.7 | 0.08 to 0.6 | 36° | any |
| Cypress: `cypress` | A dark flame, straight up beside a white wall or a grave | 12 to 22 | 11 to 24 | 0.12 to 0.7 | 0.08 to 0.6 | 36° | any |
| Cedar: `cedar` | Great level plates of dark green, one over another, on a trunk three men cannot circle | 20 to 32 | 5 to 19 | 0.25 to 0.85 | 0.15 to 0.65 | 34° | any |
| Umbrella thorn: `acacia` | A forked trunk and a crown as flat as a table, browsed level by giraffes | 7 to 13 | 17 to 31 | 0.1 to 0.6 | 0.02 to 0.5 | 26° | any |
| Baobab: `baobab` | A bottle of a trunk that holds a pond, with arms like roots stuck in the sky | 14 to 22 | 19 to 32 | 0.08 to 0.6 | 0.02 to 0.5 | 22° | any |
| Dragon tree: `dragontree` | It forks and forks again, and holds a roof of swords over its own shade | 5.5 to 10 | 14 to 29 | 0.08 to 0.6 | 0.02 to 0.5 | 38° | any |
| Banyan: `fig` | A wood in one tree: it lets roots down from its limbs, and they become trunks | 14 to 24 | 19 to 30 | 0.45 to 1 | 0.35 to 0.95 | 28° | any |
| Teak: `teak` | Straight as a mast and bare a long way up, with leaves as large as plates | 24 to 36 | 20 to 30 | 0.4 to 0.9 | 0.3 to 0.75 | 30° | any |
| Kapok: `kapok` | The giant of the rain forest: walls of root at its foot and a crown above all the others | 38 to 56 | 21 to 31 | 0.5 to 1 | 0.4 to 0.95 | 28° | any |
| Mangrove: `mangrove` | It walks into the sea on arched roots, and holds the mud behind it | 5 to 11 | 19 to 31 | 0.3 to 1 | 0.8 to 1 | 14° | any |
| Spruce: `spruce` | A tall dark spire whose boughs sag and sweep up again, hung with fringes | 20 to 34 | -5 to 10 | 0.3 to 1 | 0.3 to 0.85 | 42° | any |
| Fir: `fir` | Straight, close and even, its boughs in flat shelves to a narrow top | 24 to 44 | -1 to 13 | 0.4 to 1 | 0.35 to 0.85 | 42° | any |
| Larch: `larch` | The conifer that drops its needles: soft green in spring, burning gold before the snow | 18 to 34 | -9 to 10 | 0.2 to 0.9 | 0.2 to 0.7 | 44° | any |
| Pine: `pine` | A long trunk, orange where the sun reaches it, under a few ragged clouds of needles | 16 to 30 | -6 to 17 | 0.2 to 0.9 | 0.1 to 0.8 | 42° | any |
| Giant sequoia: `sequoia` | A red tower thicker than a house, with a crown that begins where other trees end | 55 to 82 | 5 to 15 | 0.4 to 1 | 0.3 to 0.9 | 34° | any |
| Yew: `yew` | Dark, broad and older than the church beside it, on a trunk like many grown together | 8 to 14 | 4 to 16 | 0.4 to 0.95 | 0.3 to 0.7 | 38° | any |
| Araucaria: `araucaria` | A candelabrum: bare boughs in rings, turned up at the ends, each with its own tuft | 20 to 34 | 9 to 23 | 0.35 to 0.95 | 0.25 to 0.75 | 34° | any |
| Elder oak: `greatoak` | As old as the hills round it: limbs like oaks themselves, deep in moss, and a hollow one can stand in | 22 to 32 | 5 to 18 | 0.4 to 1 | 0.3 to 0.85 | 26° | `fantasy` |
| Dead tree: `deadtree` | Silver and leafless, its limbs like hands | 8 to 15 | -30 to 45 | 0 to 1 | 0 to 1 | 40° | any |
| Snag: `snag` | What a storm left standing: a broken bole with a few stubs | 4.5 to 9.5 | -30 to 45 | 0 to 1 | 0 to 1 | 40° | any |
| Burnt tree: `burnttree` | A black pole with the stumps of its boughs, after the fire | 9 to 18 | -30 to 45 | 0 to 1 | 0 to 1 | 42° | any |
| Coconut palm: `palm` | A leaning ringed trunk with a swollen foot and a mop of long drooping fronds, nuts at its heart. | 9 to 15 | 20 to 32 | 0.25 to 1 | 0.15 to 0.85 | 35° | any |
| Date palm: `datepalm` | A straight stout trunk studded with the stumps of old leaves, a dense grey-green head and hanging dates. | 9 to 17 | 17 to 32 | 0 to 0.35 | 0.3 to 0.9 | 25° | any |
| Tree fern: `treefern` | A dark shaggy stem under a wide flat umbrella of lacy fronds, the youngest still rolled up. | 4 to 9 | 12 to 28 | 0.55 to 1 | 0.45 to 1 | 45° | any |
| Cycad: `cycad` | A thick scaly column with a stiff dark crown and a great cone in the middle: a tree from before flowers. | 2.6 to 5 | 14 to 30 | 0.2 to 0.9 | 0.1 to 0.7 | 40° | any |
| Saguaro: `saguaro` | The great candelabra cactus: a ribbed column, and arms only after its first century. | 5 to 11 | 15 to 30 | 0 to 0.25 | 0 to 0.3 | 40° | any |
| Joshua tree: `joshua` | A yucca that would be a tree: shaggy limbs forking every which way, a burr of daggers on every end. | 4 to 8.5 | 8 to 24 | 0.02 to 0.3 | 0 to 0.3 | 35° | any |
| Bamboo: `bamboo` | A stand of jointed canes as thick as an arm, hanging over at their feathery tips. | 8 to 14 | 9 to 30 | 0.45 to 1 | 0.35 to 0.95 | 40° | any |
| Giant horsetail: `horsetail` | A jointed green mast with a ring of thin branches at every joint: the tree of the coal swamps. | 7 to 15 | 12 to 32 | 0.5 to 1 | 0.65 to 1 | 25° | `prehistoric` |
| Cap tree: `capstalk` | A cap as wide as a house on a winding stalk, with young ones on its side and threads at its rim | 8 to 17 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Bladder tree: `bulbtree` | Boughs held up by bladders of light gas, their seams alight | 6 to 13 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Coil tree: `tendril` | Arms that stand up out of one knuckle and wind shut at the ends | 6 to 14 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Spire tree: `spiretree` | One leaf that winds round a mast from the ground to the tip and never stops growing | 11 to 24 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Crystal tree: `crystaltree` | A hand of five horny fingers closed on crystals that it sweats out | 5 to 13 | -40 to 32 | 0 to 1 | 0 to 1 | 40° | `scifi`, `alien` |

### Shrubs, ferns and what stands under trees

| Plant |  | Metres tall | Year, °C | Rain | Damp | Steepest | Of |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hazel: `hazel` | Many straight grey-brown stems out of one foot, fanning into a round leafy top. | 3 to 5.5 | 2 to 17 | 0.35 to 0.9 | 0.3 to 0.8 | 45° | any |
| Hawthorn: `hawthorn` | A dense crooked thorn, white with blossom in spring and red with haws in autumn. | 3 to 6 | 2 to 17 | 0.3 to 0.85 | 0.2 to 0.75 | 45° | any |
| Elder: `elder` | A loose arching bush with corky stems, held over with flat cream plates of flowers in June and hung with black berries in September. | 2.4 to 4.8 | 3 to 18 | 0.35 to 0.95 | 0.35 to 0.85 | 45° | any |
| Holly: `holly` | A dark shining cone, leafy to the ground, with red berries in the cold months. | 3 to 8 | 4 to 18 | 0.4 to 1 | 0.3 to 0.8 | 45° | any |
| Juniper: `juniper` | Blue-green and prickly, several ragged stems from one foot, as often lying out as upright. | 1.3 to 3.4 | -6 to 17 | 0.1 to 0.8 | 0.05 to 0.6 | 55° | any |
| Gorse: `gorse` | A green cushion of spines, on fire with yellow flowers. | 1 to 2.2 | 4 to 15 | 0.4 to 0.95 | 0.15 to 0.7 | 55° | any |
| Broom: `broom` | A sheaf of green whips, hung with yellow in spring. | 1.2 to 2.3 | 5 to 18 | 0.25 to 0.8 | 0.1 to 0.6 | 50° | any |
| Sagebrush: `sage` | Silver-grey and aromatic, a low twisted bush of dry country. | 0.5 to 1.3 | -2 to 18 | 0.03 to 0.4 | 0 to 0.35 | 45° | any |
| Heather: `heather` | A springy low mat, purple over the whole hill in late summer. | 0.24 to 0.5 | -3 to 13 | 0.45 to 1 | 0.25 to 0.9 | 50° | any |
| Bilberry: `bilberry` | Knee-high, bright green under northern trees, blue-black berries, then scarlet. | 0.22 to 0.48 | -5 to 11 | 0.4 to 1 | 0.35 to 0.85 | 50° | any |
| Dwarf birch: `dwarfbirch` | Wiry dark twigs and round leaves the size of a coin, blood red in autumn. | 0.35 to 0.95 | -12 to 3 | 0.25 to 0.9 | 0.35 to 0.95 | 45° | any |
| Dwarf willow: `dwarfwillow` | A tree that creeps: a mat of round leaves a hand high, yellow before the snow. | 0.12 to 0.3 | -14 to 1 | 0.25 to 0.9 | 0.4 to 1 | 50° | any |
| Lavender: `lavender` | A grey-green cushion bristling with violet spikes. | 0.5 to 0.9 | 9 to 20 | 0.12 to 0.5 | 0.05 to 0.4 | 40° | any |
| Oleander: `oleander` | Tall straight stems with leaves like lances and pink flowers all summer, along dry streams. | 2 to 4 | 13 to 28 | 0.03 to 0.55 | 0.3 to 0.95 | 35° | any |
| Creosote bush: `creosote` | Thin dark stems from one point and few small leaves, each bush well apart from the next. | 1.2 to 2.7 | 14 to 30 | 0 to 0.2 | 0 to 0.2 | 40° | any |
| Thornbush: `thornbush` | A flat tangle of grey twigs and white thorns with a haze of small leaves. | 1.5 to 3.2 | 15 to 32 | 0.03 to 0.45 | 0 to 0.45 | 40° | any |
| Sea grape: `seagrape` | Leaves like dinner plates on a sprawling grey bush at the top of a beach. | 1.5 to 4 | 21 to 32 | 0.25 to 0.9 | 0.1 to 0.7 | 35° | any |
| Bramble: `bramble` | Red arching canes that root where they touch, thorns, and blackberries. | 0.8 to 1.7 | 2 to 17 | 0.35 to 0.95 | 0.25 to 0.8 | 50° | any |
| Hedge: `hedgebush` | A metre and a half of clipped beech that joins its like into a line, and keeps its brown leaves all winter. | 1.35 to 1.75 | 1 to 24 | 0.25 to 1 | 0.15 to 0.85 | 30° | any |
| Banana: `banana` | Not a tree but a rolled sheaf of leaf stalks, with huge torn paddles and a hanging bunch. | 2.8 to 5.2 | 18 to 32 | 0.4 to 1 | 0.4 to 0.95 | 35° | any |
| Elephant ear: `elephantear` | Hearts a metre long on tall stalks, in the shade of the rain forest. | 1 to 2.3 | 18 to 32 | 0.5 to 1 | 0.55 to 1 | 40° | any |
| Fern: `fern` | A shuttlecock of arching fronds with the young ones rolled up in the middle. | 0.6 to 1.25 | 0 to 26 | 0.4 to 1 | 0.4 to 1 | 60° | any |
| Bracken: `bracken` | Waist-high and all over the hillside: green tables on single stalks, russet from the first frost. | 0.8 to 1.7 | 2 to 20 | 0.35 to 1 | 0.2 to 0.75 | 55° | any |
| Low cycad: `cycadlow` | A stiff dark crown of leaves on a stump of scales, as it stood under the feet of dinosaurs. | 0.8 to 1.6 | 14 to 30 | 0.2 to 0.95 | 0.1 to 0.75 | 45° | any |
| Yucca: `yucca` | A ball of blue-green daggers, and in good years a tall spike of white bells. | 1.2 to 2.3 | 8 to 28 | 0.02 to 0.45 | 0 to 0.4 | 45° | any |
| Agave: `agave` | A great rosette of thick blue-grey leaves, each with a black needle for a tip. | 0.8 to 1.6 | 11 to 30 | 0 to 0.45 | 0 to 0.4 | 50° | any |
| Aloe: `aloe` | Toothed fleshy leaves on a short shaggy stem, and torches of red and yellow above them. | 1.1 to 2.6 | 14 to 30 | 0.03 to 0.45 | 0 to 0.45 | 50° | any |
| Prickly pear: `pricklypear` | Pads that grow out of pads, red fruit along their rims. | 0.9 to 2.1 | 9 to 30 | 0 to 0.4 | 0 to 0.35 | 45° | any |
| Barrel cactus: `barrelcactus` | A ribbed cask with hooked golden spines and a ring of flowers on its head. | 0.5 to 1.3 | 14 to 30 | 0 to 0.25 | 0 to 0.3 | 45° | any |
| Tumbleweed: `tumbleweed` | A ball of dry twigs that the wind has torn off its root. | 0.45 to 1 | 4 to 28 | 0 to 0.3 | 0 to 0.3 | 25° | any |
| Fallen log: `log` | A trunk that fell long ago: moss along its back, brackets of fungus, one end snapped. | 0.42 to 0.85 | -6 to 28 | 0.3 to 1 | 0.25 to 1 | 25° | any |
| Tree stump: `stump` | Cut one winter: the rings to count, a torn edge where it fell, roots like a hand. | 0.45 to 0.85 | -6 to 28 | 0.15 to 1 | 0.1 to 1 | 35° | any |
| Driftwood: `driftwood` | A tree the sea has had: bleached, smooth, its roots still spread. | 0.6 to 1.3 | -10 to 32 | 0 to 1 | 0 to 1 | 20° | any |
| Termite mound: `termites` | A red earth castle, harder than brick, taller than whoever looks at it. | 1.6 to 3.8 | 19 to 34 | 0.05 to 0.6 | 0 to 0.5 | 25° | any |
| Vines: `vines` | Grapes on a stake and wires; one meets the next along its row | 1.5 to 1.85 | 8 to 21 | 0.15 to 0.6 | 0.1 to 0.5 | 32° | any |
| Reeds: `reeds` | Tall canes with brown plumes that hide the edge of any still water | 1.9 to 2.9 | -4 to 30 | 0 to 1 | 0.75 to 1 | 35° | any |
| Cattails: `cattails` | Brown clubs over straps of leaf, with their feet in the water | 1.5 to 2.2 | -3 to 27 | 0.1 to 1 | 0.8 to 1 | 35° | any |
| Sedge clump: `sedgeclump` | A fountain of dark green blades out of black mud | 0.65 to 1.05 | -8 to 24 | 0.35 to 1 | 0.72 to 1 | 35° | any |
| Papyrus: `papyrus` | Green mops on stems taller than a man, along slow rivers of the hot countries | 2.1 to 3.4 | 15 to 32 | 0 to 1 | 0.78 to 1 | 35° | any |
| Marram clump: `marramclump` | A great stiff tuft on the crest of a dune | 0.65 to 1.1 | 2 to 28 | 0 to 0.9 | 0 to 0.45 | 42° | any |
| Kelp: `kelp` | A forest that stands in cold water and streams with it | 3.4 to 6 | -2 to 17 | 0 to 1 | 0 to 1 | 35°; in water 7.5 to 24 m deep | any |
| Sea grass: `seagrass` | Meadows under shallow water, combed by the tide | 0.35 to 0.75 | 4 to 30 | 0 to 1 | 0 to 1 | 35°; in water 1 to 9 m deep | any |
| Fan coral: `coralfan` | A purple lattice as wide as a man's arms, set across the current | 0.55 to 1.15 | 19 to 32 | 0 to 1 | 0 to 1 | 60°; in water 2 to 20 m deep | any |
| Brain coral: `coralhead` | A dome with a maze over it, a hand's breadth for every ten years | 0.3 to 1.05 | 19 to 32 | 0 to 1 | 0 to 1 | 50°; in water 1.6 to 18 m deep | any |
| Antler coral: `coralbranch` | Thickets of blunt horns, pale where they grow | 0.4 to 0.85 | 20 to 32 | 0 to 1 | 0 to 1 | 50°; in water 1.2 to 12 m deep | any |
| Pods: `pods` | A clutch of ribbed eggs; the ripe ones have come open and shine | 0.7 to 1.5 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Coil fern: `coilfern` | Fronds that never quite unroll, with a light in the heart of each coil | 0.8 to 1.7 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |
| Lamp caps: `glowcap` | Caps to the knee that light the ground under them | 0.35 to 0.85 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |

### Flowers and small plants

| Plant |  | Metres tall | Year, °C | Rain | Damp | Steepest | Of |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Daisies: `daisies` | White rays round a yellow eye, thick on banks and in meadows | 0.22 to 0.38 | -1 to 18 | 0.3 to 0.9 | 0.25 to 0.8 | 35° | any |
| Poppies: `poppies` | Thin red bowls on hairy stalks, where the ground was turned | 0.4 to 0.62 | 5 to 21 | 0.15 to 0.65 | 0.1 to 0.6 | 35° | any |
| Buttercups: `buttercups` | Small cups of shining yellow over damp grass | 0.26 to 0.46 | -3 to 17 | 0.4 to 1 | 0.4 to 0.95 | 35° | any |
| Bluebells: `bluebells` | Bowed stalks hung with violet bells: a blue floor to a wood in spring | 0.26 to 0.42 | 5 to 14 | 0.45 to 0.95 | 0.35 to 0.85 | 35° | any |
| Foxglove: `foxglove` | A tall spire of purple gloves at the edge of a wood | 0.9 to 1.5 | 4 to 14 | 0.45 to 0.95 | 0.3 to 0.8 | 35° | any |
| Clover: `clover` | Three leaves to a stalk and round heads that bees work | 0.12 to 0.2 | 0 to 24 | 0.3 to 0.95 | 0.25 to 0.85 | 35° | any |
| Fireweed: `fireweed` | Magenta spires, the first thing up after a fire or a felling | 0.9 to 1.5 | -8 to 11 | 0.3 to 0.95 | 0.25 to 0.8 | 35° | any |
| Edelweiss: `edelweiss` | Stars of white felt on high dry ledges | 0.1 to 0.19 | -7 to 3 | 0.3 to 0.8 | 0.15 to 0.6 | 50° | any |
| Yarrow: `yarrow` | Flat white heads over leaves like feathers, on dry grass | 0.42 to 0.72 | -3 to 24 | 0.12 to 0.7 | 0.05 to 0.6 | 35° | any |
| Lupin: `lupin` | Dense blue candles over leaves like open hands | 0.6 to 1 | -3 to 14 | 0.2 to 0.8 | 0.15 to 0.7 | 35° | any |
| Sunflower: `sunflowers` | A great yellow face taller than a man | 1.5 to 2.3 | 9 to 26 | 0.15 to 0.6 | 0.15 to 0.6 | 35° | any |
| Desert flowers: `desertbloom` | Bright stars on a grey cushion, a week after rain | 0.11 to 0.2 | 12 to 30 | 0 to 0.25 | 0 to 0.35 | 35° | any |
| Cotton grass: `cottongrass` | White wool nodding over a bog | 0.28 to 0.5 | -9 to 10 | 0.45 to 1 | 0.7 to 1 | 35° | any |
| Mushrooms: `mushrooms` | A huddle of brown caps in the leaf mould | 0.09 to 0.17 | -3 to 26 | 0.45 to 1 | 0.45 to 1 | 35° | any |
| Toadstools: `toadstools` | Red caps with white warts, and nobody eats them twice | 0.17 to 0.32 | -3 to 16 | 0.45 to 1 | 0.4 to 0.95 | 35° | any |
| Clubmoss: `clubmoss` | Shingled green shoots with a yellow club to each, older than flowers | 0.14 to 0.26 | -4 to 26 | 0.45 to 1 | 0.45 to 1 | 35° | any |
| Water lily: `lilypads` | Round leaves flat on still water, and a white flower that shuts at night | 0.11 to 0.17 | 2 to 30 | 0 to 1 | 0 to 1 | 35°; in water 0.2 to 1.5 m deep | any |
| Cabbages: `cabbages` | A tight head in a ruff of blue-green leaves | 0.26 to 0.38 | 2 to 22 | 0.3 to 0.9 | 0.3 to 0.75 | 14° | any |
| Light buds: `glowbuds` | Drops of light on wires, by the thousand where it is dark | 0.16 to 0.34 | 2 to 32 | 0.15 to 1 | 0.1 to 1 | 40° | `scifi`, `alien` |

### Grass

| Plant |  | Metres tall | Year, °C | Rain | Damp | Steepest | Of |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Short grass: `turf` | The green of lawns, banks and grazed hills | 0.09 to 0.16 | -6 to 22 | 0.25 to 1 | 0.2 to 0.85 | 48° | any |
| Meadow grass: `meadowgrass` | Knee-high grass in seed, as it stands before it is mown | 0.45 to 0.7 | -2 to 20 | 0.3 to 0.9 | 0.25 to 0.8 | 35° | any |
| Dry grass: `drytuft` | Bunches of straw-coloured grass with bare earth between | 0.28 to 0.5 | 4 to 30 | 0.05 to 0.45 | 0 to 0.45 | 35° | any |
| Tussock: `tussock` | A mop of long grass on a mound of its own dead leaves | 0.45 to 0.8 | -6 to 14 | 0.25 to 0.95 | 0.3 to 1 | 35° | any |
| Marram: `marram` | The stiff grey-green grass that holds a sand dune together | 0.5 to 0.9 | 2 to 24 | 0.05 to 0.9 | 0 to 0.4 | 42° | any |
| Sedge: `sedge` | Three-sided blades and brown knots of seed on wet ground | 0.35 to 0.6 | -8 to 22 | 0.35 to 1 | 0.6 to 1 | 35° | any |
| Rice grass: `ricegrass` | Wiry bunches under a haze of seed, out on dry sand | 0.35 to 0.6 | 2 to 24 | 0.03 to 0.4 | 0 to 0.35 | 35° | any |
| Wheat: `wheat` | A stand of ripe corn, waist high | 0.8 to 1.05 | 3 to 24 | 0.15 to 0.7 | 0.15 to 0.65 | 14° | any |
| Barley: `barley` | Bowed ears with long bristles that run like water in a wind | 0.65 to 0.92 | 0 to 22 | 0.12 to 0.65 | 0.12 to 0.6 | 16° | any |
| Maize: `maize` | Taller than a man, with leaves like straps and cobs in the crook of them | 1.8 to 2.5 | 9 to 28 | 0.25 to 0.8 | 0.2 to 0.7 | 14° | any |
| Rice: `rice` | Bright clumps standing in water, the ears hanging when it is ripe | 0.6 to 0.9 | 14 to 30 | 0.35 to 1 | 0.6 to 1 | 12° | any |

## Rocks and stones

Shapes. What they are of is the rock of the place, unless said.

| Shape |  | Layer | Metres across, high, deep | Of |
| --- | --- | --- | --- | --- |
| Boulder: `boulder` | A block worn round, a few of its faces still flat | rocks | 1.2 to 3.2 × 0.8 to 2.2 × 1.1 to 2.8 | the place’s |
| Slab: `slab` | A tilted plate, one end propped up | rocks | 2 to 4.5 × 0.7 to 1.5 × 1.6 to 3.2 | the place’s |
| Crag: `crag` | Broken rock: blocks between joints, stepping down from the tallest | rocks | 4 to 9 × 3 to 8 × 3.5 to 7 | the place’s |
| Outcrop: `outcrop` | Beds of rock that come out of the ground, a broken face on one side | rocks | 5 to 12 × 0.9 to 2.8 × 4 to 9 | the place’s |
| Tor: `tor` | Great worn blocks piled one on another | rocks | 4 to 9 × 4 to 10 × 3.2 to 6 | the place’s |
| Hoodoo: `hoodoo` | A neck of soft rock under a lid of hard | rocks | 2.6 to 6.5 × 5 to 18 × 2.5 to 6 | the place’s |
| Spire: `spire` | A bundle of pinnacles | rocks | 7 to 14 × 15 to 40 × 6.5 to 13 | the place’s |
| Arch: `arch` | A wall of rock worn through: one walks under it | rocks | 11 to 30 × 8 to 21 × 3.4 to 7.5 | the place’s |
| Sea stack: `stack` | A tower the sea has cut off from its cliff | rocks | 9 to 24 × 15 to 45 × 8 to 20 | the place’s |
| Basalt columns: `column` | Six-sided columns broken off at unequal heights | rocks | 2.8 to 6.5 × 1.5 to 6 × 2.6 to 5.5 | the place’s |
| Crystals: `crystal` | Six-sided prisms from one root | rocks | 1.2 to 4.5 × 1.4 to 5.5 × 1.2 to 4.2 | `crystal` |
| Serac: `serac` | Leaning fins of ice between crevasses | rocks | 4 to 11 × 4 to 14 × 3.5 to 8 | `glacier` |
| Block of ice: `iceblock` | A fallen block, its edges melted a little | rocks | 1.2 to 3.4 × 0.9 to 2.4 × 1.1 to 3 | `glacier` |
| Iceberg: `iceberg` | A table or a peak of ice, seven parts in eight of it under water (floats) | rocks | 22 to 85 × 9 to 28 × 18 to 65 | `glacier` |
| Floe: `floe` | A plate of sea ice (floats) | rocks | 4 to 14 × 0.18 to 0.5 × 3.5 to 11 | `ice` |
| Snow drift: `drift` | What the wind let fall: a long back, a sharp crest | rocks | 3 to 9 × 0.5 to 1.7 × 4 to 12 | `snow` |
| Coral rock: `coralrock` | An old reef the sea has let go of: pitted, gnawed in at its foot | rocks | 1.8 to 6 × 1 to 3 × 1.6 to 5 | `reef` |
| Stone: `cobble` | A loose stone, worn smooth | stones | 0.18 to 0.5 × 0.1 to 0.32 × 0.16 to 0.42 | the place’s |
| Shard: `shard` | A splinter with sharp edges | stones | 0.22 to 0.75 × 0.08 to 0.3 × 0.16 to 0.5 | the place’s |
| Rubble: `rubble` | A small heap of broken stone | stones | 0.9 to 2.2 × 0.28 to 0.7 × 0.8 to 2 | the place’s |
| Shingle: `shingle` | A patch of flat pebbles | stones | 0.8 to 1.7 × 0.06 to 0.11 × 0.7 to 1.5 | the place’s |
| Dry-stone wall: `drystone` | A length of the wall round a field, laid without mortar, stones on edge along its top | stones | 1.36 to 1.44 × 0.93 to 0.98 × 0.62 to 0.7 | the place’s |
| Splinters of ice: `iceshard` | Broken ice that stands on end | stones | 0.4 to 1.3 × 0.25 to 0.95 × 0.35 to 1.1 | `ice` |

### Ore

What a boulder, a crag, an outcrop or a tor may bear, by the stone it is of: one in six does. `thingsNear` says which.

| Ore |  | In |
| --- | --- | --- |
| Copper: `copper` | A green vein, and green stains that run down the rock from it | `granite`, `slate`, `redrock` |
| Tin: `tin` | Dark glittering seams in veins of white quartz | `granite`, `slate` |
| Iron: `iron` | Bands of rust red along the beds of the rock | `sandstone`, `limestone` |
| Flint: `flint` | Rows of black lumps | `chalk` |

## Surfaces

What ground is made of, and what a game is told of it: how it holds a foot, how fast one goes on it, how far one sinks, the sound of a step.

| Surface | Colour, and towards | Repeats, m | Dull | Grip | Pace | Sinks, m | Sound |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Short grass: `grass` | `#5d7a38`, `#7f8246` | 2.5 | 0.92 | 1 | 1 | 0 | grass |
| Long grass: `meadow` | `#6f8440`, `#969250` | 3 | 0.94 | 1 | 0.92 | 0.02 | grass |
| Dry grass: `drygrass` | `#a8965a`, `#7f8248` | 3 | 0.95 | 1 | 1 | 0 | grass |
| Fallen leaves: `litter` | `#6b4e30`, `#4a3a28` | 2.5 | 0.93 | 0.95 | 0.96 | 0.02 | leaves |
| Pine needles: `needles` | `#5a4028`, `#7d5c3a` | 2 | 0.94 | 0.95 | 0.98 | 0.01 | leaves |
| Moss: `moss` | `#4b6528`, `#77743a` | 1.8 | 0.97 | 0.85 | 0.96 | 0.02 | grass |
| Heather and turf: `heath` | `#5e5238`, `#75505a` | 2.5 | 0.95 | 1 | 0.9 | 0.02 | grass |
| Tundra: moss, lichen and stones: `lichen` | `#7a7650`, `#8c6a48` | 2.2 | 0.95 | 0.95 | 0.94 | 0.02 | grass |
| Forest floor of the hot countries: `jungle` | `#4a4526`, `#3f5a28` | 2.5 | 0.85 | 0.9 | 0.9 | 0.03 | leaves |
| Earth: `dirt` | `#6e5539`, `#7f6848` | 2.5 | 0.93 | 1 | 1 | 0 | dirt |
| Red earth: `redearth` | `#96502f`, `#a9683f` | 2.5 | 0.93 | 1 | 1 | 0 | dirt |
| Mud: `mud` | `#4a3a28`, `#5a4a35` | 2 | 0.35 | 0.6 | 0.65 | 0.1 | mud |
| Cracked clay: `cracked` | `#9c8566`, `#87704f` | 3 | 0.9 | 1 | 1 | 0 | dirt |
| Peat: `peat` | `#33271b`, `#463626` | 2 | 0.6 | 0.7 | 0.75 | 0.08 | mud |
| Beach sand: `sand` | `#cdb68a`, `#bba377` | 3 | 0.9 | 0.85 | 0.85 | 0.04 | sand |
| Wet sand: `wetsand` | `#94805c`, `#867350` | 3 | 0.35 | 0.9 | 0.95 | 0.02 | sand |
| Dune sand: `dune` | `#d3a468`, `#c48f55` | 4 | 0.92 | 0.75 | 0.72 | 0.08 | sand |
| Coral sand: `coral` | `#ece0c4`, `#dccfae` | 3 | 0.88 | 0.85 | 0.85 | 0.04 | sand |
| Volcanic sand: `blacksand` | `#3a3735`, `#4c4643` | 3 | 0.85 | 0.85 | 0.85 | 0.04 | sand |
| Gravel: `gravel` | `#857d70`, `#9a9080` | 2 | 0.9 | 0.85 | 0.94 | 0.01 | gravel |
| River pebbles: `pebbles` | `#7d7a72`, `#968c7c` | 1.6 | 0.7 | 0.8 | 0.88 | 0.01 | gravel |
| Scree: `scree` (rock) | `#77726a`, `#8a857c` | 4 | 0.92 | 0.65 | 0.72 | 0.03 | gravel |
| Red gravel: `redgravel` | `#955f42`, `#ab7555` | 2 | 0.9 | 0.85 | 0.94 | 0.01 | gravel |
| Red pebbles: `redpebbles` | `#8c6350`, `#a27a62` | 1.6 | 0.7 | 0.8 | 0.88 | 0.01 | gravel |
| Red scree: `redscree` (rock) | `#96553a`, `#b0704f` | 4 | 0.92 | 0.65 | 0.72 | 0.03 | gravel |
| Golden gravel: `goldgravel` | `#ad8c60`, `#c2a376` | 2 | 0.9 | 0.85 | 0.94 | 0.01 | gravel |
| Golden pebbles: `goldpebbles` | `#a38968`, `#b79f7e` | 1.6 | 0.7 | 0.8 | 0.88 | 0.01 | gravel |
| Golden scree: `goldscree` (rock) | `#ab8156`, `#c49c6e` | 4 | 0.92 | 0.65 | 0.72 | 0.03 | gravel |
| Pale gravel: `palegravel` | `#b7af9b`, `#ccc5b3` | 2 | 0.9 | 0.85 | 0.94 | 0.01 | gravel |
| Pale pebbles: `palepebbles` | `#aea795`, `#c4beae` | 1.6 | 0.7 | 0.8 | 0.88 | 0.01 | gravel |
| Pale scree: `palescree` (rock) | `#b3ac99`, `#c9c2b1` | 4 | 0.92 | 0.65 | 0.72 | 0.03 | gravel |
| Dark gravel: `darkgravel` | `#565350`, `#686460` | 2 | 0.9 | 0.85 | 0.94 | 0.01 | gravel |
| Dark pebbles: `darkpebbles` | `#55534f`, `#696660` | 1.6 | 0.7 | 0.8 | 0.88 | 0.01 | gravel |
| Dark scree: `darkscree` (rock) | `#52504d`, `#66625d` | 4 | 0.92 | 0.65 | 0.72 | 0.03 | gravel |
| Granite: `granite` (rock) | `#807c77`, `#96908a` | 6 | 0.85 | 1 | 1 | 0 | rock |
| Limestone: `limestone` (rock) | `#b5ad98`, `#cbc4b0` | 6 | 0.88 | 1 | 1 | 0 | rock |
| Sandstone: `sandstone` (rock) | `#b77b4d`, `#cf9a68` | 6 | 0.9 | 1 | 1 | 0 | rock |
| Red rock: `redrock` (rock) | `#a5512f`, `#c1754a` | 6 | 0.9 | 1 | 1 | 0 | rock |
| Basalt: `basalt` (rock) | `#4a4846`, `#5b5854` | 5 | 0.82 | 1 | 1 | 0 | rock |
| Slate: `slate` (rock) | `#565c63`, `#6b7076` | 5 | 0.75 | 0.9 | 1 | 0 | rock |
| Chalk: `chalk` (rock) | `#dcd8ca`, `#ebe8dc` | 6 | 0.92 | 1 | 1 | 0 | rock |
| Young lava: `lava` (rock) | `#2d2826`, `#3f3733` | 5 | 0.8 | 1 | 0.85 | 0 | rock |
| Snow: `snow` | `#eef2f7`, `#e0e8f2` | 4 | 0.75 | 0.6 | 0.7 | 0.18 | snow |
| Old packed snow: `firn` | `#dde6ee`, `#cfdbe6` | 5 | 0.55 | 0.5 | 0.88 | 0.04 | snow |
| Glacier ice: `glacier` (rock) | `#a9c9d8`, `#cfe2ea` | 6 | 0.25 | 0.18 | 0.75 | 0 | ice |
| Lake ice: `ice` | `#9dbccb`, `#c5d8e0` | 6 | 0.12 | 0.1 | 0.7 | 0 | ice |
| Ash: `ash` | `#6a6663`, `#7b7672` | 3 | 0.96 | 0.85 | 0.85 | 0.05 | ash |
| Salt flat: `salt` | `#e2dccf`, `#d3cab8` | 4 | 0.7 | 0.95 | 1 | 0 | gravel |
| Dust of a bare world: `regolith` | `#8a7f78`, `#9c9088` | 3 | 0.96 | 0.9 | 0.95 | 0.02 | dirt |
| Red dust: `rust` | `#a5613c`, `#b9764e` | 3 | 0.95 | 0.9 | 0.95 | 0.02 | dirt |
| Something that spreads: `mycelium` | `#7a4f7e`, `#4e7f84` | 3 | 0.7 | 0.95 | 0.95 | 0.03 | grass |
| Something that hardened: `chitin` (rock) | `#3f3a4d`, `#5c4a63` | 5 | 0.45 | 1 | 1 | 0 | rock |
| Standing corn: `wheat` | `#c2a14e`, `#b18f42` | 3 | 0.95 | 1 | 0.75 | 0 | crop |
| Ploughed earth: `plough` | `#5d432c`, `#6f5438` | 3 | 0.95 | 0.9 | 0.82 | 0.05 | dirt |
| Grazed grass: `pasture` | `#66853c`, `#838a48` | 3 | 0.92 | 1 | 1 | 0 | grass |
| Paddy: `paddy` | `#5b7a35`, `#4d6a3c` | 3 | 0.4 | 0.6 | 0.6 | 0.15 | mud |
| A trodden way: `track` | `#8a7253`, `#7a6447` | 2.5 | 0.93 | 1 | 1 | 0 | dirt |
| Cobbles: `cobbles` | `#77716a`, `#8a837a` | 2 | 0.75 | 1 | 1 | 0 | paving |
| Asphalt: `asphalt` | `#46464a`, `#525256` | 4 | 0.85 | 1 | 1 | 0 | paving |
| Paving: `paving` | `#a39a8a`, `#8f8779` | 3 | 0.8 | 1 | 1 | 0 | paving |
| Sand and weed of the sea bed: `seabed` | `#8d8a6a`, `#6a7650` | 4 | 0.9 | 0.8 | 0.5 | 0.05 | sand |
| Coral reef: `reef` (rock) | `#a08a72`, `#b0685c` | 3 | 0.85 | 0.8 | 0.6 | 0 | rock |
| Bed of a stream: stones and silt: `streambed` | `#6d6656`, `#575648` | 2 | 0.7 | 0.6 | 0.6 | 0 | water |
| Worn stone: `fieldstone` (rock) | `#8a8680`, `#a09a90` | 3 | 0.88 | 1 | 1 | 0 | rock |

On what stands:

| Surface | Colour, and towards | Repeats, m | Dull |
| --- | --- | --- | --- |
| Rough bark: `bark` | `#5e4a38`, `#6f5b47` | 1.2 | 0.95 |
| Plated bark: `pinebark` | `#7a5138`, `#8f6547` | 1.2 | 0.93 |
| Birch bark: `birchbark` | `#d9d4c8`, `#b9b2a4` | 1 | 0.8 |
| Smooth bark: `smoothbark` | `#7f786c`, `#938b7d` | 1.2 | 0.85 |
| Ringed bark: `palmbark` | `#8a7558`, `#75624a` | 1 | 0.93 |
| Dead wood: `deadwood` | `#978b7b`, `#7f7365` | 1.2 | 0.95 |
| Bamboo: `bamboo` | `#7f9445`, `#a3a552` | 0.8 | 0.5 |
| Skin of a cactus: `succulent` | `#5f7d4a`, `#74915a` | 0.8 | 0.7 |
| Skin of a cap: `fungus` | `#a4563f`, `#c98a5a` | 1.5 | 0.55 |
| Leaves: `leaf` | `#4f7030`, `#6f8a3c` | 1 | 0.75 |
| Skin of a brain coral: `braincoral` | `#b5914a`, `#c9a04c` | 0.8 | 0.8 |

## Looks

How a place is drawn; every number is a slider (`look: { id, set }`). The land is the same in all of them.

| Look |  | Leaves | Grass | Surface | Shade | Lines, px |
| --- | --- | --- | --- | --- | --- | --- |
| Real: `real` | As real as code makes it: leaves on twigs, wet rock, light through the air | cards | blades | real | real | none |
| Natural: `natural` | The same country with its detail calmed: what a game of today for a wide range of machines looks like | cards | tufts | real | real | none |
| Painted: `painted` | Brush strokes, soft round light, blue shadows, leaves in clumps | clumps | tufts | painted | soft | none |
| Ink: `ink` | A hand-inked comic, as Flexoid draws its people: heavy outlines, hatched shade, flat colour | clumps | spikes | ink | cel, 3 steps | 3 |
| Cartoon: `toon` | Round crowns, fat trunks, bright colour in two or three steps of light | blobs | spikes | flat | cel, 2 steps | 1.2 |
| Low poly: `lowpoly` | Flat facets and few colours, each with an edge to it | facets | spikes | flat | soft | none |
| Faceted: `faceted` | Everything from small triangles that can be seen, each a brushed patch of a tone of its own, in light as it is | shards | spikes | flat | real | none |

## Weathers

| Weather | Cloud | Sees, m | What falls | Wind, beside the place’s own | Thunder |
| --- | --- | --- | --- | --- | --- |
| `clear` | 0.04 | 70000 | nothing | 0.8 | none |
| `fair` | 0.34 | 45000 | nothing | 1 | none |
| `cloudy` | 0.66 | 32000 | nothing | 1.1 | none |
| `overcast` | 1 | 20000 | nothing | 1 | none |
| `drizzle` | 1 | 7000 | rain, 0.25 | 0.9 | none |
| `rain` | 1 | 4500 | rain, 0.6 | 1.4 | none |
| `downpour` | 1 | 1300 | rain, 1 | 1.3 | 0.1 |
| `storm` | 1 | 4000 | rain, 0.9 | 3 | 0.6 |
| `gale` | 0.72 | 20000 | nothing | 3.4 | none |
| `hail` | 0.95 | 4000 | hail, 0.7 | 2 | 0.25 |
| `flurries` | 0.8 | 7000 | snow, 0.2 | 0.9 | none |
| `snow` | 1 | 1500 | snow, 0.55 | 0.8 | none |
| `blizzard` | 1 | 130 | snow, 1 | 3.4 | none |
| `mist` | 0.55 | 1000 | nothing | 0.3 | none |
| `fog` | 0.9 | 100 | nothing | 0.2 | none |
| `haze` | 0.12 | 10000 | nothing | 0.7 | none |
| `dust` | 0.25 | 2200 | dust, 0.4 | 2 | none |
| `sandstorm` | 0.5 | 170 | dust, 1 | 4 | none |
| `smog` | 0.75 | 1600 | nothing | 0.4 | none |
| `ashfall` | 1 | 1500 | ash, 0.5 | 0.8 | none |
| `embers` | 0.8 | 2000 | embers, 0.5 | 1.8 | none |
| `spores` | 0.3 | 4000 | spores, 0.5 | 0.5 | none |

## Skies

| Sky | Day, hours | Year, days | Pull, m/s² | Air | In it |
| --- | --- | --- | --- | --- | --- |
| `earth` | 24 | 365.25 | 9.81 | 1 | sun, 0.53°; moon, 0.52° |
| `rust` | 24.6 | 668.6 | 3.71 | 0.6 | sun, 0.35°; moon `near`, 0.24°; moon `far`, 0.09° |
| `twins` | 30 | 410 | 9.81 | 1 | sun, 0.6°; sun `ember`, 0.42°; moon, 0.8° |
| `ringed` | 60 | 180 | 7.4 | 1 | sun, 0.4°; planet `giant` with rings, 17°; moon `sister`, 1.1° |
| `airless` | 708 | 365.25 | 1.62 | 0 | sun, 0.53°; planet, 1.9° |
| `locked` | 24 | 12 | 11 | 1.2 | sun, 2.4°; planet `inner`, 0.9° |
| `violet` | 20 | 290 | 9.81 | 1 | sun, 0.7°; moon `pale`, 1.6°; moon `red`, 0.6° |

## Qualities

How much a machine is asked to do; no look goes with any of them.

| Quality | Pictures, px | Finest ground to, m | Plants to, m (each level) | Seen to, m | Grass to, m | Shadows, px | Clouds | Mirrors | Draws |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `phone` | 128 | 48 | 0, 18, 70 | 500 | 18 | none | painted | no | 250 |
| `low` | 256 | 64 | 12, 35, 120 | 900 | 30 | 1024 | painted | no | 600 |
| `medium` | 256 | 96 | 25, 70, 200 | 1600 | 45 | 2048 | painted | no | 1200 |
| `high` | 512 | 128 | 45, 120, 320 | 2600 | 70 | 2048 | 24 steps | yes | 2000 |
| `ultra` | 1024 | 192 | 80, 200, 520 | 5000 | 110 | 4096 | 48 steps | yes | 4000 |
