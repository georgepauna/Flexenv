// The makers: a worker gives to the last byte what this thread gives, jobs come in the order they are wanted, and what a
// tile of ground carries for a shader is what the rules of the land and the sky say of it.
import { MeshStandardMaterial, PerspectiveCamera, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { bringOwn, groundAt, LATTICE, leafPicture, lookOf, now, packLand, plan, plantMesh, puddleAt, rectangle, rockMesh, shape, snowAt, stateOf, strew, surfaceMaps, tilesFor, withWorks, type Land, type Mesh } from '../src';
import { answerer, changeFrom, doJob, makeHere, Queue, type Answer, type JobKind, type Jobs, type Told } from '../src/make';
import { countryAt, strewAround } from '../src/mesh/around';
import { countryTiles } from '../src/mesh/country';
import { aroundOf, tileRect, topLevel } from '../src/mesh/ground';
import { sheetsOf } from '../src/mesh/sheets';
import { FOLD, RAGGED, type GroundTile } from '../src/mesh/tile';
import { LEVEL } from '../src/sky/lying';
import { shadeOfHills } from '../src/three/light';
import { dress, makeAir } from '../src/three/air';
import { groundView } from '../src/three/ground';
import { groundMore } from '../src/three/groundshader';
import { makeAway, type WorkerLike } from '../src/three/maker';
import { qualityOf, type Frame, type Stage } from '../src/three/types';

const small = shape(plan({ place: 'hills', seed: 3, size: 256 }).model), isle = shape(plan({ place: 'island', seed: 2, size: 512 }).model), look = lookOf('natural');
const lists = (v: unknown, out: ArrayBufferView[] = []): ArrayBufferView[] => (ArrayBuffer.isView(v) ? out.push(v) : v && typeof v === 'object' && Object.values(v).forEach((x) => lists(x, out)), out);
/** What a message is on the other side: copied, and what was handed over gone from here. */
const sent = <T>(v: T, hand: ArrayBuffer[] = []): T => structuredClone(v, { transfer: hand });
const JOBS: { [K in JobKind]: Jobs[K]['ask'][] } = {
  ground: [{ tile: { level: 0, i: 0, j: -1 } }, { tile: { level: 1, i: -1, j: 0 }, wood: true }, { tile: { level: 0, i: 2, j: 0 }, past: true }], country: [{ tile: { level: 2, i: 1, j: 0 } }, { tile: { level: 3, i: 2, j: 0 }, past: true }], rim: [{}], water: [{ tile: { level: 0, i: 0, j: 0 } }, { tile: { level: 2, i: 0, j: 0 } }],
  sheets: [{ tile: { level: 0, i: 0, j: 0 } }, { tile: { level: -1, i: 1, j: 0 } }, { tile: { level: -2, i: 0, j: 0 } }],
  strew: [{ layer: 'trees', px: 0, pz: 0 }, { layer: 'trees', px: 3, pz: 1 }], strewn: [{ layers: ['trees', 'rocks'], px: 0, pz: -1 }], plant: [{ species: 'oak', variant: 1, lod: 1, look }], rock: [{ form: 'boulder', variant: 0, stone: 'granite', lod: 1, look }],
  surface: [{ id: 'grass', size: 32, style: 'real' }], leaf: [{ shape: 'oak', size: 32, style: 'real' }],
};
/** A worker with nothing between but what a worker's messages go through. */
class Near implements WorkerLike {
  static all: Near[] = [];
  told: Told[] = [];
  ended = false;
  private hears: Record<string, ((e: never) => void)[]> = {};
  private answer = answerer();
  private breaks: number;
  constructor(breaks = Infinity) {
    (this.breaks = breaks), Near.all.push(this);
  }
  postMessage(m: unknown): void {
    const t = sent(m) as Told;
    this.told.push(t);
    setTimeout(() => {
      if (this.ended) return;
      if (this.told.length > this.breaks) return this.hears.error?.forEach((f) => f({ message: 'gone' } as never));
      const a = this.answer(t);
      if (a) this.hears.message?.forEach((f) => f({ data: sent(a.answer, a.hand) } as never));
    });
  }
  addEventListener(type: string, does: (e: never) => void): void {
    (this.hears[type] ??= []).push(does);
  }
  terminate(): void {
    this.ended = true;
  }
}

describe('a worker', () => {
  it('gives every kind of job to the last byte as this thread does, and again when asked again', () => {
    const answer = answerer();
    expect(answer(sent({ land: packLand(small) }))).toBeNull();
    let id = 0;
    for (const kind of Object.keys(JOBS) as JobKind[]) for (const ask of JOBS[kind]) for (let again = 0; again < 2; again++) {
      const a = answer(sent({ id: ++id, kind, ask }))!, got = sent(a.answer, a.hand) as Answer;
      expect(got.failed).toBeUndefined();
      expect(got.id).toBe(id);
      expect(got.gives, kind).toEqual(doJob(small, kind, ask as never));
      // all of its lists were handed over, not copied: none is left on the other side
      for (const l of lists(a.answer.gives)) expect(l.byteLength).toBe(0);
    }
  });
  it('is told of a change by what is other, and then has the same land', () => {
    const works = [{ id: 'a', kind: 'level' as const, outline: rectangle([20, 10], 14, 10, 0.3), skirt: 0, wall: 'limestone' }, { id: 'b', kind: 'cover' as const, outline: rectangle([-30, 0], 8, 8, 0), y: 20, height: 5 }];
    const one = withWorks(small, works.slice(0, 1)).land, two = withWorks(one, works).land, answer = answerer(), tile = { level: 0, i: 0, j: 0 };
    answer(sent({ land: packLand(small) }));
    for (const [was, is] of [[small, one], [one, two]] as const) {
      const told = changeFrom(was, is);
      // (the rasters of the place are not among it, and what was laid before goes by its number)
      expect(lists('part' in told ? told.part : {}).reduce((s, l) => s + l.byteLength, 0)).toBeLessThan(1000);
      answer(sent(told));
      expect(sent(answer({ id: 1, kind: 'ground', ask: { tile } })!.answer).gives).toEqual(doJob(is, 'ground', { tile }));
    }
  });
  it('tells why when a job fails', () => {
    const answer = answerer();
    answer({ land: packLand(small) });
    expect(answer({ id: 4, kind: 'rock', ask: { form: 'nosuch', variant: 0, stone: 'granite', lod: 0, look } })!.answer).toMatchObject({ id: 4, failed: expect.stringContaining('nosuch') });
  });
});

describe('the queue', () => {
  it('gives the nearest first, by where the eye is now, and drops what nobody wants', () => {
    const q = new Queue(), near = new Map([['a', 3], ['b', 1], ['c', 2], ['d', 2]]), done: string[] = [];
    for (const k of near.keys()) q.add({ kind: 'rim', ask: {}, near: () => near.get(k)!, give: () => done.push(k), fail: () => 0 });
    q.next()!.give(0 as never), expect(done).toEqual(['b']);
    near.set('a', 0), near.set('d', Infinity), q.sort();
    for (let j = q.next(); j; j = q.next()) j.give(0 as never);
    expect(done).toEqual(['b', 'a', 'c']);
    expect(q.length).toBe(0);
  });
  it('does here one job at the least and stops when the time is up', async () => {
    let t = 0;
    const m = makeHere(small, () => t++), got: number[] = [];
    for (let i = 0; i < 5; i++) void m.ask('water', { tile: { level: 2, i: 0, j: 0 } }, i).then(() => got.push(i));
    m.run(-1), await new Promise((r) => setTimeout(r)), expect(got).toEqual([0]);
    m.run(t + 2), await new Promise((r) => setTimeout(r)), expect(got.length).toBeGreaterThan(1), expect(m.waiting).toBe(5 - got.length);
  });
});

describe('makers away', () => {
  const rest = async (m: { waiting: number; run(t: number): void }): Promise<void> => {
    for (let i = 0; i < 2000 && m.waiting; i++) m.run(Infinity), await new Promise((r) => setTimeout(r));
  };
  it('share jobs among several, and give what is done here', async () => {
    Near.all = [];
    const m = makeAway(() => new Near(), small, { workers: 3 }), tiles = tilesFor(small, [0, 30, 0], 64), got = new Map<number, unknown>();
    tiles.forEach((tile, i) => void m.ask('ground', { tile }, i).then((g) => got.set(i, g)));
    await rest(m);
    expect(Near.all.length).toBe(3);
    for (const w of Near.all) expect(w.told.length).toBeGreaterThan(1);
    tiles.forEach((tile, i) => expect(got.get(i)).toEqual(doJob(small, 'ground', { tile })));
    m.dispose(), expect(Near.all.every((w) => w.ended)).toBe(true);
  });
  it('ask again for what was made of a land that has changed meanwhile', async () => {
    const m = makeAway(new Near(), small), { land } = withWorks(small, [{ id: 'a', kind: 'level', outline: rectangle([20, 10], 14, 10, 0.3), skirt: { slope: 30 }, y: 40 }]), tile = { level: 0, i: 0, j: 0 };
    let got: GroundTile | null = null;
    void m.ask('ground', { tile }, 1).then((g) => (got = g));
    await Promise.resolve(), await Promise.resolve(), m.change(land), await rest(m);
    expect(got).toEqual(doJob(land, 'ground', { tile })), expect(got).not.toEqual(doJob(small, 'ground', { tile }));
  });
  it('fall back on this thread when a worker breaks, and lose no job', async () => {
    const said: string[] = [], m = makeAway(() => new Near(3), small, { workers: 2, onFail: (w) => said.push(w) }), got: number[] = [];
    for (let i = 0; i < 9; i++) void m.ask('water', { tile: { level: 2, i: 0, j: 0 } }, i).then(() => got.push(i));
    await rest(m);
    expect(said).toEqual(['gone']), expect(got.sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('art of a project\'s own', () => {
  it('stands in for what the rules draw, where it has something, and leaves sizes alone', async () => {
    const red = (size: number): Uint8Array => new Uint8Array(size * size * 4).fill(200), was = { surface: surfaceMaps('chitin', { size: 16, style: 'ink' }), other: plantMesh('oak', 0, { look, lod: 2 }) };
    const mine: Mesh = { groups: [], paints: {}, triangles: 7, lod: 0 };
    bringOwn({
      surfaces: { chitin: ({ size, style }) => (style === 'real' ? { color: red(size), detail: red(size) } : null) }, leaves: { 'a leaf of mine': ({ size }) => ({ color: red(size), ways: red(size) }) },
      plants: { stump: (_, { lod }) => (lod === 0 ? mine : null) }, rocks: { spire: (_variant, stone) => (stone === 'chalk' ? mine : null) },
    });
    const real = surfaceMaps('chitin', { size: 16, style: 'real' });
    expect(real.color[5]).toBe(200), expect(real.metres).toBeGreaterThan(0), expect(real.deep).toBeGreaterThan(0);
    expect(surfaceMaps('chitin', { size: 16, style: 'ink' })).toEqual(was.surface), expect(leafPicture('a leaf of mine', { size: 8, style: 'real' }).ways[0]).toBe(200);
    expect(plantMesh('stump', 1, { look })).toBe(mine), expect(plantMesh('stump', 1, { look, lod: 1 }).triangles).toBeGreaterThan(7), expect(plantMesh('oak', 0, { look, lod: 2 })).toEqual(was.other);
    expect(rockMesh('spire', 0, 'chalk', { look })).toBe(mine), expect(rockMesh('spire', 0, 'granite', { look })).not.toBe(mine);
    // no worker is asked for it: none knows of it
    Near.all = [];
    const m = makeAway(() => new Near(), small, { workers: 1 }), got: unknown[] = [];
    void m.ask('plant', { species: 'stump', variant: 0, lod: 0, look }, 1).then((g) => got.push(g)), void m.ask('surface', { id: 'chitin', size: 32, style: 'real' }, 1).then((g) => got.push(g.color.length)), void m.ask('plant', { species: 'oak', variant: 0, lod: 2, look }, 1).then((g) => got.push(g.triangles));
    expect(m.waiting).toBe(3);
    for (let i = 0; i < 200 && m.waiting; i++) m.run(Infinity), await new Promise((r) => setTimeout(r));
    expect(got.length).toBe(3), expect(got).toContain(mine), expect(got).toContain(4096), expect(got).toContain(was.other.triangles);
    expect(Near.all[0].told.filter((t) => 'kind' in t).length).toBe(1);
    m.dispose();
  });
  it('is refused by name when it is for nothing there is, or of the wrong size', () => {
    expect(() => bringOwn({ surfaces: { gras: () => null } })).toThrow('"gras"'), expect(() => bringOwn({ plants: { oka: () => null } })).toThrow('"oka"'), expect(() => bringOwn({ trees: {} } as never)).toThrow('"trees"');
    bringOwn({ leaves: { small: () => ({ color: new Uint8Array(4), ways: new Uint8Array(4) }) } });
    expect(() => leafPicture('small', { size: 64, style: 'real' })).toThrow('64 pixels');
    bringOwn({ leaves: { small: () => null } });
  });
});

/** The shader's own sums for snow and puddles, from what a tile carries. */
const smooth = (a: number, b: number, v: number): number => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a))));
describe('a tile of ground', () => {
  const tileAt = (land: Land, level: number): GroundTile => doJob(land, 'ground', { tile: { level, i: 0, j: 0 }, wood: true });
  it('carries what the snow and the puddles of any moment follow from', () => {
    const g = tileAt(small, 0), n = now(small.model, stateOf(small.model, { day: 20, hour: 12, weather: 'rain', wet: 1 })), m = (LATTICE + 1) ** 2;
    let far = 0, wide = 0, sum = 0;
    for (const line of [-1e6, 5, 40]) {
      const lying = { ...n.lying, snow: 0.3, line, pools: 0.5 }, moment = { ...n, lying };
      for (let k = 0; k < m; k += 7) {
        const [x, y, z] = g.position.subarray(k * 3), up = g.normal[k * 4 + 1] / 32767, [r, fold, low] = g.lies.subarray(k * 4), on = line < -5e5 ? 1 : smooth(-45, 110, y - line + (r / 255 - 0.5) * 2 * RAGGED), said = (0.3 * on * smooth(0.6, 0.8, up) * fold * FOLD) / 255, is = snowAt(small, x, z, moment);
        if (g.place[k * 4 + 1] || g.place[k * 4 + 2]) continue;
        far = Math.max(far, Math.abs(said - is)), (sum += is);
        wide = Math.max(wide, Math.abs(smooth(LEVEL[0], LEVEL[1], up) * smooth(0, 0.14, low / 255 - 0.82 + 0.55 * 0.5) - puddleAt(small, x, z, moment)));
      }
    }
    expect(sum).toBeGreaterThan(1);
    expect(far).toBeLessThan(0.03), expect(wide).toBeLessThan(0.12);
  });
  it('lies on the next level up when it has slid all the way, at every point', () => {
    for (const level of [0, 1]) {
      const fine = tileAt(isle, level), coarse = tileAt(isle, level + 1), m = LATTICE + 1, at = new Map<string, number>();
      if (level + 1 > topLevel(isle)) continue;
      for (let k = 0; k < m * m; k++) at.set(`${coarse.position[k * 3]},${coarse.position[k * 3 + 2]}`, k);
      let met = 0;
      for (let k = 0; k < m * m; k++) {
        const c = at.get(`${fine.position[k * 3]},${fine.position[k * 3 + 2]}`);
        if (c === undefined) continue;
        met++, expect(fine.morph[k]).toBeCloseTo(coarse.position[c * 3 + 1], 4);
        expect(Math.abs(fine.above[k * 2] - coarse.normal[c * 4])).toBeLessThan(3), expect(Math.abs(fine.above[k * 2 + 1] - coarse.normal[c * 4 + 2])).toBeLessThan(3);
      }
      expect(met).toBe((LATTICE / 2 + 1) ** 2);
    }
  });
  it('has shares that come to a whole, at either level, of surfaces in its palette', () => {
    for (const land of [small, isle]) for (const level of [0, 1]) {
      const g = tileAt(land, level);
      expect(g.palette.length).toBeLessThanOrEqual(8);
      for (let k = 0; k < g.share.length; k += 8) for (const s of [g.share, g.over]) {
        const all = s.subarray(k, k + 8).reduce((a, b) => a + b);
        expect(Math.abs(all - 255)).toBeLessThan(6), expect(s.subarray(k + g.palette.length, k + 8).every((v) => v === 0)).toBe(true);
      }
    }
  });
});

describe('the country past the edge', () => {
  it('covers all round the place once and leaves the place itself out', () => {
    for (const land of [small, isle]) for (const eye of [[0, 30, 0], [200, 90, -120]] as [number, number, number][]) {
      const [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], tiles = countryTiles(land, eye, 96, 3000).map((t) => tileRect(land, t));
      for (let k = 0; k < 1500; k++) {
        const x = (((k * 0.6180339) % 1) - 0.5) * 2 * (hx + 2900), z = (((k * 0.7548777) % 1) - 0.5) * 2 * (hz + 2900), n = tiles.filter((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]).length;
        if (Math.abs(x) > hx || Math.abs(z) > hz) expect(n).toBe(1);
      }
    }
  });
  it('is drawn in the place\'s own tiles as far as things stand there, and by its own from there on, everywhere once', () => {
    for (const land of [small, isle]) for (const eye of [[0, 30, 0], [200, 90, -120]] as [number, number, number][]) {
      const [hx, hz] = aroundOf(land), tiles = [...tilesFor(land, eye, 96, true), ...countryTiles(land, eye, 96, 3000, true)].map((t) => tileRect(land, t));
      expect(hx).toBeGreaterThanOrEqual(land.model.size[0] / 2 + 256), expect((land.beyond!.nx - 1) * land.beyond!.cell).toBeGreaterThanOrEqual(2 * hx);
      for (let k = 0; k < 1500; k++) {
        const x = (((k * 0.6180339) % 1) - 0.5) * 2 * (hx + 2900), z = (((k * 0.7548777) % 1) - 0.5) * 2 * (hz + 2900);
        expect(tiles.filter((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]).length).toBe(1);
      }
    }
  });
  it('is where one walks on it, and so is what stands on it', () => {
    for (const land of [small, isle]) {
      const half = land.model.size[0] / 2;
      let sum = 0, n = 0, trees = 0;
      for (let d = 6; d < 250; d += 9) for (let z = -half; z < half; z += 21, n++) {
        const off = Math.abs(countryAt(land, half + d, z) - groundAt(land, half + d, z));
        (sum += off), expect(off).toBeLessThan(0.35);
      }
      expect(sum / n).toBeLessThan(0.03);
      for (let pz = -2; pz < 2; pz++) for (let px = half / 64 - 1; px < half / 64 + 4; px++) {
        const s = strewAround(land, 'trees', px, pz);
        if ((px + 1) * 64 <= half) expect(s).toEqual(strew(land, 'trees', px, pz));
        for (let i = 0; i < s.count; i++) trees++, expect(Math.abs(s.at[i * 3 + 1] - groundAt(land, s.at[i * 3], s.at[i * 3 + 2]))).toBeLessThan(0.6);
      }
      if (land === small) expect(trees).toBeGreaterThan(20);
    }
  });
  it('tells what each of its stones is of, also in a plot that the edge goes through', () => {
    const land = shape(plan({ place: 'badlands', seed: 2, size: 320 }).model);
    let own = 0, past = 0;
    for (const layer of ['rocks', 'stones'] as const) for (const px of [1, 2, 3]) for (let pz = -3; pz < 3; pz++) {
      const s = strewAround(land, layer, px, pz), mine = strew(land, layer, px, pz);
      expect(s.stone!.length).toBe(s.count);
      for (let i = 0; i < s.count; i++) {
        expect(typeof s.stones![s.stone![i]]).toBe('string');
        if (s.at[i * 3] > 160) past++;
        else if (i < mine.count && px === 2) own++, expect(s.stones![s.stone![i]]).toBe(mine.stones![mine.stone![i]]);
      }
    }
    expect(own).toBeGreaterThan(20), expect(past).toBeGreaterThan(20);
  });
  it('starts where the place ends and nowhere makes a step', () => {
    const hx = small.model.size[0] / 2;
    for (let z = -hx; z <= hx; z += 5.3) expect(Math.abs(countryAt(small, hx, z) - groundAt(small, hx, z))).toBeLessThan(0.12);
    for (let z = -120; z <= 120; z += 7) for (let x = hx; x < 4000; x += 37) expect(Math.abs(countryAt(small, x + 1, z) - countryAt(small, x, z))).toBeLessThan(4);
  });
  it('is none where a place ends in nothing: that has sides instead', () => {
    const bare = shape({ ...plan({ place: 'hills', seed: 3, size: 256 }).model, beyond: 'void' }), rim = doJob(bare, 'rim', {}), p = rim.groups[0].parts.rim.position;
    expect(countryTiles(bare, [0, 30, 0], 96, 9000)).toEqual([]);
    expect(rim.triangles).toBeGreaterThan(100);
    for (let k = 0; k < p.length; k += 3) expect(Math.max(Math.abs(p[k]), Math.abs(p[k + 2]))).toBeCloseTo(128, 5);
  });
});

describe('water ready to be drawn', () => {
  it('is the same water in finer squares, in the place and past its edge', () => {
    const area = (s: { position: Float32Array; index: Uint32Array } | null): number => {
      let sum = 0;
      if (s) for (let i = 0, p = s.position; i < s.index.length; i += 3) ((a, b, c) => (sum += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2))(s.index[i] * 3, s.index[i + 1] * 3, s.index[i + 2] * 3);
      return sum;
    }, half = isle.model.size[0] / 2 / (LATTICE * isle.step);
    let here = 0, open = 0;
    for (const [i, j] of [[0, half], [half - 1, half - 1], [half - 1, 0], [half, 1]]) {
      const one = sheetsOf(isle, { level: 0, i, j });
      for (const l of [1, 2]) {
        const n = 1 << l, parts = Array.from({ length: n * n }, (_, k) => sheetsOf(isle, { level: -l, i: i * n + (k % n), j: j * n + Math.floor(k / n) }));
        for (const of of ['here', 'open'] as const) expect(parts.reduce((s, p) => s + area(p[of]), 0)).toBeCloseTo(area(one[of]), 1);
      }
      (here += area(one.here)), (open += area(one.open));
    }
    expect(here).toBeGreaterThan(100), expect(open).toBeGreaterThan(1000);
  });
});

describe('the shade of hills', () => {
  const N = 65, cell = 10, wall = (x: number, z: number): number => (Math.abs(x) < 25 && Math.abs(z) < 200 ? 50 : 0), h = Float32Array.from({ length: N * N }, (_, k) => wall(((k % N) - 32) * cell, (((k / N) | 0) - 32) * cell)), out = new Float32Array(N * N * 2);
  const stands = (x: number, z: number): number => out[((Math.round(z / cell) + 32) * N + Math.round(x / cell) + 32) * 2];
  it('stands behind a ridge as high as the light leaves it, whichever way the light comes', () => {
    for (const turn of [0, 0.3, 0.7, 1.2, 2.2, 3.5, 5]) for (const low of [0.2, 0.5]) {
      const l = Math.hypot(1, low), to = [Math.cos(turn) / l, low / l, Math.sin(turn) / l] as [number, number, number];
      shadeOfHills(h, N, N, cell, to, out);
      // (as far off as makes the shade end inside the picture, and where the ridge's ends do not come into it)
      for (const far of [50, 90]) {
        const x = -Math.sign(Math.cos(turn)) * far, along = (far - 20) / Math.abs(Math.cos(turn)), high = 50 - along * low;
        if (Math.abs(far * Math.tan(turn)) > 180) continue;
        // (past where it comes to the ground the ground's own begins)
        high > 0 ? expect(Math.abs(stands(x, 0) - high)).toBeLessThan((cell * low * 1.6) / Math.abs(Math.cos(turn))) : expect(stands(x, 0)).toBeLessThan(0);
        // before the ridge, towards the light, there is none
        expect(stands(-x, 0)).toBeLessThan(0);
      }
    }
  });
  it('is everywhere once the light has set, and nowhere when it stands overhead', () => {
    shadeOfHills(h, N, N, cell, [0.9, -0.1, 0], out), expect(Math.min(...out.filter((_, k) => !(k & 1)))).toBeGreaterThan(1e4);
    shadeOfHills(h, N, N, cell, [0, 1, 0], out), expect(Math.max(...out.filter((_, k) => !(k & 1)))).toBeLessThan(-1e4);
  });
});

describe('the ground as it is shown', () => {
  it('covers the place once and without a hole while the eye goes about, a tile is all that is made in a frame, and land, look and quality change', async () => {
    const stage: Stage = { land: isle, look: lookOf('natural'), quality: { ...qualityOf('phone'), texture: 32, far: 200 }, air: makeAir(), make: makeHere(isle, () => 0) }, g = groundView(stage), camera = new PerspectiveCamera(), n = now(isle.model, stateOf(isle.model, { hour: 11 })), half = isle.model.size[0] / 2;
    const frame = async (x: number, y: number, z: number, jobs = 1): Promise<void> => {
      camera.position.set(x, y, z), camera.updateMatrixWorld();
      g.update({ camera, now: n, until: 0 } as unknown as Frame);
      for (let i = 0; i < jobs; i++) stage.make.run(-1);
      await new Promise((r) => setTimeout(r));
    };
    const counts = (): number[] => {
      const seen = g.object.children.filter((m) => m.visible && /^g/.test(m.name)).map((m) => tileRect(stage.land, ((s) => ({ level: +s[0], i: +s[1], j: +s[2] }))(m.name.slice(1).split('/'))));
      return Array.from({ length: 300 }, (_, k) => [((((k + 1) * 0.6180339) % 1) - 0.5) * 2 * half, ((((k + 1) * 0.7548777) % 1) - 0.5) * 2 * half]).map(([x, z]) => seen.filter((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]).length);
    };
    const rest = async (x: number, y: number, z: number): Promise<number> => {
      let frames = 0;
      for (; frames < 4000 && (g.busy() || !frames); frames++) await frame(x, y, z, 20);
      return frames;
    };
    // the first few tiles cover all of it, coarsely; after that nothing is ever missing
    for (let i = 0; i < 12; i++) await frame(0, 60, 0);
    expect(Math.min(...counts())).toBe(1), expect(Math.max(...counts())).toBe(1);
    for (let i = 0; i < 90; i++) {
      const jump = i % 30 === 29, a = i * 0.09;
      if (i === 25) (stage.look = lookOf('lowpoly')), g.restyle();
      if (i === 45) (stage.quality = { ...stage.quality, ground: 96 }), g.restyle();
      if (i === 65) {
        const c = withWorks(isle, [{ id: 'a', kind: 'level', outline: rectangle([20, 10], 14, 10, 0.3), skirt: { slope: 30 }, y: 40 }]);
        (stage.land = c.land), stage.make.change(c.land), g.changed(c.dirty);
      }
      await frame(Math.cos(a) * 200 * (jump ? -1 : 1), 40, Math.sin(a) * 200);
      const c = counts();
      expect([i, Math.min(...c), Math.max(...c)]).toEqual([i, 1, 1]);
    }
    expect(await rest(100, 40, 100)).toBeLessThan(4000);
    const c = counts();
    expect(Math.min(...c)).toBe(1), expect(Math.max(...c)).toBe(1), expect(g.busy()).toBe(false);
    g.dispose(), expect(g.object.children.length).toBe(0);
  });
});

describe('the shader of the ground', () => {
  it('finds every place in the shaders of three.js and of the air that it hangs on to', () => {
    for (const facet of [false, true]) for (const wooded of [false, true]) {
      const m = dress(new MeshStandardMaterial(), makeAir(), groundMore({ facet, plain: facet, mixes: 3, sides: true, close: true, stretch: 8 }, {}, wooded)), s = { ...ShaderLib.standard, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(s, null as never);
      for (const said of ['vCloudy * hillsLit(vPlace)', 'float roughnessFactor = groundRough', 'normal = normalize((viewMatrix * vec4(groundWay', '*= groundShut', facet ? 'texelFetch(uFacets' : 'Found next = lying(', 'texture2D(uCrowns']) expect(s.fragmentShader).toContain(said);
      for (const said of ['slid = slidBy()', 'transformed.y = mix(position.y, morph, slid)', 'float slidBy()']) expect(s.vertexShader).toContain(said);
      for (const gone of ['#include <map_fragment>', '#include <roughnessmap_fragment>', '#include <normal_fragment_maps>', '#include <shadowmap_pars_fragment>']) expect(s.fragmentShader).not.toContain(gone);
      expect(s.vertexShader.includes('uWoods, ivec2')).toBe(true), expect(s.vertexShader.includes('#define WOODED')).toBe(wooded);
    }
  });
});
