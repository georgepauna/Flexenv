# Flexenv – notes for coding sessions

Rules that make places: a request becomes a model (plain data), the model becomes land, and ground, water, plants, rocks, sky and game data each come from the land. No art assets: everything is code. `README.md` is the manual; `docs/` is for whoever changes the code.

| Read | For |
|---|---|
| `docs/PLAN.md` | the design and why |
| `docs/CONTRACT.md` | what a game is given, field by field; how it meets Flexoid and Flexitect |
| `docs/CATALOGUE.md` | every place, world, plant, rock, surface, look and weather there is; written by `npm run catalogue` |
| `docs/STATUS.md` | what exists, what was not tried, known faults |
| `docs/BUDGETS.md` | what a frame may cost, and what was measured |
| `docs/NATIVE.md` | the core in C++ (`native/src`), and how the two are kept the same; the renderer for Vulkan, what of it is built and the design of the rest |

## Commands

```bash
npm ci
npm run check                  # after a change: types, the tests it can have touched, and the C++ if that is due (docs/DEVELOPMENT.md)
npm test                       # every test, everything made anew, as GitHub does; `npx vitest run tests/land.test.ts` for one file
npm run sheet -- looks         # a contact sheet into sheets/ (names in scripts/sheets/)
npm run prints                 # fingerprints of what the core makes, after a change that is meant to alter it
npm run native                 # the core in C++, held to those fingerprints
npm run native -- view a.png --place hills/3 --check   # draws a place with Vulkan (native/vulkan/test/view.cpp)
npm run shaders                # after any change to GLSL in src/three or src/sky: the same text for Vulkan (needs glslc)
npm run dev                    # http://localhost:5200/sheet.html
```

## Rules

- **Flexenv, Flexoid and Flexitect are independent.** No import in source, tests or demos. They meet by convention (`docs/CONTRACT.md`).
- **The core knows no engine.** Only `src/three/` and `demo/` import three.js.
- **Exact arithmetic in the core.** In `src/` outside `three/`: no `Math.sin cos tan exp log pow hypot atan2 cbrt random`, no `**`, no `Date`. Use `src/maths.ts`, `src/rng.ts`, `src/noise.ts`. `tests/exact.test.ts` reads the sources.
- **No exports.** The library gives a game the environment (data, meshes, a three.js view); what a game or another engine does with it is the game's own affair. No file formats, no engine by name in the core.
- **One land, any look.** `Look` never reaches `plan`'s forms, `shape`, `strew`, `plantOf`, `rockOf` or `derive`.
- **Every group of decisions has a stream of its own** (`stream(seed, name)`); per place `hash2`/`roll2` on whole cells. A new decision takes a new name.
- **A change to a rule that decides land changes every saved model's place.** Say so in `docs/STATUS.md`.
- Coordinates: metres, +Y up, sea at y = 0, north is -Z, east +X. Plan points are `[x, z]`. A turn is about +Y as three.js's `rotation.y`.
- **Look at what you make**: a sheet, opened, for anything drawn.
- Registering is a side effect of importing: a module that registers is imported from `src/core.ts` and matched by `sideEffects`.
- **`native/src` is the same core in C++, by hand, file for file** (`docs/NATIVE.md`): a change to a rule in `src/` is made in both, in one commit, and `npm run native` is run. Read `native/src/WRITING.md` before writing there. `native/vulkan/flex`, `native/src/taken` and `native/src/kept.h` are shared with Flexitect: never change them here alone.
- **GLSL in `src/three` and `src/sky` is drawn by WebGL and by Vulkan**: `npm run shaders` after a change, and look at both. Numbers a shader is told, which know no engine, are worked out in `src/paint`.
- The words of worlds (`src/catalogue/worlds.ts`) are shared with the two siblings: never rename one here alone. `tests/words.json` is the shared list; change it in all three or not at all.
- Code style: compact, a comment where the *why* is not obvious, no banners.
- No licence has been chosen; do not add one unasked.
