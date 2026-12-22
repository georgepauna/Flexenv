// What stands and lies on the land: trees, bushes, rocks and loose stones by the plot, each at the level its distance asks for.
// A plot is read once; each time the eye has moved a little every thing near by is asked for its level and put into the batch
// of it, or handed to the pictures (`impostors.ts`) from where its shapes end. Grass and flowers are `grass.ts`.
import * as THREE from 'three';
import { meets, type Rect } from '../geom';
import { SPECIES } from '../flora';
import type { Land } from '../land';
import type { Layer } from '../model';
import { ROCKS } from '../rocks';
import { PLOT, type Strewn } from '../scatter';
import { snowLies } from '../sky';
import { Batch, before, lay, off, Plots, Shelf, Sight, sortOf, type Flavour, type Lod, type Sort } from './batches';
import { grassView } from './grass';
import { BAND, BOLE_GLSL, boleOf, CROWD_GLSL, Pictures, TWIGS_GLSL, type Far } from './impostors';
import type { Frame, Piece, Stage } from './types';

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
  /** What the shaders of its sort like to know of it: of a rock, how much moss is on it, of a tree, how closely others stand round it. */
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
/** Levels that throw shadows, by layer. What is small throws one near by alone. */
const CASTS: Record<(typeof LAYERS)[number], number> = { trees: 2, under: 1, rocks: 2, stones: 0 };

/** The rock of the country a place is in, and how damp it is there, 0 to 1. */
function groundOf(land: Land, x: number, z: number): { stone: string; damp: number } {
  const i = Math.min(land.nx - 1, Math.max(0, Math.round((x + land.model.size[0] / 2) / land.cell))), j = Math.min(land.nz - 1, Math.max(0, Math.round((z + land.model.size[1] / 2) / land.cell))), k = j * land.nx + i;
  return { stone: land.model.kinds[land.kind[k]].stone, damp: land.damp[k] / 255 };
}

/** Writes how closely trees stand round each of a plot, 0 to 1: how much of the ground there their crowns cover. (What stands over the edge is not known: it is taken to go on as it is.) */
function crowds(s: Strewn, round: (i: number) => number, to: Float32Array): void {
  const n = 8, side = PLOT / n, cover = new Float32Array(n * n), at = (v: number, from: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - from) / side)));
  for (let i = 0; i < s.count; i++) cover[at(s.at[i * 3 + 2], s.pz * PLOT) * n + at(s.at[i * 3], s.px * PLOT)] += (Math.PI * round(i) ** 2) / (side * side);
  for (let i = 0; i < s.count; i++) {
    const x = at(s.at[i * 3], s.px * PLOT), z = at(s.at[i * 3 + 2], s.pz * PLOT);
    let sum = 0, all = 0;
    for (let j = Math.max(0, z - 1); j <= Math.min(n - 1, z + 1); j++) for (let k = Math.max(0, x - 1); k <= Math.min(n - 1, x + 1); k++) (sum += Math.min(1.5, cover[j * n + k])), all++;
    const u = Math.min(1, Math.max(0, (sum / all - 0.15) / 0.75));
    to[i] = u * u * (3 - 2 * u);
  }
}

export interface PlantsPiece extends Piece {
  /** Paints each thing by the level it is at, to see how they are laid out: red, orange, yellow, and blue what is a picture. */
  levels(on: boolean): void;
  /** How many things in the picture are shapes of each level, how many plants round the eye are pictures from where those end, tufts of grass, and plots held. */
  readonly count: { level: number[]; pictures: number; tufts: number; plots: number };
}
export function plantsView(stage: Stage): PlantsPiece {
  const object = new THREE.Group(), sight = new Sight(), sorts = new Map<string, Sort>(), floats = new Set(ROCKS.filter((r) => r.floats).map((r) => r.id));
  const shelf = new Shelf(stage, sight, object, (s, lod) => (shown ? LEVEL[lod] : s.layer === 'rocks' || s.layer === 'stones' ? (floats.has(s.kind) ? PLAIN : MOSSY) : s.layer === 'trees' && lod > 0 ? wooded(s.kind) : PLAIN), (s, lod) => lod <= CASTS[s.layer as 'trees']);
  const pictures = new Pictures(stage, shelf), grass = grassView(stage), count = { level: [0, 0, 0], pictures: 0, tufts: 0, plots: 0 };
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
        Object.assign(s.uniforms, { uFarCrowd: pictures.uniforms.uFarCrowd, uBole });
        s.vertexShader = before(before(s.vertexShader, 'void main() {', `${CROWD_GLSL}\nvarying vec3 vBole;`), '#include <fog_vertex>', '{ float up = clamp((placeAt.y - footAt.y) / max(state.w, 0.1), 0.0, 1.0); vBole = vec3(up, length(transformed.xz), crowded(up, state.z, distance(footAt.xyz, cameraPosition))); }');
        let f = before(before(s.fragmentShader, 'void main() {', `uniform vec3 uBole; varying vec3 vBole;\n${BOLE_GLSL}${TWIGS_GLSL}`), '#include <lights_physical_fragment>', 'diffuseColor.rgb *= vBole.z;');
        // (only what turns with the year has these; what is cut out by a picture has bark on it at one spot, a map alone is only the grain of a leaf)
        if (f.includes('turnA')) f = before(before(f, '#include <alphatest_fragment>', `
#ifdef USE_ALPHATEST
if (isBole(vBole.xy, uBole.xy, vMapUv)) turnA.rgb = turnB.rgb = diffuse;
#else
if (isBole(vBole.xy, uBole.xy, vec2(-1.0))) turnA.rgb = turnB.rgb = diffuse;
#endif`), '#include <emissivemap_fragment>', 'if (uBole.z > 0.0 && uSnow.x > 0.0) ownSnow = onTwigs(normal, vPlace, vSpot, bareAt(vYear.x, vYear.y));');
        s.fragmentShader = f;
      },
    };
  };
  let fading = false, stirred = true, shown = false, snow = '', tallest: Record<string, number> = {};

  const sortFor = (layer: Layer, kind: string, stone: string): Sort => {
    const key = `${layer}/${kind}/${stone}`;
    let s = sorts.get(key);
    if (!s) sorts.set(key, (s = sortOf(layer, kind, stone, stage.quality)));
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
    if (layer === 'stones') ids.add(ROCKS.some((r) => r.id === 'rubble') ? 'rubble' : 'cobble');
    const most = [...ids].filter((id) => (rock ? ROCKS : SPECIES).some((x) => x.id === id)).map((id) => sortFor(layer, id, rock ? stage.land.model.kinds[0].stone : '').ranges.far);
    return (tallest[layer] = Math.max(layer === 'trees' ? stage.quality.far : stage.quality.plants[1], ...most));
  };

  const lastOf = (b: Bed): number => b.sort.reduce((m, s) => Math.max(m, s.ranges.near[2]), 0);
  const make = (s: Strewn, old?: Bed): Bed => {
    const n = s.count, rock = s.layer === 'rocks' || s.layer === 'stones', own = new Float32Array(n), b: Bed = {
      strewn: s, n, sorts: [], sort: [], born: new Float32Array(n), m: new Float32Array(n * 16), high: new Float32Array(n), round: new Float32Array(n), own, crowd: own, fresh: new Uint8Array(n).fill(1), level: new Uint8Array(n).fill(NONE), was: new Uint8Array(n).fill(NONE), come: new Float32Array(n).fill(1), out: null, snow: '', last: 0, low: Infinity, top: -Infinity,
    };
    const { rain } = stage.land.model.climate, stood = new Map<number, number>(), born = pictures.clock;
    if (old) for (let i = 0; i < old.n; i++) stood.set(old.strewn.number[i], i);
    if (!rock) b.sorts = s.kinds.map((k) => ((x) => (x.ranges.pictured ? x : null))(sortFor(s.layer, k, '')));
    for (let i = 0; i < n; i++) {
      const x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2], under = rock ? groundOf(stage.land, x, z) : null, sort = sortFor(s.layer, s.kinds[s.kind[i]], under?.stone ?? ''), size = sort.size[s.variant[i]] ?? sort.size[0], k = s.scale[i];
      b.sort.push(sort), lay(b.m, i * 16, x, y, z, s.turn[i], k, s.lean[i * 2], s.lean[i * 2 + 1]);
      (b.high[i] = size[1] * k), (b.round[i] = (Math.hypot(size[0], size[1], size[2]) / 2) * k * 1.1), (b.low = Math.min(b.low, y)), (b.top = Math.max(b.top, y + b.high[i]));
      if (under) b.own[i] = Math.max(0, Math.min(1, (rain - 0.35) * 1.5 + (under.damp - 0.45) * 0.8 + (s.tint[i] - 0.5) * 0.5));
      // what stood here before goes on as it was; what is new comes in
      const j = stood.get(s.number[i]);
      if (j !== undefined && old!.sort[j] === sort && old!.fresh[j] !== FELLED) (b.level[i] = old!.level[j]), (b.was[i] = old!.was[j]), (b.come[i] = old!.come[j]), (b.born[i] = old!.born[j]), (b.fresh[i] = old!.fresh[j]);
      else b.born[i] = born;
    }
    if (s.layer === 'trees') crowds(s, (i) => (b.sort[i].size[s.variant[i]] ?? b.sort[i].size[0])[0] * 0.5 * s.scale[i], b.own);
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
    for (let i = 0; i < b.n; i++) b.out[i] = b.high[i] > 2 ? 1 : 1 - snowLies(stage.land, b.strewn.at[i * 3], b.strewn.at[i * 3 + 2], b.strewn.at[i * 3 + 1], 1, f.now) / b.high[i];
  };
  const one = new Float32Array([1, 1, 1]), stretch = new Float32Array(3);
  const put = (batch: Batch, sort: Sort, lod: Lod, seen: boolean, b: Bed, i: number, there: number): void => {
    const v = b.strewn.variant[i], shown = v % sort.variants[lod], out = b.out ? b.out[i] : 1;
    let k = one;
    if (shown !== v || out < 1) {
      const a = sort.size[v] ?? sort.size[0], c = sort.size[shown];
      (k = stretch), (k[0] = a[0] / c[0]), (k[1] = (a[1] / c[1]) * out), (k[2] = a[2] / c[2]);
    }
    batch.put(seen, b.m, i * 16, k, 0, b.strewn.tint[i], there, b.own[i], b.high[i]);
    if (seen) count.level[lod]++;
  };
  /** The nearest level that can be drawn to the one that is wanted, and what is wanted asked for. */
  const levelFor = (sort: Sort, want: Lod, v: number, far: number): number => {
    // (the coarse is quick to make and is asked for first, so that a thing is there at once and grows its twigs after)
    if (shelf.batch(sort, want, v, want === 2 ? far * 0.3 : far + 15 * (2 - want))) return want;
    for (let l = 2; l >= 0; l--) if (l !== want && (l > want || sort.ranges.near[l] > 0) && shelf.batch(sort, l as Lod, v, far * 0.3)) return l;
    return NONE;
  };
  const place = (b: Bed, dt: number): void => {
    const { x: ex, y: ey, z: ez } = sight.eye, { at, variant } = b.strewn;
    for (let i = 0; i < b.n; i++) {
      if (b.fresh[i] === FELLED) continue;
      const s = b.sort[i], { near, far, pictured } = s.ranges, x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2], h = b.high[i], over = ey - y, dy = over < 0 ? over : Math.max(0, over - h), d2 = (x - ex) * (x - ex) + (z - ez) * (z - ez) + dy * dy, last = near[2];
      if (d2 >= last * last || (b.out && b.out[i] < 0.08)) {
        (b.level[i] = NONE), (b.come[i] = 1), (b.fresh[i] = 0);
        continue;
      }
      const d = Math.sqrt(d2), had = b.level[i], cy = y + h * 0.5, seen = sight.sees(x, cy, z, b.round[i], d);
      if (!seen && !sight.casts(x, cy, z, b.round[i], h, d)) {
        // (nobody sees it change: it will be settled when one looks)
        (b.level[i] = NONE), (b.come[i] = 1), (b.fresh[i] = 0);
        continue;
      }
      if (b.come[i] < 1) (b.come[i] = Math.min(1, b.come[i] + dt / FADE)) < 1 && (fading = true);
      else {
        let want: number = d < near[0] ? 0 : d < near[1] ? 1 : 2;
        if (had < want && had !== NONE && d < near[had] * BACK) want = had;
        const to = want === had ? had : levelFor(s, want as Lod, variant[i], d);
        // what was not in the picture is there at once, and what could not be drawn yet comes in when it can
        if (to !== had && to !== NONE) (b.was[i] = had), (b.level[i] = to), (b.come[i] = had === NONE && !b.fresh[i] ? 1 : 0), (b.fresh[i] = 0), b.come[i] || (fading = true);
        else if (to === NONE) b.fresh[i] = 1;
      }
      const level = b.level[i];
      if (level === NONE) continue;
      // towards its last reach level 2 thins out, and the picture, where there is one, comes in by as much
      const from = pictured ? last * (1 - BAND) : last * 0.8, t = level === 2 && d > from ? (d - from) / (last - from) : 0, whole = 1 - t * t * (3 - 2 * t), come = b.come[i];
      const batch = shelf.batch(s, level as Lod, variant[i], d);
      if (batch) put(batch, s, level as Lod, seen, b, i, whole * (come < 1 ? Math.max(come, 0.01) : 1));
      if (come < 1 && b.was[i] !== NONE) {
        const old = shelf.batch(s, b.was[i] as Lod, variant[i], d);
        if (old) put(old, s, b.was[i] as Lod, seen, b, i, -(1 - come) * whole);
      }
    }
  };
  return {
    object, count,
    levels(on) {
      (shown = on), shelf.restyle(), pictures.levels(on), (stirred = true);
    },
    busy: () => fading || stirred || plots.some((p) => p.busy) || shelf.coming > 0 || pictures.busy || grass.busy(),
    update(f) {
      const dt = Math.min(0.1, Math.max(f.dt, 0.008)), e = f.camera.position, q = stage.quality, key = `${f.now.lying.snow.toFixed(2)}/${f.now.lying.line.toFixed(0)}`;
      LAYERS.forEach((layer, i) => void (plots[i].update(f, reachOf(layer)) && (stirred = true)));
      if (shelf.changed || key !== snow) (shelf.changed = false), (snow = key), (stirred = true);
      const anyhow = stirred || fading;
      if (sight.look(f.camera, stage.air.uniforms.uSunTo.value, q.shadow ? q.shade : 0, anyhow)) {
        (stirred = fading = false), count.level.fill(0), shelf.each((b) => b.begin());
        LAYERS.forEach((_, i) => {
          for (const { px, pz, made: b } of plots[i].at.values()) {
            if (!b.n || off(px, pz, e.x, e.z) > b.last || e.y - b.top > b.last) continue;
            if (b.snow !== key) bury(b, f, key);
            place(b, dt);
          }
        });
        shelf.each((b) => b.end()), shelf.tidy();
      }
      pictures.update(f, dt), grass.update(f), (count.pictures = pictures.count), (count.tufts = grass.count.tufts), (count.plots = plots.reduce((s, p) => s + p.at.size, 0));
    },
    before(f) {
      pictures.before(f);
    },
    restyle() {
      const old = [...sorts.values()];
      sorts.clear(), (tallest = {}), (stirred = true);
      // the sorts are other objects now: what stands is told so, and stays where it was
      const now = new Map(old.map((s) => [s, sortFor(s.layer, s.kind, s.stone)]));
      shelf.restyle();
      for (const p of plots) for (const { made: b } of p.at.values()) {
        (b.sort = b.sort.map((s) => now.get(s)!)), pictures.drop(b);
        (b.sorts = b.sorts.length ? b.strewn.kinds.map((k) => ((x) => (x.ranges.pictured ? x : null))(sortFor(b.strewn.layer, k, ''))) : []), (b.last = lastOf(b)), pictures.add(b);
      }
      pictures.restyle((k) => sorts.get(k)), grass.restyle();
    },
    changed(dirty: Rect[]) {
      // (what was felled is not waited for: its plot is asked for anew, and it is gone before that comes)
      for (const { layer, at: [x, z] } of stage.land.model.gone) {
        const of = plots[LAYERS.indexOf(layer as 'trees')];
        if (of && dirty.some((d) => meets(d, [x, z, x, z]))) for (const { px, pz, made: b } of of.at.values()) if (off(px, pz, x, z) < 1) for (let i = 0; i < b.n; i++) {
          const dx = b.strewn.at[i * 3] - x, dz = b.strewn.at[i * 3 + 2] - z;
          if (dx * dx + dz * dz <= 0.25) (b.fresh[i] = FELLED), (b.born[i] = 1e9), pictures.again(b), (stirred = true);
        }
      }
      plots.forEach((p) => p.change(dirty)), grass.changed(dirty);
    },
    dispose() {
      plots.forEach((p) => p.dispose()), pictures.dispose(), shelf.dispose(), grass.dispose();
    },
  };
}
