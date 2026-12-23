# Where it stands

## What there is

Everything the [README](../README.md) names exists and runs together: the places, plants, rocks and surfaces of the [catalogue](CATALOGUE.md), six looks, five
qualities, weather, seasons, snow and ice, water, game data, the view for three.js, and a page to walk about in (`demo/preview.html`).

Five scenes were made with [Flexoid](https://github.com/georgepauna/Flexoid) and Flexitect as `CONTRACT.md` says (medieval, norse, a caravan's oasis, the south seas, another planet: houses with their yards on sites the land offered, ways between
them, people before the door): yards, floors, ways, colliders and light fit, and no library knows of another.

## What has not been tried

- **No real graphics card.** Every picture was drawn by a software renderer, so frame rates are unknown: only draws and triangles were counted (at `medium`, some 100 to 500 draws and 0.4 to 1.5 million triangles, shadows among them).
- Firefox, Safari, a real phone, a headset.
- Long play: hours of it were run without a picture (walking, flying, turning, changing look and works, a lost context), and pictures were looked at still, not moving.

## What is known to be weak

**Land and water**
- Small steps where one water comes to another, up to 1.7 m, that are no fall in the list; water that hangs half a metre at its side in a few places.
- Steps of 1 to 4 m in steep rock at the edge of a place, where the country round it begins.
- A pit stays open under a level that is laid over it later. A pool dug on a slope can stand in the air where a later work digs its rim away.
- A volcano in a small place is up to a quarter higher than asked.

**What stands on it**
- In some places kept land has a few fields nobody can get into, and one may begin in one (valley, seed 1, 1024 m).
- Some trees stand in a boulder, and logs lie on hillsides over the tree line.
- `routeFor` finds no way from a door that lies far inside its own large yard, and there is no path-finding for a body that goes round trees and hedges: `reach` says whether one gets there, not how.
- The trunk of a sequoia or a kapok is drawn thicker than what stops a body.

**Drawing**
- `real` is as real as rules alone get. Bark, faces of rock and leaves within some three metres of the eye show that no camera took them: art of one's own goes in there by `bringOwn`.
- Lone trees far off are painted as small pointed tents. Some shrubs and flowers change plainly from one level to the next.
- A new look, the first night and the first rain compile their shaders in the frame that first shows them, which may be felt. `settle` behind a loading screen avoids it for a look.
- `real` in a storm at midnight without a moon shows a figure as a silhouette only, and on a phone less than that.
- Foam on broad rivers lies in rows; sharp white blots of sun on near water at `low`.
- Without a worker (`ViewOptions.worker`) making a tile of ground takes 40 to 70 ms of a frame.
- A view stands at the origin of its scene. A game that moves the world and not the camera is not served.
- Past the edge of a place there is country to look at, not to play in.

## What an update changes

**`RULES` is 3.** `shape` refuses a model of other rules (`shape(model, { anyway: true })` makes it all the same, and other than it was): plan it anew from its request.

| | What moved |
|---|---|
| 3 | rivers that are said, or leave the place and come in again, are whole; a held lake is as large as it is said to be; rock beside rivers, cascades, the heads of small fjords and the arms of deltas; numbers of a place may be pinned less far in a small one; one entry of `gone` fells one thing; trees are rooted on both sides of a ledge; colliders and marks go with all that |
| 2 | all rules for land, water, rock and country |

They are not settled yet. Do not store places of things a player has built without their own coordinates and heights. The names of functions and fields in [CONTRACT.md](CONTRACT.md) are meant to stay.
