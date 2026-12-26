// What stands and lies on the land: trees, bushes, rocks and loose stones by the plot, each at the level its distance asks for.
// A plot is read once; each time the eye has moved a little every thing near by is asked for its level and put into the batch
// of it, or handed to the pictures (`impostors.ts`) from where its shapes end. Grass and flowers are `grass.ts`.
import * as THREE from 'three';
import { meets, type Rect } from '../geom';
import { speciesOf, SPECIES } from '../flora';
import type { Land } from '../land';
import { landAt } from '../mesh/around';
import type { Layer, Model } from '../model';
import { ORES, ROCKS } from '../rocks';
import { PLOT, treesOver, type Standing, type Strewn } from '../scatter';
import { snowLies } from '../sky';
import { Batch, before, lay, off, Plots, Shelf, Sight, sortKey, sortOf, type Flavour, type Lod, type Sort } from './batches';
import { toGeometry } from './geometry';
import { grassView } from './grass';
import { materialOf, pictured, shadowOf, wooden } from './materials';
import { BAND, boleOf, CROWD_GLSL, FAINT, LOW, Pictures, SHAPE_SHADE_GLSL, TWIGS_GLSL, type Far } from './impostors';
import { STANDS_GLSL } from './shaders';
import { eyeOf, type Frame, type Piece, type Stage } from './types';

const LAYERS = ['trees', 'under', 'rocks', 'stones'] as const;
/** Seconds one level takes to give way to another, and how much farther than it came a thing must go before it changes back. */
const FADE = 0.4, BACK = 1.07;
/** No level: not seen as a shape. */
const NONE = 3;
const FELLED = 2;

/** A plot of a layer, made ready. */
interface Bed extends Far {
  sort: Sort[];
  n: number;
  m: Float32Array;
  /** Metres over its foot, and the radius of the ball that holds it. */
  high: Float32Array;
  round: Float32Array;
  /** What the shaders of its sort like to know of it: of a rock, how much moss is on it, of a tree, how closely others stand round it, of a bush, how much of the sky the trees over it shut out. */
  own: Float32Array;
  /** 1 until it is first seen: what is new comes in slowly where one looks, and what one only turned away from is there at once. FELLED: gone, though its plot has not been told yet. */
  fresh: Uint8Array;
  /** The level it is at, the one it was at before, and how far it has come from that to this. */
  level: Uint8Array;
  was: Uint8Array;
  come: Float32Array;
  /** How much of it stands out of the snow, and the snow that was reckoned with. */
  out: Float32Array | null;
  snow: string;
  /** Metres to which any of it is a shape. */
  last: number;
  low: number;
  top: number;
}

/** Moss on what lies in damp country: on what looks up, in patches. */
const MOSSY: Flavour = {
  key: 'rock',
  more(s) {
    s.fragmentShader = before(s.fragmentShader, '#include <emissivemap_fragment>', `
if (vState.z > 0.0) {
  float up = dot(normal, viewMatrix[1].xyz), spots = patch3(vSpot * 1.1) * 0.6 + patch3(vSpot * 4.3) * 0.4, moss = smoothstep(0.5, 0.72, up * 0.55 + spots * 0.62 + vState.z * 0.45 - 0.32) * min(1.0, vState.z * 1.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.052, 0.088, 0.018), vec3(0.13, 0.15, 0.035), patch3(vSpot * 2.1)) * (0.75 + 0.5 * spots), moss * 0.92); roughnessFactor = mix(roughnessFactor, 0.97, moss);
}`);
  },
};
const PLAIN: Flavour = {};
/** Every level in a colour of its own. */
const LEVEL = ['vec3(0.75, 0.06, 0.05)', 'vec3(0.8, 0.33, 0.03)', 'vec3(0.7, 0.62, 0.05)'].map((c, i): Flavour => ({ key: `level${i}`, more: (s) => void (s.fragmentShader = before(s.fragmentShader, '#include <lights_physical_fragment>', `diffuseColor.rgb = ${c};`)) }));
/** The least and the greatest level that throws shadows, by layer. A plant's is never that of its finest; a rock's is its own near by, or it would throw one on itself. What is small throws one near by alone. */
const CASTS: Record<(typeof LAYERS)[number], [number, number]> = { trees: [1, 2], under: [1, 2], rocks: [0, 2], stones: [0, 0] };

/** How damp the ground is at a place, 0 to 1. */
function dampOf(from: Land, x: number, z: number): number {
  const land = landAt(from, x, z);
  const i = Math.min(land.nx - 1, Math.max(0, Math.round((x + land.model.size[0] / 2) / land.cell))), j = Math.min(land.nz - 1, Math.max(0, Math.round((z + land.model.size[1] / 2) / land.cell))), k = j * land.nx + i;
  return land.damp[k] / 255;
}

/** Writes how much of the sky the trees over each bush of a plot shut out, as it is in the middle of its eight metres. */
function shadeOver(land: Land, s: Strewn, to: Float32Array): void {
  const n = 8, side = PLOT / n, x0 = s.px * PLOT, z0 = s.pz * PLOT, shut = new Float32Array(n * n).fill(-1), at = (v: number): number => Math.min(n - 1, Math.max(0, Math.floor(v / side)));
  for (let k = 0; k < s.count; k++) {
    const i = at(s.at[k * 3] - x0), j = at(s.at[k * 3 + 2] - z0), o = j * n + i;
    if (shut[o] < 0) shut[o] = ((x, z) => treesOver(landAt(land, x, z), x, z)[0])(x0 + (i + 0.5) * side, z0 + (j + 0.5) * side);
    to[k] = shut[o];
  }
}
/** Writes how closely trees stand round each of a plot, 0 to 1: how much of the ground there their crowns cover. What is over the edge of the plot is reckoned from how the woods are laid out, by as much as that comes to in the plot itself. */
function crowds(land: Land, s: Strewn, round: (i: number) => number, to: Float32Array): void {
  const n = 8, m = n + 2, side = PLOT / n, cover = new Float32Array(m * m), at = (v: number, from: number): number => Math.min(n, Math.max(1, Math.floor((v - from) / side) + 1)), cell = (i: number): number => at(s.at[i * 3 + 2], s.pz * PLOT) * m + at(s.at[i * 3], s.px * PLOT);
  const laid = (i: number, j: number): number => ((x, z) => treesOver(landAt(land, x, z), x, z)[0])(s.px * PLOT + (i - 0.5) * side, s.pz * PLOT + (j - 0.5) * side);
  for (let i = 0; i < s.count; i++) cover[cell(i)] += (Math.PI * round(i) ** 2) / (side * side);
  let is = 0, ought = 0;
  for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) (is += Math.min(1.5, cover[j * m + i])), (i + j) % 4 || (ought += laid(i, j) * 4);
  const by = ought > 0 ? Math.min(2, is / ought) : 0;
  if (by) for (let k = 0; k < m; k++) for (const [i, j] of [[k, 0], [k, m - 1], [0, k], [m - 1, k]]) cover[j * m + i] = laid(i, j) * by;
  for (let i = 0; i < s.count; i++) {
    const o = cell(i);
    let sum = 0;
    for (let j = -m; j <= m; j += m) for (let k = -1; k <= 1; k++) sum += Math.min(1.5, cover[o + j + k]);
    const u = Math.min(1, Math.max(0, (sum / 9 - 0.15) / 0.75));
    to[i] = u * u * (3 - 2 * u);
  }
}

type Gone = Model['gone'];
/** What of a list of things felled was not in the one before. A place may be in it twice: what was planted there again may be felled again. */
function newIn(was: Gone, is: Gone): Gone {
  const name = ({ layer, at }: Gone[number]): string => `${layer}/${at[0]}/${at[1]}`, had = new Map<string, number>();
  let k = 0;
  while (k < was.length && was[k] === is[k]) k++;
  for (const g of was.slice(k)) had.set(name(g), (had.get(name(g)) ?? 0) + 1);
  return is.slice(k).filter((g) => ((n) => !n || (had.set(name(g), n - 1), false))(had.get(name(g))));
}

const undone = (m: THREE.InstancedMesh): void => (m.geometry.dispose(), (m.material as THREE.Material).dispose(), m.customDepthMaterial?.dispose(), void m.dispose());
/** Which plant or rock: as `thingOf` tells of one that stands on the land, or no more of it than its `kind`. */
export type OneOf = Pick<Standing, 'kind'> & Partial<Standing>;
/**
 * A plant or a rock as an object of a game's own (`View.thing`). Its place is its foot; how it is turned, leaned and scaled is inside it, so a game may turn, throw and carry it as it likes. It takes another look when the view
 * does. To be disposed of when it is done with; what is left goes with the view.
 */
export class Thing extends THREE.Group {
  readonly of: OneOf;
  readonly lod: Lod;
  private gone: (t: Thing) => void;
  constructor(of: OneOf, lod: Lod, gone: (t: Thing) => void) {
    super();
    (this.of = of), (this.lod = lod), (this.gone = gone);
    this.name = of.id ?? of.kind;
    if (of.at) this.position.set(...of.at);
  }
  /** Puts on what it is drawn by, and lets go of what it was drawn by before. */
  wear(meshes: THREE.InstancedMesh[]): void {
    for (const m of [...this.children] as THREE.InstancedMesh[]) this.remove(m), undone(m);
    if (meshes.length) this.add(...meshes);
  }
  override dispose(): void {
    this.wear([]), this.gone(this), this.removeFromParent();
  }
}

export interface PlantsPiece extends Piece {
  /** One plant or rock by itself, once it is made. */
  thing(of: OneOf, lod: Lod): Promise<Thing>;
  /** Paints each thing by the level it is at, to see how they are laid out: red, orange, yellow, and blue what is a picture. */
  levels(on: boolean): void;
  /** How many things in the picture are shapes of each level, how many plants round the eye are pictures from where those end, tufts of grass, and plots held. */
  readonly count: { level: number[]; pictures: number; tufts: number; plots: number };
}
export function plantsView(stage: Stage): PlantsPiece {
  const object = new THREE.Group(), sight = new Sight(), sorts = new Map<string, Sort>(), floats = new Set(ROCKS.filter((r) => r.floats).map((r) => r.id));
  const shelf = new Shelf(stage, sight, object, (s, lod) => (shown ? LEVEL[lod] : s.layer === 'rocks' || s.layer === 'stones' ? (floats.has(s.kind) ? PLAIN : MOSSY) : s.layer === 'under' ? (lod === 2 && !speciesOf(s.kind).leaves[3] ? hazy : shaded) : lod > 0 ? wooded(s.kind) : tree), (s, lod) => ((c) => lod >= c[0] && lod <= c[1])(CASTS[s.layer as 'trees']));
  const pictures = new Pictures(stage, shelf), grass = grassView(stage), eye = new THREE.Vector3(), count = { level: [0, 0, 0], pictures: 0, tufts: 0, plots: 0 };
  object.add(pictures.object, grass.object);
  /**
   * Trees at the levels where bark and leaves are one: no autumn for the bole, less snow on what is bare, and dark towards the foot
   * past where shadows are drawn. The pictures have the same.
   */
  const wooded = (kind: string): Flavour => {
    const uBole = { value: boleOf(kind) };
    return {
      key: 'wood', own: kind,
      more(s) {
        outside(s), Object.assign(s.uniforms, { uFarCrowd: pictures.uniforms.uFarCrowd, uBole });
        s.vertexShader = before(before(s.vertexShader, 'void main() {', `${STANDS_GLSL}${CROWD_GLSL}\nvarying vec3 vBole;`), '#include <fog_vertex>', '{ float up = clamp((placeAt.y - footAt.y) / max(state.w, 0.1), 0.0, 1.0); vBole = vec3(up, length(transformed.xz), crowded(up, state.z, distance(footAt.xyz, STANDS))); }');
        s.fragmentShader = before(before(s.fragmentShader, 'void main() {', `uniform vec3 uBole; varying vec3 vBole;\n${TWIGS_GLSL}`), '#include <lights_physical_fragment>', 'diffuseColor.rgb *= vBole.z;');
        wooden(s, 'vBole.xy, uBole.xy');
        let f = s.fragmentShader;
        // (a haze of twigs, at the level where there are none: what was a leaf of it is there or not)
        if (f.includes('turnA')) f = before(f, '#include <alphatest_fragment>', `
#ifdef USE_ALPHATEST
if (uBole.z > 0.0 && !bole && dice3(floor(vSpot * 5.0)) < 0.5 * bareAt(vYear.x, vYear.y)) discard;
#endif`);
        if (f.includes('turnA')) f = before(f, '#include <emissivemap_fragment>', 'if (uBole.z > 0.0 && uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, bareAt(vYear.x, vYear.y));');
        s.fragmentShader = f;
      },
    };
  };
  /** Its own shadow is not looked for where it is that of a picture. */
  const outside = (s: THREE.WebGLProgramParametersWithUniforms): void => {
    const { uFarShade, uFarSun, uFarEye } = pictures.uniforms;
    Object.assign(s.uniforms, { uFarShade, uFarSun, uFarEye }), (s.vertexShader = before(before(s.vertexShader, 'void main() {', SHAPE_SHADE_GLSL.head), '#include <shadowmap_vertex>', SHAPE_SHADE_GLSL.main));
  };
  const tree: Flavour = { key: 'tree', more: outside };
  /** A bush under trees is dark where their shadows are not drawn. */
  const shaded: Flavour = {
    key: 'under',
    more(s) {
      outside(s), Object.assign(s.uniforms, { uFarCrowd: pictures.uniforms.uFarCrowd });
      s.vertexShader = before(before(s.vertexShader, 'void main() {', `${STANDS_GLSL}${CROWD_GLSL}\nvarying float vShaded;`), '#include <fog_vertex>', `vShaded = crowded(clamp((placeAt.y - footAt.y) / max(state.w, 0.1), 0.0, 1.0) * ${LOW}, state.z, distance(footAt.xyz, STANDS));`);
      // (its wood is everywhere in it, and told by its spot alone: white with blossom in spring, it had blue twigs)
      s.fragmentShader = before(before(s.fragmentShader, 'void main() {', 'varying float vShaded;'), '#include <lights_physical_fragment>', 'diffuseColor.rgb *= vShaded;');
      wooden(s, 'vec2(0.0), vec2(0.0, 1.0)');
    },
  };
  /** One that is bare in winter, at the level where a haze stands for its twigs: as thin as that of the trees, and with as little snow. */
  const hazy: Flavour = {
    key: 'hazy',
    more(s) {
      shaded.more!(s);
      const f = s.fragmentShader;
      if (f.includes('turnA')) s.fragmentShader = before(before(f, 'void main() {', TWIGS_GLSL), '#include <alphatest_fragment>', `
#ifdef USE_ALPHATEST
if (dice3(floor(vSpot * 5.0)) < 0.5 * bareAt(vYear.x, vYear.y)) discard;
#endif`), s.fragmentShader = before(s.fragmentShader, '#include <emissivemap_fragment>', 'if (uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, bareAt(vYear.x, vYear.y));');
    },
  };
  /** Plots of which anything may be a shape, for as long as the eye is within `CLOSE` metres of where they were looked for: most there are lie farther off and are pictures alone. */
  const near: { px: number; pz: number; made: Bed }[] = [], from = new THREE.Vector3(NaN), CLOSE = 12;
  const things = new Set<Thing>();
  let coming = 0, age = 0;
  /** Draws a thing in the look there is now. Gives whether that look is still the one there is. */
  const draw = async (t: Thing): Promise<boolean> => {
    const { of: { kind, variant = 0, stone = stage.land.model.kinds[0].stone, ore, tint = 0.5, turn = 0, scale = 1, lean = [0, 0], at }, lod } = t, rock = ROCKS.some((r) => r.id === kind), layer = rock ? 'rocks' : speciesOf(kind).layer, now = age, still = (): boolean => things.has(t) && now === age;
    coming++;
    try {
      const m = await (rock ? stage.make.ask('rock', { form: kind, variant, stone, ore, lod, look: stage.look }, 1) : stage.make.ask('plant', { species: kind, variant, lod, look: stage.look }, 1));
      if (!still()) return false;
      const { own: _, ...flavour } = rock ? (floats.has(kind) ? PLAIN : MOSSY) : layer === 'under' ? (lod === 2 && !speciesOf(kind).leaves[3] ? hazy : shaded) : layer !== 'trees' ? PLAIN : lod ? wooded(kind) : tree, size = sortOf(layer, kind, stone, stage.quality).size, place = new THREE.InstancedBufferAttribute(new Float32Array(16), 16), high = (size[variant] ?? size[0])[1] * scale;
      const state = new THREE.InstancedBufferAttribute(Float32Array.of(tint, 1, rock && at ? mossOn(at[0], at[2], tint) : 0, high), 4);
      lay(place.array as Float32Array, 0, 0, 0, 0, turn, scale, lean[0], lean[1]);
      const meshes = m.groups.flatMap((g) => Object.entries(g.parts).map(([name, b]) => {
        const sway = !!b.sway, paint = m.paints[name], mesh = new THREE.InstancedMesh(toGeometry(b), materialOf(paint, stage, { sway, many: true, ...flavour }), 1);
        (mesh.instanceMatrix = place), mesh.geometry.setAttribute('state', state), (mesh.customDepthMaterial = shadowOf(paint, stage, { sway, many: true })), (mesh.castShadow = mesh.receiveShadow = true);
        return mesh;
      }));
      await Promise.all(meshes.map((x) => pictured(x.material as THREE.Material)));
      still() ? t.wear(meshes) : meshes.forEach(undone);
      return still();
    } finally {
      coming--;
    }
  };
  let fading = false, stirred = true, shown = false, snow = '', tallest: Record<string, number> = {}, felled = stage.land.model.gone;

  const sortFor = (layer: Layer, kind: string, stone: string, ore = ''): Sort => {
    const key = sortKey(layer, kind, stone, ore);
    let s = sorts.get(key);
    if (!s) sorts.set(key, (s = sortOf(layer, kind, stone, stage.quality, ore)));
    return s;
  };
  /** Metres to which a layer's plots are wanted: as far as the tallest that can stand there is seen. */
  const reachOf = (layer: (typeof LAYERS)[number]): number => {
    const known = tallest[layer];
    if (known !== undefined) return known;
    const stand = stage.land.model.kinds.map((k) => k.stand), rock = layer === 'rocks' || layer === 'stones';
    const ids = new Set(stand.flatMap((s) => (layer === 'trees' ? s.trees : layer === 'under' ? s.under : layer === 'rocks' ? s.rocks.of : s.stones.of).map(([id]) => id)));
    // (a hedge or a wall is no country's own, nor what somebody puts there)
    if (layer === 'under') ids.add('hedgebush').add('reeds');
    if (layer === 'stones') ids.add('drystone');
    const most = [...ids].filter((id) => (rock ? ROCKS : SPECIES).some((x) => x.id === id)).map((id) => sortFor(layer, id, rock ? stage.land.model.kinds[0].stone : '').ranges.far);
    return (tallest[layer] = Math.max(layer === 'trees' ? stage.quality.far : stage.quality.plants[1], ...most));
  };

  const mossOn = (x: number, z: number, tint: number): number => Math.max(0, Math.min(1, (stage.land.model.climate.rain - 0.35) * 1.5 + (dampOf(stage.land, x, z) - 0.45) * 0.8 + (tint - 0.5) * 0.5));
  const lastOf = (b: Bed): number => b.sort.reduce((m, s) => Math.max(m, s.ranges.near[2]), 0);
  const make = (s: Strewn, old?: Bed): Bed => {
    const n = s.count, rock = s.layer === 'rocks' || s.layer === 'stones', own = new Float32Array(n), b: Bed = {
      strewn: s, n, sorts: [], sort: [], born: new Float32Array(n), m: new Float32Array(n * 16), high: new Float32Array(n), round: new Float32Array(n), own, crowd: own, fresh: new Uint8Array(n).fill(1), level: new Uint8Array(n).fill(NONE), was: new Uint8Array(n).fill(NONE), come: new Float32Array(n).fill(1), out: null, snow: '', last: 0, low: Infinity, top: -Infinity,
    };
    const of = rock ? [] : s.kinds.map((k) => sortFor(s.layer, k, '')), stood = new Map<number, number>(), born = pictures.clock;
    if (old) for (let i = 0; i < old.n; i++) stood.set(old.strewn.number[i], i);
    b.sorts = of.map((x) => (x.ranges.pictured ? x : null));
    for (let i = 0; i < n; i++) {
      const x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2], sort = rock ? sortFor(s.layer, s.kinds[s.kind[i]], s.stones![s.stone![i]], s.ore?.[i] ? ORES[s.ore[i] - 1].id : '') : of[s.kind[i]], size = sort.size[s.variant[i]] ?? sort.size[0], k = s.scale[i];
      b.sort.push(sort), lay(b.m, i * 16, x, y, z, s.turn[i], k, s.lean[i * 2], s.lean[i * 2 + 1]);
      (b.high[i] = size[1] * k), (b.round[i] = (Math.hypot(size[0], size[1], size[2]) / 2) * k * 1.1), (b.low = Math.min(b.low, y)), (b.top = Math.max(b.top, y + b.high[i]));
      if (rock) b.own[i] = mossOn(x, z, s.tint[i]);
      // what stood here before goes on as it was; what is new comes in
      const j = stood.get(s.number[i]);
      if (j !== undefined && old!.sort[j] === sort && old!.fresh[j] !== FELLED) (b.level[i] = old!.level[j]), (b.was[i] = old!.was[j]), (b.come[i] = old!.come[j]), (b.born[i] = old!.born[j]), (b.fresh[i] = old!.fresh[j]);
      else b.born[i] = born;
    }
    if (s.layer === 'under') shadeOver(stage.land, s, b.own);
    if (s.layer === 'trees') crowds(stage.land, s, (i) => (b.sort[i].size[s.variant[i]] ?? b.sort[i].size[0])[0] * 0.5 * s.scale[i], b.own);
    b.last = lastOf(b), pictures.add(b);
    return b;
  };
  const drop = (b: Bed): void => pictures.drop(b);
  const plots = LAYERS.map((layer) => new Plots<Bed>(stage, layer, make, drop, layer === 'trees' ? 20 : 45, layer === 'trees' ? 8 : 5));

  /** How much of each thing stands out of what snow there is. */
  const bury = (b: Bed, f: Frame, key: string): void => {
    b.snow = key;
    if (f.now.lying.snow <= 0.02) return void (b.out = null);
    b.out ??= new Float32Array(b.n);
    for (let i = 0; i < b.n; i++) b.out[i] = b.high[i] > 2 ? 1 : 1 - snowLies(landAt(stage.land, b.strewn.at[i * 3], b.strewn.at[i * 3 + 2]), b.strewn.at[i * 3], b.strewn.at[i * 3 + 2], b.strewn.at[i * 3 + 1], 1, f.now) / b.high[i];
  };
  const one = new Float32Array([1, 1, 1]), stretch = new Float32Array(3);
  /** `first`: of a shadow, whether it goes into the nearer of the sun's maps. */
  const put = (to: Batch['picture'], first: boolean, sort: Sort, lod: Lod, b: Bed, i: number, there: number): void => {
    const v = b.strewn.variant[i], shown = v % sort.variants[lod], out = b.out ? b.out[i] : 1;
    let k = one;
    if (shown !== v || out < 1) {
      const a = sort.size[v] ?? sort.size[0], c = sort.size[shown];
      (k = stretch), (k[0] = a[0] / c[0]), (k[1] = (a[1] / c[1]) * out), (k[2] = a[2] / c[2]);
    }
    to.put(first, b.m, i * 16, k, 0, b.strewn.tint[i], there, b.own[i], b.high[i]);
  };
  /** Puts a thing among those that throw a shadow. */
  const shade = (s: Sort, b: Bed, i: number, d: number, at: number): void => {
    const v = b.strewn.variant[i];
    if (s.layer === 'trees' || s.layer === 'under') {
      const lod = d < s.ranges.near[1] ? 1 : 2, batch = shelf.batch(s, lod, v, d) ?? shelf.batch(s, 2, v, d), t = s.ranges.pictured ? (d / sight.shaped - 1 + FAINT) / FAINT : 0;
      if (batch) put(batch.shade, true, s, lod, b, i, t > 0 ? 1 - t * t * (3 - 2 * t) : 1);
      return;
    }
    const lod = (at < NONE ? at : d < s.ranges.near[0] ? 0 : d < s.ranges.near[1] ? 1 : 2) as Lod, batch = shelf.batch(s, lod, v, d), coarse = s.layer === 'stones' ? null : shelf.batch(s, 2, v, d + 40), near = d - b.round[i] < sight.split * 1.3;
    if (batch && near) put(batch.shade, true, s, lod, b, i, 1);
    if (coarse && (batch !== coarse || !near)) put(coarse.shade, false, s, 2, b, i, 1);
  };
  /** The nearest level that can be drawn to the one that is wanted, and what is wanted asked for. */
  const levelFor = (sort: Sort, want: Lod, v: number, far: number): number => {
    // (the coarse is quick to make and is asked for first, so that a thing is there at once and grows its twigs after)
    if (shelf.batch(sort, want, v, want === 2 ? far * 0.3 : far + 15 * (2 - want))) return want;
    for (let l = 2; l >= 0; l--) if (l !== want && (l > want || sort.ranges.near[l] > 0) && shelf.batch(sort, l as Lod, v, far * 0.3)) return l;
    return NONE;
  };
  const place = (b: Bed, dt: number): void => {
    const { x: ex, y: ey, z: ez } = sight.eye, { at, variant, layer } = b.strewn, dark = !sight.dark ? 0 : layer === 'rocks' ? sight.dark : layer === 'stones' ? 12 : sight.shaped;
    for (let i = 0; i < b.n; i++) {
      if (b.fresh[i] === FELLED) continue;
      const s = b.sort[i], { near, pictured } = s.ranges, x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2], h = b.high[i], over = ey - y, dy = over < 0 ? over : Math.max(0, over - h), d2 = (x - ex) * (x - ex) + (z - ez) * (z - ez) + dy * dy, last = near[2];
      if (d2 >= last * last || (b.out && b.out[i] < 0.08)) {
        (b.level[i] = NONE), (b.come[i] = 1), (b.fresh[i] = 0);
        continue;
      }
      const d = Math.sqrt(d2), had = b.level[i], cy = y + h * 0.5, seen = sight.sees(x, cy, z, b.round[i], d), casts = d < dark && (b.out ? b.out[i] > 0.5 : true) && (seen || sight.casts(x, cy, z, b.round[i], h, d));
      if (!seen) {
        // (nobody sees it change: it will be settled when one looks)
        (b.level[i] = NONE), (b.come[i] = 1), (b.fresh[i] = 0);
        if (casts) shade(s, b, i, d, NONE);
        continue;
      }
      if (b.come[i] < 1) (b.come[i] = Math.min(1, b.come[i] + dt / FADE)) < 1 && (fading = true);
      else {
        // (what goes to and fro about a border does not change each time. Where all is of one size only the lens moves it, and that all at once)
        const by = sight.even || d;
        let want: number = by < near[0] ? 0 : by < near[1] ? 1 : 2;
        if (had < want && had !== NONE && d < near[had] * BACK && !sight.even) want = had;
        const to = want === had ? had : levelFor(s, want as Lod, variant[i], d);
        // what was not in the picture is there at once, and what could not be drawn yet comes in when it can
        if (to !== had && to !== NONE) (b.was[i] = had), (b.level[i] = to), (b.come[i] = had === NONE && !b.fresh[i] ? 1 : 0), (b.fresh[i] = 0), b.come[i] || (fading = true);
        else if (to === NONE) b.fresh[i] = 1;
      }
      const level = b.level[i];
      if (level === NONE) continue;
      if (casts) shade(s, b, i, d, level);
      // towards its last reach level 2 thins out, and the picture, where there is one, comes in by as much
      const from = pictured ? last * (1 - BAND) : last * 0.8, t = level === 2 && d > from ? (d - from) / (last - from) : 0, whole = 1 - t * t * (3 - 2 * t), come = b.come[i];
      const batch = shelf.batch(s, level as Lod, variant[i], d);
      if (batch) put(batch.picture, true, s, level as Lod, b, i, whole * (come < 1 ? Math.max(come, 0.01) : 1)), count.level[level]++;
      if (come < 1 && b.was[i] !== NONE) {
        const old = shelf.batch(s, b.was[i] as Lod, variant[i], d);
        if (old) put(old.picture, true, s, b.was[i] as Lod, b, i, -(1 - come) * whole);
      }
    }
  };
  return {
    object, count,
    levels(on) {
      (shown = on), shelf.restyle(), pictures.levels(on), (stirred = true);
    },
    async thing(of, lod) {
      const t = new Thing(of, lod, (x) => void things.delete(x));
      things.add(t);
      // (of another look by the time it came: once more, in that)
      try {
        while (!(await draw(t))) if (!things.has(t)) break;
      } catch (e) {
        things.delete(t);
        throw e;
      }
      return t;
    },
    busy: () => fading || stirred || coming > 0 || plots.some((p) => p.busy) || shelf.coming > 0 || pictures.busy || grass.busy(),
    update(f) {
      const dt = Math.min(0.1, Math.max(f.dt, 0.008)), e = eyeOf(f, eye), q = stage.quality, key = `${f.now.lying.snow.toFixed(2)}/${f.now.lying.line.toFixed(0)}`;
      let other = !(from.distanceToSquared(e) < CLOSE * CLOSE);
      LAYERS.forEach((layer, i) => void (plots[i].update(f, reachOf(layer)) && (stirred = other = true)));
      if (other) {
        from.copy(e), (near.length = 0);
        for (const p of plots) for (const x of p.at.values()) if (x.made.n && off(x.px, x.pz, e.x, e.z) <= x.made.last + CLOSE) near.push(x);
      }
      if (shelf.changed || key !== snow) (shelf.changed = false), (snow = key), (stirred = true);
      const anyhow = stirred || fading;
      if (sight.look(f.camera, stage.air.uniforms.uSunTo.value, q.shadow ? q.shade : 0, anyhow, f.eye)) {
        (stirred = fading = false), count.level.fill(0), shelf.each((b) => b.begin());
        for (const { px, pz, made: b } of near) {
          if (off(px, pz, e.x, e.z) > b.last || e.y - b.top > b.last) continue;
          if (b.snow !== key) bury(b, f, key);
          place(b, dt);
        }
        shelf.each((b) => b.end()), shelf.tidy();
      }
      shelf.season(f.now.lying.year), pictures.update(f, dt, sight), grass.update(f), (count.pictures = pictures.count), (count.tufts = grass.count.tufts), (count.plots = plots.reduce((s, p) => s + p.at.size, 0));
    },
    before(f) {
      pictures.before(f);
    },
    restyle() {
      const old = [...sorts.values()];
      sorts.clear(), (tallest = {}), (stirred = true), from.set(NaN, 0, 0);
      // the sorts are other objects now: what stands is told so, and stays where it was
      const now = new Map(old.map((s) => [s, sortFor(s.layer, s.kind, s.stone, s.ore)]));
      shelf.restyle();
      for (const p of plots) for (const { made: b } of p.at.values()) {
        (b.sort = b.sort.map((s) => now.get(s)!)), pictures.drop(b);
        (b.sorts = b.sorts.length ? b.strewn.kinds.map((k) => ((x) => (x.ranges.pictured ? x : null))(sortFor(b.strewn.layer, k, ''))) : []), (b.last = lastOf(b)), pictures.add(b);
      }
      pictures.restyle((k) => sorts.get(k)), grass.restyle(), age++;
      for (const t of things) if (t.children.length) draw(t).catch(console.error);
    },
    changed(dirty: Rect[]) {
      // (what was felled is not waited for: its plot is asked for anew, and it is gone before that comes. Each place takes one thing, the nearest within half a metre, as in `strew`; and those of before have taken theirs: what stands there now was put there since)
      for (const { layer, at: [x, z] } of newIn(felled, (felled = stage.land.model.gone))) {
        const b = dirty.some((d) => meets(d, [x, z, x, z])) && plots[LAYERS.indexOf(layer as 'trees')]?.of(Math.floor(x / PLOT), Math.floor(z / PLOT));
        if (!b) continue;
        let best = -1, far = 0.25;
        for (let i = 0; i < b.n; i++) {
          const d = (b.strewn.at[i * 3] - x) ** 2 + (b.strewn.at[i * 3 + 2] - z) ** 2;
          if (b.fresh[i] !== FELLED && (d < far || (d === far && best < 0))) (best = i), (far = d);
        }
        if (best >= 0) (b.fresh[best] = FELLED), (b.born[best] = 1e9), pictures.again(b), (stirred = true);
      }
      plots.forEach((p) => p.change(dirty)), grass.changed(dirty);
    },
    dispose() {
      plots.forEach((p) => p.dispose()), pictures.dispose(), shelf.dispose(), grass.dispose(), [...things].forEach((t) => t.dispose());
    },
  };
}
