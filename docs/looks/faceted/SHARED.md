# What the look needs from the shared files

`native/vulkan/flex` is shared with Flexitect and Flexoid and was not touched on this branch. What `faceted` would take from it, and what it does without:

| Wanted in `native/vulkan/flex` | Why | What is done instead |
|---|---|---|
| The shadow maps (set 0, binding 2) visible to the vertex stage, and a `flexMapped` that can be asked there | Light belongs to the triangle. The shadow is the one thing still looked up at every pixel; asked once a triangle at its middle it would cost next to nothing, and its edge would run along the triangles as in the paintings | `flexMapped` in the fragment shader, at the pixel |
| `flexLaid`, `flexDusk`, `flexVivid` and `flexTone` without `gl_FragCoord`, so that they can be called in a vertex shader | A triangle has one colour: laid out for the screen once, not at every pixel | The finish pass does it at every pixel, as for the other looks |
| A way to leave the finish pass out where a look has no bloom, hollows, corners or lines | It is a fixed cost for every pixel, and in this look a large part of what is left of a frame | It is run |
