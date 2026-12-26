#version 450
precision highp float;
precision highp int;
// Each point of a soft thing becomes a disc, as it does behind a lens. A point of the picture gathers the discs that reach it, in two pictures: of what is sharp or behind that, and of what stands before it, which lies over the first by as much as it covers.
layout(constant_id = 3) const int TAPS = 24;
layout(set = 1, binding = 0) uniform mediump sampler2D pictureOf;
layout(push_constant) uniform Round { vec4 by; } round_; // one over the size of the picture; how many of its points half a disc is that comes from far off
layout(location = 0) in vec2 inUv;
layout(location = 0) out mediump vec4 outBehind;
layout(location = 1) out mediump vec4 outBefore;
/** How much of what stands before the sharp thing is soft enough to be taken from here; the last step has the rest as it is. */
float counts(float r) { return smoothstep(0.25, 1.0, r); }
void main() {
  vec4 here = textureLod(pictureOf, inUv, 0.0);
  float far = round_.by.z, most = 2.0 * far, own = here.a * far, gathered = 1e-4;
  vec3 behind = here.a >= 0.0 ? here.rgb * 1e-4 : vec3(0.0);
  // (of what stands before the sharp thing: what is as far off as this point, and what is nearer still and hides it; colour, and how much is covered)
  vec4 level = vec4(0.0), nearer = vec4(0.0);
  if (here.a < 0.0) gathered = 0.0;
  if (here.a > 0.0) gathered += 1.0, behind += here.rgb;
  if (here.a < 0.0) { float r = max(-own, 0.6), much = min(0.36 / (r * r), 1.0) * counts(-own); level = vec4(here.rgb, 1.0) * much; }
  // (from the middle out by even steps, so that what is a little soft has as many of them as it has points; each then stands for a ring as large as it is far out. Four neighbours look in different places, and the last step takes all four together)
  ivec2 four = ivec2(gl_FragCoord.xy) & 1;
  float turn = float(four.x + 2 * (four.x ^ four.y)), a = turn * 1.57079633, step_ = most / float(TAPS);
  for (int i = 0; i < TAPS; i++) {
    float out_ = (float(i) + 0.4 + 0.25 * turn) * step_, ring = 2.0 * out_ * step_;
    a += 2.39996323;
    vec4 s = textureLod(pictureOf, inUv + vec2(cos(a), sin(a)) * out_ * round_.by.xy, 0.0);
    float r = s.a * far;
    if (r >= 0.0) {
      // (a wall that is a little soft takes nothing in from the sky behind it, which is softer. And behind what stands before there is whatever comes to light round it, sharp or not)
      float reach = here.a < 0.0 ? most : here.a > 0.02 ? min(r, own * 1.5) : r, w = ring * clamp(reach - out_ + 1.0, here.a < 0.0 || here.a > 0.02 ? 0.0 : 1e-3, 1.0) * (here.a < 0.0 ? 1.0 / (0.3 + out_ * out_) : clamp(r * 2.0, 0.0, 1.0));
      behind += s.rgb * w, gathered += w;
    } else {
      float wide = max(-r, 0.6), w = clamp(wide - out_ + 0.5, 0.0, 1.0) * ring / (wide * wide) * counts(-r), off = s.a - here.a, front = here.a < 0.0 ? smoothstep(0.15, 0.45, -off) : 1.0, back = here.a < 0.0 ? smoothstep(0.15, 0.45, off) : 0.0;
      nearer += vec4(s.rgb, 1.0) * w * front, level += vec4(s.rgb, 1.0) * w * (1.0 - front - back);
      // (what is further off than this point fills what this one leaves open, as what is sharp does)
      w = ring * clamp(most - out_ + 1.0, 0.0, 1.0) / (0.3 + out_ * out_) * back, behind += s.rgb * w, gathered += w;
    }
  }
  level /= max(level.a, 1.0), nearer /= max(nearer.a, 1.0);
  outBefore = nearer + level * (1.0 - nearer.a);
  outBehind = vec4(gathered > 0.0 ? behind / gathered : here.rgb, 1.0);
}
