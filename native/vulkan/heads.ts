// What stands at the head of every shader of the Vulkan renderer: the names that three.js's shaders have for things, as the shared frame has them, and how a dull surface takes light.
/** What the shared frame has already, by the name our shaders have for it. */
export const FRAME: Record<string, string> = {
  uSunTo: 'flex.sunTo.xyz', uSun: '(flex.sun.rgb * 0.31830988618)', uFogColor: 'flex.fog.rgb', uFogGlow: 'flex.glow.rgb', uFogHue: 'flex.hue.rgb', uFog: 'vec2(flex.fog.w, flex.glow.w)', uFogFloor: 'flex.hue.w', uUnder: 'flex.under.yxz', uUnderColor: 'flex.underColor.rgb', uUnderFades: 'flex.underFades.rgb',
  uSnow: 'flex.lying.xy', uWet: 'flex.lying.zw', uSeed: 'floatBitsToUint(flex.count.w)', uTime: 'flex.eye.w', uStands: 'flex.eye.xyz', uPixels: '(flex.size.y / 900.0)',
};
export const instead = (text: string, ...by: (readonly [was: string, is: string])[]): string => by.reduce((t, [was, is]) => {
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
export const SHARED_AIR = 'float airGone(vec3 place) { return flexGone(place); } vec3 throughAir(vec3 color, vec3 place) { return flexAir(color, place); }\n';
export const SHARED_HILLS = 'float hillsLit(vec3 place) { return flexHills(place); }\n', SHARED_CLOUDS = 'float cloudy(vec3 place, vec3 to) { return flexClouds(place); }\n';
export const FRAGMENT = `#define FRAGMENT\n#define viewMatrix mat4(1.0)\n${COMMON}`;
export const VERTEX = `${COMMON}#define viewMatrix flex.view\n#define projectionMatrix flex.projection\n`;
export const INK = (told: string): string => `\n#ifdef INK\nlayout(location = 1) out vec4 ink;\n/* the way a triangle itself faces, to the eye: with one that is made soft over its corners flat ground would seem to have hollows */\nvec3 facetOf(vec3 at) { vec3 n = cross(dFdx(at), dFdy(at)), eye = flex.eye.xyz - at; return dot(n, n) > 0.0 ? n * (dot(n, eye) < 0.0 ? -1.0 : 1.0) : eye; }\n#define TELL_INK ${told}\n#else\n#define TELL_INK\n#endif\n`;
export const COLOR = 'layout(location = 0) out vec4 color0;\n';
/** The frame's lamps, just as the materials of buildings and of people have them: how their light is lost on the way, how it wavers, and how it reaches round a face. Which of them reach a tile comes with the call that draws it, a bit for each. */
export const LAMPS_NEAR = /* glsl */ `
/* what of a lamp's light comes to a place, and which way it stands */
vec3 lampLight(int k, vec3 at, out vec3 to) {
  FlexLamp l = flexLamps.lamp[k]; to = l.at.xyz - at; float d = length(to), q = min(d / abs(l.at.w), 1.0), t = flex.eye.w, ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)); to /= max(d, 0.001); q = 1.0 - q * q;
  return l.light.rgb * (1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7))) * (q * q / (0.32 + d * d * 0.55));
}
#define EACH_LAMP(k) for (int h = 0; h < 2; h++) for (uint left = lamps[h], k = 0u; left != 0u && (k = uint(h * 32 + findLSB(left))) < 64u; left &= left - 1u)
`;

/** How a surface that is no metal takes the light of a lamp. */
export const DULL = /* glsl */ `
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
`;
