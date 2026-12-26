// Who does the work of a view: workers that are given, made, or not to be had, jobs that fail, and a view that is done with while they run.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Maker } from '../src';
import { makeAway } from '../src/three/maker';
import { cardOf, rendererOn } from './support/gl';
import { small, rest, landOf, Game, Near, failing } from './support/viewed';

afterEach(() => vi.restoreAllMocks());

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
  for (const [kind, place, texture] of [['ground', 'meadow', 16], ['sheets', 'meadow', 16], ['rock', 'hills', 16], ['plant', 'hills', 16], ['leaf', 'meadow', 8], ['surface', 'meadow', 32]] as const) it(`(${kind}) is told of and holds nobody up`, async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {}), land = landOf(place), g = new Game(land, { maker: failing(land, kind), quality: { ...small('low'), texture } });
    await g.calm(), expect(said).toHaveBeenCalled(), g.view.dispose();
  }, 60000);
});

describe('ground whose picture failed', () => {
  it('has the plain colour of what lies there, and is not black', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // (what a surface is, a column to each: the last number of the first row says whether its picture is there, and one that is there and empty is black)
    const shown = async (maker?: Maker): Promise<number[][]> => {
      const g = await new Game(landOf('meadow'), { ...(maker ? { maker } : {}), quality: { ...small('low'), texture: 64 } }).calm(), ground = g.view.object.getObjectByName('ground')!.children.find((m) => (m as THREE.Mesh).isMesh && m.visible) as THREE.Mesh;
      const { data, width } = (g.r.properties.get(ground.material) as { uniforms: { uKinds: { value: THREE.DataTexture } } }).uniforms.uKinds.value.image as unknown as { data: Float32Array; width: number }, out: number[][] = [];
      for (let l = 0; data[l * 4]; l++) out.push([data[l * 4 + 3], ...data.slice((2 * width + l) * 4, (2 * width + l) * 4 + 3)]);
      return g.view.dispose(), out;
    };
    const none = await shown(failing(landOf('meadow'), 'surface')), all = await shown();
    expect(none.length).toBeGreaterThan(2), expect(none.every(([there, r, g, b]) => there === 0 && r + g + b > 0.02)).toBe(true), expect(all.every(([there]) => there === 1)).toBe(true);
  }, 60000);
});
