# To draw a place in this look

**A game chooses the look by its name and changes nothing else.** The library's view (`native/vulkan/flexenv_view.h`) draws all of it: ground, water, plants, rocks, sky, clouds, falls, rain and snow, and their shadows. The functions of `flexenv.h` that have `facet` in their names are what the view itself is made with: a game need not call one of them.

The name stands in two places, where `real` stands today:

```cpp
#include "flexenv_view.h"

const std::string look = "faceted";   // or "real", "natural"; left empty, the place's own

const std::string model = flexenv::planned({.place = "hills", .seed = 1})->model;
const flex::Look finishing = flexenv::View::finish(model, look);          // 1: what the finish is told
flexenv::ViewOptions options;
options.look = look;                                                      // 2: what the view draws
flexenv::View land(gpu, stage, target, model, options);
flexenv::State now = *flexenv::stateAt(land.place(), {.hour = 17, .weather = "fair"});
frame.look = &finishing;

// each frame, in this order, as in every look
now = *flexenv::later(land.place(), now, dt, {});
land.light(frame, now);
gpu.begin(slot);
stage.begin(cmd, frame);
land.prepare(cmd);
for (int k = 0; k < stage.maps(); k++) if (stage.due(k)) stage.shadeBegin(cmd, k), land.shade(cmd, k), stage.shadeEnd(cmd, k);
// the pass begins; then
land.draw(cmd);      // … and whatever is solid of the game's own
land.waters(cmd);    // … and what of it is seen through
land.falls(cmd);     // rain, snow and what else falls
```

`native/vulkan/test/view.cpp` is such a game and does not know of this look: the pictures below are one program, called with the one name and with the other, at four hours of a day.

```bash
npm run native -- view a.png --place hills/3 --hour 17 --weather fair --quality low --look real
npm run native -- view b.png --place hills/3 --hour 17 --weather fair --quality low --look faceted
```

![The same calls with "real" and with "faceted"](results/by-name.jpg)

What a game may notice, beside the picture:

- The light is the same: a place, an hour and a weather are as light in this look as in `real`, and of the same colour (the numbers stand under the pictures and in [REPORT.md](REPORT.md#the-light-is-that-of-the-other-looks)). Its clouds are those of the other looks.
- The finish draws no shade in corners in this look. `View::finish` tells it so; that is why the name stands there too.
- `tread` (grass that gives way) and `ViewOptions::clouds` (clouds that are marched through) do nothing in this look. Both may be called and set.
- `ViewOptions::things`, `grass` and `thick` say how far plants, rocks and grass are drawn, as in the other looks; 0 for none. Beyond `things` no woods are painted on the ground. The shards and the few blades that are the ground's own stay with `grass` at 0.
- `View::air`, which keeps the metres before a face clear of what falls, does nothing in this look yet; and where each drop is follows from the frames that were drawn, not from the moment alone.
- Seas of lava and of tar are refused, as in the other looks.
- A view keeps the look it was made with. Another look is another `View`.
- Buildings and people are drawn by whatever draws them today, with its own look: this library has no say in that.

# What the look needs from the shared files

`native/vulkan/flex` is shared with Flexitect and Flexoid and was not touched on this branch. What `faceted` would take from it, and what it does without:

| Wanted in `native/vulkan/flex` | Why | What is done instead |
|---|---|---|
| A way to leave the finish pass out where a look has no bloom, hollows, corners or lines | It is a fixed cost for every pixel, and in this look a large part of what is left of a frame | It is run |

Two wishes that stood here are gone since the triangles are cut at the pixel (26 December): shadow maps for the vertex stage, and tone without `gl_FragCoord`.

## A fault there, in every look

The validation layers of Vulkan with their check of synchronisation (`npm run native -- view a.png --place falls/1 --look real --frames 12 --run --check`) tell of `SYNC-HAZARD-READ-AFTER-WRITE` once a frame, in `real` as in `faceted`: a picture is read in a fragment shader (`vkCmdDraw`, set 0 binding 0 of that pipeline) after the change of layout at the end of the render pass that drew it, and nothing says that the one waits for the other (`prior_usage: SYNC_IMAGE_LAYOUT_TRANSITION, write_barriers: 0, command: vkCmdEndRenderPass`). It wants a dependency from that pass to what comes after it. No picture drawn here shows harm from it, in software; a card may.
