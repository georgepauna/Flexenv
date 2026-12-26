// The text of the Vulkan renderer's shaders. What ground, water and sky look like is written once, in `src/three` and `src/sky`: here
// that text is put between a head and an end of Vulkan's. `shaders.ts` compiles it.
import { readFileSync } from 'node:fs';
import { hash } from '../../src/rng';
import { SKY_GLSL } from '../../src/sky';
import { AIR_GLSL, END_GLSL, IN_SHADE, NET_GLSL, RIM } from '../../src/three/air';
import { LAYER_FRAGMENT, PAINT_FRAGMENT } from '../../src/three/clouds';
import { GROUND_GLSL } from '../../src/three/groundshader';
import { HILLS_GLSL } from '../../src/three/light';
import { LIQUID_GLSL } from '../../src/three/liquid';
import { REAL } from '../../src/three/manners';
import { SKY_PAINT } from '../../src/three/mirror';
import { CLOUDY_GLSL, LOOK_GLSL, NOISE_GLSL, STANDS_GLSL } from '../../src/three/shaders';
import { BODY_FRAGMENT, DOME_FRAGMENT, OUT_GLSL, STARS_FRAGMENT, STARS_VERTEX } from '../../src/three/sky';
import { RIPPLE_GLSL, RIPPLES_PAINT } from '../../src/three/swell';

/** What the shared frame has already, by the name our shaders have for it. */
export const FRAME: Record<string, string> = {
  uSunTo: 'flex.sunTo.xyz', uSun: '(flex.sun.rgb * 0.31830988618)', uFogColor: 'flex.fog.rgb', uFogGlow: 'flex.glow.rgb', uFogHue: 'flex.hue.rgb', uFog: 'vec2(flex.fog.w, flex.glow.w)', uFogFloor: 'flex.hue.w', uUnder: 'flex.under.yxz', uUnderColor: 'flex.underColor.rgb', uUnderFades: 'flex.underFades.rgb',
  uSnow: 'flex.lying.xy', uWet: 'flex.lying.zw', uSeed: 'floatBitsToUint(flex.count.w)', uTime: 'flex.eye.w', uStands: 'flex.eye.xyz', uPixels: '(flex.size.y / 900.0)',
};
/** Numbers of a tile that its points ask for, sent with the call that draws it; and those its corners ask for, a row to a tile. (Not all of them with the call: where both shaders ask for what comes with it, the driver of a card for the hand has been seen to lose what the corners reckon.) */
export const PUSHED = { ground: ['uvec4 layers', 'uvec2 lamps'], water: ['uvec2 lamps'], sky: [] as string[], trains: [] as string[] }, PLACED = ['vec4 tile', 'vec4 facet', 'int first'];
/** Numbers that are no place and no length are told the ground's shader as short ones, or all that is reckoned with them would be long: a small card is twice as fast with short ones. */
export const SHORT = ['uShade', 'uShadowTint', 'uMore', 'uPoster', 'uAbove', 'uBelow', 'uLine', 'uGrade', 'uGround', 'uSnowLayer', 'uNet'];
/** What goes from the corners to the points of a triangle: the same place in every shader. */
export const VARIES = ['vPlace', 'vCloudy', 'vFacing', 'vShareA', 'vShareB', 'vLies', 'vLands', 'vAir', 'vWood', 'vHides', 'vViewPosition', 'vFlow', 'vOf', 'vHigh', 'vWay', 'vRay', 'vMist', 'vEven', 'vRay2', 'vMist2', 'vEven2', 'vUv', 'vColor', 'vSoft', 'vP', 'vAt', 'vRight', 'vUp', 'vTint', 'vLamp'];
/** (no pair of shaders uses all of them, and a card need not have more than fifteen places) */
export const PLACE: Record<string, number> = { vThrough: 10, vViewPosition: 2, vFlow: 3, vOf: 4, vHigh: 5, vWay: 0, vRay: 1, vMist: 2, vEven: 3, vRay2: 4, vMist2: 5, vEven2: 6, vUv: 0, vColor: 1, vSoft: 2, vP: 1, vAt: 2, vRight: 3, vUp: 4, vTint: 5, vLamp: 6 };
export const INPUTS: Record<string, number> = { position: 0, normal: 1, above: 2, morph: 3, shareA: 4, shareB: 5, overA: 6, overB: 7, lies: 8, lands: 9, wood: 10, tile: 11, facet: 12, first: 13, depth: 1, flow: 2, of: 3, star: 1, at: 0, right: 1, up: 2, tint: 3, lamp: 4 };

const instead = (text: string, ...by: (readonly [was: string, is: string])[]): string => by.reduce((t, [was, is]) => {
  if (!t.includes(was)) throw new Error(`a shader has no "${was.trim().slice(0, 80)}" to put anything in place of`);
  return t.replace(was, () => is);
}, text);

/** What three.js puts before a shader or has under these names. "The eye's frame" of our fragments is one that stands where the eye does and is turned as the world is: nothing in them asks for more, and every way is one of the world's. */
const COMMON = /* glsl */ `
#define PI 3.141592653589793
#define RECIPROCAL_PI 0.3183098861837907
#define saturate(a) clamp(a, 0.0, 1.0)
#define isOrthographic (flex.count.z > 0.0)
#define cameraPosition flex.eye.xyz
#define STANDS flex.eye.xyz
struct IncidentLight { vec3 color; vec3 direction; };
struct ReflectedLight { mediump vec3 directDiffuse; mediump vec3 directSpecular; mediump vec3 indirectDiffuse; mediump vec3 indirectSpecular; };
vec3 toEye(vec3 place) { return isOrthographic ? vec3(flex.view[0][2], flex.view[1][2], flex.view[2][2]) : normalize(flex.eye.xyz - place); }
`;
/** The air, the hills and the clouds are asked of the shared frame, so that a house and the ground under it stand in one light. */
const SHARED_AIR = 'float airGone(vec3 place) { return flexGone(place); } vec3 throughAir(vec3 color, vec3 place) { return flexAir(color, place); }\n';
const SHARED_HILLS = 'float hillsLit(vec3 place) { return flexHills(place); }\n', SHARED_CLOUDS = 'float cloudy(vec3 place, vec3 to) { return flexClouds(place); }\n';
const FRAGMENT = `#define FRAGMENT\n#define viewMatrix mat4(1.0)\n${COMMON}`;
const VERTEX = `${COMMON}#define viewMatrix flex.view\n#define projectionMatrix flex.projection\n`;
const INK = (told: string): string => `\n#ifdef INK\nlayout(location = 1) out vec4 ink;\n/* the way a triangle itself faces, to the eye: with one that is made soft over its corners flat ground would seem to have hollows */\nvec3 facetOf(vec3 at) { vec3 n = cross(dFdx(at), dFdy(at)), eye = flex.eye.xyz - at; return dot(n, n) > 0.0 ? n * (dot(n, eye) < 0.0 ? -1.0 : 1.0) : eye; }\n#define TELL_INK ${told}\n#else\n#define TELL_INK\n#endif\n`;
const COLOR = 'layout(location = 0) out vec4 color0;\n';
/** The frame's lamps, just as the materials of buildings and of people have them: how their light is lost on the way, how it wavers, and how it reaches round a face. Which of them reach a tile comes with the call that draws it, a bit for each. */
const LAMPS_NEAR = /* glsl */ `
/* what of a lamp's light comes to a place, and which way it stands */
vec3 lampLight(int k, vec3 at, out vec3 to) {
  FlexLamp l = flexLamps.lamp[k]; to = l.at.xyz - at; float d = length(to), q = min(d / abs(l.at.w), 1.0), t = flex.eye.w, ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)); to /= max(d, 0.001); q = 1.0 - q * q;
  return l.light.rgb * (1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7))) * (q * q / (0.32 + d * d * 0.55));
}
#define EACH_LAMP(k) for (int h = 0; h < 2; h++) for (uint left = lamps[h], k = 0u; left != 0u && (k = uint(h * 32 + findLSB(left))) < 64u; left &= left - 1u)
`;

const GROUND = `#define MIXES cMixes\n#define SIDES cSides\n#define CLOSE cClose\n#define FALLEN cFallen\n#define STRETCH cStretch\n`;
/** (which surfaces a tile has goes with the call that draws it: nothing of that is carried from its corners) */
const groundPassed = `${instead(GROUND_GLSL.passed, ['flat varying uvec4 vLayers;', ''])}\n#define vLayers layers\n`, groundRaised = instead(GROUND_GLSL.raised, ['vLayers = layers;', '']);
const groundVertex = `${VERTEX}attribute vec3 position; attribute vec4 normal; attribute int first; varying vec3 vPlace, vFacing; varying float vCloudy; varying mediump vec4 vAir; varying mediump vec3 vThrough;
${SHARED_CLOUDS}${groundPassed}${GROUND_GLSL.vertex}
void main() {
  ${instead(GROUND_GLSL.facing, ['vec3(normal)', 'normal.xyz'])} vFacing = objectNormal;
  vec3 transformed = position; ${groundRaised}
  vPlace = transformed; vCloudy = flexClouds(transformed); gl_Position = flex.clip * vec4(transformed, 1.0);
  // (the air between changes so slowly that its corners know it: so much of a color comes through it, and so much it adds)
  vec3 none = flexAir(vec3(0.0), transformed); vThrough = flexAir(vec3(1.0), transformed) - none; vAir = vec4(none, flexHaze);
}`;
/** (what is said of the surfaces lies among the numbers here and in no picture, for every point of ground asks it ten times and more; the colour of a whole picture is one row more of it) */
const groundFound = instead(GROUND_GLSL.fragment, ['uniform highp sampler2D uKinds;', 'uniform vec4 uKindOf[384];'], ['texelFetch(uKinds, ivec2(int(layer), row), 0)', 'uKindOf[(row) * 64 + int(layer)]'], ['(1.0 / max(textureLod(uColors, vec3(0.5, 0.5, layer), 16.0).rgb, 0.003))', 'kindOf(layer, 5).rgb'], ['(kindOf(layer, 3).rgb / max(kindOf(layer, 2).rgb, vec3(0.01)) * kindOf(layer, 4).rgb)', 'kindOf(layer, 3).rgb']);
const groundFragment = `${COLOR}${INK('ink = flexInk(facetOf(vPlace), 0u)')}${FRAGMENT}${GROUND}${NOISE_GLSL}${SHARED_AIR}${SHARED_HILLS}${LOOK_GLSL}${RIPPLE_GLSL}
varying vec3 vPlace, vFacing; varying float vCloudy; varying mediump vec4 vAir; varying mediump vec3 vThrough; uniform vec4 uGrade; uniform float uNet;
#define vNormal vFacing
${groundPassed}${groundFound}${NET_GLSL}
/* a dull surface as three.js's standard one: GGX, with Smith's shade and Schlick's rise, and what is thrown to and fro between its little faces */
struct Dull { mediump vec3 color; mediump float rough; mediump vec2 fab; };
/* (three.js has a table for this. Laid through it, for what is no smoother than wet earth: 0.002 from its gloss on average, 0.017 at most) */
mediump vec2 fabOf(mediump float rough, mediump float s) {
  mediump float r = max(rough, 0.3), k = 1.0 - s; k *= k;
  return vec2(-0.0414 + s * (1.8585 - s * (0.4951 + 0.3459 * s)) + r * (2.568 - s * (3.5351 - 1.73 * s) + r * (0.2092 * s - 2.5573 + 0.9297 * r)), max(k * k * (0.9342 + s * (0.5802 + 0.1552 * s) + r * (1.2114 * r - 2.0718 - 0.7082 * s)), 0.0));
}
void shone(vec3 light, vec3 to, vec3 n, vec3 eye, Dull m, inout ReflectedLight sum) {
  float l = saturate(dot(n, to)); if (l <= 0.0) return;
  vec3 h = normalize(to + eye); float v = saturate(dot(n, eye)), c = saturate(dot(n, h)), a = m.rough * m.rough, a2 = a * a, f = 0.04 + 0.96 * exp2((-5.55473 * saturate(dot(eye, h)) - 6.98316) * saturate(dot(eye, h)));
  float shade = 0.5 / max(l * sqrt(a2 + (1.0 - a2) * v * v) + v * sqrt(a2 + (1.0 - a2) * l * l), 1e-6), k = c * c * (a2 - 1.0) + 1.0, all = 0.04 * m.fab.x + m.fab.y;
  sum.directSpecular += light * l * f * shade * RECIPROCAL_PI * a2 / (k * k) * (1.0 + 0.04 * (1.0 / max(m.fab.x + m.fab.y, 1e-4) - 1.0));
  sum.directDiffuse += light * l * RECIPROCAL_PI * m.color * (1.0 - f);
}
mediump float litAll = 0.0;
${LAMPS_NEAR}
void main() {
  mediump vec4 diffuseColor = vec4(1.0); vec3 totalEmissiveRadiance = vec3(0.0), vViewPosition = flex.eye.xyz - vPlace; vec3 vSpot = vPlace; const vec4 uOwn = vec4(0.0, 0.0, 1.0, 0.0); vec4 vSeen = vec4(flex.lens.w, vCloudy, 0.0, 0.0);
${GROUND_GLSL.found}
  vec3 plainFace = normalize(vFacing), normal = groundWay, eye = toEye(vPlace), upView = vec3(0.0, 1.0, 0.0), seenFace = mat3(flex.view) * plainFace, uneven = max(abs(dFdx(seenFace)), abs(dFdy(seenFace)));
  if (cMixed) diffuseColor.rgb = pigmentOf(diffuseColor.rgb);
  Dull m; m.color = diffuseColor.rgb; m.rough = min(max(groundRough, 0.0525) + max(uneven.x, max(uneven.y, uneven.z)), 1.0); m.fab = fabOf(m.rough, saturate(dot(normal, eye)));
  ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  float near = flexMapped(vPlace, plainFace), far = vCloudy * hillsLit(vPlace) * netted(vPlace); litAll = saturate(dot(normal, uSunTo)) * near;
  shone(flex.sun.rgb * far * near, uSunTo, normal, eye, m, reflectedLight);
  if (flex.secondTo.w > 0.0) shone(flex.second.rgb, flex.secondTo.xyz, normal, eye, m, reflectedLight), litAll = max(litAll, saturate(dot(normal, flex.secondTo.xyz)));
  // the sky and the ground, in what is lit and in what shines
  vec3 irradiance = flexSky(normal) * PI; float b = reflect(-eye, normal).y, r = m.rough, one = 0.04 * m.fab.x + m.fab.y, lost = 1.0 - (m.fab.x + m.fab.y), twice = one * 0.0857142 / (1.0 - lost * 0.0857142) * lost;
  reflectedLight.indirectDiffuse = irradiance * RECIPROCAL_PI * m.color * (1.0 - one - twice);
  reflectedLight.indirectSpecular = one * mix(mix(uBelow, uFogColor, smoothstep(-0.25 - r, 0.02, b)), uAbove, smoothstep(0.0, 0.7 + r * 0.6, b)) + twice * irradiance * RECIPROCAL_PI;
${GROUND_GLSL.shut}
  if (cMixed) {
${IN_SHADE}
  }
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  if (cLamps) { vec3 sum = vec3(0.0), to; EACH_LAMP(k) { vec3 light = lampLight(int(k), vPlace, to); sum += light * max(dot(normal, to) * 0.86 + 0.14, 0.0); } outgoingLight += sum * m.color; }
  if (cDrawn) {
${RIM}
  }
${instead(END_GLSL, ['if (uGrade.y != 1.0)', 'if (cDrawn && uGrade.y != 1.0)'], ['outgoingLight = throughAir(outgoingLight, vPlace);', 'outgoingLight = outgoingLight * vThrough + vAir.rgb; flexHaze = vAir.w;'])}
  color0 = flexOut(outgoingLight, 1.0); TELL_INK;
}`;

const NONE = { '#include <common>': '', '#include <packing>': '', '#include <lights_pars_begin>': '', '#include <shadowmap_pars_vertex>': '', '#include <logdepthbuf_pars_vertex>': '', '#include <logdepthbuf_vertex>': '', '#include <shadowmap_vertex>': '', '#include <shadowmap_pars_fragment>': '', '#include <logdepthbuf_pars_fragment>': '', '#include <logdepthbuf_fragment>': '' };
const plain = (text: string): string => Object.entries(NONE).reduce((t, [was, is]) => t.replaceAll(was, is), text);
const WATER = '#define LIQUID 0\n#define MANNER 0\n#define FEW cFew\n#define NIGH cNigh\n#define SHARP cSharp\n#define SKIES cSkies\n#define REACHES cReaches\n#define REACH cReach\n#define BLIND\n#define USE_REVERSED_DEPTH_BUFFER\n';
const waterVertex = `${VERTEX}#define modelMatrix mat4(1.0)\n#define normalMatrix mat3(flex.view)\nattribute vec3 position;\n${WATER}${instead(plain(LIQUID_GLSL.vertex), [CLOUDY_GLSL, SHARED_CLOUDS], [STANDS_GLSL, ''], ['vViewPosition = -mvPosition.xyz;', 'vViewPosition = flex.eye.xyz - worldPosition.xyz;'])}`;
/** three.js's round of the lamps: each through `glinted`. (The frame's own are told as bright as a sun that lights a wall as much; and a hair short of a whole direction, by which `glinted` knows them from the sun, which hills may hide.) */
const ROUND = /* glsl */ `
  { IncidentLight lamp = IncidentLight(flex.sun.rgb * flexMapped(vPlace, vec3(0.0, 1.0, 0.0)), uSunTo); glinted(lamp, -vViewPosition, normal, eye, vec3(0.0), material, reflectedLight);
    if (flex.secondTo.w > 0.0) { lamp = IncidentLight(flex.second.rgb, flex.secondTo.xyz); glinted(lamp, -vViewPosition, normal, eye, vec3(0.0), material, reflectedLight); }
#ifdef LIT
    EACH_LAMP(k) { lamp.color = lampLight(int(k), vPlace, lamp.direction) * PI; lamp.direction *= 0.999; glinted(lamp, -vViewPosition, normal, eye, vec3(0.0), material, reflectedLight); }
#endif
  }
`;
const waterFragment = `${COLOR}${INK('ink = flexInk(facetOf(vPlace), 1u) * hides')}${FRAGMENT}${WATER}${SHARED_AIR}${NOISE_GLSL}${LIQUID_GLSL.shared}${instead(LIQUID_GLSL.lamps, [HILLS_GLSL, SHARED_HILLS])}
#ifdef LIT${LAMPS_NEAR}#endif
/* puts a color on the picture that hides so much of what is behind it */
void lay(vec3 color, float hides) { color0 = flexOut(min(max(color, vec3(0.0)), vec3(40.0)), hides); TELL_INK; }
${instead(plain(REAL), ['#include <lights_fragment_begin>', ROUND])}`;

// ---- the sky: all of it stands at the far end of everything, behind whatever is solid
const FAR = /* glsl */ `
vec4 farAway(vec3 way) { vec3 v = mat3(flex.view) * way; vec4 at = isOrthographic ? vec4(v.x * 2.0 * projectionMatrix[0][0] / abs(projectionMatrix[1][1]), -v.y * 2.0, 0.0, -v.z) : projectionMatrix * vec4(v, 1.0); return vec4(at.xy, 0.0, at.w); }
`;
const TURN = 'uniform vec4 uTurning[3];\n#define uTurn mat3(uTurning[0].xyz, uTurning[1].xyz, uTurning[2].xyz)\n';
/** (what lies over the clear sky says nothing of lines: they are the dome's) */
const NO_INK = INK('ink = vec4(0.0)');
/** Clear air, on a dome whose corners know it along each way; closer together at its edge, where its colour changes most. */
const domeVertex = `${VERTEX}${SKY_GLSL}${FAR}
uniform vec3 uTo[2]; uniform vec3 uLight[2]; varying vec3 vWay, vRay, vMist, vEven, vRay2, vMist2, vEven2;
void main() {
  int c = gl_VertexID % 73, r = gl_VertexID / 73; float k = float(max(r - 3, 0)) / 40.0, e = r == 0 ? -PI * 0.5 : r == 1 ? -PI / 6.0 : r == 2 ? -PI / 30.0 : k * k * PI * 0.5, a = float(c) / 72.0 * 2.0 * PI;
  vWay = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); vec3 w = normalize(vec3(vWay.x, max(vWay.y, 0.0), vWay.z) + vec3(0.0, r < 3 ? 1e-6 : 0.0, 0.0));
  airAlong(w, uTo[0], uLight[0], vRay, vMist, vEven); airAlong(w, uTo[1], uLight[1], vRay2, vMist2, vEven2);
  gl_Position = farAway(vWay);
}`;
const domeFragment = `${COLOR}${INK('ink = vec4(0.5, 0.5, 0.0, 1.0)')}${FRAGMENT}#define MANNER 0\n#define FOLDS cFolds\n${instead(DOME_FRAGMENT, [AIR_GLSL, SHARED_AIR], ['uniform mat3 uStarry;', TURN], ['uStarry * w', 'w * uTurn'], [`gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);\n${OUT_GLSL}`, 'color0 = flexOut(max(c, vec3(0.0)), 1.0); TELL_INK;'],
  // (a grain finer than a step of the screen's colours, or a clear evening shows them as rings: the picture lays them out by itself, and so it is somewhat less of one)
  ['if (linearToOutputTexel(vec4(0.25)).r > 0.4) gl_FragColor.rgb +=', 'if (FLEX_STRAIGHT) color0.rgb += 0.6 *'])}`;
/** A star is a small card: how large a point may be is no promise of Vulkan's. */
const starsVertex = `${VERTEX}#define STAR_SIZE 1.1\n#define STAR_LIGHT 1.8\nvarying vec2 vUv;\n${instead(STARS_VERTEX, [AIR_GLSL, SHARED_AIR], ['vec4 lensed(vec3 v) { return isOrthographic ? vec4(v.x * 2.0 * projectionMatrix[0][0] / projectionMatrix[1][1], v.y * 2.0, -v.z - 0.02, -v.z) : projectionMatrix * vec4(v, 1.0); }\nvec4 farAway(vec3 way) { return lensed(mat3(viewMatrix) * way).xyww; }', FAR], ['attribute vec3 star;', 'attribute vec3 position, star;'], ['uniform mat3 uTurn;', TURN], ['gl_PointSize = max(size, 1.4) + 1.0; vSoft = gl_PointSize;', 'vSoft = max(size, 1.4) + 1.0; vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);'])}`.replace(/\}$/, '  gl_Position.xy += (vUv * 2.0 - 1.0) * vSoft * flex.size.zw * gl_Position.w;\n}');
const starsFragment = `${COLOR}${NO_INK}${FRAGMENT}varying vec2 vUv;\n${instead(STARS_FRAGMENT, ['gl_PointCoord', 'vUv'], ['gl_FragColor = vec4(', 'color0 = vec4(flexOut('], [`, 1.0);\n${OUT_GLSL}`, ', 1.0).rgb, 0.0); TELL_INK;'])}`;
/** A sun, a moon or a planet: a row to each, and `right` has how much larger than itself its card is, `at` how large it is, `tint` how bright. */
const bodyVertex = `${VERTEX}${FAR}attribute vec4 at, right, up, tint, lamp; flat varying vec4 vAt, vRight, vUp, vTint, vLamp; varying vec2 vP; varying vec3 vWay;
void main() {
  vAt = at; vRight = right; vUp = up; vTint = tint; vLamp = lamp; vP = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * right.w;
  vec3 w = at.xyz + (right.xyz * vP.x + up.xyz * vP.y) * at.w; vWay = normalize(w); gl_Position = farAway(w);
}`;
const bodyFragment = `${COLOR}${NO_INK}${FRAGMENT}#define MANNER 0\n#define CARD 22.0\nflat varying vec4 vAt, vRight, vUp, vTint, vLamp;\n#define uAt vAt.xyz\n#define uRight vRight.xyz\n#define uUp vUp.xyz\n#define uColor vTint.rgb\n#define uBright vTint.w\n#define uLamp vLamp.xyz\n${instead(BODY_FRAGMENT, [AIR_GLSL, SHARED_AIR], ['uniform vec3 uAt, uRight, uUp, uColor, uLamp; uniform float uBright;', ''], [`gl_FragColor = vec4(c * left, 1.0);\n${OUT_GLSL}\n  gl_FragColor.a = whole * max(left.r, left.g);`, 'color0 = vec4(flexOut(c * left, 1.0).rgb, whole * max(left.r, left.g)); TELL_INK;'])}`;
/** One picture and another by their names: a row of them is no promise of Vulkan's either, where a number says which. */
const twoNamed = (text: string): string => instead(text, ['uniform sampler2D uPainted[2];', 'uniform sampler2D uPaintedWas, uPaintedNow;']).replaceAll('uPainted[0]', 'uPaintedWas').replaceAll('uPainted[1]', 'uPaintedNow');
/** The whole sky's clouds, seen from where the eye was when that painting was begun, and as far gone as they were then: its strips are painted one after the other. */
const cloudsPaint = (own: string): string => `${COLOR}${own}${FRAGMENT}#define SLICES cSlices\n${instead(PAINT_FRAGMENT, [`#define STANDS cameraPosition\n${AIR_GLSL}`, SHARED_AIR]).replace(/gl_FragColor/g, 'color0')}`;
const paintedClouds = cloudsPaint('#define ROUND\n#define uCloudDrift uPaintDrift\n').replace('#define cameraPosition flex.eye.xyz', 'uniform vec3 uPaintEye;\n#define cameraPosition uPaintEye'), ownClouds = cloudsPaint('#define FINE\n#define uPixel uOwnPixel\n');
const layerVertex = `${VERTEX}${FAR}varying vec3 vWay;
void main() {
  int c = gl_VertexID % 73, r = gl_VertexID / 73; float k = float(max(r - 3, 0)) / 40.0, e = r == 0 ? -PI * 0.5 : r == 1 ? -PI / 6.0 : r == 2 ? -PI / 30.0 : k * k * PI * 0.5, a = float(c) / 72.0 * 2.0 * PI;
  vWay = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); gl_Position = farAway(vWay);
}`;
const layerFragment = `${COLOR}${NO_INK}${FRAGMENT}${twoNamed(instead(LAYER_FRAGMENT, [AIR_GLSL, SHARED_AIR], ['  if (c.a < 0.004) discard;\n', ''], ['gl_FragColor = vec4(throughAir(c.rgb, cameraPosition + vec3(w.x, max(w.y, 0.0), w.z) * 1e6), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n  gl_FragColor.a = c.a;', 'color0 = vec4(flexOut(throughAir(c.rgb, cameraPosition + vec3(w.x, max(w.y, 0.0), w.z) * 1e6), 1.0).rgb * c.a, c.a); TELL_INK;']))}`;
const wholeVertex = 'varying vec2 vUv;\nvoid main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
/** The sky as water mirrors it, seen from over the water wherever the eye is. */
const panorama = `${COLOR}${FRAGMENT.replace('#define cameraPosition flex.eye.xyz', '#define cameraPosition vec3(flex.eye.x, max(flex.eye.y, 1.0), flex.eye.z)').replace(/#define STANDS .*\n/, '').replace(/vec3 toEye.*\n/, '')}#define MANNER 0\n${twoNamed(SKY_PAINT).replace(/gl_FragColor/g, 'color0')}`;
const ripples = `${COLOR}${RIPPLES_PAINT.replace(/gl_FragColor/g, 'color0')}`;

export interface Shader { name: string; stage: 'vert' | 'frag'; text: string; group: 'ground' | 'water' | 'sky' | 'trains'; defines?: string[]; frame?: Record<string, string>; bare?: boolean }
const both = (name: string, text: string, group: Shader['group'], defines: string[] = []): Shader[] => [{ name: `${name}_frag`, stage: 'frag', text, group, defines }, { name: `${name}_ink_frag`, stage: 'frag', text, group, defines: [...defines, 'INK'] }];
export const LIST: Shader[] = [
  { name: 'ground_vert', stage: 'vert', text: groundVertex, group: 'ground' }, { name: 'wooded_vert', stage: 'vert', text: groundVertex, group: 'ground', defines: ['WOODED'] }, ...both('ground', groundFragment, 'ground'), ...both('wooded', groundFragment, 'ground', ['WOODED']),
  { name: 'water_vert', stage: 'vert', text: waterVertex, group: 'water' }, { name: 'open_vert', stage: 'vert', text: waterVertex, group: 'water', defines: ['OPEN'] }, ...both('water', waterFragment, 'water'),
  // (a shader of its own: with a switch for it, as the ground has one, all water was a twentieth slower on a card for the hand while no lamp was near)
  ...both('lit', waterFragment, 'water', ['LIT']),
  { name: 'dome_vert', stage: 'vert', text: domeVertex, group: 'sky' }, ...both('day', domeFragment, 'sky'), ...both('night', domeFragment, 'sky', ['NIGHT']), { name: 'stars_vert', stage: 'vert', text: starsVertex, group: 'sky' }, ...both('stars', starsFragment, 'sky'),
  { name: 'body_vert', stage: 'vert', text: bodyVertex, group: 'sky' }, ...both('sun', bodyFragment, 'sky', ['KIND 0']), ...both('moon', bodyFragment, 'sky', ['KIND 1']), ...both('planet', bodyFragment, 'sky', ['KIND 2']), ...both('ringed', bodyFragment, 'sky', ['KIND 2', 'RINGS']),
  // (beams of the sun between clouds where there is a finish, as in the three.js view)
  { name: 'layer_vert', stage: 'vert', text: layerVertex, group: 'sky' }, ...both('layer', layerFragment, 'sky'), ...both('beams', layerFragment, 'sky', ['BEAMS']), { name: 'painted_frag', stage: 'frag', text: paintedClouds, group: 'sky' }, { name: 'own_frag', stage: 'frag', text: ownClouds, group: 'sky' },
  { name: 'whole_vert', stage: 'vert', text: wholeVertex, group: 'trains', bare: true }, { name: 'mirror_frag', stage: 'frag', text: panorama, group: 'sky', frame: { ...FRAME, uUnder: 'vec3(0.0)' } }, { name: 'ripples_frag', stage: 'frag', text: ripples, group: 'trains', bare: true },
];
/** The test program's own: a slab of what buildings are drawn with, to hold the light of lamps on the ground to. */
export const SLAB = [['slab_vert', 'slab.vert'], ['slab_frag', 'slab.frag'], ['slab_ink_frag', 'slab.frag', '-DINK']];
/** What a game's quality changes without another shader: the shared constants end at 9. */
export const CONSTANTS = 'layout(constant_id = 10) const int cFew = 14;\nlayout(constant_id = 11) const float cNigh = 50.0;\nlayout(constant_id = 12) const float cSharp = 4.0;\nlayout(constant_id = 13) const int cSkies = 2;\nlayout(constant_id = 14) const int cReaches = 7;\nlayout(constant_id = 15) const float cReach = 2.815;\nlayout(constant_id = 16) const float cStretch = 8.0;\nlayout(constant_id = 17) const int cMixes = 3;\nlayout(constant_id = 18) const bool cSides = true;\nlayout(constant_id = 19) const bool cClose = true;\nlayout(constant_id = 20) const bool cFallen = true;\nlayout(constant_id = 21) const bool cMixed = true;\nlayout(constant_id = 22) const bool cDrawn = true;\nlayout(constant_id = 23) const bool cLamps = false;\nlayout(constant_id = 24) const int cSlices = 32;\nlayout(constant_id = 25) const int cFolds = 18;\n';
/** By what the compiled shaders are known to be made of this text (`tests/shaders.test.ts`): it is written into their header. */
export const textOf = (): string => hash(0, JSON.stringify([LIST, CONSTANTS, PUSHED, PLACED, VARIES, PLACE, INPUTS, readFileSync(new URL('./flex/flex_frame.glsl', import.meta.url), 'utf8')]).replaceAll('\\r\\n', '\\n')).toString(16);
