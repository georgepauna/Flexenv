# What the look needs from the shared files

`native/vulkan/flex` is shared with Flexitect and Flexoid and was not touched on this branch. What `faceted` would take from it, and what it does without:

| Wanted in `native/vulkan/flex` | Why | What is done instead |
|---|---|---|
| A way to leave the finish pass out where a look has no bloom, hollows, corners or lines | It is a fixed cost for every pixel, and in this look a large part of what is left of a frame | It is run |

Two wishes that stood here are gone since the triangles are cut at the pixel (26 December): shadow maps for the vertex stage, and tone without `gl_FragCoord`.

## A fault there, in every look

The validation layers of Vulkan with their check of synchronisation (`npm run native -- view a.png --place falls/1 --look real --frames 12 --run --check`) tell of `SYNC-HAZARD-READ-AFTER-WRITE` once a frame, in `real` as in `faceted`: a picture is read in a fragment shader (`vkCmdDraw`, set 0 binding 0 of that pipeline) after the change of layout at the end of the render pass that drew it, and nothing says that the one waits for the other (`prior_usage: SYNC_IMAGE_LAYOUT_TRANSITION, write_barriers: 0, command: vkCmdEndRenderPass`). It wants a dependency from that pass to what comes after it. No picture drawn here shows harm from it, in software; a card may.
