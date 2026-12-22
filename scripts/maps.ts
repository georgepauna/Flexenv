// Maps of places seen from above, for judging land without a renderer. `npm run maps -- hills,island 1,2,3 [size]` writes
// sheets/maps.png, a row to each place and a column to each seed. A place may also be a JSON file of a request or of a model,
// JSON itself, or `@name` for one of the lands by hand of tests/support/bones.ts. More, in any order:
//   --kinds       painted by kind of country, with a list of the colours, and not by height
//   --contours    lines of equal height, twenty or so from the lowest to the highest
//   --beyond      with the country round the place
//   --w 480       points a side of each map
//   --out a.png   another file
// Lit from the north-west, and weakly from the north-east so that what lies along the first light shows too.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { beyondAt, biomeOf, plan, shape, surfaceInfo, LAKE, NONE, SEA, type Land, type Model } from '../src';
import { cubic } from '../src/land/raster';
import { BONES } from '../tests/support/bones';
import { savePng } from './support/png';

const args = process.argv.slice(2), take = (name: string, value = false): string | undefined => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : value ? args.splice(i, 2)[1] : args.splice(i, 1)[0];
};
const byKind = !!take('--kinds'), contours = !!take('--contours'), round = !!take('--beyond'), W = Number(take('--w', true) ?? 360), out = take('--out', true) ?? 'sheets/maps.png';
const whole = args[0]?.trimStart().startsWith('{'), list = whole ? [args[0]] : (args[0] ?? 'hills,island').split(','), seeds = args[1]?.split(',').map(Number), size = args[2] ? Number(args[2]) : undefined, many = seeds ?? (whole ? [undefined] : [1, 2, 3]);
const modelOf = (what: string, seed?: number): Model => {
  if (what.startsWith('@')) return BONES[what.slice(1)](seed ?? 1);
  const said = what.startsWith('{') ? JSON.parse(what) : existsSync(what) ? JSON.parse(readFileSync(what, 'utf8')) : { place: what };
  return 'forms' in said ? { ...said, seed: seed ?? said.seed } : plan({ ...said, ...(seed === undefined ? {} : { seed }), ...(size ? { size } : {}) }).model;
};
const px = new Uint8Array(W * many.length * W * list.length * 3), rgb = (hex: string): number[] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)), mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
/** Green low down, by way of straw and brown, to grey rock: the paint of an atlas. */
const ATLAS = ['#6f8f5a', '#93a868', '#c2ba83', '#b79a70', '#a08d7d', '#c9c6c2'].map(rgb), atlas = (t: number): number[] => {
  const q = Math.max(0, Math.min(0.9999, t)) * (ATLAS.length - 1), i = Math.floor(q);
  return mix(ATLAS[i], ATLAS[i + 1], q - i);
};
function draw(land: Land, col: number, row: number): void {
  const [w, d] = land.model.size, wide = (round ? 2.2 : 1) * Math.max(w, d), a = wide / (W - 1), { nx, nz, cell } = land, kinds = land.model.kinds.map((k) => rgb(surfaceInfo(biomeOf(k.biome).floor[0][0]).color)), step = contours ? tidy((land.high - land.low) / 20) : 0;
  const top = (x: number, z: number): number => (Math.abs(x) > w / 2 || Math.abs(z) > d / 2 ? beyondAt(land, x, z) : cubic(land.height, nx, nz, (x + w / 2) / cell, (z + d / 2) / cell) + cubic(land.ice, nx, nz, (x + w / 2) / cell, (z + d / 2) / cell));
  const set = (i: number, j: number, c: number[]): void => {
    if (i >= 0 && j >= 0 && i < W && j < W) px.set(c.map((v) => Math.max(0, Math.min(255, v))), ((row * W + j) * W * many.length + col * W + i) * 3);
  };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i - (W - 1) / 2) * a, z = (j - (W - 1) / 2) * a, off = Math.abs(x) > w / 2 || Math.abs(z) > d / 2;
    if (off && !round) continue;
    const e = Math.max(a, off ? 0 : cell) / 1.5, y = top(x, z), dx = (top(x + e, z) - top(x - e, z)) / (2 * e), dz = (top(x, z + e) - top(x, z - e)) / (2 * e), n = Math.sqrt(1 + dx * dx + dz * dz), k = off ? 0 : Math.round((z + d / 2) / cell) * nx + Math.round((x + w / 2) / cell);
    const lit = (lx: number, ly: number, lz: number): number => Math.max(0, (-dx * lx + ly - dz * lz) / n / Math.sqrt(lx * lx + ly * ly + lz * lz)), shade = 0.16 + 0.78 * lit(-1, 1.15, -1) + 0.3 * lit(1, 1.3, -0.7);
    const b = off ? (land.model.waters.sea && y < 0 ? SEA : NONE) : land.body[k], level = b === SEA ? 0 : b === NONE ? -Infinity : land.lakes[b - LAKE].level;
    let c = off ? atlas((y - land.low) / (land.high - land.low)) : byKind ? kinds[land.kind[k]] : atlas((y - land.low) / (land.high - land.low || 1)), s = shade * 1.12;
    const far = land.beyond, icy = off ? (far?.ice?.[Math.round(z / far.cell + (far.nz - 1) / 2) * far.nx + Math.round(x / far.cell + (far.nx - 1) / 2)] ?? 0) : land.ice[k];
    if (icy > 0.4) c = [228, 240, 250];
    if (y < level) (c = mix(b !== SEA && land.lakes[b - LAKE].salt ? [205, 200, 170] : [108, 172, 184], [22, 52, 96], Math.sqrt((level - y) / 60))), (s = 0.55 + shade * 0.45);
    else if (step && Math.floor(y / step) !== Math.floor(top(x + a, z) / step) || (step && Math.floor(y / step) !== Math.floor(top(x, z + a) / step))) s *= Math.round(Math.max(y, top(x + a, z), top(x, z + a)) / step - 0.5) % 5 === 0 ? 0.55 : 0.78;
    set(i, j, c.map((v) => v * s * (off ? 0.86 : 1)));
  }
  const at = (v: number): number => v / a + (W - 1) / 2;
  for (const r of land.rivers) {
    for (let q = 0; q + 1 < r.line.length; q++) for (let t = 0; t < 1; t += 0.2) {
      const u = at(r.line[q][0] + (r.line[q + 1][0] - r.line[q][0]) * t), v = at(r.line[q][1] + (r.line[q + 1][1] - r.line[q][1]) * t), half = Math.max(0.5, r.width[q] / 2 / a);
      for (let j = Math.ceil(v - half); j <= v + half; j++) for (let i = Math.ceil(u - half); i <= u + half; i++) set(i, j, [42, 104, 168]);
    }
    for (const f of r.falls) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(Math.floor(at(r.line[f.at][0])) + i, Math.floor(at(r.line[f.at][1])) + j, [250, 250, 255]);
  }
}
const tidy = (v: number): number => [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s >= v) ?? 200;
list.forEach((what, j) => many.forEach((seed, i) => {
  const model = modelOf(what, seed), t = performance.now(), land = shape(model), ms = performance.now() - t, wet = land.body.reduce((n, b, k) => n + (b !== NONE && land.height[k] < (b === SEA ? 0 : land.lakes[b - LAKE].level) ? 1 : 0), 0) / land.body.length, ice = land.ice.reduce((n, y) => n + (y > 0 ? 1 : 0), 0) / land.ice.length, pct = (v: number): string => `${(v * 100).toFixed(0)} %`;
  draw(land, i, j);
  console.log(`${what.slice(0, 40)} ${model.seed}: ${land.low.toFixed(0)} to ${land.high.toFixed(0)} m, ${land.rivers.length} rivers with ${land.rivers.reduce((n, r) => n + r.falls.length, 0)} falls, ${land.lakes.length} lakes, ${pct(wet)} under water${ice ? `, ${pct(ice)} under ice` : ''}, ${ms.toFixed(0)} ms`);
  if (byKind) {
    const n = new Map<number, number>();
    for (const k of land.kind) n.set(k, (n.get(k) ?? 0) + 1);
    console.log(`  ${[...n].sort((a, b) => b[1] - a[1]).map(([k, m]) => `${model.kinds[k].biome} ${pct(m / land.kind.length)}`).join(', ')}`);
  }
}));
mkdirSync(dirname(out), { recursive: true });
savePng(out, W * many.length, W * list.length, 3, px);
console.log(out);
