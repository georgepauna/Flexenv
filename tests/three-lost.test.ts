// A view whose card is lost and given back, or is another one: all is on it again that is drawn once and kept, and no more than that is sent.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LATTICE } from '../src';
import { cardOf, rendererOn } from './support/gl';
import { rest, landOf, Game } from './support/viewed';

afterEach(() => vi.restoreAllMocks());

describe('a card whose depth is told the other way round', () => {
  it('has all drawn on it as any other', async () => {
    const g = await new Game(landOf('hills'), {}, rendererOn(cardOf(), { reversedDepthBuffer: true })).calm();
    expect(g.r.capabilities.reversedDepthBuffer).toBe(true), expect(g.view.stats.things.pictures).toBeGreaterThan(0), g.view.dispose();
  }, 60000);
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
  it('is sent the ground of a faceted look whole, though one walked on while it was away: what had been sent before was black for good', async () => {
    const g = await new Game(landOf('meadow'), { look: 'lowpoly' }).calm(), gl = g.card.gl as unknown as Record<string, (...a: number[]) => void>, sent = new Set<number>(), own = gl.texSubImage3D, room = gl.texStorage3D;
    let depth = 0;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    g.card.lose();
    for (let i = 0; i < 24; i++) g.at(i * 4, 20 - i * 4), g.frame(), await rest();
    g.card.restore();
    // (width, depth: the pictures that facets are cut from have a point for each of a tile's)
    gl.texSubImage3D = (...a) => { if (a[5] === LATTICE + 1) for (let l = 0; l < a[7]; l++) sent.add(a[4] + l); own?.apply(gl, a); };
    gl.texStorage3D = (...a) => { if (a[3] === LATTICE + 1) depth = a[5]; room?.apply(gl, a); };
    await g.calm();
    expect(depth).toBeGreaterThan(1), expect(sent.size).toBe(depth), g.view.dispose();
  }, 60000);
  it('is sent nothing again for more or less asked of it, or another look: of what has layers there are a hundred megabytes at `ultra`', async () => {
    const g = await new Game(landOf('meadow'), { look: 'lowpoly' }).calm(), gl = g.card.gl as unknown as Record<string, (...a: number[]) => void>, own = gl.texSubImage3D, went = new Map<number, number>();
    gl.texSubImage3D = (...a) => { went.set(a[5], Math.max(went.get(a[5]) ?? 0, a[7])), own?.apply(gl, a); };
    g.view.setQuality({ ...g.view.quality, grass: 4 }), g.frame();
    expect(went.get(LATTICE + 1) ?? 0).toBeLessThan(64), g.view.setLook('toon'), await g.calm(), went.clear();
    g.view.setQuality({ ...g.view.quality, grass: 3 }), g.frame(), expect(went.get(16) ?? 0).toBe(0), g.view.dispose();
  }, 60000);
  it('has the sky painted again that a game\'s metal mirrors, also when it is another card', () => {
    const g = new Game(landOf('meadow')), painted = vi.spyOn(THREE.PMREMGenerator.prototype, 'fromEquirectangular');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    g.frame(0), g.frame(0), expect(painted).toHaveBeenCalledTimes(1);
    const was = g.view.environment;
    g.card.lose(), g.card.restore(), g.frame(0), g.frame(0), expect(painted).toHaveBeenCalledTimes(2), expect(g.view.environment).not.toBe(was);
    g.r = rendererOn(cardOf()), g.frame(0), g.frame(0), expect(painted).toHaveBeenCalledTimes(3), g.view.dispose();
  });
});
