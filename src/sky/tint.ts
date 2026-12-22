// Colours as light: a paint's hex as linear red, green and blue, made with exact arithmetic so that every machine tells the same.
import type { P3 } from '../geom';
import { clamp, lerp, pow } from '../maths';

const kept = new Map<string, P3>();
/** The light a hex colour stands for, each part 0 to 1. The list is kept and shared: do not write to it. */
export function lightOf(hex: string): P3 {
  let c = kept.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : pow((v / 255 + 0.055) / 1.055, 2.4))) as P3;
    kept.set(hex, c);
  }
  return c;
}
const two = (v: number): string => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
/** A hex colour between two, by their roots, which is near enough to how an eye goes from one to the other. */
export function mixHex(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  return t <= 0 ? a : t >= 1 ? b : `#${[16, 8, 0].map((s) => two(lerp((x >> s) & 255, (y >> s) & 255, t))).join('')}`;
}
/** How bright a light looks. */
export const lumen = (c: ArrayLike<number>): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const times = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const both = (a: P3, b: P3): P3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
export const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
