// What a frame costs the graphics card and the processor: `window.measure(cell)` makes a place, stands in it and draws it over and over, `scripts/measure.cjs` asks it for one cell after another.
// The card is asked by its own clock (EXT_disjoint_timer_query_webgl2), so nothing here waits for a screen; and it is kept busy meanwhile, for one that idles runs at a fraction of its pace.
import * as THREE from 'three';
import { derive, groundAt, landFrom, waterAt, type Land, type Request, type StateLike } from '../src';
import type { Maker } from '../src/make';
import { makeAway, View } from '../src/three';
import { Away, pool } from './preview/away';

export interface MeasureCell {
  what: string;
  request: Request;
  look?: string;
  quality?: string;
  state?: StateLike;
  /** Pixels of the picture. */
  size: [number, number];
  /** Where the eye stands and which way it looks, degrees from north, clockwise, and up; without `at` where `derive` has one begin. */
  eye: { at?: [number, number]; up?: number; way?: number; tilt?: number };
  /** Frames that are timed. */
  frames?: number;
  /** Tells the parts of the picture apart too. */
  split?: boolean;
  /** Seconds of walking, at the pace of a screen, after the standing. */
  walk?: number;
}
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }), gl = renderer.getContext() as WebGL2RenderingContext, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null, told = gl.getExtension('WEBGL_debug_renderer_info');
(renderer.shadowMap.enabled = true), (renderer.shadowMap.type = THREE.PCFShadowMap), (renderer.info.autoReset = false), renderer.setPixelRatio(1);
document.body.append(renderer.domElement);
const card = String(told ? gl.getParameter(told.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), lands = new Map<string, Promise<Land>>(), channel = new MessageChannel(), meshers = pool(() => new Worker(new URL('../src/worker.ts', import.meta.url), { type: 'module' }));
/** Makes a land in a worker of its own: all that are wanted at once, before anything is timed. */
async function shaped(request: Request): Promise<Land> {
  const away = new Away();
  try {
    return landFrom((await away.ask('shape', { request })).land);
  } finally {
    away.stop();
  }
}
const landOf = (request: Request): Promise<Land> => ((key) => lands.get(key) ?? (lands.set(key, shaped(request)), lands.get(key)!))(JSON.stringify(request));
const prepare = async (all: Request[]): Promise<void> => void (await Promise.all(all.map(landOf)));
/** A turn of the page's own loop, sooner than a timer gives one. */
const breath = (): Promise<void> => new Promise((r) => ((channel.port1.onmessage = () => r()), channel.port2.postMessage(0)));
const screen_ = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
const part = (list: number[], share: number): number => ((s) => s[Math.min(s.length - 1, Math.floor(share * s.length))] ?? 0)([...list].sort((a, b) => a - b)), mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / (l.length || 1);

/** Times stretches of drawing, each under a name, and gives what each came to when the card has told. */
class Clock {
  private open: { q: WebGLQuery; name: string; frame: number } | null = null;
  private asked: { q: WebGLQuery; name: string; frame: number }[] = [];
  private spare: WebGLQuery[] = [];
  readonly ms: Record<string, number>[] = [];
  /** Whether the card changed its pace, or was taken away, while it was timed. */
  broken = 0;
  begin(name: string, frame: number): void {
    if (this.open?.name === name && this.open.frame === frame) return;
    this.end();
    const q = this.spare.pop() ?? gl.createQuery()!;
    gl.beginQuery(timer!.TIME_ELAPSED_EXT, q), (this.open = { q, name, frame });
  }
  end(): void {
    if (this.open) gl.endQuery(timer!.TIME_ELAPSED_EXT), this.asked.push(this.open), (this.open = null);
  }
  /** Reads what is there, and gives how many frames are not. */
  read(): number {
    if (gl.getParameter(timer!.GPU_DISJOINT_EXT)) this.broken++;
    while (this.asked.length && gl.getQueryParameter(this.asked[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, name, frame } = this.asked.shift()!, at = (this.ms[frame] ??= {});
      (at[name] = (at[name] ?? 0) + (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6), this.spare.push(q);
    }
    return new Set(this.asked.map((a) => a.frame)).size;
  }
  async rest(): Promise<void> {
    for (const t = performance.now(); this.read() && performance.now() - t < 5000; ) await breath();
    this.spare.forEach((q) => gl.deleteQuery(q)), (this.spare = []);
  }
}

/** Which part of the picture a thing belongs to. */
function partOf(view: View, o: THREE.Object3D): string {
  const named = /^(trees|under|rocks|stones|grass|small)\/.*\/(\d)\/\d+$/.exec(o.name);
  if (named) return named[1] === 'grass' || named[1] === 'small' ? 'grass' : `${named[1]} ${named[2]}`;
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x.parent === view.object) return ['lamps', 'sky', 'ground', 'water', 'pictures'][view.object.children.indexOf(x)] ?? 'other';
  return 'finish';
}

/** The view of the last cell, if it was of the same place: another look, quality or moment is put on it as a game would, and what is planted stays. */
let last: { key: string; view: View; scene: THREE.Scene; maker: Maker } | null = null;
function standing(c: MeasureCell, land: Land): { view: View; scene: THREE.Scene } {
  const key = JSON.stringify([c.request, !!c.walk]);
  if (last?.key === key) {
    const { view } = last;
    if (view.look.id !== (c.look ?? view.look.id)) view.setLook(c.look!);
    if (view.quality.id !== (c.quality ?? view.quality.id)) view.setQuality(c.quality!);
    if (c.state) view.set(c.state);
    return last;
  }
  last?.view.dispose(), last?.maker.dispose(), renderer.renderLists.dispose();
  // (one who walks has the workers a game has; one who stands waits for them, and has more)
  const scene = new THREE.Scene(), maker = makeAway(meshers, land, c.walk ? {} : { workers: 12 }), view = new View(land, { look: c.look, quality: c.quality, state: c.state, maker });
  (last = { key, view, scene, maker }), scene.add(view.object);
  return last;
}

async function measure(c: MeasureCell): Promise<Record<string, unknown>> {
  if (!timer) throw new Error('this browser does not let the card be timed (EXT_disjoint_timer_query_webgl2)');
  const [w, h] = c.size, land = await landOf(c.request), t1 = performance.now();
  renderer.setSize(w, h);
  const { view, scene } = standing(c, land), camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 40000);
  const spawn = c.eye.at ? null : derive(land).marks.find((m) => m.kind === 'spawn')!, from = c.eye.at ?? [spawn!.at[0], spawn!.at[2]], up = c.eye.up ?? 1.7, tilt = ((c.eye.tilt ?? 0) * Math.PI) / 180;
  let x = from[0], z = from[1], way = ((c.eye.way ?? (spawn?.facing ? (Math.atan2(spawn.facing[0], -spawn.facing[1]) * 180) / Math.PI : 0)) * Math.PI) / 180;
  const stand = (): void => {
    camera.position.set(x, Math.max(groundAt(land, x, z), waterAt(land, x, z)?.level ?? -1e9) + up, z);
    camera.lookAt(x + Math.sin(way), camera.position.y + Math.tan(tilt), z - Math.cos(way)), camera.updateMatrixWorld();
  };
  stand(), view.update(renderer, scene, camera, 0.5), await view.settle(renderer, scene, camera);
  const t2 = performance.now(), js: number[] = [], made: number[] = [];
  const frame = (dt = 1 / 60): void => {
    renderer.info.reset();
    const a = performance.now();
    view.update(renderer, scene, camera, dt), view.render(renderer, scene, camera);
    js.push(performance.now() - a), made.push(view.stats.update);
  };
  // the card is warm when it has worked for half a second: before that its clock is still going up
  for (const t = performance.now(); performance.now() - t < 500; ) {
    const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    frame(), gl.flush();
    while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED) await breath();
    gl.deleteSync(f);
  }
  const n = c.frames ?? 120, whole = new Clock();
  (js.length = 0), (made.length = 0);
  const s0 = performance.now(), since = Date.now();
  for (let i = 0; i < n; i++) {
    whole.begin('all', i), frame(), whole.end(), gl.flush();
    // (two frames on their way, as a browser has them)
    while (whole.read() > 1) await breath();
  }
  await whole.rest();
  const until = Date.now(), wall = (performance.now() - s0) / n, all = whole.ms.map((m) => m.all), out: Record<string, unknown> = {
    what: c.what, card, since, until, gpu: part(all, 0.5), gpuMean: mean(all), gpu95: part(all, 0.95), wall, js: part(js, 0.5), js95: part(js, 0.95), update: part(made, 0.5), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, broken: whole.broken,
    textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, things: view.stats.things, settle: t2 - t1,
  };
  if (c.split) {
    const clock = new Clock(), draws: Record<string, [number, number]> = {}, { renderBufferDirect } = renderer, shadow = renderer.shadowMap as unknown as { render(...a: unknown[]): void }, { render } = shadow;
    let i = 0, dark = false;
    renderer.renderBufferDirect = (cam, sc, g, m, o, group) => {
      const name = (dark ? 'shadow of ' : '') + partOf(view, o), { calls, triangles } = renderer.info.render;
      clock.begin(name, i), renderBufferDirect.call(renderer, cam, sc, g, m, o, group);
      const d = (draws[name] ??= [0, 0]);
      (d[0] += renderer.info.render.calls - calls), (d[1] += renderer.info.render.triangles - triangles);
    };
    shadow.render = (...a) => ((dark = true), clock.begin('shadow maps', i), render.apply(shadow, a), (dark = false), clock.begin('between', i));
    for (; i < Math.min(60, n); i++) {
      clock.begin('update', i), frame(), clock.end(), gl.flush();
      while (clock.read() > 1) await breath();
    }
    (renderer.renderBufferDirect = renderBufferDirect), (shadow.render = render);
    await clock.rest();
    const names = [...new Set(clock.ms.flatMap((m) => Object.keys(m)))];
    out.parts = Object.fromEntries(names.map((k) => [k, { ms: part(clock.ms.map((m) => m[k] ?? 0), 0.5), calls: (draws[k]?.[0] ?? 0) / i, triangles: (draws[k]?.[1] ?? 0) / i }]));
  }
  if (c.walk) {
    // at the pace of a screen, running and looking about, so that workers have the time they would have
    const clock = new Clock(), gaps: number[] = [], since = Date.now();
    let last = await screen_(), i = 0;
    const end = last + c.walk * 1000;
    (js.length = 0), (made.length = 0);
    while (last < end) {
      const t = await screen_(), dt = Math.min(0.1, (t - last) / 1000);
      gaps.push(t - last), (last = t), (way += Math.sin(i / 60) * 0.5 * dt), (x += Math.sin(way) * 5 * dt), (z -= Math.cos(way) * 5 * dt), stand();
      clock.begin('all', i), frame(dt), clock.end(), clock.read(), i++;
    }
    await clock.rest();
    const g = clock.ms.map((m) => m.all);
    out.walk = { since, until: Date.now(), frames: i, gpu: part(g, 0.5), gpu95: part(g, 0.95), js: part(js, 0.5), js95: part(js, 0.95), jsMost: part(js, 1), late: gaps.filter((v) => v > 25).length, gap: part(gaps, 0.5), longest: part(gaps, 1) };
  }
  return out;
}
/** What stands there, for trying things on it by hand before it is measured again. */
const here = () => last && { ...last, renderer };
Object.assign(window, { measure, prepare, card, here });
