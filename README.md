# Flexenv

Rules that make places. A project asks for a fjord, a caravan oasis, an atoll or a dead crater field, loosely or exactly,
and gets an environment a game can use: ground to walk on, rivers, lakes and seas, trees, grass, rocks, snow and ice, a sky,
weather, and the plain data a game needs to put characters and buildings there. No art assets: everything is made by code.

- **40 kinds of place**: hills, valleys, fjords, mountain ranges, glaciers, ice fields, canyons, mesas, dunes, deltas, coasts, islands, atolls, reefs, open ocean, jungle, savanna, marsh, volcanoes, craters …
- **25 worlds**, from `stoneage` to `scifi`: which country, plants, rock, weather and fields belong to a time and a people.
- **7 looks** of the same land: `real`, `natural`, `painted`, `ink`, `toon`, `lowpoly`, `faceted`. Changing the look moves no tree and no stone.
- **5 qualities**: `phone`, `low`, `medium`, `high`, `ultra`. How a thing is drawn and how much a machine is asked to do are two questions.
- **129 plants, 23 rocks, 75 surfaces, 22 weathers, 7 skies**, any hour of any day of the year. All of them: [docs/CATALOGUE.md](docs/CATALOGUE.md).
- **Ore** to be seen in the rocks and won from them: copper, tin, iron and flint, each where its stone is.

**[Walk about in it](https://georgepauna.github.io/Flexenv/)**: the preview page, in a browser on a computer or a phone. It takes some seconds to make a place, up to half a minute for a great one.

It stands beside [Flexoid](https://github.com/georgepauna/Flexoid) (people) and Flexitect (structures). None of the three
imports another; they agree on metres, axes, collider shapes and the names of worlds.

> **Early.** This is a first version for other projects to try. The rules that make land and plants are still being
> improved, so the same request will give a somewhat different place after an update. What is known to be weak is in
> [docs/STATUS.md](docs/STATUS.md).

## Into a project

```bash
npm install github:georgepauna/Flexenv#main three
```

The package is TypeScript source: Vite, Vitest and esbuild take it as it is. `three` (0.187 or later) is needed for `flexenv/three` alone.

- **Vite**: put `optimizeDeps: { include: ['flexenv/worker'] }` into its configuration, or `vite` finds the worker late, and the first page loads twice.
- **TypeScript** looks at this source with your project's flags. It is sound under `strict` and all that Vite's own template turns on; turn off `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes` and `noPropertyAccessFromIndexSignature`. With three.js you want `@types/three` too.
- **A server**: `npx tsx server.ts`, or a bundle (`vite build --ssr server.ts`). Node by itself takes no TypeScript out of `node_modules`.

## A place on the screen

```ts
import * as THREE from 'three';
import { derive, floorAt, plan, shape } from 'flexenv';
import { View } from 'flexenv/three';

const scene = new THREE.Scene(), renderer = new THREE.WebGLRenderer();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 40000);   // let it see to the skyline
const { model } = plan({ place: 'fjord', world: 'norse', seed: 7 });                    // some kB of JSON: keep this
const land = shape(model);                                                              // the land itself: some seconds
const view = new View(land, {
  look: 'natural', quality: 'medium', state: { hour: 9, weather: 'fair' },
  worker: () => new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' }),
});
scene.add(view.object);
renderer.shadowMap.enabled = true;
const [x, , z] = derive(land).marks.find((m) => m.kind === 'spawn')!.at;                // a good place to begin
camera.position.set(x, floorAt(land, x, z) + 1.7, z);

// each frame, `dt` in seconds
view.update(renderer, scene, camera, dt);
view.render(renderer, scene, camera);     // in place of renderer.render, for the look's own finish
```

`env.worker.ts` is one line, and keeps the making of ground and plants off the page's own thread:

```ts
import 'flexenv/worker';
```

`shape` holds up the page while it runs; [a second worker of your own](docs/CONTRACT.md#the-way-of-it) takes that away too.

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
const y = floorAt(land, x, z, body.y);                                    // the ground, or the rock one stands on: up a cliff as well, if you let it
const water = waterAt(land, x, z);                                        // null, or its level, depth and current
const solids = collidersIn(land, [x - 30, z - 30, x + 30, z + 30]);       // boxes, cylinders and slabs, for a physics engine
```

A whole walker, a way round trees and hedges for those the game walks (`pathFor`), swimming, footsteps, sight, roads and building sites, field by field, and how a building of Flexitect and a body of Flexoid stand on
the land: [docs/CONTRACT.md](docs/CONTRACT.md). Art of your own (a scanned rock face, a sculpted oak) goes in with `bringOwn`, and the rules place it.

Others who play in the same place need `land.model` and, for the hour and the weather, `view.state`: both are plain JSON, and give the same on every machine.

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

A request that cannot be met throws a `PlanError` that lists every conflict. How far each number of a place goes at a size, for a panel of your own, is `endsOf('fjord', 'walls', 1024)`. What there is to ask for is told field by field in [`Request`](src/request.ts),
and the words for it (places and what each can be told, worlds, plants, surfaces, weathers) are in [docs/CATALOGUE.md](docs/CATALOGUE.md).

`works` (level ground, pits, roads, canals, clearings, things put somewhere: [all of them](docs/CONTRACT.md#what-is-built-works)) lie over the land and can be changed
while a game runs. `withWorks` is given **all** of them, those that were there too:

```ts
const change = withWorks(land, [...land.model.works, { id: 'pond', kind: 'pool', outline: [[0, 0], [12, 0], [12, 9], [0, 9]], depth: 1.5, edge: 2 }]);
land = change.land;                       // the ground, the water and what stands there, as they are now: ask this one from here on
view.change(change);                      // only what was touched is drawn anew
```

## For whoever changes the library

`npm ci`, `npm run check` (types and tests), `npm test`, `npm run sheet -- lookshills` (a contact sheet into `sheets/`), `npm run maps -- hills,fjord 1,2,3`
(lands from above). `npm run dev` and `http://localhost:5200/preview.html` is a page to walk about in any place, change it, build on it and copy its request as code; `npm run build:preview` makes files of it. How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); how to work on it: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md); why it is as it is: [docs/PLAN.md](docs/PLAN.md); what is
wanted next: [docs/WANTED.md](docs/WANTED.md).
