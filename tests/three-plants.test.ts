// Woods, grass and rocks sorted into batches, without a graphics card: what is drawn at which level, in how many draws, and that
// nothing is lost, doubled or left behind on the way.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { groundAt, lookOf, makeHere, ORES, plan, rectangle, shape, strew, thingsNear, withGone, withWorks, type Land, type Maker, type Strewn } from '../src';
import { coverAt } from '../src/land';
import { SURFACE_IDS, surfaceInfo } from '../src/surface/ids';
import { makeAir } from '../src/three/air';
import { rangesOf, thickAt, variantsOf } from '../src/paint/things';
import { leavesNow } from '../src/paint/coats';
import { Batch, lay, Plots, Sight, sortOf } from '../src/three/batches';
import { Pictures } from '../src/three/impostors';
import { plantsView, type PlantsPiece } from '../src/three/plants';
import { groundFar, QUALITIES, qualityOf, standsAt, type Frame, type Quality, type Stage } from '../src/three/types';
import type { Standing } from '../src/scatter';
import { now, stateOf } from '../src/sky';

const kept = new Map<string, Land>(), m4 = new THREE.Matrix4();
const landOf = (biome: string, warmth: number, rain: number, size = 512): Land => {
  const key = `${biome}/${size}`;
  if (!kept.has(key)) kept.set(key, shape(plan({ place: 'hills', seed: 5, size, use: false, climate: { warmth, swing: 9, rain, latitude: 48 }, country: { biomes: [biome] } }).model));
  return kept.get(key)!;
};
/** Pictures are drawn small here: what they show is not looked at. */
const spared = (id: string): Quality => ({ ...qualityOf(id), texture: 16 });
interface Stand { stage: Stage; piece: PlantsPiece; frame: (x: number, z: number, way?: number, up?: number, dt?: number) => Frame; run: (f: Frame, most?: number) => Promise<number> }
function stand(land: Land, quality: Quality, day = 180, as = 'lowpoly'): Stand {
  const air = makeAir(), look = lookOf(as), make = makeHere(land, () => performance.now()), stage: Stage = { land, look, quality, air, make }, camera = new THREE.PerspectiveCamera(55, 1.6, 0.1, 9000), piece = plantsView(stage);
  const frame: Stand['frame'] = (x, z, way = 0, up = 6, dt = 0.05) => {
    const n = now(stage.land.model, stateOf(stage.land.model, { day, hour: 11, weather: 'fair' }));
    air.setNow(n), camera.position.set(x, stage.land.height[0] + up, z);
    let y = -1e9;
    for (const l of ['trees', 'under'] as const) for (let i = 0, s = strew(stage.land, l, Math.floor(x / 64), Math.floor(z / 64)); i < s.count; i++) y = Math.max(y, s.at[i * 3 + 1]);
    camera.position.y = Math.max(camera.position.y, y > -1e8 ? y + up : up), camera.rotation.set(-0.1, way, 0, 'YXZ'), camera.updateMatrixWorld();
    return { renderer: null as never, scene: new THREE.Scene(), camera, size: [1600, 1000], dt, time: 0, now: n, until: performance.now() + 50 };
  };
  const run: Stand['run'] = async (f, most = 3000) => {
    for (let i = 0; i < most; i++) {
      f.until = performance.now() + 50, piece.update(f), stage.make.run(performance.now() + 200);
      await new Promise((r) => setTimeout(r, 0));
      // (its pictures need a graphics card and are never done here)
      if (!stage.make.waiting && i > 12 && !stirring(piece, f)) return i;
    }
    throw new Error('it never comes to rest');
  };
  return { stage, piece, frame, run };
}
/** Whether another update would still change what is drawn. */
const stirring = (p: PlantsPiece, f: Frame): boolean => {
  const was = drawn(p).map((d) => `${d.name}/${d.n}/${Math.round(d.there * 50)}`).join();
  p.update(f);
  return was !== drawn(p).map((d) => `${d.name}/${d.n}/${Math.round(d.there * 50)}`).join();
};
interface Drawn { name: string; lod: number; n: number; shades: [number, number]; all: number; triangles: number; shadeTriangles: number; casts: boolean; there: number; mesh: THREE.InstancedMesh }
/** The sun's two shadow maps look from above; the farther is the wider. */
const NEAR = new THREE.OrthographicCamera(-40, 40, 40, -40), WIDE = new THREE.OrthographicCamera(-400, 400, 400, -400);
const castFrom = (m: THREE.InstancedMesh, from: THREE.Camera): number => {
  const none = null as never;
  m.onBeforeShadow(none, none, none, from, none, none, none);
  const n = m.count;
  return m.onAfterShadow(none, none, none, from, none, none, none), n;
};
/** The draws there are, as a renderer meets them: how many things are in the picture and in each shadow map; `there` adds up how much of each thing is in the picture. */
const drawn = (p: PlantsPiece): Drawn[] => {
  const out: Drawn[] = [];
  p.object.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isInstancedMesh || !m.visible || !(m.material as THREE.Material).visible) return;
    const g = m.geometry, state = g.getAttribute('state'), each = (g.index?.count ?? g.getAttribute('position').count) / 3, shades: [number, number] = m.castShadow ? [castFrom(m, NEAR), castFrom(m, WIDE)] : [0, 0];
    let there = 0;
    for (let i = 0; i < m.count; i++) there += Math.abs(state.getY(i));
    out.push({ name: m.name, lod: Number(m.name.split('/').at(-2)), n: m.count, shades, all: Math.max(m.count, ...shades), triangles: each * m.count, shadeTriangles: each * (shades[0] + shades[1]), casts: m.castShadow, there, mesh: m });
  });
  return out;
};

describe('how near is near', () => {
  it('is farther for what is larger and for a machine that can do more, and never backwards', () => {
    for (const q of QUALITIES) for (const layer of ['trees', 'under', 'rocks', 'stones', 'small', 'grass'] as const) {
      let last = 0;
      for (const high of [0.1, 0.3, 1, 3, 8, 20, 60]) {
        const { near, far, pictured } = rangesOf(layer, high, q);
        expect(near[0]).toBeLessThanOrEqual(near[1]), expect(near[1]).toBeLessThanOrEqual(near[2]), expect(near[2]).toBeLessThanOrEqual(far + 1e-9), expect(far).toBeLessThanOrEqual(q.far), expect(far).toBeGreaterThanOrEqual(last);
        expect(pictured || near[2] === far).toBe(true);
        last = far;
      }
      const v = variantsOf(layer, q);
      expect(v[0]).toBeGreaterThanOrEqual(v[1]), expect(v[2]).toBe(1);
    }
    expect(rangesOf('trees', 12, qualityOf('high')).near[1]).toBeGreaterThan(rangesOf('trees', 12, qualityOf('phone')).near[1]);
    expect(rangesOf('trees', 40, qualityOf('medium')).near[0]).toBeGreaterThan(rangesOf('trees', 5, qualityOf('medium')).near[0]);
  });
  it('grass thins out and ends where it is said to', () => {
    expect(thickAt(0, 45)).toBe(1), expect(thickAt(45, 45)).toBe(0), expect(thickAt(44.9, 45)).toBeLessThan(0.02);
    for (let d = 0; d < 45; d++) expect(thickAt(d + 1, 45)).toBeLessThanOrEqual(thickAt(d, 45));
  });
});

describe('a batch', () => {
  it('writes a thing as three.js would: turned, stretched, then leaned', () => {
    const a = new Float32Array(16), p = new THREE.Vector3(3, 4, 5), up = new THREE.Vector3(0.3, 1, -0.2).normalize();
    lay(a, 0, 3, 4, 5, 0.7, 1.5, 0.3, -0.2);
    const lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up), m = new THREE.Matrix4().compose(p, lean.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7)), new THREE.Vector3(1.5, 1.5, 1.5));
    a.forEach((v, i) => expect(v).toBeCloseTo(m.elements[i], 5));
  });
  it('draws what is in the picture for any eye, and in each of the sun\'s maps the shadows that belong there', () => {
    const sight = new Sight(), into = new THREE.Group(), b = new Batch(sight, into, 'x', true), a = new Float32Array(32), k = new Float32Array([1, 2, 1]), camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld(), sight.look(camera, new THREE.Vector3(0, 1, 0), 180, true);
    lay(a, 0, 1, 0, 0, 0, 1, 0, 0), lay(a, 16, 2, 0, 0, 0, 1, 0, 0);
    b.dress([{ geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial(), paint: { color: '#ffffff', kind: 'matte' } }], 12, true);
    for (let round = 0; round < 3; round++) {
      b.begin();
      for (let i = 0; i < 50; i++) b.shade.put(i % 2 === 0, a, (i % 2) * 16, k, 0, i / 100, 1, 0, 0), i < 7 && b.picture.put(true, a, 16, k, 0, 0, 1, 0, 0);
      b.end();
      expect([b.picture.all, b.shade.first, b.shade.all]).toEqual([7, 25, 50]);
    }
    const [m] = b.meshes, [s] = b.shades, e = s.instanceMatrix.array;
    expect(e[12]).toBe(1), expect(e[24 * 16 + 12]).toBe(1), expect(e[25 * 16 + 12]).toBe(2), expect(e[49 * 16 + 12]).toBe(2), expect(e[5]).toBe(2);
    // (the finest shape is in the picture and throws nothing; what throws is not in the picture)
    expect([m.count, m.castShadow, s.count, s.castShadow]).toEqual([7, false, 0, true]);
    const { near, far } = { near: new THREE.OrthographicCamera(-40, 40, 40, -40), far: new THREE.OrthographicCamera(-200, 200, 200, -200) }, seen = castFrom;
    expect([seen(s, near), seen(s, far), s.count]).toEqual([25, 50, 0]);
    const fine = new Batch(sight, into, 'y');
    fine.dress([{ geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial(), paint: { color: '#ffffff', kind: 'matte' } }], 12, true), fine.begin(), fine.shade.put(true, a, 0, k, 0, 0, 1, 0, 0), fine.end();
    expect([seen(fine.shades[0], near), seen(fine.shades[0], far)]).toEqual([1, 0]);
    b.begin(), b.end(), expect([m.visible, s.visible]).toEqual([false, false]);
    b.dispose(), fine.dispose(), expect(into.children.length).toBe(0);
  });
  it('sees what a frustum holds, with some room round it, and the shadow of what is outside', () => {
    const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 5000), sight = new Sight();
    camera.position.set(10, 5, 20), camera.lookAt(60, 0, -80), camera.updateMatrixWorld();
    sight.look(camera, new THREE.Vector3(0.8, 0.5, 0).normalize(), 200, true);
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let inside = 0, kept = 0;
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 37) % 400) - 200, z = ((i * 91) % 400) - 200, y = (i % 7) * 2, far = Math.hypot(x - 10, y - 5, z - 20), seen = sight.sees(x, y, z, 2, far);
      if (f.intersectsSphere(new THREE.Sphere(new THREE.Vector3(x, y, z), 2))) inside++, expect(seen).toBe(true);
      if (seen) kept++;
    }
    expect(inside).toBeGreaterThan(300), expect(kept).toBeLessThan(inside * 1.6);
    // (a tree beside the picture on the sun's side: it is not seen, and its shadow is)
    const at = new THREE.Vector3(1.35, 0, -1).unproject(camera), way = at.sub(camera.position).normalize().multiplyScalar(40).add(camera.position);
    expect(sight.sees(way.x, 5, way.z, 3, 40)).toBe(false), expect(sight.casts(way.x, 5, way.z, 3, 12, 40)).toBe(true);
    expect(sight.look(camera, new THREE.Vector3(0.8, 0.5, 0).normalize(), 200, false)).toBe(false);
    camera.position.x += 1, camera.updateMatrixWorld(), expect(sight.look(camera, new THREE.Vector3(0.8, 0.5, 0).normalize(), 200, false)).toBe(true);
  });
});

describe('plots', () => {
  const asks: { px: number; pz: number; give: (s: Strewn) => void; near: () => number }[] = [], land = { model: { size: [4096, 4096] } } as unknown as Land;
  const make: Maker = { ask: (_k, a, near) => new Promise((give) => asks.push({ ...(a as { px: number; pz: number }), give: give as never, near: typeof near === 'function' ? near : () => near })), run() {}, change() {}, waiting: 0, dispose() {} };
  const empty = (px: number, pz: number): Strewn => ({ layer: 'trees', px, pz, count: 0, kinds: [], kind: new Uint16Array(0), variant: new Uint8Array(0), at: new Float32Array(0), turn: new Float32Array(0), scale: new Float32Array(0), lean: new Float32Array(0), tint: new Float32Array(0), number: new Uint32Array(0) });
  const frame = (x: number, z: number): Frame => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(x, 10, z), camera.updateMatrixWorld();
    return { camera, until: performance.now() + 100 } as Frame;
  };
  const answer = async (n = asks.length): Promise<void> => (asks.splice(0, n).forEach((a) => a.give(empty(a.px, a.pz))), void (await Promise.resolve()));
  it('come nearest first, a few at a time, and go when they are left behind', async () => {
    asks.length = 0;
    let alive = 0;
    const p = new Plots<number>({ land, make } as unknown as Stage, 'trees', () => ++alive, () => void alive--, 0, 4);
    p.update(frame(0, 0), 300);
    expect(asks.length).toBe(4), expect(asks.every((a) => a.near() === 0)).toBe(true);
    for (let i = 0; i < 60; i++) await answer(), p.update(frame(0, 0), 300);
    expect(p.busy).toBe(false);
    const there = p.at.size;
    expect(there).toBeGreaterThan(60);
    // a flyer: at a hundred metres a second for a kilometre and a half, a plot is asked for once and what is passed is dropped
    let most = 0;
    for (let i = 0; i < 900; i++) await answer(2), p.update(frame(0, -i * (100 / 60)), 300), (most = Math.max(most, p.at.size));
    expect(most).toBeLessThan(there * 2), expect(alive).toBe(p.at.size);
    const [k] = [...p.at.values()].slice(-1);
    expect(k.pz).toBeLessThan(-15);
    p.dispose(), expect(alive).toBe(0);
  });
  it('are asked for again where the land has changed, and stand as they were until then', async () => {
    asks.length = 0;
    const seen: string[] = [], p = new Plots<string>({ land, make } as unknown as Stage, 'trees', (s, was) => (seen.push(`${s.px}/${s.pz}${was ? ' again' : ''}`), `${s.px}/${s.pz}`), () => {}, 0, 100);
    p.update(frame(32, 32), 100), await answer(3), p.update(frame(32, 32), 100);
    const under = p.at.size;
    // (one of those under way is of the land as it was)
    p.change([[0, 0, 60, 60]]), expect(p.at.size).toBe(under);
    p.update(frame(32, 32), 100);
    expect(asks.some((a) => a.px === 0 && a.pz === 0 && a.near() === -1)).toBe(true);
    for (let i = 0; i < 5; i++) await answer(), await Promise.resolve(), p.update(frame(32, 32), 100);
    expect(seen).toContain('0/0 again'), expect(p.busy).toBe(false), expect(new Set(p.at.keys()).size).toBe(p.at.size);
  });
});

describe('a wood', () => {
  it('is drawn whole, near and far, in as few draws as it may be, and lets a felled tree go', async () => {
    const land = landOf('woodland', 9, 0.6), { stage, piece, frame, run } = stand(land, spared('medium')), f = frame(10, 40, 0.4);
    await run(f);
    const list = drawn(piece), shadows = list.reduce((s, d) => s + d.shades.filter((n) => n).length, 0), sum = (of: (d: Drawn) => number): number => list.reduce((s, d) => s + of(d), 0);
    expect(list.filter((d) => d.n).length + shadows).toBeLessThan(400), expect(sum((d) => d.triangles)).toBeLessThan(1.6e6);
    // (what a shadow map cannot show is not put into it: shadows are the lesser part of the work, and no plant throws one by its finest shape)
    expect(sum((d) => d.shadeTriangles)).toBeGreaterThan(0), expect(sum((d) => d.shadeTriangles)).toBeLessThan(sum((d) => d.triangles) * 0.5), expect(list.some((d) => d.casts && d.lod === 0 && /^(trees|under)/.test(d.name))).toBe(false);
    // each tree in the middle of the picture and nearer than its pictures begin is there once, whatever it is drawn with
    const at = new Map<string, number>(), m = new THREE.Matrix4();
    for (const d of list.filter((x) => x.name.startsWith('trees'))) {
      const state = d.mesh.geometry.getAttribute('state');
      for (let i = 0; i < d.n; i++) d.mesh.getMatrixAt(i, m), ((k) => at.set(k, (at.get(k) ?? 0) + Math.abs(state.getY(i))))(`${m.elements[12].toFixed(2)}/${m.elements[14].toFixed(2)}`);
    }
    whole(standing(land, f), at);
    // (and each knows how closely the others stand round it, for where no shadows are drawn)
    const crowd = list.filter((d) => d.name.startsWith('trees') && d.lod === 2).flatMap((d) => Array.from({ length: d.n }, (_, i) => d.mesh.geometry.getAttribute('state').getZ(i)));
    expect(Math.max(...crowd)).toBeGreaterThan(0.6), expect(Math.min(...crowd)).toBeGreaterThanOrEqual(0), expect(Math.max(...crowd)).toBeLessThanOrEqual(1);
    const near = standing(land, f)[0], gone = withGone(land, [{ layer: 'trees', at: [near.x, near.z] }]);
    stage.land = gone.land, stage.make.change(gone.land), expect(at.get(`${near.x.toFixed(2)}/${near.z.toFixed(2)}`)).toBeGreaterThan(0.95), piece.changed(gone.dirty);
    let frames = 0;
    const has = (): boolean => drawn(piece).some((d) => d.name.startsWith('trees') && Array.from({ length: d.all }, (_, i) => (d.mesh.getMatrixAt(i, m), Math.hypot(m.elements[12] - near.x, m.elements[14] - near.z))).some((x) => x < 0.05));
    piece.update(f), expect(has()).toBe(false);
    while (frames++ < 20) piece.update(f), stage.make.run(performance.now() + 5), await new Promise((r) => setTimeout(r, 0));
    expect(has()).toBe(false);
    piece.dispose(), expect(piece.object.children.every((c) => !c.children.length)).toBe(true);
  });
  it('loses at once the one that was felled, and neither its neighbour nor what was planted where one stood before', async () => {
    const wood = landOf('woodland', 9, 0.6), [old] = standing(wood, stand(wood, spared('medium')).frame(10, 40, 0.4)), first = [{ layer: 'trees' as const, at: [old.x, old.z] as [number, number] }];
    // one was felled long ago and two were planted there since, closer together than half a metre
    const land = withWorks(withGone(wood, first).land, [{ id: 'garden', kind: 'put', things: [{ id: 'a', kind: 'oak', at: [old.x + 0.1, old.z] }, { id: 'b', kind: 'oak', at: [old.x + 0.4, old.z] }] }]).land;
    const { stage, piece, frame, run } = stand(land, spared('medium')), f = frame(10, 40, 0.4), m = new THREE.Matrix4();
    const there = (): boolean[] => [0.1, 0.4].map((by) => drawn(piece).some((d) => d.name.startsWith('trees/oak') && Array.from({ length: d.n }, (_, i) => (d.mesh.getMatrixAt(i, m), Math.hypot(m.elements[12] - old.x - by, m.elements[14] - old.z))).some((x) => x < 0.02)));
    const told = ({ land: next, dirty }: ReturnType<typeof withGone>): void => ((stage.land = next), stage.make.change(next), piece.changed(dirty), piece.update(f));
    await run(f), expect(there()).toEqual([true, true]);
    // (the grass under them is mown, and then one is felled: both times nobody has asked for the plot anew yet)
    const built = withWorks(land, [...land.model.works, { id: 'mown', kind: 'clear', outline: [[rectangle([old.x, old.z], 6, 6)]], layers: ['grass'] }]);
    told(built), expect(there()).toEqual([true, true]), await run(f), expect(there()).toEqual([true, true]);
    told(withGone(built.land, [...first, { layer: 'trees', at: [old.x + 0.4, old.z] }])), expect(there()).toEqual([true, false]), await run(f), expect(there()).toEqual([true, false]);
    piece.dispose();
  });
  it('sends no blossom but in spring and no leaves to a bare tree, and leaves out nothing that is there', async () => {
    const step = (a: number, b: number, x: number): number => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (x - a) / (b - a))));
    for (let bits = 0; bits < 16; bits++) for (let k = 0; k < 80; k++) {
      const year = k / 20, turns = [0, 1, 2, 3].map((i) => (bits & (1 << i) ? '#ffffff' : null)) as Parameters<typeof leavesNow>[0], is = leavesNow(turns, year);
      let most = 0, least = 1;
      // (how much of it is left on the plant of each tint, as `shaped` in air.ts reckons it)
      for (let q = 0; q <= 20; q++) ((y) => ((i) => ((v) => ((most = Math.max(most, v)), (least = Math.min(least, v))))(((a, b, t) => a + (b - a) * t)(turns[i] ? 1 : 0, turns[(i + 1) & 3] ? 1 : 0, step(0.32, 0.68, y - i))))(Math.floor(y)))((year - 0.5 + (q / 20 - 0.5) * 0.26 + 4) % 4);
      if (most > 0.001) expect(is.any, `${bits} ${year}`).toBe(true);
      else if (!most) expect(is.any, `${bits} ${year}`).toBe(false);
      if (least < 0.999) expect(is.all, `${bits} ${year}`).toBe(false);
      else if (least === 1) expect(is.all, `${bits} ${year}`).toBe(true);
    }
    const land = withWorks(landOf('woodland', 9, 0.6), [{ id: 'orchard', kind: 'put', things: [{ id: 'one', kind: 'cherry', at: [8, 34] }] }]).land, { stage, piece, frame, run } = stand(land, spared('medium'), 225, 'natural'), f = frame(10, 40, 0.4), at = async (day: number): Promise<Set<THREE.Object3D>> => {
      f.now = now(stage.land.model, stateOf(stage.land.model, { day, hour: 11, weather: 'fair' })), stage.air.setNow(f.now), await run(f);
      return new Set(drawn(piece).map((d) => d.mesh));
    };
    const summer = await at(225), spring = await at(110), winter = await at(15), again = await at(225);
    expect([...spring].filter((m) => !summer.has(m)).length).toBeGreaterThan(0), expect(winter.size).toBeLessThan(summer.size * 0.9), expect(again.size).toBe(summer.size);
    piece.dispose();
  });
  it('shows the ore of each rock that bears any, from near and from far, and of no other', async () => {
    const land = shape(plan({ place: 'moor', seed: 3, size: 512, country: { stone: 'granite' } }).model), { stage, piece, frame, run } = stand(land, spared('medium')), m = new THREE.Matrix4(), at = (x: number, z: number): string => `${x.toFixed(2)}/${z.toFixed(2)}`;
    await run(frame(0, 0, 0.4, 3));
    const rocks = new Map(thingsNear(land, 'rocks', 0, 0, 200).map((r) => [at(r.at[0], r.at[2]), r])), seen = new Map<Standing, Set<string>>(), levels = new Set<number>();
    for (const d of drawn(piece).filter((x) => x.name.startsWith('rocks/'))) {
      const ore = ORES.find((o) => d.name.split('/').includes(o.id)), { color } = d.mesh.material as THREE.MeshStandardMaterial;
      if (ore && d.n) levels.add(d.lod);
      for (let i = 0; i < d.n; i++) {
        d.mesh.getMatrixAt(i, m);
        const rock = rocks.get(at(m.elements[12], m.elements[14]));
        if (!rock) continue;
        expect(rock.ore, d.name).toBe(ore?.id), expect(d.name.split('/')[1]).toBe(rock.kind);
        seen.set(rock, (seen.get(rock) ?? new Set()).add(color.getHexString()));
      }
    }
    const bearing = [...seen].filter(([r]) => r.ore), plain = [...seen].filter(([r]) => !r.ore);
    expect(bearing.length).toBeGreaterThan(5), expect(plain.length).toBeGreaterThan(bearing.length), expect(levels.size).toBeGreaterThan(1);
    // (stone and ore each in a colour of their own, and the quartz of tin; plain rock in one)
    for (const [r, colours] of bearing) expect(colours.size, r.id).toBe(r.ore === 'tin' ? 3 : 2);
    for (const [r, colours] of plain) expect(colours.size, r.id).toBe(1);
    // (and so does one that a game takes in its hand)
    const tin = [...rocks.values()].find((r) => r.ore === 'tin')!, asked = [piece.thing(tin, 0), piece.thing({ ...tin, ore: undefined }, 0)];
    let there = false;
    void Promise.all(asked).then(() => (there = true));
    while (!there) stage.make.run(performance.now() + 50), await new Promise((r) => setTimeout(r, 0));
    const [ore, bare] = await Promise.all(asked);
    expect(ore.children.length).toBe(3), expect(bare.children.length).toBe(1), ore.dispose(), bare.dispose(), piece.dispose();
  });
  it('goes on past the edge of the place, and far off is gone tree by tree, those first that stand close', async () => {
    const land = landOf('woodland', 9, 0.6), half = land.model.size[0] / 2, { stage, piece, frame, run } = stand(land, { ...spared('medium'), far: 700 }), f = frame(half - 30, 40, -1.5), far = stage.quality.far, e = f.camera.position;
    await run(f);
    let past = 0, hidden = 0, all = 0;
    const early: number[] = [], late: number[] = [];
    piece.object.traverse((o) => {
      const m = o as THREE.Mesh<THREE.InstancedBufferGeometry>;
      if (m.name !== 'pictures/trees') return;
      const { instanceCount } = m.geometry, spot = m.geometry.getAttribute('spot'), rest = m.geometry.getAttribute('rest'), { count } = (spot as THREE.InterleavedBufferAttribute).data;
      for (let i = 0; i < count; i++) {
        if (!rest.getW(i)) continue;
        const x = spot.getX(i) + m.position.x, z = spot.getZ(i) + m.position.z, gone = Math.floor(rest.getW(i)), crowd = rest.getW(i) - gone, away = Math.hypot(x - e.x, z - e.z);
        // (what is not drawn is farther off than it can be seen)
        if (!m.visible || i >= instanceCount) hidden++, expect(away).toBeGreaterThan(gone);
        else if (Math.abs(x) > half && Math.abs(z) < half) past++;
        expect(gone).toBeLessThanOrEqual(far), expect(gone).toBeGreaterThan(far * 0.34), all++, (gone < far * 0.79 ? early : late).push(crowd);
      }
    });
    const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
    expect(past).toBeGreaterThan(1000), expect(hidden).toBeGreaterThan(0), expect(late.length).toBeGreaterThan(all * 0.4), expect(mean(early)).toBeGreaterThan(mean(late));
    expect(drawn(piece).some((d) => d.name.startsWith('trees') && Array.from({ length: d.n }, (_, i) => (d.mesh.getMatrixAt(i, m4), m4.elements[12])).some((x) => x > half + 5))).toBe(true);
    piece.dispose();
  });
  it('is the same wood while something is built in it', async () => {
    const land = landOf('parkland', 9, 0.6), { stage, piece, frame, run } = stand(land, spared('medium')), f = frame(10, 40, 0.4, 1.7);
    await run(f);
    const sum = (of: RegExp): number => drawn(piece).filter((d) => of.test(d.name)).reduce((s, d, _i, l) => s + (l.findIndex((x) => x.name === d.name) === l.indexOf(d) ? d.there : 0), 0), was = [sum(/^trees/), sum(/^grass/)];
    const { land: next, dirty } = withWorks(land, [{ id: 'a', kind: 'level', outline: rectangle([7, 30], 4, 3, 0.3), skirt: { slope: 40 }, y: groundAt(land, 7, 30) }]);
    (stage.land = next), stage.make.change(next), piece.changed(dirty);
    for (let i = 0; i < 60; i++) {
      (f.until = performance.now() + 1), piece.update(f), stage.make.run(performance.now() + 1), await new Promise((r) => setTimeout(r, 0));
      expect(sum(/^trees/)).toBeGreaterThan(was[0] * 0.8), expect(sum(/^grass/)).toBeGreaterThan(was[1] * 0.8);
    }
    piece.dispose();
  });
  it('keeps to what a phone can do', async () => {
    const { piece, frame, run } = stand(landOf('woodland', 9, 0.6), spared('phone')), f = frame(10, 40, 0.4);
    await run(f);
    const list = drawn(piece);
    expect(list.filter((d) => d.n).length).toBeLessThan(150), expect(list.some((d) => d.lod === 0 && d.name.startsWith('trees'))).toBe(false), expect(list.reduce((s, d) => s + d.triangles, 0)).toBeLessThan(3e5);
    piece.dispose();
  });
  it('is the same wood in another look and quality', async () => {
    const { stage, piece, frame, run } = stand(landOf('woodland', 9, 0.6), spared('low')), f = frame(10, 40, 0.4);
    await run(f);
    const trees = (): number => Math.round(drawn(piece).filter((d) => d.name.startsWith('trees')).reduce((s, d, _i, l) => s + (l.findIndex((x) => x.name === d.name) === l.indexOf(d) ? d.there : 0), 0)), was = trees();
    stage.look = lookOf('toon'), piece.restyle(), piece.update(f);
    // (what is seen stays until what takes its place is there)
    expect(Math.abs(trees() - was)).toBeLessThanOrEqual(1);
    await run(f), expect(Math.abs(trees() - was)).toBeLessThanOrEqual(1);
    piece.dispose();
  });
});
/** Trees that stand well inside the picture and nearer than their pictures begin, the nearest first. */
function standing(land: Land, f: Frame): { x: number; z: number }[] {
  const out: { x: number; z: number; far: number }[] = [], e = f.camera.position, v = new THREE.Vector3(), q = spared('medium');
  for (let pz = -4; pz < 4; pz++) for (let px = -4; px < 4; px++) {
    const s = strew(land, 'trees', px, pz);
    for (let i = 0; i < s.count; i++) {
      const [x, y, z] = [s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2]], far = Math.hypot(x - e.x, z - e.z, y - e.y), { near } = sortOf('trees', s.kinds[s.kind[i]], '', q).ranges;
      v.set(x, y + 3, z).project(f.camera);
      if (Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1 && far > 2 && far < near[2] * 0.8) out.push({ x, z, far });
    }
  }
  return out.sort((a, b) => a.far - b.far);
}
function whole(want: { x: number; z: number }[], at: Map<string, number>): void {
  expect(want.length).toBeGreaterThan(20);
  for (const w of want) expect(at.get(`${w.x.toFixed(2)}/${w.z.toFixed(2)}`) ?? 0, `${w.x} ${w.z}`).toBeGreaterThan(0.95);
}

describe('a meadow', () => {
  it('has no more tufts than it is given, on the ground and of its colour, and what is low is under deep snow', async () => {
    const land = landOf('grassland', 9, 0.45, 256), { piece, frame, run } = stand(land, spared('medium')), f = frame(10, 40, 0, 1.7);
    await run(f);
    const grass = drawn(piece).filter((d) => d.name.startsWith('grass')), tufts = grass.reduce((s, d) => s + d.n, 0);
    expect(tufts).toBeGreaterThan(500), expect(tufts).toBeLessThan(60000), expect(grass.reduce((s, d) => s + d.triangles, 0)).toBeLessThan(4e5), expect(grass.length).toBeLessThan(40), expect(grass.some((d) => d.casts)).toBe(false);
    const m = new THREE.Matrix4();
    for (const d of grass) for (let i = 0, state = d.mesh.geometry.getAttribute('state'); i < d.n; i += 37) {
      d.mesh.getMatrixAt(i, m);
      const [x, y, z] = [m.elements[12], m.elements[13], m.elements[14]], packed = state.getZ(i), rgb = [packed % 256, Math.floor(packed / 256) % 256, Math.floor(packed / 65536)].map((v) => (v / 255) ** 2), of = [...coverAt(land, x, z)].map(([id]) => surfaceInfo(SURFACE_IDS[id])).flatMap((k) => [new THREE.Color(k.color), new THREE.Color(k.varies)]);
      expect(Math.abs(y - groundAt(land, x, z))).toBeLessThan(0.12);
      expect(rgb[1]).toBeGreaterThan(Math.min(...of.map((c) => c.g)) * 0.6), expect(rgb[1]).toBeLessThan(Math.max(...of.map((c) => c.g)) * 1.5);
    }
    const low = (): number => drawn(piece).filter((d) => d.name.startsWith('stones')).reduce((s, d) => s + d.n, 0), bare = low();
    expect(bare).toBeGreaterThan(0);
    const { lying } = f.now;
    (f.now = { ...f.now, lying: { ...lying, snow: 2.5, line: -1e6 } }), await run(f), expect(low()).toBeLessThan(bare);
    (f.now = { ...f.now, lying }), await run(f), expect(low()).toBe(bare);
    piece.dispose();
  });
});

describe('a camera without perspective', () => {
  const land = landOf('grassland', 9, 0.45, 256), flat = (far: number, high: number, on = land): THREE.OrthographicCamera => {
    const c = new THREE.OrthographicCamera(-high * 0.8, high * 0.8, high / 2, -high / 2, 0.1, 4000), y = groundAt(on, 10, 20);
    c.position.set(10 + far * 0.5, y + far * 0.62, 20 + far * 0.6), c.lookAt(10, y, 20), c.updateMatrixWorld(), c.updateProjectionMatrix();
    return c;
  }, at = (c: THREE.Camera): THREE.Vector3 => standsAt(land, c, new THREE.Vector3());
  it('sees from as far as its picture is high, wherever it is put', () => {
    const y = groundAt(land, 10, 20), middle = new THREE.Vector3(10, y, 20);
    for (const high of [30, 60, 200]) for (const far of [150, 400, 900]) expect(Math.abs(at(flat(far, high)).distanceTo(middle) - high)).toBeLessThan(3);
    // (one that looks along the ground, as a game seen from the side does, finds none and is where it is)
    const side = new THREE.OrthographicCamera(-20, 20, 10, -10, 0.1, 60);
    side.position.set(0, land.high + 30, 50), side.updateMatrixWorld(), expect(at(side).distanceTo(side.position)).toBe(0);
  });
  it('has trees of one kind at one level all over its picture, for they are all of one size in it', async () => {
    const wood = landOf('parkland', 9, 0.6), { piece, frame, run } = stand(wood, spared('medium'));
    for (const high of [40, 60, 90]) {
      const c = flat(400, high, wood), levels = new Map<string, Set<number>>();
      await run({ ...frame(10, 20), camera: c as unknown as THREE.PerspectiveCamera, eye: standsAt(wood, c, new THREE.Vector3()) });
      // (a shape that is one beside another in the same place is a trunk with its leaves)
      for (const d of drawn(piece)) if (d.name.startsWith('trees') && d.n) ((k) => levels.set(k, (levels.get(k) ?? new Set()).add(d.lod)))(d.name.split('/')[1]);
      expect(levels.size).toBeGreaterThan(1);
      for (const [kind, l] of levels) expect([...l], `${kind}, ${high} m high`).toHaveLength(1);
    }
    piece.dispose();
  });
  it('has the shadows of trees all over its picture, however much of the land that shows', () => {
    for (const high of [40, 160, 400]) {
      const c = flat(700, high), eye = at(c), sight = new Sight();
      sight.look(c as unknown as THREE.PerspectiveCamera, new THREE.Vector3(0.6, 0.8, 0), qualityOf('low').shade, true, eye);
      for (const [x, y] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) {
        const p = new THREE.Vector3(x * high * 0.8, y * high * 0.5, -groundFar(land, c, x, y)).applyMatrix4(c.matrixWorld);
        expect(p.distanceTo(eye), `${high} m high, at ${x}, ${y}`).toBeLessThan(sight.dark), expect(sight.casts(p.x, p.y + 4, p.z, 3, 8, p.distanceTo(eye))).toBe(true);
      }
    }
    // (and one with perspective has them as far as the quality says)
    const sight = new Sight();
    sight.look(new THREE.PerspectiveCamera(), new THREE.Vector3(0.6, 0.8, 0), 90, true), expect(sight.dark).toBe(90);
  });
  it('has grass and near trees where it looks, though it stands far off', async () => {
    const { piece, frame, run } = stand(land, spared('medium')), count = async (eye: boolean): Promise<number> => {
      const c = flat(400, 40), f = { ...frame(10, 20), camera: c as unknown as THREE.PerspectiveCamera, ...(eye ? { eye: at(c) } : {}) };
      await run(f);
      return drawn(piece).filter((d) => d.name.startsWith('grass')).reduce((n, d) => n + d.n, 0);
    };
    expect(await count(false)).toBe(0), expect(await count(true)).toBeGreaterThan(300);
    piece.dispose();
  });
});

describe('shaders', () => {
  const compile = (m: THREE.Material): { vertexShader: string; fragmentShader: string } => {
    const lib = m.type === 'MeshDepthMaterial' ? THREE.ShaderLib.depth : THREE.ShaderLib.physical, s = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
    m.onBeforeCompile(s as never, null as never);
    return s;
  };
  it('take what is put into them: a line that is not there would throw', async () => {
    const { stage, piece, frame, run } = stand(landOf('grassland', 9, 0.45, 256), spared('medium')), f = frame(10, 40, 0, 1.7), keys = new Map<string, string>();
    await run(f);
    for (const d of drawn(piece)) for (const m of [d.mesh.material as THREE.Material, d.mesh.customDepthMaterial]) if (m) {
      const key = m.customProgramCacheKey(), { vertexShader: v, fragmentShader: t } = compile(m);
      expect(v).toContain('attribute vec4 state');
      // (three.js compiles the first of a name and takes it for all: a number of one kind's own written into the code would be every kind's)
      expect(keys.get(key) ?? v + t).toBe(v + t), keys.set(key, v + t);
    }
    expect([...keys.keys()].filter((k) => /grass|small|wood/.test(k)).length).toBeGreaterThan(2);
    // (a bole that turns with its leaves is a red one)
    expect([...keys.values()].some((code) => /vec4 turnA, turnB;[\s\S]*bole = isBole\([\s\S]*if \(bole\) turnA\.rgb = turnB\.rgb = diffuse;[\s\S]*if \(!bole\)\s*diffuseColor\.rgb \*= mix\(vec3\(1\.0\), uVaries/.test(code))).toBe(true);
    // few programs, however many the kinds
    expect(keys.size).toBeLessThan(26);
    const far = new Pictures(stage, null as never) as unknown as { material: THREE.Material; shadow: THREE.Material };
    expect(compile(far.material).fragmentShader).toContain('threeWays'), expect(compile(far.shadow).vertexShader).toContain('toward');
    piece.dispose();
  });
});
