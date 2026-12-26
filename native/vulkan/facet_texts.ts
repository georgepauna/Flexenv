// The text of the shaders that draw the look of flat triangles (`facets.cpp`). All of the light on a triangle is worked out at its first corner, which is no
// other triangle's, and goes flat to its pixels: they ask the shadow maps at one place and are done. So a picture costs what it has triangles, and
// next to nothing for being large.
import { readFileSync } from 'node:fs';
import { hash } from '../../src/rng';
import { SKY_GLSL } from '../../src/sky';
import { FOLD, RAGGED } from '../../src/mesh/tile';

const n = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));
/** What all of them are told beside the shared frame; `Told` in facets.cpp is the same in C++. */
const OWN = /* glsl */ `
layout(std140, set = 1, binding = 0) uniform Own {
  vec4 net;       // x and z of the eye, how high it is over the ground, and to how many of its squares a level is drawn
  vec4 uTo[2]; vec4 uLight[2];
  vec4 uSkyRay, uSkyMie, uSkyLost, uSkyNight, uSkyEdge, uOwnDay, uOwnEdge, uOwnDusk, uSkyMore;
  vec4 more;      // how bright the sky may get; how much light is kept in the shade; the rest of a day for the season, 0 to 4; how wet it is
  vec4 ices[3];   // ice on still water for every 300 m it lies over the sea
  vec4 tint, takes, waves; // a liquid's own colour, and how much one mirrors that is looked straight down on; how fast a metre of it takes light, by colour and all; how high waves stand, how much higher than its level it is just now, how much of it is white
  vec4 cloudLit, cloudDim; // the colour of cloud in the light, and out of it; how much of the sky it covers, how dark
  vec4 burns;     // the light of a low sun that comes in under a shut sky, and how low that sun is, 0 to 1
} own;
/** Three to a surface: its colour, and 1 where it is of blades that water sinks between; the colour it varies towards; what the season makes of both. After these, those of plants and stones. */
layout(std430, set = 1, binding = 1) readonly buffer Tints { vec4 tints[]; };
/** Five to a paint of what stands on the ground: its colour in the four seasons, and whether it is there then; what it varies towards beside that, and what it is (0 dull, 1 a leaf, 2 aglow, 3 ice). */
layout(std430, set = 1, binding = 2) readonly buffer Paints { vec4 paints[]; };
const float PI = 3.14159265;
`;
/** The frame's lamps, by the formula of the buildings' material (as in texts.ts): a wall and the ground at its foot are lit alike, and flicker in step. */
const LAMPS = /* glsl */ `
/** What of a lamp's light comes to a place, and which way it stands. */
vec3 lampAt(int i, vec3 at, out vec3 to) {
  FlexLamp l = flexLamps.lamp[i]; to = l.at.xyz - at; float d2 = dot(to, to), q = max(1.0 - d2 / (l.at.w * l.at.w), 0.0), t = flex.eye.w, ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)); to *= inversesqrt(max(d2, 1e-6));
  return l.light.rgb * (1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7))) * (q * q / (0.32 + d2 * 0.55));
}
vec3 lamps(vec3 at, vec3 way) {
  vec3 sum = vec3(0.0), to; int many = int(flex.count.y);
  for (int i = 0; i < many; i++) { vec3 light = lampAt(i, at, to); sum += light * max(dot(way, to) * 0.86 + 0.14, 0.0); }
  return sum;
}
`;
/** What light does to a triangle: worked out once for it. */
const LIT = /* glsl */ `${LAMPS}
layout(location = 0) flat out vec3 vShade; layout(location = 1) flat out vec3 vSun; layout(location = 2) flat out vec3 vMid; layout(location = 3) flat out vec3 vWay;
/** The one colour of a face: \`shut\` is how much of the sky is kept from it, \`through\` how much light comes through it from behind (a leaf), \`sun\` how much of the sun there is at all. */
void shine(vec3 color, vec3 at, vec3 way, float open, float through, float sun) {
  // (what light a face has and lacks is told apart by colour too: warm where the sun is, blue where only the sky is; and hills far off go blue before the air takes them)
  float day = smoothstep(0.95, 1.15, flex.sun.r / max(flex.sun.b, 1e-6)), away = smoothstep(300.0, 2600.0, distance(at, flex.eye.xyz)) * day;
  color = mix(color, (color * 0.35 + dot(color, vec3(0.25, 0.6, 0.15)) * 0.45) * vec3(0.42, 0.78, 1.35), 0.75 * away);
  // (greens a little duller than they are told: the gold of what the sun lights stands against them)
  color = mix(color, vec3(dot(color, vec3(0.25, 0.6, 0.15))), 0.16 * smoothstep(1.0, 1.4, color.g / max(color.r, 1e-4)));
  float l = dot(way, flex.sunTo.xyz), lit = max(l, 0.0) + through * max(-l, 0.0);
  // (in the shade nothing but the sky tells one face from the next: what looks towards the bright side of it is the lighter)
  vec3 sky = flexSky(way) * (1.0 + 0.32 * dot(way, normalize(vec3(flex.sunTo.x, 0.6, flex.sunTo.z) + 1e-4))) * open;
  // (what a low sun lights under a shut sky it lights from the side)
  sky *= mix(vec3(1.0), vec3(0.5, 0.65, 0.8), day);
  sky += own.burns.rgb * (0.12 + 0.88 * max(dot(way.xz, normalize(flex.sunTo.xz + 1e-5)), 0.0)) * open;
  // (what only the sky lights has lost its warmth: the dark of the paintings is blue. Where the sun comes to it, it has its own colour again)
  vec3 cool = mix(color, dot(color, vec3(0.25, 0.6, 0.15)) * vec3(0.42, 1.0, 1.6), 0.45), all = sky + flexSecond(way) * open, near = color * lamps(at, way), shade = cool * all + near;
  // (by day a face is lighter or darker by more than how it stands to the sun: strong light beside deep shade is what tells one triangle from the next)
  float gets = mix(lit, 1.12 * lit * sqrt(lit), day) * sun * flexClouds(at) * flexHills(at);
  vec3 light = near + mix(cool, color, smoothstep(0.0, 0.35, gets)) * all + color * flex.sun.rgb * mix(vec3(1.0), vec3(1.06, 0.97, 0.74), day) / PI * gets;
  vec3 dark = flexAir(shade, at);
  vShade = dark; vSun = flexAir(light, at) - dark; vMid = at; vWay = l >= 0.0 ? way : -way;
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
  // (deeper overhead by day than the air alone makes it: it is what the clouds stand against)
  return skyTold(airPhase(a, b, c, dot(w, own.uTo[0].xyz)) + airPhase(d, e, f, dot(w, own.uTo[1].xyz)), w, own.uTo[0].xyz) * mix(vec3(1.0), vec3(0.42, 0.62, 0.8), smoothstep(0.02, 0.6, w.y) * smoothstep(0.0, 0.2, own.uTo[0].y));
}
/** How much a way goes to the side where the sun stands, 0 to 1. */
float towards(vec3 w) { return max(dot(normalize(w.xz + 1e-5), normalize(own.uTo[0].xz + 1e-5)), 0.0); }
/** What burns in that gap: the clear sky behind it, deeper in colour the lower the sun. */
vec3 burning(vec3 w) { return skyAlong(w) * mix(vec3(1.0), vec3(1.12, 0.66, 0.26), own.burns.w * towards(w)) * 1.15; }
/**
 * How thick a shut sky is a way up, 0 where light comes through it to 1: long rolls that go with the wind, as large as triangles can show them; and how far it is open there,
 * for a sky is not shut to the edge of the world, and a low sun burns in under it.
 */
float rolls(vec3 w, out float open) {
  vec2 blows = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), p = w.xz / (w.y + 0.2);
  p = vec2(dot(p, blows), dot(p, vec2(-blows.y, blows.x))) + vec2(flex.eye.w * 0.004, 0.0);
  p += 0.55 * vec2(sin(p.y * 1.9 + 1.0), sin(p.x * 1.3 + 2.3));
  float k = 0.5 + 0.27 * sin(p.x * 2.3 + 0.7) + 0.23 * sin(p.y * 1.7 - p.x * 0.9 + 1.9) + 0.13 * sin(p.x * 4.1 + p.y * 3.3);
  open = smoothstep(0.2, 0.05, w.y + 0.14 * (k - 0.5)) * (0.12 + own.burns.w * (0.06 + 0.82 * towards(w) * towards(w)));
  return clamp(k, 0.0, 1.0);
}
/** A shut sky: a ceiling of cloud, dark where it hangs thick, and lit where it is thin by the sky over it. */
vec3 ceiling(vec3 w, float tone, out float open) {
  float thick = rolls(w, open), dark = own.cloudLit.w, thin = pow(1.0 - thick, 2.0) * (0.35 + 0.65 * dark);
  vec3 clear = skyAlong(w), c = mix(own.cloudDim.rgb, own.cloudLit.rgb, 0.25 + 0.3 * tone) * mix(1.0, mix(1.5, 0.42, thick), 0.35 + 0.65 * dark);
  return mix(c + (clear + own.cloudLit.rgb * vec3(0.8, 0.95, 1.2)) * mix(0.42, 0.24, dark) * thin, burning(w), open);
}
`;
const ground = /* glsl */ `${HEAD}${OWN}${LIT}${SKY}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 to; layout(location = 2) in uvec4 grid; layout(location = 3) in vec4 mid; layout(location = 4) in vec4 over; layout(location = 5) in vec4 ways;
layout(location = 6) in uvec4 kind; layout(location = 7) in uvec4 next; layout(location = 8) in vec4 lies; layout(location = 9) in vec4 nextLies; layout(location = 10) in vec4 lands; layout(location = 11) in vec4 nextLands;
layout(location = 12) in vec4 tile; // where its corner is in plan, metres along a square, and which level that is
/** How far a place has gone to the next level, by where a regular net has it. */
float gone(vec2 place) { vec2 d = place - own.net.xy; return clamp((sqrt(dot(d, d) + own.net.z * own.net.z) / (own.net.w * tile.z) - 0.74) / 0.26, 0.0, 1.0); }
vec3 facing(vec2 xz) { return vec3(xz.x, sqrt(max(1.0 - dot(xz, xz), 0.0)), xz.y); }
void main() {
  vec2 corner = tile.xy, place = corner + vec2(grid.xy) * tile.z;
  vec3 p = mix(at, to, gone(place)); p.xz += corner;
  gl_Position = flex.clip * vec4(p, 1.0);
  // (from here on it is of the triangle whose own corner this is)
  vec3 a = at + mid.xyz, b = at + over.xyz; a.xz += corner; b.xz += corner;
  float t = smoothstep(0.0, 0.92, gone(b.xz));
  vec3 m = mix(a, b, t), way = normalize(mix(facing(ways.xy), facing(ways.zw), t));
  uint k0 = kind.x * 3u, k1 = next.x * 3u; vec4 say = vec4(kind.yzw, 0.0) / 255.0, then = vec4(next.yzw, 0.0) / 255.0;
  vec3 c0 = mix(tints[k0].rgb, tints[k0 + 1u].rgb, say.z) * tints[k0 + 2u].rgb, c1 = mix(tints[k1].rgb, tints[k1 + 1u].rgb, then.z) * tints[k1 + 2u].rgb;
  vec2 tone = mix(say.xy, then.xy, t); vec4 l = mix(lies, nextLies, t), o = mix(lands, nextLands, t);
  vec3 color = toned(mix(c0, c1, t), tone, 0.26);
  float roof = step(0.001, l.y), blades = mix(tints[k0].a, tints[k1].a, t);
  // (a meadow is not one green: where it is dry it is light and goes to gold, where it is lush dark and to blue, a field at a time)
  color *= mix(vec3(1.0), mix(vec3(0.66, 0.77, 0.90), vec3(1.2, 1.08, 0.80), smoothstep(0.22, 0.78, mix(say.z, then.z, t))), blades);
  // wet earth is dark; and where water stands a triangle is as bright as the sky it looks up to
  float wet = clamp(max(flex.lying.z * roof, l.w), 0.0, 1.0); color *= 1.0 - 0.4 * wet * (1.0 - 0.5 * blades);
  // snow lies on what is level, one triangle at a time
  float white = smoothstep(0.45, 0.7, min(color.r, min(color.g, color.b)));
  if (flex.lying.x > 0.0) {
    float on = flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y + (l.x - 0.5) * ${n(2 * RAGGED)}), deep = flex.lying.x * on * smoothstep(0.6, 0.8, way.y) * l.y * ${n(FOLD)};
    float lie = smoothstep(0.012, 0.05, deep + (tone.x - 0.5) * 0.05 * min(1.0, deep * 20.0));
    color = mix(color, toned(vec3(0.80, 0.86, 0.94), tone, 0.14), lie), white = max(white, lie);
  }
  // (what is white has no colours to tell one triangle from the next: they lean each its own way instead, and are not so white that all are the same)
  color *= 1.0 - 0.22 * white; way = normalize(way + vec3(tone.x - 0.5, 0.0, tone.y - 0.5) * (0.1 + 0.32 * white));
  shine(color, m, way, mix(0.35, 1.0, o.x), 0.0, 1.0);
  // (bare ground in the wet mirrors what is low in the sky, in puddles some steps wide: were it one triangle here and one there, a wet field would be a chequer)
  float pools = 0.5 + 0.3 * sin(m.x * 0.62 + 1.4 * sin(m.z * 0.37)) + 0.2 * sin(m.z * 0.83 + m.x * 0.31), gloss = wet * (1.0 - blades) * (1.0 - white) * smoothstep(0.5, 0.85, 0.72 * pools + 0.28 * say.y + 0.7 * l.w);
  if (gloss > 0.02) {
    vec3 look = normalize(m - flex.eye.xyz), back = reflect(look, normalize(way + vec3(tone.y - 0.5, 0.0, tone.x - 0.5) * 0.16)); back = normalize(vec3(back.x, max(back.y, 0.02), back.z)); float open;
    vec3 seen = mix(skyAlong(back), ceiling(back, tone.x, open), smoothstep(0.1, 0.75, own.cloudDim.w));
    float part = gloss * (0.05 + 0.5 * pow(1.0 - clamp(-dot(look, way), 0.0, 1.0), 4.0)) * mix(0.35, 1.0, o.x);
    vShade = mix(vShade, flexAir(seen, m), part); vSun *= 1.0 - part;
  }
}`;
/** What stands on the ground: a mesh, and where it stands. */
const MOVED = /* glsl */ `
layout(location = 0) in vec3 at; layout(location = 1) in vec4 sway;
layout(location = 5) in vec4 foot;  // where it stands, and how far it is turned
layout(location = 6) in vec4 how;   // how large it is; how its upright leans along x and z; where between its two colours it is
layout(location = 7) in vec4 about; // how much of the sky is shut out over it; moss; how much of it there is by now (a level that comes or goes grows out of the other, or shrinks into it, and is told less than nothing: that is from its middle, where the other hides it, and not from its foot); the first of its paints, and behind the point how high its mesh is, in 128 m
vec2 spin; vec3 up;
vec3 turned(vec3 v) {
  v = vec3(spin.x * v.x + spin.y * v.z, v.y, spin.x * v.z - spin.y * v.x);
  vec3 axis = vec3(up.z, 0.0, -up.x), w = cross(axis, v);
  return v + w + cross(axis, w) / (1.0 + up.y);
}
vec3 placed() {
  spin = vec2(cos(foot.w), sin(foot.w)), up = normalize(vec3(how.y, 1.0, how.z));
  // (one that hides in the other keeps its foot on the ground, and is only thinner there)
  float grown = abs(about.z), middle = 0.6 * fract(about.w) * 128.0;
  vec3 p = turned(about.z < 0.0 ? vec3(at.x * grown, min(at.y, mix(middle, at.y, grown)), at.z * grown) : at * grown) * how.x, by = vec3(0.0);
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
float specks(int i) { return fract(float((i * 1973) & 1023) * 0.6180339 + float(i & 7) * 0.13); }
vec3 yearOf() { float y = own.more.z - 0.5 + (how.w - 0.5) * 0.26; y -= floor(y * 0.25) * 4.0; return vec3(floor(y), mod(floor(y) + 1.0, 4.0), fract(y)); }
`;
const thing = /* glsl */ `${HEAD}${OWN}${LIT}${MOVED}${YEAR}
layout(location = 2) in vec4 mid; layout(location = 3) in vec4 faces; layout(location = 4) in vec4 tint;
layout(location = 4) flat out float vLeft;
void main() {
  vec3 p = placed();
  gl_Position = flex.clip * vec4(p, 1.0);
  vShade = vSun = vMid = vWay = vec3(0.0), vLeft = 1.0;
  if (sway.w == 0.0) return; // (no triangle's own corner)
  vec3 way = turned(faces.xyz), m = p + turned(mid.xyz) * how.x;
  int k = (int(about.w) + int(tint.w * 255.0 + 0.5)) * 5; vec4 what = paints[k + 4]; float one = specks(gl_VertexIndex);
  vec3 y = yearOf(); vec4 a = paints[k + int(y.x)], b = paints[k + int(y.y)];
  vec3 color = mix(a.rgb, b.rgb, smoothstep(0.22, 0.78, y.z + (one - 0.5) * 0.36)) * mix(vec3(1.0), what.rgb, how.w) * tint.rgb * (255.0 / 128.0);
  vLeft = mix(a.a, b.a, smoothstep(0.32, 0.68, y.z)) - one * 0.98 - 0.01;
  color *= 1.0 + vec3(0.07, 0.0, -0.08) * (one * 2.0 - 1.0);
  bool leaf = what.a == 1.0;
  if (leaf && dot(way, flex.eye.xyz - m) < 0.0) way = -way;
  // (what is low and thin is lit as the ground is that it covers)
  if (about.y < 0.0) way = normalize(mix(way, vec3(0.0, 1.0, 0.0), 0.65));
  if (about.y > 0.0) color = mix(color, vec3(0.09, 0.115, 0.027) * (0.7 + 0.6 * one), smoothstep(0.45, 0.6, way.y * 0.6 + about.y * 0.45 + (one - 0.5) * 0.3) * min(1.0, about.y * 1.6));
  float wet = flex.lying.z; color *= 1.0 - (leaf ? 0.12 : 0.35) * wet;
  if (flex.lying.x > 0.0) {
    float on = flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y), deep = flex.lying.x * on * smoothstep(leaf ? 0.25 : 0.35, leaf ? 0.7 : 0.75, way.y) * 3.0;
    color = mix(color, vec3(0.80, 0.86, 0.94) * (0.93 + 0.12 * one), smoothstep(0.012, 0.07, deep + (one - 0.5) * 0.06 * min(1.0, deep * 20.0)));
  }
  float high = clamp((p.y - foot.y) * 0.12, 0.0, 1.0), open = 1.0 - about.x * (1.0 - high) * 0.6, sun = 1.0;
  if (leaf) {
    color *= vec3(0.74, 0.82, 0.92);
    // (a crown is a body: it has a side to the light and one away from it, whichever way a piece of it lies)
    float tall = fract(about.w) * 128.0, body = smoothstep(1.5, 5.0, tall * how.x) * 0.9; vec3 q = at + mid.xyz, out_ = normalize(turned(vec3(q.x, (q.y - 0.6 * tall) * 1.4, q.z)) + vec3(0.0, 1e-3, 0.0));
    sun = mix(1.0, smoothstep(-0.45, 0.55, dot(out_, flex.sunTo.xyz)), body), open *= mix(1.0, 0.72 + 0.38 * smoothstep(-0.7, 0.7, out_.y), body);
  }
  shine(color, m, way, open, leaf ? 0.3 : 0.0, sun);
  if (what.a == 2.0) vShade += flexAir(color * 1.7, m) - flexAir(vec3(0.0), m);
  // (its shadow is that of a coarser shape: what looks at the sun is not in the shade of its own)
  if (leaf) vMid += flex.sunTo.xyz * min(0.55, 0.04 * how.x * length(at) + 0.02);
}`;
/** What throws a shadow, and nothing of how it looks: `clip` is the way into the map. */
const cast = /* glsl */ `${HEAD}${OWN}${MOVED}${YEAR}
layout(push_constant) uniform Map { mat4 clip; } map;
layout(location = 4) in vec4 tint;
layout(location = 0) flat out float vLeft;
void main() {
  gl_Position = map.clip * vec4(placed(), 1.0);
  int k = (int(about.w) + int(tint.w * 255.0 + 0.5)) * 5; vec3 y = yearOf();
  vLeft = mix(paints[k + int(y.x)].a, paints[k + int(y.y)].a, smoothstep(0.32, 0.68, y.z)) - specks(gl_VertexIndex) * 0.98 - 0.01;
}`;
const thin = `#version 450\nlayout(location = 0) flat in float vLeft; void main() { if (vLeft < 0.0) discard; }`.slice(13);
const solid = /* glsl */ `${HEAD}#ifdef FLEX_FRAGMENT
layout(location = 0) flat in vec3 vShade; layout(location = 1) flat in vec3 vSun; layout(location = 2) flat in vec3 vMid; layout(location = 3) flat in vec3 vWay;
layout(location = 0) out vec4 color0;
#ifdef INK
layout(location = 1) out vec4 color1;
#endif
#ifdef FALLS
layout(location = 4) flat in float vLeft;
#endif
void main() {
#ifdef FALLS
  if (vLeft < 0.0) discard;
#endif
  color0 = flexOut(vSun == vec3(0.0) ? vShade : vShade + vSun * flexMapped(vMid, vWay), 1.0);
#ifdef INK
  color1 = flexInk(vWay, 0u);
#endif
}
#endif`;
const sky = /* glsl */ `${HEAD}${OWN}${SKY}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 mid; layout(location = 2) in vec2 tone;
layout(location = 0) flat out vec3 vShade;
void main() {
  gl_Position = flex.projection * vec4(mat3(flex.view) * at, 1.0); gl_Position.z = 0.0;
  vec3 w = normalize(vec3(mid.x, max(mid.y, 0.0), mid.z) + vec3(0.0, 1e-5, 0.0)), color = skyAlong(w);
  // (a shut sky is a ceiling of cloud: what one sees between its heaps is more of it)
  float shut = smoothstep(0.1, 0.75, own.cloudDim.w), open = 0.0;
  if (shut > 0.0) color = mix(color, ceiling(w, tone.x, open), shut);
  vec2 t = tone - 0.5; float much = 0.38 * smoothstep(-0.02, 0.25, mid.y) + 0.05;
  color *= (1.0 + t.x * much) * (1.0 + vec3(0.5, 0.05, -0.35) * t.y * much);
  // (where it is open the light of the edge of the world comes through the wet air)
  vShade = max(mix(flexAir(color, flex.eye.xyz + w * 1e6), color, open * shut * 0.8), vec3(0.0));
}`;
/** Water: as bright as what each triangle mirrors, the sky, its clouds, or land and trees round it; and where one looks down into it, of its bed and of its own colour. */
const water = /* glsl */ `${HEAD}${OWN}${LAMPS}${SKY}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 to; layout(location = 2) in uvec4 grid; layout(location = 3) in vec4 mid; layout(location = 4) in vec4 over; layout(location = 5) in vec4 flow;
layout(location = 6) in uvec4 kind; layout(location = 7) in uvec4 trees; layout(location = 8) in vec4 round0; layout(location = 9) in vec4 round1;
layout(location = 12) in vec4 tile;
layout(location = 0) flat out vec3 vShade;
float gone(vec2 place) { vec2 d = place - own.net.xy; return clamp((sqrt(dot(d, d) + own.net.z * own.net.z) / (own.net.w * tile.z) - 0.74) / 0.26, 0.0, 1.0); }
/** How high a wave stands at a place: few and long, as triangles can show them; none far off, where a triangle is as large as one. */
float wave(vec2 p, float much) {
  float t = flex.eye.w; vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), s = vec2(-w.y, w.x);
  return much * (sin(dot(p, w) * 0.37 - t * 1.9) * 0.5 + sin(dot(p, w * 0.8 + s * 0.6) * 0.71 - t * 2.6) * 0.3 + sin(dot(p, w * 0.7 - s * 0.7) * 1.13 - t * 3.3) * 0.2);
}
/** How water leans there with waves some ten to thirty metres long, which many triangles share: light and dark lie on it in bands, and do not go from one triangle to the next. */
vec2 swell(vec2 p) {
  float t = flex.eye.w; vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6), s = vec2(-w.y, w.x), b = w * 0.8 + s * 0.6, c = w * 0.75 - s * 0.66;
  return w * cos(dot(p, w) * 0.21 - t * 1.0 + 1.3 * sin(dot(p, s) * 0.09)) * 0.45 + b * cos(dot(p, b) * 0.37 - t * 1.4) * 0.33 + c * cos(dot(p, c) * 0.59 - t * 1.8) * 0.22;
}
void main() {
  vec2 corner = tile.xy, place = corner + vec2(grid.xy) * tile.z;
  vec3 p = mix(at, to, gone(place)); p.xz += corner;
  float blows = length(flex.wind.xy), high = own.waves.x * (1.0 - smoothstep(50.0, 150.0, distance(p.xz, flex.eye.xz)));
  p.y += wave(p.xz, high) + own.waves.y;
  gl_Position = flex.clip * vec4(p, 1.0);
  vec3 a = at + mid.xyz, b = at + over.xyz; a.xz += corner; b.xz += corner;
  float t = smoothstep(0.0, 0.92, gone(b.xz)), deep = max(mix(mid.w, over.w, t) + own.waves.y, 0.0), runs = length(flow.xy) * 8.0, of = float(kind.x);
  vec3 m = mix(a, b, t); m.y += own.waves.y; vec2 tone = vec2(kind.yz) / 255.0;
  // ice: on what is still first, on what runs last, and on a sea late
  float h = clamp(m.y / 300.0, 0.0, 9.999), still = m.y > 5.0 ? max(0.0, mix(own.ices[int(h) / 4][int(h) % 4], own.ices[(int(h) + 1) / 4][(int(h) + 1) % 4], fract(h))) : own.ices[0].x;
  float ice = still <= 0.0 ? 0.0 : of < 0.5 ? still * 0.75 - 0.42 - 0.25 * smoothstep(0.0, 25.0, deep) : of > 1.5 && of < 2.5 ? still - 0.08 - 0.3 * runs : still - 0.13 * smoothstep(0.3, 14.0, deep);
  // all lean with the waves, and each a very little its own way besides, and rocks: were that more, one would mirror a wood, the next the sky and the next a cloud, and water would be a chequer
  float turn = 6.2831853 * tone.x + flex.eye.w * (0.25 + 0.3 * tone.y), lean = ice > 0.0 ? 0.03 : (0.005 + 0.0016 * min(blows, 14.0) + 0.01 * min(runs, 2.0)) * (0.4 + 0.9 * tone.y);
  vec2 leans = ice > 0.0 ? vec2(0.0) : swell(m.xz) * (0.012 + 0.0075 * min(blows, 14.0)) * (1.0 - smoothstep(4.0, 16.0, tile.z));
  vec3 way = normalize(vec3(cos(turn) * lean + leans.x, 1.0, sin(turn) * lean + leans.y) + vec3(flow.x, 0.0, flow.y) * 0.5), look = normalize(m - flex.eye.xyz), back = reflect(look, way);
  back = normalize(vec3(back.x, max(back.y, 0.015), back.z));
  float face = clamp(-dot(look, way), 0.0, 1.0), mirror = own.tint.w + (1.0 - own.tint.w) * pow(1.0 - face, 4.0) * 0.94;
  vec3 light = flexSky(vec3(0.0, 1.0, 0.0)) + flex.sun.rgb * max(flex.sunTo.y, 0.0) * flexClouds(m) * flexHills(m) * 0.32;
  // what is there where it looks: sky, or cloud, or what stands round it
  vec3 seen = skyAlong(normalize(back + vec3(0.0, 0.03, 0.0)));
  if (flex.clouds.z < 1.0) {
    vec2 q = (m.xz + back.xz / max(back.y, 0.08) * 1300.0) / 9000.0 - flex.clouds.xy; float over_ = smoothstep(flex.clouds.z - 0.2, flex.clouds.z + 0.2, textureLod(flexCloudMap, q, 4.0).r);
    float shut = smoothstep(0.1, 0.75, own.cloudDim.w), open;
    seen = mix(seen, mix(own.cloudDim.rgb, own.cloudLit.rgb, 0.42 + 0.22 * tone.x), over_ * 0.62);
    if (shut > 0.0) seen = mix(seen, ceiling(back, tone.x, open), shut);
  }
  float turnTo = (atan(back.z, back.x) / 6.2831853 + 1.0) * 8.0, u = fract(turnTo); int i = int(turnTo) % 8, k = (i + 1) % 8;
  float stands = mix(i < 4 ? round0[i] : round1[i - 4], k < 4 ? round0[k] : round1[k - 4], u), up = back.y / max(length(back.xz), 1e-3);
  stands = stands / max(1.0 - stands, 0.02);
  // (a bank with the sun on it lies on the water as gold, one against the sun as dark)
  vec3 dark = mix(vec3(0.075, 0.085, 0.045), vec3(0.034, 0.045, 0.014), float(trees.x) / 255.0) * (0.7 + 0.6 * tone.y);
  dark *= flexSky(vec3(0.0, 1.0, 0.0)) * vec3(0.62, 0.85, 1.1) + flex.sun.rgb * smoothstep(0.0, 0.08, flex.sunTo.y) * flexClouds(m) * max(0.12 - 0.9 * dot(normalize(back.xz + 1e-5), flex.sunTo.xz), 0.04);
  seen = mix(seen, flexAir(dark, m + back * 60.0), smoothstep(-0.09, 0.11, stands - up + (tone.y - 0.5) * 0.05));
  // (a lamp lights what is in it, and lies on it as a light)
  light += lamps(m, vec3(0.0, 1.0, 0.0));
  for (int l = 0; l < int(flex.count.y); l++) { vec3 to, of_ = lampAt(l, m, to); seen += of_ * 5.0 * pow(max(dot(back, to), 0.0), 36.0); }
  // down into it: the bed, less and less of it, and what it is itself
  uint b0 = kind.w * 3u; vec3 bed = mix(tints[b0].rgb, tints[b0 + 1u].rgb, tone.x) * tints[b0 + 2u].rgb * 0.62, left = exp(-(own.takes.rgb + own.takes.w) * deep * (1.0 + 1.0 / max(face, 0.25)));
  vec3 body = mix(own.tint.rgb * 0.34, bed, left) * light * 0.9 * (1.0 + (tone.x - 0.5) * 0.24), color = mix(body, seen * (0.84 + 0.32 * tone.y), mirror);
  // white: where a shore is run up on, where it runs hard, and what a gale tears off
  float beat = 0.5 + 0.5 * sin(flex.eye.w * 0.8 + tone.x * 5.0), white = of < 0.5 ? smoothstep(0.5, 0.1, deep) * step(0.35, tone.y + 0.35 * beat) * clamp(own.waves.x * 6.0, 0.25, 1.0) : 0.0;
  if (runs > 1.2) {
    // (in streaks along the way it runs, which go with it)
    vec2 q = flow.xy * 8.0 / runs; float along = dot(m.xz, q) * 0.42 - flex.eye.w * min(runs, 5.0) * 0.42, beside = dot(m.xz, vec2(-q.y, q.x)) * 1.3, streak = 0.5 + 0.28 * sin(beside + 1.4 * sin(along * 0.45)) + 0.22 * sin(along + beside * 0.6) + 0.5 * (tone.x - 0.5);
    white = max(white, (0.35 + 0.4 * tone.y) * smoothstep(1.2, 2.2, runs) * step(0.98 - 0.34 * smoothstep(1.2, 5.0, runs), streak));
  }
  // (that on the crests, a few side by side, not one here and one there)
  white = max(white, of < 1.5 && own.waves.z > 0.0 ? step(1.0 - 1.5 * own.waves.z, wave(m.xz, 0.75) + 0.3 * tone.x) * (0.55 + 0.35 * tone.y) * smoothstep(0.5, 2.0, deep) : 0.0);
  color = mix(color, light * 0.8 * (0.86 + 0.2 * tone.y), white * step(ice, 0.0));
  // a few of them flash
  color += flex.sun.rgb * flexClouds(m) * flexHills(m) * step(up, 90.0) * step(stands, up) * pow(max(dot(back, flex.sunTo.xyz), 0.0), 220.0) * 2.5 * step(white, 0.5);
  if (ice > 0.0) {
    // (the wind sweeps it: snow lies on it in drifts across the wind, and between them it is bare, dark where it is clear and light where it is cracked)
    vec2 w = length(flex.wind.xy) > 0.1 ? normalize(flex.wind.xy) : vec2(0.8, 0.6); float along = dot(m.xz, w), side = dot(m.xz, vec2(-w.y, w.x)), swept = 0.5 + 0.3 * sin(along * 0.13 + 1.7 * sin(side * 0.045)) + 0.2 * sin(along * 0.31 + side * 0.11);
    vec3 cold = mix(vec3(0.12, 0.25, 0.38), vec3(0.44, 0.60, 0.72), tone.x * tone.x), snow = vec3(0.70, 0.79, 0.92);
    float lies = flex.lying.x * (flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, m.y - flex.lying.y));
    cold = mix(cold, snow, step(1.0 - 0.62 * smoothstep(0.0, 0.25, lies), 0.75 * swept + 0.25 * tone.y)); color = mix(cold * light * (0.8 + 0.34 * tone.y), seen, mirror * 0.6);
  }
  vShade = max(flexAir(color, m), vec3(0.0));
}`;
/** A heap of cloud: in the light it is of one colour and out of it of another, and the higher on it a triangle lies the more it has of the light. */
const cloud = /* glsl */ `${HEAD}${OWN}${SKY}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 mid; layout(location = 2) in vec3 way; layout(location = 3) in float tone;
layout(location = 4) in vec4 foot; layout(location = 5) in vec4 how; // where it stands, and how far it is turned; how wide and high it is, and how light
layout(location = 0) flat out vec3 vShade;
void main() {
  vec2 s = vec2(cos(foot.w), sin(foot.w)); vec3 p = at * how.xyx, m = mid * how.xyx, n = way / how.xyx;
  p = vec3(s.x * p.x + s.y * p.z, p.y, s.x * p.z - s.y * p.x) + foot.xyz, m = vec3(s.x * m.x + s.y * m.z, m.y, s.x * m.z - s.y * m.x) + foot.xyz, n = normalize(vec3(s.x * n.x + s.y * n.z, n.y, s.x * n.z - s.y * n.x));
  gl_Position = flex.clip * vec4(p, 1.0);
  // (behind whatever else there is, however far the picture reaches)
  gl_Position.z = clamp(gl_Position.z, 1e-9 * gl_Position.w, gl_Position.w);
  float k = smoothstep(0.3, 0.86, (dot(n, flex.sunTo.xyz) * 0.5 + 0.5) * 0.66 + clamp(mid.y * 1.1, 0.0, 1.0) * 0.26 + n.y * 0.16 + (tone - 0.5) * 0.2);
  // (in its own shade a cloud is as blue as the sky it stands in, which is what makes the lit side warm)
  vec3 c = mix(own.cloudDim.rgb * mix(vec3(0.5, 0.58, 0.72), vec3(0.85), own.cloudDim.w), own.cloudLit.rgb * mix(vec3(1.0, 0.95, 0.84), vec3(1.0), own.cloudDim.w), k) * (1.0 + (tone - 0.5) * 0.16) * how.z;
  float shut = smoothstep(0.1, 0.75, own.cloudDim.w), open;
  if (shut > 0.0) {
    // (one ceiling, whatever heap a piece of it is of; and lit from below where the sky burns under it)
    vec3 w = normalize(m - flex.eye.xyz); w.y = max(w.y, 0.01); float thick = rolls(w, open), side = towards(w), dark = own.cloudLit.w;
    c *= mix(1.0, mix(1.35, 0.5, thick), shut * (0.35 + 0.65 * dark));
    c += burning(normalize(vec3(w.x, 0.05, w.z))) * shut * own.burns.w * side * side * side * smoothstep(0.42, 0.04, w.y) * (0.12 + 0.3 * tone) * smoothstep(0.9, 0.3, thick);
  }
  vShade = max(flexAir(c, m), vec3(0.0));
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
  shine(color, m, n, 0.9, 0.55, 1.0);
}`;
const plain = /* glsl */ `${HEAD}
layout(location = 0) flat in vec3 vShade;
layout(location = 0) out vec4 color0;
#ifdef INK
layout(location = 1) out vec4 color1;
#endif
void main() {
  color0 = flexOut(vShade, 1.0);
#ifdef INK
  color1 = vec4(0.5, 0.5, 0.0, 1.0);
#endif
}`;

/** Flat pieces that light comes through, told whole: a way in the sky (w 0) or a place (w 1), and a colour that is already less by as much as it lets through. */
const veil = /* glsl */ `${HEAD}
layout(location = 0) in vec4 at; layout(location = 1) in vec4 color;
layout(location = 0) flat out vec4 vVeil;
void main() {
  gl_Position = at.w > 0.5 ? flex.clip * vec4(at.xyz, 1.0) : flex.projection * vec4(mat3(flex.view) * at.xyz, 1.0);
  gl_Position.z = at.w < 0.5 ? 0.0 : clamp(gl_Position.z, 1e-9 * gl_Position.w, gl_Position.w);
  // (told is the light it adds: what hides next to nothing may still shine)
  float hides = max(color.a, 0.04); vVeil = vec4(color.rgb / hides, hides);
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
  vec4 how;    // how far it sways; whether it turns over (a flake); whether it glows; how many there are in a box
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
    // a flake is a triangle that tumbles
    float s = turn.x + time * (more.y - 0.5) * 3.0, t = turn.y + time * (more.z - 0.5) * 2.4; vec3 u = vec3(cos(s), sin(s) * cos(t), sin(s) * sin(t)), v = normalize(cross(u, vec3(sin(t), cos(s), cos(t)) + 1e-3)); float c = float(corner) * 2.0944 + more.x;
    a = (u * cos(c) + v * sin(c)) * falls.gone.w * big * (0.6 + 0.8 * more.y);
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
export const FACETS: Facet[] = [{ name: 'ground_vert', stage: 'vert', text: ground }, ...both('solid', solid), { name: 'thing_vert', stage: 'vert', text: thing }, ...both('thin', solid, 'FALLS'), { name: 'cast_vert', stage: 'vert', text: cast }, { name: 'cast_frag', stage: 'frag', text: thin }, { name: 'sky_vert', stage: 'vert', text: sky }, { name: 'cloud_vert', stage: 'vert', text: cloud }, { name: 'tumble_vert', stage: 'vert', text: tumble }, { name: 'water_vert', stage: 'vert', text: water }, { name: 'veil_vert', stage: 'vert', text: veil }, { name: 'fall_vert', stage: 'vert', text: fall }, { name: 'veil_frag', stage: 'frag', text: veiled }, ...both('plain', plain)];
/** By what the compiled shaders are known to be made of this text (`tests/shaders.test.ts`): it is written into their header. */
export const facetsOf = (): string => hash(0, JSON.stringify([FACETS, readFileSync(new URL('./flex/flex_frame.glsl', import.meta.url), 'utf8')]).replaceAll('\\r\\n', '\\n')).toString(16);
