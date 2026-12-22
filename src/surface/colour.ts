// Colours as three numbers, 0 to 255, in sRGB: what a painter mixes by eye. Light is added up in linear numbers alone,
// and only where means are taken, since that is how a graphics card shrinks a picture.
import { pow } from '../maths';
import { surfaceInfo } from './ids';

export type Rgb = readonly [number, number, number];
export const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const hexOf = (c: Rgb): string => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Lighter or darker by `k` times, and warmer (above 0) or cooler. */
export const lit = (c: Rgb, k: number, warm = 0): Rgb => [c[0] * k * (1 + warm), c[1] * k * (1 + warm * 0.15), c[2] * k * (1 - warm)];
export const luma = (c: Rgb): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** Stronger (above 1) or greyer. */
const vivid = (c: Rgb, k: number): Rgb => {
  const l = luma(c);
  return [l + (c[0] - l) * k, l + (c[1] - l) * k, l + (c[2] - l) * k];
};

/** What each of the 256 steps of sRGB is in light, 0 to 1. */
export const LIGHT = new Float64Array(256);
for (let i = 0; i < 256; i++) LIGHT[i] = i <= 10 ? i / 255 / 12.92 : pow((i / 255 + 0.055) / 1.055, 2.4);
/** And back: light 0 to 1 as a number 0 to 255. */
export const shown = (v: number): number => (v <= 0.0031308 ? Math.max(0, v) * 12.92 : 1.055 * pow(Math.min(1, v), 1 / 2.4) - 0.055) * 255;

/** The colour that every picture of a surface comes to when it is shrunk to one point: `SurfaceInfo.color`, as numbers. */
export const meanOf = (id: string): Rgb => rgb(surfaceInfo(id).color);
/** Seven tones of a surface from shade to light as a painter lays them out: the shades cooler, the lights warmer. */
export function tonesOf(id: string): Rgb[] {
  const info = surfaceInfo(id), mid = rgb(info.color), other = rgb(info.varies), l = luma(mid) / 255;
  // what is nearly white has its room below, what is nearly black above
  const down = 0.5 + 0.28 * l, up = 1 + 0.5 * (1.1 - l), cool: Rgb = [58, 66, 116], warm: Rgb = [255, 236, 190];
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const t = i < 3 ? (3 - i) / 3 : (i - 3) / 3;
    if (i < 3) return mix(lit(vivid(mid, 1.1), 1 - (1 - down) * t), cool, 0.2 * t);
    return mix(lit(mix(mid, other, 0.3 * t), 1 + (up - 1) * t), warm, 0.16 * t);
  });
}
/** A surface's light, middle and dark, as sRGB hex: for what draws it with no picture. */
export const palette = (id: string): { light: string; mid: string; dark: string } => {
  const t = tonesOf(id);
  return { light: hexOf(t[5]), mid: surfaceInfo(id).color, dark: hexOf(t[1]) };
};
