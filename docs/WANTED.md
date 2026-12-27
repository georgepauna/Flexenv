# What is wanted

What is not there yet, roughly by how much a game would gain. What is there and weak is in [STATUS.md](STATUS.md).

## Where the work was laid down

On 27 December 2026, with nothing begun and unfinished. In the order in which a game asked for them:

1. **Cheaper land at `phone` on a handheld**, in the look `real`: 13.8 to 22.7 ms today, some 8 are wanted for the whole land, 1920 × 1080 at 4 samples, and where trees and rocks stand must not change. Begin with **far slopes**. Without a plant the wood in the highlands takes 13.2 ms and the meadow 7.3; looking steeply down both take 5, so it is not the ground at the feet but what stands up far off: triangles hardly larger than a point, rock drawn from its sides, woods painted on hills. Coarser tiles alone (`--fine`) change nothing. After that far trees (their pictures 1.4 to 3.6 ms), then grass (3.0 in the open). The numbers: [NATIVE.md](NATIVE.md#the-renderer-so-far); the views they are of: `view a.png --place lakeland/3 --day 190` (the wood `highlands/3`, day 190; the meadow `meadow/3`, day 160), each with `--way 130 --tilt -4 --weather clear --hour 11 --size 1920x1080 --quality phone --run --frames 120`, the land without plants by `--things 0 --grass 0`, half a picture of water by `--way 40` at the lake, the sea by `--place coast/2 --hour 16 --weather fair --tilt -30 --way 180 --eye 0,40`. Pictures before and after belong to it, from the height of an eye, with the horizon in the middle.
2. **A steep river bank in spikes.** `npm run native -- view a.png --place hills/3 --world fantasy --eye 0,0 --up 44 --to 60,-60 --things 0 --grass 0` shows it, at every quality; not in `faceted`, looked at once, at `high`. The bank rises by more than 1 m within 2 m of the water, the ground's points stand 1 m apart (its raster 2 m), and the river runs slantwise through them: each step of its bend falls between two rows. The height itself trembles by a decimetre along the bank as well (`cutIn` in `src/land/rivers.ts`, `banked` in `src/land/sample.ts`). A cure changes `src/`, `native/src` and the fingerprints together. It is done when the bank is one slope or breaks unevenly, for five other seeds and for every kind of place with steep banks, when view and `heightOver` still agree, and the land at `low` takes no 0.1 ms more on a handheld.
3. **What puddles cost in rain** on a handheld: a game may leave them out by giving `View::light` a state with `wet` of 0.5 or less. The time that saves was not taken; the test program has no option for it yet.
4. **Pictures that a film is made of**: the same picture for the same moment also where a state was come to by other frames, a place that ages, two moments of one place at once, a grave with its mound, frost, and prints that stay. Not begun.
5. **Lightning** is not in the native view. In `faceted` `View::air` does nothing, and where a flake is follows the frames that were drawn.

## The land

- **Caves and overhangs.** The ground is one height to a place. A volume of a kind of its own (a hole in the tile of ground, walls and roof by rule, a floor that `floorAt` finds from below) would give caves, sea caves, lava tubes and mines. Until then a cave's mouth is a `pit` and its inside a structure's.
- **Places joined to one another.** A `place` is a world of its own, with country round it that is only seen. A request with an `origin` in a larger country, whose forms and rivers are asked of one shared rule, would let a game lay places side by side and walk on for ever.
- **Water as asked for.** A lake by its outline with islands in it, levels along a river that is said, falls that are said, a hot spring.
- **A step of 0.5 m or less near the feet** in places that need it: kerbs, stream beds, small terraces.
- **Craters and digging.** Ground that a game takes away or heaps up as it runs, small and often: works can do it now, but each is weighed one by one.

## What lives in it

- Trees that fall, burn and are cut to stumps by a call; a wood after a fire, by a state and not by another request.
- Herd paths, nests, dens and burrows as marks: data for a game's animals. The animals themselves are Flexoid's.
- Vines and ivy on what a structure offers as wall (Flexitect's plots).

## The sky

- Weather that crosses the land: a front with its edge, rain seen falling on the far side of a valley. Today it is the same weather everywhere.
- Fog that fills a valley at dawn and is looked down on.
- Tornadoes, sandstorms seen coming, an eruption.

## Drawing

- The measure of [BUDGETS.md](BUDGETS.md) on a weak card, on a telephone and on a Mac: `npm run measure` runs where there is Node and a browser, a telephone needs a page of its own.
- Fewer draws: they are what the processor's time goes to, some 16 µs each. And a place that is whole sooner than after 10 to 33 s at `high` and 16 to 67 at `ultra`.
- A finer picture of near rock and bark by relief that moves with the eye, for `real` at `ultra`.
- Leaves of trees near the eye as shapes at `ultra` in place of cards.
- WebGPU.
- What the renderer for Vulkan still lacks beside the three.js view: [NATIVE.md](NATIVE.md#the-renderer-so-far) has the list.
- Rasters shared between threads where a page allows it (`SharedArrayBuffer`): each worker has a copy of the land today.

## The three libraries

- One list for the shapes of colliders and the units too, held by all three with a test in each, as `tests/words.json` is for the words of worlds. They are kept alike by hand.
- A realistic look in Flexoid and Flexitect: beside `real` land their people and houses are drawn.
