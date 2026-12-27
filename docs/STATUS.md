# Where it stands

## What there is

**Where the work stood on 27 December 2026**, and where to go on: [WANTED.md](WANTED.md#where-the-work-was-laid-down).

Everything the [README](../README.md) names exists and runs together: the places, plants, rocks and surfaces of the [catalogue](CATALOGUE.md), seven looks, five
qualities, weather, seasons, snow and ice, water, game data, the view for three.js, and a page to walk about in (`demo/preview.html`).

Five scenes were made with [Flexoid](https://github.com/georgepauna/Flexoid) and Flexitect as `CONTRACT.md` says (medieval, norse, a caravan's oasis, the south seas, another planet: houses with their yards on sites the land offered, ways between
them, people before the door): yards, floors, ways, colliders and light fit, and no library knows of another.

The core is there a second time in C++, written by hand ([NATIVE.md](NATIVE.md)). It gives every one of the 3,826 fingerprints, built by GCC and by MSVC on Windows, by Clang on Linux and by Clang for an ARM processor, and is faster than the TypeScript: four times over all, lands a little less and plants a little more. A renderer for Vulkan draws a place in the looks `real` and `natural` as the three.js view does: ground, water, the whole sky, trees, plants, grass and rocks through the seasons with their shadows, rain, snow and what else falls, and prints that stay in frost and snow; the look [`faceted`](NATIVE.md#the-look-faceted) has a renderer of its own beside it, chosen by its name ([what it lacks](NATIVE.md#the-renderer-so-far)).

## What has not been tried

- **Any graphics card but one.** What a frame costs was measured on a laptop's strong one ([BUDGETS.md](BUDGETS.md)): 6 ms at `medium` and 10 at `high` in the dearest place. A weak card, one built into a processor and a Mac's are unknown. The sheets are still drawn by a software renderer.
- Firefox, Safari, a real phone, a headset.
- The Vulkan renderer on other cards than the one above and one of a handheld ([NATIVE.md](NATIVE.md#the-renderer-so-far)).
- The look `faceted` was measured on one strong card and on one handheld ([NATIVE.md](NATIVE.md#the-look-faceted)): there at `phone` and `low` in six views and at `medium` in three, looked at in five pictures, `high` and `ultra` never. In three.js it has its own plants and rocks, but the ground, water and sky of the other looks. [Its report](looks/faceted/REPORT.md) says part by part what was seen.
- Long play: hours of it were run without a picture (walking, flying, turning, changing look and works, a lost context), and pictures were looked at still, not moving.

## What is known to be weak

**Land and water**
- Where one water comes to another there may be a step that is no fall in the list, in a few lands: most under 0.7 m, 1.5 to 3.7 m in two of those looked at (falls 8 and volcano 5, 1024 m). Water hangs up to 0.6 m at its side in as few.
- `high` of dunes, spires, karst and coast, and the walls of a valley or hills of 4 km, come out up to a third or so higher than said, for the roll and the tilt of the land come on top; hills of 512 m may be half as high.
- Where works are heaped on one another at dug water (a hole half in a ditch, a pit or a walled pool in its way) water may stand upright at an edge, in a few places of ten thousand.
- A pond at the upper end of a ditch that falls stays full where the ditch is dug away more than some 3 m from it. A smooth hollow dug within some two metres of a pond draws its water down, though a low bank stands between; a cellar or a walled yard does not.
- A hole dug by a lake or the sea may have its water in one part and be dry in the other: that water goes on 24 m under the bank and no farther.
- The waterline on ledges of rock is toothed: the ground there is triangles of 1 m.
- A tall, narrow rock in the sea is mirrored in pieces, its foot and its top without what is between (ocean 7): a mirrored ray looks for what stands in its way in steps wider than the rock. So with WebGL and with Vulkan.
- Seen from afar, the ground is pressed down along a river also where a work was laid over the river. What stands by a brook does not go down with it: from some 60 m on a tree there may hang some decimetres over the ground, past 200 m now and then two metres. It is less than before the banks were smoothed: in hills 3, of the trees over tiles of 2 m, 10 hang more than 0.6 m where 52 did.
- In `faceted` a brook that is looked at from some 40 m above comes and goes among the triangles of its banks.

**What stands on it**
- `reach` steps over a cleft that is narrower than its raster, and `pathFor` may find no way up steep, broken ground where there is one.
- Between a stone and ground too steep to climb a body may stand where `pathFor` finds no way out.
- A road laid to a door on steep ground may cut some decimetres into the edge of the level ground beside it with its bank.
- A stair that comes up out of a pit to the land's own ground may rise by 0.21 m a tread; where it is steeper `pathFor` may give null.
- Where every beginning of a land is built up all round, `spawn` may stand close against something.
- A field whose only gate a road goes through may be told with none.
- Fields beyond a river stay fields, and no bridge leads to them.

**Drawing**
- `real` is as real as rules alone get. Bark, faces of rock and leaves within some three metres of the eye show that no camera took them: art of one's own goes in there by `bringOwn`.
- Woods past `far` have slanting sides where they end, and a lone grove there is a low patch. Reeds, papyrus, corn and coral are the same in colour and thickness from one level to the next, and not in every stalk; banana, agave, yucca and aloe change plainly.
- Bushes that are bare in winter are a brown haze from 35 to 70 m on, as trees are farther off; in `toon` and `lowpoly` a solid one.
- Another look asks for all its shaders together in its first frame, which may be felt. `settle` behind a loading screen avoids it. Rain, lightning and night have theirs beforehand, but for one that the shadows by the moon want.
- `ink` has single dots on small leaves with snow on them. `real` has rows of small dark dashes on water under leaves.
- Without a worker (`ViewOptions.worker`) making a tile of ground takes 40 to 70 ms of a frame.
- Before a camera without perspective water shows no bed and mirrors nothing that stands by, and at less than some ten degrees the far end of the ground has no shadows. Two cameras drawn in turn by one view share one map of where rain splashes.
- A view stands at the origin of its scene. A game that moves the world and not the camera is not served.
- Past the edge of a place there is country to look at, not to play in.
- A rock that bears ore has more triangles than a plain one (a crag of 3,900 some 5,500 to 6,900, and 270 to 410 for 60 from afar) and batches of its own: 7 to 17 draws more where granite lies about, a few elsewhere, and up to 31 with the shadows.
- Moss grows over the ore on top of a rock as over its stone. Its veins go on from the shape of one level to that of the next, but a rock that changes to another variant from afar changes its veins too.

## What an update changes

**`RULES` is 4.** `shape` refuses a model of other rules (`shape(model, { anyway: true })` makes it all the same, and other than it was): plan it anew from its request.

| | What moved |
|---|---|
| 4 | levels of rivers and where their arms come in; volcanoes, islands, the stacks and beds before cliffs; country by world: no sage, yucca or cactus where the New World was not known, and nothing dry where it rains; the moon grey and Mars red; gates and fields, where one begins; trees out of rocks, no logs or reeds over the last trees, fewer sea stacks and heads of coral, junipers of other shapes; trunks stop a body where they are drawn, by more and other solids than one cylinder. A pit is shut by what is laid over it later. Works stand on ice as on earth; banks of canals and ponds go down to the ground, and a ditch between two waters is level with each; dug water runs out where its rim was dug lower, into pits as well; a river that would have to stand higher than the lake it leaves is not there. Field walls are dry-stone walls that stop a body, their lengths numbered anew; fewer icebergs and floes, none through another; no log or rock in the hanging roots or buttresses of a jungle's trees, so some of those are others; marks of falls on the water above the lip |
| 3 | rivers that are said, or leave the place and come in again, are whole; a held lake is as large as it is said to be; rock beside rivers, cascades, the heads of small fjords and the arms of deltas; numbers of a place may be pinned less far in a small one; one entry of `gone` fells one thing; trees are rooted on both sides of a ledge; colliders and marks go with all that |
| 2 | all rules for land, water, rock and country |

Ore in rocks (December 2026) came without new rules: no plant, no rock and no land is other than it was, and a saved model has it as soon as the library does.

They are not settled yet. Do not store places of things a player has built without their own coordinates and heights. The names of functions and fields in [CONTRACT.md](CONTRACT.md) are meant to stay.
