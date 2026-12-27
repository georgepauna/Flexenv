// The text of the shaders that draw the look of flat triangles (`facets.cpp`). Light and colour are worked out at the corners of a mesh of few triangles
// and go smoothly over it. What is seen as a triangle is one of a cloth (`src/facet/shards.ts`), which a pixel finds itself on by one or two looks into a
// picture: all of it has the light and the colour that there is at one place in it, and a tone of its own. The cloth is laid over a surface so
// that its triangles are seen equally large wherever they are, and about as long as wide. It lies on the surface and not on the screen: it changes with
// the distance alone, by steps that go slowly one into the next. On the ground it does not even do that: there it is as if painted (`painted`).
import { readFileSync } from 'node:fs';
import { hash } from '../../src/rng';
import { SKY_GLSL } from '../../src/sky';
import { CLOTHED as SKIED } from '../../src/facet/dome';
import { CLOTH, HERE, PAINT } from '../../src/facet/shards';
import { FOLD, RAGGED } from '../../src/mesh/tile';
import { natureOf } from '../../src/paint/coats';
import { RIMED_TO } from '../../src/three/air';
import { MARKS_GLSL } from './marks';

/** By how many halvings the cloth is looked at finer than pixels are: with less its edges are dull, and with more they crawl. (Not that of the ground: it stays where it is, so nothing hides what crawls.) */
const SHARP = -0.5;
/** How many times as fine as those of the blue the triangles of a cloud are: 3 % of the width of a picture where those have 4.4. */
const CLOUDED = 1.47;
/** Metres from one point of the cloth to the next of the smallest triangles that the ground has, each size four times the one before; and how many metres off the next begins to come through, in a picture 60 degrees high. */
const SMALL = 0.16, NEAR = 10;
const n = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));
/** What all of them are told beside the shared frame; `Told` in facets.cpp is the same in C++. */
const OWN = /* glsl */ `
layout(std140, set = 1, binding = 0) uniform Own {
  vec4 net;       // x and z of the eye, how high it is over the ground, and to how many of its squares a level is drawn
  vec4 uTo[2]; vec4 uLight[2];
  vec4 uSkyRay, uSkyMie, uSkyLost, uSkyNight, uSkyEdge, uOwnDay, uOwnEdge, uOwnDusk, uSkyMore;
  vec4 more;      // how bright the sky may get; how much of the last of the two pictures of clouds is seen, less than 0 for no clouds; the rest of a day for the season, 0 to 4; how wet it is
  vec4 ices[3];   // ice on still water for every 300 m it lies over the sea
  vec4 tint, takes, waves; // a liquid's own colour, and how much one mirrors that is looked straight down on; how fast a metre of it takes light, by colour and all; how high waves stand, how much higher than its level it is just now, how much of it is white, how high those are that break on a shore
  vec4 cloudLit, cloudDim; // the colour of cloud in the light, and out of it; how much of the sky it covers, how dark
  vec4 burns;     // the light of a low sun that comes in under a shut sky, and how low that sun is, 0 to 1
  vec4 went;      // how far the eye goes from one frame to the next, metres; and how many of these there are:
  vec4 glowTo[4], glowOf[4]; // where a sun or a moon stands, and how wide it is seen; the light of the sky round it, and by which power of how far off that is it grows less
  vec4 painted;   // how far, in kilometres along x and z, clouds and eye have gone since each of the two pictures of clouds was painted
  vec4 turns;     // how far the eye turns from one frame to the next: about which way, as long as the angle
  vec4 fallen;    // how much frost there is, and how strongly the sun takes it away; 1 where something is pressed into the ground
} own;
/** Three to a surface: its colour, and 1 where it is of blades that water sinks between; the colour it varies towards; what the season makes of both. After these, those of plants and stones. */
layout(std430, set = 1, binding = 1) readonly buffer Tints { vec4 tints[]; };
/** Five to a paint of what stands on the ground: its colour in the four seasons, and whether it is there then; what it varies towards beside that, and what it is (0 dull, 1 a leaf, 2 aglow, 3 ice). */
layout(std430, set = 1, binding = 2) readonly buffer Paints { vec4 paints[]; };
const float PI = 3.14159265;
/** Metres from one point of the cloth to the next where it is as fine as it gets; how far that is as it is meant to be seen, beside how far off it is; and how many doublings it may be drawn out by. */
const float LEAST = 0.05, SPAN = 0.0165, MOST = 5.0;
/** Those of the ground: metres from one point to the next of the smallest, each size four times the one before; and how far off the next begins to come through. */
const float SMALL = ${n(SMALL)}, NEAR = ${n(NEAR)};
/** Uneven numbers from 0 to 1 that go into one another, one to a way of 1. */
float uneven(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec2(1.0, 57.0))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
`;
/** The clouds that all looks have, from the two pictures of the whole sky that `flexenv_sky.cpp` paints: their light, and how much they hide, by which it is multiplied. (`paintedWhere` as in src/three/clouds.ts.) */
const CLOUDS = /* glsl */ `
layout(set = 1, binding = 4) uniform sampler2D paintedWas; layout(set = 1, binding = 5) uniform sampler2D paintedNow;
vec2 paintedWhere(vec3 way, vec2 gone) {
  float r = 6360.0 * way.y, far = sqrt(r * r + 12720.0 * 1.5 + 2.25) - r; vec3 w = normalize(vec3(way.x * far + gone.x, way.y * far, way.z * far + gone.y));
  return vec2(atan(w.x, w.z) / 6.283185307, sqrt(max(w.y, 0.0)));
}
vec4 cloudsSeen(vec3 way) {
  if (way.y <= 0.0 || own.more.y < 0.0) return vec4(0.0);
  vec4 c = textureLod(paintedNow, paintedWhere(way, own.painted.zw), 0.0);
  return own.more.y < 1.0 ? mix(textureLod(paintedWas, paintedWhere(way, own.painted.xy), 0.0), c, own.more.y) : c;
}
`;
/** The frame's lamps, by the formula of the buildings' material (as in texts.ts): a wall and the ground at its foot are lit alike, and flicker in step. */
const LAMPS = /* glsl */ `
/** What of a lamp's light comes to a place, and which way it stands. */
vec3 lampAt(int i, vec3 at, out vec3 to) {
  FlexLamp l = flexLamps.lamp[i]; to = l.at.xyz - at; float d2 = dot(to, to), q = max(1.0 - d2 / (l.at.w * l.at.w), 0.0), t = flex.eye.w, ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)); to *= inversesqrt(max(d2, 1e-6));
  return l.light.rgb * (1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7))) * (q * q / (0.32 + d2 * 0.55));
}
/** How much of a lamp's light goes into a thing whichever way it lies: thin ones are lit through and through. */
float takes = 0.0;
vec3 lamps(vec3 at, vec3 way) {
  vec3 sum = vec3(0.0), to; int many = int(flex.count.y);
  for (int i = 0; i < many; i++) { vec3 light = lampAt(i, at, to); sum += light * max(dot(way, to) * 0.86 + 0.14, takes); }
  return sum;
}
`;
/** How the cloth is laid, by the first corner of a triangle for all of it. Told to the pixels: a place on what it is laid over; and by what that goes along and across the cloth, twice, and how much there is of the second. */
const LAID = /* glsl */ `
layout(location = 0) out vec4 vAt;
layout(location = 1) flat out vec4 vU0; layout(location = 2) flat out vec3 vV0; layout(location = 3) flat out vec4 vU1; layout(location = 4) flat out vec4 vV1;
layout(location = 10) flat out vec2 vMuch; // how much of its tones there is, and how much of its paint
/** Between which two whole numbers something is, and how far it has gone from the nearer to the other: 0, or up to a half where both are to be seen. */
vec2 nearer(float x, float band, out float other) { float i = floor(x), w = smoothstep(0.5 - band, 0.5 + band, x - i); other = w > 0.5 ? i : i + 1.0; return vec2(w > 0.5 ? i + 1.0 : i, min(w, 1.0 - w)); }
void rows(vec3 a, vec3 b, float size, float drawn, float turn, out vec4 u, out vec3 v) {
  turn = mod(turn, exp2(drawn + 1.0));
  float t = turn * PI / exp2(drawn + 1.0), c = cos(t), s = sin(t), one = 1.0 / (LEAST * exp2(size));
  // (each way of laying it has a shift of its own: all are turned about where x and z are 0, and to an eye that stands there every one would show the same piece of it)
  u = vec4((a * c + b * s) * one, ${n(CLOTH)} * fract(dot(vec3(size, drawn, turn), vec3(0.6180340, 0.7548777, 0.5698403)))); v = (b * c - a * s) * one * exp2(-drawn);
}
/** How far a place goes by the eye from one frame to the next, metres. */
float passes(vec3 m) { vec3 v = normalize(m - flex.eye.xyz); return length(own.went.xyz - v * dot(own.went.xyz, v)); }
/**
 * \`seen\`: from the eye to a place, and \`n\` the way its surface faces, both as that has its axes; \`big\`: how large its triangles are beside those of the ground; \`much\`: how much of tones and of paint it has;
 * \`by\`: how far it goes by. It is laid along two of the axes, turned to where the surface is seen drawn together the most, and drawn out there by as much.
 */
void lay(vec3 seen, vec3 n, float big, vec2 much, float by) {
  float d = max(length(seen), 0.1); vec3 v = seen / d, m = abs(n), a, b, up;
  if (m.y >= m.x * 0.9 && m.y >= m.z * 0.9) a = vec3(1.0, 0.0, 0.0), b = vec3(0.0, 0.0, 1.0), up = vec3(0.0, 1.0, 0.0);
  else if (m.x > m.z) a = vec3(0.0, 0.0, 1.0), b = vec3(0.0, 1.0, 0.0), up = vec3(1.0, 0.0, 0.0);
  else a = vec3(1.0, 0.0, 0.0), b = vec3(0.0, 1.0, 0.0), up = vec3(0.0, 0.0, 1.0);
  float k = dot(n, up); k = 1.0 / (k < 0.0 ? min(k, -0.3) : max(k, 0.3));
  vec3 p = a - up * dot(n, a) * k, q = b - up * dot(n, b) * k; p -= v * dot(p, v); q -= v * dot(q, v);
  float pp = dot(p, p), qq = dot(q, q), pq = dot(p, q), mean = 0.5 * (pp + qq), off = 0.5 * (pp - qq), r = sqrt(off * off + pq * pq), long_ = sqrt(mean + r), short_ = sqrt(max(mean - r, 1e-5));
  float size = max(log2(big * SPAN * 1.732 / abs(flex.projection[1][1]) * d / long_ / LEAST), 0.0), flat_ = log2(long_ / short_), drawn = clamp(flat_, 0.0, MOST), turn = 0.5 * atan(pq, off) / PI; turn -= floor(turn);
  // (in size it goes by half doublings, or triangles would be now small, now large, in stripes across the ground)
  float size1, drawn1, turn1; vec2 s = nearer(size * 2.0, 0.09, size1), w = nearer(drawn, 0.09, drawn1), t = nearer(turn * exp2(w.x + 1.0), 0.13, turn1);
  if (w.x < 0.5) t = vec2(0.0), turn1 = 0.0;
  s.x *= 0.5, size1 *= 0.5; rows(a, b, s.x, w.x, t.x, vU0, vV0);
  // (one thing gives way at a time: that which has gone the farthest, by as much as it is ahead of the next)
  float most = max(s.y, max(w.y, t.y)), next = most == s.y ? max(w.y, t.y) : most == w.y ? max(s.y, t.y) : max(s.y, w.y);
  if (most == s.y) rows(a, b, size1, w.x, t.x, vU1, vV1.xyz);
  else if (most == w.y) rows(a, b, s.x, drawn1, drawn1 < 0.5 ? 0.0 : floor(turn * exp2(drawn1 + 1.0) + 0.5), vU1, vV1.xyz);
  else rows(a, b, s.x, w.x, turn1, vU1, vV1.xyz);
  vV1.w = (most - next) / max(1.0 - 2.0 * next, 1e-3);
  // (what is seen so flat that the cloth would be drawn out to thirty times its width would be a pile of long bars with level edges: it is calm, in a few broad tones, and the earlier the farther off. And what goes by faster than its triangles are long, or its dabs, is a blur to an eye, and would be a flicker on a screen)
  float early = 0.7 * smoothstep(30.0, 90.0, d), calm = 1.0 - smoothstep(MOST - 1.0 - early, MOST + 0.5 - early, flat_), blur = by / (LEAST * exp2(size) * long_);
  vAt.w *= calm; vMuch = much * calm * max(1.0 / (1.0 + vec2(4.0, 60.0) * blur * blur), vec2(0.25, 0.0));
}
`;
/**
 * How it is laid over the ground: as if painted there. Which triangle lies at a place, how large it is and how it is turned go by the place alone and by nothing of the eye; it lies as the ground does. Told is
 * only along which two of the axes, by the first corner of a triangle of the mesh; the rest is \`painted\`'s.
 * (The smallest flicker where two of them and more go by in one frame, and go over into one tone: that is a flight. It has to go by the eye and across the picture as well: round one who stands there a camera may turn as fast as it likes, and at that one's feet nothing pales.)
 */
const LAIN = /* glsl */ `
void lain(vec3 seen, vec3 n, float by) {
  vec3 crosses_ = own.went.xyz + cross(own.turns.xyz, seen), look = normalize(seen), m = abs(n); float crosses = length(crosses_ - look * dot(crosses_, look)); bool level = m.y >= m.x * 0.9 && m.y >= m.z * 0.9;
  vU0 = vec4(level || m.x <= m.z ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0), 0.0), vV0 = level ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), vU1 = vV1 = vec4(0.0);
  vMuch = mix(vec2(1.0), vec2(0.25, 0.0), smoothstep(2.0 * SMALL, 4.5 * SMALL, min(by, crosses)));
}
`;
/** What light does to a surface, at a corner of its mesh. */
const LIT = /* glsl */ `${LAMPS}${LAID}
layout(location = 5) out vec4 vShade; layout(location = 6) out vec4 vSun; layout(location = 7) out vec3 vWay; layout(location = 8) out vec3 vPlace; layout(location = 11) out vec3 vNear; // vNear: what the lamps add. vShade.w: how much of its own a face has; a leaf in a crown has 0.4 of it, and says there instead, as -1 less that, how far off towards the sun it is asked whether that shines on it. (An output of its own for that lost the whole device on a handheld, as soon as a pixel read it: look at one again before another is added)
/** \`open\`: how much of the sky is open to it; \`through\`: how much light comes through it from behind (a leaf); \`sun\`: how much of the sun there is at all; \`crisp\`: how much of the light goes by how each triangle of the mesh lies, and not by how all of it does. */
void shine(vec3 color, vec3 at, vec3 way, float open, float through, float sun, float crisp) {
  // (it is the light of the other looks, term for term: what the sky gives, what of it a dull surface throws back as it is, and the sun. A look cuts and tones a place and does not light it: people and houses stand in the same light)
  vec3 up = vec3(0.0, 1.0, 0.0), sky = flexSky(way) * (1.0 + 0.32 * dot(way - up, normalize(vec3(flex.sunTo.x, 0.6, flex.sunTo.z) + 1e-4))) * open;
  vec3 all = sky + flexSecond(way) * open, shade = color * 0.95 * all + 0.04 * (1.0 - 1.2 * through) * sky, dark = flexAir(shade, at);
  vNear = flex.count.y > 0.5 ? flexAir(color * lamps(at, way), at) - flexAir(vec3(0.0), at) : vec3(0.0);
  // (told is what the sun would add if it stood straight over the face: how it stands to it, and what throws a shadow on it, a pixel asks itself)
  vec3 light = shade + color * flex.sun.rgb / PI;
  vShade = vec4(dark, crisp); vSun = vec4((flexAir(light, at) - dark) * sun * flexClouds(at) * flexHills(at), through); vWay = way; vPlace = at;
}
vec3 toned(vec3 c, vec2 tone, float much) { tone -= 0.5; return max(c * (1.0 + tone.x * much) * (1.0 + vec3(0.55, 0.05, -0.6) * tone.y * much), vec3(0.0)); }
`;
const HEAD = '#include "flex_frame.glsl"\n';

const SKY = /* glsl */ `
${SKY_GLSL.replace(/^\s*uniform .*$/m, '#define uSkyRay own.uSkyRay.rgb\n#define uSkyMie own.uSkyMie.rgb\n#define uSkyLost own.uSkyLost.rgb\n#define uSkyNight own.uSkyNight.rgb\n#define uSkyEdge own.uSkyEdge.rgb\n#define uOwnDay own.uOwnDay.rgb\n#define uOwnEdge own.uOwnEdge.rgb\n#define uOwnDusk own.uOwnDusk.rgb\n#define uSkyMore own.uSkyMore\n#define uSkyMost own.more.x')}
/** The clear sky a way up, as it is told for the dome. */
vec3 skyAlong(vec3 w) {
  vec3 a, b, c, d, e, f;
  airAlong(w, own.uTo[0].xyz, own.uLight[0].rgb, a, b, c); airAlong(w, own.uTo[1].xyz, own.uLight[1].rgb, d, e, f);
  return skyTold(airPhase(a, b, c, dot(w, own.uTo[0].xyz)) + airPhase(d, e, f, dot(w, own.uTo[1].xyz)), w, own.uTo[0].xyz);
}
/** How much a way goes to the side where the sun stands, 0 to 1. */
float towards(vec3 w) { return max(dot(normalize(w.xz + 1e-5), normalize(own.uTo[0].xz + 1e-5)), 0.0); }
/** And larger and smaller ones over one another. */
float hangs(vec2 p) { return 0.6 * uneven(p) + 0.28 * uneven(p * 2.1 + 7.3) + 0.12 * uneven(p * 4.7 + 3.1); }
/**
 * A shut sky a way up: one ceiling of cloud in masses, dark where they hang low, pale where they are thin, and with light on what of them is turned to where the sun is.
 * \`gap\`: for it is not shut to the edge of the world, and a low sun burns in under it: what is seen there, and by how much it is open (over 0) or shut.
 */
vec3 ceiling(vec3 w, out vec4 gap) {
  vec2 blows = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), across = vec2(-blows.y, blows.x), p = w.xz / (max(w.y, 0.0) + 0.24), s = normalize(own.uTo[0].xz + 1e-5);
  // (longer along the wind than across it, and they go with it)
  p = vec2(dot(p, blows) * 0.75, dot(p, across) * 1.25) + vec2(flex.eye.w * 0.003 + 11.0, 5.0); s = vec2(dot(s, blows) * 0.75, dot(s, across) * 1.25);
  float k = hangs(p), turned = clamp((k - hangs(p + 0.3 * s)) * 4.5, -1.0, 1.0), thick = smoothstep(0.32, 0.68, k), dark = own.cloudLit.w, much = 0.35 + 0.65 * dark, side = towards(w), low = smoothstep(0.62, 0.02, w.y);
  vec3 clear = skyAlong(w), lit = own.cloudLit.rgb * vec3(0.94, 0.98, 1.05), c = mix(own.cloudDim.rgb, own.cloudLit.rgb, 0.3) * mix(vec3(1.0), mix(vec3(1.35), mix(vec3(0.60), vec3(0.50, 0.51, 0.54), dark), thick) * (1.0 + 0.45 * turned), much);
  c += (clear + lit) * mix(0.32, 0.17, dark) * much * (1.0 - thick) * (1.0 - thick);
  c *= mix(0.80, 0.94, dark);
  // (towards a low sun it is thin here and there, and that burns)
  c += own.burns.rgb * ((0.08 + 0.92 * side * side) * (low * (0.06 + 0.7 * max(turned, 0.0)) + 0.8 * smoothstep(0.42, 0.24, k)));
  float open = 0.12 + own.burns.w * (0.06 + 0.82 * side * side), by = (0.125 - w.y - 0.3 * (k - 0.5)) * 13.0; vec3 burns = clear * mix(vec3(1.0), vec3(1.12, 0.66, 0.26), own.burns.w * side) * 1.15;
  // (what hangs just over that has the light of it on it)
  c = mix(c, burns * 0.7, open * smoothstep(-2.6, 0.2, by) * 0.6);
  gap = vec4(mix(c, burns, open), by);
  return c;
}
vec3 overcast(vec3 w) { vec4 gap; vec3 c = ceiling(w, gap); return mix(c, gap.rgb, smoothstep(-0.6, 0.6, gap.w)); }
/** The sky as it is that way, shut or not. */
vec3 overhead(vec3 w) { float shut = smoothstep(0.1, 0.75, own.cloudDim.w); return shut <= 0.0 ? skyAlong(w) : shut >= 1.0 ? overcast(w) : mix(skyAlong(w), overcast(w), shut); }
`;
/** What the ground is pressed by, from the same pictures as in the other looks. */
const PRESSED = `layout(set = 1, binding = 7) uniform highp sampler2D uMarks; layout(set = 1, binding = 8) uniform highp sampler2DArray uPressed;\n${MARKS_GLSL}`;
/** How much of the frost the sun has left on what faces so (`FROST_GLSL` of the other looks), and its colour. */
const FROST = /* glsl */ `
const vec3 RIMED = vec3(0.74, 0.80, 0.88);
float frostLeft(vec3 way, vec3 at) { return own.fallen.x * (1.0 - smoothstep(0.22, 0.55, own.fallen.y * flexHills(at) * max(dot(way, flex.sunTo.xyz), 0.0))); }
`;
const ground = /* glsl */ `${HEAD}${OWN}${LIT}${LAIN}${SKY}${FROST}${PRESSED}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 to; layout(location = 2) in uvec4 grid; layout(location = 3) in vec4 ways; layout(location = 4) in uvec4 kind; layout(location = 5) in vec4 other;
layout(location = 6) in vec4 lies; layout(location = 7) in vec4 nextLies; layout(location = 8) in vec4 lands; layout(location = 9) in vec4 nextLands;
layout(location = 10) in vec4 tile; // where its corner is in plan, metres along a square, and which level that is
/** How far a place has gone to the next level, by where a regular net has it. */
float gone(vec2 place) { vec2 d = place - own.net.xy; return clamp((sqrt(dot(d, d) + own.net.z * own.net.z) / (own.net.w * tile.z) - 0.74) / 0.26, 0.0, 1.0); }
vec3 facing(vec2 xz) { return vec3(xz.x, sqrt(max(1.0 - dot(xz, xz), 0.0)), xz.y); }
vec3 surface(uint k, float t) { k *= 3u; return mix(tints[k].rgb, tints[k + 1u].rgb, t) * tints[k + 2u].rgb; }
void main() {
  float t = gone(tile.xy + vec2(grid.xy) * tile.z);
  vec3 m = mix(at, to, t); m.xz += tile.xy;
  // (a blade that something trod on is gone into the ground where it stood)
  if (kind.w > 0u && own.fallen.z > 0.5) m = mix(m, to + vec3(tile.x, 0.0, tile.y), smoothstep(0.04, 0.3, pressedAt(to.xz + tile.xy)));
  gl_Position = flex.clip * vec4(m, 1.0);
  vec3 way = normalize(mix(facing(ways.xy), facing(ways.zw), t));
  vec3 color = mix(surface(kind.x, other.x), 0.5 * (surface(kind.y, other.y) + surface(kind.z, other.y)), t);
  float some = mix(other.x, other.y, t), blades = mix(tints[kind.x * 3u].a, 0.5 * (tints[kind.y * 3u].a + tints[kind.z * 3u].a), t); vec4 l = mix(lies, nextLies, t), o = mix(lands, nextLands, t);
  float roof = step(0.001, l.y);
  // (a meadow is not one green: where it is dry it is light and goes to gold, where it is lush dark and to blue, a field at a time)
  color *= mix(vec3(1.0), mix(vec3(0.76, 0.86, 1.02), vec3(1.24, 1.14, 0.98), smoothstep(0.22, 0.78, some)), blades);
  // wet earth is dark; and where water stands it is as bright as the sky it looks up to
  float wet = clamp(max(flex.lying.z * roof, l.w), 0.0, 1.0); color *= 1.0 - 0.4 * wet * (1.0 - 0.5 * blades);
  // (in a print there is the ground as it is under what fell on it)
  vec3 under = color; float room = 0.012;
  // snow lies on what is level
  float white = smoothstep(0.45, 0.7, min(color.r, min(color.g, color.b)));
  if (own.fallen.x > 0.0) {
    // hard frost: on every blade, and of the rest on what grows more than on earth, a patch at a time
    float s = frostLeft(way, m) * (kind.w > 0u ? 1.0 : smoothstep(0.2, 0.6, way.y)) * min(1.0, l.y * ${n(FOLD * 1.2)}); s *= kind.w > 0u ? 0.6 : mix(0.3, 0.52, blades) * (0.4 + 1.1 * uneven(m.xz * 0.45));
    color = mix(color, RIMED, min(s, 0.85)), under *= 1.0 - 0.2 * s;
  }
  if (flex.lying.x > 0.0) {
    float on = flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y + (l.x - 0.5) * ${n(2 * RAGGED)}), deep = flex.lying.x * on * smoothstep(0.6, 0.8, way.y) * l.y * ${n(FOLD)}, lie = smoothstep(0.012, 0.05, deep);
    color = mix(color, vec3(0.80, 0.86, 0.94), lie), white = max(white, lie); under = mix(under, vec3(0.74, 0.80, 0.88), smoothstep(0.012, 0.05, deep * 0.45)), room = max(room, 0.85 * deep);
  }
  color *= 1.0 - 0.22 * white, under *= 1.0 - 0.22 * white;
  // (far off and seen flat, all that goes up and down in it is drawn together into bars: there it is one field, in a few broad tones. Near by it lies as it lies, from wherever one looks)
  vec3 look = normalize(m - flex.eye.xyz), lying = way; float flat_ = (1.0 - smoothstep(0.05, 0.24, abs(dot(way, look)))) * smoothstep(25.0, 90.0, distance(m, flex.eye.xyz));
  way = normalize(mix(way, vec3(0.0, 1.0, 0.0), 0.75 * flat_ * smoothstep(0.85, 0.97, way.y)));
  // (blades turn to the light, and it comes through them. That is seen along the ground, where they stand one before the other: from above one looks down between them, where it is dim, 0.89 of the sky and 0.92 of the sun
  // as the pictures have it that other looks lay there. Were all of it turned however it is seen, a meadow would be the lighter beside theirs the lower the sun is)
  bool stands = kind.w > 0u; float grown = blades * (1.0 - white), into = stands ? 0.0 : smoothstep(0.05, 0.75, abs(dot(way, look))); vec3 lies_ = way; way = normalize(way + flex.sunTo.xyz * 0.45 * grown * (1.0 - into));
  shine(color, m, way, mix(0.35, 1.0, o.x) * (1.0 - 0.11 * grown * into), stands ? 0.6 : 0.0, 1.0 - 0.08 * grown * into, stands ? 0.08 : mix(0.25, 0.85, smoothstep(0.92, 0.6, lies_.y)) * (1.0 - 0.8 * flat_));
  // (bare ground in the wet mirrors what is low in the sky, in puddles some steps wide)
  float pools = 0.5 + 0.3 * sin(m.x * 0.62 + 1.4 * sin(m.z * 0.37)) + 0.2 * sin(m.z * 0.83 + m.x * 0.31), gloss = wet * (1.0 - blades) * (1.0 - white) * mix(smoothstep(0.5, 0.85, 0.72 * pools + 0.14 + 0.7 * l.w), 0.19 + 0.6 * l.w, flat_);
  if (gloss > 0.1) {
    vec3 back = reflect(look, way); back = normalize(vec3(back.x, max(back.y, 0.02), back.z));
    vec3 seen = overhead(back);
    float part = (gloss - 0.1) * 1.1 * (0.05 + 0.5 * pow(1.0 - clamp(-dot(look, way), 0.0, 1.0), 4.0)) * mix(0.35, 1.0, o.x);
    vShade.rgb = mix(vShade.rgb, flexAir(seen, m), part); vSun.rgb *= 1.0 - part;
  }
  // (a blade of grass stands across what the cloth is laid along: it is a triangle as it is)
  vAt = vec4(m, stands ? 0.0 : 1.0); if (stands) vPlace += flex.sunTo.xyz * 0.12;
  lain(m - flex.eye.xyz, lying, passes(m));
  vU1 = vec4(clamp(under / max(color, vec3(0.01)), 0.0, 4.0), 0.0), vV1 = vec4(room, 0.0, 0.0, 0.0); // (what a print asks for, for the cloth of the ground has no use of the two)
}`;
/** What stands on the ground: a mesh, and where it stands. */
const MOVED = /* glsl */ `
layout(location = 0) in vec3 at; layout(location = 1) in vec4 sway;
layout(location = 5) in vec4 foot;  // where it stands, and how far it is turned
layout(location = 6) in vec4 how;   // how large it is; how its upright leans along x and z; where between its two colours it is
layout(location = 7) in vec4 about; // how much of the sky is shut out over it; moss; from how many metres of the eye on it has this shape; the first of its paints, and behind the point how high its mesh is, in 128 m
layout(location = 2) in float until; // to how many metres; less than nothing where no other shape comes after that
/** How much of it there is where the eye is now: before a shape gives way to the next that one grows within it, and then it goes back into that. Less than nothing for one that grows from its middle, where the other hides it, and not from its foot. */
float grownNow() {
  float d = distance(foot.xyz, flex.eye.xyz), comes = about.z > 0.0 ? clamp((d / about.z - 0.86) / 0.14, 0.0, 1.0) : 1.0, goes = clamp((d / abs(until) - 0.86) / 0.14, 0.0, 1.0);
  if (comes <= 0.0 || goes >= 1.0) return 0.0;
  if (comes < 1.0) return comes < 0.5 ? -0.65 - comes * 0.7 : 1.0;
  return until < 0.0 ? 1.0 - goes * goes : goes > 0.5 ? (goes - 0.5) * 0.7 - 1.0 : 1.0;
}
vec2 spin; vec3 up;
vec3 turned(vec3 v) {
  v = vec3(spin.x * v.x + spin.y * v.z, v.y, spin.x * v.z - spin.y * v.x);
  vec3 axis = vec3(up.z, 0.0, -up.x), w = cross(axis, v);
  return v + w + cross(axis, w) / (1.0 + up.y);
}
vec3 placed() {
  spin = vec2(cos(foot.w), sin(foot.w)), up = normalize(vec3(how.y, 1.0, how.z));
  // (one that hides in the other keeps its foot on the ground, and is only thinner there)
  float now = grownNow(), grown = abs(now), middle = 0.6 * fract(about.w) * 128.0;
  vec3 p = turned(now < 0.0 ? vec3(at.x * grown, min(at.y, mix(middle, at.y, grown)), at.z * grown) : at * grown) * how.x, by = vec3(0.0);
  if (sway.x + sway.y > 0.0) {
    float t = flex.eye.w, q = sway.z * 6.2831853, speed = length(flex.wind.xy), force = speed / 17.0 * flexGust(foot.xz);
    float lean = sway.x * 2.0 * force * (0.86 + 0.2 * sin(t * 1.7 + q) + 0.1 * sin(t * 3.1 + q * 2.7)), side = sway.x * 0.32 * force * sin(t * 1.3 + q * 1.9);
    vec2 to = flex.wind.xy / max(speed, 1e-4);
    by.xz = (to * lean + vec2(-to.y, to.x) * side) * how.x; float high = max(p.y, 0.01), l = min(length(by.xz) / high, 0.8);
    by.y = -high * l * l * 0.5;
    by += sway.y * 0.25 * how.x * min(0.1 + force, 1.3) * vec3(sin(t * 5.3 + q * 5.0 + foot.x), 0.7 * sin(t * 4.1 + q * 3.0 + foot.z), cos(t * 4.7 + q * 7.0));
  }
  return foot.xyz + p + by;
}
`;
/** The year of one plant, which is a little before or behind that of the next: between which seasons it is, and how far. */
const YEAR = /* glsl */ `
vec3 yearOf() { float y = own.more.z - 0.5 + (how.w - 0.5) * 0.26; y -= floor(y * 0.25) * 4.0; return vec3(floor(y), mod(floor(y) + 1.0, 4.0), fract(y)); }
`;
const thing = /* glsl */ `${HEAD}${OWN}${LIT}${MOVED}${YEAR}${FROST}${PRESSED}
layout(location = 3) in vec4 faces; // and in the last of it 1 for a shape that is all of one lump
layout(location = 4) in vec4 tint;
layout(location = 9) flat out float vLeft;
void main() {
  vec3 m = placed(), way = turned(faces.xyz);
  // (grass that something trod on lies flat)
  if (own.fallen.z > 0.5 && about.y < 0.0) m.y = foot.y + (m.y - foot.y) * (1.0 - 0.92 * smoothstep(0.04, 0.3, pressedAt(foot.xz)));
  gl_Position = flex.clip * vec4(m, 1.0);
  int k = (int(about.w) + int(tint.w * 255.0 + 0.5)) * 5; vec4 what = paints[k + 4]; float one = sway.w;
  vec3 y = yearOf(); vec4 a = paints[k + int(y.x)], b = paints[k + int(y.y)];
  vec3 color = mix(a.rgb, b.rgb, smoothstep(0.22, 0.78, y.z + (one - 0.5) * 0.36)) * mix(vec3(1.0), what.rgb, how.w) * tint.rgb * (255.0 / 128.0);
  vLeft = mix(a.a, b.a, smoothstep(0.32, 0.68, y.z)) - one * 0.98 - 0.01;
  color *= 1.0 + vec3(0.07, 0.0, -0.08) * (one * 2.0 - 1.0);
  bool leaf = what.a == 1.0;
  // (what is low and thin is lit as the ground is that it covers)
  // (and a field of it is not one tone: it is lighter and darker some steps on; and what of it stands up catches a light that comes from the side, while its feet are in the dark)
  float tip = 0.0;
  if (about.y < 0.0) {
    way = normalize(mix(way, vec3(0.0, 1.0, 0.0), 0.65)), tip = clamp(at.y / max(fract(about.w) * 128.0, 0.05), 0.0, 1.0), tip *= tip;
    float dry = smoothstep(0.28, 0.72, 0.65 * uneven(foot.xz * 0.11) + 0.35 * uneven(foot.zx * 0.31 + 9.0)); tip *= tip * (0.15 + 0.85 * dry) * smoothstep(0.3, 1.0, one + 0.35 * dry);
    color *= mix(vec3(0.76, 0.86, 1.02), vec3(1.24, 1.14, 0.98), dry);
  }
  if (about.y > 0.0) color = mix(color, vec3(0.09, 0.115, 0.027) * (0.7 + 0.6 * one), smoothstep(0.45, 0.6, way.y * 0.6 + about.y * 0.45 + (one - 0.5) * 0.3) * min(1.0, about.y * 1.6));
  float wet = flex.lying.z; color *= 1.0 - (leaf ? 0.12 : 0.35) * wet;
  // (what is one lump from afar stands for many boughs that look up, however steep its sides are)
  float lump = faces.w * float(leaf), boughs = lump * clamp(0.55 + 0.7 * way.y + 0.3 * (one - 0.5), 0.0, 0.92), pale = 0.0;
  if (own.fallen.x > 0.0) pale = frostLeft(vec3(0.0, 1.0, 0.0), foot.xyz) * clamp(${RIMED_TO('m.y - foot.y')}, lump > 0.0 ? 1.0 : leaf ? 0.6 : 0.0, 1.0) * (lump > 0.0 ? 0.2 + 0.6 * boughs : min(0.8, 0.08 + 0.4 * smoothstep(-0.1, 0.8, way.y) + (about.y < 0.0 ? 0.45 * clamp(at.y / max(fract(about.w) * 128.0, 0.05), 0.0, 1.0) : 0.0))) * (0.7 + 0.5 * one), color = mix(color, RIMED, pale);
  if (flex.lying.x > 0.0) {
    float on = flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y), deep = flex.lying.x * on * smoothstep(leaf ? 0.25 : 0.35, leaf ? 0.7 : 0.75, way.y) * 3.0;
    float lie = smoothstep(0.012, 0.07, deep + (one - 0.5) * 0.06 * min(1.0, deep * 20.0)); lie = max(lie, boughs * smoothstep(0.0, 0.05, flex.lying.x * on)); color = mix(color, vec3(0.80, 0.86, 0.94) * (0.93 + 0.12 * one), lie), pale = max(pale, lie), tip *= 1.0 - smoothstep(0.0, 0.02, flex.lying.x * on);
  }
  if (about.y < 0.0 && leaf) way = normalize(way + flex.sunTo.xyz * 0.45);
  float high = clamp((m.y - foot.y) * 0.12, 0.0, 1.0), open = 1.0 - about.x * (1.0 - high) * mix(0.2, 0.6, smoothstep(40.0, 120.0, distance(m, flex.eye.xyz))), sun = 1.0;
  if (leaf) {
    // (a crown is a body: the sky is more open to its top than to its foot, whichever way a piece of it lies. And its skin stands for leaves that shut out some of the sky from one another)
    float tall = fract(about.w) * 128.0, body = smoothstep(1.5, 5.0, tall * how.x) * 0.9; vec3 out_ = normalize(turned(vec3(at.x, (at.y - 0.6 * tall) * 1.4, at.z)) + vec3(0.0, 1e-3, 0.0));
    open *= mix(0.95, (0.58 + 0.32 * smoothstep(-0.7, 0.7, out_.y)) * mix(1.0, 0.82, smoothstep(40.0, 120.0, distance(m, flex.eye.xyz))), body);
    // (white ground and white boughs throw light at one another)
    open = mix(open, 1.0, 0.7 * lump * pale);
  }
  if (leaf || fract(about.w) * 128.0 * how.x < 1.2) takes = 0.5;
  shine(color, m, way, open, leaf ? 0.3 : 0.0, sun, about.y < 0.0 ? 0.15 : leaf ? 0.4 : 0.8);
  // (a crown is no wall: light goes on from leaf to leaf, and so its side away from the sun has nearly as much of it as the other, and more where one looks towards the sun. No crown throws a shade on itself, for none has a hole that light comes
  // in by: whether the sun is there is asked where it comes in)
  if (leaf && about.y >= 0.0) {
    float ahead = max(dot(normalize(m - flex.eye.xyz), flex.sunTo.xyz), 0.0);
    vSun = vec4(vSun.rgb * vec3(${natureOf({ kind: 'leaf' }).through.slice(1).map((v) => n(0.5 + 0.5 * v)).join(', ')}), 1.195 + 0.3 * ahead * ahead * ahead), vShade.w = -1.0 - 2.0 * how.x * max(-dot(turned(vec3(at.x, at.y - 0.6 * fract(about.w) * 128.0, at.z)), flex.sunTo.xyz), 0.0);
  }
  if (tip > 0.0) {
    float burns = own.burns.w * smoothstep(0.1, 0.75, own.cloudDim.w) * tip;
    vShade.rgb = mix(vShade.rgb, flexAir(dot(color, vec3(0.45, 0.8, 0.25)) * vec3(1.0, 0.95, 0.12) * own.burns.rgb * 8.0, m), 0.8 * burns), vSun.w += 0.6 * tip * smoothstep(0.5, 0.15, flex.sunTo.y);
  }
  if (what.a == 2.0) vShade.rgb += flexAir(color * 1.7, m) - flexAir(vec3(0.0), m);
  // (its shadow is that of a coarser shape: what looks at the sun is not in the shade of its own)
  if (leaf) vPlace += flex.sunTo.xyz * min(0.55, 0.04 * how.x * length(at) + 0.02);
  // (no two that are alike have the cloth alike; and it does not sway with the boughs)
  vAt = vec4(at * how.x + fract(vec3(foot.x * 0.37, foot.z * 0.53, foot.x * 0.19 + foot.z * 0.71)) * 40.0, about.y < 0.0 ? 0.0 : 0.7);
  mat3 axes = mat3(turned(vec3(1.0, 0.0, 0.0)), turned(vec3(0.0, 1.0, 0.0)), turned(vec3(0.0, 0.0, 1.0)));
  lay((m - flex.eye.xyz) * axes, faces.xyz, 1.0, vec2(1.0), passes(m));
}`;
/** What throws a shadow, and nothing of how it looks: `clip` is the way into the map. */
const cast = /* glsl */ `${HEAD}${OWN}${MOVED}${YEAR}
layout(push_constant) uniform Map { mat4 clip; } map;
layout(location = 4) in vec4 tint;
layout(location = 0) flat out float vLeft;
void main() {
  gl_Position = map.clip * vec4(placed(), 1.0);
  int k = (int(about.w) + int(tint.w * 255.0 + 0.5)) * 5; vec3 y = yearOf();
  vLeft = mix(paints[k + int(y.x)].a, paints[k + int(y.y)].a, smoothstep(0.32, 0.68, y.z)) - sway.w * 0.98 - 0.01;
}`;
const thin = `#version 450\nlayout(location = 0) flat in float vLeft; void main() { if (vLeft < 0.0) discard; }`.slice(13);
/** What a pixel finds of the cloth: of one laying of it, and of two where the one gives way to the other. */
const CLOTHED = /* glsl */ `
layout(set = 1, binding = 3) uniform sampler2D facetCloth;
layout(location = 0) in vec4 vAt;
layout(location = 1) flat in vec4 vU0; layout(location = 2) flat in vec3 vV0; layout(location = 3) flat in vec4 vU1; layout(location = 4) flat in vec4 vV1; layout(location = 10) flat in vec2 vMuch;
const float WIDE = ${n(CLOTH)};
/** From a pixel of the cloth to the middle of its triangle, by what it tells of that. */
vec2 heart(vec2 c) { return (c * 255.0 - ${n(HERE)}) * (WIDE / float(textureSize(facetCloth, 0).x)); }
/** From this pixel to the place that its triangle goes by, in pixels along x and y; and to where it asks whether the sun is there. */
vec2 to, by;
/** And at an edge where that on the other side asks it, with how much of the pixel is that one's. */
vec2 by2; float other = 0.0;
/** Those two places on the cloth. */
vec2 mid, mid2;
/** Three numbers a triangle has for itself, -1 to 1; and its tone without paint. */
vec3 lot; float bare, warm;
vec3 lots(vec2 at) { return sin(vec3(dot(at, vec2(8.0, 3.0)), dot(at, vec2(-4.0, 9.0)), dot(at, vec2(7.0, -8.0))) * (6.2831853 / WIDE) + vec3(0.0, 2.1, 4.4)); }
vec2 going(vec2 a, vec2 off) { vec2 x = dFdx(a), y = dFdy(a); float det = x.x * y.y - y.x * x.y; return clamp(vec2(y.y * off.x - y.x * off.y, x.x * off.y - x.y * off.x) / (abs(det) < 1e-9 ? 1e-9 : det), -200.0, 200.0); }
/** The same for the one triangle under this pixel, where the picture between two of its points has something of two. */
vec2 middle(vec2 a) { vec2 at = fract(a / WIDE) * float(textureSize(facetCloth, 0).x); ivec2 p = ivec2(at) & (textureSize(facetCloth, 0) - 1); return heart(texelFetch(facetCloth, p, 0).ba) + (floor(at) + 0.5 - at) * (WIDE / float(textureSize(facetCloth, 0).x)); }
/** At an edge: the middle of the triangle on its other side, \`p\` being that of the nearest point of the picture; and how much of this pixel is that one's. (By the nearest point alone an edge goes in square steps; by how much the picture has of each it is a line.) */
float beyond(vec2 a, vec2 off, vec2 p, out vec2 q) {
  float n = float(textureSize(facetCloth, 0).x), one = WIDE / n; vec2 base = (floor(a / one - 0.5) + 0.5) * one - a; vec4 x = (textureGather(facetCloth, a / WIDE, 2) * 255.0 - ${n(HERE)}) * one + base.x + vec4(0.0, one, one, 0.0), y = (textureGather(facetCloth, a / WIDE, 3) * 255.0 - ${n(HERE)}) * one + base.y + vec4(one, one, 0.0, 0.0);
  vec4 dx = x - p.x, dy = y - p.y, far = dx * dx + dy * dy; int i = far.x > far.y ? 0 : 1, k = far.z > far.w ? 2 : 3; if (far[k] > far[i]) i = k;
  vec2 d = vec2(dx[i], dy[i]); q = p + d; if (far[i] < 0.01) return 0.0;
  return clamp((dot(off - p, d) / far[i] - 0.5) / clamp(max(length(dFdx(a)), length(dFdy(a))) / one, 0.05, 2.0) + 0.5, 0.0, 1.0);
}
/** Whether this pixel or the one beside it lies on an edge; not where triangles are so small that there is little else. */
bool seam(vec2 a, vec2 off) { vec2 w = fwidth(a + off), s = fwidth(a); return w.x + w.y > 0.06 && s.x + s.y < 0.3; }
/** How warm a triangle is, by where on the cloth it has its middle: the next is of another warmth. */
float warmth(vec2 at) { return 0.2 * sin(dot(at, vec2(${n(7)}, ${n(5)})) * (6.2831853 / WIDE)) + 0.12 * sin(dot(at, vec2(-${n(9)}, ${n(13)})) * (6.2831853 / WIDE) + 1.0); }
vec2 toneOf(vec2 c, float warm) { return vec2(1.0 + (c.x * ${n(255 / 128)} - 1.0) * vMuch.x + (c.y - ${n(128 / 255)}) * ${n(2 * PAINT)} * vMuch.y, warm * vMuch.x); }
/** How light it is on the screen beside what lies there, 1 for as light, and how warm. \`two\`: whether the second laying is looked at, and \`part\`: how much there is of it. */
vec2 cloth(bool two, float part) {
  vec2 a = vec2(dot(vAt.xyz, vU0.xyz) + vU0.w, dot(vAt.xyz, vV0)), at = a; vec4 c = texture(facetCloth, a / WIDE, ${n(SHARP)}); c.ba = heart(c.ba); vec2 off = c.ba;
  to = going(a, off); vec3 tone = vec3(c.rg, warmth(a + off)); lot = lots(a + off);
  if (two) {
    vec2 b = vec2(dot(vAt.xyz, vU1.xyz) + vU1.w, dot(vAt.xyz, vV1.xyz)); vec4 d = texture(facetCloth, b / WIDE, ${n(SHARP)}); d.ba = heart(d.ba);
    // (in the shade or not is asked by the triangle of which there is more)
    vec2 far = going(b, d.ba); by = part > 0.5 ? far : to; if (part > 0.5) at = b, off = d.ba;
    to = mix(to, far, part); tone = mix(tone, vec3(d.rg, warmth(b + d.ba)), part), lot = mix(lot, lots(b + d.ba), part);
  } else by = to;
  bare = tone.x * ${n(255 / 128)}, warm = tone.z;
  mid = at + off;
  // (half way between the middles of two that lie in the light there may be shade, and the edge between them would be a dotted line)
  if (seam(at, off)) { vec2 p = middle(at), q; other = beyond(at, off, p, q), by = going(at, p), by2 = going(at, q), mid = at + p, mid2 = at + q; if (!two) lot = lots(at + p); }
  // (where tones melt a triangle is in the shade whole, or lets its pixels ask for themselves: half way to its middle would be a shadow in stripes)
  float whole = step(0.4, vAt.w); to *= vAt.w, by *= whole, by2 *= whole;
  return toneOf(tone.xy, tone.z);
}
#ifdef GROUND
layout(set = 1, binding = 6) uniform sampler2D facetGround; // the same picture, looked at along the ground
/** How the cloth lies in one of its sizes, 0 the smallest: each is turned another way and has a shift of its own. */
mat2 turnOf(float size) { float a = 0.7 + 2.4 * size, c = cos(a), s = sin(a); return mat2(c, s, -s, c) / (SMALL * exp2(2.0 * size)); }
/** One size of it at a place on the ground, metres: its tone, its paint and how warm it is; and how far its middle is, metres. */
vec3 oneOf(float size, vec2 p, vec2 x, vec2 y, out vec2 off, out vec2 a, out mat2 m) {
  // (it comes round again every ${CLOTH} of its points, and those stand in rows, more or less: so it is bent, slowly and never twice in the same way, by a quarter of its size at the most in one place and drawn out as much in another)
  m = turnOf(size); a = m * p + fract(vec2(0.618034, 0.754878) * (size + 1.0)) * WIDE; vec2 k = a.yx * vec2(0.231, 0.187) + vec2(1.0, 4.0), l = a.yx * vec2(0.071, 0.083) + vec2(2.0, 0.5), bent = cos(k) * vec2(0.24, 0.26) + cos(l) * vec2(0.20, 0.22);
  a += sin(k) * vec2(1.04, 1.39) + sin(l) * vec2(2.82, 2.65); m = mat2(1.0, bent.y, bent.x, 1.0) * m; vec4 c = textureGrad(facetGround, a / WIDE, m * x / WIDE, m * y / WIDE); off = heart(c.ba);
  // (some of its tone, and how warm it is, goes by where in the world it is: with waves much longer than a triangle light and dark would lie in rows. No picture keeps that calm where a triangle is but a point or two high, so there it is left out)
  vec2 mid = a + off, u = m * x, v = m * y; float own_ = 1.0 - smoothstep(0.15, 0.6, sqrt(max(dot(u, u), dot(v, v)))); vec3 of = own_ * sin(vec3(dot(mid, vec2(4.31, 2.17)), dot(mid, vec2(-2.53, 4.37)), dot(mid, vec2(3.93, -3.21)))); off = inverse(m) * off;
  return vec3((1.0 - 0.25 * own_) * (c.r * ${n(255 / 128)} - 1.0) + 0.05 * (of.x + of.y), c.g - ${n(128 / 255)}, 0.08 * of.x + 0.21 * of.z);
}
/**
 * The same as \`cloth\` for the ground. Near by there is one size of triangles. Farther off larger ones come through as slowly as the small ones melt, which is over when those are but a few points of the picture; and as long as there are small ones, each has the tone of the larger that its middle lies in:
 * so nothing grows, slides or gives way to another before the eye. All goes by how far off a place is, and not by how one looks at it.
 */
vec2 painted() {
  vec2 p = vec2(dot(vAt.xyz, vU0.xyz), dot(vAt.xyz, vV0)), x = dFdx(p), y = dFdy(p), off, a; mat2 m; float far = max(0.5 * log2(distance(vAt.xyz, flex.eye.xyz) * 1.732 / (abs(flex.projection[1][1]) * NEAR)), 0.0), size = floor(far), t = far - size; t = t * t * (3.0 - 2.0 * t);
  vec3 tone = oneOf(size, p, x, y, off, a, m); vec2 mine = off; if (size < 0.5) tone *= vMuch.xyx;
  if (t > 0.0) { vec2 next, b; mat2 o; vec2 at = off * (1.0 - t); vec3 large = oneOf(size + 1.0, p + at, x, y, next, b, o); tone = tone * (1.0 - t * t) + large * t * (2.0 - t), off = at + next * t; }
  bare = 1.0 + tone.x, warm = tone.z;
  mat2 back = inverse(mat2(x, y) + mat2(1e-9, 0.0, 0.0, 1e-9)); to = clamp(back * off, -200.0, 200.0);
  // (the smallest are in the shade whole. Where they melt one after the other lets its pixels ask for themselves; larger ones all do, for their sides would be steps)
  by = by2 = vec2(0.0);
  if (size < 0.5 && vAt.w > 0.4) {
    vec2 mid_ = a + m * mine;
    if (fract(dot(floor(mid_ * 8.0 + 0.5), vec2(0.38196, 0.23607))) >= t) {
      by = clamp(back * mine, -200.0, 200.0);
      if (seam(a, m * mine)) { vec2 one = middle(a), q; other = beyond(a, m * mine, one, q); mat2 n = inverse(m); by = clamp(back * (n * one), -200.0, 200.0), by2 = clamp(back * (n * q), -200.0, 200.0); }
    }
  }
  to *= vAt.w;
  return vec2(1.0 + tone.x + tone.y * ${n(2 * PAINT)}, warm);
}
#endif
vec3 there(vec3 v) { return v + dFdx(v) * to.x + dFdy(v) * to.y; }
vec4 there(vec4 v) { return v + dFdx(v) * to.x + dFdy(v) * to.y; }
/** A colour there: it goes only so far from what it is here, or a triangle that is larger than those of the mesh would be anything. */
vec3 there(vec3 v, float by) { vec3 d = there(v) - v; v = max(v, vec3(0.0)); vec3 most = by * v / max(abs(d), vec3(1e-7)); return v + d * min(1.0, min(most.x, min(most.y, most.z))); }
vec3 told(vec3 c, vec2 t) { return c * t.x * t.x * (1.0 + vec3(0.30, 0.02, -0.34) * t.y); }
`;
const solid = /* glsl */ `${HEAD}#ifdef FLEX_FRAGMENT
#ifdef GROUND
const float SMALL = ${n(SMALL)}, NEAR = ${n(NEAR)};
#endif
${CLOTHED}
#ifdef MARKED
${PRESSED}
#endif
layout(location = 5) in vec4 vShade; layout(location = 6) in vec4 vSun; layout(location = 7) in vec3 vWay; layout(location = 8) in vec3 vPlace; layout(location = 11) in vec3 vNear;
layout(location = 0) out vec4 color0;
#ifdef INK
layout(location = 1) out vec4 color1;
#endif
#ifdef FALLS
layout(location = 9) flat in float vLeft;
#endif
void main() {
#ifdef FALLS
  if (vLeft < 0.0) discard;
#endif
#ifdef GROUND
  vec2 tone = painted();
#else
  vec2 tone = cloth(vV1.w > 0.004, vV1.w);
#endif
  // (a leaf that stands across what its cloth is laid along would go by a place far off)
  if (vSun.w > 0.0) { vec3 off = dFdx(vPlace) * to.x + dFdy(vPlace) * to.y; float k = min(1.0, 1.2 / (length(vV0) * length(off) + 1e-6)); to *= k, by *= k, by2 *= k; }
  vec3 face = normalize(cross(dFdx(vPlace), dFdy(vPlace))), way = normalize(there(vWay)); if (dot(face, flex.eye.xyz - vPlace) < 0.0) face = -face;
  bool leaf = vSun.w > 0.0;
  // (a leaf has two sides, and no two leaves lie alike)
  if (leaf && dot(way, face) < 0.0) way = reflect(way, face);
  float off = tone.y * (leaf ? 1.0 : 0.3);
  vec3 n = normalize(mix(way, face, vShade.w < 0.0 ? 0.4 : vShade.w)), color = there(vShade.rgb, 0.5) * (1.0 + 0.8 * off + 0.5 * dot(n - way, normalize(vec3(flex.sunTo.x, 0.6, flex.sunTo.z) + 1e-4)));
#ifdef MARKED
  Mark mark = Mark(0.0, 0.0, 0.0, vec3(0.0)); if (vAt.w > 0.5) mark = markedAt(vPlace, way, normalize(flex.eye.xyz - vPlace), flex.sunTo.xyz, vV1.x, dFdx(vPlace.xz), dFdy(vPlace.xz));
  vec3 level_ = n, trod = mix(vec3(1.0), vU1.rgb, smoothstep(0.1, 0.35, mark.deep)); n = normalize(n + mark.way);
  color *= trod * (1.0 + 0.5 * dot(n - level_, normalize(vec3(flex.sunTo.x, 0.6, flex.sunTo.z) + 1e-4))) * (1.0 - max(mark.deep, 0.0) * (0.4 * smoothstep(0.0, 0.06, mark.most) + 0.15 * smoothstep(0.06, 0.2, mark.most)));
#endif
  float l = dot(n, flex.sunTo.xyz) + off, lit = vSun.w > 1.0 ? vSun.w - 1.0 + 0.16 * max(l, 0.0) : max(l, 0.0) + vSun.w * max(-l, 0.0);
  vec3 sun = there(vSun.rgb, 0.5) * lit;
#ifdef MARKED
  sun *= trod * (1.0 - mark.pit);
#endif
  if (sun.r + sun.g + sun.b > 1e-5) {
    vec3 from = vPlace + flex.sunTo.xyz * (max(-1.0 - vShade.w, 0.0) + 0.01 + 0.004 / gl_FragCoord.w), x = dFdx(vPlace), y = dFdy(vPlace); if (l < 0.0) n = -n;
    // (a triangle is in the sun or it is not, by its middle)
    float shines = other < 0.995 ? flexMapped(from + x * by.x + y * by.y, n) : 0.0; if (other > 0.005) shines = mix(shines, flexMapped(from + x * by2.x + y * by2.y, n), other);
    // (through leaves some of it comes all the same, and the less the lower it stands: it has more of them to go through)
    color += sun * mix(vSun.w > 1.0 ? 0.3 * smoothstep(0.1, 0.5, flex.sunTo.y) : 0.0, 1.0, shines);
  }
  // (a fire does not shine on all of them alike: some catch it, and the dark is left between)
  if (vNear.r > 0.0) { float k = smoothstep(0.86, 1.18, bare); color += there(vNear, 0.5) * (0.12 + 1.8 * k * k); }
  color0 = flexOut(told(color, tone), 1.0);
#ifdef INK
  color1 = flexInk(way, 0u);
#endif
}
#endif`;
const sky = /* glsl */ `${HEAD}${OWN}${SKY}${CLOUDS}
${LAID}
layout(location = 0) in vec3 at; layout(location = 1) in vec2 on;
layout(location = 5) out vec3 vShade; layout(location = 6) out vec3 vWay; layout(location = 7) out vec4 vGap;
layout(location = 8) out vec3 vThrough; layout(location = 9) out vec4 vAir; // what the air leaves of a cloud there, and adds to it; and how much cloud there is about
void main() {
  gl_Position = flex.projection * vec4(mat3(flex.view) * at, 1.0); gl_Position.z = 0.0; vWay = at;
  vec3 w = normalize(vec3(at.x, max(at.y, 0.0), at.z) + vec3(0.0, 1e-5, 0.0)), color = skyAlong(w);
  // (a shut sky is a ceiling of cloud. Where it is open the light of the edge of the world comes through the wet air)
  float shut = smoothstep(0.1, 0.75, own.cloudDim.w); vec4 gap = vec4(0.0, 0.0, 0.0, -9.0); vec3 clear = color;
  if (shut > 0.0) color = mix(clear, ceiling(w, gap), shut), gap.rgb = mix(clear, gap.rgb, shut);
  vShade = max(mix(flexAir(color, flex.eye.xyz + w * 1e6), color, 0.7 * shut * smoothstep(0.02, 0.4, w.y)), vec3(0.0)); vGap = vec4(max(mix(flexAir(gap.rgb, flex.eye.xyz + w * 1e6), gap.rgb, 0.8 * shut), vec3(0.0)), gap.w);
  vec3 far = flex.eye.xyz + w * 1e6, none = flexAir(vec3(0.0), far); vThrough = flexAir(vec3(1.0), far) - none; vAir = vec4(none, 0.0);
  vec3 aside = normalize(vec3(-w.z, 1e-4, w.x)), over = cross(w, aside);
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398, r = (i & 1) == 0 ? 0.045 : 0.09; vAir.w = max(vAir.w, cloudsSeen(normalize(w + (aside * cos(a) + over * sin(a)) * r)).a); }
  vAir.w = max(vAir.w, cloudsSeen(w).a) * (1.0 - shut);
  // (the second laying is for the light round a sun or a moon, and is that of a ceiling as soon as there is one)
  float fine = own.cloudDim.w > 0.1 ? 1.4 : 2.3; vAt = vec4(on, 0.0, 1.0); vU0 = vec4(1.0, 0.0, 0.0, 0.0); vV0 = vec3(0.0, 1.0, 0.0); vU1 = vec4(fine, 0.0, 0.0, 7.3); vV1 = vec4(0.0, fine, 0.0, 0.0); vMuch = vec2(0.6, 0.16);
}`;
/** Water: as bright as what it mirrors, the sky, its clouds, or land and trees round it; and where one looks down into it, of its bed and of its own colour. */
const water = /* glsl */ `${HEAD}${OWN}${LAMPS}${LAID}${SKY}${CLOUDS}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 to; layout(location = 2) in uvec4 grid; layout(location = 3) in vec4 flow; // how it runs, in 8 m/s; how deep it is, now and on the next level, as d / (4 + d)
layout(location = 4) in uvec4 kind; layout(location = 6) in vec4 round0; layout(location = 7) in vec4 round1; layout(location = 8) in vec4 trees;
layout(location = 10) in vec4 tile;
layout(location = 5) out vec3 vShade; layout(location = 6) out vec3 vMirrored; layout(location = 7) out vec4 vSun; layout(location = 8) out vec4 vDark; layout(location = 9) out vec3 vGold; layout(location = 11) out vec3 vNear;
layout(location = 12) out vec4 vHow; layout(location = 13) out vec4 vRound; layout(location = 14) out vec4 vFoam; // as in the pixels' text
float gone(vec2 place) { vec2 d = place - own.net.xy; return clamp((sqrt(dot(d, d) + own.net.z * own.net.z) / (own.net.w * tile.z) - 0.74) / 0.26, 0.0, 1.0); }
/** How high a wave stands at a place: few and long, as triangles can show them; none far off, where a triangle is as large as one. */
float wave(vec2 p, float much) {
  float t = flex.eye.w; vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), s = vec2(-w.y, w.x);
  return much * (sin(dot(p, w) * 0.37 - t * 1.9) * 0.5 + sin(dot(p, w * 0.8 + s * 0.6) * 0.71 - t * 2.6) * 0.3 + sin(dot(p, w * 0.7 - s * 0.7) * 1.13 - t * 3.3) * 0.2);
}
/** How water leans there with waves some ten to thirty metres long, which many triangles share: light and dark lie on it in broad bands, and do not go from one triangle to the next. */
vec2 swell(vec2 p) {
  float t = flex.eye.w; vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), s = vec2(-w.y, w.x), b = w * 0.8 + s * 0.6, c = w * 0.75 - s * 0.66;
  return w * cos(dot(p, w) * 0.21 - t * 1.0 + 1.3 * sin(dot(p, s) * 0.09)) * 0.45 + b * cos(dot(p, b) * 0.37 - t * 1.4) * 0.33 + c * cos(dot(p, c) * 0.59 - t * 1.8) * 0.22;
}
void main() {
  float t = gone(tile.xy + vec2(grid.xy) * tile.z);
  vec3 p = mix(at, to, t); p.xz += tile.xy;
  float blows = length(flex.wind.xy), high = own.waves.x * (1.0 - smoothstep(50.0, 150.0, distance(p.xz, flex.eye.xz)));
  p.y += wave(p.xz, high) + own.waves.y;
  gl_Position = flex.clip * vec4(p, 1.0);
  vec2 deeps = 4.0 * flow.zw / max(1.0 - flow.zw, 1e-3);
  float deep = max(mix(deeps.x, deeps.y, t) + own.waves.y, 0.0), runs = length(flow.xy) * 8.0, of = float(kind.x);
  // (seen so flat that they are stripes, all of them lean alike and are of one tone)
  vec3 m = p; float even = smoothstep(0.04, 0.2, abs(m.y - flex.eye.y) / max(distance(m, flex.eye.xyz), 0.1)); 
  // (how much it moves at all: a pond is calm, and of next to one tone with what lies beside it; what runs or is blown about is lively)
  float lively = clamp(max(runs * 0.4 - 0.15, own.waves.x * (of < 0.5 ? 2.2 : 1.4)), 0.0, 1.0); vec2 tone = mix(vec2(0.5), vec2(kind.zw) / 255.0, even * lively);
  // ice: on what is still first, on what runs last, and on a sea late
  float h = clamp(m.y / 300.0, 0.0, 9.999), still = m.y > 5.0 ? max(0.0, mix(own.ices[int(h) / 4][int(h) % 4], own.ices[(int(h) + 1) / 4][(int(h) + 1) % 4], fract(h))) : own.ices[0].x;
  float ice = still <= 0.0 ? 0.0 : of < 0.5 ? still * 0.75 - 0.42 - 0.25 * smoothstep(0.0, 25.0, deep) : of > 1.5 && of < 2.5 ? still - 0.08 - 0.3 * runs : still - 0.13 * smoothstep(0.3, 14.0, deep);
  vec3 look = normalize(m - flex.eye.xyz), run = normalize(vec3(flow.x * 0.5, 1.0, flow.y * 0.5)), back = reflect(look, run); back = normalize(vec3(back.x, max(back.y, 0.015), back.z));
  float face = clamp(-dot(look, run), 0.0, 1.0);
  vec3 sunny = flex.sun.rgb * max(flex.sunTo.y, 0.0) * flexClouds(m) * flexHills(m) * 0.32, light = flexSky(vec3(0.0, 1.0, 0.0)) + sunny;
  // what is there where it looks were it still: sky, and whether a cloud
  float shut = smoothstep(0.1, 0.75, own.cloudDim.w); vec3 seen = shut >= 1.0 ? vec3(0.0) : skyAlong(normalize(back + vec3(0.0, 0.03, 0.0)));
  if (shut < 1.0) { vec4 c = cloudsSeen(normalize(back + vec3(0.0, 0.05, 0.0))); seen = seen * (1.0 - c.a) + c.rgb; }
  if (shut > 0.0) seen = mix(seen, overcast(back), shut);
  vMirrored = max(flexAir(seen, m), vec3(0.0));
  // or what stands round it: so high, dark in its own shade, and with the sun on it gold
  float turnTo = (atan(back.z, back.x) / 6.2831853 + 1.0) * 8.0, u = fract(turnTo); int i = int(turnTo) % 8, k = (i + 1) % 8;
  float stands = mix(i < 4 ? round0[i] : round1[i - 4], k < 4 ? round0[k] : round1[k - 4], u), up = back.y / max(length(back.xz), 1e-3);
  stands = stands / max(1.0 - stands, 0.02);
  vec3 far = m + back * 60.0; vDark = vec4(max(flexAir(mix(vec3(0.075, 0.085, 0.06), vec3(0.030, 0.050, 0.020), trees.x) * flexSky(vec3(0.0, 1.0, 0.0)), far), vec3(0.0)), 0.0015 + 0.0026 * min(blows, 20.0) * (of < 0.5 ? 1.0 : 0.6) + 0.02 * min(runs * runs, 4.0));
  vGold = max(flexAir(vDark.rgb + mix(vec3(0.11, 0.10, 0.065), vec3(0.15, 0.13, 0.03), trees.x) * flex.sun.rgb * smoothstep(0.0, 0.08, flex.sunTo.y) * flexClouds(m) * flexHills(far) * clamp(0.45 - 0.7 * dot(normalize(back.xz + 1e-5), flex.sunTo.xz), 0.0, 1.0), far) - flexAir(vDark.rgb, far), vec3(0.0));
  // (a lamp lights what is in it, and lies on it as a light)
  light += lamps(m, vec3(0.0, 1.0, 0.0)) * 0.4; vNear = vec3(0.0);
  for (int l = 0; l < int(flex.count.y); l++) { vec3 to, of_ = lampAt(l, m, to); vNear += of_ * 5.0 * pow(max(dot(back, to), 0.0), 36.0); }
  // down into it: the bed, less and less of it, and what it is itself
  uint b0 = kind.y * 3u; vec3 bed = mix(tints[b0].rgb, tints[b0 + 1u].rgb, tone.x) * tints[b0 + 2u].rgb, left; float into = deep / sqrt(1.0 - (1.0 - face * face) * 0.565);
  // (a stream brings the yellow of its soil with it, which takes the blue: these numbers are those of the other looks, in liquid.ts and manners.ts)
  float soil = of > 1.5 && of < 2.5 ? smoothstep(0.35, 0.6, own.tint.b / max(max(own.tint.r, own.tint.g), 1e-3)) : 0.0; vec3 hue = mix(own.tint.rgb, dot(own.tint.rgb, vec3(0.21, 0.72, 0.07)) * vec3(0.92, 1.05, 0.55), 0.75 * soil);
  left = exp(-own.takes.rgb * (into + deep) - own.takes.w * into - vec3(0.02, 0.06, 0.28) * soil * min(into, 40.0));
  vec3 color = mix(hue * 0.9, bed, left) * light * (1.0 + (tone.x - 0.5) * 0.24);
  // white: where a shore is run up on, where it runs hard, and what a gale tears off
  float beat = 0.5 + 0.5 * sin(flex.eye.w * 0.8 + tone.x * 5.0), white = of < 0.5 ? smoothstep(0.5, 0.1, deep) * step(0.35, tone.y + 0.35 * beat) * clamp(own.waves.x * 8.0, 0.0, 1.0) : 0.0;
  // (where waves break they come in in rows, one behind the other, by the beat that the other looks have; how far the shore is is guessed from how deep it is)
  if (of < 1.5 && ice <= 0.0) {
    float surf = own.waves.w * (of < 0.5 ? 1.0 : 0.3), row = deep * 14.0 / (1.6 + 6.5 * surf) + flex.eye.w * floor(600.0 / (3.2 + 2.6 * surf) + 0.5) / 600.0 + 0.45 * sin(m.x * 0.11 + 1.7 * sin(m.z * 0.07)) + 0.45 * sin(m.z * 0.13 + 1.3 * sin(m.x * 0.06)), f = fract(row);
    white = max(white, smoothstep(2.6 * surf + 0.1, 0.8 * surf + 0.03, deep) * smoothstep(0.02, 0.4, surf) * smoothstep(0.85, 0.1, f) * smoothstep(0.0, 0.05, f));
  }
  if (runs > 1.6) {
    // (in streaks along the way it runs, which go with it)
    vec2 q = flow.xy * 8.0 / runs; float along = dot(m.xz, q) * 0.42 - flex.eye.w * min(runs, 5.0) * 0.42, beside = dot(m.xz, vec2(-q.y, q.x)) * 1.3, streak = 0.5 + 0.28 * sin(beside + 1.4 * sin(along * 0.45)) + 0.22 * sin(along + beside * 0.6) + 0.5 * (tone.x - 0.5);
    white = max(white, (0.35 + 0.4 * tone.y) * smoothstep(1.6, 3.0, runs) * smoothstep(-0.12, 0.12, streak - 0.98 + 0.34 * smoothstep(1.6, 5.0, runs)));
  }
  // (that on the crests, a few side by side, not one here and one there)
  white = max(white, of < 1.5 && own.waves.z > 0.0 ? smoothstep(-0.12, 0.12, wave(m.xz, 0.75) + 0.3 * tone.x - 1.0 + 1.5 * own.waves.z) * (0.55 + 0.35 * tone.y) * smoothstep(0.5, 2.0, deep) : 0.0);
  vFoam = vec4(max(flexAir(light * 0.8, m), vec3(0.0)), white * step(ice, 0.0));
  // how much of it mirrors; how the waves lean, and each of its triangles besides; and how much of a flash there is
  vHow = vec4(1.0, ice > 0.0 ? vec2(0.0) : swell(m.xz) * ((0.003 + 0.0035 * min(blows, 14.0)) * even * (1.0 - smoothstep(60.0, 220.0, distance(m, flex.eye.xyz)))), flexClouds(m) * flexHills(m));
  if (ice > 0.0) {
    // (the wind sweeps it: snow lies on it in drifts across the wind, and between them it is bare, dark where it is clear and light where it is cracked)
    vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6); float along = dot(m.xz, w), side = dot(m.xz, vec2(-w.y, w.x)), swept = 0.5 + 0.3 * sin(along * 0.13 + 1.7 * sin(side * 0.045)) + 0.2 * sin(along * 0.31 + side * 0.11);
    vec3 cold = mix(vec3(0.12, 0.25, 0.38), vec3(0.44, 0.60, 0.72), tone.x * tone.x), snow = vec3(0.70, 0.79, 0.92);
    float lies = flex.lying.x * (flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y));
    cold = mix(cold, snow, step(1.0 - 0.62 * smoothstep(0.0, 0.25, lies), 0.75 * swept + 0.25 * tone.y)); color = cold * light * (0.8 + 0.34 * tone.y), vHow.x = 0.6;
  }
  // (what of all that is the sun's: a pixel asks whether a tree stands in its way)
  sunny /= max(light, vec3(1e-6)); vSun = vec4(max(flexAir(color, m) - flexAir(color * (1.0 - sunny), m), vec3(0.0)), sunny.g);
  vShade = max(flexAir(color, m), vec3(0.0)); vRound = vec4(stands, up, ice > 0.0 ? 0.0 : even * lively, ice > 0.0 ? 0.0 : (1.0 - even) * (0.08 + 0.014 * min(blows, 14.0)));
  vAt = vec4(m, 1.0); lay(m - flex.eye.xyz, vec3(0.0, 1.0, 0.0), 1.0, mix(vec2(0.5, 0.3), vec2(1.0, 0.7), ice > 0.0 ? 1.0 : lively), passes(m));
}`;
/** Water that comes down a fall, and what leaps up at its foot: its triangles stand still, and the light and the dark of them run down as fast as water falls. */
const tumble = /* glsl */ `${HEAD}${OWN}${LIT}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 mid; layout(location = 2) in vec3 way; layout(location = 3) in vec2 down; layout(location = 4) in vec2 tone;
void main() {
  float time = flex.eye.w, h = clamp(mid.y / 300.0, 0.0, 9.999), ice = smoothstep(0.35, 0.75, mix(own.ices[int(h) / 4][int(h) % 4], own.ices[(int(h) + 1) / 4][(int(h) + 1) % 4], fract(h)));
  vec3 p = at, m = mid, n = way; float light, thin = 0.0;
  if (tone.y > 0.5) {
    // (one leaps, grows less as it goes, and leaps anew)
    float k = fract(time / down.x + down.y), t = k * down.x * 2.0; vec3 go = way * t - vec3(0.0, 4.905 * t * t, 0.0);
    p = mid + (at - mid) * (ice > 0.5 ? 0.0 : 1.0 - 0.75 * k) + go; m = mid + go; n = normalize(vec3(way.x * 0.4, 1.0, way.z * 0.4)); light = 0.95 + 0.3 * tone.x;
  } else {
    float left = time - down.x, run = sin(left * 5.2 + tone.x * 2.6) * 0.55 + sin(left * 8.7 + mid.x * 0.7 + mid.z * 0.9) * 0.45;
    thin = clamp(0.5 - 0.35 * run * (1.0 - ice) - 0.9 * (tone.x - 0.5), 0.0, 1.0); light = 0.8 + 0.3 * tone.x + 0.1 * run * (1.0 - ice);
  }
  gl_Position = flex.clip * vec4(p, 1.0);
  // (white where it is torn, of the water's own colour where it is whole, which is above; and hung with ice)
  float torn = tone.y > 0.5 ? 1.0 : smoothstep(0.1, 1.1, down.x + 0.5 * (tone.x - 0.5));
  vec3 color = mix(mix(own.tint.rgb * 0.5, vec3(0.62, 0.72, 0.76), 0.35 + 0.3 * light), vec3(0.8, 0.86, 0.88), torn);
  // (and where it is thin, dark with what is behind it)
  color = mix(color, color * vec3(0.4, 0.56, 0.68), 0.85 * thin * thin);
  color = mix(color, mix(vec3(0.42, 0.58, 0.68), vec3(0.74, 0.83, 0.88), tone.x), ice) * light;
  shine(color, m, n, 0.9, 0.55, 1.0, 0.0); vPlace = p;
  vAt = vec4(p, 0.0); lay(p - flex.eye.xyz, n, 1.0, vec2(1.0), passes(p));
}`;
/**
 * Water in its pixels. Each of its triangles takes one tone of what it mirrors from where it leans to: of the sky and its clouds, or of what stands round it, which is dark or has the sun on it, crown beside crown.
 * They lean with waves that many of them share, so what is mirrored lies there as one shape; each leans besides for itself, by as much as the water moves.
 */
const wet = /* glsl */ `${HEAD}#ifdef FLEX_FRAGMENT
${OWN}${CLOTHED}
layout(location = 5) in vec3 vShade; // of its bed, and its own
layout(location = 6) in vec3 vMirrored; layout(location = 7) in vec4 vSun; /* what of that is the sun's; and how much of the light is */ layout(location = 8) in vec4 vDark; layout(location = 9) in vec3 vGold; layout(location = 11) in vec3 vNear;
layout(location = 12) in vec4 vHow;  // how much of it mirrors; how it leans with its waves; how much of the sun there is
layout(location = 13) in vec4 vRound; // how high stands what is round it, and how high it looks, both as a slope; how lively it is; how much it is roughened by waves too far off to be told one by one
layout(location = 14) in vec4 vFoam; // where it is white, of what colour, and how much of it there is
layout(location = 0) out vec4 color0;
#ifdef INK
layout(location = 1) out vec4 color1;
#endif
void main() {
  vec2 tone = cloth(vV1.w > 0.004, vV1.w); to = by;
  // (what a triangle has for itself, about -1 to 1: by its tone and by how warm that is)
  vec2 own_ = vec2((bare - 1.0) * 6.0, warm * 3.5);
  vec3 look = normalize(there(vAt.xyz) - flex.eye.xyz); vec4 how = there(vHow), round_ = vec4(there(vRound.xyz), vRound.w); vec2 lean = how.yz + own_ * (0.0015 + 0.022 * round_.z);
  vec3 way = normalize(vec3(lean.x, 1.0, lean.y)), back = reflect(look, way); back.y = max(back.y, 0.01);
  float up = back.y / length(back.xz), white = vFoam.w > 0.02 ? 0.62 * smoothstep(0.36, 0.56, there(vFoam.wwww).x + 0.22 * own_.x) : 0.0;
  // (of the many little faces that the wind makes of it those that look at the eye are the ones it sees: rough water mirrors less)
  float rough = vDark.w, mu = clamp(-dot(look, way), 0.03, 1.0); mu = min(mu + rough / (sqrt(rough) + mu), 1.0); float dull = 1.0 - mu;
  float mirror = (own.tint.w + (1.0 - own.tint.w) * dull * dull * dull * dull * dull / (1.0 + 6.0 * rough)) * vHow.x * (1.0 - white);
  // (the sky is deeper the higher one looks into it)
  vec3 seen = there(vMirrored, 0.5) * exp2(-clamp(up - round_.y + 1.6 * round_.w, -0.5, 1.0) * vec3(2.2, 1.5, 0.9));
  // (crowns, one higher than the next; and between those with the sun on them some in the shade of others)
  float soft = 0.07 + 0.6 * round_.w;
  if (round_.x * 1.3 + soft > up) {
    float side = atan(back.z, back.x), crown = 0.5 + 0.5 * sin(side * 19.0 + 1.3 * sin(side * 7.0)), lit = 0.5 + 0.5 * sin(side * 11.0 + 4.0);
    seen = mix(seen, max(there(vDark.rgb) + there(vGold) * smoothstep(0.3, 0.7, lit), vec3(0.0)), (1.0 - 3.0 * round_.w) * smoothstep(-soft, soft, round_.x * (0.85 + 0.35 * crown) - up));
  }
  // (a tree on the bank throws its shadow over the water too: a triangle is in it or is not, by its middle)
  float hidden = 0.0;
  if (vSun.r + vSun.g + vSun.b > 1e-5) {
    vec3 x = dFdx(vAt.xyz), y = dFdy(vAt.xyz), n = vec3(0.0, 1.0, 0.0);
    hidden = other < 0.995 ? 1.0 - flexMapped(vAt.xyz + x * by.x + y * by.y, n) : 0.0; if (other > 0.005) hidden = mix(hidden, 1.0 - flexMapped(vAt.xyz + x * by2.x + y * by2.y, n), other);
  }
  // (and towards the sun some flash, which lean a little more than the rest)
  if (vHow.w > 0.0) seen += flex.sun.rgb * vHow.w * (1.0 - hidden) * step(round_.x, up) * pow(max(dot(normalize(back + vec3(own_, 0.0).xzy * 0.06), flex.sunTo.xyz), 0.0), 220.0) * 2.5;
  vec3 color = max(there(vShade, 0.5) - there(vSun.rgb, 0.5) * hidden, vec3(0.0)); if (white > 0.0) color = mix(color, there(vFoam.rgb, 0.5) * (1.0 - vSun.w * hidden), white);
  color = mix(color, seen, mirror); if (vNear.r > 0.0) color += there(vNear, 0.5) * mirror * smoothstep(-0.5, 0.7, own_.x) * 1.7;
  color0 = flexOut(told(color, tone), 1.0);
#ifdef INK
  color1 = vec4(0.5, 0.5, 0.0, 1.0);
#endif
}
#endif`;
/** What is told whole at the corners: the sky. */
const plain = /* glsl */ `${HEAD}#ifdef FLEX_FRAGMENT
${CLOTHED}
layout(location = 5) in vec3 vShade;
#ifdef AIR
${OWN}${CLOUDS}
layout(location = 6) in vec3 vWay; layout(location = 7) in vec4 vGap; // what is seen where a shut sky is open, and how much it is
layout(location = 8) in vec3 vThrough; layout(location = 9) in vec4 vAir;
#endif
layout(location = 0) out vec4 color0;
#ifdef INK
layout(location = 1) out vec4 color1;
#endif
#ifdef AIR
/** Which way in the sky a place on the cloth is (onOf in src/facet/dome.ts, the other way round), so that a triangle asks the same of all its pixels. */
vec3 heaven(vec2 on) { vec2 a = on / ${n(SKIED)}; float r = dot(a, a); return vec3(2.0 * a.x, 1.0 - r, 2.0 * a.y) / (1.0 + r); }
/** What cloud there is over the heart of a triangle, and not at one point of it. */
vec4 cloudsOver(vec3 w) { vec3 x = normalize(vec3(-w.z, 1e-4, w.x)) * 0.009, y = cross(w, x); return 0.5 * (cloudsSeen(w + x + 0.4 * y) + cloudsSeen(w - x - 0.4 * y)); }
/** The clouds: triangles of their own that lie before those of the sky, smaller, for a heap is told by its outline. \`p\`: its middle on their cloth. */
vec4 cloudAt(vec2 p) { return cloudsOver(heaven((p - vec2(3.7, 11.1)) / ${n(CLOUDED)})); }
/** How many times as far off as it is wide a way in the sky is from a sun or a moon. */
float from(int i, vec3 w) { return max(distance(w, own.glowTo[i].xyz) / own.glowTo[i].w, 1.0); }
#endif
void main() {
#ifdef AIR
  // (round a sun and a moon the sky is the lighter the nearer to them, a triangle at a time; and the triangles are smaller there, or it would be one of them that shines)
  int many = int(own.went.w); float part = 0.0; vec3 here = normalize(vWay);
  for (int i = 0; i < many; i++) part = max(part, smoothstep(7.5, 5.0, from(i, here)));
  // (and under a shut sky, which has no blue in it to be of large pieces)
  part = max(part, smoothstep(0.1, 0.7, own.cloudDim.w)); vec2 tone = cloth(part > 0.0, part); vec3 color = there(vShade, 0.5), w = heaven(part > 0.5 ? (mid - vec2(vU1.w, 0.0)) / vU1.x : mid);
  // (its edge is ragged: one triangle is open and the next is not)
  if (vGap.w > -3.0) { vec4 gap = there(vGap); color = mix(color, max(gap.rgb, vec3(0.0)), smoothstep(-0.35, 0.35, gap.w + 4.0 * (bare - 1.0))); }
  for (int i = 0; i < many; i++) { float r = from(i, w); color += own.glowOf[i].rgb * pow(r, -own.glowOf[i].w) * smoothstep(12.0, 3.0, r); }
  // (a triangle is cloud or sky, by what there is at its middle, and seldom half of either)
  color = told(color, tone);
  if (vAir.w > 0.0) {
    vec2 on = vAt.xy * ${n(CLOUDED)} + vec2(3.7, 11.1), p = middle(on), q; vec4 s = texture(facetCloth, on / WIDE, ${n(SHARP)}); float beside = beyond(on, heart(s.ba), p, q); vec4 c = beside < 0.995 ? cloudAt(on + p) : vec4(0.0); if (beside > 0.005) c = mix(c, cloudAt(on + q), beside);
    if (c.a > 0.004) color = mix(color, told(c.rgb / c.a * vThrough + vAir.rgb, toneOf(s.rg, warmth(on + p))), mix(c.a, smoothstep(0.15, 0.85, c.a), 0.6) * smoothstep(0.75, 0.1, own.cloudDim.w));
  }
#else
  vec3 color = told(there(vShade, 0.5), cloth(vV1.w > 0.004, vV1.w));
#endif
  color0 = flexOut(color, 1.0);
#ifdef INK
  color1 = vec4(0.5, 0.5, 0.0, 1.0);
#endif
}
#endif`;

/** Flat pieces that light comes through, told whole: a way in the sky (w 0) or a place (w 1), and a colour that is already less by as much as it lets through. */
const veil = /* glsl */ `${HEAD}${OWN}${CLOUDS}
layout(location = 0) in vec4 at; layout(location = 1) in vec4 color;
layout(location = 0) flat out vec4 vVeil;
void main() {
  gl_Position = at.w > 0.5 ? flex.clip * vec4(at.xyz, 1.0) : flex.projection * vec4(mat3(flex.view) * at.xyz, 1.0);
  gl_Position.z = at.w < 0.5 ? 0.0 : clamp(gl_Position.z, 1e-9 * gl_Position.w, gl_Position.w);
  // (told is the light it adds: what hides next to nothing may still shine)
  float left = at.w < 0.5 ? 1.0 - cloudsSeen(normalize(at.xyz)).a : 1.0, hides = max(color.a, 0.04); vVeil = vec4(color.rgb / hides, hides * left);
}`;
/**
 * What falls, or drifts: a splinter each, in a box that goes with the eye and comes round. There are three such boxes one in another, each
 * larger, so that a drop far off is one of a few long ones and not one of thousands.
 */
const fall = /* glsl */ `${HEAD}
layout(push_constant) uniform Falls {
  vec4 goes;   // metres a second, and how long a splinter is, metres
  vec4 gone;   // how far it has all come, metres, and how wide a splinter is
  vec4 hue;    // its colour in white light, and how much it hides
  vec4 how;    // how far it sways; whether it turns over (a flake, and 2 of snow); whether it glows; how many there are in a box
} falls;
layout(location = 0) flat out vec4 vVeil;
uint thrown(uint s, uint p) { uint h = s ^ (p * 0x27d4eb2du); h = (h ^ (h >> 15)) * 0x85ebca6bu; h = (h ^ (h >> 13)) * 0xc2b2ae35u; return h ^ (h >> 16); }
void main() {
  int which = gl_VertexIndex / 3, corner = gl_VertexIndex % 3, box = which / int(falls.how.w);
  uint h = thrown(77u, uint(which)), g = thrown(h, 3u);
  vec3 chance = vec3(h & 1023u, h >> 10 & 1023u, h >> 20 & 1023u) / 1023.0, more = vec3(g & 1023u, g >> 10 & 1023u, g >> 20 & 1023u) / 1023.0;
  float wide = box == 0 ? 9.0 : box == 1 ? 27.0 : 81.0, big = box == 0 ? 1.0 : box == 1 ? 2.2 : 5.0, time = flex.eye.w;
  vec3 p = (fract(chance + (falls.gone.xyz - flex.eye.xyz) / wide) - 0.5) * wide, turn = 6.2831853 * more;
  p += falls.how.x * vec3(sin(time * (0.9 + more.x) + turn.x), 0.35 * sin(time * 1.7 + turn.y), cos(time * (1.3 - 0.5 * more.x) + turn.z));
  float off = max(abs(p.x), max(abs(p.y), abs(p.z))) / wide, far = length(p), there = smoothstep(0.5, 0.42, off) * smoothstep(0.6, 1.6, far);
  // (what the next smaller box holds is not this one's)
  if (box > 0) there *= smoothstep(0.13, 0.2, off);
  vec3 at = flex.eye.xyz + p, away = p / max(far, 1e-3), a;
  if (falls.how.y > 0.5) {
    // a flake is a triangle that tumbles; one of snow is as small as it is close by, and farther off, where one stands for many, larger
    float grows = falls.how.y > 1.5 ? mix(0.2, 1.0, smoothstep(0.1, 0.9, off * 2.0)) : 1.0, s = turn.x + time * (more.y - 0.5) * 3.0, t = turn.y + time * (more.z - 0.5) * 2.4; vec3 u = vec3(cos(s), sin(s) * cos(t), sin(s) * sin(t)), v = normalize(cross(u, vec3(sin(t), cos(s), cos(t)) + 1e-3)); float c = float(corner) * 2.0944 + more.x;
    a = (u * cos(c) + v * sin(c)) * falls.gone.w * big * grows * (0.6 + 0.8 * more.y);
  } else {
    vec3 go = normalize(falls.goes.xyz), side = normalize(cross(go, away) + vec3(1e-5, 0.0, 0.0));
    a = corner == 0 ? -go * falls.goes.w * big : corner == 1 ? side * falls.gone.w * big * 0.5 : -side * falls.gone.w * big * 0.5 + go * falls.goes.w * big * 0.1;
  }
  vec3 light = flexSky(vec3(0.0, 1.0, 0.0)) + 0.4 * flex.sun.rgb, c = falls.how.z > 0.5 ? falls.hue.rgb * (0.7 + 0.5 * sin(time * 5.0 + turn.z)) / flex.tone.x : falls.hue.rgb * light * (0.82 + 0.36 * more.z);
  gl_Position = flex.clip * vec4(at + a, 1.0);
  if (there < 0.02 || which / int(falls.how.w) > 2) gl_Position = vec4(0.0, 0.0, -1.0, 1.0);
  there *= falls.hue.w; vVeil = vec4(max(flexAir(c, at), vec3(0.0)), there);
}`;
const veiled = /* glsl */ `${HEAD}
layout(location = 0) flat in vec4 vVeil;
layout(location = 0) out vec4 color0;
void main() { color0 = flexOut(vVeil.rgb, vVeil.a); }`;

export interface Facet { name: string; stage: 'vert' | 'frag'; text: string; defines?: string[] }
const both = (name: string, text: string, ...more: string[]): Facet[] => [{ name: `${name}_frag`, stage: 'frag', text, defines: more }, { name: `${name}_ink_frag`, stage: 'frag', text, defines: ['INK', ...more] }];
export const FACETS: Facet[] = [{ name: 'ground_vert', stage: 'vert', text: ground }, ...both('land', solid, 'GROUND'), ...both('trod', solid, 'GROUND', 'MARKED'), ...both('solid', solid), { name: 'thing_vert', stage: 'vert', text: thing }, ...both('thin', solid, 'FALLS'), { name: 'cast_vert', stage: 'vert', text: cast }, { name: 'cast_frag', stage: 'frag', text: thin }, { name: 'sky_vert', stage: 'vert', text: sky }, { name: 'tumble_vert', stage: 'vert', text: tumble }, { name: 'water_vert', stage: 'vert', text: water }, { name: 'veil_vert', stage: 'vert', text: veil }, { name: 'fall_vert', stage: 'vert', text: fall }, { name: 'veil_frag', stage: 'frag', text: veiled }, ...both('plain', plain), ...both('wet', wet), ...both('air', plain, 'AIR')];
/** By what the compiled shaders are known to be made of this text (`tests/shaders.test.ts`): it is written into their header. */
export const facetsOf = (): string => hash(0, JSON.stringify([FACETS, readFileSync(new URL('./flex/flex_frame.glsl', import.meta.url), 'utf8')]).replaceAll('\\r\\n', '\\n')).toString(16);
