# Flexenv in C++, drawn with Vulkan

**The core is there as C++, and makes what the TypeScript makes to the last bit. Of the renderer the first step is there**: ground, water and the sky over them, without shadows, plants or clouds ([below](#the-renderer-so-far)). What is said after that is the design, of which the rest is not built. What is not settled stands under [Open](#open).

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

CMake makes the C++ itself, whenever a file in `src/` is newer than what was made of it, so a game takes `native/` into its own build with `add_subdirectory` and links `flexenv_core`, or `flexenv_vulkan` for the renderer too. With `FLEXENV_GEN` set to a folder that has the C++ already, neither Node nor TypeScript is asked for.

It needs CMake and a compiler with C++20. GCC 13 and MSVC 14.44 on Windows and Clang 14 on Linux each give all 2,260 fingerprints. CMake takes MSVC on Windows by itself, which is the slowest at building it: three to four minutes, and GCC one. `CMAKE_GENERATOR="MinGW Makefiles" CXX=g++` asks for GCC, and `NATIVE_BUILD` names another folder to build in.

| In `native/` | |
|---|---|
| `translate/` | makes C++ from TypeScript, by the types TypeScript's own compiler finds. What it cannot say it names, with file and line, and ends with 1 |
| `flexenv.ts` | what a game in C++ is given of the core, and what the renderer asks of it: `flexenv.h` is made from it |
| `js/` | what of JavaScript the made code stands on: numbers, text, objects, lists, memory, and a twin of `polygon-clipping`. A program with two libraries that do so gives each a name for it (`JS_ABI`, here `flexenv`) |
| `prints/` | a program that asks the C++ for every case of `tests/prints.json` |
| `vulkan/` | the renderer; in `flex/` what it has in common with Flexitect: the card, the frame, the finish |
| `build/` | what is made, the C++ in its `gen/`; not kept in the repository |

`translate/`, `js/` and `vulkan/flex/` are the same files in Flexitect, where they are looked after: do not change them here alone.

`src/core.ts` is what is made into C++: all of the library but what only JavaScript has a use for, which `src/index.ts` adds (packing a land for a worker, and the queue with its promises). So in what `src/core.ts` reaches:

- no `async`, no promises, no workers, no `TextEncoder`;
- no class that is gone through with `for ... of`: the translator has no word for its iterator, and says where it met one. A `Cover` is gone through by its `ids` and `shares`;
- a list of numbers that is read at every point names its kind (`Float32Array`, not `ArrayLike<number>`) and stands under a `const` name: then C++ asks once what it is, and else at every read;
- a function that is kept must not change the counter of the loop it was made in;
- a module is no object to look a name up in.

What is made in pieces in JavaScript (a `function*`, behind `prepare`) is made in one go in C++: the first pieces of a land then come as one long one, which in a game belongs on a thread of its own.

**It is faster than Node, at every kind of thing that takes long enough to be timed.** A fifth of the fingerprints on one thread, GCC 13 beside Node 24, both at the same moment and each on a fast core of its own, the better of two runs:

| | C++ | Node |
|---|---|---|
| all of it | 4.2 s | 6.7 s |
| 10 lands | 1.9 s | 2.6 s |
| 160 plants | 0.58 s | 0.84 s |
| 60 surfaces | 0.38 s | 0.53 s |
| 33 rocks | 0.29 s | 0.56 s |
| 14 tiles of ground | 0.20 s | 0.41 s |
| 56 leaves | 0.14 s | 0.30 s |

All 48 lands take 9.6 s, and 11.0 s in Node: at a land the two are closest.

Measure the two at the same moment and on the same kind of core: Windows puts a program without a window on the slow ones.

Every thread has a library of its own (`FLEX_THREADS`), and nothing is shared between two: a land that three threads ask is made three times. **Not known yet**: how it is on a telephone.

## The renderer so far

```bash
npm run native -- view picture.png --place island/2 --eye -402,294 --up 1.7 --way 262 --check
```

draws a place without a window and says what it cost; what else it can be told stands at the top of `vulkan/test/view.cpp`. `--check` has Vulkan's validation look on. How a game draws a place in a frame of its own stands at the top of `vulkan/flexenv_view.h`.

**What there is**: the ground with its surfaces, woods from afar, snow, wet and the shade of far hills and clouds on it; sea, lakes, rivers and brooks with their waves, from above and from below; the sky; two suns; and the finish. Ground and water are made by threads of their own, nearest first, and what is coarser stands in until they are there.

**What there is not**, though the three.js view has it:

- shadows, plants, rocks and grass: the next steps;
- clouds, sun, moon and stars in the sky, and so in the water that mirrors it. An overcast sky is blue;
- falls, spray, wakes, rain, falling snow, and shafts of light under water;
- looks other than `real` and `natural`, and seas of lava and tar. Both are refused, with a reason;
- walls of ground that was built on;
- water that sees through to its bed at `medium`. It guesses the bed by its depth at every quality, as the three.js view does at `phone`; seeing through is meant for `high` and `ultra`;
- finer shaders at the higher qualities: a quality changes how far and how finely ground is drawn and how large its surfaces are, and nothing else yet.

**Its shaders are those of the three.js view.** `npm run shaders` takes their text out of `src/three/` and `src/sky/`, puts Vulkan's head and end round it and compiles it into `flexenv_shaders.h`, which is kept in the repository: only who changes a shader needs `glslc` of the Vulkan SDK. **After a change to the text of a shader in `src/`, run it**, or the two views part; `tests/shaders.test.ts` says so when it was forgotten.

**How like it is.** Thirteen views were held beside the three.js view's, and every place of the catalogue was drawn once. On dry land the two are 0.5 to 5 of 255 apart: hills from the ground and from above, in both looks, sand, snow, dusk under two suns. Where water fills the picture they are 4 to 23 apart, and one sees why: no clouds in it, and a bed that is guessed. The validation had nothing to say in any of them, nor while flying.

**What it costs**, 1920 × 1080 at 4 samples, on the card of [BUDGETS.md](BUDGETS.md); ms, the middle of 4,000 frames:

| | hills, from 60 m: card | processor | all there after | shore of an island: card | processor | all there after |
|---|---|---|---|---|---|---|
| `low` | 1.7 | 0.18 | 5 s | 1.1 | 0.19 | 6 s |
| `medium` | 2.2 | 0.30 | 8 s | 1.5 | 0.23 | 7 s |
| `high` | 2.0 | 0.30 | 14 s | 1.5 | 0.29 | 9 s |
| `ultra` | 2.4 | 0.28 | 14 s | 1.9 | | 30 s |

These are no budgets, and not to be held against the numbers there: most of what a frame costs is not drawn yet. The card had so little to do that it went down to a fraction of its clock, so it could be faster than this.

**Known to be weak**

- At `ultra` it takes up to half a minute until all is there: surfaces of 1024 points a side are slow to make.
- On the processor a frame now and then takes far more than the 0.2 ms of the others: 3 to 6 ms while flying, every some seconds, much of it where the light of the moment is worked out; and up to 20 ms where new meshes are taken in, mostly in the first seconds, probably when their store is full and is copied into one twice as large.
- **A call of the core that is given several texts or objects may lose one of them**: `moment`, `chosen` and `surface`. The garbage collector does not see them until the call has begun, and where it runs just then the call is refused (`no look "undefined"`) or could reckon with something else. Built by GCC, and with the collector running far more often than it does by itself, 63 of 1,000,000 calls were refused so. The renderer guards itself. A game that calls the core on its own does it as well, until this is mended in the shared files: `{ const js::flexenv::Enter in; … }`, from `rt.h`, round what calls, and not round `leave()`.
- Every thread that makes ground holds the whole land for itself.
- A thread of a program built by GCC for Windows that ends after it has cut outlines gives back memory by a list that is gone already. Nothing was seen of it here; it is mended in Flexitect's newer `js/`, which is not taken over yet.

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
- The shaders are the GLSL of `src/three/` and `src/sky/`, some 2,300 lines, freed of three.js's own. They are kept compiled in the repository, so that a game needs no compiler for them.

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
2. Water and ground of one place, drawn at `medium` with one sun and no shadow. *Done, and with it surfaces, the second sun, the other qualities' distances and the finish of the look `real`.*
3. Shadow maps, rocks.
4. Plants: shapes, then pictures, then grass.
5. Sky, weather, water that mirrors.
6. The finish and the drawn looks.
7. The other qualities, each measured.

Each step ends with a place one can stand in, and with its time.

## Open

- Whether the made C++ is kept in the repository besides. Now whoever builds makes it, and needs Node for it.
- Whether Flexoid takes the frame, the ink picture and the finish that Flexenv and Flexitect have in common (`vulkan/flex/`).
- Whether the three share more words of quality than they do.
- Whether a third shadow map is worth its draws, and choosing on the card its second way.
- Which cards and telephones it is measured on. Every number there is comes from one strong card.
