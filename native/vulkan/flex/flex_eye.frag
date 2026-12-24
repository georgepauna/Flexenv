#version 450
precision highp float;
precision highp int;
// How far an eye opens in a wood, and shuts (hardly) on snow: by how much darker or lighter what it sees is than open country at that hour, half of what is past the ordinary, and in its own time.
/** An eye that does not open. */
layout(constant_id = 3) const bool STILL = false;
layout(set = 1, binding = 0) uniform mediump sampler2D pictureOf;
layout(set = 1, binding = 5) uniform highp sampler2D eyeOf;
layout(push_constant) uniform Eye { vec4 of; } eye; // how light open country is (as a power of two); how much of the way it goes in this frame; what is still ordinary
layout(location = 0) in vec2 inUv;
layout(location = 0) out highp vec4 outOpen;
void main() {
  if (STILL) { outOpen = vec4(0.0); return; }
  float l = 0.0;
  for (int j = 0; j < 6; j++) for (int i = 0; i < 8; i++) l += textureLod(pictureOf, (vec2(i, j) + 0.5) / vec2(8.0, 6.0), 0.0).a / 48.0;
  float d = eye.of.x - l;
  outOpen = vec4(mix(textureLod(eyeOf, vec2(0.5), 0.0).r, clamp((d + 0.3) * 0.5, -0.15, 0.0) + clamp((d - eye.of.z) * 0.5, 0.0, 1.0), eye.of.y), 0.0, 0.0, 1.0);
}
