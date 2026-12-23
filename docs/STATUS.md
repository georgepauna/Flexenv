# Where it stands

## What there is

Everything the [README](../README.md) names exists and runs together: the places, plants, rocks and surfaces of the [catalogue](CATALOGUE.md), six looks, five
qualities, weather, seasons, snow and ice, water, game data, the view for three.js, and a page to walk about in (`demo/preview.html`).

One scene was made with [Flexoid](https://github.com/georgepauna/Flexoid) and Flexitect as `CONTRACT.md` says (a house with its yard, a barn and a shop on sites the land offered, ways between
them, people before the door): yards, floors, ways, colliders and light fit, and no library knows of another.

## What has not been tried

- **No real graphics card.** Every picture was drawn by a software renderer, so frame rates are unknown: only draws and triangles were counted (at `medium`, some 100 to 500 draws and 0.4 to 1.5 million triangles, shadows among them). The first frame compiles all shaders, which may be felt.
- Firefox, Safari, a real phone, a headset.
- Long play: pictures were looked at still, not moving.
- The two workflows in `.github/`, until they have run once. `preview.yml` publishes the page only where GitHub Pages is turned on.

## What is known to be weak

- Round crowns some way off (level 2) are boxy, and needles near the eye read as leaves. Where trees give way to the painted wood on far hills, the painted one is darker, most in autumn and winter.
- `real` is as real as rules alone get. Bark, faces of rock and leaves within some three metres of the eye show that no camera took them: art of one's own goes in there by `bringOwn`.
- A fall of several steps is drawn as several, not as one sheet.
- Without a worker (`ViewOptions.worker`) making a tile of ground takes 40 to 70 ms of a frame.
- Past the edge of a place there is country to look at, not to play in.

## What an update changes

**`RULES` is 2**: since the first version (1) the rules that decide land, water, rock and country have all changed, so every request gives another place than it did, and `shape` refuses a model saved
before (`shape(model, { anyway: true })` makes it all the same, and other than it was): plan it anew from its request.

They are not settled yet. Do not store places of things a player has built without their own coordinates and heights. The names of functions and fields in [CONTRACT.md](CONTRACT.md) are meant to stay.
