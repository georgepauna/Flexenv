#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "flex_frame.glsl"
// Keeps what the finish reads beside the colour: of the samples of a point the first, for a number between two is a third thing's. It runs within the pass that drew them, so that on a card that draws in tiles neither the many samples nor the
// depth ever leave it, and no extension is needed to bring them together.
#ifdef MANY
layout(input_attachment_index = 0, set = 1, binding = 0) uniform highp subpassInputMS deep;
#define FIRST(of) subpassLoad(of, 0)
#else
layout(input_attachment_index = 0, set = 1, binding = 0) uniform highp subpassInput deep;
#define FIRST(of) subpassLoad(of)
#endif
layout(location = 0) out highp vec4 outNear;
#ifdef INK
#ifdef MANY
layout(input_attachment_index = 1, set = 1, binding = 1) uniform mediump subpassInputMS ink;
#else
layout(input_attachment_index = 1, set = 1, binding = 1) uniform mediump subpassInput ink;
#endif
layout(location = 1) out mediump vec4 outInk;
#endif
void main() {
  float d = FIRST(deep).r, wide = flex.lens.y - flex.lens.x;
  outNear = vec4(d <= 0.0 ? 0.0 : flex.count.z > 0.0 ? 1.0 + d * wide / flex.count.z : d * wide / (flex.lens.x * flex.lens.y) + 1.0 / flex.lens.y);
#ifdef INK
  outInk = FIRST(ink);
#endif
}
