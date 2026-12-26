// The air, the materials and the finish without a graphics card: that every material of three.js's takes the change and keeps
// its own, that nothing is said twice in a shader, that pictures are counted and let go, and that a renderer is given back as it was.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { doJob, lookOf, LOOKS, makeHere, now, plan, stateOf, type Land, type Maker, type Paint } from '../src';
import { GUST_LOOP } from '../src/sky';
import { AIR_GLSL, CLOCK, dress, makeAir, shadeOf, tellsLines, type Dress } from '../src/three/air';
import { CLOUD_SHADE_GLSL } from '../src/three/clouds';
import { makeFinish } from '../src/three/finish';
import { toGeometry } from '../src/three/geometry';
import { materialOf, pictured, shadowOf } from '../src/three/materials';
import { skyView } from '../src/three/sky';
import { CLOUDY_GLSL, FACING_GLSL } from '../src/three/shaders';
import { qualityOf, type Quality, type Stage } from '../src/three/types';

const { model } = plan({ place: 'hills', seed: 3, size: 256 }), land = { model, low: 12 } as Land, tiny: Quality = { ...qualityOf('medium'), texture: 16 };
const SHADERS: Record<string, keyof typeof THREE.ShaderLib> = { MeshStandardMaterial: 'physical', MeshPhysicalMaterial: 'physical', MeshLambertMaterial: 'lambert', MeshPhongMaterial: 'phong', MeshToonMaterial: 'toon', MeshBasicMaterial: 'basic', PointsMaterial: 'points', SpriteMaterial: 'sprite', MeshDepthMaterial: 'depth', MeshDistanceMaterial: 'distance' };
const opened = (s: string): string => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, name: string) => {
  const chunk = (THREE.ShaderChunk as Record<string, string>)[name];
  if (chunk === undefined) throw new Error(`no chunk ${name}`);
  return opened(chunk);
});
/** What three.js would hand to a graphics card, its includes put in, and before that. */
function made(m: THREE.Material): { vertex: string; fragment: string; uniforms: Record<string, THREE.IUniform> } {
  const lib = THREE.ShaderLib[SHADERS[m.type]], s = { uniforms: { ...lib.uniforms }, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(s as THREE.WebGLProgramParametersWithUniforms, null as never);
  return { vertex: opened(s.vertexShader), fragment: opened(s.fragmentShader), uniforms: s.uniforms };
}
/** Names a shader declares at its top more than once, of those that are this library's (three.js has some twice, on either side of an `#if`). */
const twice = (s: string): string[] => {
  const seen = new Map<string, number>();
  let deep = 0;
  for (const line of s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split(/(?<=[;{}])|\n/)) {
    const d = deep === 0 ? /^\s*(?:flat )?(?:uniform|varying|attribute|in|out)\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;]+);/.exec(line) : null, f = deep === 0 ? /^\s*(?:float|vec[234]|void|uint|mat[34]|bool)\s+(\w+)\s*\(([^)]*)\)\s*\{/.exec(line) : null;
    for (const n of d ? d[1].split(',').map((x) => x.replace(/\[.*/, '').trim()) : f ? [`${f[1]}(${f[2]})`] : []) seen.set(n, (seen.get(n) ?? 0) + 1);
    deep += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
  }
  return [...seen].filter(([n, c]) => c > 1 && (/^u[A-Z]|^v(Place|State|Spot|Year|Seen|Who|Own)/.test(n) || /^(noise2|patch3|speck|snowLies|airGone|gustAt|cloudy|facing)/.test(n))).map(([n]) => n);
};
const KINDS: [string, () => THREE.Material][] = [['standard', () => new THREE.MeshStandardMaterial()], ['physical', () => new THREE.MeshPhysicalMaterial()], ['lambert', () => new THREE.MeshLambertMaterial()], ['phong', () => new THREE.MeshPhongMaterial()], ['toon', () => new THREE.MeshToonMaterial()]];
const FULL: Dress = { sway: true, tread: true, many: true, both: true, turns: ['#446633', '#335522', '#aa6622', null], varies: '#223311', through: 0.8, lines: 0.34 };

describe('a dressed material', () => {
  it.each(KINDS)('of the kind %s has the light, the air and the wind put into it, and nothing twice', (_, make) => {
    for (const o of [{}, FULL]) {
      const { vertex, fragment, uniforms } = made(dress(make(), makeAir(), o));
      for (const s of ['#define RE_Direct lookDirect', 'throughAir(outgoingLight, vPlace)', 'ownLines = vec4(facingPut', 'skyFace )', 'snowLies(vPlace', 'uShadowTint.rgb']) expect(fragment).toContain(s);
      // (each kind of lamp tells how much of it is shut out: three.js's own way of multiplying it in is gone)
      expect(fragment).not.toMatch(/directLight\.color \*= \( directLight\.visible/);
      expect(fragment.match(/lampShade = \( directLight\.visible/g)!.length).toBeGreaterThanOrEqual(3);
      expect(fragment.match(/lampNear = 1\.0/g)).toHaveLength(2), expect(fragment.match(/lampNear = 0\.0;/g)!.length).toBeGreaterThanOrEqual(2);
      expect(vertex).toContain('vec4 placeAt'), expect(twice(vertex)).toEqual([]), expect(twice(fragment)).toEqual([]);
      // whatever the shaders name is given to them
      for (const s of [vertex, fragment]) for (const [, names] of s.matchAll(/uniform (?:highp )?\w+ (u[A-Z][^;]*);/g)) for (const n of names.split(',').map((x) => x.replace(/\[.*/, '').trim())) expect(uniforms, n).toHaveProperty(n);
    }
  });
  it('without light in it still has the air, and points and sprites too', () => {
    for (const m of [new THREE.MeshBasicMaterial(), new THREE.PointsMaterial(), new THREE.SpriteMaterial()]) {
      const { vertex, fragment } = made(dress(m, makeAir()));
      expect(fragment).toContain('throughAir(outgoingLight, vPlace)'), expect(vertex).toMatch(/vPlace = /), expect(twice(vertex)).toEqual([]), expect(twice(fragment)).toEqual([]);
    }
  });
  it('keeps what was put into it before, does that first, and is told apart by it', () => {
    const air = makeAir(), done: string[] = [], m = new THREE.MeshStandardMaterial();
    m.onBeforeCompile = (s) => (done.push(s.fragmentShader.includes('lookDirect') ? 'late' : 'early'), void (s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= 0.5; // mine')));
    m.customProgramCacheKey = () => 'mine/3/true';
    dress(m, air, { more: (s) => void done.push(s.fragmentShader.includes('lookDirect') ? 'after' : 'before'), key: 'k' });
    const { fragment } = made(m);
    expect(done).toEqual(['early', 'after']), expect(fragment).toContain('// mine'), expect(fragment).toContain('lookDirect'), expect(m.customProgramCacheKey()).toContain('mine/3/true');
    // another that was changed otherwise has another key; two alike share one program
    const plain = () => dress(new THREE.MeshStandardMaterial(), air).customProgramCacheKey();
    expect(plain()).toBe(plain()), expect(plain()).not.toBe(m.customProgramCacheKey());
    const keys = [{}, { sway: true }, { tread: true }, { many: true }, { both: true }, { turns: FULL.turns }, { key: 'x' }].map((o) => dress(new THREE.MeshStandardMaterial(), air, o).customProgramCacheKey());
    expect(new Set(keys).size).toBe(keys.length);
    // what is only a number is no other program
    expect(dress(new THREE.MeshStandardMaterial(), air, { snow: 0.3, lines: 0, through: 0.5, wet: false, varies: '#ff0000' }).customProgramCacheKey()).toBe(plain());
  });
  it('is dressed once, and in another place takes the first one’s air off', () => {
    const a = makeAir(), b = makeAir(), m = new THREE.MeshStandardMaterial(), other = m.onBeforeCompile;
    expect(tellsLines(m)).toBe(false), dress(m, a), expect(tellsLines(m)).toBe(true);
    const does = m.onBeforeCompile, version = m.version;
    dress(m, a), expect(m.onBeforeCompile).toBe(does), expect(m.version).toBe(version), expect(does).not.toBe(other);
    dress(m, b);
    const { fragment, uniforms } = made(m);
    expect(uniforms.uTime).toBe(b.uniforms.uTime), expect(fragment.match(/void lookDirect/g)).toHaveLength(1), expect(m.version).toBeGreaterThan(version);
  });
  it('tells the finish that grass is no wall and leaves are there, and lets go of who is gone', () => {
    const air = makeAir(), grass = dress(new THREE.MeshStandardMaterial(), air, { lines: 0 }), leaf = dress(new THREE.MeshStandardMaterial({ alphaToCoverage: true }), air, { lines: 0.34 }), wall = dress(new THREE.MeshStandardMaterial(), air), glass = dress(new THREE.MeshStandardMaterial({ transparent: true }), air, { lines: 0 });
    expect([grass, leaf, wall, glass].map((m) => air.tells.get(m))).toEqual([true, false, undefined, undefined]);
    // (what is not see-through is laid on as it was, whole)
    expect([grass.blending, grass.blendSrc, grass.blendDst, grass.blendSrcAlpha, grass.blendDstAlpha]).toEqual([THREE.CustomBlending, THREE.OneFactor, THREE.ZeroFactor, THREE.OneFactor, THREE.ZeroFactor]), expect(wall.blending).toBe(THREE.NormalBlending);
    grass.dispose(), expect([...air.tells.keys()]).toEqual([leaf]);
  });
  it('has the shade of far hills and the net of light under water, and neither before there are lamps and water', () => {
    const air = makeAir(), { fragment } = made(dress(new THREE.MeshStandardMaterial(), air));
    expect(fragment).toContain('hillsLit(vPlace) * netted(vPlace)'), expect(air.uniforms.uHillsAt.value.z).toBe(0), expect(air.uniforms.uNet.value).toBe(0);
  });
  it('has no second fog over it, and a shader of somebody’s own is left alone', () => {
    const m = dress(new THREE.MeshStandardMaterial(), makeAir()), own = new THREE.ShaderMaterial();
    expect(m.fog).toBe(false);
    const was = own.onBeforeCompile;
    expect(dress(own, makeAir()).onBeforeCompile).toBe(was), expect(tellsLines(own)).toBe(false);
    // (but it may tell of its lines, as water does)
    expect(tellsLines(new THREE.ShaderMaterial({ fragmentShader: 'layout(location = 1) out highp vec4 ownLines; void main() {}' }))).toBe(true);
  });
  it('and its shadow move, come and go by the same words', () => {
    const air = makeAir(), lit = made(dress(new THREE.MeshStandardMaterial(), air, FULL)), part = (s: string, from: string, to: string): string => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)));
    for (const from of ['depth', 'distance'] as const) {
      const m = shadeOf(from, air, FULL), shade = made(m);
      expect(part(shade.vertex, 'vec4 placeAt', 'vPlace = placeAt')).toBe(part(lit.vertex, 'vec4 placeAt', 'vPlace = placeAt'));
      for (const [a, b] of [['float spotted', 'bool shedAt'], ['vec4 turnA, turnB', '#ifdef USE_ALPHATEST']]) expect(part(shade.fragment, a, b).length).toBeGreaterThan(40), expect(part(shade.fragment, a, b)).toBe(part(lit.fragment, a, b));
      expect(shade.fragment).not.toContain('lookDirect'), expect(twice(shade.vertex)).toEqual([]), expect(twice(shade.fragment)).toEqual([]);
      expect((shade.uniforms.uTurns.value as THREE.Vector4[]).map((v) => v.w)).toEqual([1, 1, 1, 0]);
    }
  });
  it('turns through the year by four colours, and one that is not there is not black', () => {
    const turns = made(dress(new THREE.MeshStandardMaterial(), makeAir(), { turns: [null, '#336622', '#cc7722', null] })).uniforms.uTurns.value as THREE.Vector4[], fall = new THREE.Color('#cc7722');
    expect(turns.map((v) => v.w)).toEqual([0, 1, 1, 0]);
    // the winter has what fell, and the spring what that was
    expect(turns[3].x).toBeCloseTo(fall.r, 6), expect(turns[0].x).toBeGreaterThan(0);
  });
});

describe('the air', () => {
  it('has what the moment, the land and the look say, in numbers that never grow', () => {
    const air = makeAir(), u = air.uniforms, day = now(model, { ...stateOf(model, { hour: 11, day: 100, weather: 'fair' }), time: CLOCK * 3 + 5, run: GUST_LOOP * 4 + 7 });
    air.setLook(lookOf('ink')), air.setLand(land), air.setNow(day);
    expect(u.uTime.value).toBeCloseTo(5, 6), expect(u.uRun.value).toBeCloseTo(7, 6), expect(u.uFogFloor.value).toBe(12);
    expect(u.uShade.value.toArray()).toEqual([2, 3, lookOf('ink').edge, lookOf('ink').hatch]), expect(u.uSunTo.value.toArray()).toEqual([...day.light.to]), expect(u.uFog.value.x).toBe(day.light.fog.dense);
    expect(u.uUnder.value.z).toBe(0), air.setNow(day, 31), expect(u.uUnder.value.toArray()).toEqual([day.light.under.dense, 31, 1]);
    // (its line is as dark at night, when an eye opens, as by day)
    const night = now(model, stateOf(model, { hour: 0, weather: 'clear' }));
    air.setLook({ ...lookOf('ink'), lineColor: '#808080' }), air.setNow(day);
    const by = u.uLine.value.x * day.light.expose;
    air.setNow(night), expect(u.uLine.value.x * night.light.expose).toBeCloseTo(by, 6);
  });
  it('has a painter’s blue shade beside the sun, and not on all there is under a shut sky', () => {
    const air = makeAir(), tint = (hour: number, weather: string): number => (air.setNow(now(model, stateOf(model, { hour, weather }))), air.uniforms.uShadowTint.value.w);
    air.setLook(lookOf('toon'));
    const { shadowed } = lookOf('toon');
    expect(tint(11, 'clear')).toBeCloseTo(shadowed, 2), expect(tint(11, 'blizzard')).toBeLessThan(shadowed * 0.4), expect(tint(11, 'overcast')).toBeLessThan(shadowed * 0.5), expect(tint(11, 'fair')).toBeCloseTo(shadowed, 1);
  });
  it('fills a drawn look’s shade less where snow lies under a shut sky: a blizzard by day was white on white, and a tree at twenty metres was gone', () => {
    const air = makeAir(), filled = (weather: string): number => (air.setNow(now(model, stateOf(model, { day: 171, hour: 12, weather }))), air.uniforms.uMore.value.x);
    air.setLook(lookOf('toon'));
    const { fill } = lookOf('toon');
    expect(filled('clear')).toBeCloseTo(fill, 6), expect(filled('storm')).toBeCloseTo(fill, 6), expect(filled('blizzard')).toBeLessThan(fill * 0.4), expect(filled('blizzard')).toBeGreaterThan(0);
  });
  it('has clouds throw the shade on things that they throw on the ground and the water', () => {
    // (one is for a corner of a mesh and leaves the finest part out: every other number is the same)
    const numbers = (s: string): string[] => [...s.matchAll(/(?<![\w.])\d+\.\d+/g)].map((m) => String(Number(m[0]))), fine = ['4', '2', '0.5', '0.16'];
    const all = numbers(CLOUD_SHADE_GLSL).sort(), mine = [...numbers(CLOUDY_GLSL), ...fine].sort();
    expect(mine).toEqual(all);
  });
  it('is asked for by its own names only', () => {
    const { uniforms } = makeAir();
    for (const [, names] of AIR_GLSL.matchAll(/uniform \w+ ([^;]+);/g)) for (const n of names.split(',')) expect(uniforms).toHaveProperty(n.trim());
  });
});

describe('a look', () => {
  it('says all there is to say, within its bounds', () => {
    const keys = Object.keys(LOOKS[0]).sort();
    for (const l of LOOKS) {
      expect(Object.keys(l).sort(), l.id).toEqual(keys);
      for (const k of ['chunk', 'rough', 'grain', 'relief', 'edge', 'shadowed', 'fill', 'rim', 'lineOwn', 'hatch', 'poster', 'bloom', 'smear'] as const) expect(l[k], `${l.id} ${k}`).toBeGreaterThanOrEqual(0), expect(l[k], `${l.id} ${k}`).toBeLessThanOrEqual(1);
      // light in steps has some, and the shader knows four
      expect(l.shade === 'cel' ? l.bands >= 1 && l.bands <= 4 : l.bands === 0, l.id).toBe(true), expect(l.bright).toBeGreaterThan(0.5);
    }
  });
  it('that is as light is changes nothing in it', () => {
    const l = lookOf('real');
    expect([l.fill, l.rim, l.shadowed, l.hatch, l.line, l.poster, l.smear, l.saturation, l.contrast, l.warm]).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 0]);
  });
});

const PAINTS: Record<string, Paint> = {
  leaf: { color: '#446633', kind: 'leaf', picture: 'oak', both: true, turns: ['#557733', '#446633', '#aa6622', null], varies: '#667722' }, rock: { color: '#777777', kind: 'matte', surface: 'granite' },
  bark: { color: '#554433', kind: 'matte', surface: 'bark' }, glass: { color: '#8844cc', kind: 'glass' }, glow: { color: '#ff8822', kind: 'glow' }, ice: { color: '#bbddee', kind: 'ice' }, metal: { color: '#888888', kind: 'metal' },
};
/** A maker that counts what it is asked, and does it when told to. */
const counting = (): Maker & { asked: string[]; go: () => Promise<void> } => {
  const asked: string[] = [], jobs: (() => void)[] = [];
  return { asked, ask: (kind, ask) => new Promise((r) => (asked.push(`${kind} ${JSON.stringify(ask)}`), jobs.push(() => r(doJob(land, kind, ask))))), run: () => {}, change: () => {}, get waiting() { return jobs.length; }, dispose: () => {}, go: async () => { jobs.splice(0).forEach((j) => j()), await new Promise((r) => setTimeout(r, 0)); } };
};
const stageOf = (look: string, quality = tiny, make: Maker = makeHere(land, () => 0)): Stage => ({ land, look: lookOf(look), quality, air: makeAir(), make });

describe('a paint as a material', () => {
  it('has its nature, and is a whole shader in every look', () => {
    for (const l of LOOKS) for (const [name, paint] of Object.entries(PAINTS)) {
      const m = materialOf(paint, stageOf(l.id, tiny, counting()), { sway: name === 'leaf', many: true }), { vertex, fragment } = made(m);
      expect(twice(vertex), `${l.id} ${name}`).toEqual([]), expect(twice(fragment), `${l.id} ${name}`).toEqual([]);
      expect(m.side).toBe(paint.both ? THREE.DoubleSide : THREE.FrontSide), expect(m.alphaToCoverage).toBe(name === 'leaf'), m.dispose();
    }
    expect(materialOf(PAINTS.metal, stageOf('real')).metalness).toBeGreaterThan(0.5), expect(materialOf(PAINTS.glass, stageOf('real')).roughness).toBeLessThan(0.2);
  });
  it('asks for its pictures once whoever wants them, shows a blank until they are there, and has them let go when the last is', async () => {
    const make = counting(), stage = stageOf('painted', tiny, make), a = materialOf(PAINTS.leaf, stage), b = materialOf(PAINTS.leaf, stage, { sway: true }), blank = a.map;
    expect(make.asked.filter((x) => x.startsWith('leaf'))).toHaveLength(1), expect(blank).toBeTruthy(), expect(b.map).toBe(blank);
    await make.go(), await pictured(a), await pictured(b);
    expect(a.map).not.toBe(blank), expect(a.map).toBe(b.map), expect(a.map!.mipmaps!.length).toBeGreaterThan(2);
    // one asked for later has them at once
    const c = materialOf(PAINTS.leaf, stage);
    expect(c.map).toBe(a.map), expect(make.asked).toHaveLength(1);
    let gone = 0;
    a.map!.addEventListener('dispose', () => gone++), a.dispose(), b.dispose(), c.dispose(), a.dispose();
    // (it is kept a while for who comes back; what is too much is let go)
    expect(gone).toBe(0), expect(materialOf(PAINTS.leaf, stage).map).toBe(b.map);
  });
  it('let go before its picture came never takes it', async () => {
    const make = counting(), m = materialOf(PAINTS.rock, stageOf('real', { ...tiny, texture: 32 }, make)), blank = m.map;
    m.dispose(), await make.go(), await pictured(m), expect(m.map).toBe(blank);
  });
  it('lets go of what nobody has used for long, the oldest first', async () => {
    const make = counting(), big: Quality = { ...tiny, texture: 1024 }, gone: string[] = [], of = async (surface: string): Promise<void> => {
      // (the pictures themselves are not looked at: they are only large)
      const give: Maker = { ...make, ask: (() => Promise.resolve({ color: new Uint8Array(4), detail: new Uint8Array(4), metres: 2 })) as never }, m = materialOf({ color: '#777777', kind: 'matte', surface }, stageOf('real', big, give));
      await pictured(m), m.map!.addEventListener('dispose', () => gone.push(surface)), m.dispose();
    };
    for (const s of ['granite', 'sandstone', 'limestone', 'basalt', 'slate', 'bark', 'grass', 'sand', 'gravel', 'mud', 'moss', 'snow']) await of(s);
    expect(gone.length).toBeGreaterThan(0), expect(gone.length).toBeLessThan(12), expect(gone[0]).toBe('granite');
  });
  it('has a shadow of its own only where three.js’s would be wrong', () => {
    const stage = stageOf('real');
    expect(shadowOf(PAINTS.rock, stage)).toBeUndefined(), expect(shadowOf(PAINTS.leaf, stage)).toBeInstanceOf(THREE.MeshDepthMaterial), expect(shadowOf(PAINTS.rock, stage, { many: true })).toBeInstanceOf(THREE.MeshDepthMaterial);
  });
});

describe('a geometry', () => {
  it('keeps tints above one, and all that a vertex says', () => {
    const g = toGeometry({ position: new Float32Array(9), normal: new Float32Array(9).fill(1), color: new Float32Array([1.7, 1, 1, 1, 1, 1, 1, 1, 1]), index: new Uint32Array([0, 1, 2]), sway: new Float32Array(9) } as never);
    expect(g.getAttribute('color').getX(0)).toBeCloseTo(1.7, 5), expect(g.getAttribute('sway').itemSize).toBe(3);
  });
});

/** A renderer that only writes down what it is told. */
function fake(w = 640, h = 360) {
  const drawn: { into: THREE.RenderTarget | null; what: string; of: THREE.Material; tone: number; exposure: number; attachments: number }[] = [];
  let into: THREE.RenderTarget | null = null, buffers = 2;
  const own = (_c: unknown, _s: unknown, _g: unknown, m: THREE.Material): void => void drawn.push({ into, what: m.name, of: m, tone: r.toneMapping, exposure: r.toneMappingExposure, attachments: buffers });
  const r = {
    drawn, toneMapping: THREE.LinearToneMapping as THREE.ToneMapping, toneMappingExposure: 0.7, autoClear: true, shadowMap: { autoUpdate: true }, xr: { isPresenting: false }, capabilities: { logarithmicDepthBuffer: false, reversedDepthBuffer: false },
    getRenderTarget: () => into, setRenderTarget: (t: THREE.RenderTarget | null) => void (into = t), getDrawingBufferSize: (v: THREE.Vector2) => v.set(w, h), renderBufferDirect: own,
    getContext: () => ({ COLOR_ATTACHMENT0: 1, COLOR_ATTACHMENT1: 2, NONE: 0, drawBuffers: (l: number[]) => (buffers = l.filter(Boolean).length) }),
    render(s: THREE.Object3D) { s.traverse((x) => (x as THREE.Mesh).isMesh && r.renderBufferDirect(null, null, null, (x as THREE.Mesh).material as THREE.Material)); },
  };
  return r;
}
describe('the painted sky', () => {
  it('is another at once after a jump, and strip by strip while a day goes by in a minute', () => {
    const stage: Stage = { land, look: lookOf('real'), quality: qualityOf('low'), air: makeAir(), make: makeHere(land, () => 0) }, sky = skyView(stage), camera = new THREE.PerspectiveCamera(), parts: number[] = [];
    let into: THREE.WebGLRenderTarget | null = null, time = 100;
    const renderer = { autoClear: true, xr: { enabled: false }, getRenderTarget: () => null, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void (into = t), render: () => void parts.push(into!.scissor.z / into!.width) } as unknown as THREE.WebGLRenderer;
    const frame = (hour: number, dt: number, weather = 'cloudy'): number[] => {
      const f = { renderer, scene: new THREE.Scene(), camera, size: [100, 60] as [number, number], dt, time: (time += dt), now: now(model, { ...stateOf(model, { hour, day: 172, weather }), time }), until: 0 };
      return (parts.length = 0), sky.update(f), sky.before!(f), [...parts];
    };
    expect(frame(12, 0.016)).toEqual([1]), expect(frame(12, 0.016)).toEqual([1 / 32]), expect(frame(12, 0)).toEqual([]);
    // the hour is set to night, the weather turns over, and a page whose clock stands is told of another hour
    expect(frame(23.5, 0.016)).toEqual([1]), expect(frame(23.5, 0.016, 'storm')).toEqual([1]), expect(frame(18, 0.016, 'storm')).toEqual([1]), expect(frame(19.5, 0, 'storm')).toEqual([1]);
    let most = 0, all = 0;
    frame(20.5, 0.016);
    for (let i = 0; i < 60 * 60; i++) for (const part of frame((20.5 + (i / 60 / 60) * 24) % 24, 1 / 60)) (most = Math.max(most, part)), (all += part);
    // (never the whole of it in one frame, and all of it often enough that a sunset is seen in it)
    expect(most).toBeLessThan(0.25), expect(all).toBeGreaterThan(3600 / 32), sky.dispose();
  });
});
describe('what a point says of its lines', () => {
  // (the shader's own rule, `toldTwice`, as numbers)
  const [, by, and] = /mod\(v \* \((\d+)\.0 \* v \+ (\d+)\.0\), 256\.0\)/.exec(FACING_GLSL)!.map(Number), twice = (v: number): number => 255 - ((v * (by * v + and)) % 256);
  it('is said twice, so that a point mixed of two things is known for that', () => {
    expect(twice(0)).toBe(255), expect(new Set(Array.from({ length: 256 }, (_, v) => twice(v))).size).toBe(256);
    let taken = 0, all = 0;
    for (let a = 0; a < 256; a++) for (let b = 0; b < a; b++) for (const share of [0.25, 0.5, 0.75]) all++, (taken += Math.abs(twice(Math.round(a * share + b * (1 - share))) - Math.round(twice(a) * share + twice(b) * (1 - share))) < 1 ? 1 : 0);
    expect(taken / all).toBeLessThan(0.02);
  });
});
describe('the finish', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000), air = makeAir(), day = now(model, stateOf(model, { hour: 11, weather: 'fair' })), mine = dress(new THREE.MeshStandardMaterial({ name: 'mine' }), air), theirs = new THREE.MeshBasicMaterial({ name: 'theirs' });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), mine), new THREE.Mesh(new THREE.BoxGeometry(), theirs), new THREE.Mesh(new THREE.BoxGeometry(), mine));
  const run = (look: string, quality: string, r = fake()) => {
    const f = makeFinish({ look: lookOf(look), quality: qualityOf(quality), air });
    return f.render(r as never, scene, camera, day), { f, r };
  };
  it('is one draw of the scene and no more on a phone, for a look without lines', () => {
    const { r } = run('real', 'phone');
    expect(r.drawn.map((d) => [d.what, d.into])).toEqual([['mine', null], ['theirs', null], ['mine', null]]), expect(r.drawn[0].tone).toBe(THREE.ACESFilmicToneMapping), expect(run('painted', 'phone').r.drawn[0].exposure).toBeCloseTo(day.light.expose * lookOf('painted').bright, 6);
  });
  it('draws lines from a second picture that only a place’s own materials write', () => {
    const { r } = run('ink', 'phone'), [a, b, c, last] = r.drawn;
    expect(r.drawn).toHaveLength(4), expect([a.attachments, b.attachments, c.attachments]).toEqual([2, 1, 2]), expect(a.into).not.toBeNull(), expect(last.into).toBeNull();
    // (what the picture is before it is laid out for a screen is left as it is)
    expect(a.tone).toBe(THREE.NoToneMapping);
  });
  it('gives the renderer back as it was, and draws to where that was set to draw', () => {
    for (const l of LOOKS) for (const q of ['phone', 'low', 'medium', 'high']) {
      const r = fake(), into = new THREE.WebGLRenderTarget(200, 100), own = r.renderBufferDirect;
      r.setRenderTarget(into), run(l.id, q, r);
      expect([r.toneMapping, r.toneMappingExposure, r.autoClear, r.shadowMap.autoUpdate, r.renderBufferDirect, r.getRenderTarget()], `${l.id} ${q}`).toEqual([THREE.LinearToneMapping, 0.7, true, true, own, into]), expect(r.drawn.at(-1)!.into).toBe(into);
    }
  });
  it('has all of itself for a camera without perspective too, and measures by how much that sees', () => {
    const r = fake(), f = makeFinish({ look: lookOf('ink'), quality: qualityOf('medium'), air }), flat = new THREE.OrthographicCamera(-32, 32, 18, -18, 1, 500), of = (): Record<string, THREE.IUniform> => (r.drawn.at(-1)!.of as THREE.ShaderMaterial).uniforms;
    f.render(r as never, scene, flat, day), expect(r.drawn.length).toBeGreaterThan(4), expect(of().uFlat.value).toBeCloseTo(18 * 1.92, 6), expect(of().uLens.value.toArray().map((x: number) => +x.toFixed(6))).toEqual([1, 500, 32, 18]);
    f.render(r as never, scene, camera, day), expect(of().uFlat.value).toBe(0), f.dispose();
  });
  it('reads what grass and leaves say by how opaque they are, and gives them back as they were', () => {
    const a = makeAir(), grass = dress(new THREE.MeshStandardMaterial(), a, { lines: 0 }), leaf = dress(new THREE.MeshStandardMaterial({ alphaToCoverage: true, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), a), s = new THREE.Scene(), seen: unknown[] = [], r = fake(), own = r.renderBufferDirect;
    s.add(new THREE.Mesh(new THREE.BoxGeometry(), grass), new THREE.Mesh(new THREE.BoxGeometry(), leaf));
    r.renderBufferDirect = (c, x, g, m) => (seen.push(m.blendSrcAlpha), own(c, x, g, m));
    makeFinish({ look: lookOf('natural'), quality: qualityOf('medium'), air: a }).render(r as never, s, camera, day);
    expect(seen.slice(0, 2)).toEqual([THREE.ZeroFactor, THREE.OneFactor]), expect([grass.blendSrcAlpha, grass.blendDstAlpha, leaf.blendSrcAlpha, leaf.blendDstAlpha]).toEqual([THREE.OneFactor, THREE.ZeroFactor, THREE.ZeroFactor, THREE.OneFactor]);
  });
  it('has every name in its shaders given to it, once', () => {
    for (const l of LOOKS) for (const q of ['phone', 'medium', 'high']) for (const { of } of run(l.id, q).r.drawn) if ((of as THREE.ShaderMaterial).isShaderMaterial) {
      const { fragmentShader: f, uniforms, defines } = of as THREE.ShaderMaterial, s = opened(f.replace(/#ifdef (LINES|SMEAR|SHUT|FILM)\n([\s\S]*?)#endif/g, (_, name: string, x: string) => (name in defines! ? x : '')));
      expect(twice(s), `${l.id} ${q}`).toEqual([]);
      for (const [, names] of s.matchAll(/^uniform (?:highp )?\w+ ([^;]+);|(?<=; )uniform (?:highp )?\w+ ([^;]+);/gm)) for (const n of (names ?? '').split(',').filter(Boolean)) expect(uniforms, `${l.id} ${q} ${n}`).toHaveProperty(n.trim());
    }
  });
  it('lets go of all it made when the look changes, and when it is done with', () => {
    const { f, r } = run('ink', 'medium'), targets = new Set(r.drawn.map((d) => d.into).filter((t) => !!t)), gone = new Set<unknown>();
    expect(targets.size).toBeGreaterThan(1), targets.forEach((t) => t!.addEventListener('dispose', () => gone.add(t)));
    f.restyle(), expect(gone.size).toBe(targets.size), f.dispose();
  });
});
