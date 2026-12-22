// Every picture of a surface on one sheet, each laid twice by twice so that a seam or a repeat shows, and lit from the side
// by its own normals so that relief can be judged:
//   npx tsx scripts/surfaces.ts [ids or 'all'] [real,painted,ink,flat] [pixels] [out.png] [cols] [times]
//   npx tsx scripts/surfaces.ts leaves [names or 'all'] [styles] [pixels] [out.png] [cols]
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { LEAF_SHAPES, leafPicture, SURFACE_IDS, surfaceMaps, type MapOptions } from '../src/surface';
import { savePng } from './support/png';

const args = process.argv.slice(2), leaves = args[0] === 'leaves';
if (leaves) args.shift();
const [which = 'all', manner = 'real', px = '256', out = 'sheets/surfaces.png', cols = '8', often = '2'] = args;
const ids: readonly string[] = which === 'all' ? (leaves ? LEAF_SHAPES : SURFACE_IDS) : which.split(','), styles = manner.split(',') as MapOptions['style'][], size = Number(px), gap = 6, list = ids.flatMap((id) => styles.map((style) => ({ id, style })));
const times = leaves ? 1 : Number(often), across = Math.min(Number(cols), list.length), cell = size * times + gap, W = across * cell, H = Math.ceil(list.length / across) * cell, sheet = new Uint8Array(W * H * 3).fill(24);
const toLight = (v: number): number => ((v / 255) <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), toShown = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);
// a sun low in the upper left, as a morning's is
const SUN = [-0.62, 0.5, 0.6], long = Math.hypot(...SUN);
let slow = 0, all = 0;
list.forEach(({ id, style }, q) => {
  const ox = (q % across) * cell, oy = Math.floor(q / across) * cell, t = performance.now();
  const at = (i: number, j: number, c: number[]) => c.forEach((v, k) => (sheet[((oy + j) * W + ox + i) * 3 + k] = Math.max(0, Math.min(255, v))));
  if (leaves) {
    const p = leafPicture(id, { size, style }), paint = [0.09, 0.22, 0.045], flower = /daisy|poppy|butter|bell|fox|clover|fire|edel|yarrow|lupin|sunfl|bloom|petal|glow|coil|veil|chitin|cotton|lily/.test(id);
    all += performance.now() - t, (slow = Math.max(slow, performance.now() - t));
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4, a = p.color[k + 3] / 255, n = [p.ways[k] - 128, p.ways[k + 1] - 128].map((v) => v / 127), z = Math.sqrt(Math.max(0, 1 - n[0] ** 2 - n[1] ** 2)), l = 0.45 + 0.85 * Math.max(0, (n[0] * SUN[0] + n[1] * SUN[1] + z * SUN[2]) / long), back = toLight(150);
      at(i, size - 1 - j, [0, 1, 2].map((c) => toShown(back * (1 - a) + a * l * toLight(p.color[k + c]) * (flower ? 0.8 : paint[c] * 1.6))));
    }
    return;
  }
  const m = surfaceMaps(id, { size, style });
  all += performance.now() - t, (slow = Math.max(slow, performance.now() - t));
  for (let j = 0; j < size * times; j++) for (let i = 0; i < size * times; i++) {
    const k = ((j % size) * size + (i % size)) * 4, x = (m.detail[k] - 128) / 127, y = (m.detail[k + 1] - 128) / 127, z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), open = m.detail[k + 3] / 255, dull = m.detail[k + 2] / 255;
    const sun = Math.max(0, (x * SUN[0] + y * SUN[1] + z * SUN[2]) / long), hx = SUN[0] / long, hy = SUN[1] / long, hz = SUN[2] / long + 1, hl = Math.hypot(hx, hy, hz), shine = Math.max(0, (x * hx + y * hy + z * hz) / hl) ** (2 / Math.max(0.0016, dull ** 4)) * (1 - dull) ** 2 * 1.5;
    at(i, size * times - 1 - j, [0, 1, 2].map((c) => toShown(toLight(m.color[k + c]) * (0.42 * open + 1.05 * sun) + shine * sun)));
  }
});
mkdirSync(dirname(out), { recursive: true });
savePng(out, W, H, 3, sheet);
console.log(`${out}: ${list.length} pictures of ${size}, ${(all / list.length).toFixed(0)} ms each, the slowest ${slow.toFixed(0)} ms`);
