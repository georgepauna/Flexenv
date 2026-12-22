# What a game is given

Field by field: what Flexenv hands a game of a place, what the game may ask while it runs, and how a place, a structure
(Flexitect) and a body (Flexoid) go together in one scene. `tests/game.test.ts` holds the numbers here, and
`tests/meet.test.ts` the meeting, with the code of this page.

Everything on this page is the core: no engine, plain data and functions of a `Land`, the same to the last digit on a
server, a phone and a browser.

- [The way of it](#the-way-of-it)
- [Given once: `derive`](#given-once-derive)
- [What stops a body: `collidersIn`](#what-stops-a-body-collidersin)
- [The ground for a physics engine](#the-ground-for-a-physics-engine)
- [What is underfoot](#what-is-underfoot)
- [Water](#water)
- [Edges to climb: `ledgesIn`](#edges-to-climb-ledgesin)
- [Rays and sight](#rays-and-sight)
- [Where to build, and how to get there](#where-to-build-and-how-to-get-there)
- [With a structure of Flexitect](#with-a-structure-of-flexitect)
- [With a body of Flexoid](#with-a-body-of-flexoid)
- [Hour, day, weather and worlds](#hour-day-weather-and-worlds)
- [What is shared and must not be written in](#what-is-shared-and-must-not-be-written-in)
- [What it costs](#what-it-costs)

## The way of it

Metres; +Y up, the sea at y = 0, north is -Z, east +X. A place in plan is `[x, z]`, in space `[x, y, z]`; the middle of the
land is `[0, 0]`. A turn is radians about +Y as three.js's `rotation.y`: it takes `(x, z)` to `(x cos a + z sin a, -x sin a + z cos a)`,
and what has a front has it at +Z before it is turned.

```ts
const { model } = plan({ place: 'fjord', world: 'norse', seed: 7 });
let land = shape(model);                     // seconds: in a worker (`makeHere`, `src/worker.ts`)
const game = derive(land);                   // once
const y = floorAt(land, x, z, body.y);       // every foot of every frame
```

**Keep the model** (some kB of JSON), not the seed and not the land. What a game builds goes into the model's `works`, and
`withWorks(land, works)` gives the new land at once, with the ground it changed in `dirty`; the rest of the land is shared with the old one.

## Given once: `derive`

`derive(land): GameData` is plain data: it can be sent, kept, and drawn as a map. Asked again of a land that differs in its works alone it costs
a tenth as much.

| Field | What it is |
|---|---|
| `bounds.rect` | the place in plan, `[x0, z0, x1, z1]` |
| `bounds.low`, `high` | the least and the greatest height in it, the bed of the sea too |
| `marks` | what is worth a name; below |
| `parcels` | fields: `id`, `outline`, `crop` (a surface id: `wheat`, `pasture`, `paddy`), `bounds` (`hedge` `wall` `ditch` `trees` `none`), `gates` (`at`, `width`: the openings in what bounds it) |
| `rivers` | `id`, `line` (points in space on the water, the upper end first), `width` at each point, `into` (`sea`, a lake's or a river's id, `out`) |
| `lakes` | `id`, `middle`, `level`, `deep` (at its deepest), `area` in m² |
| `crossings` | where a way comes to water: `id`, `way` and `of` (the way's and the river's ids), `at` (the middle, as high as the way), `turn` (of a bridge whose length lies along z), `span` from bank to bank, `level` and `deep` of the water |

### Marks

`{ id, kind, at, facing?, size, of? }`. `at` is on the ground, or on the water of a river, a lake or a mouth. `facing` is a level unit vector `[x, z]`.
`size` is metres and means what the table says. Marks are found in the land as it was before anything was built, so **a mark
keeps its name and its place whatever a game lays on the land**; `crossing` comes and goes with its way, and `spawn` moves to the next best
place if a yard or a pit is made of the first. What belongs to a river or a lake is named after it (`fall/river3.1`, `lake/lake1`); the rest is
numbered, the best of its kind first (`summit1`).

| Kind | Where | `facing` | `size` |
|---|---|---|---|
| `spawn` | always one, the last: dry, level, open, on the largest ground that hangs together, water near, something to see, two metres clear of trunks and stones | what is worth seeing, turned aside from a trunk in the way | 6 |
| `summit` | higher than all it is joined to by at least 7 % of the land's relief (and 5 m) | | how far one must come down from it to go up to anything higher |
| `pass` | the lowest way between two such | through it | how far the lower of the two stands over it |
| `spring`, `mouth`, `meeting` | where a river begins; where it comes to the sea or a lake; where one 2 m wide or more joins another | downstream | the river's width |
| `fall` | 1.5 m or more | downstream | how far it drops |
| `ford` | water under 0.75 m, slow, between low banks, on a river 3 m wide or more | across | the river's width |
| `beach` | gentle shore that goes on for 40 m or more | over the water | half its length |
| `cove`, `headland` | where the land holds the water, and where the water holds the land | over the water | the reach at which it is one |
| `clearing` | open ground with a wood round it | | metres from its middle to the trees |
| `view` | the most ground seen, one to a part of the land | the way most of it lies | how far off that is |
| `lake` | over 300 m² | | the radius of a round one as large |
| `crossing` | a way over water | along the way | bank to bank |

A mark is a place, not a promise of a path: ask `reach` whether a body gets there.

## What stops a body: `collidersIn`

`collidersIn(land, rect | { px, pz }): Collider[]`. By a box, all that comes into it. By a plot (`PLOT` = 64 m a side, plot `(0, 0)` with its
least corner at the origin), what has its foot there: plots taken one by one, as a body goes, give everything exactly once.

The shapes and words are Flexitect's, so one list and one physics world take both:

```ts
type Collider =
  ( { shape: 'box', at, size, yaw }          // at: the middle of its BASE
  | { shape: 'cylinder', at, radius, height } // at: the middle of its base
  | { shape: 'prism', outline, y, thick } )   // a level slab, its TOP at y; outline [[ring]]
  & { role, of, storey: 0 }
```

| `role` | What | A walker's controller | A physics engine |
|---|---|---|---|
| `post` | trunks, great cacti | keeps out | static |
| `prop` | rocks, taller stones, stumps, logs | keeps out, or stands on (`floorAt` knows) | static |
| `rail` | lengths of hedge, stones of a field's wall | keeps out | static |
| `wall` | upright faces of works: terraces, quays, pits | keeps out | static |
| `floor` | what is stood on and gone under: the slab of an arch; the floor of a yard, a pool or a pit that has upright sides | leaves alone: asks `floorAt` | static |

- `of` is the id of the thing (`trees.3.-2.17`) or of the work. `thingOf(land, of)` says what it is and where. To fell it:
  `land = withGone(land, [...land.model.gone, { layer: t.layer, at: [t.at[0], t.at[2]] }]).land`, and its collider goes with it.
- **Every solid stands upright**, though a rock lies with the slope it is on. A trunk that leans is put where it is at the height of a chest. A broad
  rock on a slope is told in strips across the slope, no more than 0.3 m one over the next. `floorAt` stands a body on the slope itself.
- **Every prism is convex and without holes**: a hull does for it. `boxed(collider)` gives the least upright box round one, for an engine
  that knows only boxes and cylinders.
- Stones lower than a step (0.35 m), small plants, crowns and leaves stop nothing and are not here. A bush is gone through.
- The ground itself is not here: next heading.

`keepOut(land, [x, y, z], radius, height): [x, z]` is what a game without a physics engine needs of them: where a standing body comes to be when what it is in
has pushed it out, the way it had along a wall kept. `y` is its feet; what is no higher over them than a step, or over its head, lets it be.

```ts
// a walker, whole: no engine
const [x, z] = keepOut(land, [body.x + vx * dt, body.y, body.z + vz * dt], 0.3, 1.8);
const y = floorAt(land, x, z, body.y);
if (y - body.y <= 0.35) (body.x = x), (body.z = z), (body.y = Math.max(y, body.y - 9 * dt));
```

## The ground for a physics engine

`heightfield(land, tile)` gives `n` (65) by `n` heights, `step` metres apart, from the corner `at`: row by row along z, each row along x.
Tiles of level 0 are the ground that is walked and the ground that is drawn.

**Every square is cut from `(i + 1, j)` to `(i, j + 1)`.** On a slope the other diagonal puts a wheel some centimetres into what is seen, or over it.

```ts
const h = heightfield(land, { level: 0, i, j }), y = h.heights[row * h.n + column]; // at x = h.at[0] + column * h.step, z = h.at[1] + row * h.step
```

What takes its numbers column by column, wants its own up, or cuts its squares the other way has to be told so by the game.

A heightfield has no holes and no upright step. Where `h.cut` is true a pit is open or a wall stands in the tile: the points inside lie at the floor, and
`collidersIn` has the faces and the floors. Exact, and simplest for such a tile: its triangles,

```ts
const m = groundMesh(land, tile, { skirt: 0 }); // the holes and the upright edges as they are drawn
```

## What is underfoot

`floorAt(land, x, z, from?, now?): number`, metres. The highest of the ground, what bears a body and (with `now`) ice that bears, that is no more than a step
(`STEP`, 0.35 m) over `from`. `from` is the height the asker's feet are at. If the ground itself is higher than that it is the ground all the same: a wall to whoever stands
below. Without `from`, the highest there is: for putting something down out of the sky.

`footing(land, x, z, from?, now?)` says what that floor is:

| Field | What it is |
|---|---|
| `y` | as `floorAt` |
| `on` | `ground`, `glacier`, `frozen` (ice on water), or the id of the rock or log |
| `surface` | an id of `SURFACES`: what it is of. `snow` where more than 4 cm lies |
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
const w = waterAt(land, x, z, n), feet = floorAt(land, x, z, body.y, n), deep = w ? w.level - feet : 0;
if (w && deep > 0.55 * tall) swim(w.level, w.flow);          // about the breast: 1 m for 1.8 m
else if (w && deep > 0.02) wade(deep);                        // `footing(…).pace` slows it
```

A wave stands over `level`: `waveHeight` (see the sky's module) is the height the shader draws, for a boat or a swimmer's head.

## Edges to climb: `ledgesIn`

`ledgesIn(land, rect): Ledge[]`: the edges of rocks' level tops and of walls of works that stand 0.4 to 3.4 m over what is before them. `a` and `b` are its ends along the top, `inward` the level unit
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

`routeFor(land, from, to, { width, grade, surface, span, over, id })` finds the way somebody would have made: along the slope rather than up it, on what ways there are, over
water where it is narrow and square to it, never through a yard (its ends may lie at the edge of one). It gives `{ line, long, steepest, works }`, or null where there is no way. `steepest` is what the land made of it: half as much again as `grade`, and the works are let be steeper too rather than dig. `works` are of kind `way`; `withWorks` evens them, and says in `laid[i].crossings` (and `derive` in
`crossings`) where it left a gap for a bridge. `span` (40 m) is the widest water it goes over (a crossing's own `span` has the banks in it, and is longer), `over: 'ford'` goes through.

`reach(land, from, { climb, wade })` floods the land's raster (2 to 4 m between points) from a place: `has(x, z)`, `share` of all the ground one could stand on, `area`, and the `mask`. A slope over `climb` (40 degrees),
water over `wade` (0.9 m; fast water counts for deeper) and cliffs stop it. Rocks, trunks and hedges are gone round and not looked at. Bridges are taken to stand wherever a way
left a gap for one.

## With a structure of Flexitect

Neither library knows the other: a structure's `GameData` is plain data that fits `worksFor`, and its colliders are of the same kind as these.

```ts
const house = derive(structure);                                  // Flexitect's: bounds, colliders, walk, ground, pits
const { min, max } = house.bounds, mid = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
const site = sitesFor(land, { width: max[0] - min[0] + 1, depth: max[2] - min[2] + 1 })[0];

// a site is told by its middle, and a house need not stand about its own origin
const c = Math.cos(site.turn), s = Math.sin(site.turn);
const at = [site.at[0] - mid[0] * c - mid[1] * s, site.at[1], site.at[2] + mid[0] * s - mid[1] * c];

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
const underfoot = (x, z, from = Infinity) => {
  for (const h of houses) {
    const y = groundAt(h.walk, x, z, from);                        // Flexitect's
    if (y !== null && y < from + HEAD) return y;
  }
  return floorAt(land, x, z, from, n);                             // Flexenv's
};
```

(The two libraries both have a `groundAt` and a `derive`: import one of them by another name.)

**Colliders**: `[...collidersIn(land, rect), ...placed.colliders]`. The upright sides of a cellar are the land's (`role: 'wall'`, `of: 'house/cellar'`), for the structure tells none; its floors and steps are the structure's. The land **draws** neither side nor floor of a pit, though both are solid: whatever stands in it shows its own, and a bare one shows the sky through it.
`storey` is 0 for all that is the land's.

**A bridge** belongs at each of `derive(land).crossings`: as long as `span`, its deck at `at[1]`, turned by `turn`, over water at `level`.

## With a body of Flexoid

Flexoid asks a `Terrain` of the game. It wants boxes and cylinders, and vectors of three.js:

```ts
const V = (p) => new Vector3(...p), stops = new Set(['wall', 'lintel', 'rail', 'post', 'prop']);

/** Of what lies within `far` metres: made again when the body has gone half as far, and not every frame. */
function terrainAbout(x, z, far) {
  const box = [x - far, z - far, x + far, z + far];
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
| `time`, seconds | waves and gusts are the same on every machine with the same `time` and `run` | |

Worlds are asked for by the same word in all three: `plan({ world: 'norse' })` here, `world: 'norse'` of Flexitect and of Flexoid. The words are in `src/catalogue/worlds.ts`.

## What is shared and must not be written in

Results that are kept are given to everybody who asks again. Copy before you change or send away:

- `rockOf(form, variant)` and `plantOf(species, variant)`: what a thing takes up, at scale 1, in its own frame: `size`, `solids`, and of a rock `tops` (level places to stand, true to about 0.15 m). Of what floats (`iceberg`, `floe`) y = 0 is the line of the water.
- `strew(land, layer, px, pz)` and every collider of `collidersIn`.
- `surfaceMaps(id, …)`: pictures of a surface. Beside `color` and `detail`, `metres` is how much ground the picture covers and `deep` the metres between the lowest and the highest place in it, which 0 and 255 in the fourth number of `color` stand for: multiply by it for relief, parallax or displacement.
- A land: `height` and the rest are shared by every land that differs in its works alone.

## What it costs

Measured on one core of a server that had other work, in Node, once warm. The first question about a stretch of country strews it.

| | |
|---|---|
| `shape` | some 5 s for 2 km |
| `derive` | 0.1 to 0.2 s for 2 km the first time, 15 to 45 ms after a work is laid. The very first in a process 0.5 to 1.7 s, while the code warms and the plants by the spawn are grown: do it behind the loading screen |
| `floorAt` | under 1 µs. A run of 1.8 km into country nobody had asked about came to 20 µs a step in the mean, all of it in the frames that strew a new plot |
| `keepOut` | about as much |
| `footing` | 5 to 10 µs: once a step, not once a frame |
| `rayThings` over 50 m, `rayGround` over 200 m | about 10 µs, 5 to 65 µs |
| `collidersIn`, a plot | 15 to 45 ms the first time: ask for the plots ahead of a body in a quiet moment. Nothing after, and 0.3 ms on the land a new work makes, where nothing near was changed |
| `routeFor` | 0.05 to 0.5 s; `sitesFor` 0.03 to 0.2 s; `reach` 20 to 40 ms: not in a frame |
| `heightfield` | 4 ms a tile |
