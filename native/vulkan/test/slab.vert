#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
// A slab that lies on the ground: its top, and four sides that go into the ground. `at` is the middle of its top, and half as wide as it is.
layout(push_constant) uniform Slab { vec4 at; vec4 color; } slab;
layout(location = 0) out vec3 outAt;
layout(location = 1) flat out vec3 outWay;
void main() {
  const vec2 Q[6] = vec2[](vec2(-1, -1), vec2(-1, 1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(1, -1)), WAYS[4] = vec2[](vec2(1, 0), vec2(0, 1), vec2(-1, 0), vec2(0, -1));
  int face = gl_VertexIndex / 6;
  vec2 q = Q[gl_VertexIndex % 6], way = WAYS[max(face - 1, 0)], p = face == 0 ? q : way + vec2(-way.y, way.x) * q.x;
  outWay = face == 0 ? vec3(0, 1, 0) : vec3(way.x, 0, way.y);
  outAt = slab.at.xyz + vec3(p.x * slab.at.w, face == 0 ? 0.0 : q.y * 0.5 - 0.5, p.y * slab.at.w);
  gl_Position = flex.clip * vec4(outAt, 1.0);
}
