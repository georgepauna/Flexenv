// A contact sheet: one picture to a cell, each its own place, look, hour and eye. `window.__SPEC` is what to draw
// (`scripts/sheets/`), `window.__done` and `window.__info` what the script that takes the picture waits for and prints.
import * as THREE from 'three';
import { derive, groundAt, makeHere, now, plan, plantMesh, rockMesh, shape, stateOf, waterAt, plantOf, rockOf, lookOf, type Land, type Mesh, type Model, type Request, type StateLike } from '../src';
import { dress, toGeometry, View } from '../src/three';
import { makeAir } from '../src/three/air';
import { makeFinish } from '../src/three/finish';
import { materialOf, shadowOf } from '../src/three/materials';
import { skyView } from '../src/three/sky';
import { makeLamps } from '../src/three/light';
import { qualityOf, type Quality } from '../src/three/types';

export interface Cell {
  what?: string;
  request?: Request;
  /** Instead of a request: a model as it is. */
  model?: Model;
  look?: string;
  quality?: string | Quality;
  state?: StateLike;
  /** Paints what stands there by the level it is drawn at. */
  levels?: boolean;
  /** Who walks there: x, z, how wide. */
  tread?: [number, number, number][];
  /** Where the eye is: a place in plan (or one of the marks that `derive` names) with its height over what is under it, and where it looks (a place, or a way in degrees from north, clockwise, and up). */
  eye?: { at?: [number, number]; mark?: string; up?: number; to?: [number, number]; way?: number; tilt?: number; fov?: number };
  /** Instead of a place: plants or rocks side by side on plain ground. */
  row?: { kinds: string[]; variants?: number[]; lod?: number; stone?: string; /** Degrees each is turned, and degrees the eye looks down. */ yaw?: number; down?: number };
}
export interface Spec {
  cols?: number;
  w?: number;
  h?: number;
  cells: Cell[];
}
declare global {
  interface Window { __SPEC?: Spec; __done?: boolean; __info?: unknown[] }
}
const spec: Spec = window.__SPEC ?? { cells: [{ what: 'hills', request: { place: 'hills', seed: 3 } }, { what: 'island', request: { place: 'island', seed: 3 } }] };
const W = spec.w ?? 640, H = spec.h ?? 400, sheet = document.getElementById('sheet')!, info: unknown[] = [];
sheet.style.gridTemplateColumns = `repeat(${spec.cols ?? 2}, ${W}px)`;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1), renderer.setSize(W, H), (renderer.shadowMap.enabled = true), (renderer.shadowMap.type = THREE.PCFSoftShadowMap), (renderer.info.autoReset = false);
let plain: Land | undefined;
const lands = new Map<string, Land>(), rest = () => new Promise((r) => setTimeout(r, 0));

function eyeOf(land: Land, camera: THREE.PerspectiveCamera, e: NonNullable<Cell['eye']>): void {
  const mark = e.mark ? derive(land).marks.find((m) => m.id === e.mark || m.kind === e.mark) : undefined;
  if (e.mark && !mark) throw new Error(`no mark "${e.mark}" here: ${derive(land).marks.map((m) => m.id).join(', ')}`);
  const [x, z] = mark ? [mark.at[0], mark.at[2]] : (e.at ?? [0, land.model.size[1] * 0.12]), floor = Math.max(groundAt(land, x, z), waterAt(land, x, z)?.level ?? -1e9), y = floor + (e.up ?? 1.7);
  camera.position.set(x, y, z);
  if (e.to) camera.lookAt(e.to[0], e.tilt === undefined ? groundAt(land, ...e.to) : y + Math.tan((e.tilt * Math.PI) / 180) * Math.hypot(e.to[0] - x, e.to[1] - z), e.to[1]);
  else {
    const a = e.way === undefined && mark?.facing ? Math.atan2(mark.facing[0], -mark.facing[1]) : ((e.way ?? 0) * Math.PI) / 180;
    camera.lookAt(x + Math.sin(a), y + Math.tan(((e.tilt ?? 0) * Math.PI) / 180), z - Math.cos(a));
  }
}
async function place(c: Cell, line: Record<string, unknown>): Promise<void> {
  const key = JSON.stringify(c.model ?? c.request), t = performance.now();
  if (!lands.has(key)) lands.set(key, shape(c.model ?? plan(c.request!).model));
  const land = lands.get(key)!, t1 = performance.now(), view = new View(land, { look: c.look, quality: c.quality, state: c.state }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(c.eye?.fov ?? 55, W / H, 0.1, 40000);
  scene.add(view.object);
  eyeOf(land, camera, c.eye ?? {});
  camera.updateMatrixWorld();
  const walk = (): void => c.tread?.forEach(([x, z, r]) => view.tread(x, z, r));
  if (c.levels) view.showLevels(true);
  walk(), view.update(renderer, scene, camera, 0.5);
  await view.settle(renderer, scene, camera);
  walk(), view.update(renderer, scene, camera, 0.016);
  const t2 = performance.now();
  renderer.info.reset();
  view.render(renderer, scene, camera);
  renderer.getContext().finish();
  Object.assign(line, { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, ms: { land: t1 - t, build: t2 - t1, draw: performance.now() - t2 } });
  view.dispose();
}
async function row(c: Cell, line: Record<string, unknown>): Promise<void> {
  const o = c.row!, look = lookOf(c.look ?? 'natural'), { model } = plan({ place: 'hills', seed: 1, look: c.look }), state = stateOf(model, { hour: 10, weather: 'clear', ...c.state }), air = makeAir(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 4000);
  const quality = typeof c.quality === 'object' ? c.quality : qualityOf(c.quality ?? 'high'), land = (plain ??= shape(plan({ place: 'plain', seed: 1, size: 256 }).model)), stage = { land, look, quality, air, make: makeHere(land, () => performance.now()) }, sky = skyView(stage);
  air.setLook(look), air.setLand(land);
  // (lit as a place is: the view's own lamps in place of the sky's)
  sky.object.children.filter((q) => (q as THREE.Light).isLight).forEach((q) => sky.object.remove(q));
  const lamps = makeLamps(stage);
  scene.add(sky.object, lamps.object);
  const finish = makeFinish(stage), turn = ((o.yaw ?? 0) * Math.PI) / 180;
  let x = 0, high = 0, triangles = 0;
  for (const kind of o.kinds) for (const v of o.variants ?? [0]) {
    const rock = (() => { try { return rockOf(kind, v); } catch { return null; } })(), m: Mesh = rock ? rockMesh(kind, v, o.stone ?? 'granite', { look, lod: (o.lod ?? 0) as 0 }) : plantMesh(kind, v, { look, lod: (o.lod ?? 0) as 0 }), wide = rock ? rock.size[0] : Math.max(plantOf(kind, v).crown * 2, 0.3);
    x += wide * 0.6;
    for (const g of m.groups) for (const [p, b] of Object.entries(g.parts)) {
      const paint = m.paints[p], mesh = new THREE.Mesh(toGeometry(b), materialOf(paint, stage, { sway: !!b.sway }));
      mesh.position.x = x, (mesh.rotation.y = turn), (mesh.customDepthMaterial = shadowOf(paint, stage, { sway: !!b.sway })), (mesh.castShadow = mesh.receiveShadow = true), scene.add(mesh);
    }
    triangles += m.triangles, (high = Math.max(high, rock ? rock.size[1] : plantOf(kind, v).height)), (x += wide * 0.6);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), dress(new THREE.MeshStandardMaterial({ color: '#8b8f7c', roughness: 1 }), air));
  floor.receiveShadow = true, scene.add(floor);
  const span = Math.max(x / (W / H), high * 1.15), far = span / 2 / Math.tan((15 * Math.PI) / 180) + Math.min(2, high * 0.6), down = ((o.down ?? 5) * Math.PI) / 180;
  camera.position.set(x / 2, high * 0.48 + far * Math.sin(down), far * Math.cos(down)), camera.lookAt(x / 2, high * 0.48, 0);
  camera.updateMatrixWorld();
  const n = now(model, state), draw = (): void => {
    const f = { renderer, scene, camera, size: [W, H] as [number, number], dt: 0, time: 1, now: n, until: performance.now() + 50 };
    air.setNow(n), lamps.update(f), sky.update(f), sky.before?.(f);
  };
  // (materials may ask the maker for their pictures: drawn once to be told of them all, and again when they are there)
  draw(), finish.render(renderer, scene, camera, n);
  for (let i = 0; i < 4000 && stage.make.waiting; i++) stage.make.run(performance.now() + 50), await rest();
  await rest(), draw(), renderer.info.reset(), finish.render(renderer, scene, camera, n);
  Object.assign(line, { triangles, calls: renderer.info.render.calls });
  finish.dispose(), sky.dispose(), lamps.dispose(), scene.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
}
for (const c of spec.cells) {
  const line: Record<string, unknown> = { what: c.what ?? '' };
  try {
    await (c.row ? row(c, line) : place(c, line));
    const figure = document.createElement('figure'), img = new Image(W, H), cap = document.createElement('figcaption');
    img.src = renderer.domElement.toDataURL('image/png'), await img.decode(), (cap.textContent = c.what ?? ''), figure.append(img, cap), sheet.append(figure);
  } catch (e) {
    line.error = String((e as Error).stack ?? e);
  }
  info.push(line);
}
window.__info = info;
window.__done = true;
