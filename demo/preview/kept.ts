// What the page shows, as its address keeps it: a request, as `plan` takes one, and beside it what a request has no word for:
// the trees that were felled, the tide, where the eye is and how much the machine is asked to do.
import type { Model, Request } from '../../src';
import { fromHash, toHash } from './short';

export type Mode = 'walk' | 'fly' | 'orbit';
/** Where the eye is: a place in plan, metres over what is under it, the way it looks in degrees from north, clockwise, and how far up. It is by the ground and not by the sea, so that it is still an eye where the land has changed under it. */
export type Eye = [x: number, z: number, up: number, way: number, tilt: number];
export interface Kept {
  request: Request;
  gone?: Model['gone'];
  tide?: number;
  eye?: Eye;
  go?: Mode;
  quality?: string;
}
const BESIDE = ['gone', 'tide', 'eye', 'go', 'quality'] as const;

export function hashOf(k: Kept): string {
  const { request, gone, eye, ...rest } = k, r = (v: number, by: number): number => Math.round(v * by) / by;
  return toHash({
    ...request, ...rest,
    ...(gone?.length ? { gone: gone.map((g) => ({ layer: g.layer, at: g.at.map((v) => r(v, 10)) })) } : {}),
    ...(eye ? { eye: [r(eye[0], 10), r(eye[1], 10), r(eye[2], 100), r(eye[3], 10), r(eye[4], 10)] } : {}),
  });
}
/** Throws where it cannot be read; whether the request itself makes sense is `plan`'s to say. */
export function keptFrom(hash: string): Kept | null {
  if (hash.replace(/^#/, '') === '') return null;
  const all = fromHash(hash) as Record<string, unknown>, k: Record<string, unknown> = {};
  for (const name of BESIDE) if (name in all) (k[name] = all[name]), delete all[name];
  if (k.eye && !(Array.isArray(k.eye) && k.eye.length === 5 && k.eye.every((v) => typeof v === 'number'))) delete k.eye;
  if (k.go && !['walk', 'fly', 'orbit'].includes(k.go as string)) delete k.go;
  if (k.gone && !Array.isArray(k.gone)) delete k.gone;
  return { ...(k as Omit<Kept, 'request'>), request: all as Request };
}
