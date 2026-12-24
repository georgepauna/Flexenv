#version 450
precision highp float;
precision highp int;
layout(set = 1, binding = 0) uniform mediump sampler2D pictureOf;
layout(push_constant) uniform Up { vec4 from; } up;
layout(location = 0) in vec2 inUv;
layout(location = 0) out mediump vec4 outColor;
vec3 at(float x, float y) { return textureLod(pictureOf, inUv + vec2(x, y) * up.from.xy, 0.0).rgb; }
void main() { outColor = vec4(0.25 * at(0.0, 0.0) + 0.125 * (at(1.0, 0.0) + at(-1.0, 0.0) + at(0.0, 1.0) + at(0.0, -1.0)) + 0.0625 * (at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0)), 0.0); }
