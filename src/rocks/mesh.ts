// A rock drawn: its bones, broken and worn as its stone is, cut as fine as its level and its look ask, and drawn in to its size.
import { clamp } from '../maths';
import { boxOf, grown, offRing, type P3, type Rect } from '../geom';
import type { Look } from '../look';
import type { Buffers, Mesh, Paint } from '../mesh/types';
import { hash } from '../rng';
import { surfaceInfo } from '../surface/ids';
import { cutBy } from './cut';
import { dressed } from './dress';
import { bodyOf, type Hand } from './body';
import { within, type Field, type Planes } from './field';
import { bonesOf, rockForm, type Bones } from './forms';
import { laced, lodeOf, parted } from './ore';
import { skinOf, whole, type Skin } from './skin';
import { natureOf } from './stone';
import { thinned } from './thin';
import type { RockForm, RockOptions } from './types';

const handOf = (l: Look): Hand => {
  const ink = l.surface === 'ink';
  return { fine: l.facet ? 0 : l.rough * (ink ? 0.5 : 1), wave: l.facet ? 0 : (0.15 + 0.85 * l.rough) * (ink ? 0.5 : 1), bold: 1 + 1.1 * l.chunk * l.chunk + (l.facet ? 0.6 : 0), wear: l.facet ? 0.05 : ink ? 0.6 : 1, soft: l.facet || ink ? 0 : l.chunk * (1.1 - l.rough) * 0.24 };
};
/** Two faces that turn from one another by more than this keep an edge between them: its cosine. */
const creaseOf = (l: Look): number => (l.surface === 'ink' ? 0.88 : 0.8 - 0.35 * l.chunk);
/** Triangles for each level at the most; the finest by how much of life the look has in it. */
const BUDGET: Record<string, [number, number, number]> = { boulder: [2800, 420, 54], cobble: [360, 80, 24], shard: [220, 60, 24], slab: [2400, 420, 54], iceblock: [1800, 360, 54], drift: [900, 240, 48], floe: [1800, 360, 54], hoodoo: [5000, 500, 58], tor: [5200, 520, 60], outcrop: [5200, 520, 60], crag: [5600, 540, 60], coralrock: [4200, 480, 56], column: [6000, 700, 58], crystal: [600, 400, 56], iceshard: [240, 140, 40], rubble: [1600, 180, 40], shingle: [1600, 260, 40], drystone: [1600, 260, 40] };
const GREAT = [6800, 560, 60];
const most = (form: string, l: Look, lod: 0 | 1 | 2): number => {
  const b = BUDGET[form] ?? GREAT, share = l.facet ? 0.055 : 0.25 + 0.75 * l.rough;
  return lod === 0 ? Math.round(l.facet ? 40 + b[0] * share : b[0] * share) : lod === 1 ? Math.round(b[1] * (l.facet ? 0.4 : 1)) : b[2];
};

/** Square metres of skin its bones have, near enough, from a lattice of a few hundred places: how often it is crossed. */
function skinArea(b: Bones): number {
  const N = 13, low = [b.reach[0], b.low, b.reach[1]], step = [b.reach[2] - b.reach[0], b.size[1] - b.low, b.reach[3] - b.reach[1]].map((w) => w / N), on = new Uint8Array(N * N * N), cut = [0, 0, 0];
  for (let o = 0; o < on.length; o++) {
    const x = low[0] + ((o % N) + 0.5) * step[0], y = low[1] + ((((o / N) | 0) % N) + 0.5) * step[1], z = low[2] + (((o / N / N) | 0) + 0.5) * step[2];
    for (const p of b.parts) if (y < p.top && within(p.walls, x, y, z) < 0 && within(p.roof, x, y, z) < 0 && !p.faces?.some((f) => f.d(x, y, z) > 0)) on[o] = 1;
  }
  for (let o = 0; o < on.length; o++) for (const [a, w, i] of [[0, 1, o % N], [1, N, ((o / N) | 0) % N], [2, N * N, (o / N / N) | 0]]) cut[a] += (i === N - 1 ? on[o] : on[o] ^ on[o + w]) + (i === 0 ? on[o] : 0);
  // (as many as it has with its joints in, which is what counts)
  return Math.max(1.15 * (cut[0] * step[1] * step[2] + cut[1] * step[0] * step[2] + cut[2] * step[0] * step[1]), step[0] * step[2] * N);
}
/**
 * Drawn in or out to be exactly as wide over the ground as the rock says it is, and as high: what is over its highest level
 * top, if it has one, for that one is to stay where it is. It is the rim that gives and not the middle, so that what is
 * seen stays where the bones have it, and with it what stops one and what is drawn from farther off.
 */
function sized(s: Skin, b: Bones): void {
  const { at, tri } = s, lo = [Infinity, 0, Infinity], hi = [-Infinity, 0, -Infinity], see = (x: number, y: number, z: number): void => {
    (lo[0] = Math.min(lo[0], x)), (hi[0] = Math.max(hi[0], x)), (lo[2] = Math.min(lo[2], z)), (hi[2] = Math.max(hi[2], z)), (hi[1] = Math.max(hi[1], y));
  };
  for (let i = 0; i < tri.length; i++) {
    const p = tri[i] * 3, q = tri[i % 3 === 2 ? i - 2 : i + 1] * 3, u = at[p + 1], v = at[q + 1];
    if (u >= 0) see(at[p], u, at[p + 2]);
    if (u < 0 !== v < 0) see(at[p] + ((at[q] - at[p]) * u) / (u - v), 0, at[p + 2] + ((at[q + 2] - at[p + 2]) * u) / (u - v));
  }
  const base = Math.max(0, ...b.tops.map((t) => t.y)), give = 0.04 / b.size[1], k0 = clamp(b.size[1] / hi[1], 1 - give, 1 + give), over = b.size[1] - base, ky = over < 0.05 * b.size[1] ? 1 : clamp(over / (hi[1] * k0 - base), 0.4, 3);
  // (what is far from its size, a pebble cut too coarsely, is drawn in as a whole, or its rim would be folded)
  const to = (v: number, out: number, size: number): number => (Math.abs(size / out - 1) < 0.25 ? v + (size - out) * (v / out) * (v / out) * (v / out) : (v * size) / out);
  for (let p = 0; p < at.length; p += 3) {
    for (const a of [0, 2]) at[p + a] = at[p + a] < 0 ? to(at[p + a], lo[a], -b.size[a] / 2) : to(at[p + a], hi[a], b.size[a] / 2);
    if (at[p + 1] <= 0) continue;
    if (!base) at[p + 1] = to(at[p + 1], hi[1], b.size[1]);
    else if ((at[p + 1] *= k0) > base) at[p + 1] = base + (at[p + 1] - base) * ky;
  }
}
/** What was meant to be level drawn back to its level, where a skin of few triangles had sagged into a crack beside it. */
function levelled(s: Skin, b: Bones, reach: number): void {
  const { at } = s;
  for (const { outline, y } of b.tops) if (b.parts.some((p) => p.top === y)) for (let p = 0; p < at.length; p += 3) {
    const off = at[p + 1] - y;
    if (Math.abs(off) < Math.min(0.45, y * 0.25) && offRing(outline, at[p], at[p + 2]) < reach) at[p + 1] = y + off * 0.3;
  }
}
/** Pieces cut by planes, each shut in itself, as one skin; its field is true as far as `reach` from any of them. */
function pieced(pieces: readonly Planes[], bevel: number, [x0, z0, x1, z1]: Bones['reach'], reach: number): Skin {
  // (which pieces are about a place: a column has two hundred beside it, of which ten matter)
  const at: number[] = [], tri: number[] = [], N = 24, about = Array.from({ length: N * N }, (): { box: Rect; top: number; planes: Planes }[] => []), cell = (v: number, lo: number, hi: number): number => clamp(Math.floor(((v - lo) / (hi - lo)) * N), 0, N - 1);
  for (const p of pieces) {
    let c = cutBy(p);
    const own = c.faces.flatMap((f) => f.ring).map((i) => c.at[i]), box = boxOf(own.map((q) => [q[0], q[2]])), one = { box, top: Math.max(...own.map((q) => q[1])), planes: c.faces.flatMap((f) => p.slice(f.of * 4, f.of * 4 + 4)) }, [a0, b0, a1, b1] = grown(box, reach);
    for (let i = cell(a0, x0, x1); i <= cell(a1, x0, x1); i++) for (let k = cell(b0, z0, z1); k <= cell(b1, z0, z1); k++) about[k * N + i].push(one);
    if (bevel) c = cutBy([...p, ...bevels(c, p, bevel)]);
    const to = new Map<number, number>(), put = (i: number): number => (to.has(i) || to.set(i, at.push(...c.at[i]) / 3 - 1), to.get(i)!);
    for (const { ring } of c.faces) for (let i = 1; i + 1 < ring.length; i++) tri.push(put(ring[0]), put(ring[i]), put(ring[i + 1]));
  }
  const near: Field = (x, y, z) => {
    let d = 1e9;
    for (const { box: b, top, planes } of about[cell(z, z0, z1) * N + cell(x, x0, x1)]) if (Math.max(b[0] - x, x - b[2], b[1] - z, z - b[3], y - top) < d) d = Math.min(d, within(planes, x, y, z));
    return d;
  };
  return { at: Float64Array.from(at), tri: Uint32Array.from(tri), near };
}
/** Planes that take the edges off round the upper faces of a piece. */
function bevels(c: ReturnType<typeof cutBy>, p: Planes, by: number): Planes {
  // (each by a little more or less, or four planes would meet in a point)
  const out: Planes = [], sides = new Map<string, number>();
  for (const f of c.faces) f.ring.forEach((a, i) => sides.set(`${a}/${f.ring[(i + 1) % f.ring.length]}`, f.of));
  for (const [key, f] of sides) {
    const [a, b] = key.split('/'), g = sides.get(`${b}/${a}`);
    if (g === undefined || g < f || f < 0 || p[f * 4 + 1] + p[g * 4 + 1] < 0.6) continue;
    const n: P3 = [p[f * 4] + p[g * 4], p[f * 4 + 1] + p[g * 4 + 1], p[f * 4 + 2] + p[g * 4 + 2]], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), q = c.at[+a];
    out.push(n[0] / l, n[1] / l, n[2] / l, (n[0] * q[0] + n[1] * q[1] + n[2] * q[2]) / l - by * (0.8 + 0.09 * ((f * 3 + g) % 5)));
  }
  return out;
}

/** Stone that keeps nothing of its beds and joints once it has lain about by itself. (Slate still splits, and lava has its holes.) */
const WORN = new Set(['granite', 'limestone', 'sandstone', 'redrock', 'basalt', 'chalk']);
const paintOf = (form: RockForm, stone: string, loose: boolean): Paint => {
  if (form.of === 'crystal') return { color: '#8ecfe0', varies: '#b59be2', kind: 'glass' };
  const id = form.of ?? stone, s = surfaceInfo(id);
  return { color: s.color, varies: s.varies, kind: id === 'ice' || id === 'glacier' ? 'ice' : 'matte', surface: loose && WORN.has(id) ? 'fieldstone' : id };
};
export function meshOf(id: string, variant: number, stone: string, o: RockOptions): Mesh {
  const lod = o.lod ?? 0, form = rockForm(id), b = bonesOf(id, variant), paint = paintOf(form, stone, !!b.loose), k = natureOf(form.of ?? stone), budget = most(form.like ?? id, o.look, lod), seed = hash(variant, `${id}/stone`), [X, H, Z] = b.size;
  let skin: Skin, bed: Field = () => 0, d: Field;
  // cells for more triangles than are to be left; its joints lie where they do near by at every level
  const raw = Math.max(1.25 * most(form.like ?? id, o.look, 0), (BUDGET[form.like ?? id] ?? GREAT)[0] * 0.9, 3000), fine = Math.sqrt((skinArea(b) * 2) / raw), cell = fine * [1, 1.4, 1.5][lod];
  // a heap of pieces is drawn piece by piece near by, and farther off as one skin over them all
  const list = lod === 0 ? b.pieces : (b.fewer?.[lod - 1] ?? (b.pieces && b.pieces.length * 24 < Math.max(budget, 120) ? b.pieces : undefined)), each = list ? pieced(list, id === 'column' && lod === 0 && !o.look.facet && o.look.rough > 0.5 ? b.unit * 0.05 : 0, b.reach, Math.min(X, H, Z) * 0.45) : null;
  if (each) (skin = each), (d = each.near!);
  else {
    const f = bodyOf(b, k, handOf(o.look), seed, fine), flat = Math.min(1, (H * 0.5) / cell), cells: P3 = [cell, cell * Math.max(0.35, flat), cell];
    const cut = skinOf(f.d, [b.reach[0], b.low, b.reach[1]], [b.reach[2], H * 1.04 + 0.05, b.reach[3]], cells, f.slack * 0.7 + cell * 0.3), all = b.pieces ? cut : whole(cut, b.low * 0.3);
    (skin = thinned(all, budget, (_x, y) => (y < -0.1 * H && y > b.low * 0.9 ? 0.1 : 1))), (d = all.near!), (bed = f.bed);
  }
  sized(skin, b);
  if (!each) levelled(skin, b, cell);
  const lode = o.ore ? lodeOf(o.ore, id, variant, b.size) : null, lace = lode && laced(lode, skin, lod === 0 && !o.look.facet ? 1 : 0, lod === 2);
  if (lace) skin = lace.skin;
  const s = Math.min(X, H, Z), e1 = s * 0.05, e2 = s * 0.16, e3 = s * 0.42, own = (x: number, y: number, z: number): number => Math.min(d(x, y, z), form.floats ? 1e9 : y + e2 * 0.5), glow = paint.kind === 'ice' || paint.kind === 'glass', stripes = k.stripes, shut = (a: number, e: number): number => clamp(1 - a / e);
  const buffers: Buffers = dressed(skin, {
    crease: each ? (id === 'shingle' ? 0.2 : 0.94) : creaseOf(o.look), facet: o.look.facet, smooth: !each && o.look.surface !== 'ink' ? { d, by: cell, share: clamp(1.15 - o.look.rough * 1.6) } : undefined,
    tint(x, y, z, nx, ny, nz) {
      const dark = 0.3 * shut(own(x + nx * e1, y + ny * e1, z + nz * e1), e1) + 0.35 * shut(own(x + nx * e2, y + ny * e2, z + nz * e2), e2) + 0.3 * shut(own(x + nx * e3, y + ny * e3, z + nz * e3), e3);
      const edge = clamp(1 + d(x - nx * e2, y - ny * e2, z - nz * e2) / e2, 0, 1), band = stripes ? 1 - stripes * (0.5 + 0.5 * bed(x, y, z)) : 1, v = clamp((0.92 - 0.72 * dark + 0.1 * edge) * band, 0.12, 1);
      // (light that has gone through ice comes out bluer: its cracks are blue, not black)
      return glow ? [clamp(v - 0.45 * dark, 0.1, 1), clamp(v - 0.1 * dark, 0.2, 1), clamp(v + 0.12 * dark, 0.3, 1)] : [v, v, v];
    },
  });
  const { parts, paints } = lace ? parted(buffers, lace, lode!, paint, o.look.facet) : { parts: { stone: buffers }, paints: { stone: paint } };
  return { groups: [{ name: id, layer: paint.kind === 'ice' ? 'ice' : 'rock', parts }], paints, triangles: skin.tri.length / 3, lod };
}
