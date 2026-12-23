# Flexenv: the plan

What the library is, how it is built and why. What exists and how it was checked is in [STATUS.md](STATUS.md).

## What it is

Rules that make places, not a library of places. A project asks for a valley, a fjord, an atoll or a dead lake bed, loosely
or exactly, in a world (`norse`, `caravan`, `scifi`) and a look (`real` … `toon`), and gets country a game can use: ground to
walk on, water to swim and sail in, plants, rocks, snow and ice, a sky, weather, and the data a game needs to put
characters and buildings there. It is decided as plain data and drawn by any engine.

With [Flexoid](https://github.com/georgepauna/Flexoid) (people) and [Flexitect](https://github.com/georgepauna/Flexitect)
(structures) it is the third part of a set. None of the three imports another. They meet by convention: the same units,
axes, collider shapes and names of worlds.

## The pipeline

```
request ── plan() ──▶ model ── shape() ──▶ land ──┬─ groundAt, waterAt, coverAt …     what a game asks each frame
loose, seeded      a few kB of JSON     rasters,  ├─ derive()   colliders, sites, places  what a game is given once
                                        rivers    ├─ strew(), groundMesh(), plantMesh() … buffers, tile by tile
                                                  └─ flexenv/three: all of it as a scene, for a game that uses three.js
                              state (hour, day, weather) ──▶ daylight(), snow, waves: what changes while a game runs
```

## Principles

1. **The model is the truth.** Everything is made from it: the same model gives the same place. A game keeps the model,
   not the seed (rules improve) and not the land (megabytes that can be made again).
2. **The same to the last digit, everywhere.** A server, a phone and a browser must agree where the ground is. What
   decides the land uses exact arithmetic alone (`src/maths.ts`): no `Math.sin`, `Math.pow`, `Math.random`, no clock.
3. **One land, any look.** A look changes what is drawn and nothing else: not a height, not a tree's place, not a
   collider. A game can change its look, or let its player change it, while it runs.
4. **What is walked is what is drawn.** The nearest level of the ground and `groundAt` are the same triangles.
5. **Land, look, quality and state are four things.** Where one is, how it is drawn, how much a machine is asked to do,
   and what hour it is do not depend on one another. "Low detail" is not "cartoon".
6. **Works lie over the land.** A house needs level ground, a cellar a hole, a road a grade. They are said as data and
   applied where the ground is asked for, so a game can add one while it runs and no river moves.
7. **Tiles need no neighbours.** What stands where is a function of the place asked about, so tiles can be made in any
   order, on any thread, and meet.
8. **Look at what you make.** Every rule is judged on rendered sheets as well as by tests.
9. **Generic designs.** A kind of place, never a particular one that somebody owns.
10. **No exports.** The library hands over the place: data, functions of it, plain buffers, and a view for three.js. What a
    game makes of them, and in what engine, is its own affair.

## Layers

| Layer | Says | Is |
|---|---|---|
| World | When, where, what story; its weather, its places, how its people keep the land | data, shared vocabulary |
| Place | The bones: ranges, coasts, valleys, dunes | rules from a few numbers |
| Climate | Warmth, rain, wind, latitude | numbers |
| Biome | What lies on the ground and grows there, in what weather | data |
| Species, rocks | One plant or stone: its size first, its shape in a look second | data and growers |
| Look | How anything is drawn | sliders |
| Quality | How far and how finely | budgets |
| State | Day, hour, weather | what a game turns |

## Where the realism ends

Rules make the large shape of country very well, and light, air and water as well as an engine allows. What a photograph
of a rock's face holds they do not make: up close, `real` is as real as code gets and no more. So a project can bring its
own version of any surface, leaf, species and rock with `bringOwn` (a scanned texture, a sculpted tree), and the rest of
the pipeline places, blends, wets and lights it like any other.

## What a heightfield cannot do

One height to a place: no caves, no overhang, no arch in the ground itself. Arches, stacks and overhanging rock are things
that stand on it; a cave's mouth is a `pit` and what is inside is a structure's. A volume of its own kind for caves is wanted.
