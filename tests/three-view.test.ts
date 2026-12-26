// A view as a game holds it: shaders, order, odd frames, cameras, one thing by itself. Drawn on a card that
// draws nothing (`support/gl.ts`), so that what is made, kept and let go of can be counted.
import * as THREE from 'three';
import type { SunLight } from 'three/addons/lights/SunLight.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groundAt, plan, plantMesh, shape, thingsNear, withGone } from '../src';
import { View } from '../src/three';
import { lay } from '../src/three/batches';
import { massed } from '../src/three/ground';
import { groundFar, qualityOf, standsAt } from '../src/three/types';
import { cardOf, rendererOn } from './support/gl';
import { small, rest, landOf, found, Game } from './support/viewed';

afterEach(() => vi.restoreAllMocks());

describe('shaders', () => {
  it('are asked for before anything is drawn with them, and those of rain, of lightning and of the night while the sun shines', async () => {
    const card = cardOf(), g = new Game(landOf('hills'), {}, rendererOn(card)), own = card.gl.linkProgram.bind(card.gl), late: number[] = [];
    let links = 0;
    // (how many draws there were in this frame when a shader was made: each is waited for in the midst of the picture)
    card.gl.linkProgram = (p) => (links++, g.r.info.render.calls && late.push(g.r.info.render.calls), own(p));
    await g.calm(), late.length = links = 0;
    const goes = (...all: Parameters<View['set']>[0][]): void => all.forEach((s) => { g.view.set(s); for (let i = 0; i < 4; i++) g.frame(0.5); });
    goes({ weather: 'rain' }, { weather: 'snow' }, { weather: 'fog' }, { weather: 'storm' }, { weather: 'clear' }), expect(links).toBe(0);
    // (the ground throws a shadow by the moon that it did not by the sun, and what is made for shadows alone three.js makes when it is wanted)
    goes({ hour: 0 }, { hour: 12 }), expect(links).toBeLessThan(2);
    g.view.setLook('ink'), g.frame();
    // (but for the few for shadows)
    expect(links).toBeGreaterThan(8), expect(late.length).toBeLessThan(5), g.view.dispose();
  }, 60000);
});

describe('what hides something', () => {
  // (leaves and ground cost a card most, and in a jungle a frame took up to half as long again when they were painted in the order they had been made in: docs/BUDGETS.md)
  it('is drawn before it: what stands near, near grass, the ground, what is farther off, the game\'s own, and pictures of what is far', async () => {
    const g = await new Game(landOf('meadow'), { quality: { ...small('low'), plants: qualityOf('low').plants, far: qualityOf('low').far } }).calm(), house = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), ranks: number[] = [], { renderBufferDirect } = g.r;
    const rank = (name: string): number => ((plant) => (plant ? (/^(grass|small)/.test(name) ? [2, 2, 4] : [0, 1, 5])[Number(plant[1])] : /^[gc]\d+\//.test(name) ? 3 : name === 'house' ? 6 : name.startsWith('pictures/') ? 7 : -1))(/^\w+\/.*\/(\d)\/\d+$/.exec(name));
    (house.name = 'house'), (house.frustumCulled = false), g.scene.add(house);
    g.r.renderBufferDirect = (camera, scene, geometry, m, o, group) => {
      if (camera === g.camera && !m.transparent && !(m as THREE.MeshDepthMaterial).isMeshDepthMaterial && rank(o.name) >= 0) ranks.push(rank(o.name));
      renderBufferDirect.call(g.r, camera, scene, geometry, m, o, group);
    };
    g.frame();
    expect([...new Set(ranks)]).toEqual(expect.arrayContaining([2, 3, 4, 5, 6, 7])), expect(Math.min(...ranks)).toBeLessThan(2);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    g.view.dispose();
  }, 60000);
});

describe('odd frames', () => {
  it('leave a view as it was: no time since the last, no picture at all, a clock that jumps', async () => {
    const g = await new Game(landOf('meadow')).calm(), run = g.view.now.wind.run;
    g.view.update(g.r, g.scene, g.camera, NaN), expect(g.view.state.time).toBeGreaterThan(0), expect(Number.isFinite(g.view.now.wind.run)).toBe(true), expect(g.view.now.wind.run).toBe(run);
    g.r.setSize(0, 0), g.frame(), g.r.setSize(320, 200), g.view.update(g.r, g.scene, g.camera, 0.01, 1.8e9), g.view.update(g.r, g.scene, g.camera, 0.01, 0), g.frame();
    for (const [name, u] of Object.entries(g.view.air.uniforms)) if (typeof u.value === 'number') expect(Number.isFinite(u.value), name).toBe(true);
    g.view.dispose();
  });
  it('tell of a view that is moved, once', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {}), g = new Game(landOf('meadow'));
    g.frame(), expect(warned).not.toHaveBeenCalled();
    g.scene.position.x = 100, g.frame(), g.frame(), expect(warned).toHaveBeenCalledTimes(1), g.view.dispose();
  });
  it('draw an object of the game whose list of materials has a gap in it, as three.js does', async () => {
    const g = new Game(landOf('meadow')), m = new THREE.MeshStandardMaterial(), box = new THREE.Mesh(new THREE.BoxGeometry(), [m, m, undefined, m, m, m] as THREE.Material[]);
    g.scene.add(box), box.position.copy(g.camera.position).add(new THREE.Vector3(0, 0, -4)), expect(() => (g.frame(), g.frame())).not.toThrow();
    await expect(g.view.settle(g.r, g.scene, g.camera)).resolves.toBeUndefined();
    // (and whatever does throw leaves the renderer's own count as it was)
    box.onBeforeRender = () => { throw new Error('a fault of the game'); };
    expect(() => g.frame()).toThrow(/a fault of the game/), expect(g.r.info.autoReset).toBe(true), g.view.dispose();
  });
});

describe('a camera without perspective, wherever it is put', () => {
  const land = landOf('hills'), mid = new THREE.Vector3(10, groundAt(land, 10, 20), 20), flat = (far: number, high: number): THREE.OrthographicCamera => {
    const c = new THREE.OrthographicCamera(-high * 0.8, high * 0.8, high / 2, -high / 2, 0.1, 4000);
    c.position.set(1, 1.1, 0.8).normalize().multiplyScalar(far).add(mid), c.lookAt(mid), c.updateMatrixWorld(), c.updateProjectionMatrix();
    return c;
  };
  it('has shadows all over its picture, as fine from 1500 m as from 60', () => {
    const g = new Game(land, { quality: { ...small('low'), shadow: 1024, shade: 90 } }), fine: number[] = [];
    for (const far of [60, 110, 400, 1500]) {
      const c = flat(far, 40), way = c.getWorldDirection(new THREE.Vector3());
      g.view.update(g.r, g.scene, c, 0.03), g.scene.updateMatrixWorld();
      const sun = g.scene.getObjectsByProperty('isSunLight', true)[0] as SunLight, s = sun.shadow as SunLight['shadow'] & { _cascadeData: THREE.Vector4[] };
      s.updateMatrices(sun, c);
      for (const [x, z] of [[0, 0], [20, 10], [-14, 12], [4, -22], [-8, -8]]) {
        const p = new THREE.Vector3(mid.x + x, groundAt(land, mid.x + x, mid.z + z), mid.z + z), deep = p.clone().sub(c.position).dot(way), which = s._cascadeData.findIndex((d) => deep >= d.x && deep < d.y);
        expect(which, `${far} m off, at ${x}, ${z}: ${deep}`).toBeGreaterThanOrEqual(0);
        const q = p.applyMatrix4(s.getMatrix(which)).toArray();
        expect(Math.min(...q), `${far} m off`).toBeGreaterThan(0), expect(Math.max(...q), `${far} m off`).toBeLessThan(1);
      }
      fine.push((s.getCamera(1).right - s.getCamera(1).left) / 1024);
    }
    expect(Math.max(...fine)).toBeLessThan(Math.min(...fine) * 1.35), g.view.dispose();
    // (and one with perspective beside it has them as ever)
    const h = new Game(land, { quality: { ...small('low'), shadow: 1024, shade: 90 } });
    h.view.update(h.r, h.scene, flat(400, 40), 0.03), h.view.update(h.r, h.scene, h.camera, 0.03);
    expect((h.scene.getObjectsByProperty('isSunLight', true)[0] as SunLight).shadow.camera.far).toBe(90), h.view.dispose();
  });
  it('has shadows on all the ground it shows, seen from any height, high and low land alike, and whatever its `near`', () => {
    const steep = shape(plan({ place: 'gorge', seed: 3, size: 1024, use: false }).model), g = new Game(steep, { quality: { ...small('low'), shadow: 1024, shade: 90 } });
    for (const near of [0.1, 150, -800]) for (const high of [40, 200]) for (const up of [90, 50, 25]) {
      const c = new THREE.OrthographicCamera(-high * 0.8, high * 0.8, high / 2, -high / 2, near, 3000), at = new THREE.Vector3(20, groundAt(steep, 20, -40), -40), a = (up * Math.PI) / 180;
      c.position.set(Math.cos(a) * 0.6, Math.sin(a), Math.cos(a) * 0.8).multiplyScalar(700).add(at), up === 90 && c.up.set(0, 0, -1), c.lookAt(at), c.updateMatrixWorld();
      g.view.update(g.r, g.scene, c, 0.03), g.scene.updateMatrixWorld();
      const sun = g.scene.getObjectsByProperty('isSunLight', true)[0] as SunLight, s = sun.shadow as SunLight['shadow'] & { _cascadeData: THREE.Vector4[] }, way = c.getWorldDirection(new THREE.Vector3());
      s.updateMatrices(sun, c);
      let all = 0, dark = 0;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const deep = groundFar(steep, c, i / 3.2, j / 3.2), p = new THREE.Vector3((i / 3.2) * high * 0.8, (j / 3.2) * (high / 2), -deep).applyMatrix4(c.matrixWorld);
        expect(Math.abs(p.y - groundAt(steep, p.x, p.z))).toBeLessThan(1.5), expect(p.clone().sub(c.position).dot(way)).toBeCloseTo(deep, 3);
        const which = s._cascadeData.findIndex((d) => deep >= d.x && deep < d.y), q = which < 0 ? [-1] : p.applyMatrix4(s.getMatrix(which)).toArray();
        all++, (dark += +(Math.min(...q) > 0 && Math.max(...q) < 1));
      }
      expect(dark / all, `${high} m high, seen from ${up} degrees up, near ${near}`).toBeGreaterThan(0.97);
    }
    g.view.dispose();
  }, 30000);
  it('has rain all over it, and is told of those who walk in it and not of those near the camera', () => {
    const g = new Game(land);
    g.view.set({ weather: 'rain' });
    for (const [far, high] of [[60, 40], [400, 40], [400, 120]]) {
      const c = flat(far, high), frame = (): void => {
        for (let i = 0; i < 8; i++) g.view.tread(mid.x + i * 0.3, mid.z, 0.4), g.view.tread(c.position.x + i * 0.3, c.position.z, 0.4);
        g.view.update(g.r, g.scene, c, 0.03);
      };
      frame();
      // (what falls, before all the ground that is seen; and where it comes down, on it)
      const all = [...found(g.scene)].filter((x) => x.uNear && x.uBox && x.uAt), [falls, lands] = [Math.max, Math.min].map((most) => ((far) => all.find((x) => (x.uMid.value as THREE.Vector3).distanceTo(mid) === far)!)(most(...all.map((x) => (x.uMid.value as THREE.Vector3).distanceTo(mid)))));
      expect((lands.uMid.value as THREE.Vector3).distanceTo(mid)).toBeLessThan(1), expect(falls.uBox.value * 0.8, `${high} m high`).toBeGreaterThan(Math.hypot(high, high * 1.6) * 0.95), expect(falls.uBox.value).toBeLessThan(high * 4);
      // (the map of where it comes down has 64 rows, and a slow machine makes one of them a frame: until it is whole the old one is seen)
      const w = lands.uWide.value as number, map = lands.uPatchAt.value as THREE.Vector4;
      for (let k = 0; k < 64 && 1 / map.z < w; k++) frame();
      const { x: x0, y: z0, z: one } = map;
      expect(w * 0.8, `splashes, ${high} m high`).toBeGreaterThan(Math.hypot(high, high * 1.6) * 0.95), expect(Math.min(mid.x - x0, mid.z - z0)).toBeGreaterThan(w / 2 - 1), expect(Math.max(mid.x - x0, mid.z - z0)).toBeLessThan(1 / one - w / 2 + 1);
      const at = (falls.uMid.value as THREE.Vector3).clone().applyMatrix4(c.matrixWorldInverse.copy(c.matrixWorld).invert());
      expect(Math.hypot(at.x, at.y)).toBeLessThan(1);
      if (far > 100) for (const y of [-0.95, 0, 0.95]) expect(groundFar(land, c, 0, y), `at ${y} of ${high} m`).toBeGreaterThan(-at.z - high * 0.1);
      const treads = g.view.air.uniforms.uTread.value as THREE.Vector4[];
      expect(treads.filter((t) => t.z > 0 && Math.hypot(t.x - mid.x, t.y - mid.z) < 5)).toHaveLength(8);
    }
    g.view.dispose();
  });
  it('looks at the middle of its own picture where that is a part of a larger one, and at what is near by where it looks along the ground', () => {
    const c = flat(300, 60), eye = new THREE.Vector3(), seen = new THREE.Vector3(), part = flat(300, 60);
    // (the lowest of nine)
    part.setViewOffset(960, 600, 320, 400, 320, 200), part.updateProjectionMatrix(), standsAt(land, part, eye, seen);
    const want = new THREE.Vector3(0, -20, -groundFar(land, c, 0, -2 / 3)).applyMatrix4(c.matrixWorld);
    expect(seen.distanceTo(want)).toBeLessThan(0.7), expect(eye.distanceTo(seen)).toBeCloseTo(20, 5);
    const side = new THREE.OrthographicCamera(-32, 32, 20, -20, 0.1, 4000);
    side.position.set(0, land.high + 15, 150), side.updateMatrixWorld(), standsAt(land, side, eye, seen);
    expect(seen.y).toBeCloseTo(side.position.y, 5), expect(eye.distanceTo(seen)).toBeCloseTo(40, 5), expect(150 - seen.z).toBeLessThan(groundFar(land, side, 0, -1) + 81);
  });
});

describe('woods past where trees are drawn', () => {
  it('have the colours that their trees have in this look, bare ones in winter too', async () => {
    const g = new Game(landOf('hills'), { state: { hour: 12, day: 20, weather: 'clear' } }), one = new THREE.Color();
    await g.calm();
    const ground = g.view.object.getObjectByName('ground')!.children.find((m) => (m as THREE.Mesh).isMesh && m.visible) as THREE.Mesh, seen = (g.r.properties.get(ground.material) as { uniforms: { uWoods: { value: THREE.DataTexture } } }).uniforms.uWoods.value.image.data as unknown as Float32Array;
    g.land.model.kinds.forEach((k, n) => {
      const own = k.stand.trees.map(([id]) => plantMesh(id, 0, { look: g.view.look, lod: 2 }).paints).flatMap((all) => ((p) => (p.turns ? [...p.turns.map((c) => c!), p.varies!] : [p.color, p.varies ?? p.color]))(all.leaves ?? Object.values(all)[0])).map((c) => one.set(c).toArray());
      // (on the mean they are half way to what each may vary to, which is lighter)
      if (own.length) for (let i = 0; i < 3; i++) expect(seen[n * 4 + i], `kind ${n}`).toBeGreaterThan(0), expect(seen[n * 4 + i], `kind ${n}`).toBeLessThanOrEqual(Math.max(...own.map((c) => c[i])) * 1.4);
    });
    g.view.dispose();
  }, 60000);
});

describe('a grove that one point of the ground stands for', () => {
  it('is told from a wood, or it would be raised to a pointed tent; and two tiles that meet agree on it', () => {
    // two tiles of 8 m squares side by side, and what the trees over a place shut out: a wood in the north, and two trees by themselves, one of them where the tiles meet
    const m = 65, half = 33, over = (x: number, z: number): number => (z < 100 ? 230 : (x === 640 && z === 320) || (x === 512 && z === 320) ? 230 : 0);
    const [west, east] = [0, 512].map((x0) => {
      const position = new Float32Array(m * m * 3), place = new Uint8Array(m * m * 4), wood = new Uint8Array(m * m * 4);
      for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k++) position.set([x0 + i * 8, 0, j * 8], k * 3), (place[k * 4 + 3] = over(x0 + i * 8, j * 8));
      return massed({ position, place, wood }, m, x0, 0, 8), (i: number, j: number): number => wood[(j * 2 * m + i * 2) * 4 + 2] / 255;
    });
    // (0.2 is where its height begins to rise, 0.5 where it is all there)
    expect(east(8, 20)).toBeLessThan(0.2), expect(east(8, 3)).toBeGreaterThan(0.5), expect(east(8, 6)).toBeGreaterThan(0.5), expect(east(8, 12)).toBe(0), expect(east(0, 20)).toBeLessThan(0.45);
    for (let j = 0; j < half; j++) expect(west(half - 1, j), `${j}`).toBe(east(0, j));
  });
});

describe('one thing by itself', () => {
  it('stands as the land has it, in the look of the view, and goes with the game or with the view', async () => {
    const g = await new Game(landOf('hills')).calm(), one = thingsNear(g.land, 'trees', 0, 0, 120)[0], got = g.view.thing(one, 1);
    for (let i = 0; i < 40; i++) g.frame(), await rest();
    const t = await got, meshes = (): THREE.Mesh[] => t.children as THREE.Mesh[], had = meshes().map((m) => m.material);
    const as = new Float32Array(16);
    lay(as, 0, 0, 0, 0, one.turn, one.scale, one.lean?.[0] ?? 0, one.lean?.[1] ?? 0);
    expect(t.position.toArray()).toEqual([...one.at]), expect(meshes().length).toBeGreaterThan(0), expect([...(meshes()[0] as THREE.InstancedMesh).instanceMatrix.array]).toEqual([...as]), g.scene.add(t);
    // felled: the land goes on without it, and the thing stays
    g.view.change(withGone(g.land, [{ layer: 'trees', at: [one.at[0], one.at[2]] }])), await g.calm(), expect(t.children.length).toBeGreaterThan(0);
    g.view.setLook('lowpoly'), await g.calm(), expect(meshes().length).toBeGreaterThan(0), expect(meshes().some((m) => had.includes(m.material))).toBe(false);
    t.removeFromParent(), t.dispose(), expect(t.children.length).toBe(0);
    const stone = g.view.thing({ kind: 'boulder' }, 2);
    await g.calm(), expect((await stone).children.length).toBeGreaterThan(0), g.view.dispose(), expect((await stone).children.length).toBe(0), expect(g.r.info.memory.geometries).toBe(0);
  }, 60000);
});
