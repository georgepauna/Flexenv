#version 450
precision highp float;
precision highp int;
// Light that is more than the picture can show, and its spilling: halved again and again, and laid together on the way back (flex_up.frag). Beside it goes how light the picture is on the whole, for the eye.
layout(set = 1, binding = 0) uniform mediump sampler2D pictureOf;
layout(push_constant) uniform Down { vec4 from; } down; // one over the size of what it is read from; from how much light on it spills, 0 where that is done; how it is held back
layout(location = 0) in vec2 inUv;
layout(location = 0) out mediump vec4 outColor;
vec4 at(vec2 o) {
  vec4 c = min(textureLod(pictureOf, inUv + o * down.from.xy, 0.0), vec4(40.0));
  if (down.from.z <= 0.0) return c;
  float l = max(max(c.r, c.g), c.b);
  return vec4(c.rgb * smoothstep(down.from.z, down.from.z * 2.2, l) / (1.0 + l * down.from.w), log2(max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-6)));
}
void main() { outColor = 0.25 * at(vec2(0.0)) + 0.1875 * (at(vec2(1.0)) + at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0))); }
