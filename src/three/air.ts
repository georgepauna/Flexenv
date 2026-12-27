// What every material of a place shares: the light and the air of the moment, the wind, what lies on things, and how the
// look takes light. It is one set of uniforms, changed once a frame, and one change made to each of three.js's own
// materials (`dress`), so shadows, lamps and environment maps of a game's own work on the land as on anything else.
import * as THREE from 'three';
import type { Look } from '../look';
import type { Land } from '../land';
import type { Paint } from '../mesh/types';
import { frostTold, lookTold, shadeTold } from '../paint/light';
import { hash } from '../rng';
import { GUST_LOOP, type Now } from '../sky';
import { HILLS_GLSL, SHADOWS_GLSL } from './light';
import { RIPPLE_GLSL } from './swell';
import { AIR_GLSL, CLOCK, CLOUDY_GLSL, FACING_GLSL, FROST_GLSL, LOOK_GLSL, NOISE_GLSL, SNOW_GLSL, TREADS, WIND_GLSL } from './shaders';

export { AIR_GLSL, CLOCK, TREADS } from './shaders';

/**
 * One set of uniforms for every material of a place, told once a frame. Any shader may take what it needs by name:
 * `uTime` s, less whole `CLOCK`s; `uWind` (the way it blows to in x and z, m/s, gusts) and `uRun` (metres of air gone by, less whole `GUST_LOOP`s): what
 * `GUST_GLSL` takes; `uSunTo`, `uSun`, `uAbove`, `uBelow`: the way to the main light, its light, the sky's from above and the ground's from below;
 * `uStands` (`STANDS_GLSL`); `uFogColor`, `uFogGlow`, `uFog` (dense, thins), `uFogFloor` (the height it is told at); `uUnder` (how thick water is, a metre; its level where the eye is; 1 when the eye is under it),
 * `uUnderColor`, `uUnderFades`; `uYear` 0 to 4; `uSnow` (metres, its line) and `uSeed` (what its edge is ragged by); `uWet` (wet, pools); `uFrost` (how much, how strongly the sun takes it away);
 * `uTread` (up to `TREADS` places grass is trodden: x, z, radius, how hard); `uExpose`; `uHills` (`HILLS_GLSL`); `uRipple` (`RIPPLE_GLSL`) and `uNet`, 1 where the materials are to lay the net of light on what lies under water; and the look's `uShade`, `uShadowTint`, `uGrade`, `uPoster`, `uMore`, `uLine`.
 */
export interface Air {
  uniforms: Record<string, THREE.IUniform>;
  /** What is blended in a way of its own, so that no canvas shows through it, and says something to a finish by how opaque it leaves the picture: grass (true) that no shade in corners is to be reckoned by it or laid on it, leaves that they are there. */
  tells: Map<THREE.Material, boolean>;
  setLook(look: Look): void;
  setLand(land: Land): void;
  /** `under`: the level of the water the eye is under, or null in the air. */
  setNow(now: Now, under?: number | null): void;
}
const linear = (hex: string): THREE.Vector3 => {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
};
export function makeAir(): Air {
  const v = () => new THREE.Vector3(), line = new THREE.Vector3();
  let look: Look | undefined;
  const u: Record<string, THREE.IUniform> = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector4(1, 0, 0, 0) }, uRun: { value: 0 }, uAbove: { value: v() }, uBelow: { value: v() },
    uUnder: { value: v() }, uUnderColor: { value: v() }, uUnderFades: { value: v() }, uYear: { value: 1.5 }, uSnow: { value: new THREE.Vector2() }, uSeed: { value: hash(0, 'snowline') }, uWet: { value: new THREE.Vector2() }, uFrost: { value: new THREE.Vector2() }, uPoster: { value: 0 },
    uTread: { value: Array.from({ length: TREADS }, () => new THREE.Vector4()) }, uSunTo: { value: new THREE.Vector3(0, 1, 0) }, uStands: { value: v() }, uSun: { value: v() }, uExpose: { value: 1 },
    uFogColor: { value: v() }, uFogGlow: { value: v() }, uFogHue: { value: new THREE.Vector3(1, 1, 1) }, uFog: { value: new THREE.Vector2(0, 0.001) }, uFogFloor: { value: 0 },
    // shade: 0 real, 1 soft, 2 cel; bands; edge; hatch
    uShade: { value: new THREE.Vector4() }, uShadowTint: { value: new THREE.Vector4() }, uGrade: { value: new THREE.Vector4(1, 1, 0, 1) },
    // how light its shade is kept, and how strong a rim of light things have
    uMore: { value: new THREE.Vector4() }, uLine: { value: v() },
    // (until there are clouds, lamps and water that fill them)
    uCloudMap: { value: null }, uCloudDrift: { value: new THREE.Vector2() }, uCloud: { value: new THREE.Vector4() }, uHills: { value: null }, uHillsAt: { value: new THREE.Vector4() }, uRipple: { value: null }, uNet: { value: 0 }, uFlash: { value: new THREE.Vector4() },
  };
  return {
    uniforms: u, tells: new Map(),
    setLook(l) {
      const t = lookTold(l);
      (look = l), u.uShade.value.fromArray(t.shade), u.uShadowTint.value.set(...t.tint, l.shadowed), u.uMore.value.set(l.fill, l.rim, 0, 0), line.set(...t.line), u.uGrade.value.fromArray(t.grade), (u.uPoster.value = t.poster);
    },
    setLand(land) {
      // (mist lies in the hollows of this country, however high it all stands)
      (u.uSeed.value = hash(land.model.seed, 'snowline')), (u.uFogFloor.value = Math.max(0, land.low));
    },
    setNow(n, under = null) {
      const { light: d, wind: w, state, lying: y } = n;
      u.uTime.value = state.time - Math.floor(state.time / CLOCK) * CLOCK;
      u.uWind.value.set(w.to[0], w.to[1], w.speed, w.gusts), (u.uRun.value = w.run - Math.floor(w.run / GUST_LOOP) * GUST_LOOP);
      u.uAbove.value.set(...d.above), u.uBelow.value.set(...d.below), (u.uExpose.value = d.expose), u.uLine.value.copy(line).divideScalar(d.expose);
      u.uUnder.value.set(d.under.dense, under ?? 0, under === null ? 0 : 1), u.uUnderColor.value.set(...d.under.color), u.uUnderFades.value.set(...d.under.fades);
      (u.uYear.value = y.year), u.uSnow.value.set(y.snow, y.line), u.uWet.value.set(y.wet, y.pools), u.uFrost.value.fromArray(frostTold(n));
      u.uSunTo.value.set(...d.to), u.uSun.value.set(...d.sun);
      if (look) [u.uShadowTint.value.w, u.uMore.value.x] = shadeTold(look, n, u.uFogFloor.value);
      u.uFogColor.value.set(...d.fog.color), u.uFogGlow.value.set(...d.glow), u.uFogHue.value.set(...d.fog.hue), u.uFog.value.set(d.fog.dense, d.fog.thins);
    },
  };
}

export interface Dress {
  /** Moves in the wind by its `sway` attribute. */
  sway?: boolean;
  /** Lies down where somebody walks (`View.tread`): grass, flowers. */
  tread?: boolean;
  /** Snow gathers on what of it faces up, so much of what lies there, 0 to 1; left out, all of it. And rain wets it (left out: yes). */
  snow?: number;
  wet?: boolean;
  /** Its colour through the year (`Paint.turns`), and the colour it varies towards by the instance's `tint`, 0 to 1. */
  turns?: Paint['turns'];
  varies?: string;
  /** Its normals are right for both its sides, as those of leaves on a card are, and are not to be turned over on the back. */
  both?: boolean;
  /** How much light comes through it, 0 (stone) to 1, as through a leaf; or that and what it does to the red, the green and the blue of it, as ice does. What lets light through as a leaf does also holds snow as a crown does. */
  through?: number | [much: number, red: number, green: number, blue: number];
  /** Whether it does as a leaf does; left out, wherever `through` is one number. */
  leafy?: boolean;
  /** How much the lines of a drawn look are drawn round it: 1 all of them, two thirds its outline and its boldest folds, a third its outline alone (leaves on cards), 0 none, and no shade in corners either (grass, whose tufts would be taken for walls). Left out, 1. */
  lines?: number;
  /** Drawn many times over, with an attribute of numbers an instance, `state`: tint 0 to 1, how much of it is there (0 to 1: the rest is left out in a fine pattern; under 0, the other part of the same pattern, so that two levels make one whole), and what `more` likes. */
  many?: boolean;
  /**
   * More to put into the shaders, after this has done its own, and a name for it: two that put in different things must have different keys. The includes of three.js are still in them to hang on to. Declared already, in the vertex
   * shader: the noise, `vec4 placeAt` after `project_vertex`, and with `sway` or `tread` all of `WIND_GLSL`; in the fragment shader: `vPlace`, `vState` (tint, there, z, w), the noise, `SNOW_GLSL`, `AIR_GLSL`, `LOOK_GLSL`,
   * `uWet`; and to set before `lights_physical_fragment`: `ownBrush` (how uneven the edge of its light is, -0.5 to 0.5) and `ownSnow` (0 to 1 of snow it has painted itself; under 0, left to `dress`).
   */
  more?: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
  key?: string;
}

/** `netted(place)`: how much brighter or darker a place under water is by the waves over it. */
export const NET_GLSL = /* glsl */ `
/* the light that waves throw together on what lies under them, for an eye that is there with it */
float netted(vec3 place) {
  if (uNet <= 0.0 || place.y >= uUnder.y) return 1.0;
  float deep = uUnder.y - place.y; vec3 down = refract(-uSunTo, vec3(0.0, 1.0, 0.0), 0.75); float c = caustics(place.xz - down.xz * deep / max(-down.y, 0.3), deep);
  return 1.0 + ((uShade.x > 1.5 ? 1.0 + 0.45 * smoothstep(1.55, 1.7, c) : c) - 1.0) * exp(-deep * 0.07) * uNet;
}`;
/** What light does with each of three.js's materials: the kind of its data, its own way with a lamp, and what of it is colour. */
const LIT: Record<string, [data: string, own: string, pigment: string]> = {
  physical: ['PhysicalMaterial', 'RE_Direct_Physical', 'material.diffuseContribution'], lambert: ['LambertMaterial', 'RE_Direct_Lambert', 'material.diffuseColor'],
  phong: ['BlinnPhongMaterial', 'RE_Direct_BlinnPhong', 'material.diffuseColor'], toon: ['ToonMaterial', 'RE_Direct_Toon', 'material.diffuseColor'],
};
const litOf = ([data, own, pigment]: [string, string, string]): string => /* glsl */ `
${NET_GLSL}
void lookDirect(const in IncidentLight lamp, const in vec3 at, const in vec3 face, const in vec3 eye, const in vec3 coat, const in ${data} material, inout ReflectedLight sum) {
  IncidentLight l = lamp; float d = dot(face, l.direction), shade = lampShade; vec3 pigment = ${pigment};
  if (lampNear < 0.5 && dot(l.direction, mat3(viewMatrix) * uSunTo) > 0.9995) l.color *= vCloudy * hillsLit(vPlace) * netted(vPlace);
  if (comes > 0.0) {
    // through a leaf comes light of its own colour, yellower, and most of it to an eye that looks towards the lamp
    float towards = pow(saturate(dot(eye, -l.direction)), 5.0), s = uShade.x < 0.5 ? shade : litBy(1.0, shade, 0.0);
    sum.directDiffuse += l.color * s * comes * pigment * uThrough * RECIPROCAL_PI * ((uShade.x < 0.5 ? 0.55 : 0.34) * saturate(0.5 - 0.5 * d) + 0.75 * towards * (1.0 - 0.6 * saturate(d)));
  }
  if (uShade.x < 0.5) {
    l.color *= shade; litAll = max(litAll, saturate(d) * shade);
    // (a crown is no wall: light gets in some way past the edge of what faces it)
    vec3 f = comes > 0.0 ? normalize(face + l.direction * 0.45 * comes) : face, shone = sum.directSpecular; ${own}(l, at, f, eye, coat, material, sum);
    // (nor is it a mirror: thousands of leaves that all shone as one flat face does towards a low sun would be white, where each lets it through green)
    sum.directSpecular = mix(sum.directSpecular, shone, 0.85 * comes * uOwn.y); return;
  }
  float k, power = max(max(l.color.r, l.color.g), max(l.color.b, 1e-6));
  if (comes > 0.0) d = mix(d, d * 0.72 + 0.26, comes);
  k = litBy(d, shade, ownBrush); if (lampNear > 0.5) k *= ringed(power * RECIPROCAL_PI) * PI / power;
  sum.directDiffuse += l.color * k * pigment * RECIPROCAL_PI; litAll = max(litAll, k * power / (power + PI * max(uAbove.g, 1e-4) * 0.25));
#ifdef STANDARD
  float gloss = 1.0 - material.roughness, h = saturate(dot(face, normalize(l.direction + eye)));
  if (gloss > 0.25) { float g = pow(h, 8.0 + 240.0 * gloss * gloss * gloss), e = fwidth(g) + 0.02; sum.directSpecular += l.color * shade * step(0.0, d) * gloss * gloss * 0.22 * (uShade.x > 1.5 ? smoothstep(0.5 - e, 0.5 + e, g) : g); }
#endif
}
#undef RE_Direct
#define RE_Direct lookDirect
`;
/** three.js's own round of the lamps, but that it tells how much of each is shut out, and not only what is left: steps of light need the two apart. */
const lamps = (): string => THREE.ShaderChunk.lights_fragment_begin
  .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \)/g, 'lampShade = ( directLight.visible && receiveShadow )')
  .replace(/(get(?:Point|Spot)LightInfo\([^;]*;)/g, '$1 lampShade = 1.0; lampNear = 1.0;').replace(/(get(?:Sun|Directional)LightInfo\([^;]*;)/g, '$1 lampShade = 1.0; lampNear = 0.0;')
  .replace(/(getHemisphereLightIrradiance\( hemisphereLights\[ i \], )geometryNormal/g, '$1skyFace');

/** The year on a thing. `turnedAt`: its colours in this season and the next, and how far a spot of it has gone from one to the other, how much of its leaves is there, and how soon this one falls; `fallenOf`: how much a leaf has shrunk by then, `shedAt`: whether what has no picture to shrink is gone. */
export const TURNS_GLSL = /* glsl */ `
uniform vec4 uTurns[4];
vec3 turnedAt(vec2 year, vec3 spot, out vec4 now, out vec4 next) {
  float spotted = patch3(spot * 0.9) * 0.6 + patch3(spot * 3.7) * 0.4; int season = int(year.x + 0.5); now = uTurns[season]; next = uTurns[(season + 1) & 3];
  return vec3(smoothstep(0.22, 0.78, year.y + (spotted - 0.5) * 0.36), mix(now.w, next.w, smoothstep(0.32, 0.68, year.y)), spotted);
}
float fallenOf(vec3 turned) { return clamp((1.0 - turned.y) * 1.5 - turned.z * 0.5, 0.0, 1.0); }
bool shedAt(vec3 turned) { return turned.y <= turned.z * 0.98 + 0.01; }
`;

/** Where it is, how the wind moves it, and whether it is there at all: what a thing and its shadow must agree on. */
function shaped(s: THREE.WebGLProgramParametersWithUniforms, o: Dress, lit: boolean): void {
  const moves = o.sway || o.tread, vary = lit ? 'varying vec3 vPlace; varying vec4 vState; varying vec4 vSeen; flat varying float vWho;' : 'varying vec3 vPlace; varying vec4 vState;', put = 'varying vec3 vSpot; varying vec2 vYear;';
  let v = s.vertexShader.replace('#include <common>', () => `#include <common>
${vary} ${put}${NOISE_GLSL}${moves ? WIND_GLSL : ''}
uniform float uYear; ${o.many ? 'attribute vec4 state;' : ''} ${o.sway ? 'attribute vec3 sway;' : ''}${lit ? `
uniform vec3 uSunTo;${CLOUDY_GLSL}` : ''}`);
  const own = /* glsl */ `
vec4 placeAt = vec4(transformed, 1.0); vec3 footAt = vec3(0.0); float sizeAt = 1.0;
#ifdef USE_BATCHING
placeAt = batchingMatrix * placeAt; footAt = batchingMatrix[3].xyz; sizeAt = length(batchingMatrix[1].xyz);
#endif
#ifdef USE_INSTANCING
placeAt = instanceMatrix * placeAt; footAt = instanceMatrix[3].xyz; sizeAt = length(instanceMatrix[1].xyz);
#endif
placeAt = modelMatrix * placeAt; footAt = (modelMatrix * vec4(footAt, 1.0)).xyz; sizeAt *= length(modelMatrix[1].xyz);
float whoAt = fract(dot(floor(footAt * 8.0 + 0.5), vec3(0.0754877, 0.0569840, 0.0438290)));
${o.many ? 'vState = state;' : `vState = vec4(0.0, 1.0, 0.0, 0.0);
#if defined(USE_INSTANCING) || defined(USE_BATCHING)
vState.x = whoAt;
#endif`}
vSpot = transformed * sizeAt + footAt.zxy * 0.37;
${o.turns ? 'float yearAt = uYear - 0.5 + (vState.x - 0.5) * 0.26; yearAt -= floor(yearAt * 0.25) * 4.0; vYear = vec2(min(floor(yearAt), 3.0), fract(yearAt));' : 'vYear = vec2(0.0);'}
${moves ? `{ vec3 by = vec3(0.0); float high = max(placeAt.y - footAt.y, 0.0);
${o.sway ? 'by += blown(placeAt.xyz, sway, sizeAt, high);' : ''}${o.tread ? 'by += trodden(footAt, high);' : ''}
placeAt.xyz += by; mvPosition.xyz += mat3(viewMatrix) * by; gl_Position = projectionMatrix * mvPosition; }` : ''}
vPlace = placeAt.xyz;${lit ? ` vWho = whoAt; vSeen = vec4(1.0 / max(projectionMatrix[1][1], 1e-4), cloudy(placeAt.xyz, uSunTo), ${o.many ? RIMED_TO('placeAt.y - footAt.y') : '0.0'}, 0.0);` : ''}
${o.many ? 'if (abs(state.y) < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);' : ''}`;
  v = v.includes('#include <project_vertex>') ? v.replace('#include <project_vertex>', () => `#include <project_vertex>${own}`)
    : v.replace('#include <logdepthbuf_vertex>', `vPlace = (inverse(viewMatrix) * mvPosition).xyz; vState = vec4(0.0, 1.0, 0.0, 0.0); vSpot = vPlace; vYear = vec2(0.0);${lit ? ' vWho = 0.0; vSeen = vec4(1.0 / max(projectionMatrix[1][1], 1e-4), 1.0, 0.0, 0.0);' : ''}\n#include <logdepthbuf_vertex>`);
  // (shadows fall on a thing where the wind has moved it to)
  s.vertexShader = moves ? v.replace('#include <worldpos_vertex>', `#if defined(USE_ENVMAP) || defined(DISTANCE) || defined(USE_SHADOWMAP) || defined(USE_TRANSMISSION) || NUM_SPOT_LIGHT_COORDS > 0
vec4 worldPosition = vec4(vPlace, 1.0);
#endif`) : v;
  const f = s.fragmentShader.replace('#include <common>', () => `#include <common>\n${vary} ${put}${NOISE_GLSL}${o.turns ? TURNS_GLSL : ''}`);
  // what is left out between two levels, and what falls in autumn: leaves shrink on their twigs and are gone, sooner on one bough than on the next
  s.fragmentShader = f.replace('#include <alphatest_fragment>', () => `${o.many ? `{ float d = speck(floor(gl_FragCoord.xy)); if (vState.y >= 0.0 ? d >= vState.y : d < 1.0 + vState.y) discard; }` : ''}
${o.turns ? `vec4 turnA, turnB; vec3 turned = turnedAt(vYear, vSpot, turnA, turnB);
if (turned.y < 0.999) {
#ifdef USE_ALPHATEST
  diffuseColor.a -= (1.0 - alphaTest) * fallenOf(turned);
#else
  if (shedAt(turned)) discard;
#endif
}` : ''}
#include <alphatest_fragment>`);
}
export const TURNED = 'diffuseColor.rgb *= mix(turnA.rgb, turnB.rgb, turned.x) / max(diffuse, vec3(1e-3));';

const seasons = (turns: NonNullable<Paint['turns']>): THREE.Vector4[] => turns.map((c, i) => {
  // (a season without leaves is given the colour they had last or will have next, so that none turns black as it goes)
  const from = c ?? turns[(i + 3) % 4] ?? turns[(i + 1) % 4] ?? turns[(i + 2) % 4], l = from ? linear(from) : new THREE.Vector3();
  return new THREE.Vector4(l.x, l.y, l.z, c ? 1 : 0);
});
/** Whose air a material is in. It says no to a second coat: every line would be in the shader twice. */
const worn = new WeakMap<THREE.Material, { air: Air; compile: THREE.Material['onBeforeCompile']; key: THREE.Material['customProgramCacheKey'] }>();
const telling = new WeakMap<THREE.Material, boolean>();
/** Whether a material tells the finish which way it faces and what lines are drawn round it: one that is dressed does, and a shader of its own that writes `ownLines` (`vec4(facingPut(way it faces in the eye's frame), 0, 1)` for no lines) at location 1. */
export function tellsLines(m: THREE.Material): boolean {
  if (worn.has(m)) return true;
  let tells = telling.get(m);
  if (tells === undefined) telling.set(m, (tells = !!(m as THREE.ShaderMaterial).isShaderMaterial && (m as THREE.ShaderMaterial).fragmentShader.includes('ownLines')));
  return tells;
}
/** Laid over what is there, as three.js lays what is not see-through, but by factors that can be changed. */
const WHOLE = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor } as const;
const PLAIN_KEY = THREE.Material.prototype.customProgramCacheKey;
function wear(m: THREE.Material, air: Air, name: string, change: (s: THREE.WebGLProgramParametersWithUniforms) => void): boolean {
  const had = worn.get(m);
  if (had?.air === air) return false;
  // (one that comes from another place takes that one's off)
  const compile = had?.compile ?? m.onBeforeCompile, key = had?.key ?? m.customProgramCacheKey, before = key === PLAIN_KEY && compile === THREE.Material.prototype.onBeforeCompile ? '' : key.call(m);
  worn.set(m, { air, compile, key });
  m.onBeforeCompile = (s, r) => (compile.call(m, s, r), Object.assign(s.uniforms, air.uniforms), change(s));
  m.customProgramCacheKey = () => `flexenv/${name}/${before}`;
  if (had) m.needsUpdate = true;
  return true;
}
const nameOf = (o: Dress): string => `${o.sway ? 's' : ''}${o.tread ? 't' : ''}${o.many ? 'm' : ''}${o.turns ? 'y' : ''}${o.both ? 'b' : ''}/${o.key ?? ''}`;

/**
 * Makes a material of three.js one of this place: its air, its wind, its snow and its look. Any of the standard ones (Standard, Physical, Lambert, Phong, Toon, Basic), with whatever maps, instances, bones and lamps, and
 * with an `onBeforeCompile` of its own, which is done first. Done twice, it is done once. Gives the material back.
 */
export function dress<M extends THREE.Material>(m: M, air: Air, o: Dress = {}): M {
  if ((m as unknown as THREE.ShaderMaterial).isShaderMaterial) return m;
  const [much, red, green, blue] = typeof o.through === 'object' ? o.through : [o.through ?? 0, 1.25, 1.1, 0.55];
  const own = { uOwn: { value: new THREE.Vector4(much, much > 0 && (o.leafy ?? typeof o.through === 'number') ? 1 : 0, o.lines ?? 1, o.snow ?? 1) }, uThrough: { value: new THREE.Vector3(red, green, blue) }, uOwnWet: { value: o.wet === false ? 0 : 1 }, uOpaque: { value: m.transparent ? 0 : 1 }, uVaries: { value: new THREE.Vector4(1, 1, 1, 0) }, uTurns: { value: o.turns ? seasons(o.turns) : [] } };
  if (o.varies) {
    const c = (m as unknown as THREE.MeshStandardMaterial).color, base = o.turns?.[1] ? linear(o.turns[1]) : c ? new THREE.Vector3(c.r, c.g, c.b) : new THREE.Vector3(1, 1, 1), to = linear(o.varies);
    own.uVaries.value.set(to.x / Math.max(base.x, 0.01), to.y / Math.max(base.y, 0.01), to.z / Math.max(base.z, 0.01), 1);
  }
  const done = wear(m, air, nameOf(o), (s) => {
    Object.assign(s.uniforms, own);
    let f = s.fragmentShader;
    const model = Object.keys(LIT).find((k) => f.includes(`#include <lights_${k}_pars_fragment>`));
    f = f.replace('#include <common>', () => `#include <common>
layout(location = 1) out highp vec4 ownLines;
${AIR_GLSL}${SNOW_GLSL}${LOOK_GLSL}${FACING_GLSL}${model ? HILLS_GLSL + RIPPLE_GLSL + FROST_GLSL : ''}
uniform vec4 uOwn, uVaries; uniform vec3 uThrough; uniform float uOwnWet, uOpaque, uYear, uNet; uniform vec2 uWet;
float lampShade = 1.0, lampNear = 0.0, litAll = 0.0, ownBrush = 0.0, ownSnow = -1.0, comes = 0.0; vec3 skyFace, plainFace;
#define vCloudy vSeen.y
#define RIME (vSeen.z > 0.0 && uFrost.x > 0.0 ? min(vSeen.z, 1.0) * frostLeft(vec3(0.0, 1.0, 0.0), hillsLit(vPlace)) : 0.0)`);
    if (o.both) f = f.replace('#include <normal_fragment_begin>', () => THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace(/tbn(2?)\[([01])\] \*= faceDirection;/g, ''));
    if (model) {
      f = f.replace(`#include <lights_${model}_pars_fragment>`, () => `#include <lights_${model}_pars_fragment>${litOf(LIT[model])}`).replace('#include <lights_fragment_begin>', lamps).replace('#include <shadowmap_pars_fragment>', SHADOWS_GLSL);
      f = f.replace(`#include <lights_${model}_fragment>`, () => `${laid(o)}\n#include <lights_${model}_fragment>`).replace('#include <lights_fragment_maps>', () => `#include <lights_fragment_maps>${SHINE}`).replace('#include <aomap_fragment>', () => `#include <aomap_fragment>${IN_SHADE}`);
    } else f = f.replace('#include <specularmap_fragment>', () => `#include <specularmap_fragment>\n${o.turns ? TURNED : ''}\ndiffuseColor.rgb = pigmentOf(diffuseColor.rgb);`);
    s.fragmentShader = f.replace('#include <opaque_fragment>', () => `${model ? RIM : ''}
${END_GLSL}
{ float kind = floor(uOwn.z * 3.0 + 0.5) * 64.0 + floor(vWho * 63.9); ownLines = vec4(${model ? 'facingPut(plainFace)' : '0.5, 0.5'}, kind / 255.0, mix(1.0, toldTwice(kind), uOpaque)); }
#include <opaque_fragment>`);
    // (last, so that what it declares stands before all that uses it)
    shaped(s, o, true), o.more?.(s);
  });
  if (done && !air.tells.has(m) && (o.lines === 0 || m.alphaToCoverage) && !m.transparent) {
    if (m.blending === THREE.NormalBlending) Object.assign(m, WHOLE);
    air.tells.set(m, o.lines === 0), m.addEventListener('dispose', () => air.tells.delete(m));
  }
  // (the air here is this place's: a fog of the scene's own would be a second one over it)
  if (done && 'fog' in m) (m as { fog: boolean }).fog = false;
  return m;
}
/** What the year, the rain and the snow do to its colour, before any light falls on it. */
/** How much of the frost there is so many metres over the foot of what stands on the land, before it is held to 0 and 1: trees have it about their feet only. */
export const RIMED_TO = (high: string): string => `1.4 - 0.8 * (${high})`;
export const laid = (o: Pick<Dress, 'turns'>): string => /* glsl */ `
vec3 upView = viewMatrix[1].xyz; float upward = dot(normal, upView); plainFace = nonPerturbedNormal;
diffuseColor.rgb *= mix(vec3(1.0), uVaries.rgb, vState.x * uVaries.w);
${o.turns ? TURNED : ''}
diffuseColor.rgb = pigmentOf(diffuseColor.rgb);
if (uWet.x > 0.0 && uOwnWet > 0.0) {
  // what is wet is darker, the duller the more, and shines, most where water stands on it
  float w = uWet.x * uOwnWet * (0.45 + 0.55 * smoothstep(-0.3, 0.6, upward)) * (1.0 - 0.55 * uOwn.x);
#ifdef STANDARD
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.57, 0.6), w * smoothstep(0.2, 0.9, roughnessFactor)); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.28), w * 0.85);
#else
  diffuseColor.rgb *= 1.0 - 0.42 * w;
#endif
}
float rimed = RIME;
if (rimed > 0.0) {
  // (frost is white on what looks up to the sky, and on the edges of a blade, where its picture ends)
  rimed *= min(0.8, 0.06 + 0.34 * smoothstep(-0.1, 0.8, upward) + 0.5 * (1.0 - smoothstep(0.5, 0.95, diffuseColor.a)));
  diffuseColor.rgb = mix(diffuseColor.rgb, RIMED, rimed);
#ifdef STANDARD
  roughnessFactor = mix(roughnessFactor, 0.8, rimed);
#endif
}
float snowed = ownSnow;
if (ownSnow < 0.0) {
  snowed = 0.0;
  if (uSnow.x > 0.0 && uOwn.w > 0.0) {
    // (a crown holds snow on all that looks up at all; rock where ground would, and in its unevenness first)
    float ragged = patch3(vSpot * 2.3) - 0.5, up = uOwn.y > 0.0 ? upward * 0.7 + 0.4 + ragged * 0.6 : dot(plainFace, upView) * 0.6 + upward * 0.4 + ragged * 0.14 + 0.03;
    float lies = snowLies(vPlace, min(up, 1.0)) * uOwn.w; snowed = smoothstep(0.004, 0.05, lies + ragged * 0.02 * step(0.001, lies)) * (uOwn.y > 0.0 ? 0.92 : 1.0);
    if (uShade.x > 1.5) { float e = fwidth(snowed) + 0.02; snowed = smoothstep(0.5 - e, 0.5 + e, snowed); }
  }
}
if (snowed > 0.0) {
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.86, 0.94), snowed); normal = normalize(mix(normal, plainFace, snowed * 0.7));
#ifdef STANDARD
  roughnessFactor = mix(roughnessFactor, 0.72, snowed); metalnessFactor *= 1.0 - snowed;
#endif
}
comes = uOwn.x * (1.0 - 0.8 * snowed);
if (uShade.x > 0.5 && ownBrush == 0.0) ownBrush = (patch3(vSpot * 1.7) - 0.5) * 0.6;
// (a drawn thing has one light from the sky on what looks up and another on what looks down, and none between)
skyFace = uShade.x > 1.5 ? upView * mix(-0.45, 0.55, smoothstep(-0.35, -0.25, dot(plainFace, upView))) : normal;
`;
/** Where a scene has no environment of its own, the sky and the ground are still seen in what shines. */
const SHINE = /* glsl */ `
#if defined(RE_IndirectSpecular) && !defined(USE_ENVMAP)
{ vec3 back = reflect(-geometryViewDir, geometryNormal); float b = dot(back, upView), r = material.roughness; radiance += mix(mix(uBelow, uFogColor, smoothstep(-0.25 - r, 0.02, b)), uAbove, smoothstep(0.0, 0.7 + r * 0.6, b)) * (uShade.x < 0.5 ? 1.0 : mix(0.35, 1.0, material.metalness)); }
#endif
#ifdef RE_IndirectSpecular
// (a leaf has other leaves about it and not the sky: with all of it on them the shade of a wood is grey)
radiance *= 1.0 - 0.72 * comes * uOwn.y;
#endif`;
/** What the sky sends to a leaf has mostly come through others like it, and has their colour (but in a drawn look shade has one of its own, or a wood would be olive). And a painter's shade: lighter than it is, and of a colour of its own. */
export const IN_SHADE = /* glsl */ `
if (uShadowTint.a > 0.0 || uMore.x > 0.0) {
  // (the light of the shade is another, not one more colour over that of the sky: brown wood in it is still brown)
  vec3 sky = max(irradiance, vec3(1e-6)), tint = sqrt(uShadowTint.rgb / max(lumaOf(uShadowTint.rgb), 1e-3)); reflectedLight.indirectDiffuse *= (1.0 + uMore.x) * mix(vec3(1.0), tint * lumaOf(sky) / (sky * lumaOf(tint)), uShadowTint.a * (1.0 - 0.85 * litAll));
}
if (uOwn.y > 0.0) reflectedLight.indirectDiffuse *= mix(vec3(1.0), min(diffuseColor.rgb / max(lumaOf(diffuseColor.rgb), 1e-3), vec3(2.2)), (uShade.x < 0.5 ? 0.55 : 0.12) * uOwn.x) * (1.0 + 0.15 * uOwn.x);`;
export const RIM = /* glsl */ `
if (uMore.y > 0.0) {
  // light from the sky round the edge of what stands up
  float r = 1.0 - saturate(dot(plainFace, normalize(vViewPosition))), e = max(fwidth(r), 0.03); outgoingLight += uMore.y * smoothstep(0.66 - e, 0.66 + e, r) * smoothstep(-0.2, 0.5, dot(plainFace, upView)) * (1.0 - abs(dot(plainFace, upView))) * (0.3 + 0.7 * litAll) * diffuseColor.rgb * (uAbove + uSun);
}
if (uShade.w > 0.0 && uOwn.y <= 0.0) {
  // (a pen lays its strokes on what turns away from the light and from the sky, so that they tell its form; the shade that lies on open ground is colour, with a few of them here and there)
  float sunny = lumaOf(uSun), shut = 1.0 - smoothstep(0.1, 0.6, litAll + lumaOf(totalEmissiveRadiance) * uExpose * 2.0), up = dot(plainFace, upView), away = smoothstep(0.1, -0.7, dot(plainFace, mat3(viewMatrix) * uSunTo)) * (1.0 - 0.7 * smoothstep(0.4, 0.9, up));
  float dark = shut * max(max(away, smoothstep(0.1, -0.6, up)), 0.42 * smoothstep(0.58, 0.76, patch3(vSpot * 0.31))) * mix(0.4, 1.0, smoothstep(0.1, 0.6, sunny / (sunny + lumaOf(uAbove) + 1e-6))), far = distance(vPlace, STANDS), wide = isOrthographic ? max(vSeen.x * 0.019, 5.5 * abs(dFdy(vViewPosition.y))) : far * max(vSeen.x * 0.019, 5.5 * abs(dFdy(vViewPosition.y / vViewPosition.z)));
  outgoingLight = mix(outgoingLight, uLine, hatched(vSpot, abs((vec4(plainFace, 0.0) * viewMatrix).xyz), dark, wide) * uShade.w * (1.0 - airGone(vPlace)) * (1.0 - 0.5 * min(lumaOf(diffuseColor.rgb), 1.0)) * (1.0 - 0.85 * smoothstep(30.0, 170.0, far)));
}`;
/** The last of a material's light: no more than a picture can hold, the look's contrast, and the air between. */
export const END_GLSL = /* glsl */ `outgoingLight = min(outgoingLight, vec3(24.0));
if (uGrade.y != 1.0) {
  // (what is darker than a grey card in the light of the moment grows darker, and lighter what is lighter than one that is shown as grey: by the second alone all of a night would be dark, and black)
  float l = max(lumaOf(outgoingLight), 1e-6), grey = 0.2 / uExpose; outgoingLight *= pow(l / clamp(l, min(grey, 0.2 * lumaOf(uAbove + uSun * max(uSunTo.y, 0.0)) + 1e-6), grey), uGrade.y - 1.0);
}
outgoingLight = throughAir(outgoingLight, vPlace);`;

/**
 * What draws the shadow of a thing dressed with `o`: from the sun or a torch in the hand (`depth`), or from a lamp that shines all round (`distance`). It bends in the wind, falls and comes as the thing does; what is cut out of a picture three.js sees to.
 * For `customDepthMaterial` and `customDistanceMaterial`; to be disposed of by whoever asked.
 */
export function shadeOf(from: 'depth' | 'distance', air: Air, o: Dress = {}): THREE.Material {
  const m = from === 'depth' ? new THREE.MeshDepthMaterial() : new THREE.MeshDistanceMaterial(), own = { uTurns: { value: o.turns ? seasons(o.turns) : [] } };
  wear(m, air, `shade/${nameOf({ sway: o.sway, tread: o.tread, many: o.many, turns: o.turns })}`, (s) => (Object.assign(s.uniforms, own), shaped(s, o, false)));
  return m;
}
