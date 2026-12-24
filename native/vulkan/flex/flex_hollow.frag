#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "flex_frame.glsl"
#include "flex_deep.glsl"
// At half the size: how much of the light from all round is shut out by what stands near; and whether anything happens within these
// two by two points and the next to them, or all of it is one flat thing. Where nothing does, the last step need not look for a line.
layout(constant_id = 3) const int LOOKS = 9;
layout(location = 0) in vec2 inUv;
layout(location = 0) out mediump vec4 outShut;
/** Of four points together (`textureGather` gives them left below, right below, right above, left above): whether one of them is not where the thing at `uv` would go on to, or lies another way, or is another thing. */
bool happens(vec2 at, vec2 uv, float n, vec4 ink, vec3 f) {
  vec4 near = textureGather(nearOf, at);
  if (n <= 0.0) return any(greaterThan(near, vec4(0.0)));
  vec2 h = flex.size.zw * 0.5;
  vec4 x = (at.x - uv.x + vec4(-h.x, h.x, h.x, -h.x)) * 2.0 * SEEN.x, y = (at.y - uv.y + vec4(h.y, h.y, -h.y, -h.y)) * 2.0 * SEEN.y;
  vec4 goes = flex.count.z > 0.0 ? n - (f.x * x + f.y * y) / max(f.z, 0.05) / flex.count.z : n * (1.0 + (f.x * x + f.y * y) / min(dot(f, vec3((uv * 2.0 - 1.0) * SEEN, -1.0)), -0.01));
  return any(greaterThan(abs(near - goes), vec4(0.005 * partOf(n)))) || any(greaterThan(abs(textureGather(inkOf, at, 2) - ink.b), vec4(0.5 / 255.0)))
    || any(greaterThan(abs(textureGather(inkOf, at, 0) - ink.r) + abs(textureGather(inkOf, at, 1) - ink.g), vec4(0.05)));
}
void main() {
  // (from the middle of a point of the large picture: between two of them which is read is a matter of chance)
  vec2 texel = flex.size.zw, uv = (floor(inUv / texel + 0.25) + 0.5) * texel;
  float n = nearAt(uv), reach = 1.4, wide = min(reach / flex.lens.w * 0.5 * (flex.count.z > 0.0 ? 1.0 : n), 0.11);
  vec4 ink = textureLod(inkOf, uv, 0.0);
  vec3 f = flexUnfold(ink.rg);
  // (these four, and the four that lie half over the next: between them they hold every two that touch)
  vec2 corner = floor(inUv / texel + 0.25) * texel;
  outShut = vec4(1.0, happens(corner, uv, n, ink, f) || happens(corner + texel, uv, n, ink, f) ? 1.0 : 0.0, 0.0, 1.0);
  if (LOOKS == 0 || n <= 0.0 || ink.a <= 0.0 || (ink.b > 63.5 / 255.0 && ink.b < 127.5 / 255.0) || wide < texel.y * 2.0) return;
  vec3 p = seenAt(uv, n);
  // (four neighbours look four ways, and the finish takes the four together)
  vec2 g = floor(mod(gl_FragCoord.xy, 2.0));
  float turn = (g.x + g.y * 2.0) * 1.5707963 + 0.4, sum = 0.0;
  for (int i = 0; i < LOOKS; i++) {
    float k = (float(i) + 0.5) / float(LOOKS), t = turn + float(i) * 2.39996;
    vec2 q = uv + vec2(cos(t) * flex.lens.w / flex.lens.z, sin(t)) * wide * k;
    if (q != clamp(q, 0.0, 1.0)) continue;
    // (what is far to the side is read from a smaller picture, which a card has at hand; and from the middle of the very point that this one took over)
    float size = exp2(clamp(floor(log2(wide * k / texel.y / 6.0)), 0.0, 2.0));
    q = (floor(q / (texel * size)) * size + floor(size * 0.5) + 0.5) * texel;
    vec3 v = seenAt(q, textureLod(nearOf, q, log2(size)).r) - p;
    float s = dot(v, v), rises = dot(v, f) - 0.004 * farOf(n);
    // (what stands there counts by how much of it is there: grass is no wall)
    if (rises > 0.0 && s < reach * reach) sum += textureLod(inkOf, q, 0.0).a * rises / (s + 0.03) * smoothstep(reach * reach, 0.0, s);
  }
  outShut.r = max(1.0 - sum * 1.35 / float(LOOKS), 0.25);
}
