// The sky as a dome round the eye: clear air as `skyAt` has it, a painter's or a cartoon's bands made of the same colours,
// stars, the moon and other bodies, northern lights and clouds; and the lamps of the moment. All of it is drawn behind
// everything else, at no distance, so a game's camera may see as far or as near as it likes.
import * as THREE from 'three';
import { rng } from '../rng';
import type { P3 } from '../geom';
import { skyLights } from '../paint/clouds';
import { capped, SKY_GLSL, starsTurn, type Daylight } from '../sky';
import { AIR_GLSL } from './air';
import { cloudsView, cloudUniforms, FLASH_GLSL, type Clouds } from './clouds';
import { eyeOf, tallOf, type Frame, type Piece, type Stage } from './types';

const UP = new THREE.Vector3(0, 1, 0);
const V = (): { value: THREE.Vector3 } => ({ value: new THREE.Vector3() });
/** Drawn at the far end of everything, and turned with the eye but never moved by it. A camera without perspective looks one way only, which is no sky: it is shown what one with a common lens would see. */
const FAR_GLSL = `vec4 lensed(vec3 v) { return isOrthographic ? vec4(v.x * 2.0 * projectionMatrix[0][0] / projectionMatrix[1][1], v.y * 2.0, -v.z - 0.02, -v.z) : projectionMatrix * vec4(v, 1.0); }
vec4 farAway(vec3 way) { return lensed(mat3(viewMatrix) * way).xyww; }`;
const OUT_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
/** What is left of a light from the far end of the sky, after the haze of the moment. */
const CLEAR_GLSL = 'vec3 past(vec3 w) { vec3 p = cameraPosition + vec3(w.x, max(w.y, 0.0), w.z) * 1e6; return throughAir(vec3(1.0), p) - throughAir(vec3(0.0), p); }';

/** Rows close together at the horizon, where the colour of the sky changes most. */
function domeShape(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), cols = 72, ups = [-90, -30, -6, ...Array.from({ length: 41 }, (_, i) => (i / 40) ** 2 * 90)], at: number[] = [], index: number[] = [];
  for (const e of ups) for (let i = 0; i <= cols; i++) {
    const a = (i / cols) * Math.PI * 2, y = (e * Math.PI) / 180;
    at.push(Math.cos(y) * Math.cos(a), Math.sin(y), Math.cos(y) * Math.sin(a));
  }
  for (let j = 0; j < ups.length - 1; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setIndex(index);
}

const DOME_VERTEX = /* glsl */ `${SKY_GLSL}${FAR_GLSL}
uniform vec3 uTo[2]; uniform vec3 uLight[2]; varying vec3 vWay, vRay, vMist, vEven, vRay2, vMist2, vEven2;
void main() {
  vWay = position; vec3 w = normalize(vec3(position.x, max(position.y, 0.0), position.z));
  airAlong(w, uTo[0], uLight[0], vRay, vMist, vEven); airAlong(w, uTo[1], uLight[1], vRay2, vMist2, vEven2);
  gl_Position = farAway(position);
}`;
const DOME_FRAGMENT = /* glsl */ `${AIR_GLSL}${SKY_GLSL}${FLASH_GLSL}
uniform vec3 uTo[2]; uniform vec3 uZenith, uHorizon, uGlow; uniform vec4 uNight; uniform mat3 uStarry; uniform float uTime;
varying vec3 vWay, vRay, vMist, vEven, vRay2, vMist2, vEven2;
float speck(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
#if MANNER == 0
vec3 air(vec3 w) {
  vec3 c = airPhase(vRay, vMist, vEven, dot(w, uTo[0])) + airPhase(vRay2, vMist2, vEven2, dot(w, uTo[1]));
  return skyTold(c, w, uTo[0]);
}
#else
// three colours of the moment and where they meet, which is all a painter keeps of it
/* from the edge of the sky to its height. Yellow and blue mixed as light is are green, which no evening is: between them stand rose and violet; and where another world's sky may be green, ours has none */
vec3 between(vec3 low, vec3 top, float k) {
  vec3 c = mix(low, top, k); float f = k * 0.85, rose = 4.0 * f * (1.0 - f) * max(uGlow.r - uGlow.b, 0.0) / max(uGlow.r, 1e-3) * dot(c, vec3(0.3333));
  c += vec3(0.34, 0.0, 0.24) * rose; if (uSkyMore.w < 0.5) c.g = min(c.g, mix(max(c.r, c.b), 0.5 * (c.r + c.b), 0.35)); return c;
}
/* brighter and cleaner than the air has it, as a paintbox is */
vec3 boxed(vec3 c, float by) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(vec3(0.0), l + (c - l) * by) * (0.9 + 0.2 * by); }
vec3 edgeOf(float up, float near) { return mix(uHorizon, uGlow, pow(near, 5.0) * (1.0 - smoothstep(0.0, 0.65, up))); }
#if MANNER == 1
vec3 air(vec3 w) {
  // long strokes that lie along the sky, each a little off in place and tone
  float a = atan(w.x, w.z) / 6.2831853, el = asin(clamp(w.y, 0.0, 1.0)), up = w.y; vec3 c = vec3(0.0); float near = clamp(dot(w, uSunTo) * 0.5 + 0.5, 0.0, 1.0);
  vec4 s = textureLod(uCloudMap, vec2(a * 3.0, el * 2.6 + sin(a * 25.1) * 0.05), 0.0), r = textureLod(uCloudMap, vec2(a * 7.0 + 0.3, el * 7.0 + sin(a * 44.0) * 0.04), 1.0);
  float bristle = textureLod(uCloudMap, vec2(a * 5.0, el * 19.0), 0.0).b, dab = (s.b - 0.3) * 0.6 + (r.b - 0.3) * 0.5 + (bristle - 0.3) * 0.25;
  float high = clamp(up + dab * 0.11 * smoothstep(0.0, 0.25, up), 0.0, 1.0); c = between(edgeOf(high, clamp(near + dab * 0.05, 0.0, 1.0)), uZenith, pow(high, 0.55));
  return boxed(c * (1.0 + dab * 0.13) + vec3(0.03, 0.0, 0.035) * dab * dot(c, vec3(0.33)), 1.15);
}
#else
vec3 air(vec3 w) {
  // five flat bands, cut by hand, and two rings of light round what shines
  float a = atan(w.x, w.z), up = asin(clamp(w.y, 0.0, 1.0)) / 1.5708 + 0.006 * sin(a * 5.0) + 0.004 * sin(a * 11.0 + 1.0), e = fwidth(up) + 1e-4, k = 0.0;
  k += smoothstep(0.055 - e, 0.055 + e, up) * 0.24; k += smoothstep(0.15 - e, 0.15 + e, up) * 0.24; k += smoothstep(0.29 - e, 0.29 + e, up) * 0.26; k += smoothstep(0.5 - e, 0.5 + e, up) * 0.26;
  float near = dot(w, uSunTo), d = fwidth(near) + 1e-5; vec3 c = between(mix(uHorizon, uGlow, 0.65 * smoothstep(-0.2, 0.9, near) * (1.0 - k)), uZenith, k);
  float ring = smoothstep(0.9781 - d, 0.9781 + d, near) * 0.5 + smoothstep(0.9336 - d, 0.9336 + d, near) * 0.5;
  return boxed(c, 1.35) + uGlow * 0.14 * ring * uNight.w;
}
#endif
#endif
#ifdef NIGHT
vec3 milk(vec3 w) {
  // the milky way: a band round the stars' own sky, widest and brightest towards its middle, with dark lanes along it
  vec3 s = uStarry * w; float off = dot(s, vec3(-0.8677, 0.4560, 0.1981)), along = atan(dot(s, vec3(0.4941, 0.7470, 0.4448)), dot(s, vec3(-0.0549, -0.4838, 0.8734))) / 6.2831853, mid = 0.5 + 0.5 * cos(along * 6.2831853);
  vec4 a = texture2D(uCloudMap, vec2(along * 2.0, off * 0.7)), b = texture2D(uCloudMap, vec2(along * 6.0, off * 2.1 + 0.4)); off += (a.a - 0.5) * 0.09;
  float band = exp(-off * off * mix(75.0, 26.0, mid * mid)) * (0.3 + 0.7 * mid * mid), lanes = smoothstep(0.36, 0.62, a.a * 0.55 + b.r * 0.45 + 0.06 * mid) * exp(-off * off * 220.0);
  return vec3(0.0095, 0.0093, 0.0112) * band * (0.45 + 0.6 * b.a * (0.4 + b.g)) * (1.0 - 0.8 * lanes) * min(uNight.x, 1.0);
}
vec3 curtains(vec3 w, float start) {
  // northern lights: folds of a sheet that hangs from a hundred to three hundred km up, green below, red and violet above
  if (w.y < 0.03) return vec3(0.0);
  vec3 sum = vec3(0.0); float north = uNight.z;
  for (int i = 0; i < 18; i++) {
    float f = (float(i) + start) / 18.0, h = 95.0 + 190.0 * f * f, y = 6360.0 * w.y, t = sqrt(y * y + 12720.0 * h + h * h) - y; vec2 p = vec2(w.x, w.z * north) * t;
    p.y += 420.0;
    float bend = texture2D(uCloudMap, vec2(p.x / 2600.0 + uTime * 0.0006, 0.31)).a * 420.0 + texture2D(uCloudMap, vec2(p.x / 760.0 - uTime * 0.0011, 0.72)).a * 130.0 - 275.0, d1 = p.y - bend, d2 = p.y - bend * 1.4 + 210.0, d3 = p.y - bend * 0.7 - 260.0;
    float rays = 0.35 + 0.65 * texture2D(uCloudMap, vec2(p.x / 330.0 + uTime * 0.002, 0.5)).r, sheet = exp(-abs(d1) / 11.0) + 0.6 * exp(-abs(d2) / 15.0) + 0.35 * exp(-abs(d3) / 20.0);
    vec3 hue = mix(mix(vec3(0.12, 1.0, 0.42), vec3(0.1, 0.75, 0.62), smoothstep(0.1, 0.45, f)), vec3(0.62, 0.16, 0.6), smoothstep(0.35, 0.95, f));
    sum += hue * sheet * rays * exp(-3.2 * f) * smoothstep(0.0, 0.05, f);
  }
  return sum * 0.075 * smoothstep(0.03, 0.16, w.y) * uNight.y;
}
#endif
void main() {
  vec3 w = normalize(vWay); float dots = speck(gl_FragCoord.xy); vec3 c = air(vec3(w.x, max(w.y, 0.0), w.z));
#ifdef NIGHT
  if (w.y > 0.0) c += milk(w) * min(uNight.x, 1.0) * smoothstep(0.0, 0.3, w.y) + (uNight.y > 0.0 ? curtains(w, dots) : vec3(0.0));
#endif
  c = throughAir(c + flashed(w), cameraPosition + vec3(w.x, max(w.y, 0.0), w.z) * 1e6);
  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
${OUT_GLSL}
  // (a grain finer than a step of the screen's colours, or a clear evening shows them as rings; a picture that is still to be finished has finer steps, and would show the grain)
  if (linearToOutputTexel(vec4(0.25)).r > 0.4) gl_FragColor.rgb += (dots - 0.5) / 255.0;
}`;

/** Two thousand stars, thicker along the milky way: a place, how bright, how warm its light, and when it twinkles. */
function starShape(): THREE.BufferGeometry {
  const r = rng(20011), n = 2400, at = new Float32Array(n * 3), of = new Float32Array(n * 3), pole = new THREE.Vector3(-0.8677, 0.456, 0.1981), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    do v.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize();
    if (i % 3 === 0) v.addScaledVector(pole, -v.dot(pole) * r.range(0.75, 1)).normalize();
    v.toArray(at, i * 3);
    // (for every star of one size there are three of the next)
    of.set([Math.pow(r() + 0.0012, -0.62) * 0.018, r(), r()], i * 3);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('star', new THREE.BufferAttribute(of, 3));
}
const STARS_VERTEX = /* glsl */ `${AIR_GLSL}${FAR_GLSL}${CLEAR_GLSL}
attribute vec3 star; uniform mat3 uTurn; uniform vec4 uNight; uniform vec4 uHidden[4]; uniform float uTime, uPixels; varying vec3 vColor; varying float vSoft;
void main() {
  vec3 w = uTurn * position; float shown = uNight.x * smoothstep(0.0, 0.22, w.y + 0.02);
  for (int i = 0; i < 4; i++) if (dot(w, uHidden[i].xyz) > uHidden[i].w) shown = 0.0;
  float bright = min(star.x, 1.2) * shown * (1.0 - 0.45 * (1.0 - w.y) * (0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * star.z) + star.z * 40.0)));
  vColor = mix(vec3(1.0, 0.8, 0.6), mix(vec3(1.0, 0.97, 0.93), vec3(0.68, 0.8, 1.0), smoothstep(0.4, 1.0, star.y)), smoothstep(0.0, 0.35, star.y));
  float size = uPixels * (STAR_SIZE + 1.1 * sqrt(min(star.x, 1.0)) * STAR_SIZE);
  // (one smaller than a pixel is drawn as a fainter one, or it flickers as the eye turns)
  vColor *= bright * (size < 1.4 ? size * size / 1.96 : 1.0) * STAR_LIGHT * past(w); gl_PointSize = max(size, 1.4) + 1.0; vSoft = gl_PointSize;
  gl_Position = shown > 0.002 ? farAway(w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const STARS_FRAGMENT = `varying vec3 vColor; varying float vSoft; void main() { float d = length(gl_PointCoord - 0.5) * vSoft; gl_FragColor = vec4(vColor * smoothstep(vSoft * 0.5, vSoft * 0.5 - 1.2, d), 1.0);\n${OUT_GLSL}\n}`;

/** A sun, a moon or a planet: a card turned to the eye, on which a ball stands in the light it has. */
const BODY_VERTEX = `${FAR_GLSL} uniform vec3 uAt, uRight, uUp; uniform float uSize; varying vec2 vP; varying vec3 vWay; void main() { vP = position.xy * CARD; vWay = normalize(uAt + (uRight * vP.x + uUp * vP.y) * uSize); gl_Position = farAway(uAt + (uRight * vP.x + uUp * vP.y) * uSize); }`;
const BODY_FRAGMENT = /* glsl */ `${AIR_GLSL}${CLEAR_GLSL}
uniform vec3 uAt, uRight, uUp, uColor, uLamp; uniform float uBright; uniform sampler2D uCloudMap; varying vec2 vP; varying vec3 vWay;
void main() {
  float r = length(vP), e = fwidth(r); vec3 c = vec3(0.0); float lies = smoothstep(-0.03, 0.02, vWay.y), whole = 0.0;
#if KIND == 0
  whole = smoothstep(1.0 + e, 1.0 - e, r); c = uColor * uBright * whole * (1.0 - 0.35 * pow(min(r, 1.0), 4.0));
#if MANNER == 0
  float halo = max(r, 1.0); c += uColor * uBright * (0.05 / (halo * halo) + 0.0022 / halo) * smoothstep(CARD, CARD * 0.25, r) * 0.6;
#else
  c = mix(c, vec3(max(c.r, c.g)), 0.5); c += uColor * uBright * 0.18 * (1.0 - whole) * smoothstep(1.7 + e, 1.7 - e, r);
#endif
#else
  if (r < 1.0 + e * 2.0) {
    vec3 n = vec3(vP, sqrt(max(1.0 - r * r, 0.0))), world = uRight * n.x + uUp * n.y - uAt * n.z; float day = dot(world, uLamp), lit = smoothstep(-0.04, 0.22, day) * (0.62 + 0.38 * clamp(day, 0.0, 1.0));
#if KIND == 1
    vec2 q = n.xy * 0.13 / (0.55 + 0.45 * n.z); float seas = smoothstep(0.42, 0.72, texture2D(uCloudMap, q * 1.2 + vec2(0.41, 0.2)).r * 0.75 + texture2D(uCloudMap, q * 3.0).a * 0.35), pits = texture2D(uCloudMap, q * 2.3 + 0.6).g;
    vec3 face = uColor * (1.0 - 0.55 * seas) * (0.88 + 0.24 * pits * float(MANNER == 0));
#else
#ifdef RINGS
    float band = n.y * 1.9 + 0.05 * texture2D(uCloudMap, vec2(n.x * 0.12, n.y * 0.8)).b; vec4 t = texture2D(uCloudMap, vec2(0.17 + n.x * 0.05, band * 0.23)), k = texture2D(uCloudMap, vec2(0.6, band * 0.12));
    vec3 face = uColor * mix(vec3(0.72, 0.6, 0.52), vec3(1.18, 1.12, 1.02), smoothstep(0.2, 0.8, k.r * 0.6 + t.a * 0.4));
#else
    // lands, seas and what drifts over them
    vec2 q = n.xy * 0.16 / (0.5 + 0.5 * n.z); vec4 t = texture2D(uCloudMap, q + 0.31), k = texture2D(uCloudMap, q * vec2(1.6, 2.6) + t.ga * 0.04);
    vec3 face = mix(mix(uColor * 0.8, vec3(1.1, 0.95, 0.6) * dot(uColor, vec3(0.4)), smoothstep(0.52, 0.6, t.r)), vec3(1.0), 0.8 * smoothstep(0.5, 0.75, k.a * 0.7 + k.r * 0.3));
#endif
#endif
    // (the dark side of what shines by another's light still shows a little, by what the ground here throws up at it)
    c = face * uBright * (lit * (0.55 + 0.45 * pow(n.z, 0.35)) + 0.012) * smoothstep(1.0 + e, 1.0 - e, r);
#ifdef RINGS
    c *= 1.0 - 0.35 * smoothstep(0.06, 0.0, abs(n.y - n.x * 0.12 + 0.12));
#endif
  }
#ifdef RINGS
  vec2 p = vec2(vP.x * 0.978 + vP.y * 0.208, (vP.y * 0.978 - vP.x * 0.208) / 0.2); float d = length(p), i = smoothstep(1.32, 1.4, d) * smoothstep(2.32, 2.24, d);
  if (i > 0.0 && (p.y < 0.0 || r > 1.0)) {
    float bands = texture2D(uCloudMap, vec2(d * 0.5, 0.42)).r * 0.6 + texture2D(uCloudMap, vec2(d * 1.6, 0.77)).a * 0.4, gap = smoothstep(0.015, 0.05, abs(d - 1.96)); vec3 at = uRight * vP.x + uUp * vP.y;
    float shaded = p.y > 0.0 && dot(at, uLamp) < 0.0 && length(cross(at, uLamp)) < 1.0 ? 0.12 : 1.0;
    vec3 ring = uColor * vec3(1.05, 1.02, 0.98) * uBright * (0.25 + 0.75 * bands) * gap * i * shaded * 0.8; c = p.y < 0.0 && r < 1.0 ? mix(c, ring, 0.75 * i * gap * (0.4 + 0.6 * bands)) : c + ring;
  }
#endif
#endif
  vec3 left = past(vWay) * lies; gl_FragColor = vec4(c * left, 1.0);
${OUT_GLSL}
  gl_FragColor.a = whole * max(left.r, left.g);
}`;

export function skyView(stage: Stage): Piece {
  const object = new THREE.Group(), clouds = cloudUniforms(), size = { uPixel: { value: 0.002 }, uPixels: { value: 1 } }, turn = { uTurn: { value: new THREE.Matrix3() }, uStarry: { value: new THREE.Matrix3() } };
  // (the shade of clouds is offered to every material of the place through the air they share)
  Object.assign(stage.air.uniforms, clouds);
  // (where lightning strikes just now, x and z, and how bright it flares: written by whoever makes the storm)
  stage.air.uniforms.uFlash ??= { value: new THREE.Vector4() };
  const u = {
    ...stage.air.uniforms, ...clouds, ...size, ...turn, uTo: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] }, uLight: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uZenith: V(), uHorizon: V(), uGlow: V(),
    uSkyRay: V(), uSkyMie: V(), uSkyLost: V(), uSkyNight: V(), uSkyEdge: V(), uOwnDay: V(), uOwnEdge: V(), uOwnDusk: V(), uSkyMore: { value: new THREE.Vector4() }, uSkyMost: { value: 1 },
    // stars, northern lights, which way the pole is, and whether a sun is up
    uNight: { value: new THREE.Vector4() }, uHidden: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 1, 0, 2)) }, uCloudLit: V(), uCloudShade: V(), uCloudHigh: V(), uFrom: V(),
    // how much ice and how much fleece there is high up, how much of a cloud a kilometre of air takes
    uHigh: { value: new THREE.Vector4() },
  };
  const shapes = { dome: domeShape(), stars: starShape(), card: new THREE.PlaneGeometry(2, 2) }, mats = new Set<THREE.Material>();
  const sheer = { depthWrite: false, transparent: false, toneMapped: true } as const;
  const manner = (): number => (stage.look.sky === 'real' ? 0 : stage.look.sky === 'painted' ? 1 : 2);
  const add = <T extends THREE.Object3D>(o: T, order: number): T => ((o.frustumCulled = false), (o.renderOrder = order), object.add(o), o);
  const material = (o: THREE.ShaderMaterialParameters): THREE.ShaderMaterial => {
    const m = new THREE.ShaderMaterial({ ...sheer, uniforms: u, ...o });
    mats.add(m);
    return m;
  };
  let domes: THREE.Mesh[] = [], stars!: THREE.Points, cover: Clouds | undefined, bodies: { mesh: THREE.Mesh; own: Record<string, THREE.IUniform>; id: string }[] = [];
  const domeOf = (night: boolean): THREE.ShaderMaterial => material({ side: THREE.DoubleSide, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, defines: { MANNER: manner(), ...(night ? { NIGHT: 1 } : {}) } });
  const build = (): void => {
    for (const m of mats) m.dispose();
    mats.clear(), cover?.dispose(), [...domes, stars, ...bodies.map((b) => b.mesh)].forEach((o) => o && object.remove(o)), (bodies = []);
    const flat = manner() === 2, first = -100;
    // (one by day and one by night, both there from the first: a shader made at dusk is a picture that stands still)
    domes = [false, true].map((night) => add(new THREE.Mesh(shapes.dome, domeOf(night)), first));
    stars = add(new THREE.Points(shapes.stars, material({ blending: THREE.AdditiveBlending, vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT, defines: { STAR_SIZE: flat ? '2.4' : manner() ? '1.8' : '1.1', STAR_LIGHT: flat ? '0.6' : manner() ? '0.9' : '1.8' } })), first + 1);
    cover = cloudsView(stage, object, u, clouds, shapes.dome, FAR_GLSL, first + 5);
  };
  build();
  const dressBody = (b: Daylight['bodies'][number], i: number): (typeof bodies)[number] => {
    const kind = b.kind === 'sun' ? 0 : b.kind === 'moon' ? 1 : 2, own = { uAt: V(), uRight: V(), uUp: V(), uColor: V(), uLamp: V(), uSize: { value: 0.01 }, uBright: { value: 1 } };
    // (light added to the sky behind it, but for the face of a sun, which hides it: orange on blue would be pink)
    const m = material({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...u, ...own }, vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT, side: THREE.DoubleSide, defines: { KIND: kind, MANNER: manner(), CARD: kind === 0 && !manner() ? '22.0' : b.rings ? '2.6' : kind === 0 ? '2.2' : '1.1', ...(b.rings ? { RINGS: 1 } : {}) } });
    return { mesh: add(new THREE.Mesh(shapes.card, m), -98 + i * 0.01), own, id: b.id };
  };
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI), second = new THREE.DirectionalLight(0xffffff, Math.PI), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI), q = stage.quality;
  if (q.shadow) {
    sun.castShadow = true, sun.shadow.mapSize.set(q.shadow, q.shadow), (sun.shadow.bias = -0.0004), (sun.shadow.normalBias = 0.05);
    const c = sun.shadow.camera, d = Math.min(q.shade, 160);
    (c.left = c.bottom = -d), (c.right = c.top = d), (c.near = 1), (c.far = 1200);
  }
  object.add(sun, sun.target, sky);
  if ((stage.land.model.heavens?.bodies.filter((b) => b.kind === 'sun').length ?? 1) > 1) object.add(second, second.target);

  const quat = new THREE.Quaternion(), m4 = new THREE.Matrix4(), pole = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    object,
    update(f: Frame) {
      eyeOf(f, stage.air.uniforms.uStands.value);
      const { light: l, state } = f.now, s = l.sky, set = (x: { value: THREE.Vector3 }, v: readonly number[]): THREE.Vector3 => x.value.set(v[0], v[1], v[2]), model = stage.land.model, lamps = skyLights(f.now);
      for (let i = 0; i < 2; i++) u.uTo.value[i].set(...lamps.to[i]), u.uLight.value[i].set(...lamps.light[i]);
      set(u.uSkyRay, s.ray), set(u.uSkyMie, s.mie), set(u.uSkyLost, s.lost), set(u.uSkyNight, s.night), set(u.uSkyEdge, s.edge), u.uSkyMore.value.set(s.ozone, s.gain, s.own?.low ?? 0, s.own ? 1 : 0), (u.uSkyMost.value = s.most);
      if (s.own) set(u.uOwnDay, s.own.day), set(u.uOwnEdge, s.own.edge), set(u.uOwnDusk, s.own.dusk);
      // a picture laid out plainly shows nothing over white, and an orange that is brighter than that would come out yellow
      // (and where a look keeps shade lighter than it is, under a shut sky that is everything but the sky: it is kept so too, or snow would glow under slate)
      const lift = 1 + 0.5 * stage.air.uniforms.uMore.value.x * (model.heavens?.air === 0 ? 0 : THREE.MathUtils.smoothstep(state.weather.cloud, 0.42, 1)), shown = (c: P3): P3 => { const up: P3 = [c[0] * lift, c[1] * lift, c[2] * lift]; return stage.look.tone === 'plain' ? capped(up, 1.02 / l.expose) : up; }, { uFogColor, uFogGlow } = stage.air.uniforms;
      uFogColor.value.set(...shown(l.fog.color)), uFogGlow.value.set(...shown(l.glow));
      set(u.uZenith, shown(l.zenith)), set(u.uHorizon, shown(l.horizon)), set(u.uGlow, shown(l.glow)), set(u.uCloudLit, shown(l.cloud.lit)), set(u.uCloudShade, shown(l.cloud.shade)), set(u.uCloudHigh, shown(l.cloud.high)), set(u.uFrom, l.to);
      u.uNight.value.set(l.stars * (model.heavens?.air === 0 ? Math.pow(5 / l.expose, 0.8) : 1), l.aurora, model.climate.latitude < 0 ? -1 : 1, l.night ? 0 : Math.min(1, Math.max(...l.sun) * 6));
      const night = l.stars > 0.01 || l.aurora > 0;
      (domes[0].visible = !night), (domes[1].visible = night);
      stars.visible = l.stars > 0.01;
      quat.set(...starsTurn(model, state)), turn.uTurn.value.setFromMatrix4(m4.makeRotationFromQuaternion(quat)), turn.uStarry.value.copy(turn.uTurn.value).transpose(), pole.set(0, 1, 0).applyQuaternion(quat);
      const pixel = tallOf(f.camera) / f.size[1];
      (size.uPixel.value = pixel), (size.uPixels.value = f.size[1] / 900);

      // suns, moons and planets, drawn larger than they are: on a screen the true moon is a crumb
      if (l.bodies.length !== bodies.length || l.bodies.some((x, i) => x.id !== bodies[i].id)) bodies.forEach((x) => object.remove(x.mesh)), (bodies = l.bodies.map(dressBody));
      const big = [1.7, 3, 4.2][manner()];
      l.bodies.forEach((x, i) => {
        const { own, mesh } = bodies[i], at = set(own.uAt as { value: THREE.Vector3 }, x.to), wide = Math.tan(((x.size * (x.size > 4 ? 1 : x.kind === 'sun' ? big : big * 1.3)) / 360) * Math.PI);
        mesh.visible = x.to[1] > -0.03 - wide * 2.6;
        a.crossVectors(model.heavens?.bodies[i]?.fixed ? UP : pole, at).normalize(), b.crossVectors(at, a), own.uRight.value.copy(a).negate(), own.uUp.value.copy(b), (own.uSize.value = wide), set(own.uColor as { value: THREE.Vector3 }, x.color);
        const lamp = l.bodies.find((y) => y.kind === 'sun');
        if (lamp) set(own.uLamp as { value: THREE.Vector3 }, lamp.to);
        own.uBright.value = x.kind === 'sun' ? (manner() ? 1.25 / l.expose : 6) : 0.16 / Math.pow(l.expose, 0.2);
        if (x.kind === 'sun') {
          // (of the colour its light has when it is through the air; what has no light any more is behind cloud or under the hills)
          const beam = lamp === x || !l.others.length ? l.sun : l.others[0].sun, most = Math.max(...beam);
          own.uColor.value.set(...beam).multiplyScalar(Math.min(1, most * 4 + 0.05) / Math.max(most, 0.02));
        }
        if (i < 4) u.uHidden.value[i].set(...x.to, x.kind === 'sun' ? 2 : Math.cos(Math.atan(wide)));
      });

      const w = state.weather, open = model.heavens?.air === 0 ? 0 : 1 - THREE.MathUtils.smoothstep(w.cloud, 0.8, 1);
      u.uHigh.value.set(open * (0.35 + 0.5 * THREE.MathUtils.smoothstep(w.cloud, 0, 0.5)), open * 0.8 * THREE.MathUtils.smoothstep(w.cloud, 0.05, 0.6), 1 / THREE.MathUtils.clamp(w.sight / 700, 6, 70), 0), cover!.update(f);
      sun.color.setRGB(...l.sun), sky.color.setRGB(...l.above), sky.groundColor.setRGB(...l.below);
      sun.target.position.copy(f.camera.position), sun.position.set(...l.to).multiplyScalar(500).add(f.camera.position);
      if (second.parent) second.color.setRGB(...(l.others[0]?.sun ?? [0, 0, 0])), second.target.position.copy(f.camera.position), second.position.set(...(l.others[0]?.to ?? l.to)).multiplyScalar(500).add(f.camera.position);
    },
    before: (f: Frame) => cover!.before(f),
    busy: () => false,
    restyle: build,
    changed: () => {},
    dispose: () => (cover?.dispose(), Object.values(shapes).forEach((g) => g.dispose()), mats.forEach((m) => m.dispose()), sun.dispose(), second.dispose(), sky.dispose()),
  };
}
