// flexenv/three: a land as a scene of three.js. The only part of the library that knows an engine.
import * as THREE from 'three';
import { shape, waterAt, type Changed, type Land } from '../land';
import { lookOf, type Look } from '../look';
import { makeHere, type Maker } from '../make';
import type { Model } from '../model';
import { advance, blown, now, stateOf, waveOver, type Now, type State, type StateLike } from '../sky';
import { dress, makeAir, shadeOf, TREADS, type Air, type Dress } from './air';
import { makeFinish, type Finish } from './finish';
import { groundView } from './ground';
import { makeLamps, type Lamps } from './light';
import type { Lod } from './batches';
import { makeAway, type Workers } from './maker';
import { plantsView, type OneOf, type PlantsPiece, type Thing } from './plants';
import { skyView } from './sky';
import { midOf, qualityOf, standsAt, type Frame, type Piece, type Quality, type Stage } from './types';
import { waterView } from './water';

export * from './types';
export { AIR_GLSL, dress, makeAir, shadeOf, tellsLines, TREADS, type Air, type Dress } from './air';
export { strokeAt, type Stroke } from './fall';
export { toGeometry } from './geometry';
export { HILLS_GLSL } from './light';
export { makeAway, type AwayOptions, type WorkerLike, type Workers } from './maker';
export { materialOf, pictured, shadowOf } from './materials';
export type { OneOf, Thing } from './plants';
export { FACING_GLSL, NOISE_GLSL, SNOW_GLSL, WIND_GLSL } from './shaders';
export { RIPPLE_GLSL } from './swell';

export interface ViewOptions {
  look?: Look | string;
  quality?: Quality | string;
  state?: StateLike;
  /**
   * Workers, or a function that makes one (and it may be asked for several): what is slow is done there, and a frame's time goes to drawing. A worker runs a file of the game's own that holds `import 'flexenv/worker'`:
   * `() => new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' })`. What a function made goes with the view. Workers that are given are the game's: they stay when the view is disposed of, and the view of the next
   * place may be given them.
   */
  worker?: Workers;
  /** Who makes the meshes, in place of that; the game's too. With neither it is this thread, in the time a frame can spare. */
  maker?: Maker;
  /** Lets the weather go by itself, as the place's climate has it at each hour; what is set of it holds until then. The clock goes on with it, at the pace of the place's own day or by `hoursPerSecond`. */
  wander?: boolean;
  /** Hours of the place's day that go by in a second. Left out, the hour is the game's to set, unless the weather wanders. */
  hoursPerSecond?: number;
  /** Told of a stroke of lightning: how far off it was, and after how many seconds its thunder comes. */
  onThunder?: (far: number, seconds: number) => void;
}
/** With an orthographic one, as of an isometric game, how finely things are made goes by how far off it stands, as with any other. */
export type ViewCamera = THREE.PerspectiveCamera | THREE.OrthographicCamera;
/** What the last frame took. */
export interface Stats {
  calls: number;
  triangles: number;
  /** Jobs that somebody still waits for. */
  waiting: number;
  /** Milliseconds `update` took, and how many of them went to making things. */
  update: number;
  making: number;
  /** What stands in sight: plants and rocks at each level, those that are pictures, and tufts of grass. */
  things: { level: readonly number[]; pictures: number; tufts: number };
}
const at = new THREE.Vector3(), flat = new THREE.Vector3(), seen = new THREE.Vector3(), size = new THREE.Vector2(), clock = (): number => performance.now(), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** Whether a thing's metres are the world's. */
const still = (o: THREE.Object3D): boolean => {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x.position.lengthSq() || x.scale.x !== 1 || x.scale.y !== 1 || x.scale.z !== 1 || x.quaternion.w * x.quaternion.w < 1 || (!x.matrixAutoUpdate && !x.matrix.equals(plain))) return false;
  return true;
}, plain = new THREE.Matrix4();
/** Somewhere to draw that three.js makes the same shaders for as for the canvas. */
const asCanvas = (r: THREE.WebGLRenderer): THREE.WebGLRenderTarget => ((t) => ((t.texture.colorSpace = r.outputColorSpace), Object.assign(t, { isXRRenderTarget: true })))(new THREE.WebGLRenderTarget(...r.getDrawingBufferSize(size).toArray()));

/** What three.js knows of a material that is drawn with. */
type Compiled = { currentProgram?: { isReady(): boolean } };
/** Some things of a scene, to be gone through as if they were all of one. */
class Few extends THREE.Object3D {
  of: THREE.Object3D[] = [];
  override traverse(f: (o: THREE.Object3D) => void): void {
    this.of.forEach(f);
  }
  /** (Asked for lamps, which are the scene's.) */
  override traverseVisible(): void {}
}
/** What a thing is drawn with; nothing, where its list has a gap in it: three.js draws such a thing and will not have it asked for. */
function madeOf(o: THREE.Object3D): THREE.Material[] {
  const m = (o as THREE.Mesh).material, all = Array.isArray(m) ? m : m ? [m] : [];
  return all.every(Boolean) ? all : [];
}
/** Goes through the drawing of a picture and does something else each time one of its scenes would be drawn. */
function instead(r: THREE.WebGLRenderer, does: THREE.WebGLRenderer['render'], draw: () => void): void {
  const own = r.render;
  r.render = does;
  try {
    draw();
  } finally {
    r.render = own;
  }
}

/** A place to look at: put `object` in a scene, call `update` each frame, and `render` in place of the renderer's own for the look's finish. */
export class View {
  /** Stands at the origin of the scene and is not to be moved: the land's metres are the scene's. */
  readonly object = new THREE.Group();
  readonly air: Air = makeAir();
  readonly stats: Stats = { calls: 0, triangles: 0, waiting: 0, update: 0, making: 0, things: { level: [], pictures: 0, tufts: 0 } };
  state: State;
  /** The moment as the last `update` settled it: what `groundAt`'s kin of the moment take. */
  now: Now;
  onThunder?: ViewOptions['onThunder'];
  wander: boolean;
  hoursPerSecond?: number;
  private stage: Stage;
  private treads: { x: number; z: number; r: number; hard: number }[] = [];
  private lamps: Lamps;
  private plants: PlantsPiece;
  private pieces: Piece[];
  private finish: Finish;
  /** Materials made for the shadows of what a game had dressed. */
  private shades: THREE.Material[] = [];
  private mine: boolean;
  private over = false;
  /** What renderers have of their own cards. It is another after the context was lost and given back. */
  private cards = new WeakSet<object>();
  private known = false;
  private moved = false;
  constructor(from: Land | Model, o: ViewOptions = {}) {
    const land = 'height' in from ? from : shape(from), look = typeof o.look === 'object' ? o.look : lookOf(o.look ?? land.model.look), quality = typeof o.quality === 'object' ? o.quality : qualityOf(o.quality ?? 'medium');
    (this.mine = !o.maker), o.maker?.change(land);
    this.stage = { land, look, quality, air: this.air, make: o.maker ?? (o.worker ? makeAway(o.worker, land) : makeHere(land, clock)) };
    this.state = stateOf(land.model, o.state);
    this.now = now(land.model, this.state);
    (this.onThunder = o.onThunder), (this.wander = !!o.wander), (this.hoursPerSecond = o.hoursPerSecond);
    this.air.setLook(look), this.air.setLand(land);
    const sky = skyView(this.stage);
    // (the lamps are this view's own)
    sky.object.children.filter((x) => (x as THREE.Light).isLight).forEach((x) => sky.object.remove(x));
    this.lamps = makeLamps(this.stage);
    this.plants = plantsView(this.stage);
    this.pieces = [sky, groundView(this.stage), waterView(this.stage, (far, seconds) => this.onThunder?.(far, seconds)), this.plants];
    this.object.name = 'flexenv', this.object.add(this.lamps.object, ...this.pieces.map((p) => p.object));
    this.finish = makeFinish(this.stage);
  }
  get land(): Land {
    return this.stage.land;
  }
  get look(): Look {
    return this.stage.look;
  }
  get quality(): Quality {
    return this.stage.quality;
  }
  /** The main light: the sun's, or at night the moon's. It is moved, coloured and given its shadows by the view; a game may read it, or add what casts and takes shadows. */
  get sun(): Lamps['sun'] {
    return this.lamps.sun;
  }
  /**
   * The sky all round, for what shines: a game's own metal, glass and lacquer (`material.envMap`, or `scene.environment` with an `environmentIntensity` well under 1, for the sky lights everything already). It is made
   * anew when the light has changed, so take it again each frame; null before the first `update`.
   */
  get environment(): THREE.Texture | null {
    return this.lamps.environment;
  }
  /** Another hour, day or weather. */
  set(state: StateLike): void {
    this.state = stateOf(this.land.model, { ...this.state, ...state });
  }
  /** Another look of the same place, or more or less asked of the machine. What is seen stays until what takes its place is made. */
  setLook(look: Look | string): void {
    this.stage.look = typeof look === 'string' ? lookOf(look) : look;
    this.air.setLook(this.look), this.restyle();
  }
  setQuality(quality: Quality | string): void {
    this.stage.quality = typeof quality === 'string' ? qualityOf(quality) : quality;
    this.restyle();
  }
  private restyle(lost = false): void {
    (this.raw = true), this.lamps.restyle(), this.pieces.forEach((p) => p.restyle(lost)), this.finish.restyle();
  }
  /** The land with other works on it, as `withWorks` gives it: only what they touch is made again. */
  change({ land, dirty }: Changed): void {
    this.stage.land = land;
    this.stage.make.change(land), this.air.setLand(land), this.lamps.changed(), this.pieces.forEach((p) => p.changed(dirty));
  }
  /** Somebody walks here: grass and flowers within so many metres lean away, and rise again after. To be told each frame for each who does. */
  tread(x: number, z: number, r = 0.6, hard = 1): void {
    this.treads.push({ x, z, r, hard });
  }
  /** Makes a thing of the game's own (a house, a body) stand in the same light, air and look as the land. What it is told to move by (`sway`, `tread`, `many`) moves its shadow too. */
  dress<T extends THREE.Object3D>(object: T, o: Dress = {}): T {
    const moves = o.sway || o.tread || o.many;
    object.traverse((x) => {
      const mesh = x as THREE.Mesh, m = mesh.material;
      for (const y of Array.isArray(m) ? m : m ? [m] : []) dress(y, this.air, o);
      if (!moves || !mesh.isMesh) return;
      const [depth, distance] = (['depth', 'distance'] as const).map((from) => shadeOf(from, this.air, o));
      (mesh.customDepthMaterial = depth), (mesh.customDistanceMaterial = distance), this.shades.push(depth, distance);
    });
    return object;
  }
  /**
   * One plant or rock as an object of the game's own, in the look, light and air of the place: a felled tree that falls, a stone in the hand. `of` is what `thingOf` or `thingsNear` gave, or no more than its `kind`; `lod` how finely it is made, 0 the
   * finest. It comes when it is whole, while the game goes on calling `update`: only then take the one it stands for out of the land (`withGone`), and nobody sees them change places. It has another look when the view has, and is to be
   * put in the scene, and disposed of (`dispose`), by the game.
   */
  thing(of: OneOf, lod: Lod = 0): Promise<Thing> {
    return this.plants.thing(of, lod);
  }
  /** Paints every plant and rock by the level it is drawn at, to see how a scene is laid out. */
  showLevels(on: boolean): void {
    this.plants.levels(on);
  }
  /** To be called once a frame, before the scene is drawn: settles the moment, and has made what the eye will want next. `dt` in seconds; `time` is the game's own clock, where it keeps one. */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera, dt: number, time = this.state.time + dt): void {
    // (the first frame of many a game has no last one to count from: a NaN taken into the wind and the clock would never leave them again)
    this.frame(renderer, scene, camera, dt || 0, Number.isFinite(time) ? time : this.state.time, this.quality.spare);
  }
  private frame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera, dt: number, time: number, spare: number): void {
    if (this.over) return;
    const from = clock();
    // (another card, or the same one after its context was lost: what is drawn once and kept, as the pictures of trees, is to be drawn again)
    if (!this.cards.has(renderer.properties)) this.cards.add(renderer.properties), this.known && this.restyle(true), (this.known = true);
    if (!this.moved && !still(this.object)) (this.moved = true), console.warn('flexenv: the view, or what it is in, is moved, turned or scaled. The metres of the land are those of the scene: move the camera and the rest of the scene instead');
    // (how far the wind has gone, and the clouds with it, from what it had gone: a state that says nothing of it has had this wind all along)
    const { wander, hoursPerSecond } = this, gone = wander || hoursPerSecond ? advance(this.land.model, this.state, dt, { wander, hoursPerSecond }) : this.state;
    this.state = { ...gone, time, run: this.now.wind.run + this.now.wind.speed * dt, drift: blown(this.now.wind, dt) };
    this.now = now(this.land.model, this.state);
    renderer.getDrawingBufferSize(size);
    const eye = camera.getWorldPosition(at), water = waterAt(this.land, eye.x, eye.z, this.now), under = water && eye.y < water.level + waveOver(this.land, eye.x, eye.z, this.now) && eye.y > water.level - water.depth ? water.level : null;
    this.air.setNow(this.now, under), (this.air.uniforms.uNet.value = under === null || this.quality.mirror ? 0 : Math.min(1, Math.max(0, this.now.light.to[1] * 4)));
    const f: Frame = { renderer, scene, camera: camera as THREE.PerspectiveCamera, size: [size.x, size.y], dt, time, now: this.now, until: from + spare };
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) (f.eye = standsAt(this.land, camera, flat, seen)), (f.mid = seen);
    // (of more who walk than a shader is told of, those nearest whoever looks)
    if (this.treads.length > TREADS) ((m) => this.treads.sort((a, b) => (a.x - m.x) ** 2 + (a.z - m.z) ** 2 - (b.x - m.x) ** 2 - (b.z - m.z) ** 2))(midOf(f, at));
    this.air.uniforms.uTread.value.forEach((v: THREE.Vector4, i: number) => ((t) => (t ? v.set(t.x, t.z, t.r, t.hard) : v.set(0, 0, 0, 0)))(this.treads[i]));
    this.treads.length = 0;
    this.lamps.update(f);
    for (const p of this.pieces) p.update(f);
    const then = clock();
    this.stage.make.run(f.until);
    const made = clock();
    for (const p of this.pieces) p.before?.(f);
    (this.stats.waiting = this.stage.make.waiting), (this.stats.making = made - then), (this.stats.things = this.plants.count), (this.stats.update = clock() - from);
  }
  /** Whether everything in sight has been made, to the last picture. */
  get ready(): boolean {
    return this.stage.make.waiting === 0 && this.pieces.every((p) => !p.busy());
  }
  /** Makes everything in sight, letting the page breathe between: for a loading screen, or before a picture is taken. `tell` is told how many jobs are left. */
  async settle(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera, tell?: (left: number) => void): Promise<void> {
    camera.updateWorldMatrix(true, false);
    do {
      this.frame(renderer, scene, camera, 0, this.state.time, 40), tell?.(this.stats.waiting);
      await rest();
    } while (!this.over && !this.ready);
    if (!this.over && !renderer.xr.isPresenting) await this.warm(renderer, scene, camera);
  }
  /** Has the shaders made that the picture wants, away from this thread where the machine can, and draws it once where nobody sees it: so the first frame that is shown has nothing to do but draw. */
  private async warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera): Promise<void> {
    const was = renderer.getRenderTarget(), aside = was ? null : asCanvas(renderer), draw = (): void => (renderer.setRenderTarget(aside ?? was), this.finish.render(renderer, scene, camera, this.now), renderer.setRenderTarget(was)), asked = new Set<THREE.Material>();
    instead(renderer, (s, c) => {
      const few = new Few();
      s.traverse((o) => void (madeOf(o).length && few.of.push(o)));
      renderer.compile(few, c, s as THREE.Scene).forEach((m) => asked.add(m));
    }, draw);
    const waits = (m: THREE.Material): boolean => (renderer.properties.get(m) as Compiled).currentProgram?.isReady() === false;
    while (!this.over && [...asked].some(waits)) await rest();
    // (and what is asked for in passing only: shadows, lists on their way to the card)
    if (!this.over) draw();
    aside?.dispose();
  }
  /** Whether shaders may be wanting: another look or quality was put on, or not all has come yet. */
  private raw = true;
  /**
   * Asks for the shaders of what is new in the scene, in the midst of a frame and just before it is drawn. A card makes many at once, and while it draws they are asked for one by one and each waited for. When all has come those are asked for as well
   * that are not seen now: the first rain needs none then.
   */
  private ask(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const few = new Few(), wants = (o: THREE.Object3D): void => {
      if (madeOf(o).some((x) => !(renderer.properties.get(x) as Compiled).currentProgram)) few.of.push(o);
    };
    this.raw = !this.ready;
    this.raw ? scene.traverseVisible(wants) : scene.traverse(wants);
    if (few.of.length) renderer.compile(few, camera, scene);
  }
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: ViewCamera): void {
    if (this.over) return;
    const { info } = renderer, own = info.autoReset;
    // (a finish draws more than once, and three.js would count the last of them alone)
    if (own) info.reset(), (info.autoReset = false);
    const { calls, triangles } = info.render, draw = (): void => this.finish.render(renderer, scene, camera, this.now), { render } = renderer;
    let asks = this.raw && !renderer.xr.isPresenting;
    // (a mirror draws the scene again from within)
    try {
      asks ? instead(renderer, (s, c) => (asks && s === scene && ((asks = false), this.ask(renderer, scene, c)), render.call(renderer, s, c)), draw) : draw();
    } finally {
      (this.stats.calls = info.render.calls - calls), (this.stats.triangles = info.render.triangles - triangles), (info.autoReset = own);
    }
  }
  dispose(): void {
    if (this.over) return;
    (this.over = true), this.pieces.forEach((p) => p.dispose()), this.lamps.dispose(), this.finish.dispose(), this.mine && this.stage.make.dispose(), this.shades.forEach((m) => m.dispose()), this.object.removeFromParent();
  }
}
