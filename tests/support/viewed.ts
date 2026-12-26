// A game with a view, drawn on a card that draws nothing, workers with nothing between, and a maker whose jobs fail: what the tests of a view use.
import * as THREE from 'three';
import { groundAt, makeHere, plan, shape, type Land, type Maker } from '../../src';
import { answerer, type Told } from '../../src/make';
import { View, type ViewOptions } from '../../src/three';
import { type WorkerLike } from '../../src/three/maker';
import { qualityOf, type Quality } from '../../src/three/types';
import { cardOf, rendererOn, type Card } from './gl';


/** The same machine in a world a few times smaller, with small pictures. */
export const small = (id: string): Quality => ((q) => ({ ...q, texture: 16, far: q.far / 8, plants: q.plants.map((d) => d / 5) as [number, number, number], grass: q.grass / 5, ground: q.ground / 4, spare: 40 }))(qualityOf(id));
export const kept = new Map<string, Land>(), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
export const landOf = (place: 'hills' | 'meadow'): Land => {
  if (!kept.has(place)) kept.set(place, shape(plan({ place, seed: 2, size: 256, use: false }).model));
  return kept.get(place)!;
};
/** The uniforms of every shader of a scene that is written whole. */
export const found = function* (scene: THREE.Scene): Generator<Record<string, THREE.IUniform>> {
  const all: THREE.Material[] = [];
  scene.traverse((o) => void ((m) => m && all.push(...(Array.isArray(m) ? m : [m])))((o as THREE.Mesh).material));
  for (const m of all) if (m && (m as THREE.ShaderMaterial).uniforms) yield (m as THREE.ShaderMaterial).uniforms;
};
export class Game {
  card: Card = cardOf();
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 9000);
  view: View;
  readonly land: Land;
  constructor(land: Land, o: ViewOptions = {}, r?: THREE.WebGLRenderer) {
    (this.land = land), (this.r = r ?? rendererOn(this.card)), (this.view = new View(land, { quality: small('low'), look: 'natural', state: { hour: 11, day: 180, weather: 'clear' }, ...o })), this.scene.add(this.view.object), this.at(0, 20);
  }
  at(x: number, z: number, up = 1.7, way = 0): this {
    this.camera.position.set(x, groundAt(this.land, x, z) + up, z), this.camera.rotation.set(-0.05, way, 0, 'YXZ'), this.camera.updateMatrixWorld();
    return this;
  }
  frame(dt = 1 / 30): void {
    this.view.update(this.r, this.scene, this.camera, dt), this.view.render(this.r, this.scene, this.camera);
  }
  /** Until all is made and nothing fades any more. */
  async calm(): Promise<this> {
    for (let i = 0, calm = 0; calm < 12; i++) {
      if (i > 4000) throw new Error(`it never comes to rest: ${this.view.stats.waiting} jobs wait`);
      this.frame(0.1), await rest(), (calm = this.view.ready ? calm + 1 : 0);
    }
    return this;
  }
  get held(): { geometries: number; textures: number; programs: number } {
    return { ...this.r.info.memory, programs: this.r.info.programs!.length };
  }
}
/** A worker with nothing between but what a worker's messages go through. */
export class Near implements WorkerLike {
  private hears = new Map<string, Set<(e: Event) => void>>();
  private answer = answerer();
  ended = 0;
  most = 0;
  private has = 0;
  private slow: number;
  constructor(slow = 0) {
    this.slow = slow;
  }
  postMessage(m: unknown): void {
    const told = structuredClone(m) as Told;
    if ('id' in (told as object)) this.most = Math.max(this.most, ++this.has);
    setTimeout(() => {
      const a = this.answer(told);
      if (a) this.has--, this.hears.get('message')?.forEach((f) => f({ data: structuredClone(a.answer, { transfer: a.hand as ArrayBuffer[] }) } as unknown as Event));
    }, this.slow);
  }
  addEventListener(what: string, f: (e: Event) => void): void {
    (this.hears.get(what) ?? this.hears.set(what, new Set()).get(what)!).add(f);
  }
  removeEventListener(what: string, f: (e: Event) => void): void {
    this.hears.get(what)?.delete(f);
  }
  terminate(): void {
    this.ended++;
  }
  get ears(): number {
    return [...this.hears.values()].reduce((n, x) => n + x.size, 0);
  }
}
/** A maker whose jobs of a kind fail. */
export const failing = (land: Land, kind: string): Maker => {
  const m = makeHere(land, () => performance.now()), ask = m.ask.bind(m) as (k: string, a: unknown, n: unknown) => Promise<unknown>;
  m.ask = ((k: string, a: unknown, n: unknown) => (k === kind ? Promise.reject(new Error(`no ${kind} today`)) : ask(k, a, n))) as Maker['ask'];
  return m;
};
