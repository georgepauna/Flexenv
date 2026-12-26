# Working on it

`npm ci`, then:

| Command | Does |
|---|---|
| `npm run typecheck` | types of everything, tests and pages too |
| `npm run check` | what to run after a change: the types, the tests that read anything which is other than when they last passed, and the core in C++ likewise ([below](#what-is-tested-after-a-change)). `-- --list` says what is due, `-- land scatter` keeps to files of these names, `-- --all` leaves nothing out |
| `npm test` | all tests, everything made anew, as GitHub does it at every push: two minutes with nothing else running; `npx vitest run tests/land.test.ts` for one file. On Windows `tests/fullspeed.ts` keeps them off the slow cores |
| `npm run sheet -- <name> [file.png] [--scale 2]` | a contact sheet into `sheets/`, by a browser without a graphics card: seconds to minutes. A JSON file of the same shape does as well as a name |
| `npm run maps -- hills,fjord 1,2,3` | lands from above, by seed: quick, no browser |
| `npm run measure -- [places] [looks] [sizes] [moments]` | what a frame costs on this machine's graphics card, against the budgets of [BUDGETS.md](BUDGETS.md): ten minutes for all but the last, with nothing else running. `--only jungle,high` for one |
| `npm run surfaces` | pictures of surfaces and leaves |
| `npm run survey` | what `derive` finds in every place: where levels, ways and water are missing |
| `npm run catalogue` | writes `docs/CATALOGUE.md` from the registries. A test fails while it is out of date |
| `npm run prints` | writes `tests/prints.json`, the [fingerprints](#fingerprints) of what the core makes, and says of how many kinds it is other than before: a minute |
| `npm run native` | builds the core in C++ and holds it to those fingerprints ([NATIVE.md](NATIVE.md#the-core)): one to two minutes the first time, for the compiler, and then five to ten seconds and what it takes to compile what is new. On Windows it builds with the Ninja that comes with Visual Studio's tools, if it is there and `CMAKE_GENERATOR` and `CXX` say nothing else |
| `npm run dev` | the pages: `/sheet.html`, `/preview.html` |
| `npm run build:preview` | the preview page as files, into `dist-preview/`. In its console `flexenv` has the view, the land and the game data |
| `node scripts/shots-preview.cjs <folder> [walk build water phone panel gallery]` | uses that page as a person would, and keeps pictures of it. After a change to land look at `gallery`: its views are fixed places |

## What is tested after a change

`npm run check` leaves out no test that could give another answer than it gave, and tests nothing twice. Two things are kept for that, both in `node_modules/.cache/flexenv`, which may be thrown away at any time:

- **Which test passed with what.** A test reads its own text, that of all it imports, directly or not, and the files whose paths are written in it. While all of them are letter for letter what they were when it last passed, it is not run again. So where `check` says that all is well, all tests have passed as things stand. A test that asks the disk for more than that (a folder, another program) says for what in a line of its own, `// reads: ../docs`, or it is run every time. What is written over while it is tested is due again.
- **Lands.** Making lands is half of all the tests do. `shape` takes one from the disk if it was made before from the same model by the same rules, that is, with every file under `src/land/index.ts` as it was. The second time a file of tests asks for the same land it is made, so that two makings held to each other are two (`tests/support/kept.ts`).

| Changed | Due | Takes |
|---|---|---|
| nothing | the links | 1 s |
| a document | the documents, the links | 3 s |
| the core in C++, one file | `npm run native` | 8 s |
| `src/three/` | nine files of tests | 20 s |
| `src/game/` | most files, with the lands as they are | 1 min |
| `src/scatter/` | the same, and the C++ | 1½ min |
| `src/land/` | the same, with every land made anew | 1½ min |
| `npm test`, for comparison | all, everything made anew | 2 min |

(On 32 threads with little else to do.) Two long runs side by side can take eight times as long as one, and tests run out of their time that have no fault: `check` waits up to ten minutes until the processor has room for it, and says so; with `-- --now` it does not. `npm test` waits for nobody. A file of tests should not take much longer than the others, for the longest of them is what one waits for: part it, with what its parts share in `tests/support/`.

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

## Fingerprints

`tests/prints.json` has a print of what the core makes, sixteen digits that are the same only where every number is, to the last bit. The three `tests/prints*.test.ts` make it all again and name what is other. A change that is not meant to alter anything alters no print. After one that is meant to, `npm run prints` writes them anew, and what it says of how much is other goes into the commit.

They are also what the core in C++ is held to: `npm run native` builds it and asks it for every case, and `native/port.py` asks for one kind of them ([NATIVE.md](NATIVE.md#the-core)). So after a change that alters prints, `native/src` is changed too, in the same commit. Whoever writes one in yet another language needs that file and this rule:

- **The file.** `lands`: how each is made, by name: `plan(request).model`, with `cell` for `grid.cell` and `beyond` for `beyond` where they are given, then `shape`. `cases`: `of`, the kind of question; `ask`; `land`, if it is asked of one; and `gives`, one print or one for each field. `MAKES` in `tests/support/prints.ts` says what answers each kind, the lowest first: where several are other, look at the first.
- **The print** is two numbers of 32 bits, `a` from `811c9dc5` and `b` from `9e3779b9`, written one after the other as eight hexadecimal digits each. Whatever comes is eaten as whole numbers `n` of 32 bits: `a = (a ^ n) * 01000193`, `a ^= a >>> 15`; `b = (b ^ n) * 85ebca6b`, `b ^= b >>> 13`.
- **A number** is its 64 bits, the low half first; -0 is 0, and what is no number is `7ff80000 00000000`. **Yes and no** are 1 and 2, **null** is 0. **Text** is its length and its units of UTF-16.
- **A list** is its length and then what is in it. One of `Float32Array` gives the 32 bits of each (-0 as 0, no number as `7fc00000`), one of `Float64Array` numbers as above, one of whole numbers each as 32 bits, those under 0 with their sign.
- **An object** is how many fields it has, and then each: its name as text, and what it holds, in the order of the names' UTF-16 units. A field that is undefined is not there.
