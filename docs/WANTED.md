# What is wanted

What is not there yet, roughly by how much a game would gain. What is there and weak is in [STATUS.md](STATUS.md).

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
- For a game without JavaScript: the core in C++ and a renderer for Vulkan. [NATIVE.md](NATIVE.md) is the design; [fingerprints](DEVELOPMENT.md#fingerprints) of what the core makes are there to hold it to.
- Rasters shared between threads where a page allows it (`SharedArrayBuffer`): each worker has a copy of the land today.

## The three libraries

- One list for the shapes of colliders and the units too, held by all three with a test in each, as `tests/words.json` is for the words of worlds. They are kept alike by hand.
- A realistic look in Flexoid and Flexitect: beside `real` land their people and houses are drawn.
