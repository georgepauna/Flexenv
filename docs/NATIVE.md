# Flexenv in C++, drawn with Vulkan

**The core is there as C++, and makes what the TypeScript makes to the last bit. Of the renderer nothing is built**: what is said of it here is a design, to be argued with before there is code. What is not settled stands under [Open](#open).

## What it is

Two libraries in C++20, for a game that has no JavaScript in it:

- **The core**: plan, land, scatter, plants, rocks, surfaces, meshes, game data. No graphics and no dependency. It is made from the TypeScript by a program ([below](#the-core)).
- **The renderer**: takes what the core makes and records it into the game's command buffers. It opens no window, owns no device and shows no picture.

The TypeScript stays the reference, and the view for three.js stays. A rule is changed there and nowhere else. `tests/prints.json` has a fingerprint of everything the core makes, with what was asked for; the C++ is right when it gives the same ones ([DEVELOPMENT.md](DEVELOPMENT.md#fingerprints)). Pictures are not compared so: two shader compilers do not agree on the last bit.

It is no export: there is no file between the two, and none for another engine.

## The core

```bash
npm ci --prefix native     # once: the TypeScript 5 that the translator asks for types
npm run native             # makes the C++, builds it and asks it for every fingerprint
```

It needs CMake and **GCC or Clang**, with C++20. MSVC does not build it yet: it refuses one line of `js/jsmath.cpp`, a division by a constant 0. With that line written otherwise it gave every fingerprint too. So on Windows say which compiler, for CMake takes MSVC there by itself: `CMAKE_GENERATOR="MinGW Makefiles" CXX=g++`. `NATIVE_BUILD` names another folder to build in. One to two minutes the first time.

| In `native/` | |
|---|---|
| `translate/` | makes C++ from TypeScript, by the types TypeScript's own compiler finds. What it cannot say it names, with file and line, and ends with 1 |
| `js/` | what of JavaScript the made code stands on: numbers, text, objects, lists, memory, and a twin of `polygon-clipping` |
| `prints/` | a program that asks the C++ for every case of `tests/prints.json` |
| `gen/`, `build/` | what is made; not kept in the repository |

`translate/` and `js/` are the same files in Flexitect, where they are looked after: do not change them here alone.

`src/core.ts` is what is made into C++: all of the library but what only JavaScript has a use for, which `src/index.ts` adds (packing a land for a worker, and the queue with its promises). So in what `src/core.ts` reaches:

- no `async`, no promises, no workers, no `TextEncoder`;
- no class that is gone through with `for ... of`: the translator leaves its iterator out, **and that shows only when it runs**. A `Cover` is gone through by its `ids` and `shares`;
- a list of numbers that is read at every point names its kind (`Float32Array`, not `ArrayLike<number>`): of an open kind, C++ asks at every read;
- a function that is kept must not change the counter of the loop it was made in;
- a module is no object to look a name up in.

What is made in pieces in JavaScript (a `function*`, behind `prepare`) is made in one go in C++: the first pieces of a land then come as one long one, which in a game belongs on a thread of its own.

**All in all it is as fast as Node, and slower at a land.** A fifth of the fingerprints on one thread, GCC 13 beside Node 24, both at the same moment and each on a fast core of its own:

| | C++ | Node |
|---|---|---|
| all of it | 6.2 s | 6.8 s |
| 10 lands | 3.3 s | 2.6 s |
| 160 plants | 0.69 s | 0.84 s |
| 60 surfaces | 0.49 s | 0.61 s |
| 33 rocks | 0.36 s | 0.59 s |
| 14 tiles of ground | 0.28 s | 0.39 s |
| 56 leaves | 0.14 s | 0.30 s |

A land takes 1.3 times as long as in Node here, and 1.4 times over all 48. What is left of that lies in `js/` and `translate/`: every number read from a list asks again of what kind the list is and how long, and a number over 2^31 goes a long way round to become a whole one. In a trial without the two, and with small functions built into whoever calls them, the 48 lands took 11.3 s in both, and every one was the same.

Measure the two at the same moment and on the same kind of core: Windows puts a program without a window on the slow ones, which made the first numbers here far too bad.

**Not known yet**: what it does with several threads, and how it is on a telephone.

## Who owns what

| The game | The renderer |
|---|---|
| instance, device, queues, swapchain, pipeline cache | its pipelines, layouts, descriptor pools |
| the pictures that are drawn into, their size and samples | pictures of its own: surfaces, plants seen from afar, clouds, the sky's panorama |
| command buffers, their order, submitting them | what is recorded into them, stage by stage |
| shadow maps, for every library draws into them | what of the land throws a shadow |
| threads, and a clock | jobs, each short and told how much it is wanted |
| how much memory there may be | staying under it, and saying when it cannot |

Every call takes the frame it is for. The renderer never waits for the card: what a frame in flight still reads is kept until the game says that frame is done.

## A frame

Each stage is one call, so that a game with other libraries beside this one can put theirs in between.

| # | Stage | Draws into | What |
|---|---|---|---|
| 1 | `prepare` | nothing | on the processor: what is near, what is seen, which level; hands jobs out and takes in what is done, for no longer than `spare` |
| 2 | `upload` | nothing | copies: tiles, meshes and lists of what stands that have changed |
| 3 | `paint` | the renderer's own pictures | a part of the clouds and of the sky's panorama; pictures of plants that have come into sight |
| 4 | `shadow(k)` | shadow map `k` | once for each map: ground, plants and rocks that can throw a shadow into it |
| 5 | `scene` | colour, depth, and ink where a look has lines | all that is solid; then the sky; then pictures of far plants |
| 6 | `water` | the same | water, rain, snow, spray |
| 7 | `finish` | the picture that is shown | exposure, tone, shade in corners, lines, light that spills |

**The order in stage 5** is that of `DRAWN` in `src/three/batches.ts`: near plants, near grass, ground, the plants behind, sky, and pictures last. At `high` it saves 7 to 32 % of the card's time against no order. What the game draws belongs between the plants behind and the sky.

**Between 5 and 6** water that mirrors reads the colour and depth of what is behind it. That needs a copy, and on a card that draws in tiles it ends a pass and begins another. So only `high` and `ultra` do it (`mirror`); below that stages 5 and 6 are one pass.

**Without a finish** (`phone`, in a look without lines) stages 5 and 6 draw straight to the picture that is shown. Every material can therefore do exposure and tone itself, by a switch.

## What it asks of a device

Vulkan 1.1 and no extension. What is better is used where it is there:

| Better | Used for | Without it |
|---|---|---|
| dynamic rendering (1.3) | no render pass objects | the game gives a render pass that fits |
| resolving depth (1.2) | depth for water and finish | a pass that reads sample 0 |
| drawing with a count from a buffer (1.2) | choosing what is drawn on the card, if that comes | lists made on the processor |
| filtering along a slant (a feature of the device) | ground seen at a low angle | plain filtering |

Limits that shape the design, all from what the specification promises everywhere:

- **1 and 4 samples** a pixel, for colour and depth. 2 and 8 must be asked for, and 4 is what is left if they are not there.
- **Pictures of 4096 a side.** Two shadow maps of 4096 side by side would be 8192, so each is a layer of its own.
- **Not every depth format.** 32-bit float is asked for first, with depth from 1 near to 0 far; else 24 bits.
- **Attachments of whole numbers may have no more than one sample.** So the ink (below) is not of that kind.

## What is sent to the card

The core gives plain floats, and those are what the fingerprints are of. The renderer packs them on their way. Bytes a vertex:

| | From the core | Packed | How |
|---|---|---|---|
| Ground | 56 | 56 at first | it is in small numbers already, but for position and `morph`. Heights stay whole floats: what is drawn is what is walked |
| Plants, rocks | 56 | 24 to 28 | the way it faces in 2 numbers, tint in 4 bytes, `uv` in 2 halves, sway in 4 bytes |
| Water | 40 and more | as it is | few vertices |

- **Two streams for plants**: position and sway in one, the rest in the other. Shadows read the first alone, and for leaves with holes `uv` too.
- **One thing that stands** is 80 bytes in the three.js view, a matrix and four numbers. It is made of its place, turn, scale, lean and tint, which are 32 bytes, and the shader makes the matrix. A list of 50,000 is then 1.6 MB and not 4.
- **Ground tiles** share their index of 65 × 65 points, and each has its own where something is cut into it. Of a tile that nothing cuts, every second point does for the farther shadow map.

## What is seen, and at which level

As now, on the processor: `Sight` goes over plots first and then over what stands in them, against four planes, and keeps its lists until the eye has moved 0.6 m or turned 0.045. Each shadow map has lists of its own. Levels go by distance and height (`rangesOf`).

Choosing on the card instead is left for later. In the browser it is the draws the processor's time goes to, some 16 µs each, and `high` has 500 at the most. How much of that is left with Vulkan is the first thing to measure; choosing on the card would have to earn its second way of doing the same thing.

## Pipelines

| Family | Told apart by |
|---|---|
| ground | near or far, lines, snow |
| plants and rocks | leaves with holes or not, sway or not, lines |
| pictures of far plants | lines |
| grass | lines |
| water | manner (real, painted, toon), mirror; lava and tar |
| sky, clouds | manner |
| rain, snow, spray | |
| shadows | leaves with holes or not, sway or not |
| finish | its parts, each a switch |

- What a look decides by a number is a number in a buffer. What it decides by leaving code out is a specialization constant. So a slider moves without a new pipeline, and `phone` does not pay for `ultra`.
- All pipelines of a look and a quality are made when they are chosen, on the game's threads and through its cache, and never in the middle of a frame.
- The shaders are the GLSL of `src/three/` and `src/sky/`, some 2,300 lines, freed of three.js's own. They are compiled when the library is built.

**Descriptors**: set 0 the frame (camera, light, shadow maps, wind, snow); set 1 the look and the surfaces, which are one array of pictures already; set 2 a kind of plant or a body of water. A tile's place and layers go as push constants. No long table of single pictures is needed.

## Light

From the game's description of the frame: sun, light from all round, shadow maps, fog, exposure, lamps. A game that has none of its own asks the core (`now`), and gets the same as the three.js view shows.

Flexenv needs more of it than a house or a body does, and brings it itself where the game says nothing:

- a second sun or a moon;
- the light from above and from below as two colours, for the drawn looks go by them;
- how fog thins with height and glows towards the sun;
- the shade of far hills (256 × 256, made on the processor when the sun has moved) and of clouds;
- lying snow and its line, how wet things are, where in the year it is, where somebody walks in the grass.

## Lines

A look with lines writes a second picture in stage 5, four bytes a pixel: which way a thing faces (2 bytes), what lines it wants together with whose it is (1 byte, of which 0 is "no line"), and how much of the pixel it covers. The finish reads it with the depth. What lines a thing wants matters as much as whose it is:

- grass has none;
- leaves on cards have an outline only, and none between leaves of one crown;
- crowns made of shapes have an outline and their boldest folds;
- ground, rocks, trunks and what is built have all of them.

It is not resolved: the finish reads sample 0 of both, so that what belongs together stays together. The three.js view cannot, and has to find out mixed points by a check byte.

Water writes "no line" over what is behind it, for its depth is there too: else the stones of the bed would have their lines drawn on it. Both pictures are blended in the same way, so that no device need do two at once.

## Memory

Megabytes, reckoned from the sizes, for 1920 × 1080:

| | `phone` | `low` | `medium` | `high` | `ultra` |
|---|---|---|---|---|---|
| surfaces, uncompressed | 3 | 11 | 11 | 45 | 134 |
| two shadow maps, 32 bits | 0 | 8 | 34 | 34 | 134 |
| colour and depth at 4 samples | 66, with lines 100 | 100 | 100 | 100 | 100 |

Colour and depth are four times that at 3840 × 2160. On a card that draws in tiles they need no memory at all where nothing reads them afterwards. Tiles, plants and their pictures come on top and are **not measured**. The renderer has a limit for all of its own: what was seen longest ago goes first, and then levels are coarser than the quality says.

## Qualities

The five of `src/three/types.ts`, by the same words and with the same numbers, so that a budget measured in one means something in the other. Any single value can be set by itself. What the native one has besides:

| | What it does here |
|---|---|
| samples a pixel | 4 at every quality but where the game says 1 |
| filtering along a slant | of ground and rock |
| lamps | how many light a pixel, of all in the frame and not of each library |
| shadow maps | two: the near one takes plants as shapes, the far one coarse ground and pictures |
| how small a thing may be | pixels high at which it is let go. By today's distances 14, 10, 7, 5 and 3 |

A thing's level and all distances are for a screen of 1080 lines.

## How it is known to be good

- **The core**: the same fingerprints, on every compiler and processor it is said to run on.
- **The picture**: the sheets of `scripts/sheets/` from the same places, looked at side by side with those of the three.js view.
- **The time**: the six places of [BUDGETS.md](BUDGETS.md) on the same card. No quality may take more than its budget there; the native one should take clearly less of the processor. How much less is not known before it is measured.
- **Vulkan's own checks** (the validation layers) say nothing in any place, look and quality.
- **A standing frame** takes no memory and makes no pipeline.

## In which order

1. The core, against its fingerprints. *Done.*
2. Water and ground of one place, drawn at `medium` with one sun and no shadow.
3. Shadow maps, surfaces, rocks.
4. Plants: shapes, then pictures, then grass.
5. Sky, weather, water that mirrors.
6. The finish and the drawn looks.
7. The other qualities, each measured.

Each step ends with a place one can stand in, and with its time.

## Open

- Whether the made C++ is kept in the repository, or made anew by whoever builds.
- One description of a frame, one ink picture and one finish for Flexenv, Flexitect and Flexoid, or one for each.
- Whether the three share more words of quality than they do.
- Whether a third shadow map is worth its draws, and choosing on the card its second way.
- Which cards and telephones it is measured on. Every number there is comes from one strong card.
