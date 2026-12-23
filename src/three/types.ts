// What the pieces of the view share. Each piece (ground, plants, water, sky, weather, the finish) is told of every frame, of
// another look or quality, and of where the land has changed, and takes itself down.
import type { Camera, Object3D, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Rect } from '../geom';
import { groundAt, type Land } from '../land';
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
  /** Where it is seen from, for how near things are, if that is not where the camera stands: one without perspective shows all of one size, however far off it is put (`standsAt`). */
  eye?: Vector3;
  /** The ground in the middle of the picture of such a camera: what goes on round the eye goes on there (`midOf`). */
  mid?: Vector3;
  /** The picture's size in pixels. */
  size: [number, number];
  /** Seconds since the last frame, and on the game's clock (`State.time`). */
  dt: number;
  time: number;
  now: Now;
  /** When this frame's making must stop (`performance.now()`): one time for all the pieces, set by `Quality.spare`. */
  until: number;
}
export const eyeOf = (f: Pick<Frame, 'camera' | 'eye'>, to: Vector3): Vector3 => (f.eye ? to.copy(f.eye) : to.setFromMatrixPosition(f.camera.matrixWorld));
/** What is nearest to whoever looks: the eye, or the ground in the middle of a picture without perspective. */
export const midOf = (f: Pick<Frame, 'camera' | 'mid'>, to: Vector3): Vector3 => (f.mid ? to.copy(f.mid) : to.setFromMatrixPosition(f.camera.matrixWorld));
/** How high the picture is a metre before the eye. One without perspective has no such height: it is told as an eye that sees as much from as far off as the picture is high. */
export const tallOf = (c: Camera): number => ((p) => (p[15] === 1 ? 1 : 2 / p[5]))(c.projectionMatrix.elements);
/** How far before a camera without perspective a point of its picture (`x` and `y`, -1 to 1) meets the ground; past its `far`, or where it meets none, Infinity. What lies before its `near` is not in the picture. */
export function groundFar(land: Land, camera: Camera, x: number, y: number): number {
  const e = camera.matrixWorld.elements, p = camera.projectionMatrixInverse.elements, { near = 0, far = 4000 } = camera as OrthographicCamera, long = (i: number): number => Math.hypot(e[i], e[i + 1], e[i + 2]) || 1;
  // (one part of a larger picture, `setViewOffset`, has its middle beside the way the camera looks)
  const r = (p[0] * x + p[12]) / long(0), u = (p[5] * y + p[13]) / long(4), l = long(8), [px, py, pz] = [0, 1, 2].map((k) => e[12 + k] + e[k] * r + e[4 + k] * u), [wx, wy, wz] = [-e[8] / l, -e[9] / l, -e[10] / l];
  const over = (t: number): number => py + wy * t - groundAt(land, px + wx * t, pz + wz * t);
  for (let t = near, last = near, n = 0; t < far && n < 240; n++) {
    let high = over(t);
    if (high < 0.3) {
      // (a step may go into the face of a cliff)
      for (let k = 0; k < 9 && high < -0.3 && t - last > 0.1; k++) (high = over((t + last) / 2)) < 0.3 ? (t = (t + last) / 2) : ((last = (t + last) / 2), (high = -1));
      return t;
    }
    if (wy >= 0 && py + wy * t > land.high) break;
    (last = t), (t += Math.max(0.5, high * 0.8));
  }
  return Infinity;
}
/**
 * Where an eye would stand that sees the ground in the middle of a picture without perspective as large as the picture shows it; or where the camera is, if there is no ground in it. `mid` is given that ground. One who looks along the ground sees far
 * hills there or the sky, and what he looks at stands before them: then it is no farther behind the nearest ground in the picture than two pictures are high.
 */
export function standsAt(land: Land, camera: Camera, to: Vector3, mid?: Vector3): Vector3 {
  const e = camera.matrixWorld.elements, p = camera.projectionMatrixInverse.elements, long = (i: number): number => Math.hypot(e[i], e[i + 1], e[i + 2]) || 1, r = p[12] / long(0), u = p[13] / long(4), l = long(8), back = 2 * p[5], t = Math.min(groundFar(land, camera, 0, 0), e[9] / l < 0.25 ? groundFar(land, camera, 0, -1) + 2 * back : Infinity);
  to.set(e[12] + e[0] * r + e[4] * u, e[13] + e[1] * r + e[5] * u, e[14] + e[2] * r + e[6] * u);
  const go = (v: Vector3, d: number): Vector3 => v.set(v.x - (e[8] / l) * d, v.y - (e[9] / l) * d, v.z - (e[10] / l) * d);
  if (t < Infinity) go(to, t);
  mid?.copy(to);
  return t < Infinity ? go(to, -back) : to;
}
export interface Piece {
  /** Put in the scene, or nothing for a piece that draws by itself. */
  object: Object3D;
  update(f: Frame): void;
  /** Pictures it needs before the scene is drawn: a mirror, the shape of clouds. */
  before?(f: Frame): void;
  /** Another look or quality of the same land: what is seen stays until what takes its place is made. `lost`: and nothing that was sent to the card is there, for it is another, or its context was lost. */
  restyle(lost?: boolean): void;
  /** The land is another now, inside these boxes only. */
  changed(dirty: Rect[]): void;
  /** Whether it still has something in sight to make: a page that takes a picture waits for false. */
  busy(): boolean;
  dispose(): void;
}
