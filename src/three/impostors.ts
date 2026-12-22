// Pictures of plants for where they are too many and too far to be shapes: each kind is drawn once, at level 2, from ways spread over
// the half of the sky it can be seen from, and from then on every plant of it is four corners with those pictures on them. A
// picture holds the tint and the way each spot faces and not the light, nor the season: those come as they do to the plant itself.
import * as THREE from 'three';
import { plantOf, speciesOf, VARIANTS } from '../flora';
import type { Layer } from '../model';
import { PLAIN } from '../surface';
import { BLOCK, PLOT, type Strewn } from '../scatter';
import { dress } from './air';
import { before, type Part, type Shelf, type Sort } from './batches';
import { pictured } from './materials';
import type { Frame, Quality, Stage } from './types';

/** How many ways along each side of a kind's sheet, and pixels along a side of a picture. */
const waysOf = (q: Quality): { ways: number; side: number } => ({ ways: q.calls < 1000 ? 5 : q.calls < 1600 ? 6 : q.calls < 3000 ? 7 : 8, side: 96 });
/** The share of level 2's reach over which it gives way to the picture, and of the last reach over which that thins out into the painted ground. */
export const BAND = 0.14;
const LAST = 0.2;
const SHARP = 3, ROWS = 12, WIDE = 12, PAD = 1.05;
const n = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/**
 * The ways: a square of `uWays` a side folded over the upper half of a ball, so that ways lie close together near the horizon, where
 * one mostly looks from. `extent` is how much of the plane across a way the box of the plant (half its width, half its height) covers.
 */
const WAYS_GLSL = /* glsl */ `
uniform float uWays;
vec3 wayOf(vec2 cell) { vec2 e = cell / (uWays - 1.0) * 2.0 - 1.0, p = vec2(e.x + e.y, e.x - e.y) * 0.5; return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y)); }
vec2 cellOf(vec3 o) { vec2 p = o.xz / (abs(o.x) + abs(o.y) + abs(o.z)); return (vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5) * (uWays - 1.0); }
vec3 rightOf(vec3 f) { float l = length(f.xz); return l < 1e-3 ? vec3(1.0, 0.0, 0.0) : vec3(f.z, 0.0, -f.x) / l; }
vec2 extent(vec3 f, vec2 box) { return vec2(box.x, box.y * sqrt(max(0.0, 1.0 - f.y * f.y)) + box.x * abs(f.y)) * ${n(PAD)}; }`;
/** What the corners tell the pixels: where on each of three pictures they are; which three and on what sheet; how much of the first two there is, how much of the plant, and how much wider than high it is stretched. */
const SENT = 'varying vec4 vWayA; varying vec2 vWayB; flat varying vec4 vPick; flat varying vec4 vShare;';
const VERTEX_PARS = /* glsl */ `
attribute vec4 spot; attribute vec4 form; attribute vec4 rest;
uniform highp sampler2D uKinds; uniform vec3 uFarEye; uniform float uFarClock;
${SENT}
${WAYS_GLSL}
vec4 ofKind(float k, int row) { return texelFetch(uKinds, ivec2(int(k + 0.5), row), 0); }`;
/** Puts the four corners across the way `to` the one that looks; `there` how much of it there is. */
const VERTEX = (to: string, there: string): string => /* glsl */ `
vec4 box = ofKind(form.w, 0), reach = ofKind(form.w, 1);
float tc = cos(spot.w), ts = sin(spot.w);
vec3 stretch = form.xyx, foot = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
vec3 seat = spot.xyz + vec3(rest.x * box.z, box.z, rest.y * box.z) * form.y;
float over = uFarEye.y - foot.y, away = length(vec3(uFarEye.x - foot.x, over < 0.0 ? over : max(0.0, over - box.w * form.y), uFarEye.z - foot.z));
float there = smoothstep(reach.x, reach.y, away) * (1.0 - smoothstep(reach.z, reach.w, away)) * clamp((uFarClock - rest.z) * 2.0, 0.0, 1.0)${there};
if (box.x <= 0.0 || there <= 0.0) { transformed = spot.xyz; vShare = vec4(0.0); vPick = vec4(0.0); vWayA = vec4(0.0); vWayB = vec2(0.0); }
else {
  vec3 toward = ${to};
  toward = vec3(toward.x * tc - toward.z * ts, toward.y, toward.x * ts + toward.z * tc) / stretch;
  vec3 o = normalize(vec3(toward.x, max(toward.y, 0.0), toward.z) + vec3(1e-4, 0.0, 0.0)), right = rightOf(o), up = cross(o, right);
  vec2 wide = extent(o, box.xy) * 1.04;
  vec3 p = right * position.x * wide.x + up * position.y * wide.y;
  vec2 e = clamp(cellOf(o), vec2(0.0), vec2(uWays - 1.001)), b = floor(e), f = e - b;
  bool low = f.x + f.y < 1.0;
  vec2 c0 = low ? b : b + 1.0, c1 = b + vec2(1.0, 0.0), c2 = b + vec2(0.0, 1.0);
  vec3 share = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x);
  // (the nearest way has the most to say, or three outlines would blur into one)
  share *= share; share /= share.x + share.y + share.z;
  vec2 q[3];
  for (int i = 0; i < 3; i++) {
    vec3 w = wayOf(i == 0 ? c0 : i == 1 ? c1 : c2), r = rightOf(w), at = p - o * dot(p, w) / max(dot(o, w), 0.2);
    q[i] = vec2(dot(at, r), dot(at, cross(w, r))) / extent(w, box.xy) * 0.5 + 0.5;
  }
  vWayA = vec4(q[0], q[1]); vWayB = q[2]; vPick = vec4(c0.x + c0.y * 16.0, c1.x + c1.y * 16.0, c2.x + c2.y * 16.0, form.w); vShare = vec4(share.xy, there, form.x / form.y);
  p *= stretch;
  transformed = seat + vec3(p.x * tc + p.z * ts, p.y, -p.x * ts + p.z * tc);
}`;
const FRAGMENT_PARS = /* glsl */ `
uniform highp sampler2DArray uPictures; uniform float uWays;
${SENT}
vec4 oneWay(vec2 at, float cell, float layer) { vec2 c = clamp(at, 0.0, 1.0); float j = floor(cell / 16.0 + 0.01); return texture(uPictures, vec3((vec2(cell - j * 16.0, j) + c) / uWays, layer)) * (all(equal(at, c)) ? 1.0 : 0.0); }
vec4 threeWays(float layer) { return oneWay(vWayA.xy, vPick.x, layer) * vShare.x + oneWay(vWayA.zw, vPick.y, layer) * vShare.y + oneWay(vWayB, vPick.z, layer) * (1.0 - vShare.x - vShare.y); }
`;

/** Two rows of `uKinds` say how a kind stands, the rest its colours beside the one it is drawn in: four of the year (with winter's, whether it is bare then) and the one it varies to, for each of its two paints. A tree of one paint has its bole for the second, which does not change. */
interface Kind {
  sort: Sort;
  at: number;
}
interface Sheets {
  target: THREE.WebGLArrayRenderTarget;
  table: THREE.DataTexture;
  room: number;
  ways: number;
  done: Set<number>;
  asked: Set<number>;
  /** Shapes that have come with the pictures of their leaves. */
  wait: Map<number, ReturnType<Shelf['partsOf']>>;
}
/** Things of a plot that may be shown as pictures. */
export interface Far {
  strewn: Strewn;
  /** The picture's sort for each of `strewn.kinds`, or none. */
  sorts: (Sort | null)[];
  /** On the pictures' clock, when it was first there: 0 for what has always been. */
  born: Float32Array;
  /** How closely crowns stand round it, 0 to 1. */
  crowd: Float32Array;
}
/**
 * Among other crowns little light comes down to a tree's foot. Shadows show that as far as they are drawn (`uFarCrowd`: where that
 * begins to end, and where it has); past that each tree is made darker towards its foot by how closely others stand round it.
 */
export const CROWD_GLSL = /* glsl */ `
uniform vec2 uFarCrowd;
float crowded(float part, float crowd, float away) { return 1.0 - 0.66 * crowd * (1.0 - smoothstep(0.3, 0.95, part)) * smoothstep(uFarCrowd.x, uFarCrowd.y, away); }`;
/** Where a tree is bole and nothing else, to be told from its crown where one paint has both: under this share of its height and nearer than this to its middle; and 1 if it stands bare in winter. */
export const boleOf = (kind: string): THREE.Vector3 => {
  const all = Array.from({ length: VARIANTS }, (_, v) => plantOf(kind, v)), clear = Math.min(...all.map((p) => p.clear / p.height));
  // (it goes on for some way behind the lowest leaves)
  return new THREE.Vector3(clear + 0.25 * (1 - clear), Math.max(...all.map((p) => p.trunk)) * 2.2 + 0.05, speciesOf(kind).leaves[3] ? 0 : 1);
};
/** Whether a point is of the bole, `at` its height and how far from the middle it is: by the one plain spot of the leaves' picture that wood is painted with, or where there is no picture (`uv` under 0) by its height. */
export const BOLE_GLSL = `
bool isBole(vec2 at, vec2 bole, vec2 uv) { return at.y < bole.y && (uv.x < 0.0 ? at.x < bole.x : distance(uv, vec2(${PLAIN.join(', ')})) < 0.003); }`;
/** From afar a bare crown is a brown haze in the shape of the leaves it had, and would hold as much snow as those: how bare it is at a time of the year, and what lies on twigs. */
const BARE_GLSL = 'float bareAt(float season, float gone) { float t = smoothstep(0.22, 0.78, gone); return season > 2.5 ? 1.0 - t : season > 1.5 ? t : 0.0; }';
export const TWIGS_GLSL = /* glsl */ `
${BARE_GLSL}
float onTwigs(vec3 face, vec3 place, vec3 spot, float bare) {
  float ragged = patch3(spot * 2.3) - 0.5, on = smoothstep(0.004, 0.05, snowLies(place, min(dot(face, viewMatrix[1].xyz) * 0.55 + 0.52 + ragged * 0.3, 1.0))) * mix(0.92, 0.26, bare); return uShade.x > 1.5 ? step(0.5, on) * mix(1.0, 0.3, bare) : on;
}`;
interface Block {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  layer: Layer;
  bx: number;
  bz: number;
  side: number;
  of: Set<Far>;
  count: number;
  room: number;
  data: THREE.InstancedInterleavedBuffer;
  low: number;
  high: number;
  /** What came since it was last filled; or all of it is to be written again. */
  late: Far[];
  anew: boolean;
}

export class Pictures {
  readonly object = new THREE.Group();
  private kinds = new Map<string, Kind>();
  private blocks = new Map<string, Block>();
  private now: Sheets | null = null;
  private next: Sheets | null = null;
  readonly uniforms = { uPictures: { value: null as THREE.Texture | null }, uKinds: { value: null as THREE.Texture | null }, uWays: { value: 6 }, uFarEye: { value: new THREE.Vector3() }, uFarClock: { value: 1 }, uFarShade: { value: 0 }, uFarSun: { value: new THREE.Vector3(0, 1, 0) }, uFarCrowd: { value: new THREE.Vector2(-2, -1) }, uFarSoft: { value: new THREE.Vector2() } };
  private material: THREE.MeshStandardMaterial;
  private shadow: THREE.MeshDepthMaterial;
  private painter: Painter | null = null;
  private lost = false;
  /** Kept a little to one side of the plain clock's zero, so that `born` 0 is long ago. */
  clock = 1;
  constructor(private stage: Stage, private shelf: Shelf) {
    this.material = this.dressed();
    this.shadow = shadowed(this.uniforms);
  }
  private dressed(): THREE.MeshStandardMaterial {
    const uniforms = this.uniforms, { look, air } = this.stage, m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, alphaToCoverage: true });
    // (as the leaves of level 2 are laid down, `materials.ts`)
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    return dress(m, air, {
      key: `pictures${this.shown ? '/levels' : ''}`, both: true, through: 0.8, lines: look.leaves === 'cards' || look.leaves === 'clumps' ? 0.34 : 0.67,
      more: (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = before(before(before(s.vertexShader, 'void main() {', `uniform vec3 uFarSun;\n${VERTEX_PARS}\n${TONE_GLSL}${CROWD_GLSL}\nflat varying vec4 vToneA; flat varying vec4 vToneB; flat varying float vBare; varying float vLit;`), '#include <project_vertex>', `${VERTEX('uFarEye - (modelMatrix * vec4(seat, 1.0)).xyz', '')}
vLit = crowded(clamp((transformed.y - spot.y) / max(box.w * form.y, 0.1), 0.0, 1.0), rest.w, away); vec2 year = yearFor(form.z); vBare = ofKind(form.w, 5).a * bareAt(year.x, year.y); vToneA = vec4(toneOf(form.w, 2, year, form.z), tc); vToneB = vec4(toneOf(form.w, 7, year, form.z), ts);`), '#include <shadowmap_vertex>', `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
// (it throws its shadow from a card that faces the sun: seen before that card it takes the shadows of others and none of its own)
worldPosition.xyz += uFarSun * (1.2 - dot(worldPosition.xyz - (modelMatrix * vec4(seat, 1.0)).xyz, uFarSun));
#endif`).replace('#include <logdepthbuf_vertex>', 'vWho = fract(dot(floor(spot.xz * 8.0 + 0.5), vec2(0.0754877, 0.0438290)));\n#include <logdepthbuf_vertex>');
        s.fragmentShader = before(before(before(s.fragmentShader, 'void main() {', `${FRAGMENT_PARS}\nuniform vec2 uFarSoft; flat varying vec4 vToneA; flat varying vec4 vToneB; flat varying float vBare; varying float vLit;${TWIGS_GLSL}`), '#include <map_fragment>', `
if (speck(floor(gl_FragCoord.xy)) < 1.0 - vShare.z) discard;
vec4 seen = threeWays(vPick.w * 2.0), faces = threeWays(vPick.w * 2.0 + 1.0); float opaque = max(seen.a, 1e-3);
// (from afar a pixel holds leaves and gaps: it takes as many of its samples as there are leaves, and where it has no samples it is one or the other. What is drawn as solid has one edge, though three pictures of it have three)
{ float grain = speck(floor(gl_FragCoord.xy) + vec2(37.0, 11.0)), there = uFarSoft.y > 0.5 ? clamp((seen.a - 0.5) / max(fwidth(seen.a), 1e-3) + 0.5, 0.0, 1.0) : clamp(seen.a * 1.1 - 0.04, 0.0, 1.0);
if (uFarSoft.x > 0.5) { if (uFarSoft.y < 0.5) there += (grain - 0.5) * 0.25; if (there < 0.125) discard; } else if (there < (uFarSoft.y > 0.5 ? 0.5 : 0.3 + 0.4 * grain)) discard;
diffuseColor = vec4(seen.rgb * seen.rgb / (opaque * opaque) * mix(vToneA.rgb, vToneB.rgb, faces.a / opaque) * vLit, there); }${this.shown ? '\ndiffuseColor.rgb = vec3(0.05, 0.25, 0.9);' : ''}`), '#include <normal_fragment_maps>', `
vec3 turned = normalize((faces.rgb / opaque * 2.0 - 1.0) * vec3(1.0, vShare.w, 1.0));
normal = normalize((viewMatrix * vec4(turned.x * vToneA.w + turned.z * vToneB.w, turned.y, -turned.x * vToneB.w + turned.z * vToneA.w, 0.0)).xyz); nonPerturbedNormal = normal;
if (uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, vBare);`);
      },
    });
  }
  /** Whether pictures are painted blue, to be told from shapes. */
  private shown = false;
  levels(on: boolean): void {
    (this.shown = on), this.coat();
  }
  private coat(): void {
    const old = this.material;
    this.material = this.dressed();
    for (const b of this.blocks.values()) b.mesh.material = this.material;
    old.dispose();
  }
  /** What the plants of a plot are far off: they are drawn as pictures from where level 2 ends. */
  add(f: Far): void {
    const { px, pz, layer } = f.strewn, side = layer === 'trees' ? BLOCK[3] : BLOCK[3] / 2, bx = Math.floor(px / side), bz = Math.floor(pz / side), key = `${layer}/${bx}/${bz}`;
    if (!f.strewn.count || f.sorts.every((s) => !s)) return;
    for (const s of f.sorts) if (s && !this.kinds.has(s.key)) this.kinds.set(s.key, { sort: s, at: this.kinds.size });
    let b = this.blocks.get(key);
    if (!b) this.blocks.set(key, (b = this.block(layer, bx, bz, side)));
    b.of.add(f), b.late.push(f);
  }
  /** Something of a plot is another than it was. */
  again(f: Far): void {
    for (const b of this.blocks.values()) if (b.of.has(f)) b.anew = true;
  }
  drop(f: Far): void {
    for (const [k, b] of this.blocks) if (b.of.delete(f)) {
      b.anew = true;
      if (!b.of.size) this.object.remove(b.mesh), b.mesh.geometry.dispose(), this.blocks.delete(k);
      return;
    }
  }
  private block(layer: Layer, bx: number, bz: number, side: number): Block {
    const g = new THREE.InstancedBufferGeometry(), mesh = new THREE.Mesh(g, this.material), wide = side * PLOT, room = 256;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)), g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)), g.setIndex([0, 1, 2, 0, 2, 3]);
    mesh.position.set((bx + 0.5) * wide, 0, (bz + 0.5) * wide), mesh.updateMatrix(), (mesh.matrixAutoUpdate = false), (mesh.name = `pictures/${layer}`), (mesh.customDepthMaterial = this.shadow), (mesh.visible = false), (mesh.receiveShadow = true);
    const b: Block = { mesh, layer, bx, bz, side, of: new Set(), count: 0, room, data: new THREE.InstancedInterleavedBuffer(new Float32Array(room * WIDE), WIDE), low: Infinity, high: -Infinity, late: [], anew: false };
    this.hold(b), this.object.add(mesh);
    return b;
  }
  private hold(b: Block): void {
    const g = b.mesh.geometry;
    b.data.setUsage(THREE.DynamicDrawUsage);
    ['spot', 'form', 'rest'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(b.data, 4, i * 4)));
  }
  private fill(b: Block): void {
    const list = b.anew ? [...b.of] : b.late, from = b.anew ? 0 : b.count, [cx, , cz] = b.mesh.position.toArray();
    let need = from;
    for (const f of list) need += f.strewn.count;
    if (need > b.room) {
      const old = b.data.array;
      (b.room = Math.ceil(need * 1.5)), (b.data = new THREE.InstancedInterleavedBuffer(new Float32Array(b.room * WIDE), WIDE));
      if (!b.anew) (b.data.array as Float32Array).set((old as Float32Array).subarray(0, b.count * WIDE));
      b.mesh.geometry.dispose(), this.hold(b);
    }
    if (b.anew) (b.low = Infinity), (b.high = -Infinity);
    const a = b.data.array as Float32Array;
    let c = from;
    for (const { strewn: s, sorts, born, crowd } of list) for (let i = 0; i < s.count; i++) {
      const sort = sorts[s.kind[i]];
      if (!sort) continue;
      const own = sort.size[s.variant[i]] ?? sort.size[0], first = sort.size[0], o = c++ * WIDE, k = s.scale[i], y = s.at[i * 3 + 1];
      (a[o] = s.at[i * 3] - cx), (a[o + 1] = y), (a[o + 2] = s.at[i * 3 + 2] - cz), (a[o + 3] = s.turn[i]);
      (a[o + 4] = (k * own[0]) / first[0]), (a[o + 5] = (k * own[1]) / first[1]), (a[o + 6] = s.tint[i]), (a[o + 7] = this.kinds.get(sort.key)!.at);
      (a[o + 8] = s.lean[i * 2]), (a[o + 9] = s.lean[i * 2 + 1]), (a[o + 10] = born[i]), (a[o + 11] = crowd[i]);
      (b.low = Math.min(b.low, y)), (b.high = Math.max(b.high, y + own[1] * k));
    }
    b.count = c;
    if (c > from) b.data.addUpdateRange(from * WIDE, (c - from) * WIDE), (b.data.needsUpdate = true);
    (b.late = []), (b.anew = false), (b.mesh.geometry.instanceCount = c), (b.mesh.visible = c > 0);
    const wide = (b.side * PLOT) / 2 + 12;
    b.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (b.low + b.high) / 2, 0), Math.hypot(wide, wide, (b.high - b.low) / 2));
  }
  update(f: Frame, dt: number): void {
    this.uniforms.uFarClock.value = this.clock += dt;
    this.uniforms.uFarEye.value.setFromMatrixPosition(f.camera.matrixWorld);
    this.uniforms.uFarSun.value.copy(this.stage.air.uniforms.uSunTo.value);
    this.uniforms.uFarCrowd.value.set(this.stage.quality.shadow ? this.stage.quality.shade * 0.7 : -2, this.stage.quality.shadow ? this.stage.quality.shade : -1);
    this.uniforms.uFarShade.value = this.stage.quality.shadow ? this.stage.quality.shade : 0;
    let first = true;
    for (const b of this.blocks.values()) if (b.late.length || b.anew) {
      if (!first && performance.now() >= f.until) break;
      this.fill(b), (first = false);
    }
    const eye = this.uniforms.uFarEye.value, dark = this.uniforms.uFarShade.value;
    for (const b of this.blocks.values()) {
      const c = b.mesh.position, wide = (b.side * PLOT) / 2;
      b.mesh.castShadow = dark > 0 && Math.hypot(Math.max(0, Math.abs(eye.x - c.x) - wide), Math.max(0, Math.abs(eye.z - c.z) - wide)) < dark;
    }
    this.seek();
  }
  /** Sees to it that every kind there is has its sheet, on new sheets if there is no room or the look is another. */
  private seek(): void {
    if (!this.kinds.size) return;
    if (!this.now && !this.next) this.next = this.sheets();
    const s = this.next ?? this.now!;
    if (this.kinds.size > s.room) {
      if (this.next) this.clear(this.next);
      this.next = this.sheets();
      return;
    }
    for (const { sort, at } of this.kinds.values()) if (!s.done.has(at) && !s.asked.has(at)) {
      s.asked.add(at);
      void this.stage.make.ask('plant', { species: sort.kind, variant: 0, lod: 2, look: this.stage.look }, 30).then(async (m) => {
        const parts = this.shelf.partsOf(m, sort);
        await Promise.all(parts.map((p) => pictured(p.material)));
        if (!this.lost && (s === this.now || s === this.next)) s.wait.set(at, parts);
        else parts.forEach((p) => p.geometry.dispose());
      });
    }
  }
  private sheets(): Sheets {
    const { ways, side } = waysOf(this.stage.quality), room = Math.max(8, 2 ** Math.ceil(Math.log2(Math.max(1, this.kinds.size)))), wide = ways * side;
    const target = new THREE.WebGLArrayRenderTarget(wide, wide, room * 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
    const table = new THREE.DataTexture(new Float32Array(room * ROWS * 4), room, ROWS, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    return { target, table, room, ways, done: new Set(), asked: new Set(), wait: new Map() };
  }
  private clear(s: Sheets): void {
    s.target.dispose(), s.table.dispose(), s.wait.forEach((parts) => parts.forEach((p) => p.geometry.dispose())), s.wait.clear();
  }
  /** Draws what sheets can be drawn, one a frame. */
  before(f: Frame): void {
    const { leaves } = this.stage.look;
    this.uniforms.uFarSoft.value.set(this.stage.quality.finish || f.renderer.getContextAttributes()?.antialias ? 1 : 0, leaves === 'cards' || leaves === 'clumps' ? 0 : 1);
    const s = this.next ?? this.now;
    if (!s) return;
    for (const [at, parts] of s.wait) {
      const kind = [...this.kinds.values()].find((k) => k.at === at)!;
      this.painter ??= new Painter();
      const { look } = this.stage, bole = boleOf(kind.sort.kind), tall = plantOf(kind.sort.kind, 0).height, box = this.painter.paint(f.renderer, s.target, at, s.ways, parts, parts.length > 1 ? null : { x: bole.x * tall, y: bole.y }, look.surface === 'real' ? 1 : Math.max(look.grain, 0.5)), t = s.table.image.data as Float32Array, put = (row: number, v: readonly number[]): void => t.set(v, (row * s.room + at) * 4), { near, far } = kind.sort.ranges;
      put(0, [box.wide, box.high, box.middle, tall]), put(1, [near[2] * (1 - BAND), near[2], far * (1 - LAST), far]);
      for (let i = 0; i < 2; i++) colours((parts[i] ?? parts[0]).paint).forEach((c, j) => put(2 + i * 5 + j, i || j !== 3 ? (!parts[i] && j < 4 ? [1, 1, 1, 1] : c) : [c[0], c[1], c[2], bole.z]));
      s.table.needsUpdate = true;
      parts.forEach((p) => p.geometry.dispose()), s.wait.delete(at), s.done.add(at);
      break;
    }
    if (s.done.size === this.kinds.size) this.painter?.rest();
    if (this.next && this.next.done.size === this.kinds.size) {
      const had = this.now;
      (this.now = this.next), (this.next = null);
      if (had) this.clear(had), this.coat();
    }
    // (the first sheets are shown as they fill)
    const shown = this.now ?? this.next!, u = this.uniforms;
    (u.uPictures.value = shown.target.texture), (u.uKinds.value = shown.table), (u.uWays.value = shown.ways);
  }
  /** Plants that are pictures from where their shapes end. */
  get count(): number {
    let n = 0;
    for (const b of this.blocks.values()) n += b.count;
    return n;
  }
  get busy(): boolean {
    return !!this.next || (!!this.now && this.now.done.size < this.kinds.size) || (this.kinds.size > 0 && !this.now) || [...this.blocks.values()].some((b) => b.late.length || b.anew);
  }
  /** Another look: all is drawn on new sheets while the old are shown. `sorts` gives a kind as it is in the quality there is now. */
  restyle(sorts: (key: string) => Sort | undefined): void {
    for (const k of this.kinds.values()) k.sort = sorts(k.sort.key) ?? k.sort;
    if (this.next) this.clear(this.next);
    this.next = this.kinds.size ? this.sheets() : null;
  }
  dispose(): void {
    this.lost = true;
    for (const b of this.blocks.values()) b.mesh.geometry.dispose();
    if (this.now) this.clear(this.now);
    if (this.next) this.clear(this.next);
    this.blocks.clear(), this.object.clear(), this.material.dispose(), this.shadow.dispose(), this.painter?.dispose();
  }
}
/** The colour of a kind in a season, for the tint of one plant, by the rule of `dress` (`Dress.turns`): rows from `row` on are spring, summer, autumn, winter and what it varies to. */
const TONE_GLSL = /* glsl */ `
${BARE_GLSL}
vec2 yearFor(float tint) { float y = uYear - 0.5 + (tint - 0.5) * 0.26; y -= floor(y * 0.25) * 4.0; float i = min(floor(y), 3.0); return vec2(i, y - i); }
vec3 toneOf(float k, int row, vec2 year, float tint) {
  int i = int(year.x + 0.5); return mix(ofKind(k, row + i).rgb, ofKind(k, row + ((i + 1) & 3)).rgb, smoothstep(0.22, 0.78, year.y)) * mix(vec3(1.0), ofKind(k, row + 4).rgb, tint);
}`;
const colours = (p: { color: string; varies?: string; turns?: (string | null)[] }): number[][] => {
  const own = new THREE.Color(p.color), summer = new THREE.Color(p.turns?.[1] ?? p.color), beside = (hex: string | null | undefined, c: THREE.Color): number[] => (hex ? ((q) => [q.r / Math.max(c.r, 0.01), q.g / Math.max(c.g, 0.01), q.b / Math.max(c.b, 0.01), 1])(new THREE.Color(hex)) : [1, 1, 1, 1]);
  return [...[0, 1, 2, 3].map((i) => beside(p.turns?.[i], own)), beside(p.varies, summer)];
};
/** The shadow of a picture is that of the plant as the sun sees it. */
function shadowed(uniforms: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = before(before(s.vertexShader, 'void main() {', `uniform float uFarShade;\n${VERTEX_PARS}`), '#include <project_vertex>', VERTEX('vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])', ' * step(away, uFarShade)'));
    s.fragmentShader = before(before(s.fragmentShader, 'void main() {', FRAGMENT_PARS), '#include <map_fragment>', 'if (threeWays(vPick.w * 2.0).a < 0.45 || vShare.z < 0.5) discard;');
  };
  m.customProgramCacheKey = () => 'flexenv/pictures/shadow';
  return m;
}

/** Draws a plant from every way at once, three times as sharp as is kept, and lays it down on its two sheets: colour, and the way it faces. */
class Painter {
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private big: THREE.WebGLRenderTarget | null = null;
  private draw = new Map<string, THREE.ShaderMaterial>();
  private lay = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uFrom: { value: null } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform highp sampler2D uFrom; out vec4 to;\nvoid main() { ivec2 p = ivec2(gl_FragCoord.xy) * ${SHARP}; vec4 s = vec4(0.0); for (int i = 0; i < ${SHARP}; i++) for (int j = 0; j < ${SHARP}; j++) s += texelFetch(uFrom, p + ivec2(i, j), 0); to = s / ${n(SHARP * SHARP)}; }` });
  private sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.lay);
  constructor() {
    this.sheet.frustumCulled = false;
  }
  private material(map: THREE.Texture | null, second: boolean, ways: number, box: THREE.Vector3, grain: number, color: string, bole: { x: number; y: number } | null, reversed: boolean): THREE.ShaderMaterial {
    const key = `${map ? 1 : 0}`;
    let m = this.draw.get(key);
    if (!m) this.draw.set(key, (m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexColors: true, defines: { ...(map ? { PICTURE: 1 } : {}), ...(reversed ? { REVERSED: 1 } : {}) }, uniforms: { uMap: { value: null }, uWays: { value: 0 }, uBox: { value: new THREE.Vector3() }, uSecond: { value: 0 }, uGrain: { value: 1 }, uColor: { value: new THREE.Color() }, uBole: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
uniform vec3 uBox; out vec2 vStem; out vec3 vTint; out vec3 vFaces; out vec2 vAt;${WAYS_GLSL}
void main() {
  vec2 cell = vec2(mod(float(gl_InstanceID), uWays), floor(float(gl_InstanceID) / uWays));
  vec3 f = wayOf(cell), r = rightOf(f), q = position - vec3(0.0, uBox.z, 0.0);
  vec2 at = vec2(dot(q, r), dot(q, cross(f, r))) / extent(f, uBox.xy);
  vStem = vec2(position.y, length(position.xz)); vTint = color; vFaces = normal; vAt = uv;
  float near = dot(q, f) / (length(uBox.xy) * 2.0);
#ifdef REVERSED
  near = -0.5 - near * 0.5;
#endif
  gl_Position = vec4((cell + clamp(at, -1.0, 1.0) * 0.5 + 0.5) / uWays * 2.0 - 1.0, -near, 1.0);
}`,
      fragmentShader: /* glsl */ `
#ifdef PICTURE
uniform sampler2D uMap; uniform float uGrain;
#endif
uniform float uSecond; uniform vec3 uColor; uniform vec2 uBole; in vec2 vStem;${BOLE_GLSL}
in vec3 vTint; in vec3 vFaces; in vec2 vAt; layout(location = 0) out vec4 tint; layout(location = 1) out vec4 faces;
void main() {
  vec3 c = vTint; vec2 uv = vec2(-1.0);
#ifdef PICTURE
  uv = vAt; vec4 p = texture(uMap, vAt); if (p.a < 0.4) discard; c *= mix(vec3(1.0), p.rgb, uGrain);
#endif
  tint = vec4(sqrt(clamp(c * uColor, 0.0, 1.0)), 1.0); faces = vec4(normalize(vFaces) * 0.5 + 0.5, isBole(vStem, uBole, uv) ? 1.0 : uSecond);
}` })));
    const u = m.uniforms;
    (u.uMap.value = map), (u.uWays.value = ways), u.uBox.value.copy(box), (u.uSecond.value = second ? 1 : 0), (u.uGrain.value = grain), u.uColor.value.set(color), u.uBole.value.set(bole?.x ?? 0, bole?.y ?? 0);
    return m;
  }
  /** Gives half the width, half the height and the middle's height of the box it is drawn in. */
  paint(r: THREE.WebGLRenderer, to: THREE.WebGLArrayRenderTarget, at: number, ways: number, parts: Part[], bole: { x: number; y: number } | null, grain: number): { wide: number; high: number; middle: number } {
    let wide = 0, low = Infinity, top = -Infinity;
    for (const { geometry: { attributes: { position: p } } } of parts) for (let i = 0; i < p.count; i++) (wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)))), (low = Math.min(low, p.getY(i))), (top = Math.max(top, p.getY(i)));
    // (what is in the ground is not to be seen)
    low = Math.max(low, 0);
    const box = new THREE.Vector3(wide, (top - low) / 2, (top + low) / 2), size = to.width * SHARP;
    if (this.big?.width !== size) this.big?.dispose(), (this.big = new THREE.WebGLRenderTarget(size, size, { count: 2, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, colorSpace: THREE.NoColorSpace }));
    const was = r.getRenderTarget(), auto = r.autoClear, color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), xr = r.xr.enabled, shadows = r.shadowMap.autoUpdate;
    (r.xr.enabled = false), (r.shadowMap.autoUpdate = false), (r.autoClear = false), r.setClearColor(0, 0), r.setRenderTarget(this.big), r.clear();
    parts.forEach(({ geometry, material, paint }, i) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const name of ['position', 'normal', 'color', 'uv']) g.setAttribute(name, geometry.getAttribute(name));
      g.setIndex(geometry.getIndex()), (g.instanceCount = ways * ways);
      const mesh = new THREE.Mesh(g, this.material(paint.picture ? (material as THREE.MeshStandardMaterial).map : null, i > 0, ways, box, grain, paint.color, bole, r.capabilities.reversedDepthBuffer));
      (mesh.frustumCulled = false), this.scene.add(mesh), r.render(this.scene, this.camera), this.scene.remove(mesh), g.dispose();
    });
    this.scene.add(this.sheet);
    for (const i of [0, 1]) {
      // (its smaller sizes are made once, after the last)
      (to.texture.generateMipmaps = i === 1), (this.lay.uniforms.uFrom.value = this.big!.textures[i]), r.setRenderTarget(to, at * 2 + i), r.render(this.scene, this.camera);
    }
    this.scene.remove(this.sheet);
    r.setRenderTarget(was), (r.autoClear = auto), r.setClearColor(color, alpha), (r.xr.enabled = xr), (r.shadowMap.autoUpdate = shadows);
    return { wide, high: box.y, middle: box.z };
  }
  /** Lets go of what it draws on, which is large, until there is something to draw again. */
  rest(): void {
    this.big?.dispose(), (this.big = null);
  }
  dispose(): void {
    this.big?.dispose(), this.lay.dispose(), this.sheet.geometry.dispose(), this.draw.forEach((m) => m.dispose());
  }
}
