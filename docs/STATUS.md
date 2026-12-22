# Where it stands

## What there is

Everything the [README](../README.md) names exists and runs together: 40 places, 128 plants, 22 rocks, 61 surfaces, six looks, five
qualities, weather, seasons, snow and ice, water, game data, and the view for three.js.

## What has not been tried

- **No real graphics card.** Every picture was drawn by a software renderer, so frame rates are unknown: only draws and triangles were counted (at `medium`, some 100 to 500 draws and 0.4 to 1.5 million triangles, shadows among them).
- Firefox, Safari, a real phone, a headset.
- Long play: pictures were looked at still, not moving.
- A physics engine: the colliders and the grid of heights were checked by numbers against what is drawn, not run in one.

## What is known to be weak, and being worked on

- Trees near the eye: leaves are too large, too few and too yellow.
- High mountains are smooth and have no snow in summer; mesas are domes; the great fall of `falls` hardly shows.
- Lombardy poplars grow wild by every stream; loose stone is blue-grey on red rock.
- Tropical water is too dark.
- `real` and `natural` are low in contrast and near to one another.
- Past the edge of a place the ground that is walked and the ground that is drawn are up to 1.5 m apart. Keep players inside.
- Without a worker (`ViewOptions.worker`) making a tile of ground takes 40 to 70 ms of a frame.

## Tests that fail today

Five: two in `tests/catalogue.test.ts` (one unknown tag; the gum tree and the dragon tree grow in no country yet), two in `tests/cover.test.ts` and one
in `tests/scatter.test.ts` (made for land as it was before it was worn; a lily pad 4 mm too deep). None is of the ground, the water or what stops a body.

## What an update will change

The rules that make land, plants and rocks are not settled. After an update the same model or request gives another place in its details: heights, where
trees stand, what grows. When they change, `RULES` goes up and `shape` refuses a model saved before (`shape(model, { anyway: true })` makes it all the same,
and other than it was): plan it anew from its request. Do not yet store places of things a player has built without their own coordinates and heights.
The names of functions and fields in [CONTRACT.md](CONTRACT.md) are meant to stay.
