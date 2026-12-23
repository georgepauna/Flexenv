# Flexenv

Rules that make places. A project asks for a fjord, a caravan oasis, an atoll or a dead crater field, loosely or exactly,
and gets an environment a game can use: ground to walk on, rivers, lakes and seas, trees, grass, rocks, snow and ice, a sky,
weather, and the plain data a game needs to put characters and buildings there. No art assets: everything is made by code.

- **40 kinds of place**: hills, valleys, fjords, mountain ranges, glaciers, ice fields, canyons, mesas, dunes, deltas, coasts, islands, atolls, reefs, open ocean, jungle, savanna, marsh, volcanoes, craters …
- **25 worlds**, from `stoneage` to `scifi`: which country, plants, rock, weather and fields belong to a time and a people.
- **6 looks** of the same land: `real`, `natural`, `painted`, `ink`, `toon`, `lowpoly`. Changing the look moves no tree and no stone.
- **5 qualities**: `phone`, `low`, `medium`, `high`, `ultra`. How a thing is drawn and how much a machine is asked to do are two questions.
- **129 plants, 22 rocks, 75 surfaces, 22 weathers, 7 skies**, any hour of any day of the year. All of them: [docs/CATALOGUE.md](docs/CATALOGUE.md).

It stands beside [Flexoid](https://github.com/georgepauna/Flexoid) (people) and Flexitect (structures). None of the three
imports another; they agree on metres, axes, collider shapes and the names of worlds.

> **Early.** This is a first version for other projects to try. The rules that make land and plants are still being
> improved, so the same request will give a somewhat different place after an update. What is known to be weak is in
> [docs/STATUS.md](docs/STATUS.md).

## Into a project

```bash
npm install github:georgepauna/Flexenv#claude/friendly-volta-f3gcoh three
```

The package is TypeScript source: use it with a bundler that takes TypeScript from `node_modules` (Vite does). `three`
(0.187 or later) is needed for `flexenv/three` alone.

## A place on the screen

```ts
import * as THREE from 'three';
import { plan, shape } from 'flexenv';
import { View } from 'flexenv/three';

const { model } = plan({ place: 'fjord', world: 'norse', seed: 7 });    // a few kB of JSON: keep this
const land = shape(model);                                               // the land itself: some seconds
const view = new View(land, {
  look: 'natural', quality: 'medium', state: { hour: 9, weather: 'fair' },
  worker: () => new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' }),
});
scene.add(view.object);
renderer.shadowMap.enabled = true;

// each frame
view.update(renderer, scene, camera, dt);
view.render(renderer, scene, camera);     // in place of renderer.render, for the look's own finish
```

`env.worker.ts` is one line, and keeps the making of ground and plants off the page's own thread:

```ts
import 'flexenv/worker';
```

A camera without perspective does as well, for a game seen from above. While it runs: `view.set({ hour: 21, weather: 'storm' })`, `view.setLook('toon')`, `view.setQuality('low')`. `view.dress(object)`
stands a game's own things in the same light, air and look. `await view.settle(renderer, scene, camera)` makes all that is in
sight, for a loading screen. With `wander: true` weather and hours go by themselves.

## Walking in it

No engine is needed for this part: it runs in a page, in a worker and on a server, the same to the last digit.

```ts
import { collidersIn, derive, floorAt, keepOut, waterAt } from 'flexenv';

const game = derive(land);                                                // spawn, summits, beaches, fords, fields …
const spawn = game.marks.find((m) => m.kind === 'spawn')!;
const [x, z] = keepOut(land, [body.x + vx * dt, body.y, body.z + vz * dt], 0.3, 1.8);  // out of trunks and rocks
const y = floorAt(land, x, z, body.y);                                    // the ground, or the rock one stands on
const water = waterAt(land, x, z);                                        // null, or its level, depth and current
const solids = collidersIn(land, [x - 30, z - 30, x + 30, z + 30]);       // boxes, cylinders and slabs, for a physics engine
```

Art of your own (a scanned rock face, a sculpted oak) goes in with `bringOwn`, and the rules place it.

All of it, field by field, with how a building of Flexitect and a body of Flexoid stand on it: [docs/CONTRACT.md](docs/CONTRACT.md).

## Asking

Whatever is left out is drawn from the seed and from what the world and the place allow.

```ts
plan({
  place: 'island', world: 'southseas', seed: 12, size: 1024,
  climate: { warmth: 26 },
  constraints: [{ place: 'peak', at: [80, -40], height: 120 }],          // kept, or refused with the reason
  works: [{ id: 'yard', kind: 'level', outline: [[-10, 20], [10, 20], [10, 40], [-10, 40]], skirt: 4 }],
});
```

Rivers and lakes are found by the rules, or said: `waters: { said: [{ line: [[-600, 40], [0, 0], [600, 90]], width: 14 }], held: [{ at: [200, -150], radius: 60 }] }`.

A request that cannot be met throws a `PlanError` that lists every conflict. `works` (level ground, pits, roads, canals,
clearings, things put somewhere) lie over the land and can be changed while a game runs: `withWorks(land, works)` gives the new land and
what to draw again, which `view.change(...)` takes.

## For whoever changes the library

`npm ci`, `npm run typecheck`, `npm test`, `npm run sheet -- lookshills` (a contact sheet into `sheets/`), `npm run maps -- hills,fjord 1,2,3`
(lands from above). How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); how to work on it: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md); why it is as it is: [docs/PLAN.md](docs/PLAN.md); what is
wanted next: [docs/WANTED.md](docs/WANTED.md).
