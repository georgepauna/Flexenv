// The shaders of what stands on the land: trees and bushes, rocks and loose stones, grass and flowers, and the pictures that plants are from afar. What they look like is written
// once, in `src/three`; here is what three.js does for them there, for a renderer that has a buffer of short numbers to a corner and one to a thing.
import { GUST_GLSL } from '../../src/sky';
import { PLAIN } from '../../src/surface';
import { END_GLSL, IN_SHADE, laid, RIMED_TO, NET_GLSL, TURNED, TURNS_GLSL } from '../../src/three/air';
import { TUFT_GLSL } from '../../src/three/grass';
import { CARD_GLSL, CROWD_GLSL, FACES_SO, SEEN_SO, SENT, SHADE_SO, STANDS_SO, TONE_GLSL, TONED, TWIGS_GLSL, WAYS_GLSL, WAYS_SEEN_GLSL } from '../../src/three/impostors';
import { BOX_MAP, FLAT_MAP, KINDS, LEANT } from '../../src/three/materials';
import { MOSS_GLSL } from '../../src/three/plants';
import { FROST_GLSL, LOOK_GLSL, NOISE_GLSL, SNOW_GLSL, WIND_GLSL } from '../../src/three/shaders';
import { RIPPLE_GLSL } from '../../src/three/swell';
import { MARKS_GLSL } from './marks';
import { COLOR, DULL, FRAGMENT, FRAME, INK, instead, LAMPS_NEAR, SHARED_AIR, SHARED_HILLS, VERTEX } from './heads';

/** Kinds of plant that can have pictures at a time, and the rows of numbers that tell each. */
export const KIND_ROOM = 64, KIND_ROWS = 12;
/** What is told of a paint (set 2), beside what every one is told: colours as light. */
export const PAINT = [
  // its colour, and how dull it is; what it varies to, as a share of that, and 1 if it does; how much comes through it, whether as through a leaf, how much of the lines it has, and of the snow
  'vec4 uTintOf', 'vec4 uVaries', 'vec4 uOwn',
  // what that light is multiplied by, and whether it turns with the year; pictures to a metre, how much of its picture's colour and form it has, and which one it is; the mean colour of that, and what a corner's colour is multiplied by
  'vec4 uThroughOf', 'vec4 uSurf', 'vec4 uMeanOf',
  // of a tree, up to which share of its height and how far from its middle it is bole; whether it is bare in winter and has a haze for its twigs; how high in a wood its top is, 0 where nothing is over it
  'vec4 uBole',
  // of grass: how high a tuft is, how little of the ground's nap it is, and where its first level ends and its second; how much wider and higher this variant is than the first, its level, and which one it is
  'vec4 uTall', 'vec4 uStep',
  // the number that lines know it by and how many follow that; whether its shadow is that of a picture from some way off; whether it is grass
  'vec4 uKnown',
  'vec4 uTurns[4]',
];
/** What goes between the shaders, what a corner and what a thing has, and what goes with a call. */
export const THINGS_IN = {
  frame: { ...FRAME, uShade: 'vec4(0.0)', uRun: 'flex.wind.w', uWind: 'windNow()', uGrade: 'vec4(1.0)', uFarEye: 'flex.eye.xyz', uFarClock: '0.0', uOwnWet: '1.0' } as Record<string, string>,
  place: { vPlace: 0, vSpot: 1, vFacing: 2, vColor: 3, vMapUv: 4, vOwn: 4, vYear: 5, vState: 6, vBole: 7, vAir: 8, vThrough: 9, vMore: 10, vOwnFace: 11, vGround: 11, vUp: 12, vWho: 13, vSnowy: 14, vWayA: 1, vWayB: 2, vPick: 3, vShare: 4, vToneA: 5, vToneB: 6, vBare: 7, vLit: 12, vStem: 0, vFaces: 2, vAt: 4 } as Record<string, number>,
  input: { position: 0, bend: 1, facing: 2, tone: 3, uv: 4, foot: 5, is: 6, turn: 7, lean: 8, by: 9, soil: 6, wide: 9, goes: 10, ends: 11 } as Record<string, number>,
};

const WIND_NOW = 'vec4 windNow() { float s = length(flex.wind.xy); return vec4(s > 0.0 ? flex.wind.xy / s : vec2(1.0, 0.0), s, flex.wind.z); }\n';
/** Which map a shadow is drawn into comes with the call. */
const INTO_MAP = 'layout(push_constant) uniform Into { int map; };\nvec4 intoMap(vec3 place) { vec4 s = flex.shade[map] * vec4(place, 1.0); return vec4(s.xy * 2.0 - 1.0, s.zw); }\n';
/** How deep the snow lies on what looks straight up is told by the corners too: things are small beside what its edge is ragged by. */
const SNOWS = 'vSnowy = uSnow.x > 0.0 ? uSnow.x * snowLine(vPlace) * (1.0 + 0.12 * noise2(uSeed, vPlace.xz / 9.0 + vec2(71.0, 0.0))) : 0.0;', SNOWY = 'varying float vSnowy;\nfloat snowLies(vec3 place, float up) { return up < 0.6 ? 0.0 : vSnowy * smoothstep(0.6, 0.8, up); }\n';
/** Turns what is on a thing as the thing is turned: about its upright, and then by the shortest way to where it leans. */
const LAID = /* glsl */ `
vec3 leant(vec2 l, vec3 p) { float u = inversesqrt(dot(l, l) + 1.0), k = 1.0 / (1.0 + u); l *= u; return vec3(p.x * (1.0 - l.x * l.x * k) + p.y * l.x - p.z * l.x * l.y * k, p.y * u - p.x * l.x - p.z * l.y, p.z * (1.0 - l.y * l.y * k) + p.y * l.y - p.x * l.x * l.y * k); }
vec3 turnedBy(vec2 t, vec3 p) { return vec3(t.x * p.x + t.y * p.z, p.y, t.x * p.z - t.y * p.x); }
vec3 unfolded(vec2 e) { vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
`;
/** Where in its season a spot of a thing is, before others or after. (Where little may be spent the corners tell it and not every point, as `vYear.z`: it was the dearest thing in a leaf.) */
const SPOTS = 'patch3(spot * 0.9) * 0.6 + patch3(spot * 3.7) * 0.4', TURNS_HERE = instead(TURNS_GLSL, [SPOTS, `cEach ? ${SPOTS} : vYear.z`]);
/** (the air between is told by the corners, as on the ground) */
const AIR_THERE = 'vec3 none = flexAir(vec3(0.0), vPlace); vThrough = flexAir(vec3(1.0), vPlace) - none; vAir = vec4(none, flexHaze);';

/** (grass that something trod on lies flat for as long as the print is there) */
const TUFTS = instead(TUFT_GLSL('uKnown.w > 0.5').corners, ['vUp = clamp(', 'if (cWinter && uMarked > 0.0) grown *= 1.0 - (uSnow.x > 0.02 ? 1.0 : 0.92) * smoothstep(0.04, 0.3, pressedAt(foot.xz)); vUp = clamp(']);
/** How much frost is on it at a corner. */
const rimes = (foot: string, at: string, up: string): string => `cWinter && uFrost.x > 0.0 ? (${RIMED_TO(`${at}.y - ${foot}.y`)}) * frostLeft(${up}, flexHills(${foot})) : 0.0`;
/**
 * A shape. `SHADE`: into a shadow map; `TUFT`: grass and flowers, which lie on the card as they grow, and choose their level and their variant here.
 * `vMore`: how much of the sun the clouds leave; how far towards the sun its shadow is looked for; whether this corner is painted with wood; how dark it is among others.
 */
const shapeVertex = `invariant gl_Position;\n${VERTEX}${WIND_NOW}${NOISE_GLSL}${SNOW_GLSL}${FROST_GLSL}${WIND_GLSL}${CROWD_GLSL}${LAID}
uniform float uYear; uniform vec3 uFarShade;
attribute vec3 position; attribute vec4 bend; attribute vec2 facing, uv; attribute vec4 tone; attribute vec3 foot; attribute vec2 turn, lean;
varying vec3 vPlace, vSpot, vFacing; varying vec3 vYear; varying vec4 vState; varying vec3 vBole; varying mediump vec3 vColor, vThrough; varying mediump vec4 vAir; varying vec4 vMore; varying float vSnowy; flat varying float vWho;
#ifdef BOXED
varying vec3 vOwn, vOwnFace;
#else
varying vec2 vMapUv;
#endif
#ifdef TUFT
attribute vec4 soil, goes; attribute vec2 wide; uniform float uTuftMost; uniform vec3 uTurned; varying vec4 vGround; varying float vUp;
uniform float uMarked; uniform highp sampler2D uMarks; uniform highp sampler2DArray uPressed;
${MARKS_GLSL}
#else
attribute vec4 is, by;
#endif
float blotted(vec3 spot) { return ${SPOTS}; }
#ifdef SHADE
${INTO_MAP}#endif
void main() {
  vec3 transformed = position; float away = distance(foot, flex.eye.xyz);
#ifdef TUFT
  float d = away, a0 = uTall.z * ${(1 - 0.16).toFixed(2)}, a1 = uTall.w * ${(1 - 0.16).toFixed(2)}, near = d < a0 ? 1.0 : d < uTall.z ? (uTall.z - d) / (uTall.z - a0) : 0.0, last = d < a1 ? 0.0 : d < uTall.w ? (d - a1) / (uTall.w - a1) : 1.0;
  float there = uStep.z < 0.5 ? (abs(goes.y * 255.0 - uStep.w) < 0.5 ? (near < 1.0 ? -near : 1.0) : 0.0) : uStep.z < 1.5 ? (near > 0.0 ? 1.0 - near : last > 0.0 ? last - 1.0 : 1.0) : last;
  vec4 state = vec4(soil.a, there, 0.0, 0.0), stretch = vec4(wide.x * uStep.x, wide.y * uStep.y, wide.x * uStep.x, uTall.x);
  if (away >= uTuftMost) state.y = 0.0;
  { float u = away / uTuftMost, size = wide.y, by = goes.x; vec3 soil = soil.rgb;${TUFTS} }
#else
  vec4 state = is, stretch = by;
  // (what is low is under the snow, and rises out of it by as much as it is higher)
  if (uSnow.x > 0.0 && stretch.w <= 2.0) { float out_ = clamp(1.0 - uSnow.x * snowLine(foot) / stretch.w, 0.0, 1.0); if (out_ < 0.08) state.y = 0.0; else stretch.y *= out_; }
#endif
  vec3 place = foot + leant(lean, turnedBy(turn, transformed * stretch.xyz)); float high = max(place.y - foot.y, 0.0);
  // (how far the wind moves it is sent as roots, and in metres: 4 at the most of a bough, 1 of a leaf)
  place += blown(place, vec3(bend.x * bend.x * 4.0, bend.y * bend.y, bend.z), stretch.y, high);
#ifdef TUFT
  place += trodden(foot, high);
#endif
  vState = vec4(state.xyz, stretch.w); vSpot = transformed * stretch.y + foot.zxy * 0.37;
  float yearAt = uYear - 0.5 + (vState.x - 0.5) * 0.26; yearAt -= floor(yearAt * 0.25) * 4.0; vYear = vec3(min(floor(yearAt), 3.0), fract(yearAt), cEach || uThroughOf.w < 0.5 ? 0.5 : blotted(vSpot));
#ifdef SHADE
  vMapUv = uv; gl_Position = intoMap(place);
#else
  vPlace = place; vFacing = normalize(leant(lean, turnedBy(turn, unfolded(facing) / stretch.xyz))); vColor = tone.rgb * tone.rgb * uMeanOf.w; vWho = fract(dot(floor(foot * 8.0 + 0.5), vec3(0.0754877, 0.0569840, 0.0438290)));
#ifndef BOXED
  vMapUv = uv;
#else
  vOwn = position * stretch.y + foot.zxy * vec3(0.73, 0.0, 0.73); vOwnFace = unfolded(facing);
#endif
  float up = clamp(high / max(stretch.w, 0.1), 0.0, 1.0); vBole = vec3(up, length(position.xz) * stretch.x / max(stretch.y, 1e-3), ${rimes('foot', 'place', 'normalize(vec3(lean.x, 1.0, lean.y))')});
  vMore = vec4(flexClouds(place), uKnown.z * smoothstep(uFarShade.x * 0.8, uFarShade.x, away) * (1.2 - dot(place - foot - vec3(0.0, stretch.w * 0.5, 0.0), flex.sunTo.xyz)), distance(uv, vec2(${PLAIN.join(', ')})) < 0.003 ? 1.0 : 0.0, uBole.w > 0.0 ? crowded(up * uBole.w, state.z, away) : 1.0);
  ${SNOWS}
  ${AIR_THERE}
  gl_Position = flex.clip * vec4(place, 1.0);
#endif
  if (abs(state.y) < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

/** The pictures that are asked for by a number of theirs. */
const layered = (text: string, map: string, detail: string): string => text.replaceAll('texture2D(map, vMapUv)', `texture(${map}, vec3(vMapUv, uSurf.w))`).replaceAll('texture2D(uDetail, vMapUv)', `texture(${detail}, vec3(vMapUv, uSurf.w))`)
  .replace(/textureGrad\(map, ([^,]+), /g, `textureGrad(${map}, vec3($1, uSurf.w), `).replace(/textureGrad\(uDetail, ([^,]+), /g, `textureGrad(${detail}, vec3($1, uSurf.w), `);
/** What the look, the year, the rain and the snow do to a colour; and of wood that is of one paint with its leaves nothing that is theirs. */
const LAID_ON = instead(laid({ turns: [null, null, null, null] }), [TURNED, `if (uThroughOf.w > 0.5) ${TURNED}`], ['diffuseColor.rgb *= mix(vec3(1.0), uVaries.rgb,', 'if (!bole) diffuseColor.rgb *= mix(vec3(1.0), uVaries.rgb,'], ['diffuseColor.rgb = pigmentOf(diffuseColor.rgb);', 'if (cMixed) diffuseColor.rgb = pigmentOf(diffuseColor.rgb);'])
  .replace(/if \(uShade\.x > 1\.5\) \{[^\n]*\n/, '\n').replace(/if \(uShade\.x > 0\.5 && ownBrush[^\n]*\n/, '');
const HEAD = `${FRAGMENT}#define STANDARD\n#define diffuse uTintOf.rgb\n#define uMean uMeanOf.rgb\n#define alphaTest 0.4\n#define RIME (cWinter ? clamp(RIMES, 0.0, uFrost.x) : 0.0)\n${NOISE_GLSL}${SNOWY}${SHARED_AIR}${SHARED_HILLS}${LOOK_GLSL}${FROST_GLSL}${RIPPLE_GLSL}
uniform float uNet;
${NET_GLSL}${DULL}
float litAll = 0.0, ownBrush = 0.0, ownSnow = -1.0, comes = 0.0; vec3 skyFace, plainFace;
#ifndef BARE_OF_LAMPS
${LAMPS_NEAR}#endif
/* a lamp's light on it: what falls on it, and what comes through (\`lookDirect\` of the materials has the same, and says why) */
void lit(vec3 light, vec3 to, vec3 face, vec3 eye, Dull m, inout ReflectedLight sum) {
  if (comes <= 0.0) { shone(light, to, face, eye, m, sum); return; }
  float d = dot(face, to), towards = pow(saturate(dot(eye, -to)), 5.0);
  sum.directDiffuse += light * comes * m.color * uThroughOf.rgb * RECIPROCAL_PI * (0.55 * saturate(0.5 - 0.5 * d) + 0.75 * towards * (1.0 - 0.6 * saturate(d)));
  vec3 was = sum.directSpecular; shone(light, to, normalize(face + to * 0.45 * comes), eye, m, sum); sum.directSpecular = mix(sum.directSpecular, was, 0.85 * comes * uOwn.y);
}
`;
/** The light on it, once its colour, its way of facing and how dull it is are known. */
const LIT = /* glsl */ `
  vec3 eye = toEye(vPlace), seenFace = mat3(flex.view) * plainFace, uneven = max(abs(dFdx(seenFace)), abs(dFdy(seenFace)));
  Dull m; m.color = diffuseColor.rgb; m.rough = min(max(roughnessFactor, 0.0525) + max(uneven.x, max(uneven.y, uneven.z)), 1.0); m.fab = fabOf(m.rough, saturate(dot(normal, eye)));
  ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  float near = flexMapped(vPlace + flex.sunTo.xyz * lift, plainFace), far = clouds * hillsLit(vPlace) * netted(vPlace); litAll = saturate(dot(normal, uSunTo)) * near;
  lit(flex.sun.rgb * far * near, uSunTo, normal, eye, m, reflectedLight);
  if (flex.secondTo.w > 0.0) lit(flex.second.rgb, flex.secondTo.xyz, normal, eye, m, reflectedLight), litAll = max(litAll, saturate(dot(normal, flex.secondTo.xyz)));
  vec3 irradiance = flexSky(skyFace) * PI; float b = reflect(-eye, normal).y, r = m.rough, one = 0.04 * m.fab.x + m.fab.y, lost = 1.0 - (m.fab.x + m.fab.y), twice = one * 0.0857142 / (1.0 - lost * 0.0857142) * lost;
  reflectedLight.indirectDiffuse = irradiance * RECIPROCAL_PI * m.color * (1.0 - one - twice) * open;
  // (a leaf has other leaves about it and not the sky: with all of it on them the shade of a wood is grey)
  reflectedLight.indirectSpecular = (one * mix(mix(uBelow, uFogColor, smoothstep(-0.25 - r, 0.02, b)), uAbove, smoothstep(0.0, 0.7 + r * 0.6, b)) * (1.0 - 0.72 * comes * uOwn.y) + twice * irradiance * RECIPROCAL_PI) * open;
  if (cMixed || uOwn.y > 0.0) {
${IN_SHADE}
  }
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
#ifndef BARE_OF_LAMPS
  if (cLamps) { vec3 sum = vec3(0.0), to; EACH_LAMP(k) { vec3 light = lampLight(int(k), vPlace, to); float d = dot(normal, to); sum += light * (max(d * 0.86 + 0.14, 0.0) + comes * uThroughOf.rgb * 0.3 * saturate(0.5 - 0.5 * d)); } outgoingLight += sum * m.color; }
#endif
${instead(END_GLSL, ['if (uGrade.y != 1.0)', 'if (false)'], ['outgoingLight = throughAir(outgoingLight, vPlace);', 'outgoingLight = outgoingLight * clamp(vThrough, 0.0, 1.0) + max(vAir.rgb, 0.0); flexHaze = saturate(vAir.w);'])}
`;
/** Of grass no shade in corners is reckoned, and none is laid on it. */
const KNOWN = INK('ink = uKnown.x < 0.5 ? vec4(flexInk(plainFace, 0u).rg, 0.0, 0.0) : flexInk(plainFace, uint(uKnown.x + floor(vWho * uKnown.y)))');
/** What is left out between two levels, and what has fallen. */
const PATTERN = '(vState.y >= 0.0 ? speck(floor(gl_FragCoord.xy)) >= vState.y : speck(floor(gl_FragCoord.xy)) < 1.0 + vState.y)';
const YEAR_ON = /* glsl */ `
  bool bole = vMore.z > 0.5;
#ifndef CARD
  bole = bole || (vBole.x < uBole.x && vBole.y < uBole.y);
#endif
  vec4 turnA = vec4(diffuse, 1.0), turnB = turnA; vec3 turned = vec3(0.0, 1.0, 0.0);
  if (uThroughOf.w > 0.5) { turned = turnedAt(vYear.xy, vSpot, turnA, turnB); if (bole) turnA.rgb = turnB.rgb = diffuse; }`;
const TWIG = 'uBole.z > 0.5 && uThroughOf.w > 0.5 && !bole && dice3(floor(vSpot * 5.0)) < 0.5 * bareAt(vYear.x, vYear.y)';
/** `CARD`: leaves drawn on it are cut out; `BOXED`: a picture lies on it from three sides, as on rock; else one lies along it, as bark does, if it has any (`cLaid`). `CUT`: only the depth of leaves, cut out; `SHUT`: their colour where that has been told. `HOLES`: some of it may be left out; `TUFT`: grass. */
const shapeFragment = `#define RIMES vBole.z\n${COLOR}${KNOWN}${HEAD}varying vec3 vYear;
${TURNS_HERE}${TWIGS_GLSL}
varying vec3 vPlace, vSpot, vFacing; varying vec4 vState; varying vec3 vBole; varying mediump vec3 vColor, vThrough; varying mediump vec4 vAir; varying vec4 vMore; flat varying float vWho;
#define vNormal vFacing
#ifdef TUFT
varying vec4 vGround; varying float vUp;
#endif
#ifdef CARD
uniform highp sampler2DArray uLeaves, uLeafWays;
#else
uniform highp sampler2DArray uColors, uDetails;
#endif
${instead(LEANT, ['uniform sampler2D uDetail; uniform vec4 uSurf; uniform vec3 uMean;', ''])}
#ifdef BOXED
varying vec3 vOwn, vOwnFace;
#else
varying vec2 vMapUv;
#endif
void main() {
  vec3 vViewPosition = flex.eye.xyz - vPlace, totalEmissiveRadiance = vec3(0.0); vec4 diffuseColor = vec4(diffuse, 1.0); float roughnessFactor = uTintOf.w, metalnessFactor = 0.0, open = 1.0, lift = vMore.y, clouds = vMore.x, covers = 1.0;
#ifdef HOLES
  if (${PATTERN}) discard;
#endif
#ifdef CARD
${layered(FLAT_MAP(true), 'uLeaves', 'uLeafWays')}
#elif defined(BOXED)
${layered(BOX_MAP, 'uColors', 'uDetails')}
#else
  vec4 told = vec4(0.5, 0.5, roughnessFactor, 1.0); vec2 tilted = vec2(0.0);
  if (cLaid) { ${instead(layered(FLAT_MAP(false), 'uColors', 'uDetails'), ['vec4 texel = ', 'vec4 texel = '], ['), told = ', '); told = '], ['; vec2 tilted = ', '; tilted = '])} }
#endif
  diffuseColor.rgb *= max(vColor, 0.0);
${YEAR_ON}
#ifdef CARD
  if (turned.y < 0.999) diffuseColor.a -= (1.0 - alphaTest) * fallenOf(turned);
  covers = smoothstep(alphaTest, alphaTest + max(fwidth(diffuseColor.a), 1e-4), diffuseColor.a);
  if (${PATTERN}) covers = 0.0;
  if (${TWIG}) covers = 0.0;
#ifndef SHUT
  if (covers < (cMany ? 0.02 : 0.5)) discard;
#endif
#ifdef CUT
  color0 = vec4(0.0, 0.0, 0.0, covers); return;
#endif
#elif defined(HOLES)
  if (turned.y < 0.999 && shedAt(turned)) discard;
#endif
  vec3 normal = normalize(vFacing), nonPerturbedNormal = normal;
#ifdef CARD
  roughnessFactor = mix(roughnessFactor, told.z, 0.7); normal = normalize(normal + leaning(normal, dFdx(vPlace), dFdy(vPlace), dFdx(vMapUv), dFdy(vMapUv), tilted) * 0.8);
#elif defined(BOXED)
  roughnessFactor = mix(roughnessFactor, told.z, min(uSurf.z * 1.4, 1.0)); normal = normalize(normal + boxed * uSurf.z);
  ${MOSS_GLSL}
#else
  if (cLaid) roughnessFactor = mix(roughnessFactor, told.z, min(uSurf.z * 1.4, 1.0)), normal = normalize(normal + leaning(normal, dFdx(vPlace), dFdy(vPlace), dFdx(vMapUv), dFdy(vMapUv), tilted));
#endif
  diffuseColor.rgb *= mix(1.0, told.w, 0.4 * uSurf.z); open = mix(1.0, told.w, uSurf.z);
#ifdef CARD
  if (uBole.z > 0.5 && uThroughOf.w > 0.5 && uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, bareAt(vYear.x, vYear.y));
#endif
${LAID_ON}
  diffuseColor.rgb *= vMore.w; if (bole) comes = 0.0;
#ifdef TUFT
${TUFT_GLSL('uKnown.w > 0.5').points}
#endif
#ifdef HOLES
  if (cKind == 1) { ${KINDS.ice} } else if (cKind == 2) { ${KINDS.glass} } else if (cKind == 3) { totalEmissiveRadiance = diffuse; ${KINDS.glow} }
#endif
${LIT}
#ifdef SHUT
  covers = 1.0;
#endif
  color0 = vec4(flexOut(outgoingLight, 1.0).rgb, covers); TELL_INK;
}`;
/** The shadow of what has holes. */
const shapeShade = `#define FRAGMENT\n#define alphaTest 0.4\n#define diffuse uTintOf.rgb\n${NOISE_GLSL}varying vec3 vYear;
${TURNS_HERE}
varying vec3 vSpot; varying vec2 vMapUv; varying vec4 vState;
#ifdef CARD
uniform highp sampler2DArray uLeaves;
#endif
void main() {
  if (${PATTERN}) discard;
  vec4 turnA, turnB; vec3 turned = vec3(0.0, 1.0, 0.0); if (uThroughOf.w > 0.5) turned = turnedAt(vYear.xy, vSpot, turnA, turnB);
#ifdef CARD
  if (texture(uLeaves, vec3(vMapUv, uSurf.w)).a - (turned.y < 0.999 ? (1.0 - alphaTest) * fallenOf(turned) : 0.0) < alphaTest) discard;
#else
  if (turned.y < 0.999 && shedAt(turned)) discard;
#endif
}`;

// ---- pictures of plants
const KIND_OF = `uniform vec4 uKindRow[${KIND_ROOM * KIND_ROWS}];\nvec4 ofKind(float k, int row) { return uKindRow[row * ${KIND_ROOM} + int(k + 0.5)]; }\n`;
const card = (to: string, there: string): string => instead(CARD_GLSL(to, there), ['float tc = cos(spot.w), ts = sin(spot.w);', 'float tc = turn.x, ts = turn.y;']);
/** Four corners to a plant. (Its numbers are unpacked to what the shared text knows them by.) */
const pictureVertex = `${VERTEX}#define modelMatrix mat4(1.0)\n${WIND_NOW}${NOISE_GLSL}${SNOW_GLSL}${FROST_GLSL}${GUST_GLSL}${CROWD_GLSL}${KIND_OF}${SENT}${WAYS_GLSL}
uniform float uYear; uniform vec3 uFarShade; attribute vec3 foot; attribute vec2 turn, lean, wide, ends; attribute vec4 goes;
#ifdef SHADE
${INTO_MAP}#else
varying vec3 vPlace; varying mediump vec3 vThrough; varying mediump vec4 vAir; varying float vSnowy; flat varying float vWho; varying vec3 vMore; ${TONED}
#endif
${TONE_GLSL}
void main() {
  vec3 position = vec3(gl_VertexIndex == 1 || gl_VertexIndex == 2 || gl_VertexIndex == 4 ? 1.0 : -1.0, gl_VertexIndex == 2 || gl_VertexIndex >= 4 ? 1.0 : -1.0, 0.0), transformed = position;
  vec4 spot = vec4(foot, 0.0), form = vec4(wide, goes.x, goes.y * 255.0), rest = vec4(lean, -1e6, floor(ends.x * 65535.0 + 0.5) + min(goes.z, 0.99));
#ifdef SHADE
${card('flex.sunTo.xyz', '(map > 0 ? 1.0 : smoothstep(uFarShade.x * 0.8, uFarShade.x, away)) * step(away, uFarShade.y)')}
${SHADE_SO}
  gl_Position = intoMap(transformed);
#else
${card('uFarEye - seat', 'smoothstep(reach.x, reach.y, away)')}
${STANDS_SO}
  vPlace = transformed; vWho = fract(dot(floor(spot.xz * 8.0 + 0.5), vec2(0.0754877, 0.0438290))); vMore = vec3(flexClouds(vPlace), 1.2 - dot(vPlace - seat, flex.sunTo.xyz), ${rimes('seat', 'vPlace', 'vec3(0.0, 1.0, 0.0)')});
  ${SNOWS}
  ${AIR_THERE}
  gl_Position = flex.clip * vec4(vPlace, 1.0);
#endif
  if (vShare.z == 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const PICTURED = '#define RIMES vMore.z\n#define vState vec4(0.0, 1.0, 0.0, 0.0)\n#define vSpot (vPlace)\n';
const pictureFragment = `${COLOR}${KNOWN}${PICTURED}${HEAD}${WAYS_SEEN_GLSL}${TWIGS_GLSL}
uniform vec2 uFarSoft; varying vec3 vPlace; varying mediump vec3 vThrough; varying mediump vec4 vAir; flat varying float vWho; varying vec3 vMore; ${TONED}
void main() {
  vec3 vViewPosition = flex.eye.xyz - vPlace, totalEmissiveRadiance = vec3(0.0), normal, nonPerturbedNormal; vec4 diffuseColor; float roughnessFactor = uTintOf.w, metalnessFactor = 0.0, open = 1.0, lift = vMore.y, clouds = vMore.x; const bool bole = true;
${SEEN_SO}
${FACES_SO}
  if (uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, vBare.x);
${instead(LAID_ON, [`if (uThroughOf.w > 0.5) ${TURNED}`, ''])}
  comes *= 1.0 - vBare.y * faces.a / opaque;
${LIT}
  color0 = vec4(flexOut(outgoingLight, 1.0).rgb, diffuseColor.a); TELL_INK;
}`;
const pictureShade = `#define FRAGMENT\n${NOISE_GLSL}${WAYS_SEEN_GLSL}
void main() { if (threeWays(vPick.w * 2.0).a < 0.45 || speck(floor(gl_FragCoord.xy)) < 1.0 - abs(vShare.z)) discard; }`;
/** A plant from every way at once, three times as sharp as is kept: its tint and what it is cut out of, and the way it faces. A paint of its own tells the box (`uTall`), and in metres where it is bole (`uBole`). */
const paintVertex = `${VERTEX}${LAID}${WAYS_GLSL}
attribute vec3 position; attribute vec2 facing, uv; attribute vec4 tone; varying vec2 vStem, vAt; varying vec3 vColor, vFaces;
void main() {
  vec2 cell = vec2(mod(float(gl_InstanceIndex), uWays), floor(float(gl_InstanceIndex) / uWays));
  vec3 f = wayOf(cell), r = rightOf(f), q = position - vec3(0.0, uTall.z, 0.0);
  vec2 at = vec2(dot(q, r), dot(q, cross(f, r))) / extent(f, uTall.xy);
  vStem = vec2(position.y, length(position.xz)); vColor = tone.rgb * tone.rgb * uMeanOf.w; vFaces = unfolded(facing); vAt = uv;
  gl_Position = vec4((cell + clamp(at, -1.0, 1.0) * 0.5 + 0.5) / uWays * 2.0 - 1.0, 0.5 + 0.5 * dot(q, f) / (length(uTall.xy) * 2.0), 1.0);
}`;
const paintFragment = `${FRAGMENT}varying vec2 vStem, vAt; varying vec3 vColor, vFaces; layout(location = 0) out vec4 tint; layout(location = 1) out vec4 faces;
#ifdef CARD
uniform highp sampler2DArray uLeaves;
#endif
void main() {
  vec3 c = vColor * uTintOf.rgb; bool bole = distance(vAt, vec2(${PLAIN.join(', ')})) < 0.003;
#ifdef CARD
  vec4 p = texture(uLeaves, vec3(vAt, uSurf.w)); if (p.a < 0.4) discard; c *= mix(vec3(1.0), p.rgb, uSurf.y);
#else
  bole = bole || (vStem.x < uBole.x && vStem.y < uBole.y);
#endif
  tint = vec4(sqrt(clamp(c, 0.0, 1.0)), 1.0); faces = vec4(normalize(vFaces) * 0.5 + 0.5, bole ? 1.0 : uTall.w);
}`;
/** Laid down on its sheets: nine points to one. */
const layFragment = `#define FRAGMENT\nuniform highp sampler2D uTinted, uFaced; layout(location = 0) out vec4 tint; layout(location = 1) out vec4 faces;
void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 3; vec4 a = vec4(0.0), b = a; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) a += texelFetch(uTinted, p + ivec2(i, j), 0), b += texelFetch(uFaced, p + ivec2(i, j), 0); tint = a / 9.0; faces = b / 9.0; }`;

type One = { name: string; stage: 'vert' | 'frag'; text: string; group: 'things'; defines?: string[] };
const one = (name: string, stage: One['stage'], text: string, ...defines: string[]): One => ({ name, stage, text, group: 'things', defines }), both = (name: string, text: string, ...defines: string[]): One[] => [one(`${name}_frag`, 'frag', text, ...defines), one(`${name}_ink_frag`, 'frag', text, ...defines, 'INK')];
export const THINGS: One[] = [
  one('shape_vert', 'vert', shapeVertex), one('rock_vert', 'vert', shapeVertex, 'BOXED'), one('tuft_vert', 'vert', shapeVertex, 'TUFT'), one('shape_shade_vert', 'vert', shapeVertex, 'SHADE'),
  // (leaves twice over: a crown hides itself, and a wood its crowns, and what of them is not seen is never lit)
  one('leaf_cut_frag', 'frag', shapeFragment, 'CARD', 'CUT', 'BARE_OF_LAMPS'), ...both('leaf', shapeFragment, 'CARD', 'SHUT'), ...both('bark', shapeFragment), ...both('rock', shapeFragment, 'BOXED'),
  // (what may leave out points of itself in shaders of their own: where a shader can do so at all, some cards look at depth only after it)
  ...both('bark_holed', shapeFragment, 'HOLES'), ...both('rock_holed', shapeFragment, 'BOXED', 'HOLES'),
  ...both('tuft_leaf', shapeFragment, 'CARD', 'TUFT'), ...both('tuft', shapeFragment, 'TUFT'), ...both('tuft_holed', shapeFragment, 'TUFT', 'HOLES'),
  one('leaf_shade_frag', 'frag', shapeShade, 'CARD'), one('holed_shade_frag', 'frag', shapeShade),
  one('picture_vert', 'vert', pictureVertex), ...both('picture', pictureFragment, 'BARE_OF_LAMPS'), one('picture_shade_vert', 'vert', pictureVertex, 'SHADE'), one('picture_shade_frag', 'frag', pictureShade),
  one('paint_vert', 'vert', paintVertex), one('paint_frag', 'frag', paintFragment), one('paint_leaf_frag', 'frag', paintFragment, 'CARD'), one('lay_frag', 'frag', layFragment),
];
