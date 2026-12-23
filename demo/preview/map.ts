// The place from straight above, made here of what the library tells of any point: its height, what lies on it, how shut the
// woods are over it, and its water. A worker lays the washes, a point at a time; the page's own pen draws the lines over them.
import { coverAt, heightAt, plantOf, ROCKS, SURFACE_INFO, thingsNear, treesOver, waterAt, type Land, type V2 } from '../../src';

export type MapStyle = 'paper' | 'air';
export interface Washes {
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** Trees to be drawn one by one, three numbers each: across, down, and how wide. */
  trees: Float32Array;
}
type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB, COLORS = SURFACE_INFO.map((s) => rgb(s.color)), clamp = (v: number): number => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const PAPER = rgb('#eadfc2'), INK = rgb('#4b3522'), WOOD = rgb('#3b5429'), LIQUID: Record<string, [shallow: RGB, deep: RGB]> = { water: [rgb('#4f8f97'), rgb('#1d4560')], lava: [rgb('#ff9a3c'), rgb('#c43a12')] };
/** A number from 0 to 1 for a point, the same each time. */
const speck = (x: number, y: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** A round step between lines of height: about fifteen of them from the lowest to the highest. */
const every = (range: number): number => [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => range / s < 16) ?? 250;

export function washes(land: Land, style: MapStyle, long: number): Washes {
  const [sx, sz] = land.model.size, m = Math.max(sx, sz) / long, W = Math.round(sx / m), H = Math.round(sz / m), rgba = new Uint8ClampedArray(W * H * 4), w = W + 2, high = new Float32Array(w * (H + 2)), paper = style === 'paper', at = (i: number, half: number): number => (i + 0.5) * m - half;
  for (let j = 0; j < H + 2; j++) for (let i = 0; i < w; i++) high[j * w + i] = heightAt(land, at(i - 1, sx / 2), at(j - 1, sz / 2));
  // what lies there and how shut the woods are is asked for at every fourth point, and goes over between them
  const by = 4, nw = Math.ceil(W / by) + 2, lies = new Float32Array(nw * (Math.ceil(H / by) + 2) * 4);
  for (let j = 0, k = 0; j < Math.ceil(H / by) + 2; j++) for (let i = 0; i < nw; i++, k += 4) {
    const x = Math.min(sx / 2, at(i * by, sx / 2)), z = Math.min(sz / 2, at(j * by, sz / 2));
    for (const [id, share] of coverAt(land, x, z, { wide: m * by })) for (let c = 0; c < 3; c++) lies[k + c] += COLORS[id][c] * share;
    lies[k + 3] = treesOver(land, x, z)[0];
  }
  // (low country is drawn with its hills raised, or nothing of it would be seen)
  let sum = 0;
  for (let j = 1; j <= H; j += 4) for (let i = 1; i <= W; i += 4) sum += ((high[j * w + i + 1] - high[j * w + i - 1]) / (2 * m)) ** 2;
  const raise = Math.min(7, Math.max(0.8, 0.3 / Math.sqrt(sum / ((W * H) / 16) + 1e-6))), step = every(land.high - Math.max(land.low, land.model.waters.sea ? 0 : -Infinity)), lava = land.model.waters.of === 'lava', wet = new Uint8Array(W * H), dug = land.laid.filter((l) => l.work.kind === 'pool' || l.work.kind === 'channel' || l.work.kind === 'pit').map((l) => l.box), single = Math.max(sx, sz) <= 512;
  // `body` tells of the sea and of lakes, so where a river may be is marked beforehand: to ask of every point whether there is water would take as long as all the rest
  const run = new Uint8Array(W * H);
  for (const r of land.rivers) r.line.forEach(([x, z], i) => {
    const far = (r.width[i] * 0.75 + 2) / m + 1, u = (x + sx / 2) / m, v = (z + sz / 2) / m;
    for (let b = Math.max(0, Math.floor(v - far)); b < Math.min(H, v + far); b++) run.fill(1, b * W + Math.min(W, Math.max(0, Math.floor(u - far))), b * W + Math.min(W, Math.max(0, Math.ceil(u + far))));
  });
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const q = (j + 1) * w + i + 1, y = high[q], dx = (high[q + 1] - high[q - 1]) / (2 * m), dz = (high[q + w] - high[q - w]) / (2 * m), a = dx * raise, b = dz * raise, lit = clamp((a * 0.5 + b * 0.5 + 0.72) / Math.sqrt(1 + a * a + b * b));
    const u = i / by, v = j / by, e = ((v | 0) * nw + (u | 0)) * 4, fu = u % 1, fv = v % 1, of = (c: number): number => mix(mix(lies[e + c], lies[e + 4 + c], fu), mix(lies[e + nw * 4 + c], lies[e + nw * 4 + 4 + c], fu), fv), wood = clamp(of(3) * 1.3 - 0.15), grain = speck(i, j);
    const x = at(i, sx / 2), z = at(j, sz / 2), over = land.body[Math.round((z + sz / 2) / land.cell) * land.nx + Math.round((x + sx / 2) / land.cell)];
    // (out at sea its bed says how deep it is)
    const far = over === 1 && y < -1, water = far || !(over || run[k] || dug.some((d) => x > d[0] && z > d[1] && x < d[2] && z < d[3])) ? null : waterAt(land, x, z), depth = far ? -y : water && water.depth > 0.03 ? water.depth : 0, line = Math.abs(y / step - Math.round(y / step)) * step, falls = Math.hypot(dx, dz) * m + 1e-4;
    wet[k] = depth ? 1 : 0;
    // (the edge of the water, in ink)
    const shore = depth && ((i && !wet[k - 1]) || (j && !wet[k - W])) ? 1 : !depth && ((i && wet[k - 1]) || (j && wet[k - W])) ? 1 : 0;
    for (let c = 0; c < 3; c++) {
      let p = of(c);
      if (paper) {
        const plain = PAPER[c] * (0.965 + 0.05 * speck(i >> 1, j >> 1) - 0.05 * speck(i >> 5, j >> 5) * 0.4);
        p = plain * mix(1, p / 170, 0.42) * mix(0.62, 1.12, lit);
        if (depth) p = mix(plain, (lava ? [214, 110, 60] : [122, 156, 160])[c], 0.55 + 0.3 * clamp(depth / 12));
        else p = mix(p, INK[c], 0.34 * clamp(1.1 - line / falls) * clamp(falls * 4)), (p = mix(p, p * 0.86, wood));
        p = mix(p, INK[c], shore * 0.8);
      } else if (depth) {
        const [near, off] = LIQUID[water?.liquid ?? land.model.waters.of ?? 'water'] ?? LIQUID.water;
        p = mix(mix(p * 0.8, near[c], 0.6 + 0.4 * clamp(depth / 1.2)), off[c], clamp(depth / 14)) * (0.98 + 0.04 * grain);
      } else (p = p * mix(0.62, 1.12, lit) * (0.96 + 0.08 * grain)), single || (p = mix(p, WOOD[c] * mix(0.72, 1.3, lit) * (0.72 + 0.6 * grain), wood * 0.9));
      rgba[k * 4 + c] = p;
    }
    rgba[k * 4 + 3] = 255;
  }
  // in a small place each tree stands where it stands; of a wide one the woods are drawn as a pen would, a tree for many
  const trees: number[] = [];
  if (single) {
    for (const t of thingsNear(land, 'trees', 0, 0, Math.hypot(sx, sz) / 2)) if (!ROCKS.some((r) => r.id === t.kind)) trees.push((t.at[0] + sx / 2) / m, (t.at[2] + sz / 2) / m, (plantOf(t.kind, t.variant).crown * t.scale) / m);
  } else if (paper) for (let j = 5; j < H - 3; j += 7) for (let i = 5; i < W - 5; i += 9) {
    const x = i + (speck(i, j) - 0.5) * 6, y = j + (speck(j, i) - 0.5) * 5, k = Math.round(y) * W + Math.round(x);
    if (!wet[k] && treesOver(land, x * m - sx / 2, y * m - sz / 2)[0] > 0.3 + speck(i + 3, j) * 0.3) trees.push(x, y, 3.2 + speck(i, j + 5) * 1.4);
  }
  return { width: W, height: H, rgba, trees: Float32Array.from(trees) };
}

/** Draws a map on a canvas of the washes' own size. */
export function draw(canvas: HTMLCanvasElement, land: Land, style: MapStyle, { width, height, rgba, trees }: Washes): void {
  const g = canvas.getContext('2d')!, paper = style === 'paper', m = land.model.size[0] / width, to = ([x, z]: V2): V2 => [x / m + width / 2, z / m + height / 2];
  (canvas.width = width), (canvas.height = height), g.putImageData(new ImageData(rgba, width, height), 0, 0), (g.lineJoin = g.lineCap = 'round');
  const path = (line: readonly V2[]): void => (g.beginPath(), line.forEach((p, i) => (i ? g.lineTo(...to(p)) : g.moveTo(...to(p)))));
  // a brook narrower than a point of the map is drawn all the same
  for (const r of land.rivers) for (let i = 0; i + 1 < r.line.length; i += 6) {
    const wide = r.width[i] / m;
    if (wide > 2.5) continue;
    path(r.line.slice(i, i + 7)), (g.lineWidth = Math.max(1.3, wide)), (g.strokeStyle = land.model.waters.of === 'lava' ? '#e8641e' : paper ? '#58808a' : '#3f7482'), g.stroke();
  }
  for (const l of land.laid) if (l.work.kind === 'way') {
    path(l.work.line), g.setLineDash(paper ? [7, 5] : []), (g.lineWidth = paper ? 2 : Math.max(1.2, l.work.width / m)), (g.strokeStyle = paper ? '#6b3f22' : '#b59a72a0'), g.stroke(), g.setLineDash([]);
  }
  const round = (x: number, y: number, r: number, color: string): void => ((g.fillStyle = color), g.beginPath(), g.arc(x, y, r, 0, 7), g.fill());
  // (from the north down, so that each stands before the one behind it)
  const order = Array.from({ length: trees.length / 3 }, (_, i) => i * 3).sort((a, b) => trees[a + 1] - trees[b + 1]);
  for (const i of order) {
    const [x, y, r] = trees.subarray(i, i + 3), s = speck(x, y);
    if (paper) {
      // (a wash of green, its shaded side in darker, and a pen that lifts where the light falls)
      const k = Math.min(r * 0.85, 26), pen = Math.min(2.2, 0.7 + k * 0.09);
      round(x + k * 0.28, y + k * 0.32, k, '#4b352238'), round(x, y, k, s < 0.5 ? '#a9b07c' : '#9da673'), (g.lineWidth = pen), (g.strokeStyle = '#4b3522d0');
      if (k > 6) round(x - k * 0.2, y - k * 0.22, k * 0.66, s < 0.5 ? '#bcc08f' : '#b2b886');
      g.beginPath(), g.arc(x, y, k, -0.9, 3.1), g.stroke();
      if (k > 9) g.beginPath(), g.arc(x + k * 0.12, y + k * 0.12, k * 0.5, 0.1, 1.7), g.stroke();
    } else round(x + r * 0.3, y + r * 0.35, r, '#0f1a0c55'), round(x, y, r, `hsl(${88 + s * 22} ${30 + s * 12}% ${21 + s * 7}%)`), round(x - r * 0.22, y - r * 0.25, r * 0.6, `hsl(${84 + s * 20} 34% ${31 + s * 8}% / .75)`);
  }
}
