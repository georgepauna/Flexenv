// The ground: tiles round the eye and the country past the place's edge, each at the level its distance asks for. One material
// draws them all; what is a tile's own hangs on its geometry. A level slides into the next before that takes its place, so
// none is seen to change, and what is drawn stays until what replaces it is made.
import * as THREE from 'three';
import { meets, type Rect } from '../geom';
import { speciesOf } from '../flora';
import { LATTICE, stepOf, type Land, type Tile } from '../land';
import type { Mesh, Paint } from '../mesh/types';
import { countryTiles } from '../mesh/country';
import { aroundOf, tileRect, tilesFor, topLevel } from '../mesh/ground';
import type { GroundTile } from '../mesh/tile';
import type { Now } from '../sky';
import { SURFACE_AT, surfaceInfo } from '../surface';
import { dress } from './air';
import { DRAWN } from './batches';
import { toGeometry } from './geometry';
import { BARE, groundMore, groundShape, noises, type GroundLook, type GroundUniforms } from './groundshader';
import { materialOf } from './materials';
import { makeSurfaces, seasonOf, whole } from './surfaces';
import { eyeOf, type Frame, type Piece, type Stage } from './types';

/** Metres across a facet, where a look has them. */
const FACET = 4;
/** How far past the edge the country goes on, metres: at least so many, or so many times the place. */
const PAST = 9000, TIMES = 3;

interface Made {
  key: string;
  tile: Tile;
  country: boolean;
  /** Null where there is nothing to see (deep under the sea). */
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry> | null;
  walls: THREE.Mesh[];
  wood: boolean;
  /** Made of a land, or for a look, that is another now. */
  stale: boolean;
  /** The frame it was last wanted in. */
  used: number;
  slot: number;
  /** How steep the steepest of it is, as metres a metre: only what is steeper than the sun is high throws a shade. */
  steep: number;
}
interface Want {
  key: string;
  tile: Tile;
  country: boolean;
  wood: boolean;
  /** Its middle, and half its side. */
  x: number;
  z: number;
  half: number;
}
const keyOf = (country: boolean, level: number, i: number, j: number): string => `${country ? 'c' : 'g'}${level}/${i}/${j}`;

export function groundView(stage: Stage): Piece {
  const object = new THREE.Group(), made = new Map<string, Made>(), asked = new Map<string, Want>(), failed = new Set<string>(), arrived: { want: Want; tile: GroundTile | null }[] = [], surfaces = makeSurfaces(stage), eye = new THREE.Vector3(), way = new THREE.Vector3(), told = new THREE.Vector3(Infinity, 0, 0);
  object.name = 'ground';
  const { blots, crowns } = noises(), woods = new THREE.DataTexture(new Float32Array(64 * 4), 64, 1, THREE.RGBAFormat, THREE.FloatType), facets = facetsOf(stage), own: GroundUniforms = {
    uEye: { value: new THREE.Vector4(0, 0, 0, 1) }, uFrom: { value: new THREE.Vector3() }, uFarWood: { value: new THREE.Vector2(1e9, 2e9) }, uPlace: { value: new THREE.Vector2(...aroundOf(stage.land)) }, uWoods: { value: woods }, uGround: { value: new THREE.Vector4() }, uShore: { value: new THREE.Vector3(-1e3, 1, 0) }, uSnowLayer: { value: 0 }, uBlots: { value: blots }, uCrowns: { value: crowns }, uFacets: { value: facets.texture },
  };
  const uniforms = { ...own, ...surfaces.uniforms };
  let want: Want[] = [], frame = 0, year = -1, fresh = true, dirty = true, left = 1, top = 0, high = 0, rim: THREE.Mesh | null = null, rimAsked = false, plainIndex: THREE.BufferAttribute | null = null, coarseIndex: THREE.BufferAttribute | null = null, gone = false, leaves = new Map<string, Paint>(), looks = 0, lacking = 0;
  let mats!: { plain: THREE.Material; wooded: THREE.Material; depth: THREE.Material; distance: THREE.Material; walls: Map<string, THREE.Material> };
  const dropMats = (m: typeof mats): void => [m.plain, m.wooded, m.depth, m.distance, ...m.walls.values()].forEach((x) => x.dispose());
  const dressed = (): void => {
    const { look, quality: q, air } = stage, had = mats as typeof mats | undefined, phone = q.id === 'phone', real = look.surface === 'real' ? 1 : look.surface === 'painted' ? 0.8 : look.surface === 'ink' ? 0.4 : 0.3;
    const l: GroundLook = { facet: look.facet, mixes: phone ? 2 : 3, sides: !phone, close: q.id !== 'phone' && q.id !== 'low', stretch: phone ? 2 : q.id === 'low' ? 4 : 8 };
    own.uGround.value.set(look.grain, look.relief, real, look.shade === 'real' ? 0 : 1), own.uFarWood.value.set(q.far * 0.72, q.far * 0.98), (own.uEye.value.w = q.ground);
    const make = (wooded: boolean): THREE.Material => dress(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), air, groundMore(l, uniforms, wooded));
    const shade = <M extends THREE.Material>(m: M): M => ((m.onBeforeCompile = (s) => groundShape(s, own)), (m.customProgramCacheKey = () => 'flexenv/ground/shade'), m);
    mats = { plain: make(false), wooded: make(true), depth: shade(new THREE.MeshDepthMaterial()), distance: shade(new THREE.MeshDistanceMaterial()), walls: new Map() };
    if (had) {
      for (const m of made.values()) wear(m);
      dropMats(had);
    }
  };
  const wallMat = (paint: Mesh['paints'][string]): THREE.Material => {
    const id = JSON.stringify(paint);
    let m = mats.walls.get(id);
    if (!m) mats.walls.set(id, (m = materialOf(paint, stage)));
    return m;
  };
  const wear = (m: Made): void => {
    if (m.mesh) (m.mesh.material = m.wood ? mats.wooded : mats.plain), (m.mesh.customDepthMaterial = mats.depth), (m.mesh.customDistanceMaterial = mats.distance);
    for (const w of m.walls) w.material = wallMat(w.userData.paint);
  };
  dressed();

  const drop = (m: Made): void => {
    if (m.mesh) {
      // (the index of a tile that nothing cuts is every such tile's)
      if (m.mesh.geometry.index === plainIndex) m.mesh.geometry.setIndex(null);
      object.remove(m.mesh), m.mesh.geometry.dispose();
    }
    m.walls.forEach((w) => (object.remove(w), w.geometry.dispose())), facets.free(m.slot);
    if (made.get(m.key) === m) made.delete(m.key);
  };
  const build = ({ want: w, tile: t }: { want: Want; tile: GroundTile | null }): void => {
    const was = made.get(w.key), m: Made = { key: w.key, tile: w.tile, country: w.country, mesh: null, walls: [], wood: !!t?.wood, stale: false, used: frame, slot: -1, steep: 0 };
    if (t) {
      let least = 1;
      for (let k = 1; k < t.normal.length; k += 4) least = Math.min(least, t.normal[k] / 32767);
      m.steep = Math.sqrt(1 - least * least) / Math.max(least, 1e-3);
      const g = new THREE.InstancedBufferGeometry(), put = (name: string, a: Int16Array | Uint8Array | Float32Array, n: number): void => void g.setAttribute(name, new THREE.BufferAttribute(a, n, !(a instanceof Float32Array)));
      put('position', t.position, 3), put('normal', t.normal, 4), put('above', t.above, 2), put('morph', t.morph, 1), put('lies', t.lies, 4), put('lands', t.place, 4);
      for (const [name, a] of [['share', t.share], ['over', t.over]] as const) {
        const b = new THREE.InterleavedBuffer(a, 8);
        g.setAttribute(`${name}A`, new THREE.InterleavedBufferAttribute(b, 4, 0, true)), g.setAttribute(`${name}B`, new THREE.InterleavedBufferAttribute(b, 4, 4, true));
      }
      g.setIndex(indexOf(t.index));
      // what is the whole tile's hangs on it as the attribute of its one instance
      const s = stepOf(stage.land, w.tile) * (w.country ? 2 : 1), side = w.country ? LATTICE / 2 : LATTICE, [x0, z0, x1, z1] = tileRect(stage.land, w.tile), one = (name: string, a: Float32Array | Uint32Array): void => {
        const b = new THREE.InstancedBufferAttribute(a, 4);
        if (a instanceof Uint32Array) (b as unknown as { gpuType: number }).gpuType = THREE.IntType;
        g.setAttribute(name, b);
      }, layers = new Uint32Array(4);
      if (t.wood) massed(t, side + 1, x0, z0, s), put('wood', t.wood, 4);
      t.palette.forEach((id, q) => ((layers[q >> 2] |= surfaces.layer(id, 20 + w.half * 0.05) << ((q & 3) * 8)), (layers[2 + (q >> 2)] |= SURFACE_AT[id] << ((q & 3) * 8))));
      if (stage.look.facet) m.slot = facets.put(t, side + 1);
      one('layers', layers), one('tile', Float32Array.of(1 << w.tile.level, w.country ? 2 : t.wood ? 1 : 0, Math.max(1, Math.min(side, Math.round(FACET / s))), side)), one('facet', Float32Array.of(x0, z0, s, m.slot));
      g.instanceCount = 1;
      const tall = t.wood ? 36 : 0, low = t.low, high = t.high + tall, mid = new THREE.Vector3((x0 + x1) / 2, (low + high) / 2, (z0 + z1) / 2);
      (g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, low, z0), new THREE.Vector3(x1, high, z1))), (g.boundingSphere = new THREE.Sphere(mid, Math.hypot((x1 - x0) / 2, (high - low) / 2, (z1 - z0) / 2)));
      m.mesh = new THREE.Mesh(g, mats.plain), (m.mesh.onBeforeShadow = coarsely), (m.mesh.onAfterShadow = finely), (m.mesh.receiveShadow = true), (m.mesh.matrixAutoUpdate = false), (m.mesh.name = w.key), (m.mesh.renderOrder = DRAWN.ground), (m.mesh.visible = false), object.add(m.mesh);
      if (t.walls) for (const [p, b] of Object.entries(t.walls.groups[0].parts)) {
        const x = new THREE.Mesh(toGeometry(b), mats.plain);
        (x.userData.paint = t.walls.paints[p]), (x.castShadow = x.receiveShadow = true), (x.visible = false), (x.matrixAutoUpdate = false), (x.renderOrder = DRAWN.ground), m.walls.push(x), object.add(x);
      }
    }
    if (was) drop(was);
    made.set(w.key, m), asked.delete(w.key), wear(m), (dirty = true);
  };
  // Into the farther of the sun's shadow maps, a point of which is wider than a hand, a tile goes with every second of its points: a quarter of the triangles, and nobody sees which.
  const coarsely: THREE.Object3D['onBeforeShadow'] = (_r, _o, _c, from, g) => {
    const c = from as THREE.OrthographicCamera;
    if (g.index === plainIndex && plainIndex && c.isOrthographicCamera && c.right - c.left > stage.quality.shadow * 0.1) g.index = coarseIndex ??= everySecond();
  }, finely: THREE.Object3D['onAfterShadow'] = (_r, _o, _c, _f, g) => void (g.index === coarseIndex && coarseIndex && (g.index = plainIndex));
  const indexOf = (a: Uint16Array | Uint32Array): THREE.BufferAttribute => {
    const p = plainIndex?.array as Uint16Array | undefined;
    if (p && p.length === a.length && a instanceof Uint16Array) {
      let i = 0;
      while (i < a.length && a[i] === p[i]) i++;
      if (i === a.length) return plainIndex!;
    }
    const b = new THREE.BufferAttribute(a, 1);
    if (!plainIndex && a instanceof Uint16Array && a.length === (LATTICE * LATTICE + 4 * LATTICE) * 6) plainIndex = b;
    return b;
  };
  /** How much a tile is wanted: by how far it is, and those in sight before those behind the eye. */
  const nearOf = (w: Want): number => {
    const dx = w.x - eye.x, dz = w.z - eye.z, far = Math.max(0, Math.hypot(dx, dz) - w.half * 1.4);
    return w.tile.level === topLevel(stage.land, true) && !w.country ? 0 : (dx * way.x + dz * way.z < -w.half * 1.5 ? 4 : 1) * (far + 1);
  };
  const ask = (w: Want): void => {
    if (asked.has(w.key)) return;
    asked.set(w.key, w);
    const near = (): number => (gone || asked.get(w.key) !== w ? Infinity : nearOf(w)), got = (tile: GroundTile | null): void => {
      if (gone || asked.get(w.key) !== w) return;
      // (it stays on the list of what is asked for until it is built, or it would be asked for again meanwhile)
      arrived.push({ want: w, tile });
    };
    void (w.country ? stage.make.ask('country', { tile: w.tile, past: true }, near) : stage.make.ask('ground', { tile: w.tile, wood: w.wood, past: true }, near)).then(got, (e) => (asked.delete(w.key), failed.add(w.key), (dirty = true), console.error(e)));
  };
  const put = (country: boolean) => (t: Tile): Want => {
    const { land, quality: q } = stage, [x0, z0, x1, z1] = tileRect(land, t), half = (x1 - x0) / 2, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    return { key: keyOf(country, t.level, t.i, t.j), tile: t, country, wood: country || q.ground * (1 << t.level) + half * 3 > q.far * 0.72, x, z, half };
  };
  /** Which tiles are wanted from where the eye is now. */
  const choose = (): void => {
    const { land, quality: q } = stage, at: [number, number, number] = [eye.x, eye.y, eye.z];
    want = [...tilesFor(land, at, q.ground, true).map(put(false)), ...countryTiles(land, at, q.ground, Math.max(PAST, Math.max(...land.model.size) * TIMES), true).map(put(true))], (top = 0);
    for (const w of want) top = Math.max(top, w.tile.level);
    told.copy(eye), (fresh = false), (dirty = true);
  };
  /** Whether a tile has no ground of its kind on it at all: past the place, or for the country's within it. */
  const nowhere = (country: boolean, t: Tile): boolean => {
    const [x0, z0, x1, z1] = tileRect(stage.land, t), [hx, hz] = aroundOf(stage.land);
    return country ? x0 >= -hx && z0 >= -hz && x1 <= hx && z1 <= hz : x0 >= hx || z0 >= hz || x1 <= -hx || z1 <= -hz;
  };
  const four = ({ level, i, j }: Tile): Tile[] => [0, 1, 2, 3].map((q) => ({ level: level - 1, i: i * 2 + (q & 1), j: j * 2 + (q >> 1) }));
  /** What finer tiles there are that cover all of one. */
  const finer = (country: boolean, t: Tile, deep: number): Made[] | null => {
    if (!t.level) return null;
    const out: Made[] = [];
    for (const c of four(t)) {
      const m = made.get(keyOf(country, c.level, c.i, c.j)), f = m ? [m] : nowhere(country, c) ? [] : deep ? finer(country, c, deep - 1) : null;
      if (!f) return null;
      out.push(...f);
    }
    return out;
  };
  /**
   * Shows what is wanted, and where that is not made yet the least that lies over the same ground: the finer tiles there were before, or
   * the coarser one. So there is never a hole once there was ground, nor two tiles in one place; and one that is missing makes only its own neighbourhood coarse.
   */
  const settle = (): void => {
    const names = new Map(want.map((w) => [w.key, w])), within = new Set<string>(), show = new Set<Made>(), most = topLevel(stage.land, true);
    const cover = (country: boolean, t: Tile): { list: Made[]; whole: boolean } => {
      const k = keyOf(country, t.level, t.i, t.j), m = made.get(k), w = names.get(k);
      if (w) {
        const list = m ? [m] : finer(country, t, 2);
        return { list: list ?? [], whole: !!list };
      }
      if (!within.has(k)) return { list: [], whole: true };
      const parts = four(t).map((c) => cover(country, c)), whole = parts.every((p) => p.whole);
      return !whole && m ? { list: [m], whole: true } : { list: parts.flatMap((p) => p.list), whole };
    };
    left = 0;
    for (const { tile: t, country: c } of want) for (let l = t.level + 1; l <= top; l++) within.add(keyOf(c, l, t.i >> (l - t.level), t.j >> (l - t.level)));
    for (const w of want) {
      const m = made.get(w.key);
      // (one that cannot be made is not waited for, or nobody would ever get past a loading screen: what lies over it stays)
      if ((!m || m.stale || (w.wood && m.mesh && !m.wood)) && !failed.has(w.key)) left++, ask(w);
    }
    const roots = new Map(want.map(({ tile: t, country: c }) => { const at = c ? top : most, r = { level: at, i: t.i >> (at - t.level), j: t.j >> (at - t.level) }; return [keyOf(c, r.level, r.i, r.j), [c, r] as const]; }));
    for (const [k, [country, t]] of roots) {
      const { list, whole } = cover(country, t);
      list.forEach((m) => show.add(m));
      // where there is nothing yet, first of all the coarsest there is of the place, so that nobody looks through a hole for long
      if (!whole && !country && !names.has(k) && !failed.has(k)) {
        const w = put(false)(t);
        names.set(k, w), ask(w);
      }
    }
    for (const m of made.values()) {
      const seen = show.has(m);
      if (seen || names.has(m.key)) m.used = frame;
      if (m.mesh) (m.mesh.visible = seen), (m.mesh.castShadow = m.steep > high * 0.8);
      for (const w of m.walls) w.visible = seen;
    }
    // what is not wanted any more is not asked for either; and of what was made and is not shown so much is kept as an eye that turns back would ask for again
    for (const k of [...asked.keys()]) if (!names.has(k)) asked.delete(k);
    const spare = [...made.values()].filter((m) => m.used !== frame && (m.country || m.tile.level < most)).sort((a, b) => b.used - a.used);
    for (const m of spare.slice(Math.max(24, want.length >> 1))) drop(m);
  };
  const seasons = (n: Now): void => {
    if (Math.abs(n.lying.year - year) < 0.01) return;
    year = n.lying.year, surfaces.turn(year), painted();
  };
  const painted = (): void => void (woodColors(stage.land, year, leaves, woods.image.data as unknown as Float32Array), (woods.needsUpdate = true));
  /** Asks for the trees as they are drawn from afar, for the paint of their leaves: the woods that are painted past them are to be of one colour with them. */
  const seekLeaves = (): void => {
    const now = ++looks, ids = [...new Set(stage.land.model.kinds.slice(0, 64).flatMap((k) => k.stand.trees.map(([id]) => id)))], came = new Map<string, Paint>();
    lacking = ids.length;
    for (const species of ids) stage.make.ask('plant', { species, variant: 0, lod: 2, look: stage.look }, () => (gone || now !== looks ? Infinity : 5)).then((m) => void came.set(species, m.paints.leaves ?? Object.values(m.paints)[0]), () => {}).then(() => {
      if (now !== looks || --lacking || gone) return;
      (leaves = came), year >= 0 && painted();
    });
  };
  const edge = (): void => {
    if (stage.land.model.beyond !== 'void' || rimAsked) return;
    rimAsked = true;
    void stage.make.ask('rim', {}, 50).then((m) => {
      if (gone) return;
      if (rim) object.remove(rim), rim.geometry.dispose();
      rim = new THREE.Mesh(toGeometry(m.groups[0].parts.rim), wallMat(m.paints.rim)), (rim.userData.paint = m.paints.rim), (rim.receiveShadow = rim.castShadow = true), (rim.renderOrder = DRAWN.ground), object.add(rim);
    });
  };

  seekLeaves();
  return {
    object, busy: () => fresh || dirty || left > 0 || lacking > 0 || arrived.length > 0 || surfaces.busy() || (stage.land.model.beyond === 'void' && !rim),
    update(f: Frame) {
      frame++, eyeOf(f, eye), f.camera.getWorldDirection(way);
      const { land, quality: q } = stage, { now: n } = f;
      own.uFrom.value.copy(eye), own.uEye.value.set(eye.x, Math.max(land.low - eye.y, 0, eye.y - land.high), eye.z, q.ground);
      let swell = 0;
      for (const h of n.swell.high) swell += h * h;
      const reach = 0.2 + 1.4 * Math.sqrt(swell);
      own.uShore.value.set((n.state.tide ?? 0) + reach, reach, 0);
      const to = n.light.to, up = to[1] / Math.max(Math.hypot(to[0], to[2]), 1e-3);
      if (Math.abs(up - high) > high * 0.02) (high = up), (dirty = true);
      if (n.lying.snow > 0) own.uSnowLayer.value = surfaces.layer('snow');
      seasons(n), edge();
      for (let c = 0; arrived.length && (c === 0 || (c < 8 && performance.now() < f.until)); c++) build(arrived.shift()!);
      own.uFacets.value = facets.texture;
      if (fresh || eye.distanceTo(told) > q.ground * 0.008) choose();
      if (dirty) settle(), (dirty = false);
    },
    restyle(lost) {
      surfaces.restyle(lost), lost && facets.anew(), dressed(), seekLeaves(), (fresh = true), (year = -1);
      if (rim) rim.material = wallMat(rim.userData.paint);
      // (facets are cut from a tile's own points, which are gone from here once they are sent)
      for (const m of made.values()) if (stage.look.facet && m.mesh && m.slot < 0) m.stale = true;
    },
    changed(rects: Rect[]) {
      // (a tile's edge faces by what lies just past it)
      const hit = (t: Tile): boolean => {
        const [x0, z0, x1, z1] = tileRect(stage.land, t), by = stepOf(stage.land, t) * 3;
        return rects.some((d) => meets(d, [x0 - by, z0 - by, x1 + by, z1 + by]));
      };
      for (const m of made.values()) if (hit(m.tile)) m.stale = true;
      // (what is on its way is of the land as it was, or may be)
      for (let i = arrived.length - 1; i >= 0; i--) if (hit(arrived[i].want.tile)) asked.delete(arrived.splice(i, 1)[0].want.key);
      (rimAsked = false), (fresh = true), failed.clear();
    },
    dispose() {
      (gone = true), (plainIndex = null), [...made.values()].forEach(drop), dropMats(mats), surfaces.dispose(), facets.dispose(), woods.dispose(), rim?.geometry.dispose();
    },
  };
}

/**
 * Writes into the third number of a tile's woods how much of a wood stands round each point, 0 to 1: a grove that only one point knows of would be raised to a pointed tent, and lies low. Woods are told at every second point of a lattice of `m` by `m`;
 * at a tile's rim only the points along it are asked, which its neighbour has as well.
 */
export function massed(t: Pick<GroundTile, 'position' | 'place' | 'wood'>, m: number, x0: number, z0: number, step: number): void {
  const half = (m + 1) / 2, round = new Uint8Array(half * half), rim = (v: number): boolean => v === 0 || v === half - 1, wood = t.wood!;
  for (let j = 0; j < half; j++) for (let i = 0; i < half; i++) {
    const a = rim(i) ? 0 : 1, b = rim(j) ? 0 : 1;
    let sum = 0;
    for (let v = j - b; v <= j + b; v++) for (let u = i - a; u <= i + a; u++) sum += t.place[(v * 2 * m + u * 2) * 4 + 3];
    round[j * half + i] = sum / ((1 + 2 * a) * (1 + 2 * b));
  }
  const at = (v: number): number => Math.min(m - 1, Math.max(0, v)) / 2;
  for (let k = 0; k * 4 < wood.length; k++) {
    const u = at((t.position[k * 3] - x0) / step), v = at((t.position[k * 3 + 2] - z0) / step), i = Math.min(half - 2, Math.floor(u)), j = Math.min(half - 2, Math.floor(v)), p = u - i, q = v - j, o = j * half + i;
    wood[k * 4 + 2] = (round[o] * (1 - p) + round[o + 1] * p) * (1 - q) + (round[o + half] * (1 - p) + round[o + half + 1] * p) * q;
  }
}
/** The triangles of a tile that nothing cuts, on every second of its points. */
const everySecond = (): THREE.BufferAttribute => {
  const m = LATTICE + 1, out: number[] = [];
  for (let j = 0; j < LATTICE; j += 2) for (let i = 0; i < LATTICE; i += 2) {
    const a = j * m + i, c = a + 2 * m;
    out.push(a, c, a + 2, a + 2, c, c + 2);
  }
  return new THREE.BufferAttribute(Uint16Array.from(out), 1);
};

/** What each country's woods look like from afar at a time of the year: the colour of their leaves, as `leaves` has the paint of each kind of tree, and how much hides the ground. */
function woodColors(land: Land, year: number, leaves: ReadonlyMap<string, Paint>, out: Float32Array): void {
  const { a, b, t } = seasonOf(year), own = new THREE.Color(), summer = new THREE.Color(), other = new THREE.Color();
  land.model.kinds.slice(0, 64).forEach((k, n) => {
    let all = 0, leafy = 0, sum = [0, 0, 0];
    for (const [id, share] of k.stand.trees) {
      const p = leaves.get(id), bare = speciesOf(id).leaves;
      if (!p) continue;
      summer.set(p.turns?.[1] ?? p.color), other.set(p.varies ?? summer), (all += share);
      for (const [q, much] of [[a, 1 - t], [b, t]] as const) {
        own.set(p.turns?.[q] ?? summer), (leafy += (bare[q] ? 1 : BARE) * share * much);
        // (no two of them are of one colour: on the mean each is half way to what it may vary to)
        sum = sum.map((v, i) => v + share * much * own.toArray()[i] * (0.5 + (0.5 * other.toArray()[i]) / Math.max(summer.toArray()[i], 0.01)));
      }
    }
    if (all) out.set([...sum.map((v) => v / all), leafy / all], n * 4);
  });
}

/** The corners that facets are cut from: of each tile's points the height, and the one colour that all that lies there comes to. */
function facetsOf(stage: Stage): { texture: THREE.DataArrayTexture; put(t: GroundTile, points: number): number; free(slot: number): void; anew(): void; dispose(): void } {
  const m = LATTICE + 1, make = (depth: number): THREE.DataArrayTexture => {
    const t = new THREE.DataArrayTexture(new Float32Array(m * m * 4 * depth), m, m, depth);
    (t.format = THREE.RGBAFormat), (t.type = THREE.FloatType), (t.minFilter = t.magFilter = THREE.NearestFilter), (t.needsUpdate = true), (t.onUpdate = () => void (t.userData.sent = true));
    return t;
  };
  let texture = make(1), empty: number[] = [0], c = new THREE.Color();
  return {
    get texture() {
      return texture;
    },
    put(t, points) {
      if (!empty.length || texture.image.depth === 1) {
        const had = texture, n = Math.max(64, had.image.depth * 2);
        texture = make(n), (texture.image.data as unknown as Float32Array).set(had.image.data as unknown as Float32Array);
        const from = had.image.depth === 1 ? 0 : had.image.depth;
        empty = Array.from({ length: n - from }, (_, i) => n - 1 - i), had.dispose();
      }
      const slot = empty.pop()!, d = texture.image.data as unknown as Float32Array, paints = stage.land.model.look.paints, colors = t.palette.map((id) => (c.set(paints?.[id] ?? surfaceInfo(id).color), [c.r, c.g, c.b]));
      for (let j = 0, k = 0; j < points; j++) for (let i = 0; i < points; i++, k++) {
        const o = (slot * m * m + j * m + i) * 4;
        for (let q = 0; q < 3; q++) {
          let s = 0;
          for (let e = 0; e < colors.length; e++) s += colors[e][q] * t.share[k * 8 + e];
          d[o + q] = s / 255;
        }
        d[o + 3] = t.position[k * 3 + 1];
      }
      if (texture.userData.sent) texture.addLayerUpdate(slot);
      texture.needsUpdate = true;
      return slot;
    },
    free: (slot) => void (slot >= 0 && empty.push(slot)),
    anew: () => whole(texture),
    dispose: () => texture.dispose(),
  };
}
