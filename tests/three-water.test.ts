// The water that is drawn is the water the core tells of: its waves and its ice by the same sums, its tiles without a gap from
// the place to the horizon, and what falls from the sky by the clock and not by the frame.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { frozenAt, LATTICE, lookOf, now, rectangle, stateOf, tilesFor, waterAt, waveAt, waveTable, waveTime, withWorks, type Land, type Now, type StateLike } from '../src';
import { doJob, makeHere } from '../src/make';
import { calmAt, calmOver } from '../src/sky';
import { CELL, PATCH, patchFrom, patchOf } from '../src/paint/fall';
import { makeAir } from '../src/three/air';
import { boltOf, fallView, strokeAt } from '../src/three/fall';
import { foamMap } from '../src/three/foam';
import { FROZEN_GLSL, icesOf, RAISED_GLSL } from '../src/three/liquid';
import { finer, footsOf, lies, openSheet, rectOf, seams, sheetOf, stitch, waterTiles } from '../src/mesh/sheets';
import { OFFING, shoreFar, shoreOf } from '../src/three/shore';
import { sheetOfFall } from '../src/three/spray';
import { qualityOf, type Frame, type Piece, type Stage } from '../src/three/types';
import { wakesOf } from '../src/three/wake';
import { waterView } from '../src/three/water';
import { madeLand, shore, vale } from './support/made';

const coast = shore(), dale = vale(), at = (land: Land, s: StateLike): Now => now(land.model, stateOf(land.model, s));
/** Plain functions of numbers in a shader's text, as JavaScript: enough for sums over the waves and the rule of the ice. */
function script(source: string, name: string, env: Record<string, unknown>): (...a: unknown[]) => number {
  const js = source.replace(/uniform[^;]*;/g, '').replace(/\b(?:float|int|vec[234]) (\w+)\(([^)]*)\) \{/g, (_, n: string, a: string) => `function ${n}(${a.replace(/(?:in )?(?:float|int|vec[234]) /g, '')}) {`).replace(/\bint\(/g, 'Math.trunc(').replace(/\b(?:float|int|vec[234]) (?=\w+ ?[=;,])/g, 'let ').replace(/(\w+)\.(xz|xy)\b/g, (_, v: string, k: string) => `[${v}.${k[0]}, ${v}.${k[1]}]`);
  const own = { sin: Math.sin, cos: Math.cos, exp: Math.exp, abs: Math.abs, max: Math.max, min: Math.min, fract: (v: number) => v - Math.floor(v), clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix: (a: number, b: number, t: number) => a + (b - a) * t, length: (v: number[]) => Math.hypot(...v), distance: (a: { x: number; y: number }, b: number[]) => Math.hypot(a.x - b[0], a.y - b[1]), smoothstep: (a: number, b: number, v: number) => ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (v - a) / (b - a)))), ...env };
  return new Function(...Object.keys(own), `${js}\nreturn ${name};`)(...Object.values(own)) as (...a: unknown[]) => number;
}
const run = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

describe('the waves', () => {
  const near = 96, eye = { x: 40, y: 3, z: 220 };
  it('stand near the eye where a boat is told they stand', () => {
    for (const s of [{ time: 0, wind: { to: [1, 0] as [number, number], speed: 4 } }, { time: 7261.3, wind: { to: [0.6, 0.8] as [number, number], speed: 17 } }]) {
      const n = at(coast, s), t = waveTable(n.swell), raised = script(RAISED_GLSL, 'raised', { uLie: { z: near, w: coast.step }, STANDS: eye, uWaveTime: waveTime(n), uWaves: run(t.length / 4, (i) => ({ x: t[i * 4], y: t[i * 4 + 1], z: t[i * 4 + 2], w: t[i * 4 + 3] })) });
      for (let i = 0; i < 200; i++) {
        const a = i * 2.4, r = (near / 2) * Math.sqrt(i / 200), x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r, calm = (i % 5) / 5;
        expect(raised({ x, y: z }, calm)).toBeCloseTo(waveAt(n, x, z, calm), 5);
      }
      // far off only the long ones are left, and past the last lattice that could bear them none
      expect(Math.abs(raised({ x: eye.x + 9e5, y: eye.z }, 0))).toBeLessThan(1e-9);
    }
  });
  it('are calmed at each point of the mesh as the core calms them there', () => {
    let seen = 0;
    for (const t of tilesFor(coast, [0, 5, 200], 96).filter((t) => t.level === 0)) {
      const g = doJob(coast, 'water', { tile: t })?.groups[0].parts.water;
      if (!g) continue;
      const s = sheetOf(coast, t, g);
      for (let k = 0; k < s.depth.length; k += 37) if (s.of[k * 3] === 0 && s.depth[k] > 0.05) {
        const x = s.position[k * 3], z = s.position[k * 3 + 2], w = waterAt(coast, x, z);
        if (w?.kind !== 'sea' || Math.abs(w.depth - s.depth[k]) > 1e-3) continue;
        expect(calmAt(s.depth[k], s.of[k * 3 + 1])).toBeCloseTo(calmOver(coast, x, z), 4), seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
  });
});

describe('the ice', () => {
  it('lies where the core says it bears, as thick', () => {
    let lakes = 0, rivers = 0, seas = 0;
    for (const land of [dale, coast]) for (const s of [{ day: 20, ice: 0.32 }, { day: 45, ice: 1.4 }, { day: 330 }, { day: 180 }]) {
      const n = at(land, { ...s, tide: 0.4, flood: 0.2 }), ices = new Float32Array(11);
      icesOf(land.model, n, ices);
      const frozenOf = script(FROZEN_GLSL, 'frozenOf', { uIceAt: ices });
      for (let i = 0; i < 1500; i++) {
        const x = ((i * 137.5) % 500) - 250, z = ((i * 53.3) % 500) - 250, w = waterAt(land, x, z, n);
        if (!w || (w.kind !== 'sea' && w.kind !== 'lake' && w.kind !== 'river')) continue;
        expect(frozenOf(w.level, w.depth, { x: w.flow[0], y: w.flow[1] }, w.kind === 'sea' ? 0 : w.kind === 'lake' ? 1 : 2)).toBeCloseTo(frozenAt(land, x, z, n), 4);
        w.kind === 'sea' ? seas++ : w.kind === 'lake' ? lakes++ : rivers++;
      }
    }
    expect(Math.min(lakes, rivers, seas)).toBeGreaterThan(20);
  });
});

describe('the tiles', () => {
  const wide = madeLand({ size: [640, 512], sea: true, height: (x, z) => 20 - Math.hypot(x, z) * 0.12 });
  it('cover the sea once, out to the horizon, no two more than a level apart', () => {
    for (const eye of [[0, 3, 0], [318, 2, 250], [900, 60, -1400], [0, 900, 0]] as const) {
      const list = waterTiles(wide, [...eye], 96), side = LATTICE * wide.step, of = (x: number, z: number) => list.filter((t) => Math.floor(x / (side * 2 ** t.level)) === t.i && Math.floor(z / (side * 2 ** t.level)) === t.j);
      expect(list.length).toBeLessThan(360);
      for (let i = 0; i < 300; i++) {
        const a = i * 2.4, r = 1 + 23000 * (i / 300) ** 2.5, x = eye[0] * 0.5 + Math.cos(a) * r, z = Math.sin(a) * r, here = of(x, z);
        expect(here.length).toBe(1);
        const [x0, z0, x1, z1] = rectOf(wide, here[0]);
        for (const [u, v] of [[x0 - 0.1, z], [x1 + 0.1, z], [x, z0 - 0.1], [x, z1 + 0.1]]) for (const b of of(u, v)) expect(Math.abs(b.level - here[0].level)).toBeLessThanOrEqual(1);
      }
      // (the edge of the place never goes through a square: 640 m is five tiles of 128 and no whole number of 256)
      for (const t of list) if (lies(wide, t).inside && lies(wide, t).outside) for (const h of wide.model.size) expect((h / 2) % (wide.step * 2 ** t.level)).toBe(0);
    }
  });
  it('lie edge to edge: a finer one along the wider squares beside it, and as it was again after', () => {
    const list = waterTiles(wide, [250, 3, 0], 96), side = seams(list);
    let sewn = 0;
    list.forEach((t, n) => {
      const w = side[n] && t.level < 3 ? openSheet(wide, t) : null;
      if (!w) return;
      const was = w.index.slice(), [x0, z0, x1, z1] = rectOf(wide, t), s = wide.step * 2 ** (t.level + 1);
      stitch(w.index, w.rims, 0, side[n]);
      for (const k of w.index) {
        const x = w.position[k * 3], z = w.position[k * 3 + 2];
        [x === x0, x === x1, z === z0, z === z1].forEach((on, q) => on && (side[n] >> q) & 1 && expect((q < 2 ? z : x) % s).toBeCloseTo(0));
      }
      stitch(w.index, w.rims, side[n], 0), expect(w.index).toEqual(was), sewn++;
    });
    expect(sewn).toBeGreaterThan(3);
  });
  it('are finer under the eye than the land is told, without a hole and at the same level and depth', () => {
    const list = waterTiles(wide, [250, 3, 0], 96, -2), four = list.filter((t) => t.level < 0);
    expect(four.length).toBeGreaterThan(8), expect(waterTiles(wide, [250, 3, 0], 96).some((t) => t.level < 0)).toBe(false);
    const tile = { level: 0, i: 3, j: 0 }, g = sheetOf(wide, tile, doJob(wide, 'water', { tile })!.groups[0].parts.water), area = (s: typeof g): number => run(s.index.length / 3, (i) => { const [a, b, c] = [0, 1, 2].map((k) => s.index[i * 3 + k] * 3), p = s.position; return Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2; }).reduce((s, v) => s + v, 0), parts = [0, 1, 2, 3].map((q) => finer(wide, { level: -1, i: 6 + (q & 1), j: q >> 1 }, g)!);
    expect(parts.reduce((s, q) => s + area(q), 0)).toBeCloseTo(area(g), 1);
    for (const q of parts) for (let k = 0; k < q.depth.length; k += 101) expect(q.position[k * 3 + 1]).toBe(0), expect(q.depth[k]).toBeCloseTo(-(20 - Math.hypot(q.position[k * 3], q.position[k * 3 + 2]) * 0.12), 0);
  });
  it('have the same water on both sides of the edge of the place', () => {
    let met = 0;
    const depths = (s: { position: Float32Array; depth: Float32Array; index: Uint32Array } | null): Map<string, number> => new Map([...(s?.index ?? [])].map((k) => [`${s!.position[k * 3]},${s!.position[k * 3 + 1]},${s!.position[k * 3 + 2]}`, s!.depth[k]]));
    for (const t of waterTiles(wide, [320, 3, 0], 96).filter((t) => t.level < 2)) {
      const { inside, outside } = lies(wide, t), beside = { ...t, i: t.i + 1 }, east = rectOf(wide, t)[2] === 320, out = outside ? t : east ? beside : null;
      if (!inside || !out) continue;
      const g = doJob(wide, 'water', { tile: t })?.groups[0].parts.water, a = depths(g ? sheetOf(wide, t, g) : null), b = depths(openSheet(wide, out));
      for (const [k, d] of a) if (k.startsWith('320,') && d > 0.3) expect(Math.abs((b.get(k) ?? 1e3) - d), k).toBeLessThan(0.05 + d * 0.01), met++;
    }
    expect(met).toBeGreaterThan(60);
  });
  it('are open where there is a sea, and no more of the lakes than there is otherwise', () => {
    expect(waterTiles(dale, [0, 60, 0], 96)).toEqual(tilesFor(dale, [0, 60, 0], 96));
  });
});

describe('the shore', () => {
  it('is as far off as it is, on land and at sea', () => {
    const land = madeLand({ sea: true, height: (_, z) => -z * 0.1 }), far = shoreFar(land);
    for (const [x, z] of [[0, 10], [-90, 34], [120, 80], [40, -26], [0, -70]]) expect(far[((z + 256) / land.cell) * land.nx + (x + 256) / land.cell]).toBeCloseTo(z, 0);
    expect(Math.max(...far)).toBeLessThanOrEqual(OFFING + land.cell * 2);
  });
  it('is where a pier stands too, and told anew only round it is the same as told all anew', () => {
    const land = madeLand({ sea: true, height: (_, z) => -z * 0.1 }), before = shoreOf(land), was = before.far.slice(), pier = withWorks(land, [{ id: 'pier', kind: 'level', outline: rectangle([0, 60], 24, 90), y: 2, skirt: 0.5 }]), all = shoreFar(pier.land), at = (f: Float32Array, x: number, z: number): number => f[((z + 256) / land.cell) * land.nx + (x + 256) / land.cell];
    before.changed(pier.land, pier.dirty);
    expect(at(was, 0, 80)).toBeGreaterThan(60), expect(at(before.far, 0, 80)).toBeLessThan(0), expect(at(before.far, 40, 80)).toBeGreaterThan(15), expect(at(before.far, 40, 80)).toBeLessThan(32);
    expect(at(before.far, -240, 80)).toBe(at(was, -240, 80));
    for (let k = 0; k < all.length; k++) expect(Math.abs(before.far[k] - all[k])).toBeLessThan(1e-3);
    before.dispose();
  });
});

describe('what moves in water', () => {
  /** A renderer that only tells of each step it was asked for: where somebody was and is, x of the first. */
  const steps: [was: number, is: number, fresh: boolean][] = [], renderer = { xr: { enabled: false }, autoClear: true, getRenderTarget: () => null, setRenderTarget: () => {}, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor: () => {}, clear: () => {}, render: (card: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) => { const u = card.material.uniforms; steps.push([u.uThen.value[0].x, u.uNow.value[0].x, u.uThen.value[0].w < 0]); } };
  const eye = new THREE.PerspectiveCamera(), paint = (w: ReturnType<typeof wakesOf>, dt: number, ...at: THREE.Vector4[]): void => w.paint({ renderer, camera: eye, dt } as never, at);
  it('is followed step by step by the clock, however long a frame is, and leaves nothing on for ever', () => {
    for (const fps of [30, 144]) {
      const w = wakesOf(64);
      steps.length = 0, eye.position.set(3, 2, 0), eye.updateMatrixWorld();
      for (let i = 0; i <= fps; i++) paint(w, 1 / fps, new THREE.Vector4((i / fps) * 6, 0, 1, 1));
      expect(Math.abs(steps.length - 60)).toBeLessThanOrEqual(3), expect(steps[0][2]).toBe(true), expect(steps.slice(1).every((s) => !s[2])).toBe(true);
      // (each step begins where the last ended)
      for (let i = 3; i < steps.length; i++) expect(steps[i][0]).toBeCloseTo(steps[i - 1][1], 5);
      expect(steps.at(-1)![1]).toBeCloseTo(6, 0);
      expect(w.uniforms.uWakeAt.value.w).toBe(1);
      for (let i = 0; i < 40; i++) paint(w, 0.5);
      expect(w.uniforms.uWakeAt.value.w).toBe(0), (steps.length = 0), paint(w, 0.5), expect(steps.length).toBe(0), w.dispose();
    }
  });
  it('lies where a camera without perspective looks, and not where it stands', () => {
    const w = wakesOf(64), far = new THREE.OrthographicCamera(-20, 20, 10, -10);
    far.position.set(200, 220, 180), far.updateMatrixWorld();
    for (let i = 0; i < 4; i++) w.paint({ renderer, camera: far, mid: new THREE.Vector3(7, 0, -9), dt: 0.1 } as never, [new THREE.Vector4(7, -9, 1, 1)]);
    const { x, y, z } = w.uniforms.uWakeAt.value;
    expect((7 - x) * z).toBeCloseTo(0.5, 1), expect((-9 - y) * z).toBeCloseTo(0.5, 1), w.dispose();
  });
  it('costs nothing where nobody is', () => {
    const w = wakesOf(64);
    (steps.length = 0), paint(w, 0.1), paint(w, 0.1), expect(steps.length).toBe(0), expect(w.uniforms.uWakeAt.value.w).toBe(0), w.dispose();
  });
});

describe('a fall', () => {
  it('goes on past a ledge that it shoots out over, and stays on one that is wide', () => {
    const two = (wide: number): Land => ({ ...coast, rivers: [{ ...coast.rivers[0], line: [[0, 0], [2, 0], [wide, 0], [wide + 2, 0], [80, 0]], speed: new Float32Array(5).fill(3), width: new Float32Array(5).fill(8), falls: [{ at: 0, top: 60, foot: 40, pool: 1 }, { at: 2, top: 40, foot: 10, pool: 1 }] }] });
    const [high, low] = footsOf(two(4)), [stays] = footsOf(two(30));
    expect(high.y).toBe(10), expect(low.y).toBe(10), expect(high.x).toBeGreaterThan(low.lip[0]), expect(stays.y).toBe(40), expect(stays.x).toBeLessThan(30);
  });
  it('knows at each point how far it has come down, and where it is beaten to foam', () => {
    const [f] = footsOf(coast), tile = tilesFor(coast, [0, 20, -50], 96).find((t) => doJob(coast, 'water', { tile: t })?.groups[0].parts.fall)!, b = doJob(coast, 'water', { tile })!.groups[0].parts, g = sheetOfFall(coast, b.fall!), fell = g.getAttribute('fell'), p = g.getAttribute('position');
    expect(f.top - f.y).toBeCloseTo(20.8, 0);
    for (let k = 0; k < p.count; k++) expect(fell.getX(k) + fell.getY(k)).toBeCloseTo(f.top - f.y, 0), expect(fell.getX(k)).toBeCloseTo(f.top - p.getY(k), 0), expect(Math.abs(fell.getW(k))).toBeLessThan(1.0001);
    const w = sheetOf(coast, tile, b.water!);
    let most = 0;
    for (let k = 0; k < w.depth.length; k++) if (w.of[k * 3 + 2] > 0.5) (most = Math.max(most, w.of[k * 3 + 2])), expect(Math.hypot(w.position[k * 3] - f.x, w.position[k * 3 + 2] - f.z)).toBeLessThan(f.wide * 2.5);
    expect(most).toBeGreaterThan(0.8);
    // (from its foot the stream may run on steeply down: it is no less white for that)
    const lower = b.water!.position.map((v, i, all) => (i % 3 === 1 ? v - 0.3 * Math.max(0, (all[i - 1] - f.x) * f.way[0] + (all[i + 1] - f.z) * f.way[1]) : v));
    expect(sheetOf(coast, tile, { ...b.water!, position: lower }).of).toEqual(w.of);
  });
});

/** A frame as the view would tell of it, for pieces that need no graphics card to settle what they draw. */
const frameOf = (land: Land, s: StateLike, time: number, eye: THREE.Vector3Like = { x: 0, y: 12, z: 100 }, dt = 1 / 60): Frame => {
  const camera = new THREE.PerspectiveCamera(55, 1.6, 0.1, 20000);
  camera.position.copy(eye), camera.updateMatrixWorld();
  return { renderer: null as never, scene: new THREE.Scene(), camera, size: [960, 600], dt, time, now: at(land, { ...s, time }), until: Infinity };
};
const stageOf = (land: Land, look = 'real', quality = 'medium'): Stage => ({ land, look: lookOf(look), quality: qualityOf(quality), air: makeAir(), make: makeHere(land, () => 0) });

describe('the water as a piece of the view', () => {
  const settle = async (p: Piece, stage: Stage, f: Frame): Promise<void> => {
    for (let n = 0; n < 900 && (n < 2 || p.busy()); n++) p.update(f), stage.make.run(Infinity), await Promise.resolve(), await Promise.resolve(), await Promise.resolve();
    p.update(f), expect(p.busy()).toBe(false);
  };
  const shown = (p: Piece): THREE.Mesh[] => p.object.children.filter((x) => x.visible && (x as THREE.Mesh).geometry?.getAttribute('of')) as THREE.Mesh[];
  it('settles, follows the eye, keeps no more than it may, and leaves nothing behind', async () => {
    const stage = stageOf(coast), p = waterView(stage), first = frameOf(coast, {}, 0), geometries = new Set<THREE.BufferGeometry>();
    let gone = 0;
    const watch = (): void => p.object.traverse((x) => ((g) => g && !geometries.has(g) && (geometries.add(g), g.addEventListener('dispose', () => gone++)))((x as THREE.Mesh).geometry));
    await settle(p, stage, first), watch();
    const start = shown(p).length;
    expect(start).toBeGreaterThan(20);
    for (const x of [300, 900, 300, 0]) await settle(p, stage, frameOf(coast, {}, 0, { x, y: 12, z: 100 })), watch();
    expect(shown(p).length).toBe(start), expect(p.object.children.length).toBeLessThan(start * 2 + 60);
    p.dispose(), expect(gone).toBe(geometries.size);
  });
  it('gives its shaders every number they ask for, in each look and for each liquid', async () => {
    // (those of three.js, and those that the view's lamps and its sky put among the air's)
    const own = /^(uHills|uHillsAt|uCloudMap|uCloudDrift|uCloud|modelMatrix|viewMatrix|projectionMatrix|modelViewMatrix|normalMatrix|cameraPosition|isOrthographic|toneMappingExposure)$/;
    for (const [look, of, land] of [['real', 'water', coast], ['painted', 'water', dale], ['ink', 'acid', dale], ['lowpoly', 'water', dale], ['toon', 'lava', dale], ['real', 'tar', dale]] as const) {
      const stage = stageOf({ ...land, model: { ...land.model, waters: { ...land.model.waters, of } } }, look, 'high'), p = waterView(stage), seen = new Set<THREE.ShaderMaterial>();
      await settle(p, stage, frameOf(stage.land, { weather: 'storm' }, 3)), p.object.traverse((x) => ((m) => m?.isShaderMaterial && seen.add(m))((x as THREE.Mesh).material as THREE.ShaderMaterial));
      expect(seen.size).toBeGreaterThan(5);
      // (a piece of a shader that ends in `#endif` runs into what comes after it)
      for (const m of seen) expect(`${m.vertexShader}\n${m.fragmentShader}`).not.toMatch(/#(?:endif|else)\w/);
      for (const m of seen) for (const [, names] of `${m.vertexShader}\n${m.fragmentShader}`.matchAll(/\buniform\s+(?:highp\s+)?\w+\s+([^;]+);/g)) for (const n of names.split(',').map((q) => q.trim().replace(/\[.*/, ''))) if (!own.test(n)) expect(m.uniforms, `${look} ${of}`).toHaveProperty(n);
      p.dispose();
    }
  });
  it('keeps what is seen until what takes its place is made, when the land is changed', async () => {
    const stage = stageOf(coast), p = waterView(stage), f = frameOf(coast, {}, 0);
    await settle(p, stage, f);
    const was = shown(p).length, works = withWorks(coast, [{ id: 'mole', kind: 'raise', outline: rectangle([0, 160], 12, 30), by: 9, skirt: 3 }]);
    (stage.land = works.land), stage.make.change(works.land), p.changed(works.dirty);
    expect(p.busy()).toBe(true), expect(shown(p).length).toBe(was);
    p.update(f), expect(shown(p).length).toBe(was);
    await settle(p, stage, f), expect(shown(p).length).toBeGreaterThanOrEqual(was - 1), p.dispose();
  });
  const shaderOf = async (look: string, quality: string): Promise<THREE.ShaderMaterial> => {
    const stage = stageOf(dale, look, quality), p = waterView(stage), all: THREE.ShaderMaterial[] = [];
    await settle(p, stage, frameOf(dale, {}, 0)), p.object.traverse((x) => ((m) => m?.fragmentShader?.includes('float rapidOf(') && all.push(m))((x as THREE.Mesh).material as THREE.ShaderMaterial)), p.dispose();
    return all[0];
  };
  it('whitens a river where it is steep, and never where it glides, whatever the chance', async () => {
    const line = /^float rapidOf\(.*$/m.exec((await shaderOf('real', 'low')).fragmentShader)![0], rapid = script(line, 'rapidOf', {});
    for (let chance = 0; chance <= 1; chance += 0.05) {
      expect(rapid(0.27, chance)).toBe(0), expect(rapid(1.3, chance)).toBe(1), expect(rapid(0.8, chance)).toBeGreaterThan(rapid(0.6, chance) - 1e-9);
      // (half of the places at the speed of a brisk stream have none)
      if (chance <= 0.5) expect(rapid(0.5, chance)).toBe(0);
    }
  });
  it('knows how steep the bed is under it, from whatever side it is seen: rock that falls sheer into the sea has no beach’s breakers', async () => {
    const line = /^float shelving\(.*$/m.exec((await shaderOf('real', 'low')).fragmentShader)![0];
    for (const steep of [0.07, 0.4, 2]) for (let i = 0; i < 24; i++) {
      const a = i * 0.7, b = i * 1.3, far = 10 ** ((i % 6) - 3), px = { x: Math.cos(a) * far, y: Math.sin(a) * far }, pz = { x: -Math.sin(a) * far * 7 + px.x * 0.4, y: Math.cos(a) * far * 7 + px.y * 0.4 }, by = (d: { x: number; y: number }) => () => steep * (Math.cos(b) * d.x + Math.sin(b) * d.y);
      expect(script(line, 'shelving', { dFdx: by(px), dFdy: by(pz), vec2: (x: number, y: number) => [x, y] })(1, { x: 0, y: 0 }, px, pz)).toBeCloseTo(steep, 6);
    }
  });
  it('leaves the places of the two pictures of what is seen to a game where they never come: on a phone, in a look without lines', async () => {
    for (const [look, quality, blind] of [['real', 'phone', true], ['natural', 'phone', true], ['toon', 'phone', false], ['real', 'low', false]] as const) expect(!!(await shaderOf(look, quality)).defines.BLIND, `${look} ${quality}`).toBe(blind);
  });
});

describe('what falls', () => {
  const meshes = (p: Piece): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[] => p.object.children as never;
  it('is as much as the weather, the machine and the look ask for, and none under a clear sky', () => {
    const many = (look: string, quality: string, weather: string): number => {
      const p = fallView(stageOf(coast, look, quality), foamMap());
      p.update(frameOf(coast, { weather }, 5));
      const [falling] = meshes(p), n = falling.visible ? falling.geometry.instanceCount : 0;
      return p.dispose(), n;
    };
    expect(many('real', 'high', 'clear')).toBe(0);
    expect(many('real', 'high', 'downpour')).toBeGreaterThan(many('real', 'high', 'drizzle'));
    expect(many('real', 'ultra', 'downpour')).toBeGreaterThan(many('real', 'phone', 'downpour') * 4);
    expect(many('toon', 'high', 'downpour')).toBeLessThan(many('real', 'high', 'downpour') * 0.5);
  });
  it('goes on by the clock, and does not jump when a gust comes or the wind turns within a second', () => {
    const p = fallView(stageOf(coast), foamMap()), u = (): THREE.Vector3 => (meshes(p)[0].material.uniforms.uNear.value as THREE.Vector3).clone(), off = (a: THREE.Vector3, b: THREE.Vector3): number => Math.max(...a.toArray().map((v, k) => ((d) => Math.min(d, 1 - d))(Math.abs(v - b.toArray()[k]))));
    let last: THREE.Vector3 | undefined, run = 0, drift: [number, number] = [0, 0];
    for (let i = 0; i < 180; i++) {
      const t = Math.min(1, Math.max(0, i / 60 - 1)), speed = 4 + 7 * t, to: [number, number] = [Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)];
      (run += speed / 60), (drift = [drift[0] + (to[0] * speed) / 60, drift[1] + (to[1] * speed) / 60]);
      p.update(frameOf(coast, { weather: 'snow', wind: { to, speed }, run, drift }, 500 + i / 60));
      const now = u();
      if (last) expect(off(now, last)).toBeLessThan(0.05);
      last = now;
    }
    p.dispose();
  });
  it('is the same for the same moment, whatever was drawn before it', () => {
    const told = (before: number): unknown[] => {
      const p = fallView(stageOf(coast), foamMap());
      for (let i = 0; i < before; i++) p.update(frameOf(coast, { weather: i & 1 ? 'downpour' : 'snow', wind: { to: [0, 1], speed: 9 } }, 40 + i * 0.7, { x: i * 5, y: 9, z: 40 }));
      p.update(frameOf(coast, { weather: 'snow', run: 812, drift: [300, 120] }, 77.5));
      const m = meshes(p)[0], u = m.material.uniforms, out = [m.geometry.instanceCount, ...['uNear', 'uFar', 'uPatchAt'].map((k) => (u[k].value as THREE.Vector3).toArray()), Array.from(((u.uPatch.value as THREE.DataTexture).image.data as Float32Array).slice(0, 400))];
      return p.dispose(), out;
    };
    expect(told(25)).toEqual(told(0));
  });
  it('is told where it lands and what roof keeps it off', () => {
    const land = withWorks(coast, [{ id: 'roof', kind: 'cover', outline: rectangle([20, 110], 10, 8), y: 6, height: 5 }]).land, p = fallView(stageOf(land), foamMap());
    p.update(frameOf(land, { weather: 'rain' }, 3, { x: 20, y: 12, z: 110 }));
    const m = meshes(p)[0].material.uniforms, [x0, z0, one] = (m.uPatchAt.value as THREE.Vector4).toArray(), d = (m.uPatch.value as THREE.DataTexture).image.data as Float32Array, read = (x: number, z: number): number[] => { const k = (Math.floor((z - z0) * one * 64) * 64 + Math.floor((x - x0) * one * 64)) * 4; return [...d.slice(k, k + 3)]; };
    expect(read(20, 110)[1]).toBeCloseTo(11), expect(read(30, 110)[1]).toBeLessThan(-9000);
    const w = waterAt(land, 5, 120);
    if (w) expect(read(5, 120)[2]).toBe(1);
    p.dispose();
  });
  it('has one map of where it lands wherever the eye is: rows made by themselves, and what two maps share, are alike', () => {
    const whole = new Float32Array(PATCH * PATCH * 4), parts = whole.slice(), other = whole.slice(), a = patchFrom(20, 110, CELL), b = patchFrom(33, 98, CELL), [i, j] = [0, 1].map((k) => Math.round((b[k] - a[k]) / CELL));
    patchOf(coast, a, CELL, 0, PATCH, whole), patchOf(coast, b, CELL, 0, PATCH, other);
    for (let k = PATCH - 8; k >= 0; k -= 8) patchOf(coast, a, CELL, k, k + 8, parts);
    expect(parts).toEqual(whole), expect(Math.abs(i % 4) + Math.abs(j % 4)).toBe(0), expect(i).not.toBe(0);
    for (let z = Math.max(0, j); z < PATCH + Math.min(0, j); z += 5) for (let x = Math.max(0, i); x < PATCH + Math.min(0, i); x += 3) {
      const at = (z * PATCH + x) * 4, to = ((z - j) * PATCH + x - i) * 4;
      expect(Math.max(...run(4, (k) => Math.abs(whole[at + k] - other[to + k])))).toBeLessThan(1e-3);
    }
  });
  it('lightning strikes by the clock, more often the more thunder there is, and is told of once, with how far off its thunder is', () => {
    const strokes = (much: number): Set<number> => new Set(run(60000, (i) => strokeAt(7, much, i * 0.05)?.id ?? -1).filter((i) => i >= 0));
    expect(strokes(0).size).toBe(0), expect(strokes(0.1).size).toBeGreaterThan(20), expect(strokes(0.6).size).toBeGreaterThan(strokes(0.1).size * 3);
    expect(strokeAt(7, 0.6, 1234.5)).toEqual(strokeAt(7, 0.6, 1234.5));
    const told: [number, number][] = [], stage = stageOf(coast), p = fallView(stage, foamMap(), (far, s) => told.push([far, s])), seen = new Set<number>(), flash = stage.air.uniforms.uFlash.value as THREE.Vector4;
    for (let i = 0; i < 3000; i++) {
      const s = strokeAt(coast.model.seed, 0.6, i / 30);
      if (s) seen.add(s.id);
      if (!s && i % 30) continue;
      p.update(frameOf(coast, { weather: 'storm' }, i / 30));
      // (and the sky may light up with it)
      expect(flash.toArray()).toEqual(s ? [...s.at, s.flash, 0] : [0, 0, 0, 0]);
    }
    expect(seen.size).toBeGreaterThan(5), expect(told.length).toBe(seen.size);
    for (const [far, s] of told) expect(s).toBeCloseTo(far / 343, 6);
    p.dispose();
  });
  it('a bolt hangs together from the cloud to the ground', () => {
    const b = boltOf(3, [100, 12, -40], 1200, 0.13), ends = new Set(run(b.length / 7, (i) => b.slice(i * 7 + 3, i * 7 + 6).join())), starts = run(b.length / 7, (i) => b.slice(i * 7, i * 7 + 3).join());
    expect(b[1]).toBe(1200), expect(ends.has([100, 12, -40].join())).toBe(true);
    for (const s of starts.slice(1)) expect(ends.has(s)).toBe(true);
  });
});
