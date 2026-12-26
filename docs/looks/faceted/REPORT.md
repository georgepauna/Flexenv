# The look `faceted`: how far it is

Branch `look/faceted`. The request is [REQUEST.md](REQUEST.md); what is wanted of shared files is in [SHARED.md](SHARED.md).

Everything called *seen* below was drawn by the C++ renderer on Vulkan, in software (llvmpipe, 4 cores, no graphics card), and looked at. Nothing has run on a handheld or on a graphics card.

**Ready to be measured on a graphics card and on a handheld: yes, for the C++ renderer on Vulkan, as of 26 December.** What a frame costs there is the open question, and this machine cannot answer it. What to run and what to look at stands under [To check on a card](#to-check-on-a-card). The notes on the pictures at 88182bb, sent the same day by the session that watches this branch, were received, and all five are taken up: light by day and the hours for it ([Weather and hour](#weather-and-hour)), water near the eye (part 5), far slopes and ice (parts 2 and 5), what was seen in motion (part 9), and this paragraph.

It is not ready in three.js, whose ground, water and sky are still those of the other looks, and what is under [Open](#open) is not made.

![Reference 1 and the same subject drawn](results/1-hills-and-road.jpg)

Left the painting, right the library: place `hills/1`, world `medieval`, works from [results/road.py](results/road.py). Every triangle on the right comes from the library's rules.

```bash
npm run native        # builds the core, the renderer and `view`
python3 docs/looks/faceted/results/road.py > road.json
native/build/bin/view road.png --place hills/1 --world medieval --look faceted --works road.json --eye -272,-152 --way 112.5 --up 1.8 --tilt 3 --hour 17 --weather fair --size 1536x1024
```

## Parts

| # | Part | State |
|---|---|---|
| 1 | One place like picture 1 | Seen. Against the painting: the boughs of the oak are hidden, the greens are fresher, and there is one valley where the painting has ridge behind ridge, so the blue of far hills hardly comes in |
| 2 | Ground | Seen: grass, road, field, earth, sand, heath, snow, bare rock, flat shards of grass. Where an edge falls more than 1.3 times its width it is folded: both triangles beside it get a point more, a little off the line, so that a cliff is broken rock and no streaks. From about a hundred metres on every slope is folded so, the new points lying where the land is, since a hillside turns its whole face to the eye: it was a few very large triangles among small ones. A tile of mountainside has up to 1700 triangles where one of a lake or a plain keeps 512. Meadows go from gold to dark green a field at a time. A very steep slope seen along its face still shows some streaks (`volcano`). Bare ground in the rain mirrors the sky in puddles some steps wide. Not looked at: pebbles |
| 3 | Trees and plants | Seen: broadleaves, conifers near and far, bushes, heather, reeds, bananas, bamboo, flowers, wheat. A crown has a side to the light and one away from it. A tree that sheds its leaves stands in winter with its boughs, up to sixty of them near by, each on the one that bears it. Not every species was looked at. That each is whole and within its triangles is tested. No willow with hanging points was seen yet |
| 4 | Rocks and cliffs | Seen: loose stones, a dry-stone wall, cliffs, spires, an arch. Not drawn: a forest path between boulders as in picture 2 |
| 5 | Water | Seen: lake, river, sea with beach, frozen lake, foam, falls with what splashes at their foot, streaks where a river runs fast. The triangles of a fall stand still, and light and dark run down them as fast as water falls. Each triangle takes the colour of what it mirrors: sky, cloud, or land and trees, whose height in eight directions it is told; a bank with the sun on it lies on the water as gold. Water leans with waves that many triangles share, and each only a very little by itself: when each leaned by chance, white, blue and black lay side by side as a chequer. Ice is bare and blue in patches, with drifts of snow between. White caps lie on the crests of waves. The running was looked at in pictures of three moments, the waves in six, half a second apart. Written, not looked at: a fall hung with ice. **Not made:** rings of rain, the view from under water. Not looked at: a shore of pebbles |
| 6 | Sky | Seen: dome by day, dusk and night, clouds (over the lowest ground of a place: over a lake among mountains they had lain in the valley), stars, sun low, moon with a halo, northern lights. A shut sky is a ceiling in rolls, dark where it is thick, and a low sun burns in under it. Written, not looked at: other heavens |
| 7 | Weather and seasons | Seen: rain, falling snow, snow on ground and trees, bare trees, haze, mist, fog, curtains of rain far off, the light of a fire on ground, plants and water. Lamps light by the formula of the buildings' material that `main` has now for ground and water: held to a slab of that material under a lamp, at 1, 4 and 7 metres. Written, not looked at: hail, dust, ash, spores, embers. Mist is thicker low down than on a hill, but lies in no banks. **Not made:** lightning (no renderer on Vulkan has it); and rain also falls under roofs |
| 8 | Every kind of place | Each of the 40 was drawn and seen, one view of each (seed 1; of `savanna`, `delta` and `marsh` another, since the eye stood in a plant there). None is missing the look. Worlds were not gone through one by one |
| 9 | Near and far | Seen in motion, as pictures a step apart that a program compared with one another, and what differed most by eye; nobody has watched it run at speed. Walking: 24 pictures 0.4 m apart in `hills/1`, 15 pictures 1.5 m apart in `meadow/2`. Flying: 24 pictures 9 m apart over a lake towards mountains in `range/1` ([as a loop](results/flight.gif)), and 24 pictures 10 m apart over bare ground in `canyon/1`. The ground changes over without a step, also where slopes are folded. Two jumps of plants were found while walking and mended: a tree's next shape grew from its foot, as a small crown under the large one, and what is wide and low had a far shape with a pointed foot. Not looked at: driving, and turning quickly |
| | What changes while a game runs | Seen: a road and a wall built and taken away again, and 74 trees felled (`view --later`, `--undo`, `--fell 60`). Until the new ground is made, the old stays |
| | The view in three.js | **Not made for this look.** It takes the settings of the look with its old ground, water and sky |

### Beside the paintings

Each right half is a place of the library as its rules made it, not one that was built to be like the painting; only picture 1 was laid out for that.

![1](results/1-hills-and-road.jpg)
![2](results/2-forest-edge.jpg)
![3](results/3-river-and-shore.jpg)
![4](results/4-grave-hill-night.jpg)
![5](results/5-mountains-in-snow.jpg)
![6](results/6-storm-over-fields.jpg)

What only the sky lights loses its warmth: in all six paintings the darkest tone has two to four times as much blue as red, and so it has here since (it was a black green). What the sun or a fire lights keeps its own colour. The paintings are still darker at their edges (they have a frame of shade, which was not wanted), and their triangles are smaller in the crowns and in the grass.

The places were chosen for their subjects: `hills/1` with a road, `highlands/7`, `falls/2`, `moor/4` on 13 November, `range/5` on 10 January, `plains/2` in a storm. None has a path between boulders (2), willows (3), gravestones or a bare tree on the hill (4), or a peak as steep as that of 5.

### Weather and hour

![The same meadow at 9, 12, 15, 17:30, 19 and 22 o'clock](results/hours.jpg)

How strong light stands against shade is half the look and half the hour that a game sets. Two views (`downs/2`, `hills/3`) were drawn at seven hours in three weathers, and how much of the picture is how light was compared with painting 1 (mean difference in steps of 255, lower is nearer):

| Sun over the horizon | 47° (9:00) | 67° (12:00) | 47° (15:00) | 32° (16:30) | 22° (17:30) | 14° (18:18) | 7° (19:00) |
|---|---|---|---|---|---|---|---|
| `clear` | 29 | 37 | 33 | 13 | **9** | 14 | 22 |
| `fair` | 32 | 35 | 21 | 15 | **11** | 21 | 20 |
| `cloudy` | 28 | 26 | 15 | 15 | **12** | 16 | 19 |

So a game that wants the paintings by day sets the sun about 20 to 30 degrees high (in the summer of these places half past four to half past five) and `clear` or `fair`. At noon it stays brighter and more even than the paintings. Within the look the shade is now deeper by day, and a face turned from the sun loses its light sooner.


![Storm with curtains of rain, a morning in mist, falling snow, northern lights, a wood in winter, rain](results/weather.jpg)
![Firelight: in a meadow, on water, at the edge of a wood, on a moor in mist](results/fire.jpg)
![Water: a fall 62 m wide and 20 m high from its pool and from above, a beach, a lake between spires](results/water.jpg)

### Mountains and steep ground

![Two sides of a lake among mountains](results/mountains.jpg)

![A volcano, the wall of a gorge, cliffs, a canyon](results/steep.jpg)

### Places

![Twenty kinds of place](results/places-1.jpg)
![Twenty more](results/places-2.jpg)

## Numbers

Ground, water and sky of the same place, eye and hour, drawn by the same renderer. (The Vulkan renderer draws no plants for the other looks yet, so plants are left out of `faceted` here: `view --land`.) World `medieval`, 960 x 640, quality `medium`, in software (llvmpipe): these times say how the looks compare here, and nothing of a handheld.

| Place | Look | Triangles | Draw calls | Ground pass, ms | Whole frame, ms |
|---|---|---|---|---|---|
| `hills/3` | `real` | 197,836 | 42 | 276.0 | 306.5 |
| | `natural` | 197,836 | 42 | 277.6 | 309.1 |
| | **`faceted`** | **17,996** | **5** | **23.4** | **44.6** |
| `meadow/3` | `real` | 170,002 | 34 | 219.8 | 253.3 |
| | `natural` | 170,002 | 34 | 217.2 | 244.4 |
| | **`faceted`** | **17,601** | **4** | **24.1** | **47.4** |
| `highlands/2` | `real` | 251,458 | 38 | 372.1 | 403.7 |
| | `natural` | 251,458 | 38 | 379.6 | 412.1 |
| | **`faceted`** | **17,463** | **5** | **25.3** | **48.0** |
| `coast/2` | `real` | 420,710 | 68 | 337.9 | 371.7 |
| | `natural` | 420,710 | 68 | 327.4 | 357.4 |
| | **`faceted`** | **24,301** | **5** | **29.5** | **51.4** |

All were measured one after another in one go, `faceted` twice (its mean is given): this machine is slower at some hours than at others, so only numbers of one table can be compared. The ground has about a tenth of the triangles or fewer, and its pass takes an eighth (`gorge/1`, below) to a seventeenth (`range/1`, below) of the time. Of what is left, 14 to 22 ms is the finish, which is shared code ([SHARED.md](SHARED.md)).

With the falls, the slopes folded far off and the light as they are now, once more in one go (one run each, 26 December; the machine was slower in this hour than in the one before):

| Place | Look | Triangles | Draw calls | Ground pass, ms | Whole frame, ms |
|---|---|---|---|---|---|
| `hills/3` | `real` | 197,836 | 42 | 248.4 | 277.5 |
|  | **`faceted`** | **18,240** | **5** | **22.6** | **45.3** |
| `highlands/2` | `real` | 251,458 | 38 | 321.0 | 351.8 |
|  | **`faceted`** | **22,793** | **5** | **24.5** | **47.5** |
| `coast/2` | `real` | 420,710 | 68 | 295.3 | 327.1 |
|  | **`faceted`** | **24,585** | **5** | **28.3** | **52.9** |
| `gorge/1` | `real` | 194,374 | 39 | 186.9 | 221.4 |
|  | **`faceted`** | **20,283** | **5** | **24.4** | **48.2** |
| `range/1` | `real` | 367,464 | 57 | 547.0 | 580.4 |
|  | **`faceted`** | **30,580** | **5** | **32.6** | **55.8** |

Folding far slopes adds 30 % to the triangles of the highlands, 4 % to the gorge and 1 % to hills and coast. What that costs in time was not measured by itself: this table and the one before it are of hours when the machine was not equally fast.

With plants, rocks and shadows the first picture has 317,000 triangles in 14 calls. There is no other look to measure that against in this renderer.

## To check on a card

```bash
npm run native
./native/build/bin/view a.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120
./native/build/bin/view b.png --place hills/3 --world medieval --look faceted --size 1280x800 --frames 120 --land
./native/build/bin/view c.png --place hills/3 --world medieval --look real --size 1280x800 --frames 120
```

`--land` leaves plants and rocks out, which the other looks do not draw in this renderer: **b** beside **c** is the ground alone, **a** is the whole look. The line `card` says what each pass took. Worth a look there and not possible here: water, wind in the plants and falls as they run; walking and flying at speed (`--fly 40`); whether thin triangles far off shimmer; and the time of the shadow pass (`before the pass`), which in software is a larger part of a picture with plants than it may be there.

## How it is made

- **Core** (`src/facet/` and, the same in C++, `native/src/facet/`; 768 new fingerprints hold the two to each other): an uneven net for ground and water in tiles whose triangles double in size with distance, folded where it is steep, a dome, heaps of cloud, falls, and plants and rocks as triangles with the way they face, their own tone, and their colour in four seasons.
- **Renderer** (`native/vulkan/facets.cpp`, texts in `facet_texts.ts`): light, snow, wet and tone are worked out once a triangle, in the vertex shader. A pixel only looks up its shadow. No textures but the map of clouds and the shadow maps.

## Open

- **The other looks.** After taking `main` in (26 December), `real` and `natural` were drawn by this branch and by `main` in the same five moments (day, dusk, rain at falls, snow, a lamp by night): not one pixel differs. The looks that only three.js draws were not drawn again; nothing in `src/three`, `src/sky` or `src/paint` differs from `main`, and of the 2518 fingerprints `main` has, one is another: the list of looks, which has a new name in it.
- In three.js `faceted` is still drawn by the parts of the other looks: its plants and rocks are its own, its ground, water and sky are not.
- Seen from under water nothing is different.
- Falls are cut once, when a place is begun: works that are dug under one while a game runs do not change it.
- In winter a broadleaf near by has boughs and no twigs; from its third shape on it is a haze of twigs, half of it air, and its trunk.
- The validation layers of Vulkan (`view --check`; rain, snow by night, a storm, with trees felled meanwhile) find one thing, in every look and also in `real`: it is in the shared part ([SHARED.md](SHARED.md)). What they had found in this look, rain drawn with what was bound for another layout, is mended.
