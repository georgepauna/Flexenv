// A paint of the library's as a material of three.js's, with the pictures its surface or its leaves have in the look. The
// pictures are drawn by the maker, once for the page whoever asks, counted, and let go some time after the last material
// that used them; until one is there the material shows the paint's plain colour.
import * as THREE from 'three';
import type { Maker } from '../make';
import type { Paint } from '../mesh/types';
import { leafMips, leafPicture, PLAIN, surfaceInfo } from '../surface';
import { dress, shadeOf, type Dress } from './air';
import { before } from './shaders';
import type { Stage } from './types';

/** The two pictures of a surface or a leaf: colour with its height or its cut, and the way it faces, how dull it is and how shut in. */
interface Pair {
  color: THREE.Texture;
  detail: THREE.Texture;
  bytes: number;
  used: number;
}
type What = 'surface' | 'leaf';
const kept = new Map<string, Pair>(), asked = new WeakMap<Maker, Map<string, Promise<Pair>>>();
/** Bytes of pictures that nobody uses just now and that are kept all the same: a player who tries another look mostly comes back. */
const SPARE = 96e6;

const picture = (levels: { data: Uint8Array; size: number }[], srgb: boolean, repeat: boolean, per: number): THREE.Texture => {
  const [{ data, size }] = levels, t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (levels.length > 1) (t.mipmaps = levels.map((l) => ({ data: l.data as Uint8Array<ArrayBuffer>, width: l.size, height: l.size }))), (t.generateMipmaps = false);
  else t.generateMipmaps = true;
  (t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.magFilter = THREE.LinearFilter), (t.anisotropy = repeat ? 8 : 4), t.repeat.setScalar(per), (t.needsUpdate = true);
  return t;
};
/** What a material shows while its own are being drawn: a plain sheet, and for a leaf a round one. */
let blank: { white: THREE.Texture; level: THREE.Texture; round: THREE.Texture } | undefined;
const blanks = () => (blank ??= {
  white: picture([{ data: new Uint8Array([255, 255, 255, 128]), size: 1 }], false, true, 1), level: picture([{ data: new Uint8Array([128, 128, 230, 255]), size: 1 }], false, true, 1),
  round: picture(leafMips(leafPicture('round', { size: 16, style: 'flat' })).map((l) => ({ data: l.color, size: l.size })), true, false, 1),
});
function trim(): void {
  let spare = 0;
  // (those let go last stand last)
  for (const p of kept.values()) if (!p.used) spare += p.bytes;
  for (const [k, p] of kept) {
    if (spare <= SPARE) return;
    if (!p.used) p.color.dispose(), p.detail.dispose(), kept.delete(k), (spare -= p.bytes);
  }
}
/** The pictures of a surface or a leaf, drawn if nobody has asked for them yet. Whoever shows them counts themselves in `used`. */
function pair(make: Maker, what: What, name: string, style: Stage['look']['surface'], size: number): Pair | Promise<Pair> {
  const key = `${what}/${name}/${style}/${size}`, had = kept.get(key);
  if (had) return had;
  // (told apart by who draws them: one that is taken down never gives what it was asked for)
  let mine = asked.get(make);
  if (!mine) asked.set(make, (mine = new Map()));
  let p = mine.get(key);
  if (!p) {
    const put = (x: Omit<Pair, 'used'>): Pair => {
      mine.delete(key);
      const other = kept.get(key);
      if (other) return x.color.dispose(), x.detail.dispose(), other;
      const made = { ...x, used: 0 };
      return kept.set(key, made), made;
    };
    p = what === 'surface'
      ? make.ask('surface', { id: name, size, style }, 4).then((s) => put({ color: picture([{ data: s.color, size }], true, true, 1 / s.metres), detail: picture([{ data: s.detail, size }], false, true, 1 / s.metres), bytes: size * size * 11 }))
      : make.ask('leaf', { shape: name, size, style }, 2).then((l) => put({ color: picture(l.map((q) => ({ data: q.color, size: q.size })), true, false, 1), detail: picture(l.map((q) => ({ data: q.ways, size: q.size })), false, false, 1), bytes: size * size * 11 }));
    // (one that failed is asked for again by the next who wants it)
    mine.set(key, p), p.catch(() => mine.delete(key));
  }
  return p;
}
const waits = new WeakMap<THREE.Material, Promise<void>>();
/** Given when a material has the pictures it was made for; at once where it has none. */
export const pictured = (m: THREE.Material): Promise<void> => waits.get(m) ?? Promise.resolve();

/** Laid over what is there but for how opaque the picture is: a leaf's edge says by its alpha how many of a pixel's samples it takes, and a canvas would keep that and let the page show through. */
const KEEPS = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** Leaves that are blades: no line is drawn round them, or a meadow would be black. */
const BLADES = new Set(['grass', 'drygrass', 'sedge', 'wheat', 'rice', 'seagrass', 'cottongrass']);
/** What `kind` says of a paint in light: how dull, how much comes through and in what colour. */
const NATURE: Record<Paint['kind'], { rough: number; metal?: number; through?: Dress['through'] }> = {
  matte: { rough: 0.92 }, ground: { rough: 0.95 }, water: { rough: 0.12 }, metal: { rough: 0.42, metal: 0.85 }, glow: { rough: 0.6 },
  leaf: { rough: 0.72, through: 0.8 }, ice: { rough: 0.2, through: [0.7, 0.55, 0.95, 1.25] }, glass: { rough: 0.07, through: [1, 1, 1.05, 1.15] },
};

const LEANT = /* glsl */ `
uniform sampler2D uDetail; uniform vec4 uSurf; uniform vec3 uMean;
/* a picture's own slope laid on a face: along the ways its u and v run over the picture on the screen */
vec3 leaning(vec3 n, vec3 q0, vec3 q1, vec2 s0, vec2 s1, vec2 tilt) {
  vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float l = max(dot(T, T), dot(B, B)); return l > 0.0 ? (T * tilt.x + B * tilt.y) * inversesqrt(l) : vec3(0.0);
}
vec2 tiltOf(vec4 t) { return (t.xy * 255.0 - 128.0) / 127.0; }`;
/** One picture by its own coordinates: bark round a trunk, a leaf on its card. */
const FLAT_MAP = (card: boolean): string => /* glsl */ `
vec4 texel = texture2D(map, vMapUv), told = texture2D(uDetail, vMapUv); vec2 tilted = tiltOf(told) * uSurf.z;
${card ? 'diffuseColor *= vec4(mix(vec3(1.0), texel.rgb, uSurf.y), texel.a);' : 'diffuseColor.rgb *= mix(vec3(1.0), texel.rgb / uMean, uSurf.y); ownBrush = (texel.a - 0.5) * 0.9;'}`;
/** The same laid on from three sides, by how much a face looks to each: rock has no seams, and nothing on it is drawn out. */
const BOX_MAP = /* glsl */ `
vec4 texel = vec4(0.0), told = vec4(0.0); vec3 boxed = vec3(0.0);
{
  vec3 p = vOwn * uSurf.x, px = dFdx(p), py = dFdy(p), w = abs(normalize(vOwnFace)); w = max(w - 0.35, 0.0); w *= w; w /= w.x + w.y + w.z;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), n = normalize(vNormal);
#ifdef FLAT_SHADED
  n = normalize(cross(q0, q1));
#endif
  if (w.x > 0.02) { vec4 d = textureGrad(uDetail, p.zy, px.zy, py.zy); texel += w.x * textureGrad(map, p.zy, px.zy, py.zy); told += w.x * d; boxed += w.x * leaning(n, q0, q1, px.zy, py.zy, tiltOf(d)); }
  if (w.y > 0.02) { vec4 d = textureGrad(uDetail, p.xz, px.xz, py.xz); texel += w.y * textureGrad(map, p.xz, px.xz, py.xz); told += w.y * d; boxed += w.y * leaning(n, q0, q1, px.xz, py.xz, tiltOf(d)); }
  if (w.z > 0.02) { vec4 d = textureGrad(uDetail, p.xy, px.xy, py.xy); texel += w.z * textureGrad(map, p.xy, px.xy, py.xy); told += w.z * d; boxed += w.z * leaning(n, q0, q1, px.xy, py.xy, tiltOf(d)); }
  // (broad blots over it, so that its repeating is not seen on a cliff)
  float blot = textureGrad(map, p.xz * 0.13 + p.y * 0.17, px.xz, py.xz).a - 0.5; diffuseColor.rgb *= mix(vec3(1.0), texel.rgb / uMean * (1.0 + 0.35 * blot), uSurf.y); ownBrush = (texel.a - 0.5) * 0.9;
}`;

/** The `kind` of a paint as a few lines after its way of facing is known, before light falls on it. */
const KINDS: Partial<Record<Paint['kind'], string>> = {
  // (deep where one looks into it, white where one looks along it, and some of the light that went in elsewhere comes out)
  ice: 'float e = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.66, 0.9, 1.0), mix(diffuseColor.rgb, vec3(0.88, 0.95, 1.0), 0.6), e); totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vec3(0.4, 0.8, 1.0) * (0.3 * lumaOf(uAbove) + 0.12 * lumaOf(uSun)) * (1.0 - e); diffuseColor.rgb *= 0.8;',
  glass: 'float e = saturate(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0), uVaries.rgb, vState.x) * (0.10 + 0.5 * e * e * e) * lumaOf(uAbove + 0.25 * uSun + 0.05 / uExpose); diffuseColor.rgb *= 0.55 + 0.45 * e;',
  // (as bright beside what stands about it by day as at night, when an eye is wider open)
  glow: 'totalEmissiveRadiance *= vColor.rgb * mix(vec3(1.0), uVaries.rgb, vState.x * uVaries.w) * 1.7 / pow(uExpose, 0.7);',
};

/** Whether a point is of the bole, `at` its height and how far from the middle it is: by the one plain spot of the leaves' picture that wood is painted with, or where that says nothing (`uv` under 0) by those two. */
export const BOLE_GLSL = `
bool isBole(vec2 at, vec2 bole, vec2 uv) { return uv.x < 0.0 ? at.y < bole.y && at.x < bole.x : distance(uv, vec2(${PLAIN.join(', ')})) < 0.003; }`;
/**
 * Keeps wood that is of one paint with its leaves from what those do: they turn with the year, vary from plant to plant and let light through. `at`: the first two things `isBole` asks for. The third is where in a picture a corner lies, which is
 * told also where there is none, and to a whole triangle by one of its corners, so that no leaf comes upon the plain spot in passing.
 */
export function wooden(s: { vertexShader: string; fragmentShader: string }, at: string): void {
  s.vertexShader = before(before(s.vertexShader, 'void main() {', 'flat varying vec2 vLaid;'), '#include <fog_vertex>', 'vLaid = uv;');
  // (a map that cuts nothing out is only the grain of a leaf)
  const f = before(before(s.fragmentShader, 'void main() {', `flat varying vec2 vLaid;${BOLE_GLSL}`), '#include <alphatest_fragment>', `
#ifdef USE_ALPHATEST
bool bole = isBole(${at}, vMapUv);
#else
bool bole = isBole(${at}, vec2(-1.0)) || isBole(${at}, vLaid);
#endif${s.fragmentShader.includes('turnA') ? '\nif (bole) turnA.rgb = turnB.rgb = diffuse;' : ''}`);
  s.fragmentShader = before(before(f, 'diffuseColor.rgb *= mix(vec3(1.0), uVaries.rgb,', 'if (!bole) '), '#include <lights_physical_fragment>', 'if (bole) comes = 0.0;');
}
/** The same for a leaf that nobody has anything to say about: what is painted from the plain spot of its picture is wood. */
const twiggy: Pick<Dress, 'more' | 'key'> = { key: 'twiggy', more: (s) => wooden(s, 'vec2(9.0), vec2(0.0)') };

type Own = Pick<Dress, 'sway' | 'tread' | 'many' | 'snow' | 'wet' | 'lines' | 'more' | 'key'>;
type Where = Pick<Stage, 'look' | 'quality' | 'air' | 'make'>;
/**
 * A paint as a material in the stage's look. One that is asked for again with the same paint and the same `o` is another object with the same pictures and the same program. It is to be disposed of by whoever asked;
 * its pictures look after themselves. `pictured` tells when they are in.
 */
export function materialOf(paint: Paint, stage: Where, o: Own = {}): THREE.MeshStandardMaterial {
  const { look, air, make } = stage, size = stage.quality.texture, card = !!paint.picture, info = !card && paint.surface && look.grain > 0 ? surfaceInfo(paint.surface) : undefined, box = info?.on === 'ground', nature = NATURE[paint.kind];
  const m = new THREE.MeshStandardMaterial({ color: paint.color, vertexColors: true, roughness: nature.rough, metalness: nature.metal ?? 0, side: paint.both ? THREE.DoubleSide : THREE.FrontSide });
  if (paint.kind === 'glow') m.emissive.set(paint.color);
  const has = card || !!info, own = { uDetail: { value: blanks().level }, uSurf: { value: new THREE.Vector4(1, look.grain, look.relief, 0) }, uMean: { value: new THREE.Vector3(1, 1, 1) } };
  if (card) (m.map = blanks().round), (m.alphaTest = 0.4), (m.alphaToCoverage = true), Object.assign(m, KEEPS), (own.uSurf.value.y = look.surface === 'real' ? 1 : Math.max(look.grain, 0.5));
  if (info) (m.map = blanks().white), (own.uSurf.value.x = 1 / info.metres);
  const kind = KINDS[paint.kind], way = card ? 'card' : box ? 'box' : info ? 'laid' : 'plain';
  if (has || kind) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own);
      if (box) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn, vOwnFace;').replace('#include <begin_vertex>', () => `#include <begin_vertex>
{ vec3 foot = vec3(0.0); float size = length(modelMatrix[1].xyz);
#ifdef USE_BATCHING
foot = batchingMatrix[3].xyz; size *= length(batchingMatrix[1].xyz);
#endif
#ifdef USE_INSTANCING
foot = instanceMatrix[3].xyz; size *= length(instanceMatrix[1].xyz);
#endif
vOwn = position * size + (foot + modelMatrix[3].xyz).zxy * vec3(0.73, 0.0, 0.73); vOwnFace = normal; }`);
      let f = s.fragmentShader;
      if (has) f = f.replace('#include <map_fragment>', () => (box ? BOX_MAP : FLAT_MAP(card)))
        .replace('#include <roughnessmap_fragment>', () => `float roughnessFactor = mix(roughness, told.z, ${card ? '0.7' : 'min(uSurf.z * 1.4, 1.0)'}); diffuseColor.rgb *= mix(1.0, told.w, 0.4 * uSurf.z);`)
        .replace('#include <normal_fragment_maps>', () => (box ? 'normal = normalize(normal + boxed * uSurf.z);' : `normal = normalize(normal + leaning(normal, dFdx(-vViewPosition), dFdy(-vViewPosition), dFdx(vMapUv), dFdy(vMapUv), tilted)${card ? ' * 0.8' : ''});`))
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(1.0, told.w, uSurf.z); reflectedLight.indirectSpecular *= mix(1.0, told.w, uSurf.z);');
      if (kind) f = f.replace('#include <lights_physical_fragment>', () => `{ ${kind} }\n#include <lights_physical_fragment>`);
      s.fragmentShader = f.replace('#include <common>', () => `#include <common>\n${has ? LEANT : ''}${box ? '\nvarying vec3 vOwn, vOwnFace;' : ''}`);
    };
    m.customProgramCacheKey = () => `paint/${way}/${kind ? paint.kind : ''}`;
  }
  if (has) {
    let gone = false, mine: Pair | undefined;
    const show = (p: Pair): void => {
      if (gone) return;
      (mine = p), p.used++, (m.map = p.color), (own.uDetail.value = p.detail);
      if (info) own.uMean.value.setFromColor(new THREE.Color(info.color));
    };
    const got = pair(make, card ? 'leaf' : 'surface', (paint.picture ?? paint.surface)!, look.surface, size);
    got instanceof Promise ? waits.set(m, got.then(show, (e) => console.error(e))) : show(got);
    m.addEventListener('dispose', () => {
      gone = true;
      if (!mine) return;
      // (put to the end of the row, so that what was let go first goes first)
      const key = [...kept].find(([, p]) => p === mine)?.[0];
      if (--mine.used === 0 && key) kept.delete(key), kept.set(key, mine), trim();
      mine = undefined;
    });
  }
  const lines = o.lines ?? (card ? (BLADES.has(paint.picture!) ? 0 : 0.34) : paint.kind === 'leaf' ? 0.67 : 1);
  return dress(m, air, { ...(paint.kind === 'leaf' && !o.more ? twiggy : {}), ...o, lines, varies: paint.varies, turns: paint.turns, both: paint.both, through: nature.through });
}
/** What draws the shadow of such a material: it bends in the wind, is cut out and comes and goes as the thing itself does. For `Mesh.customDepthMaterial`; none where three.js's own will do. */
export function shadowOf(paint: Paint, stage: Where, o: Pick<Dress, 'sway' | 'tread' | 'many'> = {}): THREE.Material | undefined {
  return o.sway || o.tread || o.many || paint.turns ? shadeOf('depth', stage.air, { ...o, turns: paint.turns }) : undefined;
}
