# Flexenv in C++, drawn with Vulkan

**The core is there as C++, and makes what the TypeScript makes to the last bit. Of the renderer the first step is there**: ground, water and the sky over them, without shadows, plants or clouds ([below](#the-renderer-so-far)). What is said after that is the design, of which the rest is not built. What is not settled stands under [Open](#open).

## What it is

Two libraries in C++20, for a game that has no JavaScript in it:

- **The core**: plan, land, scatter, plants, rocks, surfaces, meshes, game data. No graphics and no dependency. It is written by hand, file for file with the TypeScript ([below](#the-core)).
- **The renderer**: takes what the core makes and records it into the game's command buffers. It opens no window, owns no device and shows no picture.

The TypeScript stays the reference, and the view for three.js stays. A rule is changed there first, and then in the C++. `tests/prints.json` has a fingerprint of everything the core makes, with what was asked for; the C++ is right when it gives the same ones ([DEVELOPMENT.md](DEVELOPMENT.md#fingerprints)). Pictures are not compared so: two shader compilers do not agree on the last bit.

It is no export: there is no file between the two, and none for another engine.

## The core

```bash
npm run native             # builds it, asks it for every fingerprint, and holds what a game may call to the TypeScript
```

It is C++20 as one writes it by hand, in `native/src`: a file for each file of `src/` that knows no engine, with the same names in the same order. It asks for CMake and a compiler, and for no Node and no other library. A game takes `native/` into its own build with `add_subdirectory` and links `flexenv_core`, or `flexenv_vulkan` for the renderer too. What it calls is `flexenv.h`, which stands by itself: standard types, and none of the library's own headers.

**One land for all who ask.** A land is made once, by whichever thread has the time (`hold(model, true)`), and handed on: `made(place)` gives it, `hold(made)` holds it on another thread, `bring(place, made)` puts it under a place that was held without one, and the view takes it instead of a model. All of them read the same heights and rivers and may do so at the same time; it stays until the last lets go of it. Without a view and without a graphics card it is the same land. A view that was given a model makes the land itself: `ready()` says when, and from then on `heightOver(view.place(), x, z)` answers.

GCC 13 and MSVC 19.44 on Windows, Clang 14 on Linux and the Clang of Android's NDK 29 for a 64-bit ARM build it, and all of them give every fingerprint, each on its processor. On Windows `npm run native` builds with Ninja, where Visual Studio's tools have brought it along: with nothing changed that is known in a fifth of a second, and a changed file is compiled in four. Whatever the compiler, `-ffp-contract=off` (`/fp:precise`) belongs to it: `CMakeLists.txt` sets it for the library, and a build of one's own has to.

| In `native/` | |
|---|---|
| `include/flexenv.h` | what a game is given of the core, and what the renderer asks of it |
| `src/` | the core. [`WRITING.md`](../native/src/WRITING.md) says how it is written, and what keeps the bits the same |
| `src/test/` | the program that asks it for every case of `tests/prints.json`, and one whose threads hold places and end |
| `port.py` | the same for whoever is writing: compiles single files, asks for one kind of case, and shows the first number that is other |
| `vulkan/` | the renderer; in `flex/` what it has in common with Flexitect, where it is looked after: the card, the frame, the finish. Do not change that here alone: the folder is copied from there whole, its headers carry a stamp of what all of it adds up to, and a program with two different copies does not compile |
| `build/` | what is built; not kept in the repository |

**A rule that changes in `src/` changes in `native/src` in the same commit.** The way there:

1. Change the TypeScript, look at what it makes, and write the prints anew (`npm run prints`).
2. Change the file of the same name in `native/src`.
3. `python native/port.py check plantOf plant` asks for the kinds that are other; `dump` in place of `check` says which number is the first. Then `npm run native`, all of it.

Not in C++ is what only JavaScript has a use for: packing a land for a worker, the queue with its promises, and `src/three/`. What is made in pieces there (a `function*`, behind `prepare`) is made in one go here: in a game that belongs on a thread of its own. Two things are other than there, and neither makes a place other: the `variant` of a plant or rock asked for with a fraction loses it, and a name in a refusal that is cut short may be cut within a letter outside ASCII.

**How fast it is**, against Node, both on one thread and at the same moment:

| | C++ | Node | |
|---|---|---|---|
| lands | 5.9 s | 21.6 s | 3.7 times |
| ground and water | 0.4 | 2.0 | 5 |
| what stands and lies, and where to put it | 0.5 | 2.2 | 4.7 |
| plants and leaves | 0.9 | 5.6 | 6 |
| rocks | 0.6 | 3.2 | 5 |
| surfaces | 0.8 | 2.7 | 3.5 |
| game data | 0.6 | 2.6 | 4.5 |
| all of it | 10.1 | 42.4 | 4.2 |

That is GCC at `-O3`, over the cases of `tests/prints.json`, the best of three rounds. A plan with something pinned to the map tries whole lands and takes 0.5 to 8 s here, about a quarter of what it takes in Node.

A place is held by the thread that asked for it (`hold`), and no other knows of it. Its land can be handed on (`made`): then it is in memory once, however many threads hold it. Kinds of plants, rocks and surfaces are kept once for the whole program, and any thread may ask for them.

## The renderer so far

```bash
npm run native -- view picture.png --place island/2 --eye -402,294 --up 1.7 --way 262 --check
```

draws a place without a window and says what it cost; what else it can be told stands at the top of `vulkan/test/view.cpp`. `--check` has Vulkan's validation look on, `--bare` leaves the ground out, and `--counts` prints what the driver tells of each pipeline, where it can: instructions, registers, how busy the card can be with it. How a game draws a place in a frame of its own stands at the top of `vulkan/flexenv_view.h`.

**What there is**: the ground with its surfaces, snow, wet and the shade of far hills and clouds on it; trees, bushes, grass, flowers, rocks and loose stones through the seasons, ore in the rocks too, with their shadows and the land's own; sea, lakes, rivers and brooks with their waves, from above and from below; the sky with its clouds, suns, moons, planets, stars and northern lights, and water that mirrors it; two suns; and the finish. Ground and water are made by threads of their own, nearest first, and what is coarser stands in until they are there.

**The land may change while it is drawn.** `View::setGone` and `View::setWorks` take the lists that `setGone` and `setWorks` take ([CONTRACT.md](CONTRACT.md#in-c-and-on-a-server)), for the view's place and for its threads. Only the ground and the water that a change touches are made anew, and
until they are there one sees them as they were. Once all is there the picture is, point for point, that of a place that had those works from the beginning: tried in eight scenes, and after flights in which works came and went two hundred times. `--works`, `--later`, `--undo` and `--stir` of the test program do that again.
The call takes 0.3 to 0.6 ms on the machine above and up to 2.3 ms on a handheld, and the new ground is seen some 30 to 200 ms later.

**What grows and lies there** stands where the library's rules put it and is as the three.js view draws it, from the same shapes and the same words of the shaders: a shape with twigs and leaves near the eye, two plainer ones farther off, and past those a picture of the plant from many ways, which the view paints itself when it begins. The season is the state's: bare in winter, with snow on what looks up; blossom, leaves, their colours, and what has fallen. The wind of the state moves it all.
- **Shadows** want one call more in a frame: `View::shade`, in the loop that fills the stage's shadow maps, before or after whatever of the game's throws one. What is near throws the shadow of its shape, a plant farther off that of its picture. How far the nearest map goes is the frame's `close`; a game that leaves it alone gets the quality's.
- **`View::tread`** says where somebody stands or walks: grass and flowers give way there. Up to eight places at once.
- **`View::prints` and `View::patches`** press marks into the frost (`State::frost`) and the snow, for as long as a game lists them: the print of a boot, a bare foot, the paw of a large beast, or a mask of the game's own (`View::shape`), each with its place, the way it points, its length, and which foot it is of; and a stretch of ground by its outline, where somebody lay. The last 256 prints count and the last 16 patches. A mark is seen as deep as it is, its walls keep the sun off, snow is heaped up round it, and grass lies flat in it. In frost it is the earth that shows, in snow a hollow with snow at its bottom, or earth where little snow lies.
  - The ground's height is not changed: what stands in a print stands as high as beside it, and nothing is hidden behind a rim. There are none on the ice of a lake, and none of it where neither frost nor snow lies.
  - The sun takes frost by how the land lies and by the shade of hills. The shade of a single tree or a house does not keep it.
  - What it costs on a handheld (moor, the height of an eye, looking down along 200 prints, 1920 × 1080), card and processor in milliseconds:

    | | `real`, `phone` | `real`, `low` | `faceted`, `phone` | `faceted`, `low` |
    |---|---|---|---|---|
    | neither frost nor snow | 19.2, 1.4 | 35.0, 2.1 | 7.4, 1.4 | 9.6, 2.8 |
    | frost | 22.6, 1.5 | 37.8, 2.2 | 7.6, 1.3 | 9.8, 3.3 |
    | frost and 200 prints | 24.3, 1.5 | 39.3, 2.2 | 8.0, 1.8 | 10.2, 3.3 |
    | snow | 24.2, 1.5 | 38.8, 2.1 | 7.2, 1.4 | 9.4, 3.6 |
    | snow and 200 prints | 26.3, 1.5 | 40.9, 2.2 | 7.6, 1.8 | 9.8, 3.5 |

    A winter's day with neither took 24.9 at `phone` and 39.7 at `low` in `real` before there was any of this; it takes 24.9 and 40.0 now, and 7.2 and 9.4 in `faceted` as before.

  ![Frost, prints and a patch in the three looks](looks/results/frost-and-prints.jpg)
- **The same picture for the same moment**: where the eye rests and nothing is on its way any more (`Drawing::coming`), the picture is that of the state and the eye alone, point for point on one machine, whatever way one came there: held in four places after flights, with works and trees that came and went on the way, and in six scenes drawn twelve times each.
- **Less of it than goes with the quality**: `ViewOptions::things` says to how many metres trees, bushes, rocks and stones are drawn, `grass` to how many there is grass and `thick` how thick it stands; 0 for none. What stands where for the rules of a game does not change with them. With `things` the ground is painted as woods from there on, which from nearer than some 300 m looks like a striped wall and not like trees. With `things` and `grass` at 0 nothing of it is made either, and a frame costs what it did before there were plants: 7.9 / 13.2 / 7.3 ms on a handheld in the three places below, where it was 7.8 / 13.1 / 7.2.
- It is not told apart by itself: which one stands where, and what a game may do with it, says the core (`collidersIn` and `thingOf` in [CONTRACT.md](CONTRACT.md)).

**What falls and drifts**: rain, hail, snow, dust, ash, spores and embers round the eye, by the weather, how hard it is and the wind; what rain and hail throw up where they land; whole sheets of dust and driven snow; motes under water. A roof (`cover`) and the crowns of trees keep it off. It is one call, `View::falls`, last of all in the pass.
- **Where each drop and flake is follows from the state and the eye** (`src/paint/fall.ts`, the same in both views): from `State::time`, `run` and `drift`, and from nothing the view remembers. So the same moment has the same ones, also after a cut or a jump back in time. `later` carries all three on. A wind that turns from one frame to the next lets them jump, for what the gusts have done to them turns with it: turn it over a second or so.
- **`View::air`** says how it is seen: how many metres before the eye are kept nearly clear, so that a face in a close shot is not hidden, and how the eye itself goes, by which drops are drawn out.
- On a handheld, 1920 × 1080, what is in the air takes 0.2 ms of the card for rain and 0.7 to 0.9 for snow at `phone`, up to 0.5 and 1.3 at `low`, up to 1.3 and 1.6 at `medium`. The wet ground and the puddles that rain brings take 2 ms more there.

**The frame's lamps light ground, water and all that stands there** (`flex::Frame::lamps`), by the formula and the fall-off of the buildings' material, so that a wall and the ground before it agree. A tile or a sheet of water that no lamp reaches is drawn as without them, and costs what it did. On a handheld at `phone`, 1920x1080, a lamp near by costs 0.1 to 0.3 ms, four of them 0.7 to 1 ms.
Held to a slab of that material which has the ground's colour by day (`--lamp` and `--slab` of the test program): under a lamp by night the two are as light as one another within 1.3 of 100 steps in the `real` look, from its foot to nine metres off; by day it is 1.7. In `natural`, whose nights are lighter on the ground, it is 1.1 as far as the lamp outshines the night.
Water has a shader of its own for it. With a switch in the one there was, the sea was a twentieth slower on that handheld while no lamp was near.

**What there is not**, though the three.js view has it:

- falls, spray, wakes, lightning, and shafts of light under water;
- clouds in strokes, and looks other than `real`, `natural` and [`faceted`](#the-look-faceted), and seas of lava and tar. Both are refused, with a reason;
- walls of ground that was built on;
- water that sees through to its bed at `medium`. It guesses the bed by its depth at every quality, as the three.js view does at `phone`; seeing through is meant for `high` and `ultra`.

**Its shaders are those of the three.js view.** `npm run shaders` takes their text out of `src/three/` and `src/sky/`, puts Vulkan's head and end round it and compiles it into `flexenv_shaders.h`, which is kept in the repository: only who changes a shader needs `glslc` of the Vulkan SDK. **After a change to the text of a shader in `src/`, run it**, or the two views part; `tests/shaders.test.ts` says so when it was forgotten.

**Colours without a finish.** At `phone` and `low` nothing comes after the materials, and they do themselves what a finish does to colour (`frame.look`): so these are 1 to 5 of 255 off `medium`, where they used to be 6 to 16.

**How like it is.** Thirteen views were held beside the three.js view's, and every place of the catalogue was drawn once. On dry land the two are 0.5 to 5 of 255 apart: hills from the ground and from above, in both looks, sand, snow, dusk under two suns. Where water fills the picture they were 4 to 23 apart before it mirrored clouds, and its bed is guessed. Twelve skies (hours, weathers, two suns, a ringed planet, a place without air) were held beside the three.js view's since, by eye: the same clouds stand in the same places. The validation had nothing to say in any of them, nor while flying.

**The sky.** Every quality paints the clouds of the whole sky on a sheet, a strip of it to a frame, and fades from the last sheet into the next. After a jump of the hour, the weather or the eye, and while the clock stands, it is painted at once. `high` and `ultra` march the clouds that the eye sees anew in each frame, in a picture of half the size, wherever the clock runs or the eye moves; `ViewOptions::clouds` sets the steps of that, and 0 leaves it out.
Where everything in it stands is a function of the state. Two runs that come to a state by the same frames give the same picture, byte for byte. While the clock runs a painted cloud is a mix of two sheets, so how the frames fell shows at its edges by a hair. A view's first frame, and one whose clock has gone back, paint from the state alone.
What a sky is painted from is the same over every place and takes a tenth of a second to make, on a thread of the view's.

What the sky costs, 1920 × 1080 at 4 samples, two thirds of the picture sky, in ms of the card: what is painted beforehand, on the strong card and on that of a handheld.

| | fair | grey | on a handheld: fair | grey | the whole sky at once, there |
|---|---|---|---|---|---|
| `phone` | 0.14 | 0.12 | 0.5 | 0.5 | 8 |
| `low` | 0.20 | 0.17 | 1.2 | 1.3 | 29 |
| `medium` | 0.22 | 0.18 | 1.2 | 1.3 | 29 |
| `high` | 0.92 | 1.48 | | 17 | |
| `ultra` | 1.75 | 2.61 | | 31 | |

Laying it into the picture comes on top: 0.2 on the strong card; on the handheld 1.4 for clear air, 1.1 for the clouds before it and up to 0.5 for stars and milky way. Northern lights add nothing there that could be told from a dark night without them. The steps of `high` and `ultra` are not for a handheld: there, set `clouds` to 0 with them.

**What ground, water and sky cost** without what stands on the land, 1920 × 1080 at 4 samples, on the card of [BUDGETS.md](BUDGETS.md); ms, the middle of 4,000 frames:

| | hills, from 60 m: card | processor | all there after | shore of an island: card | processor | all there after |
|---|---|---|---|---|---|---|
| `low` | 1.1 | 0.21 | 1 s | 1.1 | 0.24 | 2 s |
| `medium` | 1.3 | 0.23 | 1 s | 1.5 | 0.25 | 2 s |
| `high` | 2.1 | 0.26 | 2 s | 2.7 | 0.32 | 2 s |
| `ultra` | 3.5 | 0.32 | 6 s | 4.8 | 0.28 | 6 s |

These are no budgets: plants, rocks and grass come on top. A fair sky is in them. The card had so little to do that it went down to a fraction of its clock, so it could be faster than this.

**On a handheld.** A card for the hand draws a picture in tiles and is some thirty times weaker than that one. The ground alone, 1920 × 1080 at 4 samples, 4 m over it: ms of the card, a frame with it less a frame without it (`--bare`):

| | hills | badlands | cliffs | mountain range |
|---|---|---|---|---|
| `phone` | 6.0 | 4.3 | 11.1 | 31 |
| `low` | 7.4 | 7.3 | 16.9 | 38 |

Before its shader was gone through with such a card in mind these were 20.7 and 23.0 on the hills, and 62.8 and 69.5 in the mountains. What it was that made it slow, and what the ground does now:

- **Values kept in hand.** Three surfaces, each with up to three sides and three sizes, were all found first and mixed last. The registers ran over, and the card worked at a fifth of what it can. Now each is laid into the one before as soon as it is found, colours and shares are short numbers (`mediump`), and nothing is asked before it is wanted.
- **What a tile has not is not asked for.** The ground has eight pipelines, and eight more where there are woods: with or without snow and puddles, with or without rock that is drawn from its sides, with or without a lamp that reaches it. Each tile takes the least that will do. Frost has its own of each kind, eight, and four more are for tiles within 200 m that something is pressed into; all that grows has a second set for both. Those are made beside the frames from when a game first has frost or a print (`Drawing::coming` counts it, some seconds on a handheld), so a game without them pays nothing: not in a frame, and not when it begins. A tile with four surfaces or fewer passes over the other four.
- **What is said of the surfaces** lies in a table among the numbers and in no picture; colours that are the same for a whole tile are reckoned on the processor.
- **The air between is reckoned at the corners**: how much of a colour comes through it, and what it adds. It changes so slowly from one to the next that hardly a point of a picture is more than a step of 255 off, in fog and under water too.
- **A quality chooses the shader too.** `phone` mixes two surfaces at a place and not three, so where three meet the edge between them is harder; `phone` and `low` have no grain of its own close by. The three.js view does the same. Unlike there, `phone` draws steep rock from its sides here, for only tiles with rock pay for that.

**Long shaders cost by themselves.** Where the fragment shader for rock grew from 2,900 instructions to 3,000 the cliffs took 2.5 ms more at once, and lost them again when it shrank: past some length it no longer fits where that card keeps it. `low` is past it still, with its shadows. `--counts` tells how long each is.

**With all that stands on it**, on the same handheld, 1920 × 1080 at 4 samples, a clear summer morning, the eye 1.7 m over the ground; ms of the card / of the processor, and how long until all is there:

| | a lake with trees | a wood in the highlands | a meadow before a wood |
|---|---|---|---|
| `phone` | 13.8 / 1.4; 4 s | 22.7 / 1.5; 5 s | 14.8 / 1.3; 4 s |
| `low` | 27.4 / 2.0; 6 s | 42.0 / 2.1; 8 s | 30.8 / 1.9; 6 s |
| `medium` | 53 / 3.3; 18 s | 65 / 3.3; 22 s | 60 / 2.9; 17 s |
| `high` | 100 / 4.3; 75 s | | 117 / 3.8; 71 s |

The same three on the strong card; ms of the card / of the processor:

| | a lake with trees | a wood in the highlands | a meadow before a wood |
|---|---|---|---|
| `phone` | 1.0 / 0.12 | 1.6 / 0.12 | 1.2 / 0.12 |
| `low` | 2.0 / 0.15 | 2.7 / 0.15 | 2.2 / 0.15 |
| `medium` | 3.3 / 0.23 | 4.0 / 0.23 | 3.6 / 0.23 |
| `high` | 5.8 / 0.34 | 6.2 / 0.34 | 6.9 / 0.34 |
| `ultra` | 10.3 / 0.6 | 10.7 / 0.6 | 12.2 / 0.6 |

On the handheld:

- `phone` is the quality for such a card, and `medium` and above are not: at `ultra` not all was there after two and a half minutes. In winter `phone` takes 3 ms more by the lake, for snow.
- Of that, at `phone`, by leaving parts out: sky, water and the empty picture 2.9 / 3.7 / 2.6, ground 5.0 / 9.5 / 4.7, plants and rocks 5.9 / 9.4 / 7.5. So the land without a single plant takes 7.9 / 13.2 / 7.3. Gliding at 10 m/s takes no more than standing.
- **River banks seen from afar** rise from the water as a slope now and no longer as a row of teeth (`press` in `land/sample`, `water` in `land/cover`), and that costs nothing: `hills/3 --eye 0,0 --up 44 --to 60,-60` without plants, before and now by turns, twice: 17.0 and 16.9 ms at `low`, 13.1 and 13.1 at `phone`; the lake with trees is the same to 0.1.
- What a game can choose there: no grass takes 3.0 / 0.2 / 2.7 ms off at `phone`, nothing beyond 150 m 0.6 / 1.1 / 2.5 and nothing beyond 60 m 2.2 / 3.2 / 4.4; 2 samples take 1.8 ms less at `phone` and none 3.5 less, 1280 × 720 takes a third off.
- **Leaves are drawn twice**: cut out of the depth first, by a short shader, and lit after that only where they are seen. A wood hides most of its own leaves. Lit at once, that wood took 31 ms at `phone` and 61 at `low`.
- **The corners tell where in its season a leaf is** at `phone` and `low`, and not every point: two noises in space were the dearest thing in it.
- **`centroid` is dear there.** With two of the values between corners and points marked so, every shader that read them was half as slow again. What runs past the edge of a triangle is held to its range instead.
- Short numbers, which made the ground twice as fast, bring nothing here: a crown's price is how often it covers itself, not how it is reckoned.

**What trees, rocks and grass cost there**, each by itself, so that a game knows what to switch on. The same three views on the same handheld, 60 frames each; ms of the card / of the processor that a frame is shorter without it:

| | `phone`: `real` | `faceted` | `low`: `real` | `faceted` |
|---|---|---|---|---|
| **a lake with trees**, all of it | 13.8 / 1.4 | 8.0 / 1.4 | 27.5 / 2.2 | 11.1 / 2.3 |
| grass and flowers | 3.0 / 0.2 | 0.4 / 0.1 | 11.8 / 0.5 | 0.9 / 0.2 |
| trees, bushes, rocks and stones | 2.9 / 0.3 | 2.0 / 0.4 | 6.5 / 0.6 | 3.6 / 1.2 |
| ground, water and sky, which stay | 7.9 / 1.0 | 5.3 / 0.9 | 8.8 / 1.2 | 6.1 / 1.0 |
| **a wood in the highlands**, all of it | 22.7 / 1.5 | 9.3 / 1.7 | 41.9 / 2.1 | 12.5 / 3.4 |
| grass and flowers | 0.3 / 0.1 | 0.0 / 0.0 | 0.9 / 0.2 | 0.1 / 0.0 |
| trees, bushes, rocks and stones | 9.2 / 0.3 | 2.3 / 0.7 | 23.5 / 0.7 | 4.7 / 2.4 |
| what stays | 13.2 / 1.0 | 6.9 / 0.9 | 17.4 / 1.3 | 7.7 / 1.1 |
| **a meadow before a wood**, all of it | 14.8 / 1.4 | 7.6 / 1.6 | 30.9 / 2.0 | 10.6 / 2.5 |
| grass and flowers | 2.7 / 0.2 | 0.5 / 0.1 | 12.3 / 0.5 | 0.9 / 0.2 |
| trees, bushes, rocks and stones | 4.7 / 0.3 | 1.5 / 0.5 | 10.8 / 0.4 | 3.2 / 1.3 |
| what stays | 7.3 / 0.9 | 5.3 / 0.9 | 8.1 / 1.2 | 6.1 / 1.0 |

They do not add up to the point: what stands in front hides what is behind it. Of the second row of each, ms of the card, with one kind left out at a time in a build made for it (`ViewOptions` takes them together):

| | `phone`: `real` | `faceted` | `low`: `real` | `faceted` |
|---|---|---|---|---|
| trees: the wood, the lake, badlands | 3.6, 1.9, 0.5 | 0.5, 1.4, 0.3 | 12.0, 4.3, 1.3 | 1.5, 2.5, 0.3 |
| bushes and ferns | 3.5, 0.5, 2.1 | 1.0, 0.4, 0.9 | 10.1, 0.8, 4.8 | 1.7, 1.0, 1.3 |
| rocks | 1.0, 0.3, 0.9 | 0, 0, 0.2 | 1.0, 0, 1.3 | 0.1, 0, 0.4 |
| loose stones | 0.1, 0, 0.5 | 0, 0, 0 | 0.2, 0, 0.7 | 0, 0, 0.1 |

And what is won by seeing it less far, ms of the card in the wood and in the meadow (`things`), and in the meadow by half the grass:

| | `phone`: `real` | `faceted` | `low`: `real` | `faceted` |
|---|---|---|---|---|
| `things` 250 | 0.6, 1.2 | 0.7, 0.2 | 1.2, 0.4 | 1.0, 0.4 |
| `things` 120 | 1.8, 3.4 | 1.0, 0.7 | 5.0, 5.1 | 1.8, 1.7 |
| `things` 60 | 3.1, 4.4 | 1.2, 1.3 | 7.5, 8.9 | 2.4, 2.9 |
| grass half as far | 1.1 | 0 | 4.6 | 0.1 |
| grass half as thick | 0.9 | 0.1 | 4.8 | 0.2 |

What follows for a game on such a card:

- **In `faceted` leave everything on**, at `phone` and at `low`: all that grows costs 2 to 5 ms, the grass under one. If the processor is short, `things` at 120 gives back up to 0.4 ms of it at `phone` and 1.3 at `low`; there a wood is what costs it.
- **In `real` at `phone` grass is a choice of 3 ms** in the open and next to nothing in a wood. Rocks and stones are cheap enough never to be thought of; it is leaves that cost, those of bushes as much as those of trees.
- **In `real`, `low` is not for such a card with its plants on.** Its grass alone is 12 ms in the open. Without grass and without `things` it takes 8 to 17 ms, where `phone` with everything takes 14 to 23.
- With `things` cut short the ground is painted as woods from there on, and nearer than some 300 m that shows. So first the grass, then `things`.

What is left of the ground: rock from its sides is half of what mountains cost. Of the 6 ms on the hills some 3 go to the edges of triangles, which 4 samples make the card work out twice: far tiles have triangles hardly larger than a point.

**A trap.** Where the shader of the corners and that of the points both read what is pushed with a draw, the driver of that card reckoned the corners wrongly in one pipeline of many, and woods vanished from far hills. Nothing complains of it, and no other card shows it. So the points alone are pushed anything, and what corners need to know of their tile is a row that goes with the draw (`Placed`). After a change here, look at pictures from such a card too and not at its times alone.

**A second one.** The look `faceted` lost the whole device there ("Vulkan says -4", nothing before it, and no complaint of the validation) at every quality with shadow maps. Its ground gave the points one number more than before, all over 0, and the points read it where there are shadows. In the fourth part of another output, or with a use on the ground, it was no better, and `phone` was lost too. Without that number all is well: what it said now stands where another was the same on every leaf (`vShade.w` in `facet_texts.ts`). Why is not known. So whoever gives those shaders one more output draws with them on such a card, at `phone` and at `low`, before anything else.

**Known to be weak**

- At `ultra` it takes up to seven seconds until all is there: surfaces of 1024 points a side are slow to make.
- On the processor a frame now and then takes far more than the 0.2 ms of the others: 3 to 6 ms while flying, every some seconds, much of it where the light of the moment is worked out; and up to 20 ms where new meshes are taken in, mostly in the first seconds, probably when their store is full and is copied into one twice as large.
- What a thread works out from the land to answer fast (which rivers are near, the tiles it was asked for) each thread that makes ground has for itself.

## The look `faceted`

It has a renderer of its own beside the others (`native/vulkan/facets.cpp`), which the view makes when that look is asked for: ground, water, plants, rocks, sky, clouds and what falls. Two things make the triangles that are seen:

- **Meshes of loose triangles** (`native/src/facet/`), which carry what is smooth: how the land lies, what is on it, how light falls. Light is worked out at their corners, by the formula of the other looks (`shine`): a place is as light in this look as in `real`, and `docs/looks/faceted/results/light.py` measures it.
- **A cloth** (`shards.cpp`), 1024 x 1024 points that repeat for ever: an uneven net of triangles, each with a tone and a slope from light to dark, and apart from these its paint: fine, short dabs across one another like the threads of canvas, and here and there a crease. Every point of it says how light it is there, by tone and by paint, and how many points it is from there to the middle of its triangle: in whole ones, so that all of a triangle ask at the very same place. On the ground it lies as if painted there, in sizes of the world (`lain` and `painted` in `facet_texts.ts`; [why](looks/faceted/REPORT.md#the-triangles-of-the-ground-lie-on-the-ground)). Over all else the vertex shader lays it (`lay`), so large that a triangle is about 1.65 % of its distance from the eye and never under 5 cm, and drawn out along the view, up to 32 times, so that it looks as long as it is wide. The pixel shader reads it twice, for the size here and the next one, between which it changes over slowly, and takes the light not where the pixel is but where the middle of its triangle is: that is what makes the triangle one patch. Water (`wet`) works out there, for the middle of each triangle, what it leans to and so what it mirrors: sky, cloud, or the bank, whose height in eight directions is all it is told; that lean is a slow swell, worked out at the corners of the mesh, and a triangle's own beside it grows with how much the water moves; the sky, what cloud stands at the heart of each triangle, by the sheets that `SkyView` paints for every look (`cloudsSeen`; the look has a `SkyView` of its own that paints and does not draw): so its clouds are those of the other looks, in the same places. Clouds have a net of their own, laid before that of the blue and 1.47 times as fine (`CLOUDED`), or one heap could not be told from the next. A sky that is shut is a ceiling that the dome itself is (`ceiling`), and then one of 3,200 triangles in place of 800.

**What it costs on a handheld**, 1920 × 1080 at 4 samples, by day, the eye 1.7 m over the ground; ms of the card / of the processor, beside `real` in the same view:

| | `phone`: `real` | `faceted` | `low`: `real` | `faceted` |
|---|---|---|---|---|
| a lake with trees | 13.8 / 1.4 | **7.8** / 1.6 | 27.7 / 2.1 | **11.1** / 2.4 |
| the same lake, half the picture water | 17.5 / 1.4 | **9.3** / 1.4 | 31.3 / 2.1 | **12.1** / 2.5 |
| a wood in the highlands | 22.7 / 1.4 | **9.3** / 1.7 | 42.0 / 2.3 | **12.4** / 3.5 |
| a meadow before a wood | 14.8 / 1.4 | **7.8** / 1.6 | 30.8 / 2.0 | **10.5** / 2.5 |
| that meadow in a storm | 17.3 / 1.4 | **8.7** / 1.7 | 33.7 / 2.0 | **12.2** / 2.5 |
| the sea from a cliff, no plants | 16.3 / 1.0 | **6.2** / 0.9 | 18.4 / 1.3 | **7.8** / 1.0 |

So it takes a third to two thirds off, and most where `real` is dearest. Gliding through the wood at 10 m/s takes no more of the card than standing. At `medium`, 60 frames: the lake 18.4 / 4.7 beside 53.3 / 3.3 in `real`, the wood 18.8 / 7.9 beside 65.1 / 3.4, the meadow 18.7 / 3.9 beside 58.0 / 3.1.

**Lit grass as light as in the other looks** (c22d1be) costs that card 0.2 ms at most and loses no device. Before and with it, by turns, twice at `phone` and once at `low`:

| ms of the card / of the processor | `phone`: before | with it | `real` | `low`: before | with it | `real` |
|---|---|---|---|---|---|---|
| the lake | 8.2 / 1.4 | **8.2** / 1.4 | 13.8 / 1.4 | 10.9 / 2.3 | **11.1** / 2.3 | 27.5 / 2.1 |
| the wood | 9.3 / 1.7 | **9.4** / 1.7 | 22.7 / 1.5 | 12.4 / 3.3 | **12.5** / 3.5 | 41.7 / 2.1 |
| the meadow | 7.8 / 1.6 | **7.8** / 1.6 | 14.8 / 1.4 | 10.5 / 2.3 | **10.6** / 2.5 | 30.9 / 1.9 |

**Trees that show their boughs** cost it 0.2 to 0.3 ms at `phone` and 0.2 to 0.7 at `low`; the tables above are from before them. Before and with them, by turns, twice each, ms of the card / of the processor:

| | `phone`: before | with them | `low`: before | with them |
|---|---|---|---|---|
| a wood in the highlands | 9.3 / 1.7 | **9.6** / 1.7 | 12.5 / 3.5 | **13.1** / 3.5 |
| a lake with trees | 8.1 / 1.4 | **8.2** / 1.4 | 11.1 / 2.3 | **11.3** / 2.4 |
| a wood by a stream, 15:00 | 7.9 / 1.5 | **8.1** / 1.5 | 10.3 / 2.6 | **10.8** / 2.5 |

**Triangles that lie on the ground** cost it less than those that went by the eye, 0.1 to 0.2 ms at `phone` and 0.3 to 0.5 at `low`. From behind one who stands there, 2.6 m up, before and with them, by turns, twice each, ms of the card / of the processor:

| | `phone`: before | with them | `low`: before | with them |
|---|---|---|---|---|
| bare earth under trees by a meadow | 6.0 / 1.5 | **5.9** / 1.5 | 8.7 / 2.4 | **8.4** / 2.5 |
| a wood in the highlands | 9.2 / 1.7 | **9.0** / 1.7 | 12.8 / 3.4 | **12.5** / 3.4 |
| a meadow before a wood | 7.9 / 1.4 | **7.6** / 1.4 | 11.1 / 2.7 | **10.6** / 2.5 |

With the camera going round, two degrees a frame, the first takes 8.5 at `low`.

What is closed all round (`closes` in `facets.cpp` counts its edges) is drawn from its outer side alone; leaves, and all that throws a shadow, from both.

Plants and rocks stand in plots 64 m wide (`Bed`). Each plot keeps a list of what is seen of it and in which shape, for the picture and for the shadow maps, that holds good while the eye goes a few metres; the shader works out from the distance how far each has grown out of one shape into the next. A frame only asks of the lists what lies within the picture (`stands`, `find`), and what they are asked lies number by number side by side, for nearly all of the time went into waiting for the memory. A list is made anew when the eye has gone on (`pick`), when a shape that it lacked has come, or when the plot itself is another. Shapes come in another order in every run, so nothing may go by that order: what is drawn first goes by the names of the kinds (`stood`), and a kind's height by its largest shape.

So how small the triangles are costs no vertices and next to no time (that there is a cloth at all does), and the cloth is held by the ground and not by the screen. Far off, where a triangle is a few pixels, the smaller pictures of the cloth have no dabs left to flicker; near by they fade with how fast it goes past, on the ground only in fast flight; and what is seen flatter than 1 in 32, on water and rocks, goes calm, or it would be stripes. Its shaders are texts in `facet_texts.ts` and not taken from `src/three`; `npm run shaders` makes them too. What is done and what it costs: [its report](looks/faceted/REPORT.md).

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
- All pipelines of a look and a quality are made when they are chosen, side by side on as many as eight threads, through the game's cache, and never in the middle of a frame. (All of them in two and a half seconds on the machine above, where the driver has none of them yet, and in ten one after the other. The cache must not be one that the game has to guard itself, `VK_PIPELINE_CACHE_CREATE_EXTERNALLY_SYNCHRONIZED_BIT`.)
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
5. Sky, weather, water that mirrors. *The sky is done.*
6. The finish and the drawn looks.
7. The other qualities, each measured.

Each step ends with a place one can stand in, and with its time.

## Open

- Whether Flexoid takes the frame, the ink picture and the finish that Flexenv and Flexitect have in common (`vulkan/flex/`).
- Whether the three share more words of quality than they do.
- Whether a third shadow map is worth its draws, and choosing on the card its second way.
- Which cards and telephones it is measured on. Every number there is comes from one strong card.
