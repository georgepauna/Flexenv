// Things by the hundred thousand in a few hundred draws. What stands on the land is told apart by kind, variant and level, and
// all of one sort that are in sight go to the graphics card as one batch, whatever plot they come from: plots are sources,
// never draws. What throws a shadow is a list of its own beside those in the picture: it holds other things, those behind the
// eye too, and coarser ones, for a shadow map has points as wide as a hand and shows no leaf.
import * as THREE from 'three';
import { grown, meets, type Rect } from '../geom';
import { plantOf, VARIANTS, VARIANTS_AT } from '../flora';
import { aroundOf } from '../mesh/ground';
import type { Mesh, Paint } from '../mesh/types';
import type { Layer } from '../model';
import { ROCK_VARIANTS_AT, rockOf } from '../rocks';
import { PLOT, type Strewn } from '../scatter';
import type { Dress } from './air';
import { toGeometry } from './geometry';
import { materialOf, shadowOf } from './materials';
export { before } from './shaders';
import { eyeOf, type Frame, type Quality, type Stage } from './types';

export type Lod = 0 | 1 | 2;

/**
 * When what is not see-through is drawn (`renderOrder`), by its level where it has one: what hides goes before what it hides, so that no point is painted twice. Leaves and ground are what costs a graphics card most, and left to itself
 * three.js goes by which material was made first. The ground goes in the middle: near by things stand before it, and farther off they stand behind its ridges. The sky goes before all of it (from -100 on), and what a game puts into the
 * scene (0) after it, before the pictures of what is far. `npm run measure` tells whether another order would be better.
 */
export const DRAWN = { near: [-60, -50, -30], grass: [-48, -47, -35], ground: -40, pictures: 1 } as const;

// ---- how near is near ----
/** To how many metres a thing is at levels 0, 1 and 2, and how far off it is last seen; `pictured`: from the end of level 2 on it is a picture. */
export interface Ranges {
  near: [number, number, number];
  far: number;
  pictured: boolean;
}
/** Metres off at which a metre is about seven pixels of a screen of 1080 lines, and is let go: less of a machine that is spared. */
const lets = (q: Quality): number => 40 + q.far / 14;
/** A big thing is near from farther off than a small one: `Quality.plants` is told of what stands twelve metres high. (Trees go on, however low, to where the ground begins to be painted as woods.) */
export function rangesOf(layer: Layer, high: number, q: Quality): Ranges {
  if (layer === 'grass' || layer === 'small') {
    // (these are drawn round the eye alone; ears of corn and heads of flowers change late, for theirs is a change one sees)
    const k = Math.min(1.3, Math.max(0.75, Math.sqrt(high / 0.4))), most = q.grass;
    return { near: [Math.min(q.plants[0] * 0.36 * k, most * 0.3), Math.min((6 + q.plants[1] * (layer === 'small' ? 0.4 : 0.26)) * k, most * 0.75), most], far: most, pictured: false };
  }
  // (reeds are denser and bushes simpler at level 2, which is to be seen from afar alone)
  const k = Math.min(1.7, Math.max(0.3, Math.sqrt(high / 12))), far = layer === 'trees' ? q.far : Math.min(q.far * (layer === 'rocks' ? 0.75 : 0.32), lets(q) * high), near = q.plants.map((d, i) => Math.min(d * (i === 1 && layer === 'under' ? Math.max(k, 0.55) : k), far)) as Ranges['near'];
  const pictured = (layer === 'trees' || layer === 'under') && far > near[2] * 1.2;
  if (!pictured) near[2] = far;
  return { near, far, pictured };
}
/** How many variants of a thing are told apart at each level: a small machine, and what is small, make do with fewer. */
export function variantsOf(layer: Layer, q: Quality): [number, number, number] {
  const at = layer === 'rocks' || layer === 'stones' ? ROCK_VARIANTS_AT : VARIANTS_AT, small = layer === 'grass' || layer === 'small' || layer === 'stones', most = q.calls < 400 ? 1 : q.calls < 1000 ? 2 : small ? 3 : layer === 'under' && q.calls < 1600 ? 3 : 9;
  return [Math.min(at[0], most), small || most < 3 ? 1 : Math.min(at[1], most), 1];
}

/** What is drawn as one: a species, or a form of rock in a kind of stone, by what it bears. */
export interface Sort {
  key: string;
  layer: Layer;
  kind: string;
  stone: string;
  ore: string;
  /** Metres across, high and deep of each variant at scale 1: a level that tells fewer apart stretches the one it has to the size of the other. */
  size: [number, number, number][];
  ranges: Ranges;
  variants: [number, number, number];
  /** Its batches, by sixteen times the level and the variant, so that nobody has to look for them by name. */
  held: (Held | undefined)[];
}
interface Held {
  batch: Batch;
  sort: Sort;
  lod: Lod;
  variant: number;
  /** Which look and quality its shape is of, and which it was last asked for in. */
  made: number;
  asked: number;
  /** When it last held anything, by the clock of the machine. */
  last: number;
}
/** What a paint is drawn with, and which look and quality it is of. */
interface Coat {
  material: THREE.Material;
  shadow?: THREE.Material;
  of: number;
  turns?: Paint['turns'];
}
/** Whether anything of a paint is there at a time of the year (`Lying.year`), on the earliest of its plants or on the latest: by the rule of `shaped` in `air.ts`. */
export const outNow = (turns: NonNullable<Paint['turns']>, year: number): boolean => [-0.63, -0.37].some((by) => {
  const y = (((year + by) % 4) + 4) % 4, i = Math.floor(y);
  return (turns[i] !== null && y - i < 0.68) || (turns[(i + 1) & 3] !== null && y - i > 0.32);
});
/** Milliseconds after which a shape that nothing has been drawn with is let go. */
const IDLE = 60000;
const isRock = (layer: Layer): boolean => layer === 'rocks' || layer === 'stones';
export const sortKey = (layer: Layer, kind: string, stone: string, ore: string): string => `${layer}/${kind}/${stone}${ore && `/${ore}`}`;
export function sortOf(layer: Layer, kind: string, stone: string, q: Quality, ore = ''): Sort {
  const size = Array.from({ length: isRock(layer) ? ROCK_VARIANTS_AT[0] : VARIANTS }, (_, v): Sort['size'][0] => {
    if (isRock(layer)) return rockOf(kind, v).size;
    const p = plantOf(kind, v);
    return [Math.max(p.crown * 2, 0.02), Math.max(p.height, 0.02), Math.max(p.crown * 2, 0.02)];
  }), high = size.reduce((s, x) => s + (isRock(layer) ? Math.max(x[1], (x[0] + x[2]) / 2) : Math.max(x[1], x[0] * 0.6)), 0) / size.length;
  return { key: sortKey(layer, kind, stone, ore), layer, kind, stone, ore, size, ranges: rangesOf(layer, high, q), variants: variantsOf(layer, q), held: [] };
}

// ---- what the eye sees ----
/** What is in the picture, a little widened, so that it holds good until the eye has moved by some steps or turned by some degrees. */
export class Sight {
  readonly eye = new THREE.Vector3();
  readonly way = new THREE.Vector3();
  camera: THREE.PerspectiveCamera | null = null;
  private planes = new Float64Array(16);
  private lens = new THREE.Matrix4();
  private light = new THREE.Vector3(0, 1, 0);
  private long = 0;
  /** Metres to which shadows are thrown; 0 for none. */
  dark = 0;
  /** Metres to which the shadow of a plant is that of its shape: past that, and in the farther of the sun's two shadow maps, it is that of its picture. */
  shaped = 0;
  /** Where the nearer of those maps ends; and between how wide the two are, metres. */
  split = 0;
  wide = 0;
  /** To an eye without perspective all is as large as it is to another from so many metres, whatever lies nearer to it or farther off; 0 to one that has it. */
  even = 0;
  /** Metres it is good for. */
  static readonly STEP = 0.6;
  /** `turn`: radians it is good for: many for what is quick to draw and slow to sort. */
  private turn: number;
  constructor(turn = 0.045) {
    this.turn = turn;
  }
  /** Takes the camera's view if it is another than the one it has. `dark`: metres to which shadows are thrown; and before an eye without perspective, which sees all alike, as far as its picture goes in any case. */
  look(camera: THREE.PerspectiveCamera, sunTo: THREE.Vector3, dark: number, anyhow: boolean, eye?: THREE.Vector3): boolean {
    const e = camera.matrixWorld.elements, at = eyeOf({ camera, eye }, _eye), way = _way.set(-e[8], -e[9], -e[10]).normalize(), { near, projectionMatrix: { elements: p } } = camera, flat = p[15] === 1;
    if (dark && flat) dark = Math.max(dark, Math.hypot(5 / p[5], 1 / p[0]));
    if (!anyhow && camera === this.camera && dark === this.dark && this.lens.equals(camera.projectionMatrix) && way.dot(this.way) > 1 - (this.turn * this.turn) / 2 && at.distanceToSquared(this.eye) < Sight.STEP ** 2 && (!dark || sunTo.dot(this.light) > 0.9998)) return false;
    (this.camera = camera), this.eye.copy(at), this.way.copy(way), this.lens.copy(camera.projectionMatrix), this.light.copy(sunTo), (this.dark = dark);
    // (the four sides alone: all that is behind the eye is outside one of them, and what is too far is left out by its distance)
    const f = _frustum.setFromProjectionMatrix(_matrix.multiplyMatrices(camera.projectionMatrix, _matrix2.copy(camera.matrixWorld).invert()));
    for (let i = 0; i < 4; i++) this.planes.set([f.planes[i].normal.x, f.planes[i].normal.y, f.planes[i].normal.z, f.planes[i].constant], i * 4);
    // a shadow is as long as the light is low, to a limit; under a horizon there is none
    this.long = sunTo.y > 0.02 ? Math.min(6, 1 / sunTo.y) : 0;
    // (as `SunLightShadow` parts them; to an eye that sees all of one size both are of one size as well, and neither is told from the other)
    (this.split = !dark || flat ? dark : ((near + dark) / 2 + Math.sqrt(near * dark)) / 2), (this.shaped = Math.min(this.split * 0.7, 30)), (this.even = flat ? 2 / p[5] : 0), (this.wide = flat ? Infinity : dark * Math.max(0.5, Math.hypot(1 / p[0], 1 / p[5])));
    return true;
  }
  /** Whether a shadow is drawn from farther off than where the eye looks closely: into the farther of the sun's maps, or that of another lamp as wide. */
  coarse(from: THREE.Camera): boolean {
    const c = from as THREE.OrthographicCamera;
    return !!c.isOrthographicCamera && c.right - c.left > this.wide;
  }
  /** Whether any of a ball `r` round a place `far` off is in the picture. */
  sees(x: number, y: number, z: number, r: number, far: number): boolean {
    const p = this.planes, by = -(r + Sight.STEP + far * this.turn);
    return p[0] * x + p[1] * y + p[2] * z + p[3] > by && p[4] * x + p[5] * y + p[6] * z + p[7] > by && p[8] * x + p[9] * y + p[10] * z + p[11] > by && p[12] * x + p[13] * y + p[14] * z + p[15] > by;
  }
  /** Whether the shadow of such a ball, whose foot is `high` under it, may be. */
  casts(x: number, y: number, z: number, r: number, high: number, far: number): boolean {
    if (far - r > this.dark || !this.long) return false;
    const p = this.planes, by = -(r + Sight.STEP + far * this.turn), s = (high * 2 + 2) * this.long, dx = -this.light.x * s, dy = -this.light.y * s, dz = -this.light.z * s;
    for (let i = 0; i < 16; i += 4) {
      const d = p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3], e = p[i] * dx + p[i + 1] * dy + p[i + 2] * dz;
      if (Math.max(d, d + e) < by) return false;
    }
    return true;
  }
}
const _way = new THREE.Vector3(), _eye = new THREE.Vector3(), _matrix = new THREE.Matrix4(), _matrix2 = new THREE.Matrix4(), _frustum = new THREE.Frustum();

// ---- a batch ----
export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow?: THREE.Material;
  paint: Paint;
}
/** The numbers a thing takes in a batch: where it is and how it is turned, and `state` of `Dress.many`. */
const M = 16, S = 4;
/** Things in the order they are drawn: `first` of them for whoever asks for few, and all with those that come after. */
class List {
  first = 0;
  all = 0;
  private room = 16;
  private rest = { n: 0, m: new Float32Array(0), s: new Float32Array(0) };
  matrix = new THREE.InstancedBufferAttribute(new Float32Array(16 * M), M);
  state = new THREE.InstancedBufferAttribute(new Float32Array(16 * S), S);
  /** `grown` hears when its lists are other ones, since the old were full. */
  private grown: () => void;
  constructor(grown: () => void) {
    this.grown = grown;
    this.matrix.setUsage(THREE.DynamicDrawUsage), this.state.setUsage(THREE.DynamicDrawUsage);
  }
  private widen(room: number): void {
    const m = new THREE.InstancedBufferAttribute(new Float32Array(room * M), M), s = new THREE.InstancedBufferAttribute(new Float32Array(room * S), S);
    m.array.set(this.matrix.array), s.array.set(this.state.array), m.setUsage(THREE.DynamicDrawUsage), s.setUsage(THREE.DynamicDrawUsage);
    (this.matrix = m), (this.state = s), (this.room = room), this.grown();
  }
  begin(): void {
    (this.first = 0), (this.rest.n = 0);
  }
  /** Adds a thing: its sixteen numbers `a` from `i` on, as `lay` writes them, stretched along each axis by `k` from `j` on. */
  put(first: boolean, a: Float32Array, i: number, k: Float32Array, j: number, tint: number, there: number, z: number, w: number): void {
    let m: Float32Array, s: Float32Array, n: number;
    if (first) {
      if (this.first === this.room) this.widen(this.room * 2);
      (n = this.first++), (m = this.matrix.array as Float32Array), (s = this.state.array as Float32Array);
    } else {
      const d = this.rest;
      if ((d.n + 1) * M > d.m.length) {
        const old = d.m, was = d.s;
        (d.m = new Float32Array(Math.max(16, d.n * 2) * M)), (d.s = new Float32Array(Math.max(16, d.n * 2) * S)), d.m.set(old), d.s.set(was);
      }
      (n = d.n++), (m = d.m), (s = d.s);
    }
    const o = n * M, q = n * S, kx = k[j], ky = k[j + 1], kz = k[j + 2];
    (m[o] = a[i] * kx), (m[o + 1] = a[i + 1] * kx), (m[o + 2] = a[i + 2] * kx), (m[o + 3] = 0);
    (m[o + 4] = a[i + 4] * ky), (m[o + 5] = a[i + 5] * ky), (m[o + 6] = a[i + 6] * ky), (m[o + 7] = 0);
    (m[o + 8] = a[i + 8] * kz), (m[o + 9] = a[i + 9] * kz), (m[o + 10] = a[i + 10] * kz), (m[o + 11] = 0);
    (m[o + 12] = a[i + 12]), (m[o + 13] = a[i + 13]), (m[o + 14] = a[i + 14]), (m[o + 15] = 1);
    (s[q] = tint), (s[q + 1] = there), (s[q + 2] = z), (s[q + 3] = w);
  }
  /** Adds a run of things made ready beforehand, as they are. */
  pour(m: Float32Array, s: Float32Array, from: number, n: number): void {
    while (this.first + n > this.room) this.widen(this.room * 2);
    (this.matrix.array as Float32Array).set(m.subarray(from * M, (from + n) * M), this.first * M);
    (this.state.array as Float32Array).set(s.subarray(from * S, (from + n) * S), this.first * S);
    this.first += n;
  }
  end(): void {
    const d = this.rest, all = this.first + d.n;
    while (all > this.room) this.widen(this.room * 2);
    if (d.n) (this.matrix.array as Float32Array).set(d.m.subarray(0, d.n * M), this.first * M), (this.state.array as Float32Array).set(d.s.subarray(0, d.n * S), this.first * S);
    this.all = all;
    if (all) for (const [a, w] of [[this.matrix, M], [this.state, S]] as const) a.clearUpdateRanges(), a.addUpdateRange(0, all * w), (a.needsUpdate = true);
  }
}
/** All of one sort, variant and level that are in sight. It is filled anew whenever something of it changes. */
export class Batch {
  /** What is in the picture; and what throws a shadow into it: first what goes into the nearer of the sun's maps, and after that what goes into the farther one alone. */
  readonly picture = new List(() => this.hold());
  readonly shade = new List(() => this.hold());
  parts: Part[] | null = null;
  meshes: THREE.InstancedMesh[] = [];
  shades: THREE.InstancedMesh[] = [];
  triangles = 0;
  private sight: Sight;
  private into: THREE.Object3D;
  readonly name: string;
  /** Its shadows go into the farther map too. */
  private far: boolean;
  /** When it is drawn. */
  private order: number;
  constructor(sight: Sight, into: THREE.Object3D, name: string, far = false, order = 0) {
    (this.sight = sight), (this.into = into), (this.name = name), (this.far = far), (this.order = order);
  }
  private hold(): void {
    for (const [meshes, l] of [[this.meshes, this.picture], [this.shades, this.shade]] as const) for (const x of meshes) if (x.instanceMatrix !== l.matrix) x.geometry.dispose(), x.dispose(), (x.instanceMatrix = l.matrix), x.geometry.setAttribute('state', l.state);
  }
  /** Another shape and other materials for what it holds: those of another look, say. The old ones are its own and go. */
  dress(parts: Part[], triangles: number, cast: boolean, receive = true): void {
    this.strip();
    (this.parts = parts), (this.triangles = triangles);
    const mesh = (g: THREE.BufferGeometry, p: Part, l: List): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(g, p.material, 0);
      (m.name = this.name), (m.renderOrder = this.order), (m.instanceMatrix = l.matrix), g.setAttribute('state', l.state);
      // (each is let through by hand, thing by thing; the box of a batch is the country)
      (m.frustumCulled = false), (m.matrixAutoUpdate = false), (m.count = l.first), (m.visible = l.all > 0);
      return this.into.add(m), m;
    };
    this.meshes = parts.map((p) => ((m) => ((m.receiveShadow = receive), m))(mesh(p.geometry, p, this.picture)));
    if (!cast) return;
    this.shades = parts.map((p) => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(p.geometry.attributes)) if (name !== 'state') g.setAttribute(name, a);
      const m = mesh(g.setIndex(p.geometry.index), p, this.shade);
      (m.castShadow = true), (m.count = 0);
      if (p.shadow) m.customDepthMaterial = p.shadow;
      m.onBeforeShadow = (_r, _o, _c, from) => void (m.count = !this.sight.coarse(from) ? this.shade.first : this.far ? this.shade.all : 0);
      // (it is not in the picture)
      m.onAfterShadow = () => void (m.count = 0);
      return m;
    });
  }
  begin(): void {
    this.picture.begin(), this.shade.begin();
  }
  end(): void {
    this.picture.end(), this.shade.end();
    this.meshes.forEach((x) => ((x.count = this.picture.all), (x.visible = this.picture.all > 0))), this.shades.forEach((x) => (x.visible = this.shade.all > 0));
  }
  private strip(): void {
    for (const x of [...this.meshes, ...this.shades]) this.into.remove(x), x.geometry.dispose(), x.dispose();
    (this.meshes = []), (this.shades = []), (this.parts = null);
  }
  dispose(): void {
    this.strip();
  }
}

// ---- where the shapes and materials come from ----
/** What to put into the shaders of a sort beyond what `dress` does, and a name for it; `key` must differ where `more` does. */
export type Flavour = Pick<Dress, 'more' | 'key' | 'snow' | 'wet' | 'tread' | 'lines'> & { /** Told apart where the numbers `more` puts in are a sort's own. */ own?: string };
/**
 * Batches by name, and the shapes and materials in them. A batch is asked for when it is first wanted, and until its shape has
 * come `ready` says no. After another look or quality each goes on as it is until its new shape is there.
 */
export class Shelf {
  private batches = new Map<string, Held>();
  private materials = new Map<string, Coat>();
  /** How many times the look or the quality has changed: what was made under another number is out of date. */
  private age = 0;
  private lost = false;
  /** Shapes asked for and not here yet. */
  coming = 0;
  private stage: Stage;
  private sight: Sight;
  readonly object: THREE.Object3D;
  private flavour: (s: Sort, lod: Lod) => Flavour;
  private casts: (s: Sort, lod: Lod) => boolean;
  constructor(stage: Stage, sight: Sight, object: THREE.Object3D, flavour: (s: Sort, lod: Lod) => Flavour, casts: (s: Sort, lod: Lod) => boolean) {
    (this.stage = stage), (this.sight = sight), (this.object = object), (this.flavour = flavour), (this.casts = casts);
  }
  /** The batch of a sort's variant at a level, if it can be drawn; asked for if it cannot. */
  batch(sort: Sort, lod: Lod, variant: number, near: number): Batch | null {
    const v = variant % sort.variants[lod], b = sort.held[lod * 16 + v] ?? this.hold(sort, lod, v);
    if (b.made !== this.age && b.asked !== this.age) this.fetch(b, near);
    return b.batch.parts ? b.batch : null;
  }
  private hold(sort: Sort, lod: Lod, variant: number): Held {
    const key = `${sort.key}/${lod}/${variant}`;
    let b = this.batches.get(key);
    if (!b) this.batches.set(key, (b = { batch: new Batch(this.sight, this.object, key, lod === 2, DRAWN[sort.layer === 'grass' || sort.layer === 'small' ? 'grass' : 'near'][lod]), sort, lod, variant, made: -1, asked: -1, last: performance.now() }));
    return (sort.held[lod * 16 + variant] = b);
  }
  private fetch(b: Held, near: number): void {
    const { sort: s, lod, variant } = b, { look, make } = this.stage, age = (b.asked = this.age);
    this.coming++;
    // (a maker that goes on when this is taken down does nothing more for it)
    const still = (): number => (this.lost ? Infinity : near), asked: Promise<Mesh> = isRock(s.layer) ? make.ask('rock', { form: s.kind, variant, stone: s.stone, ...(s.ore ? { ore: s.ore } : {}), lod, look }, still) : make.ask('plant', { species: s.kind, variant, lod, look }, still);
    asked.then((m) => {
      if (this.lost || age !== this.age) return;
      const parts = this.partsOf(m, s, lod);
      b.batch.dress(parts, m.triangles, this.casts(s, lod)), (b.made = age), (b.last = performance.now()), (this.changed = true);
    }).catch((e) => console.error(e)).finally(() => this.coming--);
  }
  /** Something came since this was last put to false: what stands should be sorted again. */
  changed = false;
  partsOf(m: Mesh, s: Sort, lod: Lod = 2): Part[] {
    const { own = '', ...f } = this.flavour(s, lod);
    return m.groups.flatMap((g) => Object.entries(g.parts).map(([name, b]): Part => {
      const paint = m.paints[name], sway = !!b.sway, id = `${JSON.stringify(paint)}/${sway ? 1 : 0}/${f.key ?? ''}/${own}`;
      let got = this.materials.get(id);
      if (!got || got.of !== this.age) {
        this.old(got);
        this.materials.set(id, (got = { material: materialOf(paint, this.stage, { sway, many: true, ...f }), shadow: shadowOf(paint, this.stage, { sway, many: true }), of: this.age, turns: paint.turns }));
      }
      return { geometry: toGeometry(b), material: got.material, shadow: got.shadow, paint };
    }));
  }
  /** Materials of another look stay as long as a batch is drawn with them. */
  private late: Coat[] = [];
  private old(m?: Coat): void {
    if (m) this.late.push(m);
  }
  /** What nothing is seen of at this time of the year (blossom, fruit, the leaves of a bare wood) is not drawn, or it would be sent all the year to be thrown away point by point. */
  season(year: number): void {
    for (const coats of [this.materials.values(), this.late]) for (const { material, turns } of coats) if (turns) material.visible = outNow(turns, year);
  }
  each(f: (b: Batch) => void): void {
    for (const { batch } of this.batches.values()) f(batch);
  }
  /** To be called when all are filled. Lets go of shapes of another look that hold nothing, of those of which none has been in sight for long, or whoever walks through many countries would have the plants of all of them, and of materials that nothing is drawn with any more. */
  tidy(): void {
    const now = performance.now();
    for (const b of this.batches.values()) {
      if (b.batch.picture.all || b.batch.shade.all) b.last = now;
      else if (b.batch.parts && (b.made !== this.age || now - b.last > IDLE)) {
        b.batch.dispose();
        if (b.made === this.age) b.made = b.asked = -1;
      }
    }
    if (!this.late.length) return;
    const used = new Set<THREE.Material>();
    this.each((b) => b.parts?.forEach((p) => used.add(p.material)));
    this.late = this.late.filter((m) => used.has(m.material) || (m.material.dispose(), m.shadow?.dispose(), false));
  }
  restyle(): void {
    this.age++;
  }
  dispose(): void {
    (this.lost = true), this.each((b) => b.dispose()), this.batches.clear();
    for (const m of [...this.materials.values(), ...this.late]) m.material.dispose(), m.shadow?.dispose();
    this.materials.clear(), (this.late = []);
  }
}

// ---- plots, nearest first ----
const keyOf = (px: number, pz: number): number => (px + 32768) * 65536 + pz + 32768;
/**
 * The plots of one layer round the eye. It asks for the nearest that is missing, what is in front before what is behind, and
 * never for more than a few at a time, so that a flyer is not kept waiting by country long passed. A plot that has changed
 * is seen as it was until it is there anew.
 */
export class Plots<T> {
  readonly at = new Map<number, { px: number; pz: number; made: T }>();
  private asked = new Map<number, boolean>();
  private missing: { px: number; pz: number }[] = [];
  private stale = new Set<number>();
  private came: { s: Strewn; key: number }[] = [];
  private px = NaN;
  private pz = NaN;
  private reach = -1;
  private lost = false;
  private eye = new THREE.Vector3();
  private stage: Stage;
  private layer: Layer;
  private make: (s: Strewn, was?: T) => T;
  private drop: (t: T) => void;
  private behind: number;
  private most: number;
  constructor(stage: Stage, layer: Layer, make: (s: Strewn, was?: T) => T, drop: (t: T) => void, behind: number, most = 6) {
    (this.stage = stage), (this.layer = layer), (this.make = make), (this.drop = drop), (this.behind = behind), (this.most = most);
  }
  /** `reach` metres round the eye are wanted. Gives whether any plot came or went. */
  update(f: Frame, reach: number): boolean {
    const e = eyeOf(f, this.eye), px = Math.floor(e.x / PLOT), pz = Math.floor(e.z / PLOT), [w, d] = aroundOf(this.stage.land);
    let changed = false;
    if (px !== this.px || pz !== this.pz || reach !== this.reach) {
      (this.px = px), (this.pz = pz), (this.reach = reach), (this.missing = []);
      const r = reach > 0 ? Math.ceil(reach / PLOT) + 1 : 0, i0 = Math.max(px - r, Math.floor(-w / PLOT)), i1 = Math.min(px + r, Math.ceil(w / PLOT) - 1), j0 = Math.max(pz - r, Math.floor(-d / PLOT)), j1 = Math.min(pz + r, Math.ceil(d / PLOT) - 1), out = reach + PLOT * 1.5;
      for (const [k, p] of this.at) if (reach <= 0 || off(p.px, p.pz, e.x, e.z) > out) this.at.delete(k), this.drop(p.made), (changed = true);
      if (reach > 0) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (off(i, j, e.x, e.z) <= reach + PLOT * 0.25 && !this.at.has(keyOf(i, j))) this.missing.push({ px: i, pz: j });
    }
    // (one at the least, or a slow machine would never have any)
    while (this.came.length) {
      const { s, key } = this.came.shift()!, was = this.at.get(key);
      this.asked.delete(key);
      if (off(s.px, s.pz, e.x, e.z) > reach + PLOT * 1.5) continue;
      this.at.set(key, { px: s.px, pz: s.pz, made: this.make(s, was?.made) }), (changed = true);
      if (was) this.drop(was.made);
      if (performance.now() >= f.until) break;
    }
    if (this.asked.size < this.most && (this.missing.length || this.stale.size)) this.next(f);
    return changed;
  }
  private next(f: Frame): void {
    // what changed under the eye goes before all else
    for (const k of this.stale) if (!this.asked.has(k)) this.ask(Math.floor(k / 65536) - 32768, (k % 65536) - 32768, -1), this.stale.delete(k);
    const e = this.eye, m = f.camera.matrixWorld.elements, wx = -m[8], wz = -m[10], long = Math.hypot(wx, wz) || 1;
    while (this.asked.size < this.most && this.missing.length) {
      let best = -1, least = Infinity;
      for (let i = 0; i < this.missing.length; i++) {
        const p = this.missing[i], d = off(p.px, p.pz, e.x, e.z), ahead = (((p.px + 0.5) * PLOT - e.x) * wx + ((p.pz + 0.5) * PLOT - e.z) * wz) / long, by = ahead < -PLOT * 0.75 ? d * 2.2 + 60 : d;
        if (by < least) (least = by), (best = i);
      }
      const p = this.missing[best];
      (this.missing[best] = this.missing[this.missing.length - 1]), this.missing.pop();
      const k = keyOf(p.px, p.pz);
      if (!this.at.has(k) && !this.asked.has(k)) this.ask(p.px, p.pz, least);
    }
  }
  private ask(px: number, pz: number, near: number): void {
    const key = keyOf(px, pz);
    this.asked.set(key, true);
    // (how much it is wanted goes with the eye)
    this.stage.make.ask('strew', { layer: this.layer, px, pz }, () => (this.lost ? Infinity : near < 0 ? near : off(px, pz, this.eye.x, this.eye.z) + this.behind)).then((s) => {
      if (this.lost) return;
      // (asked of the land as it was before a change: asked again)
      if (this.asked.get(key) === false) this.asked.delete(key), this.stale.add(key);
      else this.came.push({ s, key });
    }, () => void this.asked.delete(key));
  }
  /** The plot there, if it has come. */
  of(px: number, pz: number): T | undefined {
    return this.at.get(keyOf(px, pz))?.made;
  }
  /** The land changed in these boxes; a crown reaches over an edge by some metres. */
  change(dirty: readonly Rect[]): void {
    const hit = (px: number, pz: number): boolean => dirty.some((d) => meets(grown(d, 14), [px * PLOT, pz * PLOT, (px + 1) * PLOT, (pz + 1) * PLOT]));
    for (const [k, p] of this.at) if (hit(p.px, p.pz)) this.stale.add(k);
    for (const k of this.asked.keys()) if (hit(Math.floor(k / 65536) - 32768, (k % 65536) - 32768)) this.asked.set(k, false);
    this.came = this.came.filter(({ s, key }) => !hit(s.px, s.pz) || (this.asked.delete(key), this.stale.add(key), false));
  }
  get busy(): boolean {
    return this.asked.size > 0 || this.came.length > 0 || this.missing.length > 0 || this.stale.size > 0;
  }
  dispose(): void {
    (this.lost = true), this.at.forEach((p) => this.drop(p.made)), this.at.clear();
  }
}
/** How far a place is from the nearest corner or side of a plot, metres; 0 on it. */
export const off = (px: number, pz: number, x: number, z: number, size = PLOT): number => {
  const x0 = px * size - x, z0 = pz * size - z, dx = x0 > 0 ? x0 : -x0 > size ? -x0 - size : 0, dz = z0 > 0 ? z0 : -z0 > size ? -z0 - size : 0;
  return Math.sqrt(dx * dx + dz * dz);
};

// ---- one thing's own numbers ----
/** Writes the matrix of a thing into `a` from `o` on: turned about its upright, stretched by its scale and then leaned, as `Strewn` tells it. */
export function lay(a: Float32Array, o: number, x: number, y: number, z: number, turn: number, scale: number, lx: number, lz: number): void {
  const c = Math.cos(turn) * scale, s = Math.sin(turn) * scale;
  // (the turn that takes straight up to (lx, 1, lz) by the shortest way)
  const u = 1 / Math.sqrt(lx * lx + lz * lz + 1), ux = lx * u, uz = lz * u, k = 1 / (1 + u), xx = 1 - ux * ux * k, xz = -ux * uz * k, zz = 1 - uz * uz * k;
  (a[o] = xx * c - xz * s), (a[o + 1] = -ux * c + uz * s), (a[o + 2] = xz * c - zz * s), (a[o + 3] = 0);
  (a[o + 4] = ux * scale), (a[o + 5] = u * scale), (a[o + 6] = uz * scale), (a[o + 7] = 0);
  (a[o + 8] = xx * s + xz * c), (a[o + 9] = -ux * s - uz * c), (a[o + 10] = xz * s + zz * c), (a[o + 11] = 0);
  (a[o + 12] = x), (a[o + 13] = y), (a[o + 14] = z), (a[o + 15] = 1);
}
