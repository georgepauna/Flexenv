// The page's one state and its frames: which place is shown and how, where the eye is, what was built. The panel reads it
// and calls it, and is told when it has changed. What is slow is done in workers; until a new place is ready the old one stays.
import * as THREE from 'three';
import { blend, coverAt, footing, landFrom, packLand, plantOf, prepare, rayGround, rayThings, ROCKS, SPECIES, SURFACE_IDS, surfaceInfo, thingOf, thingsNear, waterAt, weatherAt, WEATHERS, withGone, withWorks, type GameData, type Land, type Met, type Model, type Now, type P3, type Report, type Request, type Standing, type V2, type Weather, type Work } from '../../src';
import { View } from '../../src/three';
import { Away, Dropped, pool, Refused } from './away';
import { cleared } from './bridges';
import { Input, type Clicked, type Wants } from './input';
import { hashOf, type Eye, type Kept, type Mode } from './kept';
import type { MapStyle, Washes } from './map';
import { EYES, Flyer, Glide, Turner, Walker, type About, type Pose } from './moves';
import { Drawn, Marks, Solids } from './over';
import { Stands } from './stands';
import { felled, TOOLS, type Tool } from './tools';

/** The most points drawn to a pixel of the page, by quality; and metres round the eye in which what stands is asked for ahead of time. */
const SHARPEST: Record<string, number> = { phone: 1.25, low: 1.5, medium: 1.5, high: 2, ultra: 2 }, AHEAD = 100;
const RAD = Math.PI / 180, clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const bestQuality = (): string => {
  const touch = matchMedia('(pointer: coarse)').matches, { deviceMemory: gb = 8 } = navigator as { deviceMemory?: number };
  return touch ? (Math.min(innerWidth, innerHeight) < 500 || gb < 4 ? 'phone' : 'low') : gb < 4 ? 'low' : 'medium';
};

/** What lies under the pointer. */
export interface Under {
  at: P3;
  far: number;
  surface: string;
  slope: number;
  grip: number;
  water?: { kind: string; deep: number };
  thing?: Standing;
  /** What of a work, or of a field's bounds, it is, where it is no thing. */
  of?: string;
}
/** `making` is how far a place has come that is not there yet; `place`, that it is, or that it cannot be. */
type Changed = 'place' | 'making' | 'look' | 'moment' | 'mode' | 'tool' | 'works' | 'show';

export class App {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 40000);
  readonly input: Input;
  readonly walker = new Walker();
  readonly flyer = new Flyer();
  readonly turner = new Turner();
  readonly marks: Marks;
  scene = new THREE.Scene();
  view: View | null = null;
  game: GameData | null = null;
  report: Report | null = null;
  kept: Kept = { request: {} };
  /** What was asked for last and is still being made: whoever changes one thing more goes on from there. */
  wanted: Kept | null = null;
  mode: Mode = 'walk';
  way = 0;
  tilt = 0;
  /** What the clock does: hours of the day, or days of the year, that go by in a second. */
  plays: 'no' | 'hours' | 'days' = 'no';
  wanders = false;
  tool: Tool | null = null;
  values: Record<string, Record<string, number>> = Object.fromEntries(TOOLS.map((t) => [t.id, Object.fromEntries(t.sliders.map((s) => [s.id, s.is]))]));
  words: Record<string, Record<string, string>> = Object.fromEntries(TOOLS.map((t) => [t.id, Object.fromEntries((t.choices ?? []).map((c) => [c.id, c.is]))]));
  under: Under | null = null;
  shows = { marks: false, solids: false, under: true, stats: false };
  /** How far the making of a place is; null when none is being made. */
  progress: { share: number; what: string } | null = null;
  wrong: string[] = [];
  stats = { fps: 0, ms: 0 };
  /** Whether fewer points are drawn when frames come late. A script that takes pictures says no. */
  adapts = true;
  /** Milliseconds a place that is made may take to be planted before it is shown as far as it has come. */
  patience = 7000;
  /** Nothing is drawn while it is on: behind a map, or for a script that has seen enough. */
  rests = false;
  onChange: (what: Changed) => void = () => {};
  onSay: (text: string) => void = () => {};
  /** Told of the first whole picture of a place. */
  onSeen: () => void = () => {};

  private shaper = new Away();
  /** The land the shaper has when it comes to what is asked of it next, or none that is known. */
  private shaperHas: Land | null = null;
  private meshers = pool(() => new Worker(new URL('../../src/worker.ts', import.meta.url), { type: 'module' }));
  private glide = new Glide();
  private drawn = new Drawn();
  private solids = new Solids();
  private stands: Stands | null = null;
  private coming: { view: View; scene: THREE.Scene; since: number; most: number } | null = null;
  private count = 0;
  private last = 0;
  private drawing = 0;
  private sharp = 1;
  private slow = { ms: 16, since: 0 };
  /** Round where, and of which land, all that stands within `AHEAD` is worked out. */
  private known: { land: Land; x: number; z: number } | null = null;
  private eyeHigh = NaN;
  private strode = 0;
  private asked = 0;
  private later = 0;
  private back: { works: Work[]; gone: Model['gone'] }[] = [];
  private from: V2 | null = null;
  private weather: { from: Weather; to: string; t: number } | null = null;
  private saved = 0;
  private hash = '';
  private dark = false;
  private seen = true;
  private holds = 0;

  constructor(private canvas: HTMLCanvasElement, knob: HTMLElement, marks: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    (this.renderer.shadowMap.enabled = true), (this.renderer.shadowMap.type = THREE.PCFShadowMap), (this.renderer.info.autoReset = false), (this.camera.rotation.order = 'YXZ');
    this.input = new Input(canvas, knob), (this.input.onClick = (c) => this.click(c));
    this.marks = new Marks(marks, (m) => this.visit(m.at, m.facing));
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), (this.wrong = ['The graphics card has let go of the picture. Load the page again.']), this.onChange('place')));
    this.resize(), requestAnimationFrame(this.frame);
  }
  get land(): Land | null {
    return this.view?.land ?? null;
  }
  get quality(): string {
    return this.kept.quality ?? bestQuality();
  }
  get works(): Work[] {
    return this.kept.request.works ?? [];
  }
  /** The place the eye belongs to: the one that comes, from the moment it is there to stand in. */
  private get next(): View {
    return this.coming?.view ?? this.view!;
  }
  private get about(): About {
    const { land, now } = this.next;
    return { land, now, deck: this.coming ? undefined : this.stands?.deck };
  }

  // ---- a place
  /** Makes it after a breath: a slider that is moved by the keys asks over and over. */
  soon(kept: Kept, o: { stay?: boolean }): void {
    (this.wanted = kept), clearTimeout(this.later), (this.later = window.setTimeout(() => void this.make(kept, o), 160));
  }
  /** Makes another place of it; gives false where it cannot be, and `wrong` says why. `stay`: with the eye where it is, for the same place made a little otherwise. */
  async make(kept: Kept, o: { stay?: boolean; past?: 'push' | 'replace' | 'none' } = {}): Promise<boolean> {
    const n = ++this.asked, stay = o.stay && this.view ? this.eye() : undefined;
    clearTimeout(this.later), (this.wanted = kept);
    // (one that is being shaped cannot be stopped but with its worker)
    if (this.shaper.busy) this.shaper.stop();
    this.shaperHas = null;
    (this.wrong = []), (this.progress = { share: 0.01, what: 'asking for the place' }), this.onChange('making');
    try {
      const { request, gone } = kept, { land, game, report } = await this.shaper.ask('shape', { request, gone }, (share, what) => n === this.asked && ((this.progress = { share, what }), this.onChange('making')));
      if (n !== this.asked) return true;
      const made = landFrom(land);
      this.shaperHas ??= made, this.arrive(made, game, report, { ...kept, eye: kept.eye ?? stay }, o.past ?? 'push');
      return true;
    } catch (e) {
      if (n !== this.asked || e instanceof Dropped) return true;
      (this.progress = null), (this.wanted = null), (this.wrong = e instanceof Refused ? e.conflicts : [(e as Error).message]), this.onChange('place');
      return false;
    }
  }
  private arrive(land: Land, game: GameData, report: Report, kept: Kept, past: 'push' | 'replace' | 'none'): void {
    this.coming?.view.dispose();
    const state = land.model.state, scene = new THREE.Scene(), view = new View(land, { look: land.model.look.id, quality: kept.quality ?? this.quality, state: { ...state, tide: kept.tide, flood: undefined }, worker: this.meshers });
    scene.add(view.object);
    (this.coming = { view, scene, since: performance.now(), most: 1 }), (this.kept = kept), (this.game = game), (this.report = report), (this.back = []), (this.weather = null), (this.from = null), (this.seen = false);
    this.canvas.classList.add('waits');
    const old = this.view;
    (this.view = view), (this.under = null);
    // (stood where it will be seen from, so that what is made first is what is seen first)
    this.stand(kept.eye, kept.go ?? this.mode, game), (this.view = old);
    this.hash = '#' + hashOf(kept);
    if (past === 'push') history.pushState(null, '', this.hash);
    else if (past === 'replace') history.replaceState(null, '', this.hash);
    this.progress = { share: 0.94, what: 'planting what is in sight' }, (this.wanted = null), this.onChange('making');
  }
  /** The new place is in sight whole, or nearly and long enough waited for: it takes the place of the old. */
  private change(): void {
    const c = this.coming!, old = this.view, scene = this.scene;
    (this.coming = null), (this.view = c.view), (this.scene = c.scene), (this.progress = null);
    this.stands?.dispose(), (this.stands = new Stands(c.view)), this.stands.build(c.view.land, this.game!.crossings);
    this.scene.add(this.stands.object, this.drawn.object, this.solids.object), this.marks.set(this.game!.marks), this.drawn.hide();
    this.resize(), old?.dispose(), scene.clear(), this.renderer.renderLists.dispose(), this.canvas.classList.remove('waits');
    this.onChange('place'), this.onChange('moment'), this.onChange('works');
  }

  // ---- the eye
  eye(): Eye {
    const { x, y, z } = this.camera.position, { land } = this.next, g = rayGround(land, [x, land.high + 60, z], [0, -1, 0], 1e5), w = waterAt(land, x, z);
    return [x, z, y - Math.max(g?.at[1] ?? 0, w?.level ?? -Infinity), ((this.way / RAD) % 360 + 360) % 360, this.tilt / RAD];
  }
  private pose(): Pose {
    const { x, y, z } = this.camera.position;
    return { at: [x, y, z], way: this.way, tilt: this.tilt };
  }
  private stand(eye: Eye | undefined, mode: Mode, game: GameData): void {
    const a = this.about, [bx, bz] = a.land.model.size, spawn = game.marks.find((m) => m.kind === 'spawn'), first: Eye = [spawn?.at[0] ?? 0, spawn?.at[2] ?? 0, EYES, spawn?.facing ? Math.atan2(spawn.facing[0], -spawn.facing[1]) / RAD : 0, -1];
    // (nobody said where from: on foot where one begins, through the air over that, and round the middle all of it is seen)
    const e: Eye = eye ?? (mode === 'walk' ? first : mode === 'fly' ? [first[0], first[1], 24, first[3], -7] : [0, bz * 0.62, Math.min(bx, bz) * 0.42, 0, -34]), x = clamp(e[0], -bx, bx), z = clamp(e[1], -bz, bz), w = waterAt(a.land, x, z), floor = Math.max(this.walker.floor(a, x, z, Infinity), w?.level ?? -Infinity);
    (this.way = e[3] * RAD), (this.tilt = e[4] * RAD), (this.mode = mode), this.settleInto(mode, { at: [x, floor + Math.max(e[2], 0.4), z], way: this.way, tilt: this.tilt }, true), this.show(this.move(0, null));
  }
  /** Has the body of a way of going about take over from a pose. */
  private settleInto(mode: Mode, p: Pose, exact = false): void {
    const a = this.about;
    this.input.stick = mode !== 'orbit';
    if (mode === 'walk') {
      const [bx, bz] = a.land.model.size;
      this.walker.put(a, clamp(p.at[0], 2 - bx / 2, bx / 2 - 2), clamp(p.at[2], 2 - bz / 2, bz / 2 - 2)), (this.eyeHigh = NaN);
    } else if (mode === 'fly') (this.flyer.at = [...p.at]), (this.flyer.speed = [0, 0, 0]);
    else {
      if (!exact) this.tilt = clamp(this.tilt, -1.2, -0.42);
      const t = Math.min(this.tilt, -0.06), d: P3 = [Math.sin(p.way) * Math.cos(t), Math.sin(t), -Math.cos(p.way) * Math.cos(t)], g = rayGround(a.land, p.at, d, 6000), far = exact ? (g?.far ?? 400) : clamp(g?.far ?? 400, 120, 1500);
      (this.tilt = t), (this.turner.far = far), (this.turner.to = [p.at[0] + d[0] * far, p.at[1] + d[1] * far, p.at[2] + d[2] * far]);
    }
  }
  go(mode: Mode): void {
    if (!this.view || mode === this.mode) return;
    const p = this.pose();
    this.settleInto(mode, p), (this.mode = mode), mode !== 'walk' && document.exitPointerLock?.();
    // (on foot one is where the eye was, but on the ground)
    this.glide.start(p, this.move(0, null).at), this.onChange('mode');
  }
  /** To a place in the same land: on foot, or over it, as one was going about. */
  visit(at: P3, facing?: V2, up = 0): void {
    if (!this.view) return;
    const p = this.pose(), way = facing ? Math.atan2(facing[0], -facing[1]) : this.way, a = this.about;
    if (this.mode === 'orbit') this.turner.to = [...at];
    else if (this.mode === 'walk') this.walker.put(a, at[0], at[2]), (this.eyeHigh = NaN), (this.tilt = 0);
    else this.flyer.at = [at[0], at[1] + (up || 12), at[2]];
    if (this.mode !== 'orbit') this.way = way;
    this.glide.start(p, this.move(0, null).at);
  }
  /** To a place pointed at on a map: down to the ground of it, or to as high over it as one was. */
  visitPlan([x, z]: V2): void {
    const { land, now } = this.next, floor = Math.max(this.walker.floor(this.about, x, z, Infinity), waterAt(land, x, z, now)?.level ?? -Infinity);
    this.visit([x, floor, z], undefined, this.eye()[2]);
  }
  /** One step of whatever carries the eye. */
  private move(dt: number, w: Wants | null): Pose {
    const a = this.about, still: Wants = w ?? { ahead: 0, side: 0, up: 0, run: false, jump: false, turn: [0, 0], pan: [0, 0], zoom: 0 }, k = (this.camera.fov / 55) * (this.input.locked ? 0.0021 : 0.0042), high = this.canvas.clientHeight || 1, orbit = this.mode === 'orbit';
    // (a drag takes hold of the land, so it turns the eye the other way; a locked mouse turns the head)
    const s = this.input.locked || orbit ? 1 : -1;
    (this.way += still.turn[0] * k * s), (this.tilt = clamp(this.tilt - still.turn[1] * k * s, orbit ? -1.55 : -1.5, orbit ? -0.05 : 1.5));
    if (orbit) return this.turner.step(a, dt, still, this.way, this.tilt, high);
    if (this.mode === 'fly') return this.flyer.step(a, dt, still, this.way, this.tilt), { at: [...this.flyer.at], way: this.way, tilt: this.tilt };
    if (dt) this.walker.step(a, dt, still, this.way, this.tilt);
    const { at, on, speed, foot } = this.walker, goal = at[1] + EYES - (on ? Math.min(0.35, foot?.sinks ?? 0) : 0), fast = Math.hypot(speed[0], speed[2]);
    // (steps and stones are taken with the knees)
    this.eyeHigh = Number.isNaN(this.eyeHigh) || Math.abs(this.eyeHigh - goal) > 1.5 ? goal : on ? this.eyeHigh + (goal - this.eyeHigh) * (1 - Math.exp(-dt * 16)) : goal;
    if (on) this.strode += fast * dt;
    return { at: [at[0], this.eyeHigh + (on && fast > 0.5 ? Math.sin(this.strode * 3.6) * 0.022 : 0), at[2]], way: this.way, tilt: this.tilt };
  }
  private show(p: Pose): void {
    this.camera.position.set(...p.at), this.camera.rotation.set(p.tilt, -p.way, 0), this.camera.updateMatrixWorld();
  }

  // ---- frames
  private resize(): void {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, ratio = Math.min(devicePixelRatio || 1, SHARPEST[this.quality] ?? 1.5) * this.sharp;
    (this.camera.aspect = w / h), (this.camera.fov = w < h ? 68 : 55), this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(ratio), this.renderer.setSize(w, h, false);
  }
  private frame = (t: number): void => {
    requestAnimationFrame(this.frame);
    const gone = t - this.last, dt = Math.min(0.1, gone / 1000), from = performance.now();
    this.last = t;
    if (this.coming) return this.await();
    const v = this.view;
    if (!v || this.rests) return;
    this.pass(v, dt);
    const w = this.input.take();
    this.show(this.glide.over(this.move(dt, w), dt));
    if (this.mode === 'walk' && this.walker.on) v.tread(this.walker.at[0], this.walker.at[2], 0.55);
    v.update(this.renderer, this.scene, this.camera, dt);
    if (v.now.light.night !== this.dark) (this.dark = v.now.light.night), this.onChange('moment');
    this.point(t), this.drawn.update(v), this.solids.update(v, this.mode === 'orbit' ? this.turner.to[0] : this.camera.position.x, this.mode === 'orbit' ? this.turner.to[2] : this.camera.position.z);
    this.marks.update(v, this.camera, this.canvas.clientWidth, this.canvas.clientHeight);
    this.renderer.info.reset(), v.render(this.renderer, this.scene, this.camera);
    if (!this.seen && v.ready) (this.seen = true), this.onSeen();
    this.count++, this.ahead(1.5);
    const ms = performance.now() - from;
    (this.stats.ms += (ms - this.stats.ms) * 0.08), (this.stats.fps += (1000 / Math.max(gone, 1) - this.stats.fps) * 0.06), this.pace(t, gone), this.keep(t);
  };
  /** Makes the place that comes while the picture of the last one stands. */
  private await(): void {
    const c = this.coming!, long = performance.now() - c.since;
    c.view.update(this.renderer, c.scene, this.camera, 0.001);
    const left = c.view.stats.waiting;
    c.most = Math.max(c.most, left);
    const share = 0.94 + 0.06 * (1 - left / c.most), was = this.view;
    if (this.progress && share > this.progress.share) (this.progress = { ...this.progress, share }), this.onChange('making');
    (this.view = c.view), this.ahead(8), (this.view = was);
    if (c.view.ready || long > this.patience + (was ? 0 : 3000)) this.change();
  }
  /** Points fewer or more to a pixel, so that frames come in time. */
  private pace(t: number, gone: number): void {
    // (a page that was out of sight had no frames at all)
    if (gone < 400) this.slow.ms += (gone - this.slow.ms) * 0.06;
    if (!this.adapts || t - this.slow.since < 1600) return;
    const is = this.sharp, to = this.slow.ms > 30 ? Math.max(0.5, is * 0.84) : this.slow.ms < 17.5 && is < 1 ? Math.min(1, is * 1.12) : is;
    this.slow.since = t;
    if (to !== is) (this.sharp = to), this.resize();
  }
  /** What stands about is worked out when it is first asked for, which takes a moment: so it is asked for before a foot or the pointer comes there, a piece at a time, for so many milliseconds. */
  private ahead(most: number): void {
    const { land } = this.view!, { x, y, z } = this.camera.position, until = performance.now() + most;
    // (whoever flies past reads nothing)
    if (y - land.high > 200 || (this.mode !== 'walk' && !this.tool && (!this.shows.under || Math.hypot(...this.flyer.speed) > 8))) return;
    do if (!prepare(land, [x, z], AHEAD)) return void (this.known = { land, x, z });
    while (performance.now() < until);
  }
  /** Whether all that stands at a place is known already. */
  private knows(x: number, z: number): boolean {
    const k = this.known;
    return !!k && k.land === this.view!.land && Math.hypot(x - k.x, z - k.z) < AHEAD;
  }

  // ---- the moment
  private pass(v: View, dt: number): void {
    const { model } = v.land, s = v.state;
    let { hour, day, weather } = s;
    if (this.plays === 'hours') (hour += dt * 0.35), hour >= 24 && ((hour -= 24), (day = (day + 1) % 365));
    if (this.plays === 'days') day = (day + dt * 7) % 365;
    if (this.weather) {
      const w = this.weather;
      (w.t = Math.min(1, w.t + dt / 4)), (weather = blend(w.from, WEATHERS[w.to], w.t)), w.t >= 1 && (this.weather = null);
    } else if (this.wanders) weather = weatherAt(model, day, hour);
    if (hour !== s.hour || day !== s.day || weather !== s.weather) v.set({ hour, day, weather });
    if (hour !== s.hour || day !== s.day) (this.kept.request = { ...this.kept.request, state: { ...this.kept.request.state, hour, day } }), this.count % 12 === 0 && this.onChange('moment');
  }
  /** Another hour, day, weather or tide. */
  moment(o: { hour?: number; day?: number; weather?: string; tide?: number }): void {
    if (!this.view) return;
    const v = this.next, { weather, tide, ...rest } = o;
    if (Object.keys(rest).length) v.set(rest);
    if (tide !== undefined) (this.kept.tide = tide || undefined), v.set(v.land.model.waters.sea ? { tide } : { flood: tide });
    if (weather !== undefined) (this.wanders = false), (this.weather = { from: v.state.weather, to: weather, t: 0 });
    this.kept.request = { ...this.kept.request, state: { ...this.kept.request.state, ...rest, ...(weather === undefined ? {} : { weather }) } }, this.onChange('moment');
  }
  play(what: 'no' | 'hours' | 'days'): void {
    (this.plays = what), this.onChange('moment');
  }
  wander(on: boolean): void {
    (this.wanders = on), this.onChange('moment');
  }
  look(id: string): void {
    if (!this.view) return;
    (this.kept.request = { ...this.kept.request, look: id }), this.next.setLook(id), this.coming || this.stands?.build(this.view.land, this.game!.crossings), this.onChange('look');
  }
  setQuality(id: string): void {
    (this.kept.quality = id), this.view && this.next.setQuality(id), (this.sharp = 1), this.resize(), this.onChange('look');
  }

  // ---- the pointer
  private ray(): { from: P3; way: P3 } | null {
    const at = this.input.locked ? ([this.canvas.clientWidth / 2, this.canvas.clientHeight / 2] as const) : this.input.at;
    if (!at) return null;
    const p = new THREE.Vector3((at[0] / this.canvas.clientWidth) * 2 - 1, 1 - (at[1] / this.canvas.clientHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return { from: this.camera.position.toArray() as P3, way: p.toArray() as P3 };
  }
  /** How far along a ray everything that stands is known already. */
  private clear({ from, way }: { from: P3; way: P3 }, most: number): number {
    for (let s = 0; s < most; s += 8) if (!this.knows(from[0] + way[0] * s, from[2] + way[2] * s)) return s;
    return most;
  }
  /** The tree, bush or rock a ray goes to: a trunk is thin and a crown stops nothing, but one means the whole of it. */
  private thing(r: { from: P3; way: P3 }, most: number, g: Met | null): { thing?: Standing; of?: string; far: number } | null {
    const { land } = this.view!, hit = rayThings(land, r.from, r.way, most), flat = r.way[0] ** 2 + r.way[2] ** 2;
    let best: { thing?: Standing; of?: string; far: number } | null = hit && { of: hit.of, far: hit.far, thing: thingOf(land, hit.of) ?? undefined };
    if (flat > 1e-4) for (const t of thingsNear(land, 'trees', r.from[0], r.from[2], most)) {
      const far = ((t.at[0] - r.from[0]) * r.way[0] + (t.at[2] - r.from[2]) * r.way[2]) / flat, y = r.from[1] + r.way[1] * far - t.at[1];
      if (far < 0.5 || far > most || (best && far > best.far) || ROCKS.some((q) => q.id === t.kind)) continue;
      const p = plantOf(t.kind, t.variant), miss = Math.hypot(r.from[0] + r.way[0] * far - t.at[0], r.from[2] + r.way[2] * far - t.at[2]);
      if (y > -0.5 && y < p.height * t.scale && miss < (y > p.clear * t.scale ? p.crown * 0.6 : Math.max(0.45, p.trunk * 1.5)) * t.scale) best = { thing: t, far };
    }
    if (!best && g && g.far < most) for (const t of thingsNear(land, 'under', g.at[0], g.at[2], 1.2)) return { thing: t, far: g.far };
    return best;
  }
  /** What the ground is of. Far off, where nobody has asked yet what stands there, by its cover alone: to lay a plot out for a pointer that goes by would hold up the frame. */
  private on(land: Land, x: number, z: number, from: number, now: Now): { surface: string; grip: number } {
    if (this.knows(x, z)) return footing(land, x, z, from, now);
    const [[id]] = coverAt(land, x, z, { now }), surface = SURFACE_IDS[id];
    return { surface, grip: surfaceInfo(surface).ground?.grip ?? 1 };
  }
  private find(): Under | null {
    const v = this.view!, r = this.ray();
    if (!r) return null;
    const { land, now } = v, g = rayGround(land, r.from, r.way, 9000), close = this.clear(r, Math.min(AHEAD, g ? g.far + 0.5 : AHEAD)), t = close > 1 ? this.thing(r, close, g) : null, bed = g?.at ?? null;
    let at = bed, far = g?.far ?? Infinity;
    // (water is come to before its bed is)
    const w = bed && waterAt(land, bed[0], bed[2], now);
    if (w && w.level > bed![1] && r.from[1] > w.level && r.way[1] < 0) (far = (w.level - r.from[1]) / r.way[1]), (at = [r.from[0] + r.way[0] * far, w.level, r.from[2] + r.way[2] * far]);
    if (t && t.far < far) (far = t.far), (at = [r.from[0] + r.way[0] * far, r.from[1] + r.way[1] * far, r.from[2] + r.way[2] * far]);
    if (!at) return null;
    const over = t && t.far <= far ? t : null, [x, z] = over?.thing ? [over.thing.at[0], over.thing.at[2]] : [at[0], at[2]], foot = this.on(land, x, z, over?.thing ? over.thing.at[1] : Infinity, now), n = g?.normal ?? [0, 1, 0], wet = waterAt(land, at[0], at[2], now);
    return { at, far, surface: surfaceInfo(foot.surface).label, slope: Math.acos(clamp(n[1], -1, 1)) / RAD, grip: foot.grip, ...(wet && wet.depth > 0.02 ? { water: { kind: wet.liquid === 'water' ? wet.kind : wet.liquid, deep: wet.depth } } : {}), ...(over?.thing ? { thing: over.thing } : over ? { of: over.of } : {}) };
  }
  private point(t: number): void {
    if (t - this.drawing < (this.tool ? 45 : 130)) return;
    this.drawing = t;
    // (what a finger touched stays told for a while after it is gone)
    if (this.input.at || this.input.locked || t > this.holds) this.under = this.shows.under || this.tool ? this.find() : null;
    this.ghost(), this.onChange('show');
  }
  /** Outlines what the tool in hand would do here. */
  private ghost(): void {
    const { tool, under: u, view: v } = this;
    if (!tool || !u || this.glide.going) return this.drawn.hide();
    const { land } = v!, at: V2 = [u.at[0], u.at[2]], out = this.outside(at), eye = this.camera.position;
    if (tool.id === 'fell') {
      const t = u.thing;
      if (!t) return this.drawn.hide();
      const r = Math.max(0.5, (ROCKS.some((q) => q.id === t.kind) ? 0.9 : plantOf(t.kind, t.variant).trunk * 1.6) * t.scale) + 0.3;
      return this.drawn.show(land, [{ line: Array.from({ length: 24 }, (_, i): V2 => [t.at[0] + Math.cos((i / 24) * 6.2832) * r, t.at[2] + Math.sin((i / 24) * 6.2832) * r]), shut: true }], eye);
    }
    if (tool.id === 'road') return this.drawn.show(land, this.from ? [{ line: [this.from, at], wide: this.values.road.wide, dash: true }] : [{ line: Array.from({ length: 16 }, (_, i): V2 => [at[0] + Math.cos((i / 16) * 6.2832) * (this.values.road.wide / 2), at[1] + Math.sin((i / 16) * 6.2832) * (this.values.road.wide / 2)]), shut: true }], eye, out);
    const v2 = this.values[tool.id], w2 = this.words[tool.id], line = tool.shows ? tool.shows(at, -this.way, v2, w2) : ((tool.lay!(land, at, -this.way, v2, w2, '?')[0] as { outline?: V2[] } | undefined)?.outline ?? []);
    if (line.length) this.drawn.show(land, [{ line, shut: true }], eye, out);
    else this.drawn.hide();
  }
  private outside([x, z]: V2): boolean {
    const [bx, bz] = this.view!.land.model.size;
    return Math.abs(x) > bx / 2 || Math.abs(z) > bz / 2;
  }
  private click(c: Clicked): void {
    if (!this.view || this.coming) return;
    if (c.touch) this.input.at = [c.x, c.y];
    if (!this.tool) {
      if (this.mode === 'walk' && !c.touch) this.input.locked ? document.exitPointerLock() : this.input.lock();
      else if (c.touch) (this.under = this.find()), (this.input.at = null), (this.holds = this.last + 5000), this.onChange('show');
      return;
    }
    const u = (this.under = this.find());
    if (c.touch) this.input.at = null;
    if (!u) return this.onSay('There is no ground there.');
    void this.use(this.tool, u);
  }

  overlay(what: keyof App['shows'], on: boolean): void {
    (this.shows = { ...this.shows, [what]: on }), (this.marks.shown = this.shows.marks), (this.solids.object.visible = this.shows.solids), this.onChange('show');
  }

  // ---- what is built
  /** Whether a road has its beginning and waits for its end. */
  get waits(): boolean {
    return !!this.from;
  }
  hold(id: string | null): void {
    (this.tool = TOOLS.find((t) => t.id === id) ?? null), (this.from = null), this.drawn.hide(), this.onChange('tool');
  }
  private async use(tool: Tool, u: Under): Promise<void> {
    const { land } = this.view!, at: V2 = [Math.round(u.at[0] * 10) / 10, Math.round(u.at[2] * 10) / 10], id = `yours/${1 + Math.max(0, ...this.works.map((w) => Number(/^yours\/(\d+)/.exec(w.id)?.[1] ?? 0)))}`;
    if (tool.id === 'fell') {
      if (!u.thing) return this.onSay('Point at a tree, a bush or a rock.');
      const t = u.thing, put = this.works.find((w) => w.kind === 'put' && w.things.some((q) => q.id === t.id));
      // (what somebody put there is taken from what was put; what grew there is marked as gone)
      if (put) this.lay(this.works.flatMap((w): Work[] => (w === put && w.kind === 'put' ? (w.things.length > 1 ? [{ ...w, things: w.things.filter((q) => q.id !== t.id) }] : []) : [w])));
      else this.lay([...this.works, ...felled(land, t, id)], [...(this.kept.gone ?? []), { layer: t.layer, at: [t.at[0], t.at[2]] }]);
      return this.onSay(`${nameOfThing(t)} is gone.`);
    }
    if (this.outside(at)) return this.onSay('That is past the edge of the place.');
    if (tool.id === 'road') {
      if (!this.from) return (this.from = at), this.onChange('tool');
      const from = this.from;
      (this.from = null), this.onSay('Looking for the way…');
      const { wide, grade } = this.values.road, r = await this.knowing(land).ask('route', { from, to: at, o: { width: wide, grade: grade / 100, surface: this.words.road.of, id, span: 80 } });
      if (this.view?.land !== land) return;
      if (!r) return this.onSay('There is no way there: water too wide, or ground too steep.');
      if (!r.works.length) return this.onSay('A way goes there already.');
      this.lay([...this.works, ...r.works, ...cleared(land, r.works)]);
      return this.onSay(`${Math.round(r.long)} m of road, ${Math.round(r.steepest * 100)} in a hundred at the steepest.`);
    }
    const works = tool.lay!(land, at, -this.way, this.values[tool.id], this.words[tool.id], id);
    if (works.length) this.lay([...this.works, ...works]);
  }
  /** Lays other works on the land there is, and has drawn again only what they touch. */
  private lay(works: Work[], gone = this.kept.gone ?? [], keep = true): void {
    const v = this.view!, before = v.land, was = { works: this.works, gone: this.kept.gone ?? [] }, own = v.land.model.works.filter((w) => !was.works.some((q) => q.id === w.id));
    let done;
    try {
      done = withWorks(v.land, [...own, ...works]);
    } catch (e) {
      return this.onSay((e as Error).message);
    }
    const { land, dirty } = withGone(done.land, gone);
    if (keep) this.back.push(was);
    (this.kept.request = { ...this.kept.request, works: works.length ? works : undefined }), (this.kept.gone = gone.length ? gone : undefined);
    v.change({ land, dirty: [...done.dirty, ...dirty] }), this.stands?.build(land, this.game!.crossings.filter((c) => land.model.works.some((w) => w.id === c.way))), this.onChange('works');
    if (this.mode === 'walk' && this.walker.on) this.walker.at[1] = Math.max(this.walker.at[1], this.walker.floor(this.about, this.walker.at[0], this.walker.at[2], this.walker.at[1]));
    const told = this.knowing(before);
    this.shaperHas = land;
    void told.ask('change', { works: land.model.works, gone }).then((game) => {
      if (this.view?.land !== land) return;
      (this.game = game), this.marks.set(game.marks), this.stands?.build(land, game.crossings), this.onChange('works');
    }).catch((e) => e instanceof Dropped || this.onSay((e as Error).message));
  }
  get canUndo(): boolean {
    return this.back.length > 0;
  }
  undo(): void {
    const b = this.back.pop();
    if (b) this.lay(b.works, b.gone, false);
  }
  clearAll(): void {
    if (this.works.length || this.kept.gone?.length) this.lay([], []);
  }

  // ---- to keep and to take away
  /** The address follows what is shown, a moment after it stops changing. */
  private keep(t: number): void {
    if (t - this.saved < 900) return;
    this.saved = t;
    const h = this.address();
    // (nobody wants a line of history for each step)
    if (h !== this.hash) (this.hash = h), history.replaceState(null, '', h);
  }
  address(): string {
    return '#' + hashOf({ ...this.kept, eye: this.view ? this.eye() : undefined, go: this.mode });
  }
  /** Whether an address is the one this page wrote itself. */
  wrote(hash: string): boolean {
    return hash === this.hash;
  }
  /** The place from above: washes for a page to draw a map on. */
  chart(style: MapStyle, long: number): Promise<Washes> {
    return this.knowing(this.view!.land).ask('map', { style, long });
  }
  /** The shaper, told of a land first if it has another by now. */
  private knowing(land: Land): Away {
    if (this.shaperHas !== land) (this.shaperHas = land), this.shaper.ask('take', { land: packLand(land) }).catch(() => {});
    return this.shaper;
  }
}
/** What a thing is called: `Boulder`, `Oak`. */
export const nameOfThing = (t: Pick<Standing, 'kind'>): string => ROCKS.find((r) => r.id === t.kind)?.label ?? SPECIES.find((s) => s.id === t.kind)?.label ?? t.kind;
