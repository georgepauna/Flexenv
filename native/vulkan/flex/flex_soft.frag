#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "flex_frame.glsl"
#include "flex_deep.glsl"
#include "flex_focus.glsl"
// The picture at half its size for what goes soft, and beside its colour how soft each point is. Four points become one: the colour of those that are as soft as the one it is told by, for a mean of a sharp head and the soft hill behind it
// would be a rim round the head.
layout(push_constant) uniform Soft { vec4 at; } soft; // how far off it is sharp
layout(location = 0) in vec2 inUv;
layout(location = 0) out mediump vec4 outColor;
void main() {
  ivec2 to = ivec2(gl_FragCoord.xy) * 2, most = textureSize(nearOf, 0) - 1;
  vec4 s;
  vec3 c[4];
  for (int i = 0; i < 4; i++) { ivec2 p = min(to + ivec2(i & 1, i >> 1), most); s[i] = softOf(texelFetch(nearOf, p, 0).r, soft.at.x), c[i] = min(texelFetch(pictureOf, p, 0).rgb, vec3(24.0)); }
  // (what stands before the sharp thing lies over everything; else what is furthest behind it)
  float least = min(min(s.x, s.y), min(s.z, s.w)), told = least < -0.02 ? least : max(max(s.x, s.y), max(s.z, s.w));
  vec4 w = max(1.0 - 8.0 * abs(s - told), 1e-3);
  outColor = vec4((c[0] * w.x + c[1] * w.y + c[2] * w.z + c[3] * w.w) / dot(w, vec4(1.0)), told);
}
