# The look `faceted`: how far it is

Branch `look/faceted`. The request is [REQUEST.md](REQUEST.md); what is wanted of shared files is in [SHARED.md](SHARED.md).

Everything called *seen* below was drawn by the C++ renderer on Vulkan, in software (llvmpipe, 4 cores, no graphics card), and looked at. Nothing has run on a handheld or on a graphics card.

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
| 1 | One place like picture 1 | Seen. Against the painting: the tones are lighter, the boughs of the oak are hidden, far hills are not blue enough, and there is one valley where the painting has ridge behind ridge |
| 2 | Ground | Seen: grass, road, field, earth, sand, heath, snow, bare rock, flat shards of grass. On steep rock the triangles are drawn out downhill (`volcano`). Not looked at: pebbles, puddles |
| 3 | Trees and plants | Seen: broadleaves, conifers near and far, bushes, heather, reeds, bananas, bamboo, flowers, wheat. Not every species was looked at. That each is whole and within its triangles is tested. No willow with hanging points was seen yet |
| 4 | Rocks and cliffs | Seen: loose stones, a dry-stone wall, cliffs, spires, an arch. Not drawn: a forest path between boulders as in picture 2 |
| 5 | Water | Seen: lake, river, sea with beach, frozen lake, foam. Each triangle takes the colour of what it mirrors: sky, cloud, or land and trees, whose height in eight directions it is told. **Not made:** the water that falls at a fall, rings of rain, the view from under water. Not looked at: a shore of pebbles |
| 6 | Sky | Seen: dome by day, dusk and night, clouds, stars, sun low and moon with a halo (weak beside the painting's). Written, not looked at: northern lights, other heavens |
| 7 | Weather and seasons | Seen: rain, falling snow, snow on ground and trees, bare trees, haze, the light of a fire. Written, not looked at: hail, dust, ash, spores, embers. **Not made:** a curtain of rain far off, mist that lies in hollows, lightning; and rain also falls under roofs |
| 8 | Every kind of place | Each of the 40 was drawn once, with one seed. In `savanna`, `marsh`, `delta` and `jungle` the eye stood in or under a plant and little was seen |
| 9 | Near and far | Written and seen standing still: triangles of the ground grow with distance and turn into the larger ones without a step; plants change over by size. **Not looked at in motion** |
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

The paintings are darker, and light and shade are farther apart in them. The storm is the farthest off: ours is one grey, theirs has a burning horizon and a curtain of rain.

### Places

![Twenty kinds of place](results/places-1.jpg)
![Twenty more](results/places-2.jpg)

## Numbers

Ground, water and sky of the same place, eye and hour, drawn by the same renderer. (The Vulkan renderer draws no plants for the other looks yet, so plants are left out of `faceted` here: `view --land`.) World `medieval`, 960 x 640, quality `medium`, in software (llvmpipe): these times say how the looks compare here, and nothing of a handheld.

| Place | Look | Triangles | Draw calls | Ground pass, ms | Whole frame, ms |
|---|---|---|---|---|---|
| `hills/3` | `real` | 197,836 | 42 | 228.1 | 249.2 |
| | `natural` | 197,836 | 42 | 204.2 | 227.1 |
| | **`faceted`** | **17,996** | **5** | **16.2** | **33.5** |
| `meadow/3` | `real` | 170,002 | 34 | 159.0 | 180.4 |
| | `natural` | 170,002 | 34 | 161.2 | 181.5 |
| | **`faceted`** | **17,601** | **4** | **16.6** | **32.9** |
| `highlands/2` | `real` | 251,458 | 38 | 284.3 | 308.2 |
| | `natural` | 251,458 | 38 | 278.2 | 300.3 |
| | **`faceted`** | **17,463** | **5** | **24.4** | **44.7** |
| `coast/2` | `real` | 420,710 | 68 | 268.5 | 294.7 |
| | `natural` | 420,710 | 68 | 242.5 | 266.7 |
| | **`faceted`** | **24,301** | **5** | **20.9** | **37.6** |

So the ground has about a tenth of the triangles or fewer, and its pass takes a ninth to a fourteenth of the time. Of what is left, 14 to 17 ms is the finish, which is shared code ([SHARED.md](SHARED.md)).

With plants, rocks and shadows the first picture has 317,000 triangles in 14 calls. There is no other look to measure that against in this renderer.

## How it is made

- **Core** (`src/facet/` and, the same in C++, `native/src/facet/`; 760 new fingerprints hold the two to each other): an uneven net for ground and water in tiles whose triangles double in size with distance, a dome, heaps of cloud, and plants and rocks as triangles with the way they face, their own tone, and their colour in four seasons.
- **Renderer** (`native/vulkan/facets.cpp`, texts in `facet_texts.ts`): light, snow, wet and tone are worked out once a triangle, in the vertex shader. A pixel only looks up its shadow. No textures but the map of clouds and the shadow maps.

## Open

- In three.js `faceted` is still drawn by the parts of the other looks: its plants and rocks are its own, its ground, water and sky are not.
- Seen from under water nothing is different.
