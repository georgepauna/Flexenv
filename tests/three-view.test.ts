// A view as a game holds it: for hours, through every look and quality, with its card lost and given back, with others beside it
// and after it. Drawn on a card that draws nothing (`support/gl.ts`), so that what is made, kept and let go of can be counted.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groundAt, makeHere, plan, plantMesh, rectangle, shape, thingsNear, withGone, withWorks, type Land, type Maker } from '../src';
import { answerer, type Told } from '../src/make';
import { View, type ViewOptions } from '../src/three';
import { lay } from '../src/three/batches';
import { makeAway, type WorkerLike } from '../src/three/maker';
import { qualityOf, type Quality } from '../src/three/types';
import { cardOf, rendererOn, type Card } from './support/gl';

/** The same machine in a world a few times smaller, with small pictures. */
const small = (id: string): Quality => ((q) => ({ ...q, texture: 16, far: q.far / 8, plants: q.plants.map((d) => d / 5) as [number, number, number], grass: q.grass / 5, ground: q.ground / 4, spare: 40 }))(qualityOf(id));
const kept = new Map<string, Land>(), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const landOf = (place: 'hills' | 'meadow'): Land => {
  if (!kept.has(place)) kept.set(place, shape(plan({ place, seed: 2, size: 256, use: false }).model));
  return kept.get(place)!;
};
class Game {
  card: Card = cardOf();
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 9000);
  view: View;
  readonly land: Land;
  constructor(land: Land, o: ViewOptions = {}, r?: THREE.WebGLRenderer) {
    (this.land = land), (this.r = r ?? rendererOn(this.card)), (this.view = new View(land, { quality: small('low'), look: 'natural', state: { hour: 11, day: 180, weather: 'clear' }, ...o })), this.scene.add(this.view.object), this.at(0, 20);
  }
  at(x: number, z: number, up = 1.7, way = 0): this {
    this.camera.position.set(x, groundAt(this.land, x, z) + up, z), this.camera.rotation.set(-0.05, way, 0, 'YXZ'), this.camera.updateMatrixWorld();
    return this;
  }
  frame(dt = 1 / 30): void {
    this.view.update(this.r, this.scene, this.camera, dt), this.view.render(this.r, this.scene, this.camera);
  }
  /** Until all is made and nothing fades any more. */
  async calm(): Promise<this> {
    for (let i = 0, calm = 0; calm < 12; i++) {
      if (i > 4000) throw new Error(`it never comes to rest: ${this.view.stats.waiting} jobs wait`);
      this.frame(0.1), await rest(), (calm = this.view.ready ? calm + 1 : 0);
    }
    return this;
  }
  get held(): { geometries: number; textures: number; programs: number } {
    return { ...this.r.info.memory, programs: this.r.info.programs!.length };
  }
}
/** A worker with nothing between but what a worker's messages go through. */
class Near implements WorkerLike {
  private hears = new Map<string, Set<(e: Event) => void>>();
  private answer = answerer();
  ended = 0;
  most = 0;
  private has = 0;
  private slow: number;
  constructor(slow = 0) {
    this.slow = slow;
  }
  postMessage(m: unknown): void {
    const told = structuredClone(m) as Told;
    if ('id' in (told as object)) this.most = Math.max(this.most, ++this.has);
    setTimeout(() => {
      const a = this.answer(told);
      if (a) this.has--, this.hears.get('message')?.forEach((f) => f({ data: structuredClone(a.answer, { transfer: a.hand as ArrayBuffer[] }) } as unknown as Event));
    }, this.slow);
  }
  addEventListener(what: string, f: (e: Event) => void): void {
    (this.hears.get(what) ?? this.hears.set(what, new Set()).get(what)!).add(f);
  }
  removeEventListener(what: string, f: (e: Event) => void): void {
    this.hears.get(what)?.delete(f);
  }
  terminate(): void {
    this.ended++;
  }
  get ears(): number {
    return [...this.hears.values()].reduce((n, x) => n + x.size, 0);
  }
}
/** A maker whose jobs of a kind fail. */
const failing = (land: Land, kind: string): Maker => {
  const m = makeHere(land, () => performance.now()), ask = m.ask.bind(m) as (k: string, a: unknown, n: unknown) => Promise<unknown>;
  m.ask = ((k: string, a: unknown, n: unknown) => (k === kind ? Promise.reject(new Error(`no ${kind} today`)) : ask(k, a, n))) as Maker['ask'];
  return m;
};
afterEach(() => vi.restoreAllMocks());

describe('what a view holds', () => {
  it('is no more after many rounds of looks, qualities, hours and works than after the first', async () => {
    const g = new Game(landOf('hills')), works = withWorks(g.land, [{ id: 'yard', kind: 'level', outline: rectangle([20, 20], 40, 30), skirt: 6 }]), all: Game['held'][] = [];
    await g.calm();
    for (let n = 0; n < 2; n++) {
      for (const look of ['lowpoly', 'real', 'natural']) g.view.setLook(look), g.frame(), await rest(), g.frame();
      for (const [i, q] of ['phone', 'medium', 'low'].entries()) g.view.setQuality(small(q)), g.view.set({ hour: i * 8, weather: (['snow', 'storm', 'clear'] as const)[i] }), g.frame(), await rest(), g.frame();
      g.view.change(works), g.frame(), await rest(), g.frame(), g.view.change({ land: g.land, dirty: works.dirty }), g.view.set({ hour: 11, day: 180, weather: 'clear' }), await g.calm(), all.push(g.held);
    }
    // (what was asked for and drawn before a look was passed by goes by the clock, and some of it is kept; what is lost sight of at each of the six changes would be six more at the least)
    expect(all[1].geometries).toBeLessThanOrEqual(all[0].geometries * 1.05), expect(all[1].textures).toBeLessThanOrEqual(all[0].textures + 5), expect(all[1].programs).toBeLessThanOrEqual(all[0].programs + 5);
    g.view.dispose(), expect(g.held.geometries).toBe(0), expect(g.held.programs).toBe(0);
  }, 90000);
  it('goes with it, also when jobs were still to be done, and the next view finds the card as the first did', async () => {
    const g = new Game(landOf('hills')), r = g.r, held: number[] = [];
    g.frame(), await rest(), g.frame(), g.view.dispose(), await rest();
    expect(r.info.memory.geometries).toBe(0), expect(r.info.programs!.length).toBe(0);
    for (let n = 0; n < 2; n++) {
      const next = await new Game(landOf('hills'), {}, r).calm();
      next.view.dispose(), expect(r.info.memory.geometries).toBe(0), expect(r.info.programs!.length).toBe(0), held.push(r.info.memory.textures);
    }
    expect(held[1]).toBe(held[0]);
  }, 60000);
});

describe('a view that is done with', () => {
  it('ends its loading screen, does nothing more and may be told so twice', async () => {
    const g = new Game(landOf('meadow'), { worker: () => new Near(5) }), loading = g.view.settle(g.r, g.scene, g.camera);
    await rest(), g.view.dispose(), await loading;
    const { calls } = g.r.info.render;
    g.frame(), g.view.dispose(), expect(g.r.info.render.calls).toBe(calls), expect(g.r.info.memory.geometries).toBe(0);
  });
});

describe('workers', () => {
  it('that were given serve one view after another; those a function made go with theirs', async () => {
    const mine = [new Near(), new Near()], made: Near[] = [], r = rendererOn(cardOf());
    for (let n = 0; n < 2; n++) {
      const g = await new Game(landOf('meadow'), { worker: mine }, r).calm();
      expect(g.view.stats.things.level.length + g.view.stats.things.pictures).toBeGreaterThan(0);
      g.view.dispose(), expect(mine.map((w) => [w.ended, w.ears])).toEqual([[0, 0], [0, 0]]);
    }
    const g = new Game(landOf('meadow'), { worker: () => (made.push(new Near()), made[made.length - 1]) }, r);
    g.frame(), g.view.dispose(), expect(made.length).toBeGreaterThan(0), expect(made.every((w) => w.ended === 1)).toBe(true);
  }, 60000);
  it('are not shared by two views at once, who would take each other\'s answers', () => {
    const w = new Near(), a = makeAway(w, landOf('meadow'));
    expect(() => makeAway(w, landOf('hills'))).toThrow(/at work for another view/);
    a.dispose(), makeAway(w, landOf('hills')).dispose();
  });
  it('that a page may not have are done without', async () => {
    const said: string[] = [], m = makeAway(() => { throw new Error('not here'); }, landOf('meadow'), { onFail: (w) => said.push(w) }), got = m.ask('strew', { layer: 'trees', px: 0, pz: 0 }, 1);
    m.run(performance.now() + 1000), expect((await got).count).toBeGreaterThanOrEqual(0), expect(said[0]).toContain('not here');
    const none = makeAway([], landOf('meadow')), also = none.ask('strew', { layer: 'trees', px: 0, pz: 0 }, 1);
    none.run(performance.now() + 1000), expect((await also).count).toBeGreaterThanOrEqual(0), m.dispose(), none.dispose();
  });
  it('have many quick jobs at once and few slow ones, or they would stand idle for most of a frame', async () => {
    const quick = new Near(5), slow = new Near(5), a = makeAway(quick, landOf('meadow')), b = makeAway(slow, landOf('meadow'));
    const all = [...Array.from({ length: 20 }, (_, i) => a.ask('strew', { layer: 'trees', px: i % 4, pz: i >> 2 }, i)), ...Array.from({ length: 5 }, (_, i) => b.ask('leaf', { shape: 'beech', size: 16, style: 'flat' }, i))];
    a.run(0), b.run(0), await Promise.all(all), expect(quick.most).toBe(8), expect(slow.most).toBe(2), a.dispose(), b.dispose();
  });
});

describe('a job that fails', () => {
  // (pictures are kept from view to view: those that fail are of a size nobody asked for before)
  for (const [kind, place, texture] of [['ground', 'meadow', 16], ['sheets', 'meadow', 16], ['rock', 'hills', 16], ['leaf', 'meadow', 8], ['surface', 'meadow', 32]] as const) it(`(${kind}) is told of and holds nobody up`, async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {}), land = landOf(place), g = new Game(land, { maker: failing(land, kind), quality: { ...small('low'), texture } });
    await g.calm(), expect(said).toHaveBeenCalled(), g.view.dispose();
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
});

describe('a card that is lost and given back', () => {
  it('has all drawn on it again that is drawn once and kept', async () => {
    const g = await new Game(landOf('meadow')).calm(), drawn = (): number => { let n = 0; const own = g.r.setRenderTarget.bind(g.r); g.r.setRenderTarget = (...a) => (a[0] && n++, own(...a)); g.frame(0), (g.r.setRenderTarget = own); return n; };
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const quiet = drawn(), was = g.held;
    for (let i = 0; i < 3; i++) g.card.lose(), g.frame(), g.card.restore(), g.frame(0);
    expect(g.view.ready).toBe(false), await g.calm();
    expect(drawn()).toBe(quiet), expect(g.held.geometries).toBeLessThanOrEqual(was.geometries), expect(g.held.geometries).toBeGreaterThan(was.geometries * 0.7), expect(g.view.stats.things.pictures).toBeGreaterThan(0);
    g.view.dispose();
  }, 60000);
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
