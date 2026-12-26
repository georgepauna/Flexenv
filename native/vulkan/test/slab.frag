#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
// The dull part of the material that buildings have in the same frame: sun, sky, and the frame's lamps, added up as it does.
layout(push_constant) uniform Slab { vec4 at; vec4 color; } slab;
layout(location = 0) in vec3 inAt;
layout(location = 1) flat in vec3 inWay;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif
void main() {
  vec3 light = flex.sun.rgb * flexClouds(inAt) * flexHills(inAt) * flexSunlit(inAt, inWay) * max(dot(inWay, flex.sunTo.xyz), 0.0) / 3.14159265 + flexSky(inWay) + flexSecond(inWay);
  for (int i = 0; i < int(flex.count.y); i++) {
    FlexLamp l = flexLamps.lamp[i];
    vec3 to = l.at.xyz - inAt;
    float d = length(to), q = min(d / abs(l.at.w), 1.0), t = flex.eye.w, ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3));
    q = 1.0 - q * q;
    light += l.light.rgb * (1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7))) * max(dot(inWay, to / max(d, 0.001)) * 0.86 + 0.14, 0.0) / (0.32 + d * d * 0.55) * q * q;
  }
  outColor = flexOut(flexAir(slab.color.rgb * light, inAt), 1.0);
#ifdef INK
  outInk = flexInk(inWay, 128u);
#endif
}
