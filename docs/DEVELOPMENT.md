# Working on it

`npm ci`, then:

| Command | Does |
|---|---|
| `npm run typecheck` | types of everything, tests and pages too |
| `npm test` | all tests, some minutes; `npx vitest run tests/land.test.ts` for one file. With many cores it is soonest in three parts side by side, `npx vitest run --shard=1/3 --maxWorkers=7` and so on: 4 to 5 minutes with 32 threads |
| `npm run sheet -- <name> [file.png] [--scale 2]` | a contact sheet into `sheets/`, by a browser without a graphics card: seconds to minutes. A JSON file of the same shape does as well as a name |
| `npm run maps -- hills,fjord 1,2,3` | lands from above, by seed: quick, no browser |
| `npm run measure -- [places] [looks] [sizes] [moments]` | what a frame costs on this machine's graphics card, against the budgets of [BUDGETS.md](BUDGETS.md): ten minutes for all but the last, with nothing else running. `--only jungle,high` for one |
| `npm run surfaces` | pictures of surfaces and leaves |
| `npm run survey` | what `derive` finds in every place: where levels, ways and water are missing |
| `npm run catalogue` | writes `docs/CATALOGUE.md` from the registries. A test fails while it is out of date |
| `npm run dev` | the pages: `/sheet.html`, `/preview.html` |
| `npm run build:preview` | the preview page as files, into `dist-preview/`. In its console `flexenv` has the view, the land and the game data |
| `node scripts/shots-preview.cjs <folder> [walk build water phone panel gallery]` | uses that page as a person would, and keeps pictures of it. After a change to land look at `gallery`: its views are fixed places |

## How to go about a change

1. Look at the thing as it is: a sheet, opened. `scripts/sheets/` has some for every part; a cell says the request, the look, the quality, the moment and where the eye stands (`demo/sheet.ts` tells all it can hold).
2. Change the rule, not the place where it went wrong.
3. Look again: at the same sheet, and at one other place and one other look.
4. A test for what can be said in numbers: that a river nowhere runs uphill, that a mesa has a wall. Pictures are not compared by machine.

What decides land uses `src/maths.ts`, `src/rng.ts` and `src/noise.ts` alone. A new decision takes a new name for its stream (`stream(seed, 'name')`), or every seed gets another place for no reason. If a change moves ground, trees or rocks of places that exist,
`RULES` in `src/model.ts` goes up by one with the next push and `STATUS.md` says so.

## Adding something

**A kind of place.** An entry in one of `src/catalogue/places/`: its name, what it says of itself, sizes, parameters, and `bones`, which gives forms from a few numbers. `kit.ts` has the lines and outlines that do not look drawn. Try eight seeds with `npm run maps`, then stand in it.
It needs somewhere to stand and look from, somewhere to go down to, and level ground with a way to it (`npm run survey` tells).

**A kind of country.** An entry in `src/catalogue/biomes.ts`. It is chosen by warmth and rain unless `only` says it is asked for or made by water. `gather` is how much its trees stand in groves, `shade` what lies under them, `bank` which country its rivers' banks are.

**A plant.** An entry in the `species.ts` of its folder, of a form that exists: its sizes come first and are the same in every look. The numbers after them are the grower's own; those of trees are explained by `PLAIN` in `src/flora/trees/grow.ts`. `close` says how much one that grew in a wood differs
from one that stood alone: variants 1 and 4 are of a wood (`grewClose`). A new form is a grower (`registerGrower`): `plant` for its size and what stops a body, `mesh` for its shape. Then put it into a country's lists, or nothing will grow.

**A rock.** A form in `src/rocks/forms.ts`: how it is cut, and the upright solids that stop a body, which must be convex and hold what is seen (`tests/rocks.test.ts`).

**A surface.** An entry in `src/surface/ids.ts` with what a foot finds on it, and a recipe in `earth.ts`, `rock.ts` or `thing.ts`. It is drawn in all four manners from the one recipe; `painted.ts` and `drawn.ts` say how. It must repeat without a seam. Loose stone has the colours of the rock it broke from (`looseOf`).

**A look.** A row of sliders in `src/look/index.ts`. If a look needs something no slider says, it is a new slider with a value for all six.

**Weather.** A row in `src/sky/weather.ts`.

## Shaders

They are strings put into three.js's own at `#include` lines (`before(…)` throws if the line is not there), so that shadows, instancing and tone mapping go on working. `dress` in `src/three/air.ts` is the one that every material goes through. What a shader works out that a game must know as well (waves, snow, puddles, gusts) is written once in
`src/sky/` and told to the shader as numbers; a test holds the two together. Two materials that put in different code need different keys.

What a frame may cost is in [BUDGETS.md](BUDGETS.md). A new mesh that is not see-through takes its place in the order of `DRAWN` (`src/three/batches.ts`), or it is painted under what hides it.

After a change to a shader draw at least `lookshills` and one sheet of what was changed, in `phone` and `high` too: they compile different code.

## Tests

`tests/support/` has a land made by hand (`madeLand`), so a test of water or works need not find a river first, and a graphics card that draws nothing (`gl.ts`), so that a whole `View` runs in Node and what it holds can be counted. `tests/docs.test.ts` compiles and runs the code in README and CONTRACT. `tests/words.json` is the list of worlds, ages, cultures and genres shared with Flexoid and Flexitect, letter for letter the same file in each (`git hash-object tests/words.json` tells): a word is changed in all three or in none. Do not make a test measure seconds: other programs run on the machine too (`tests/game.test.ts` shows a way to compare with a yardstick).
