// What a view holds, after hours of a game: no more than after the first round of it. By itself, for it takes longest.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rectangle, withWorks } from '../src';
import { small, rest, landOf, Game } from './support/viewed';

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
