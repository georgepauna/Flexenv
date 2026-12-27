# What a game is given

Field by field: what Flexenv hands a game of a place, what the game may ask while it runs, and how a place, a structure
(Flexitect) and a body (Flexoid) go together in one scene. `tests/game.test.ts`, `bodies` and `sites` hold the numbers here, and
`tests/meet.test.ts` the meeting, with the code of this page.

Everything on this page but [the view for three.js](#drawn-with-threejs) is the core: plain data and functions of a `Land`, the same to the last digit
on a server, a phone and a browser. What a game draws, collides and stores with is its own affair. The names and fields here
stay as they are; more may come beside them.

- [The way of it](#the-way-of-it)
- [What is built: `works`](#what-is-built-works)
- [The land itself](#the-land-itself)
- [Given once: `derive`](#given-once-derive)
- [What stops a body: `collidersIn`](#what-stops-a-body-collidersin)
- [The ground for a physics engine](#the-ground-for-a-physics-engine)
- [Country ahead: `prepare`](#country-ahead-prepare)
- [What is underfoot](#what-is-underfoot)
- [Water](#water)
- [What stands and grows](#what-stands-and-grows)
- [Edges to climb: `ledgesIn`](#edges-to-climb-ledgesin)
- [Rays and sight](#rays-and-sight)
- [Where to build, and how to get there](#where-to-build-and-how-to-get-there)
- [With a structure of Flexitect](#with-a-structure-of-flexitect)
- [With a body of Flexoid](#with-a-body-of-flexoid)
- [Hour, day, weather and worlds](#hour-day-weather-and-worlds)
- [Drawn with three.js](#drawn-with-threejs)
- [Art of a game's own](#art-of-a-games-own)
- [In C++, and on a server](#in-c-and-on-a-server)
- [What is shared and must not be written in](#what-is-shared-and-must-not-be-written-in)
- [What it costs](#what-it-costs)

## The way of it

Metres; +Y up, the sea at y = 0, north is -Z, east +X. A place in plan is `[x, z]`, in space `[x, y, z]`; the middle of the
land is `[0, 0]`. A turn is radians about +Y as three.js's `rotation.y`: it takes `(x, z)` to `(x cos a + z sin a, -x sin a + z cos a)`,
and what has a front has it at +Z before it is turned.

```ts
const { model } = plan({ place: 'fjord', world: 'norse', seed: 7 });
let land = shape(model);                     // some seconds: best in a worker of the game's own
const game = derive(land);                   // once
const y = floorAt(land, x, z, body.y);       // every foot of every frame
```

**Keep the model** (some kB of JSON), not the seed and not the land. A land has its model with all that was built and felled in it: `land.model` is what a game saves, and all that another player needs.
A model carries the number of the rules it was made by (`RULES`), and `shape` refuses one of other rules rather than give a saved game other ground.

Both `shape` and `derive` give plain data. A worker can do the two and send them: `packLand(land)` is a land as one run of bytes, `landFrom(bytes)` the same
land again to the last bit, and `printOf(land)` sixteen digits by which two machines see that they have the same one. It is of the land before anything was built or felled: that both have the same of those is for `works` and `gone` of the two models to show.

```ts
// land.worker.ts, a worker of the game's own (not the view's)
import { packLand, plan, shape } from 'flexenv';
onmessage = (e) => {
  const bytes = packLand(shape(plan(e.data).model));
  postMessage(bytes, { transfer: [bytes.buffer] });
};
// and on the page
const maker = new Worker(new URL('./land.worker.ts', import.meta.url), { type: 'module' });
maker.onmessage = (e) => begin(landFrom(e.data));
maker.postMessage({ place: 'fjord', world: 'norse', seed: 7 });   // a request; a model that was kept goes to `shape` alone
```

## What is built: `works`

What a game or its players do to the ground is a list of `Work`, laid over the finished land in its order. A work changes nothing outside itself and moves no river, so one is laid while a game runs.

```ts
const change = withWorks(land, [...land.model.works, ...more]);  // the WHOLE list: what is left out is taken up again
land = change.land;                                              // the old one still answers as it did; the rest is shared
view.change(change);                                             // or draw anew what lies in the boxes of `change.dirty`
```

A place may have works of its own from the start (the great tree of a meadow), which is why the old ones are always handed on. Every work has an `id`, which no other has, and may have `of`, whose it is: to take a
house away is `land.model.works.filter((w) => w.of !== 'house')`. **The order counts**: a level, a way, a pool or a channel with its slopes shuts a pit that was laid before it, where it lies over that; so the ground of a yard first and its cellar after. A height that was left open is settled when the work is laid, and is in the model from then on; where one goes or changes, what was laid on it is settled anew, but for the heights that were said.
Where something is dug beside a pool or a canal after it was laid, its water runs out to the lowest place that leaves of its rim, through all the ponds and ditches that hang together with it, and comes back when that is taken up: `waterAt` tells how it stands. A pit is dug ground like any other: its floor is the rim, and none of the pool's water is told inside it; it has water only by its own `water`.

On ice works do what they do on earth: the ice is cut and filled as ground is, and there is none left where one goes down to the rock.

What cannot be laid (an outline of two points or with nothing inside it, a line whose points are all one, a word there is none for, a road that goes on for more than 512 m past the edge) is not laid: `withWorks` throws a `PlanError`, whose `conflicts` say what is wrong with which work. It looks only at works that are new.

| `kind` | Needs | May have | |
|---|---|---|---|
| `level` | `outline`, `skirt` | `y`, `wall`, `margin` | level ground: a yard, a terrace, a quay. It falls back to the land over `skirt` metres, or `{ slope }` in degrees; with `wall`, a surface, its sides stand upright |
| `way` | `line`, `width`, `skirt`, `surface` | `grade`, `over`, `ys`, `even`, `bank`, `loop` | a road or a path. At a river it leaves a gap for a bridge, or goes through (`over: 'ford'`) or dams it (`'fill'`). `routeFor` makes them |
| `pit` | `outline`, `depth` | `y`, `water` | the ground is open: a cellar, a shaft, a cave's mouth. Its sides are the game's to draw |
| `pool` | `outline`, `depth`, `edge` | `level`, `wall` | water somebody dug: a pond, a harbour basin. By the sea, a lake or a river it takes their level and goes with their tide or flood, and so does what is dug from it; over `edge` metres from its rim the bed goes down to `depth` |
| `channel` | `line`, `width`, `depth`, `sides` | `water`, `surface` | a ditch, or a canal: wet to `water` metres under its banks, which are built up where the land beside it is lower; or `'joins'` the water it comes to: level with it at each end, and sloping between two of different height |
| `raise` | `outline`, `by`, `skirt` | | a mound, or below 0 a hollow |
| `lay` | `outline` (`[[ring]]`), `surface` | `edge` | another surface on the ground as it lies |
| `clear` | `outline` (`[[ring]]`) | `layers`, `margin` | nothing grows or lies there, or not those layers |
| `cover` | `outline`, `y`, `height` | | there is a roof: no rain, snow or grass under it |
| `put` | `things` | | plants and rocks put somewhere: `{ id, kind, at }`, and `variant`, `turn`, `scale`, `y` |

An `outline` is a ring of points `[x, z]`, either way round and not closed; of `lay` and `clear` it is a list of polygons with their holes, `[[ring]]` for one without. Metres everywhere; every field is explained at `Work` in
[`src/model.ts`](../src/model.ts), and the words for surfaces, plants and rocks are in [CATALOGUE.md](CATALOGUE.md). `sitesFor` with `workFor` or `worksFor`, and `routeFor`, write most of them for you ([below](#where-to-build-and-how-to-get-there)).
What was felled or taken is no work but `model.gone`: see [`withGone`](#what-stops-a-body-collidersin).

## The land itself

What a map, a minimap or a renderer of a game's own reads. A raster has `nx` by `nz` points `cell` metres apart, point `(i, j)` at
`x = -size[0] / 2 + i * cell`, `z = -size[1] / 2 + j * cell`, number `j * nx + i`.

| Of a `Land` | What it is |
|---|---|
| `height`, `ice` | the earth, or the bed under water, metres over the sea; ice that lies on it the year round, metres |
| `body` | whose water is over a point: 0 none, 1 the sea, `2 + n` lake number `n`. It goes on some way under the banks: whether a place is wet is `waterAt`'s to say |
| `drain`, `soil`, `damp`, `open`, `kind` | km² that drain through it; metres of loose ground; how damp, and how much sky it sees, 0 to 255; its country, a place in `model.kinds` |
| `rivers` | one that leaves the place and comes in again is as many, the longest with the plain id and the others `id/2`, `id/3` along the way. `line` with the `level`, `width`, `bank`, `depth` and `speed` at each of its points, the upper end first, and `level` is what `waterAt` tells, but at the very lip of a fall, where the ground is already on its way down; `falls`, 3 m or more of them, or 1.2 m where one leaves a lake. `from` is `spring`, `in` (over the edge of the place), a lake's id, or **another river's id: then it is an arm of that one**. `into` is `sea`, a lake's or a river's id, **`ice`, which it goes in under**, or `out` |
| `lakes` | `level`, `middle`, `deep`, `area`, `out` (the river that leaves it, if one does: a lake with nothing lower to run into has none), `salt` |
| `beyond` | the country round the place on a coarser raster four times as wide: `height`, `body`, `kind`, and `ice` (how much of that height is ice) where there is any. `beyondAt(land, x, z)` is the height there |
| `laid` | the works, each with what it left open settled |

| Asked of a place | |
|---|---|
| `groundAt` | the ground as it is walked and drawn near by: flat triangles `land.step` metres wide. **What stands on the ground stands on this** |
| `heightAt`, `normalAt` | the smooth land those are taken from, and the way it faces |
| `bedAt`, `iceAt` | the rock and earth under ice and water; the ice, as much as works have left of it. The two together are `heightAt` |
| `coverAt(land, x, z)` | what the ground is of there: pairs of a surface's number and its share; `SURFACE_IDS[number]` is its word |
| `openAt` | whether a pit is open there |

## Given once: `derive`

`derive(land): GameData` is plain data: it can be sent, kept, and drawn as a map. Asked again of a land that differs in its works alone it costs
a tenth as much. The very first in a process takes longest, for the plants round the place one begins are grown for it: behind a loading screen, or in the
worker that shaped the land.

| Field | What it is |
|---|---|
| `bounds.rect` | the place in plan, `[x0, z0, x1, z1]` |
| `bounds.low`, `high` | the least and the greatest height in it, the bed of the sea too |
| `marks` | what is worth a name; below |
| `parcels` | fields: `id`, `outline`, `crop` (a surface id: `wheat`, `pasture`, `paddy`), `bounds` (`hedge` `wall` `ditch` `trees` `none`), `gates` (`at`, `width`: every opening in what bounds it, a neighbour's gate into it too; there may be none where a river leaves a side open) |
| `rivers` | `id`, `line` (points in space on the water, the upper end first, no more of them than a map needs), `width` at each point, `from` and `into` as of the land's own |
| `lakes` | `id`, `middle`, `level`, `deep` (at its deepest), `area` in m² |
| `crossings` | where a way comes to water: `id`, `way` and `of` (the way's and the river's ids), `at` (the middle, as high as the way), `turn` (of a bridge whose length lies along z), `span` from bank to bank, `wide` (the way), `reach` (how far a deck goes from `at` against `turn` and along it, to end where a foot can step onto it), `level` and `deep` of the water |

### Marks

`{ id, kind, at, facing?, size, of? }`. `at` is on the ground, or on the water of a river, a lake or a mouth. `facing` is a level unit vector `[x, z]`.
`size` is metres and means what the table says. Marks are found in the land as it was before anything was built, so **a mark
keeps its name and its place whatever a game lays on the land or fells**; `crossing` comes and goes with its way, and `spawn` moves to the next best
place if a yard or a pit is made of the first, and a few metres aside if something is put in its spot or before it. What belongs to a river or a lake is named after it (`fall/river3.1`, `lake/lake1`); the rest is
numbered, the best of its kind first (`summit1`).

| Kind | Where | `facing` | `size` |
|---|---|---|---|
| `spawn` | always one, the last: dry, level, open, on the largest ground that hangs together, water near, something to see, two metres clear of trunks and stones | what is worth seeing, turned aside from a trunk in the way | 6 |
| `summit` | higher than all it is joined to by at least 7 % of the land's relief (and 5 m) | | how far one must come down from it to go up to anything higher |
| `pass` | the lowest way between two such | through it | how far the lower of the two stands over it |
| `spring`, `mouth`, `meeting` | where a river begins; where it comes to the sea or a lake (one that goes in under ice has none); where one 2 m wide or more joins another | downstream | the river's width |
| `fall` | 1.5 m or more; `at` is on the water just above the lip, where it still stands level | downstream | how far it drops |
| `ford` | water under 0.75 m, slow, between low banks, on a river 3 m wide or more | across | the river's width |
| `beach` | gentle shore that goes on for 40 m or more | over the water | half its length |
| `cove`, `headland` | where the land holds the water, and where the water holds the land | over the water | the reach at which it is one |
| `clearing` | open ground with a wood round it | | metres from its middle to the trees |
| `view` | the most to see, one to a part of the land: ground deep below or high above, and water, count for more than a plain, and a wood hides what is behind it. Moved up to 4 m so that no trunk, bush, rock or bank stands before the eyes, and left out where that is not enough: there may be none | the way most of it lies | how far off that is |
| `lake` | over 300 m² | | the radius of a round one as large |
| `crossing` | a way over water | along the way | bank to bank |

A mark is a place, not a promise of a path: ask `reach` whether a body gets there.

## What stops a body: `collidersIn`

`collidersIn(land, rect | { px, pz }): Collider[]`. By a box, all that comes into it. By a plot (`PLOT` = 64 m a side, plot `(0, 0)` with its
least corner at the origin), what has its foot there: plots taken one by one, as a body goes, give everything exactly once.

The shapes and words are Flexitect's, so one list and one physics world take both:

```ts
type Collider =
  ( { shape: 'box', at, size, yaw }                 // at: the middle of its BASE
  | { shape: 'cylinder', at, radius, height }        // at: the middle of its base
  | { shape: 'prism', outline, y, thick, tops? } )   // a slab, its TOP at y, its foot `thick` under that; outline [[ring]]
  & { role, of, storey: 0 }
```

| `role` | What | A walker's controller | A physics engine |
|---|---|---|---|
| `post` | trunks, great cacti, as thick as they are drawn between ankles and head | keeps out | static |
| `prop` | rocks, taller stones, stumps, logs | keeps out, or stands on (`floorAt` knows) | static |
| `rail` | lengths of hedge, and of a field's dry-stone wall, 0.9 to 1.1 m high | keeps out; a wall can be stood on by whoever climbs it | static |
| `wall` | upright faces of works: terraces, quays, pits (of a pit up to 0.1 m under its edge, for who comes up a stair) | keeps out | static |
| `floor` | what is stood on and gone under: the slab of an arch; the floor of a yard, a pool or a pit that has upright sides | leaves alone: asks `floorAt` | static |

- `of` is the id of the thing (`trees.3.-2.17`) or of the work. `thingOf(land, of)` says what it is and where. To fell it:
  `land = withGone(land, [...land.model.gone, { layer: t.layer, at: [t.at[0], t.at[2]] }]).land`, and its collider goes with it. Each entry takes one thing, the nearest within half a metre, so hand on
  the place as it was given; what is put there afterwards stands. A request takes the same list (`gone`), for a place that is planned anew with what a player had felled.
- **The sides of every solid are upright**, though a rock lies with the slope it is on. A trunk that leans is put where it is at the height of a chest. **A tree may bring several**, and of any shape: a post for each stem, off its middle, boxes for the buttresses of a kapok, posts for a fig's hanging roots that begin under its foot. A broad
  rock on a slope is told in strips across the slope, no more than 0.3 m one over the next (in a very large one, a little more).
- **`tops`** is there where a prism lies with a slope: the height of its top at each corner of `outline[0][0]`, in one plane. With them the strips make one smooth
  slope, the one `floorAt` stands on; whoever leaves them out has level steps at `y`.
- **Every prism is convex and without holes**: the hull of its corners is the whole of it. `boxed(collider)` gives the least upright box round one, its top level at `y`, for whoever
  knows only boxes and cylinders.
- Stones lower than a step (0.35 m), small plants, crowns and leaves stop nothing and are not here. A bush is gone through.
- The ground itself is not here: next heading.

```ts
// the points of a prism, for a hull
const points = c.outline[0][0].flatMap(([x, z], i) => [[x, c.tops?.[i] ?? c.y, z], [x, c.y - c.thick, z]]);
```

`keepOut(land, [x, y, z], radius, height): [x, z]` is what a game without a physics engine needs of them: where a standing body comes to be when what it is in
has pushed it out, the way it had along a wall kept. `radius` is a metre at the most, `y` its feet; what is no higher over them than a step, or over its head, lets it be.

```ts
// a walker, whole: no engine
const [x, z] = keepOut(land, [body.x + vx * dt, body.y, body.z + vz * dt], 0.3, 1.8);
const y = floorAt(land, x, z, body.y), by = 0.5 / (Math.hypot(vx, vz) || 1), ahead = floorAt(land, x + vx * by, z + vz * by, body.y);  // half a metre on
if (y - body.y <= 0.35 && ahead - body.y <= 0.64) (body.x = x), (body.z = z), (body.y = Math.max(y, body.y - 9 * dt));
```

The look ahead is what keeps it off a cliff: from one frame to the next even a rock face rises by less than a step. As it stands here it goes up slopes to some 50 degrees, and up the last treads of a stair out of a cellar, where they rise by 0.21 m at the most. Up floors of the game's own it goes step by step: with `own` (below) the look ahead is for the land alone.

## The ground for a physics engine

`heightfield(land, tile)` gives `n` (65) by `n` heights, `step` metres apart, from the corner `at`: row by row along z, each row along x.
Tiles of level 0 are the ground that is walked and the ground that is drawn; `{ level: 0, i, j }` has its least corner at `(i, j) * 64 * land.step`.

**Every square is cut from `(i + 1, j)` to `(i, j + 1)`.** On a slope the other diagonal puts a wheel some centimetres into what is seen, or over it.

```ts
const h = heightfield(land, { level: 0, i, j }), y = h.heights[row * h.n + column]; // at x = h.at[0] + column * h.step, z = h.at[1] + row * h.step
```

What takes its numbers column by column, wants its middle or its own up, or cuts its squares the other way has to be told so by the game.

A heightfield has no holes and no upright step. **Where `h.cut` is true a pit is open or a wall stands in the tile: take its triangles instead.**

```ts
const { position, index } = groundTriangles(land, tile); // three numbers a point; three points a triangle, facing up
```

They are cut along the outlines, level inside a yard, and open over a pit; the faces of walls and the floor of a pit are in `collidersIn`. The heights of such a tile
have the points inside at the floor. Used as they are they leave a slope as wide as `step` at the foot of each wall, and a trough as wide, some 0.3 m deep to a foot, behind it.

This was tried, with the ground and the colliders made as said here and nothing else, in one physics engine (Rapier 0.21) on a gorge, a moor with thirty great rocks put on it,
fields with their hedges, and hills with a yard, a cellar, a pit and a pond:

| | |
|---|---|
| a ray straight down at 160 000 places | meets the ground within 0.2 mm of `groundAt`, and rocks and floors within 1 mm of `floorAt`; but for 7 rays that passed within 2 cm of the side of a rock |
| 200 balls and 200 upright capsules let fall, half of them on rocks, by walls and on the steepest ground, and left for 25 s | none went through. Every ball that had come to rest (93; three rolled off the piece of ground that was made, the others were still rolling) was within 1 mm of `floorAt`, every capsule within 4 cm |
| a capsule walked 320 to 380 m on each by the engine's own controller | half of all steps within 2 cm of `floorAt`, 99 of a hundred within 15 cm; `keepOut` would have moved it nowhere |

## Country ahead: `prepare`

The first question about what stands in a land lays out its country and its fields, grows its plants and shapes its rocks (0.3 to 0.7 s, once), and the first about a stretch of country strews it: 8 to 20 ms for a plot of 64 m, in one go.
`prepare(land, [x, z], far): number` does one piece of that, some milliseconds, and says about how many are left: first what the whole land needs, then whatever lies within `far` metres and is
not ready, the nearest first. The very first piece is the longest, 0.1 s for a land of 1 km: let it be behind the loading screen even where nothing else is.

```ts
let left;
do left = prepare(land, [body.x, body.z], 100);
while (left && performance.now() < until); // in what a frame has to spare: one piece a frame keeps up with a runner
```

Run until it gives 0 it belongs behind the loading screen. No more than the nearest 700 plots are kept ready, all of a land of 1.6 km or some 850 m about a place: a greater `far` is taken as that, and comes to 0 all the same. `prepared(land, [x, z], far)` says whether there is nothing left to do there, and does nothing about it.

## What is underfoot

`floorAt(land, x, z, from?, now?, own?): number`, metres. The highest of the ground, what bears a body and (with `now`) ice that bears, that is no more than a step
(`STEP`, 0.35 m) over `from`. `from` is the height the asker's feet are at. If the ground itself is higher than that it is the ground all the same: a wall to whoever stands
below. Without `from`, the highest there is: for putting something down out of the sky.

Floors of a game's own (a bridge's deck, a jetty, a house) are handed in as `own`, the last thing both `floorAt` and `footing` take: `(x, z, from) => { y, on, surface? } | null`. Where it has one, that is the floor, though the ground be higher;
without a `surface` it is of boards.

`footing(land, x, z, from?, now?, own?)` says what that floor is:

| Field | What it is |
|---|---|
| `y` | as `floorAt` |
| `on` | `ground`, `glacier`, `frozen` (ice on water), the id of the rock or log, or what a floor of the game's own says |
| `surface` | one of `SURFACE_IDS`: what it is of. `snow` where more than 4 cm lies |
| `sound` | what a step on it sounds like: `grass` `leaves` `dirt` `mud` `sand` `gravel` `rock` `snow` `ice` `water` `wood` `ash` `crop` `paving` |
| `grip` | 1 on dry rock, 0.6 on snow, 0.1 on ice, less in the wet: multiply your friction by it |
| `pace` | how fast one goes on it, beside 1 on good ground: deep snow, mud and water slow a body |
| `sinks` | metres a foot goes in. **`y` is where the ground is drawn, and the foot is so far under it**: let the sole down by this |
| `water` | how deep water stands over it; left out where none does |

Snow lies on the ground as colour and not as height: the ground a body stands on does not rise in winter, `sinks` does.
Ice bears a body from 0.1 m (`BEARS`), a cart from 0.4 m (`waterAt(…).ice`).

## Water

`waterAt(land, x, z, now?)` is null, or `{ kind, of, liquid, level, depth, flow, ice }`. `depth` is from `level` down to the bed; `flow` is m/s in plan. With `now` the tide and the
flood are in it.

```ts
// n is the moment: `view.now`, or `now(land.model, state)`
const w = waterAt(land, x, z, n), feet = floorAt(land, x, z, body.y, n), deep = w ? w.level - feet : 0;
if (w && deep > 0.55 * tall) swim(w.level, w.flow);          // about the breast: 1 m for 1.8 m. Its feet at `level - 0.55 * tall`: from lower down it could not step out
else if (w && deep > 0.02) wade(deep);                        // `footing(…).pace` slows it
```

`kind` is `sea`, `lake`, `river` or `pool`; `liquid` is what the model says it is of (`lava` is no water to swim in). Waves go over and under `level`: `waveOver(land, x, z, n)` is by how much just now, as it is drawn, for a boat or
a swimmer's head, and `waveNormalOver` the way the water faces there.

## What stands and grows

| | |
|---|---|
| `strew(land, layer, px, pz): Strewn` | everything of a layer (`trees` `under` `rocks` `stones` `small` `grass`) with its foot in a plot, as long lists of numbers: what each is, where, how large, turned and leaned; and of rocks and stones, of what (`stones[stone[i]]`, a surface: what a pick strikes there); of rocks also what they bear (`ore[i]`, [below](#ore)). A word that is no layer throws |
| `thingsNear(land, layer, x, z, r)`, `thingOf(land, id)` | the same as one object a thing, the nearest first; one by its id |
| `treesOver(land, x, z): [shut, high]` | how much of the sky the crowns shut out, 0 to 1, and how high they stand, metres: from how the woods are laid out, so it costs little and strews nothing |
| `parcelsOf(land)` | the fields, with more than `derive` tells of them: `turn` of the furrows, `level` of a terrace |
| `furrowAt(land, x, z)` | the turn that lays +Z along the furrows there; null where nothing is ploughed |

A thing's id is `idOf(strewn, i)`: `trees.3.-2.17`, or the name it was put there by. Its last part is `Strewn.number`, which is the thing's own, whatever else of the plot is felled:

| From | On | Whose numbers |
|---|---|---|
| 0 | | what grows and lies wild |
| `ROWS` | 100 000 | rows of crops |
| `EDGES` | 200 000 | hedges, walls and trees round fields |
| `PUT` | 0xf0000000 | what a work of kind `put` put there |

**How long an id holds.** In one place by one set of rules it is the same thing on every machine, whatever was built, felled or brought back meanwhile, and it is never given to another. When the rules change (`RULES`) it may come to mean another
thing, or none: a number is that of a try of the rule's in its plot, and other rules try elsewhere. The name of a thing that was put there is the game's own and stays. So what is to outlast a new version is stored as **layer, kind and place**
(`at`), with the id beside it for as long as the rules are the same. In a place that is planned anew:

- `gone` goes by the place and not by the id: each entry takes the one thing of its layer that stands nearest, within half a metre, whatever its kind; where nothing stands there now it takes nothing and does no harm.
- Which thing is there now is what `thingsNear` says for half a metre: the first of the same `kind` is the one that was meant, and if there is none it is gone with the old rules.

### Ore

About one in six of the boulders, crags, outcrops and tors bears something a game can win from it, by the stone it is of:

| `ore` | In | What one sees |
|---|---|---|
| `copper` | granite, slate, red rock | a green vein, and green stains that run down from it |
| `tin` | granite, slate | dark glittering seams in veins of white quartz |
| `iron` | sandstone, limestone | bands of rust red along the beds |
| `flint` | chalk | rows of black lumps |

`thingsNear` and `thingOf` give it as `ore`, a word, which is missing where a rock bears nothing. In a plot of `strew` it is a number a rock: 0 for nothing, else `ORES[ore[i] - 1]`. Basalt, lava, ice, loose stones and faces of the land's own rock bear none.
It goes by the rock's id and the seed of the place, so it holds as long as the id does, and nothing stands or lies otherwise for it. How much is in a rock, and what is left of it, is the game's to say:

- A rock that is emptied can be taken away (`withGone`), or give way to a plain one: take it, and `put` one of the same `kind`, `variant`, `turn` and `scale` in its place. **What is put there bears none.**
- `thing({ kind, stone, ore })` draws one by itself, and `rockMesh(form, variant, stone, { look, ore })` gives its mesh, of any form and stone. It has a part for the stone, one for the ore and with tin one for the quartz, each with its paint.
- Where few great rocks lie there is little ore. Of 337 walks of 420 m over granite in 18 kinds of place, 297 went by two rocks or more with copper or tin: all of those on a moor, in highlands and mountains, two in three over meadows. Look with `thingsNear` before a quest needs some.

## Edges to climb: `ledgesIn`

`ledgesIn(land, rect): Ledge[]`: the edges of rocks' level tops and of field walls, of walls of works and out of pits, that stand 0.4 to 3.4 m over what is before them. `a` and `b` are its ends along the top, `inward` the level unit
vector onto it, `depth` the metres of floor behind it, `of` whose it is. Its height is true to about 0.15 m on a rock; feel for the edge with `rayThings` if hands must lie on it.

## Rays and sight

| Function | Gives |
|---|---|
| `rayGround(land, from, way, far)` | where a ray comes to the ground: `{ at, far, normal }`, or null |
| `rayThings(land, from, way, far)` | the first collider it meets, with `of` and `solid`; it asks for what is strewn along it, a few ms for each new 64 m |
| `sees(land, a, b, things = true)` | whether nothing stands between two places. Leaves are not reckoned with: `treesOver(land, x, z)[0]` is how shut a wood is |

`way` need not be of length 1; `far` is metres.

```ts
const g = rayGround(land, eye, way, 300), t = rayThings(land, eye, way, g ? g.far : 300), hit = t ?? g; // a shot, a pointer
```

## Where to build, and how to get there

`sitesFor(land, { width, depth, … }): Site[]`, the best first and well apart.

| Asked | |
|---|---|
| `width`, `depth` | the ground it needs, along its front and from front to back |
| `count` (1) | fewer are given where there is no room for more |
| `near: { at, within }`, `away: [{ at, by }]` | near a place; not near others |
| `from` | a place, and only where a body can walk to from there: ask with `spawn`'s, or the best site may lie over a wide river or on another island |
| `slope` (12) | the steepest ground, degrees |
| `byWater` | `true`, `sea`, `lake` or `river`: close over it, the front to the water |
| `clearOfTrees` | only where none stand now |
| `turn`, `apart`, `seed` | its turn, if it is not free; metres between two; others of much the same worth |

| Given | |
|---|---|
| `at` | the middle, and how high its floor is best laid: as much earth is cut as is filled; by the water a metre over it at the least |
| `turn` | its front to where the ground falls, or to the sun, or to the water |
| `cut`, `fill` | m³ of earth |
| `slope`, `toWater`, `access`, `worth` | the steepest ground under it, degrees; metres to water; the way it is easiest come to by; how good it is beside the others, 0 to 1 |

`workFor(site, id): Work[]` makes it level and clears it. For a structure of Flexitect use `worksFor`, below.

`routeFor(land, from, to, { width, grade, steepest, surface, span, over, id })` finds the way somebody would have **made**, to be laid: it goes through what a work clears away (trees, rocks, hedges), so a body follows its `line` only once
`works` are laid. It runs along the slope rather than up it, on what ways there are, over
water where it is narrow and square to it, never through a yard and never over an open pit. An end may lie at the edge of a yard, before the door of a house, and then it comes round the house to it; or in one, and then it goes out by the nearest way that crosses no pit. Between two rows of houses it goes where there is room for its own width. It gives `{ line, long, steepest, works }`, or null where there is no way. `steepest` is what the land made of it: where that is half as much again as `grade` or more there was no gentler way, and the works are let be steeper too rather than dig. Up ground steeper than the `steepest` that is asked (1, 45 degrees) there is no way; what comes back may be a quarter over it on a short piece. `works` are of kind `way`; `withWorks` evens them, and says in `laid[i].crossings` (and `derive` in
`crossings`) where it left a gap for a bridge. `span` (40 m) is the widest water it goes over (a crossing's own `span` has the banks in it, and is longer; waters with less than 30 m of land between them count as one), `over: 'ford'` goes through.

`reach(land, from, { climb, wade, things })` floods the land's raster (2 to 4 m between points) from a place: `has(x, z)`, `share` of all the ground one could stand on, `area`, and the `mask`. A slope over `climb` (40 degrees),
water over `wade` (0.9 m; fast water counts for deeper), cliffs, walls of works and the edges of pits higher than a step, hedges and field walls stop it; it goes in by gates, along ways, and where a length of them was cleared or felled. Bridges are taken to stand wherever a way
left a gap for one. Rocks and trunks are gone round and not looked at, unless `things` is true: then no point is reached that one of them stands on, and the whole of the land is strewn for it, some 10 ms for each 64 m, so that is for small lands and loading screens.

`pathFor(land, from, to, { radius, steepest, wade, solids, own, within })` finds how a body gets there over the land **as it is**: round trunks, rocks and walls, in by the gates of fields, over what is no higher than a step. It gives `{ line, long }`, or null.
Either end is `[x, y, z]`, the floor a body stands on that comes down there from height `y`, or `[x, z]`, the ground or the floor on it (and only where nobody can stand on that the topmost, as of a bridge). Hand over the height of whoever may be upstairs, on a deck or on a stone. `line` is in plan: where a way goes over floors one above the other, whoever follows it is on the right one by his own `floorAt` from where he is.
`routeFor` finds what somebody would have made; this is for whoever walks now.

```ts
const p = pathFor(land, [body.x, body.y, body.z], goal, { radius: 0.3, solids: houses.flatMap((h) => h.colliders), own });
let at = 1;                                                      // of `p.line`, whose first point is where one stands
function onward() {                                              // each frame
  if (!p || at >= p.line.length) return void (vx = vz = 0);
  const dx = p.line[at][0] - body.x, dz = p.line[at][1] - body.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return void at++;                                // no sooner: a corner cut short may be a trunk
  const v = Math.min(pace, d / dt);                              // and no farther in a frame than the corner, or who is fast goes to and fro over it for ever
  (vx = (dx / d) * v), (vz = (dz / d) * v);                      // then the walker of `keepOut`, looking ahead `Math.min(d, 0.5)`
}
```

| Asked | |
|---|---|
| `radius` (0.3) | how far a body reaches from its middle; a metre at the most |
| `steepest` (0.84), `wade` (0.9) | metres a metre, 40 degrees, of the land's ground: the game's own floors are gone up as steep as they were built, a step of 0.35 m at a time; metres of water, `Infinity` for who swims |
| `solids` | the game's own colliders, where they stand in the land. Hand over the same list as long as it is the same: it is sorted once |
| `own` | its floors, as for `floorAt`: without them a way ends at the gap of a bridge |
| `within` | goes no farther than so many metres aside of the straight line, or gives null |

The way ends at the nearest place to `to` where a body can stand with its feet on the ground or the floor there, 1.5 m off at the most: beside a stone, not on top of one it might not get up on. The first question about a stretch of country strews it: `prepare` first, or ask behind a loading screen. On steep, broken ground it may find no way where there is one. A body that has not moved for half a second (another stands in its way, or a door was shut) asks again from where it is.

## With a structure of Flexitect

Neither library knows the other: a structure's `GameData` is plain data that fits `worksFor`, and its colliders are of the same kind as these.

```ts
const spawn = game.marks.find((m) => m.kind === 'spawn')!;         // of `derive(land)`
const house = derive(structure);                                  // Flexitect's: bounds, colliders, walk, ground, pits
const { min, max } = house.bounds, mid = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
const site = sitesFor(land, { width: max[0] - min[0] + 1, depth: max[2] - min[2] + 1, from: [spawn.at[0], spawn.at[2]] })[0];

// a site is told by its middle, and a house need not stand about its own origin
const c = Math.cos(site.turn), s = Math.sin(site.turn);
const at: P3 = [site.at[0] - mid[0] * c - mid[1] * s, site.at[1], site.at[2] + mid[0] * s - mid[1] * c];

const works = worksFor(house, { id: 'house', at: [at[0], at[2]], turn: site.turn, y: at[1] });
land = withWorks(land, [...land.model.works, ...works]).land;      // draw again what is in `dirty`
const placed = placeGame(house, { at, turn: site.turn, id: 'house' }); // Flexitect's: every name begins `house/`
object.position.set(...at), (object.rotation.y = site.turn);
```

What becomes of it:

| Of the structure | On the land |
|---|---|
| `bounds` | level ground half a metre past it (`apron`), a bank or a `wall` down to the land, nothing growing in it |
| `ground` patches: `earth`, `paving` | laid as `dirt` and `paving`, or what `earth` and `paving` of the call say |
| `ground` patches: `water` | a pool as deep as `deep` (1.4 m; 0 leaves it to whoever draws the structure) |
| `pits` | the ground is open there and its floor at `depth`; `pit.water` is **metres under its edge** at which water stands |
| `spaces` of the ground floor | a roof over them: no snow and no rain falls there, no grass grows |

Every work carries `of: 'house'`: take them out by that and the land is as it was.

**The ground under a body.** Where the structure has a floor, the structure's floor is the ground, and never the higher of the two: the land's ground runs on under a floor, and over a cellar.
Flexitect's `groundAt` answers with the lowest floor where all are too high to step onto, which is a wall to who stands there; but a floor over one's head is gone under.

```ts
const HEAD = 1.8;
const own: Floors = (x, z, from) => {
  for (const h of houses) {
    const { min, max } = h.bounds;                                 // it is asked often: a house one is not in costs nothing
    if (x < min[0] || x > max[0] || z < min[2] || z > max[2]) continue;
    const y = groundAt(h.walk, x, z, from);                        // Flexitect's
    if (y !== null && y < from + HEAD) return { y, on: h.id, surface: 'paving' };
  }
  return null;
};
const underfoot = (x, z, from = Infinity) => floorAt(land, x, z, from, n, own);   // Flexenv's; `footing` takes `own` too
const lookAhead = (x, z, y) => (own(x, z, y) ? y : underfoot(x, z, y));           // the walker's `ahead`
```

(The two libraries both have a `groundAt` and a `derive`: import one of them by another name.)

**Colliders**: `[...collidersIn(land, rect), ...placed.colliders]`. The upright sides of a cellar are the land's (`role: 'wall'`, `of: 'house/cellar'`), for the structure tells none; its floors and steps are the structure's. The land **draws** neither side nor floor of a pit, though both are solid: whatever stands in it shows its own, and a bare one shows the sky through it.
`storey` is 0 for all that is the land's.

**A bridge** belongs at each of `derive(land).crossings`: the top of its deck 5 cm over `at[1]` (the way's own ends lie at `at[1]` and would show through one laid at the same height), `wide` across, turned by `turn`, over water at `level`. `span` is from bank to bank, but a bank can be lower than the way: the deck runs from z = `-reach[0]` to `reach[1]`.
It is a floor of the game's own (`own`), and a `clear` work under it keeps reeds and bushes from growing through.

## With a body of Flexoid

Flexoid asks a `Terrain` of the game. It wants boxes and cylinders, and vectors of three.js:

```ts
const V = (p) => new Vector3(...p), stops = new Set(['wall', 'lintel', 'rail', 'post', 'prop']);

/** Of what lies within `far` metres: made again when the body has gone half as far, and not every frame. */
function terrainAbout(x, z, far) {
  const box: Rect = [x - far, z - far, x + far, z + far];
  const solids = [...collidersIn(land, box), ...houses.flatMap((h) => h.colliders)].filter((c) => stops.has(c.role)).map((c) => {
    const b = boxed(c);                                            // a prism as the least box round it; `at` stays the middle of the base
    return b.shape === 'box' ? { at: V(b.at), size: V(b.size), yaw: b.yaw } : { at: V(b.at), radius: b.radius, height: b.height };
  });
  const ledges = ledgesIn(land, box).map((l) => ({ kind: 'ledge', a: V(l.a), b: V(l.b), inward: V([l.inward[0], 0, l.inward[1]]), depth: l.depth }));
  return {
    ground: underfoot,
    solids: () => solids,                                          // the same objects on every call, as it asks
    near: (at, reach) => ledges.filter((l) => at.distanceTo(l.a) < reach + 4 || at.distanceTo(l.b) < reach + 4),
  };
}
```

- `footing(…).sinks` lowers the soles, `sound` picks the step, `pace` and `grip` go into the gait's speed and the friction of a fall.
- A cloak and hair go with `now(…).wind`: `cloth.wind.set(wind.to[0] * wind.speed, 0, wind.to[1] * wind.speed)`; `gustAt` has it for a place and a moment, as the grass does.
- What a ladder, a stair or a door is, the structure says and the land does not.

## Hour, day, weather and worlds

One clock, numbers alone: a `State` is plain JSON, and what a server sends.

| Number | Flexenv | The others |
|---|---|---|
| `hour`, 0 to 24 by the sun | `stateOf(model, { hour })` | which lamps of a structure burn: Flexitect's `litAt(light, hour)` |
| `day`, 0 to 365 | the season, the sun's height, the snow line | |
| `weather`, a word of `WEATHERS` or the numbers of one | cloud, rain, sight, wind | the wind and the wet of clothes, if the game wants them |
| `frost`, 0 to 1 | hard frost on the ground and on what is low on it: a look of the land alone, for `footing` and `coverAt` do not know it. The sun takes it off the slopes it shines on, by how high it is and how clear the sky | whether it was cold enough: left out, there is none |
| `time`, seconds | waves and gusts are the same on every machine with the same `time` and `run` | |
| `drift`, metres east and south | how far the wind has carried the clouds: the same `drift`, the same clouds overhead; with `time` and `run`, the same flakes and drops in the air. `advance` carries it on; left out, it follows from `time` and the wind | |

`now(land.model, state)` settles a state into a `Now`, once a frame, and every question on this page that takes one means that. `advance(model, state, seconds, { hoursPerSecond, wander })` is the state some seconds later.

`stateOf(model, { … })` fills what is left out and throws at what is none: an hour, a day or a time that is no number, a weather with a number missing, a haze that is not `#rrggbb`. `lookOf` does so at an unknown word and at a slider beyond its ends. A place without a sun (`heavens: { bodies: [] }`) has its own dim light.

**The light as numbers**, for lamps of a game's own: `Now.light`, a `Daylight`. Colours are linear, 1 a white sheet in full sun, and directions go towards the light.

| Field | What it is |
|---|---|
| `to`, `sun`, `night` | the main light. **`night` begins when the sun is seven degrees under the horizon**, and `to` and `sun` are then the moon's; at dusk before that they are still the sun's, though it gives nothing |
| `others` | other suns that are up, as `to` and `sun`: none on Earth |
| `bodies` | everything in the sky: `kind`, `to`, `color`, `size` in degrees, how `full`, `rings` |
| `above`, `below` | light from the sky and light thrown back from the ground; by night never less than an eye that has got used to the dark makes something of |
| `zenith`, `horizon`, `glow` | the sky's colour overhead, at its edge, and round the sun |
| `sky` | what the clear sky is made of: `skyAt(light.sky, way)` is its colour any way one looks |
| `cloud` | how bright a cloud is where the sun is on it (`lit`), underneath (`shade`), and one of ice far up (`high`) |
| `fog`, `under` | the air between: `color`, `dense` (a metre), `hue`, `thins`; the same under water |
| `stars`, `aurora`, `expose` | how many stars, how much northern light, and what to multiply light by to show it as an eye would see it |

What lies on the ground for now is `snowAt`, `frozenAt`, `wetAt` and `puddleAt`, each of `(land, x, z, now)`; `footing` has asked them already.

Worlds are asked for by the same word in all three: `plan({ world: 'norse' })` here, `world: 'norse'` of Flexitect and of Flexoid. The words are in `src/catalogue/worlds.ts`, and `tests/words.json` is the list that all three hold, each with a test of its own against it. Beside the word they differ:

| | Here | Flexitect | Flexoid |
|---|---|---|---|
| `alien`, the world and the culture | country that something else grew | what something else built | **left out: nobody there is a person.** For people who go there ask it for `scifi` |
| A world that is not there | refused (`PlanError`) | refused (`PlanError`) | refused (`Error`), `alien` too. Copies from before 2026-12-24 take it as no world at all and give anybody of any age. A bare word in place of `{ world }` is one of its six themes, and is not checked |
| Ages, cultures, genres beside a world | `tags`: written in the model after the world's own, and **choose nothing** | `tags`: an age or a culture narrows the world, and must be one of its own (any culture, where it has none); a genre is added to its own | `era`, `culture`, `genres`: each stands in place of the world's own |
| An age is called | `AGES` | `AGES`; an era there is an entry of the catalogue that builds a world (`village`) | `ERAS`; its `AGES` are of a life, child to elder |

## Drawn with three.js

`flexenv/three` is a view of a land for a game that uses three.js, and nothing on this page needs it.

| Of `new View(land, options)` | |
|---|---|
| `worker` | a function that makes a worker, and several are asked for; or workers a game has already, which stay when the view goes and may be given to the next. What is slow is done there; without any the page's own thread does it, in the time a frame can spare |
| `wander`, `hoursPerSecond` | lets the weather go by itself, as the climate has it, and the clock with it; or the clock alone, so many hours of the place's day in a second. Both can be changed as it runs. Left out, hour and weather are the game's to set |
| `update(renderer, scene, camera, dt, time?)`, `render(…)` | each frame; `time` is the game's own clock where it keeps one. The camera is one with perspective or without: of the second, how finely things are made goes by how much of the land it shows, not by how far off it was put; shadows, what falls and wakes are where it looks; and its water shows no bed and mirrors nothing that stands by. Let its `far` reach the skyline (40 000 m does with a `near` of 0.1): what lies past it is cut off |
| `now`, `state`, `set(state)` | the moment as it was last settled: hand `view.now` to `floorAt`, `footing` and `waterAt`, so that what is walked on is what is seen |
| `change(withWorks(…))` | the land with something built on it, or felled (`withGone`): only what was touched is made again |
| `settle(renderer, scene, camera, tell?)` | makes everything in sight and its shaders, letting the page breathe between: for a loading screen, and the first frame after it is a quick one. `ready` says whether all is there; it is false again after a lost context, until the view has drawn anew what it needs, by itself |
| `environment` | the sky all round as a picture, for a game's own metal and glass; made anew when the light changes, so take it each frame. Null before the first `update` |
| `dress(object)`, `tread(x, z, r)` | puts a game's own things in the same light and air, once for each when it is made (an `InstancedMesh` too); lays the grass down where somebody walks, each frame for each who does, and leaves a wake where it is called for something in the water |
| `thing(of, lod?)` | one plant or rock as an object of the game's own, a promise of it: a felled tree that falls, a stone in the hand. `of` is what `thingOf` gives, or `{ kind }` alone. When it is there take the one it stands for off the land (`withGone`) |
| `object` | what is put into the scene, once, and **left at its origin**: neither it nor what it is in may be moved, turned or scaled. What of it is not see-through has an order (`renderOrder` from -100 to 1), so that what hides goes before what it hides: a game's things, at 0, come after the ground and what stands near. One that hides much itself, a house by the eye, may go sooner, at -55; the picture is the same |
| `sun`, `stats` | the main light, to be read; what the last frame took: draws, triangles, jobs that wait |
| `setLook`, `setQuality`, `dispose()` | another look or quality of the same place as it runs; takes the view down, with all it holds on the card |

The worker is a file of the game's own, one line long, or longer where the game registers species, surfaces or places of its own, which must be known there too:

```ts
// env.worker.ts
import './my-species';        // whatever calls registerSpecies and its like, before the next line
import 'flexenv/worker';
// and on the page: { worker: () => new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' }) }
```

## Art of a game's own

`bringOwn` puts a texture or a shape of the game's own where the rules would draw one, by the id of a surface, a leaf's picture, a plant or a rock. Each is a function that gives what it has, or null for what it has nothing for (another look, another level), and there the rules draw:

```ts
import { bringOwn } from 'flexenv';

bringOwn({                                                        // before the first View
  surfaces: { granite: ({ size, style }) => (style === 'real' ? scanned(size) : null) },   // { color, detail }: size * size * 4 bytes each, as `surfaceMaps` gives them
  plants: { oak: (variant, { look, lod }) => (look.id === 'real' && lod === 0 ? sculpted[variant] : null) },   // a `Mesh`: groups of buffers, and a paint for each
});
```

It changes what is seen and nothing else: how large a plant is, what of it stops a body and how a foot sounds stay as `plantOf`, `rockOf` and `surfaceInfo` have them, so an authored thing should fill that size (a rock's maker is told in `ore` what it should show), and a texture should come out, in the mean, near the surface's `color`, which is what far ground is painted in.
A worker has no part in it: what the game draws itself is asked for on the thread that brought it.

## In C++, and on a server

A game in C++ includes `flexenv.h` and links `flexenv_core` ([NATIVE.md](NATIVE.md#the-core)); built with `FLEXENV_VULKAN=OFF` it asks for no view and no graphics card. These calls are a game's to use. They go by the rules of this page and
have its names and fields; a place is named by the number that `hold` gave, and each answer says why where there is none.

```cpp
const auto plan = flexenv::planned({.place = "hills", .size = 512.0, .seed = 3.0});
const double place = *flexenv::hold(plan->model, true);                               // the land is made: some tenths of a second to some seconds
const auto game = *flexenv::derive(place);
const auto& [x0, z0, x1, z1] = game.bounds.rect;
const flexenv::GroundGrid grid{.x = x0, .z = z0, .step = 1, .nx = x1 - x0 + 1, .nz = z1 - z0 + 1};
const std::vector<double> ground = *flexenv::groundOver(place, grid);                 // number j * nx + i
const std::vector<std::optional<double>> water = *flexenv::waterOver(place, grid);    // its level, or nothing where it is dry
const std::vector<flexenv::Collider> solid = *flexenv::collidersIn(place, game.bounds.rect);
```

| Call | What it gives |
|---|---|
| `groundAt`, `groundOver` | the ground alone, at a place or at every point of a grid; under water its bed |
| `waterAt`, `waterOver` | the water at a place, all that is said of it; or its level at every point of a grid |
| `heightOver` | the higher of the two |
| `floorAt(place, x, z, from, state, own)` | what a body stands on that comes from height `from`, with floors of the game's own |
| `collidersIn`, `ledgesIn` | what stops a body in a rectangle, and what it can get up onto. A `Collider` has the fields of every shape, and those of its own are filled |
| `derive` | bounds, marks with the `spawn`, parcels with their gates, rivers, lakes, crossings |
| `thingsNear(place, x, z, radius, layers)`, `thingOf(place, id)` | [what stands and grows](#what-stands-and-grows) there, the nearest first, of the layers that are named or of all; one thing by its id. A rock says in `stone` what it is of and in `ore` [what it bears](#ore) |
| `setGone(place, gone)`, `setWorks(place, works)` | makes the place the one from which all of this is gone, or on which all of this is built (`withGone`, `withWorks`), and gives the boxes in which it may now be other |
| `modelOf(place)` | the model as it is now, to be stored |

To fell a tree, leave a stump, and let the tree come back some day:

```cpp
std::vector<flexenv::AskedGone> gone;                                                 // what was taken: the game's own list, with whatever else it knows of each
const auto near = *flexenv::thingsNear(place, x, z, 3, {"trees"});                    // the nearest first; none, if none stands there
gone.push_back({near[0].layer, {near[0].at[0], near[0].at[2]}});
flexenv::setGone(place, gone);                                                        // the tree is gone, and its collider with it
flexenv::setWorks(place, R"([{"id":"felled","kind":"put","things":[{"id":"felled/1","kind":"stump","at":[12.5,-40]}]}])");
gone.pop_back(), flexenv::setGone(place, gone);                                       // and now it stands there again, by the same id
```

Both take **the whole list each time**, and what no longer is in it comes back. They change the place of the thread that calls: another thread, a server or another player's device does the same with its own, and has the same land for it.
A `flexenv::View` has both calls too, for its place and its threads together. It draws no plants and no rocks yet, so what is felled or put there is gone or there in the land, and not to be seen in it, and neither is ore.
In a place that is already in use, one thing more that is gone takes 0.2 ms (1.5 ms with 10 000 gone before it), a stump 0.1 to 2 ms, a yard for a house 0.1 to 1.5 ms. What is near is asked first in some 10 ms
without `grass`, which is most of what stands (some 100 to 300 ms with it), again in 0.3 ms, and in 6 ms where something was just taken.

With a `state` (`stateAt`, `later`) tide, flood and ice are in the answer; without one the water lies at its mean and nothing is frozen.
A grid of 263 000 points takes 0.1 s, all colliders of 512 m 0.1 to 0.2 s, `floorAt` half a microsecond.

**Every number is the same `double`, to the last bit, wherever the library runs.** It was tried with MSVC 19.44 and GCC 13 on Windows, Clang 14 on Linux, all on x86-64, and the Clang of Android's NDK 29 on a 64-bit ARM: each gives every fingerprint
that Node gives, and `native/src/test/served.cpp`, which writes down all of the above for six places and fells a tree in each, writes the same file on Windows, Linux and the ARM. So a server and a player's device may each ask for themselves, and **where two of them differ it is a fault**: a build
with other flags (`-ffp-contract=off` or `/fp:precise` belongs to it, `-ffast-math` breaks it), another version of the library, or a mistake of ours. Processors of 32 bits and other compilers have not been tried.
It holds for one version of the library: a model says by which rules it was made, and other rules are refused.

## What is shared and must not be written in

Results that are kept are given to everybody who asks again. Copy before you change or send away:

- `rockOf(form, variant)` and `plantOf(species, variant)`: what a thing takes up, at scale 1, in its own frame: `size`, `solids`, and of a rock `tops` (level places to stand, true to about 0.15 m). Of what floats (`iceberg`, `floe`) y = 0 is the line of the water.
- `strew(land, layer, px, pz)`, and every collider of `collidersIn` with its `outline` and `tops`.
- `surfaceMaps(id, …)`: pictures of a surface. Beside `color` and `detail`, `metres` is how much ground the picture covers and `deep` the metres between the lowest and the highest place in it, which 0 and 255 in the fourth number of `color` stand for: multiply by it for relief, parallax or displacement.
- A land: `height` and the rest are shared by every land that differs in its works alone.

## What it costs

The processor's own time on one core of a server that had other work, in Node, for hills of 2 km with woods; a page's waiting is longer where other things run beside it. The first question about a stretch of country strews it.

| | |
|---|---|
| `shape` | some 3 s for 2 km |
| `derive` | 0.2 s the first time, 0.4 s if it is the first in the process; 10 to 90 ms after a work is laid |
| `floorAt`, `keepOut` | 0.5 µs |
| `footing` | 3 µs, 10 µs with a moment: once a step, not once a frame |
| `rayThings` over 50 m, `rayGround` over 200 m, `sees` over 200 m | 2, 7 and 7 µs |
| `collidersIn`, a new plot | 8 ms in the mean, 20 in a jungle: ask ahead with `prepare`. Nothing after, and 0.3 ms on the land a new work makes, where nothing near was changed |
| `prepare`, a piece | 1 to 3 ms in the middle; the very first 0.1 s, some that follow 40 to 80 ms; 10 to 13 at the most once the plants of the land are grown |
| `pathFor` over 50, 200, 500 m | 1 to 8, 2 to 11, 7 to 30 ms where the country is strewn (more on a mountain of ledges), and it strews what it comes through: 0.1 to 0.2 s the first time |
| `heightfield`, `groundTriangles` | 2 ms a tile; 6 ms |
| `reach`, `sitesFor`, `routeFor` | 20 ms, 20 ms, 30 to 400 ms: not in a frame |
