# How it is built

Where things are, what may import what, and how a frame comes about. Why it is so is in [PLAN.md](PLAN.md); how to work on it is in [DEVELOPMENT.md](DEVELOPMENT.md).

## Who knows whom

```
model, maths, rng, noise, geom          everybody reads these; they read nobody
        │
catalogue ── look ── surface ── flora ── rocks      registries: data, and what makes one of a thing
        │
plan ──▶ land ◀── fields                what is there: rasters, rivers, works, cover
          │  ╲
          │   scatter                   what stands where
          │    │
         sky   │                        what the hour and the weather make of it
          │    │
         mesh ─┴─ game                  buffers for whoever draws; answers for whoever plays
          │
         make, worker                   the slow half of drawing as jobs, on any thread
          │
         three                          a view for three.js; the only folder that imports it
```

Nothing above the last line knows an engine, reads a clock or uses inexact arithmetic (`tests/exact.test.ts` reads the sources).

## Folders

| Folder | Holds | Begin with |
|---|---|---|
| `src/` | the model (`model.ts`), the request (`request.ts`), `plan.ts`, exact arithmetic (`maths.ts`), chance (`rng.ts`), noise, outlines (`geom.ts`), jobs (`make.ts`), the worker's entry | `model.ts` |
| `src/planning/` | is a request sound (`check.ts`), what is pinned to the map (`pins.ts`), what a world brings of its own | `check.ts` |
| `src/catalogue/` | worlds, kinds of country (`biomes.ts`), kinds of place (`places/`, a file to each sort of country) | `places/kit.ts` |
| `src/land/` | a model made into land, and all that is asked of it | `index.ts` |
| `src/fields/` | kept land: blocks, parcels, crops, hedges and the gates in them | `index.ts` |
| `src/scatter/` | what grows and lies where, plot by plot of 64 m | `lie.ts`, `rules.ts` |
| `src/surface/` | pictures of ground, rock, bark and leaves, drawn by rule in four manners | `sheet.ts`, `ids.ts` |
| `src/flora/` | plants: `trees/`, `low/` (shrubs, palms, ferns, cacti), `ground/` (grass, flowers, reeds, crops) | `types.ts` |
| `src/rocks/` | rocks: forms, how they are cut, their solids | `forms.ts` |
| `src/look/` | the seven looks as sliders | `index.ts` |
| `src/sky/` | hour, day, weather, waves, snow and puddles, as numbers | `types.ts` |
| `src/mesh/` | ground, water and the country past the edge as buffers | `types.ts` |
| `src/facet/` | the same, the sky, clouds, plants and rocks as meshes of loose triangles, and the cloth of small triangles that is laid over them all: for the look `faceted` | `ground.ts` |
| `src/game/` | colliders, footing, rays, marks, sites, ways, reach, paths | `types.ts` |
| `src/three/` | the view | `index.ts`, `types.ts` |
| `demo/` | the preview page (`preview/`) and the contact sheets (`sheet.ts`) | |
| `scripts/sheets/` | what is on each contact sheet | `index.cjs` |

## A land comes about (`src/land/index.ts`)

1. `beyond.ts` raises and wears the country round the place first, on a coarse raster four times as wide.
2. `raise.ts` raises the bones of the place (ranges, peaks, coasts, hollows), and `dunes.ts` its sand.
3. `wear.ts` wears them: streams cut, slopes slide, valleys fill. `flow.ts` says each round where the water goes. `ice.ts` digs what glaciers dug and lays those that are left.
4. `lift` in `wear.ts` draws worn mountains up again to the height that was asked for. Mesas and buttes are laid after the wear, or it would round them.
5. `rock.ts` cuts faces: `carve` puts the great ribs and walls into the raster, `rockAt` the ledges and cracks of 1 to 30 m into every answer of `heightAt`. What stone it is decides how it breaks.
6. `rivers.ts` and `waters.ts` find rivers and lakes and give each its level; `climate.ts` lays earth, damp and kinds of country.
7. `works.ts` lays what is built over all that. `withWorks` does only this step again.

`sample.ts` then answers everything: `heightAt`, `groundAt` (with works), `waterAt`, `bedAt`, `iceAt`, `normalAt`. `groundAt` is the height of the drawn triangle, not of the smooth surface under it.
Past the edge the same questions go to the coarse land of step 1; `mesh/around.ts` strews and draws that country as if it were the place, 512 m out and more, and farther off as coarse tiles with painted woods.

## What stands where (`src/scatter/`)

A plot is 64 m a side, and each of six layers (`trees`, `under`, `rocks`, `stones`, `small`, `grass`) is strewn by itself: `rules.ts` asks at each cell of a grid whether something stands there, by the country (`lie.ts`), the wet, the slope and chance that hangs on the
cell alone; `sow.ts` settles who gives way to whom. So a plot comes out the same whichever is asked for first. A thing's name (`trees.3.-2.17`) is its plot and its cell, and stays when something near it is felled.

## A frame (`src/three/`)

`View.update` settles the `State` into a `Now` (`src/sky/index.ts`), which every part reads: how light it is, how the wind blows, where the snow lies. Then each piece (`Piece` in `types.ts`) looks at the eye and asks for what it lacks:

- **ground.ts** picks tiles by distance, each ring half as fine as the one inside it, and never shows a hole: a finer tile is shown when all four of its parent are there. A vertex slides to where the next level has it before the level changes.
- **water.ts** lays sheets over the same tiles (`mesh/sheets.ts`), out to the horizon where there is a sea. Waves come from `src/sky/waves.ts` for the shader and for `waveAt` alike, so a boat floats on what is seen. `wake.ts` keeps the marks of what moves in the water.
- **plants.ts**, with `batches.ts`: three levels of shape, then pictures (`impostors.ts`) drawn from the coarsest of them. **grass.ts** fills squares round the eye.
- **sky.ts** and **clouds.ts** paint the dome, a part of it each frame. **light.ts** holds sun, moon, shadows and the shade of far hills.
- **air.ts** dresses every material: haze, snow, wet, wind, the manner a look takes light in. A game's own material gets all of it by `dress` or `View.dress`.
- **finish.ts** does the last step over the whole picture: exposure, shade in corners, lines, the brush.

Slow things are jobs (`src/make.ts`): one answer to one question about a land. `three/maker.ts` runs them in workers, or in what a frame has to spare where there are none.

## Registries and own art

New kinds are registered: `registerPlace`, `registerSpecies` with `registerGrower`, and `registerRock`. An id that is there already is refused, for a saved model must mean the same thing for ever. Surfaces, looks, worlds and countries (`SURFACE_INFO`, `LOOKS`, `WORLDS`, `BIOMES`) are plain lists.
Registering is a side effect of an import, so a file that registers is imported from `src/index.ts` and named in `sideEffects` of `package.json`.

What is there can be drawn by something else than the rules: `bringOwn` (`src/own.ts`) takes a project's textures and shapes, by surface, leaf, species and rock. It changes what is seen and nothing else. A worker does not have them, so such jobs stay on the thread that brought them (`isOwn` in `src/make.ts`).
