// What the pieces of the view share. Each piece (ground, plants, water, sky, weather, the finish) is told of every frame, of
// another look or quality, and of where the land has changed, and takes itself down.
import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Rect } from '../geom';
import type { Land } from '../land';
import type { Look } from '../look';
import type { Maker } from '../make';
import type { Now } from '../sky';
import type { Air } from './air';

/** How much a machine is asked to do. It says nothing of the look: a cartoon has an `ultra` and the real a `low`. */
export interface Quality {
  id: string;
  /** Pixels along a side of a surface's picture. */
  texture: number;
  /** Metres to which the ground is at its finest; each level above goes twice as far. */
  ground: number;
  /** Metres to which plants and rocks are at levels 0, 1 and 2; past the last they are at 3, to `far`. */
  plants: [number, number, number];
  far: number;
  /** Metres to which grass and flowers are drawn, and how much of them, 0 to 1. */
  grass: number;
  thick: number;
  /** Pixels along a side of a shadow map (0: none), and how far shadows go, metres. */
  shadow: number;
  shade: number;
  /** Steps a ray takes through a cloud (0: clouds are painted on the sky). */
  clouds: number;
  /** Water that mirrors what stands by it and shows its bed. */
  mirror: boolean;
  /** Shade in corners, and light that spills, in the finish. */
  finish: boolean;
  /** Draws a frame may take, all told: what batches are sized to. */
  calls: number;
  /** Milliseconds of each frame that may go to making things on the main thread. */
  spare: number;
}
export const QUALITIES: Quality[] = [
  { id: 'phone', texture: 128, ground: 48, plants: [0, 18, 70], far: 500, grass: 18, thick: 0.25, shadow: 0, shade: 0, clouds: 0, mirror: false, finish: false, calls: 250, spare: 3 },
  { id: 'low', texture: 256, ground: 64, plants: [12, 35, 120], far: 900, grass: 30, thick: 0.4, shadow: 1024, shade: 90, clouds: 0, mirror: false, finish: false, calls: 600, spare: 4 },
  { id: 'medium', texture: 256, ground: 96, plants: [25, 70, 200], far: 1600, grass: 45, thick: 0.6, shadow: 2048, shade: 180, clouds: 0, mirror: false, finish: true, calls: 1200, spare: 5 },
  { id: 'high', texture: 512, ground: 128, plants: [45, 120, 320], far: 2600, grass: 70, thick: 0.85, shadow: 2048, shade: 320, clouds: 24, mirror: true, finish: true, calls: 2000, spare: 6 },
  { id: 'ultra', texture: 1024, ground: 192, plants: [80, 200, 520], far: 5000, grass: 110, thick: 1, shadow: 4096, shade: 600, clouds: 48, mirror: true, finish: true, calls: 4000, spare: 8 },
];
export const qualityOf = (id: string): Quality => {
  const q = QUALITIES.find((x) => x.id === id);
  if (!q) throw new Error(`no quality "${id}": there are ${QUALITIES.map((x) => x.id).join(', ')}`);
  return q;
};
/** What a piece is made for. The stage is one object for the view's life: `land`, `look` and `quality` on it are changed, and then the pieces are told. */
export interface Stage {
  land: Land;
  look: Look;
  quality: Quality;
  air: Air;
  make: Maker;
}
export interface Frame {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** The picture's size in pixels. */
  size: [number, number];
  /** Seconds since the last frame, and on the game's clock (`State.time`). */
  dt: number;
  time: number;
  now: Now;
  /** When this frame's making must stop (`performance.now()`): one time for all the pieces, set by `Quality.spare`. */
  until: number;
}
export interface Piece {
  /** Put in the scene, or nothing for a piece that draws by itself. */
  object: Object3D;
  update(f: Frame): void;
  /** Pictures it needs before the scene is drawn: a mirror, the shape of clouds. */
  before?(f: Frame): void;
  /** Another look or quality of the same land: what is seen stays until what takes its place is made. */
  restyle(): void;
  /** The land is another now, inside these boxes only. */
  changed(dirty: Rect[]): void;
  /** Whether it still has something in sight to make: a page that takes a picture waits for false. */
  busy(): boolean;
  dispose(): void;
}
