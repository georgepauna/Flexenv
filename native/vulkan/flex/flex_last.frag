#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "flex_frame.glsl"
#include "flex_deep.glsl"
#include "flex_focus.glsl"
// The finish of a picture: shade in corners, the lines and the strokes of a drawn look, colour, light that spills, exposure, and how it is laid out on a screen. The light and the hatching of a look are in the materials.
layout(set = 1, binding = 3) uniform mediump sampler2D shutOf;
layout(set = 1, binding = 4) uniform mediump sampler2D spillOf;
layout(set = 1, binding = 5) uniform highp sampler2D eyeOf;
layout(set = 1, binding = 6) uniform mediump sampler2D behindOf;
layout(set = 1, binding = 7) uniform mediump sampler2D beforeOf;
/** How many rings round a point are looked at for a line; whether there are hollows, light that spills and an eye that opens, a brush, colour made stronger; whether the picture's format leaves the screen's curve to the shader; whether a whole thing is gone round with a broader pen; and whether what is nearer or further than one distance is soft. */
layout(constant_id = 3) const int RINGS = 0;
layout(constant_id = 4) const bool HOLLOWS = false;
layout(constant_id = 5) const bool SPILLS = false;
layout(constant_id = 6) const bool SMEARS = false;
layout(constant_id = 7) const bool CLEANS = false;
layout(constant_id = 8) const bool CURVES = false;
layout(constant_id = 9) const bool OUTLINES = false;
layout(constant_id = 10) const bool FOCUS = false;
layout(push_constant) uniform Finish {
  vec4 pen;   // how wide in pixels; how dark; how much a line has of the colour it goes round; how many folds are drawn
  vec4 ink;   // its colour; how much of the light a corner loses
  vec4 last;  // how much light spills; how much darker the picture's corners are; how wide the brush, in pixels; how much stronger colour is
  vec4 dim;   // what colour the shade has, for a night; how much of a night it is
  vec4 open;  // one over how light open country is; how wide the pen is that goes round a whole thing, in pixels; how far off it is sharp; and half a disc that comes from far off, in points of the picture at half its size
} finish;
layout(location = 0) in vec2 inUv;
layout(location = 0) out vec4 outColor;

/** Which row of the second picture's numbers a point is in: 0 no lines, -1 none against it either, 1 a leaf, 2 a crown, 3 a thing; and its number. */
vec2 kindOf(float b) { float v = floor(b * 255.0 + 0.5); return vec2(v < 0.5 ? 0.0 : v < 1.5 ? -1.0 : v < 31.5 ? 1.0 : v < 63.5 ? 2.0 : 3.0, v); }
/** What would be seen at `q` if the flat thing at `uv` went on so far. */
float onward(vec2 uv, vec2 q, float c, vec3 n, float lie) {
  return flex.count.z > 0.0 ? c - clamp(dot(n.xy, (q - uv) * 2.0 * SEEN) / max(n.z, 0.05), -2.0, 2.0) / flex.count.z : c * clamp(dot(n, vec3((q * 2.0 - 1.0) * SEEN, -1.0)) / lie, 0.5, 3.0);
}
/** How much of a line lies on a point: rgb the colour it goes by, a how thick; and where what it goes round is. A line lies on what is behind, as far out as the pen is wide, and a pen presses harder on what is near. */
vec4 lineAt(vec2 uv, out vec3 place) {
  vec2 px = flex.size.zw;
  float c = nearAt(uv);
  vec4 f0 = textureLod(inkOf, uv, 0.0);
  vec2 k0 = c > 0.0 ? kindOf(f0.b) : vec2(3.0, 999.0);
  place = flex.eye.xyz;
  if (k0.x < 0.0) return vec4(0.0);
  vec3 n0 = c > 0.0 ? flexUnfold(f0.rg) : vec3(0.0, 0.0, 1.0);
  float fold = 0.0, other = 0.0, quiet = 3.0, front = c, all = 0.0, leafy = 0.0, lie = min(dot(n0, vec3((uv * 2.0 - 1.0) * SEEN, -1.0)), -0.01);
  vec2 frontAt = uv, sums = vec2(0.0), to_ = vec2(0.0);
  for (int j = 0; j < RINGS; j++) {
    float r = max(1.0, j == 0 && RINGS > 1 ? finish.pen.x * 0.5 : finish.pen.x), sum = 0.0, was = 0.0, first = 0.0, runs = 0.0;
    for (int k = 0; k < 8; k++) {
      float hit = was, a = (float(k) + 0.25) * 0.785398163;
      was = 0.0;
      vec2 way = vec2(cos(a), sin(a)), to = way * r * px, q = uv + to, in_ = q + way * px;
      float w = min(nearAt(q), nearAt(in_));
      if (w <= 0.0) continue;
      // (what it is, is asked a point further in; and what is but one point wide has no line, nor has a leaf that is no wider than the pen)
      vec4 f = textureLod(inkOf, in_, 0.0);
      vec2 kq = kindOf(f.b);
      if (kq.x < 0.5) { if (j == 0) quiet = min(quiet, max(kq.x, 0.0)); continue; }
      if (kq.x < 1.5 && nearAt(q + way * (1.0 + 1.5 * r) * px) < 0.5 * (w + c)) continue;
      if (w > c) {
        // (leaves of one crown have no lines between them; two crowns have, if one stands well before the other. What goes on as it lies is no edge, however steep: by the way it faces, and by what is on the other side)
        float whose = kindOf(textureLod(inkOf, uv - to - way * px, 0.0).b).y, same = kq.x > 2.5 ? 0.0 : max(step(abs(kq.y - k0.y), 0.5), step(abs(kq.y - whose), 0.5));
        float least = kq.x < 1.5 ? mix(0.05, 9.0, same) : kq.x < 2.5 ? mix(0.025, 0.045, same) : k0.x < 0.5 ? 0.1 : 0.02;
        float bend = min(w + min(nearAt(2.0 * uv - q), c) - 2.0 * c, w - onward(uv, q, c, n0, lie)) / partOf(w);
        float s = smoothstep(least, least * 2.4, bend);
        sum += s, to_ += way * s, all += s, leafy += s * step(kq.x, 1.5), was = step(0.3, s), runs += was * (1.0 - hit);
        if (k == 0) first = was;
        if (s > 0.0 && w > front) front = w, frontAt = in_;
      }
      if (j == 0 && c > 0.0) {
        quiet = min(quiet, kq.x);
        float flush = step(abs(w - c) / partOf(c), 0.06);
        fold += step(1.5, kq.x) * smoothstep(0.22, 0.62, 1.0 - dot(n0, flexUnfold(f.rg))) * flush * (kq.x < 2.5 ? 0.6 : 1.0);
        // (where one thing lies on another, a jacket on a shirt: the line is on the one whose number is less, or it would be twice as wide)
        other += step(2.5, min(kq.x, k0.x)) * step(k0.y + 0.5, kq.y) * flush;
      }
    }
    // (a line goes by a leaf on one side of a point; where there are leaves on two of them it is a chink)
    if (leafy > 0.4 * all && runs - first * was > 1.5) sum = 0.0;
    if (j == 0) sums = vec2(sum); else sums.y = sum;
  }
  // (round a whole thing the pen is broader: where it stands before the sky, the ground or grass, or half a metre and more before whatever else there is)
  float whole = 0.0;
  if (OUTLINES) for (int k = 0; k < 8; k++) {
    float a = (float(k) + 0.25) * 0.785398163;
    vec2 way = vec2(cos(a), sin(a)), q = uv + way * finish.open.y * px, in_ = q + way * px;
    float w = min(nearAt(q), nearAt(in_));
    if (w <= c || kindOf(textureLod(inkOf, in_, 0.0).b).x < 2.5) continue;
    float before = c <= 0.0 ? 1.0 : k0.x < 0.5 ? smoothstep(0.1, 0.24, (w - onward(uv, q, c, n0, lie)) / partOf(w)) : smoothstep(0.4, 0.6, flex.count.z > 0.0 ? (w - c) * flex.count.z : 1.0 / c - 1.0 / w);
    whole += before;
    if (before > 0.0 && w > front) front = w, frontAt = in_;
  }
  // a hand is never the same twice, and lifts from what is far off: by a place on the thing, so that it stays where it is
  place = placeAt(uv, max(front, 1e-5));
  float off = farOf(max(front, 1e-5)), lifts = finish.pen.w * smoothstep(0.62, 0.3, flexPatch(place * exp2(-floor(log2(off))) * 14.0)) * (1.0 + 2.0 * smoothstep(15.0, 150.0, off));
  // (a line of some width gets narrower by that; one that is a single point wide would be a row of dots, and gets paler)
  vec2 broad = clamp(vec2(RINGS > 1 ? finish.pen.x * 0.5 : finish.pen.x, finish.pen.x) - 1.0, 0.0, 1.0), thin = 1.2 * lifts * broad, pale = 1.0 - 0.5 * min(lifts, 1.6) * (1.0 - broad);
  // (a chink between leaves has them all round it, and is not gone round)
  bool leaf = leafy > 0.4 * all;
  if (leaf) thin += 0.9;
  vec2 e = smoothstep(0.8 + thin, 2.6 + thin, sums) * pale * vec2(0.4 + 0.6 * smoothstep(1.0 / 260.0, 1.0 / 40.0, 1.0 / off), smoothstep(1.0 / 120.0, 1.0 / 16.0, 1.0 / off));
  if (leaf) e *= 1.0 - smoothstep(vec2(4.6), vec2(6.0), sums);
  float edge = max(e.x, RINGS > 1 ? e.y : 0.0);
  if (OUTLINES) edge = max(edge, smoothstep(0.8 + 1.2 * lifts, 2.6 + 1.2 * lifts, whole) * smoothstep(1.0 / 120.0, 1.0 / 16.0, 1.0 / off));
  // (and a leaf has one where it is whole, some points in and to both sides: along what is finer than that it would be a row of dots)
  if (leaf && edge > 0.0) {
    vec2 n = to_ / max(length(to_), 1e-3);
    for (int k = 0; k < 6; k++) if (nearAt(uv + (n * (max(1.0, finish.pen.x) + (k < 3 ? 1.0 : 2.5)) + vec2(-n.y, n.x) * 2.0 * float(k % 3 - 1)) * px) < 0.5 * (front + c)) edge = 0.0;
  }
  if (c > 0.0 && k0.x > 1.5) {
    float close = smoothstep(1.0 / 90.0, 1.0 / 25.0, 1.0 / farOf(c));
    // (no folds are drawn among grass: every blade would be a stroke)
    edge = max(edge, smoothstep(1.2, 3.4, fold) * finish.pen.w * close * step(0.5, quiet));
    edge = max(edge, smoothstep(0.8 + thin.x, 2.6 + thin.x, other) * pale.x * close);
  }
  return vec4(textureLod(pictureOf, frontAt, 0.0).rgb, edge);
}

/** The brush: of four corners round a point the one with the least going on in it gives the colour, so edges stay and what is between them runs together. A corner is four by four points, read two by two. */
vec3 smeared(vec2 uv, vec2 px) {
  float least = 1e9;
  vec3 best = vec3(0.0);
  for (int q = 0; q < 4; q++) {
    vec2 s = vec2(q == 1 || q == 2 ? -1.0 : 1.0, q > 1 ? -1.0 : 1.0);
    vec3 m = vec3(0.0);
    float a = 0.0, b = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec3 c = min(textureLod(pictureOf, uv + s * (vec2(i, j) * 2.0 + 0.5) * px, 0.0).rgb, vec3(16.0)); float l = dot(c, vec3(0.3, 0.59, 0.11)); l = l / (1.0 + l), m += c, a += l, b += l * l; }
    float v = b * 0.25 - a * a * 0.0625;
    if (v < least) least = v, best = m * 0.25;
  }
  return best;
}

vec3 curved(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 straightened(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }

/** Whether anything happens as far round a point as a line looks: one half point of the smaller picture more than three points on every side, or than five. */
bool busy(vec2 uv) {
  vec2 two = flex.size.zw * 2.0;
  float pen = OUTLINES ? finish.open.y : finish.pen.x;
  if (pen <= 2.0) return any(greaterThan(textureGather(shutOf, uv - two, 1) + textureGather(shutOf, uv + two, 1) + textureGather(shutOf, uv + vec2(two.x, -two.y), 1) + textureGather(shutOf, uv + vec2(-two.x, two.y), 1), vec4(0.0)));
  if (pen > 4.0) return true;
  vec4 sum = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) sum += textureGather(shutOf, uv + vec2(i, j) * 2.0 * two, 1);
  return any(greaterThan(sum, vec4(0.0)));
}

/** Of a picture at half the size, in which four neighbours have looked in different places: all four, by even shares wherever the point lies. */
vec4 together(mediump sampler2D of, vec2 uv) {
  vec2 t = flex.size.zw;
  return 0.25 * (textureLod(of, uv - t, 0.0) + textureLod(of, uv + t, 0.0) + textureLod(of, uv + vec2(t.x, -t.y), 0.0) + textureLod(of, uv + vec2(-t.x, t.y), 0.0));
}

void main() {
  vec2 uv = inUv, texel = flex.size.zw;
  float n = nearAt(uv);
  vec3 c = SMEARS ? smeared(uv, texel * finish.last.z) : textureLod(pictureOf, uv, 0.0).rgb, place = placeAt(uv, max(n, 1e-4));
  // (under water there is no sky to the sides and below, only more water)
  if (n <= 0.0 && flex.under.z > 0.5) c = flexAir(c, place);
  float gone = n > 0.0 ? flexGone(place) : 1.0;
  if (HOLLOWS && n > 0.0) {
    vec4 ink = textureLod(inkOf, uv, 0.0);
    float bare = ink.b > 63.5 / 255.0 && ink.b < 127.5 / 255.0 ? 0.0 : ink.a;
    // (on one flat thing the four nearest points of the smaller picture count alike)
    if (bare > 0.0 && all(equal(textureGather(shutOf, uv, 1), vec4(0.0)))) c *= mix(1.0, dot(textureGather(shutOf, uv, 0), vec4(0.25)), finish.ink.a * bare * (1.0 - gone));
    else if (bare > 0.0) {
      // (from the four nearest points of the smaller picture those that are as far off as this one)
      vec2 two = texel * 2.0, base = (floor(uv / two - 0.5) + 0.5) * two;
      float a = 0.0, all = 1e-4;
      for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 q = base + vec2(i, j) * two; float w = 1.0 / (0.05 + abs(nearAt(q + texel * 0.5) - n) / partOf(n) * 12.0); a += textureLod(shutOf, q, 0.0).r * w, all += w; }
      c *= mix(1.0, a / all, finish.ink.a * bare * (1.0 - gone));
    }
  }
  // (what is soft has its colour from the smaller picture. A line is as sharp as what it goes round, which stands before what it lies on)
  vec4 before = vec4(0.0);
  if (FOCUS) { before = together(beforeOf, uv); float r = softOf(n, finish.open.z) * finish.open.w, much = r > 0.0 ? smoothstep(0.25, 1.0, r) : smoothstep(1.0, 2.0, -r); if (much > 0.0) c = mix(c, together(behindOf, uv).rgb, much); }
  if (RINGS > 0 && busy(uv)) {
    vec3 at;
    vec4 line = lineAt(uv, at);
    float drawn = line.a * finish.pen.y;
    if (FOCUS) drawn *= 1.0 - smoothstep(0.25, 1.0, abs(max(1.0 + finish.open.z / min((flex.view * vec4(at, 1.0)).z, -1e-3), -2.0)) * finish.open.w);
    if (drawn > 0.0) c = mix(c, mix(finish.ink.rgb, line.rgb * 0.24, finish.pen.z), min(drawn, 1.0) * (1.0 - smoothstep(0.3, 0.85, flexGone(at))));
  }
  // (and what stands before the sharp thing lies over it by as much as it covers)
  if (FOCUS) c = c * (1.0 - before.a) + before.rgb;
  if (CLEANS) c = flexVivid(c, finish.last.w * gone);
  if (SPILLS) c += textureLod(spillOf, uv, 0.0).rgb * 0.16 * finish.last.x;
  c = flexDusk(c, uv, finish.last.y, finish.open.x, finish.dim);
  if (SPILLS) c *= exp2(textureLod(eyeOf, vec2(0.5), 0.0).r);
  c = flexLaid(c);
  // (a grain finer than the screen's steps, or a clear sky would show them)
  c = curved(c) + (flexSpeck(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(CURVES ? c : straightened(max(c, vec3(0.0))), 1.0);
}
