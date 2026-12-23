// The ground of a tile as triangles. At level 0 it is the lattice that is walked, point for point; each level above it has
// squares twice as wide. Pits and walls are cut along their own outlines at every level, so no edge of one is a saw's. A
// skirt hangs from the edges, as deep as the greatest crack there can be against the levels beside it.
import { meets, type P3, type Rect } from '../geom';
import { coverAt, LATTICE, stepOf, tileOf } from '../land';
import { cutsIn, latticeOf, RIMMED, rimmedOf } from '../land/sample';
import type { Land, Tile } from '../land/types';
import { cutAt, floorOf, type Done } from '../land/works';
import type { Now } from '../sky/types';
import { SURFACE_AT, SURFACE_IDS, surfaceInfo } from '../surface/ids';
import { splitBy, squaresOn } from './cut';
import { landAt } from './around';
import type { Buffers, Group, Mesh, Paint } from './types';

export { waterMesh, type WaterOptions } from './water';

export interface GroundOptions {
  /** How deep the skirt hangs, metres; 0 for none. Left out, as deep as it must. */
  skirt?: number;
  /** The moment the snow, the wet and the ice on it are of. */
  now?: Now;
  /** How much of the sky the trees over a place shut out, 0 to 1, and how high they are, metres: for painting far woods. */
  crown?: (x: number, z: number) => readonly [shut: number, high: number];
  /** The tile goes on over the edge of the place (`aroundOf`), and what lies on it there is the country's. */
  past?: boolean;
}
/** Where a tile lies in plan. */
export function tileRect(land: Land, t: Tile): Rect {
  const s = LATTICE * stepOf(land, t);
  return [t.i * s, t.j * s, (t.i + 1) * s, (t.j + 1) * s];
}
/** The highest level of tile there is any use for: one that holds a quarter of the place; with what lies round it (`past`), one more. */
export const topLevel = (land: Land, past = false): number => {
  let l = 0;
  while (LATTICE * land.step * (1 << (l + 1)) <= Math.max(...land.model.size) / 2) l++;
  return past && land.beyond ? l + 1 : l;
};
/**
 * Half of how far what is the place's own goes, in x and in z: its ground to the last point, its plants and stones. Past its edge
 * that is half a kilometre at the least, or as far as the raster of the country goes, and always whole tiles.
 */
export function aroundOf(land: Land): [x: number, z: number] {
  const b = land.beyond, [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], side = LATTICE * land.step * (1 << topLevel(land, true));
  if (!b) return [hx, hz];
  const to = (half: number, wide: number): number => Math.min(Math.ceil((half + 512) / side), Math.max(Math.ceil(half / side), Math.floor(wide / side))) * side;
  return [to(hx, ((b.nx - 1) * b.cell) / 2), to(hz, ((b.nz - 1) * b.cell) / 2)];
}
/**
 * The tiles that cover the place, each at the level its distance from the eye asks for: at the finest within `near` metres, and
 * at each level above twice as far. They cover it once and without a hole, and two that touch are never more than one level apart.
 * With `past` they go on over its edge, as far as `aroundOf` says.
 */
export function tilesFor(land: Land, eye: P3, near: number, past = false): Tile[] {
  const [hx, hz] = past ? aroundOf(land) : [land.model.size[0] / 2, land.model.size[1] / 2], top = topLevel(land, past), side = LATTICE * land.step, up = Math.max(land.low - eye[1], 0, eye[1] - land.high), put = new Map<number, Tile>();
  const key = (level: number, i: number, j: number): number => ((i + 2048) * 4096 + j + 2048) * 8 + level, out = (level: number, i: number, j: number): boolean => i * side * (1 << level) >= hx || j * side * (1 << level) >= hz || (i + 1) * side * (1 << level) <= -hx || (j + 1) * side * (1 << level) <= -hz;
  const add = (level: number, i: number, j: number): void => {
    if (out(level, i, j)) return;
    const s = side * (1 << level), dx = Math.max(i * s - eye[0], 0, eye[0] - (i + 1) * s), dz = Math.max(j * s - eye[2], 0, eye[2] - (j + 1) * s), far = near * (1 << level) * 0.5;
    if (level > 0 && dx * dx + up * up + dz * dz < far * far) for (let q = 0; q < 4; q++) add(level - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    else put.set(key(level, i, j), { level, i, j });
  }, s = side * (1 << top);
  for (let j = Math.floor(-hz / s); j * s < hz; j++) for (let i = Math.floor(-hx / s); i * s < hx; i++) add(top, i, j);
  // a tile beside one two levels finer is cut in four, and so on until none is
  const work = [...put.values()];
  while (work.length) {
    const t = work.pop()!;
    if (!put.has(key(t.level, t.i, t.j))) continue;
    for (let q = 0; q < 4; q++) {
      const i = t.i + (q === 0 ? 1 : q === 1 ? -1 : 0), j = t.j + (q === 2 ? 1 : q === 3 ? -1 : 0);
      for (let l = t.level + 2; l <= top; l++) {
        const a = i >> (l - t.level), b = j >> (l - t.level), k = key(l, a, b);
        if (!put.delete(k)) continue;
        for (let c = 0; c < 4; c++) {
          const n = { level: l - 1, i: a * 2 + (c & 1), j: b * 2 + (c >> 1) };
          if (!out(n.level, n.i, n.j)) put.set(key(n.level, n.i, n.j), n), work.push(n);
        }
        // (that may not have been enough for this one)
        work.push(t);
        break;
      }
    }
  }
  return [...put.values()];
}

/** Vertices past those of the lattice: cut edges, floors, skirts. Each of a skirt knows which it hangs from and has its cover; the others have their own. */
interface More {
  at: number[];
  way: number[];
  morph: number[];
  from: number[];
}
/** What hangs at an edge of a tile against the levels it may lie beside: how much lower than this one's edge theirs runs. */
function crack(land: Land, t: Tile, own: Float32Array, over: Float32Array | null, side: number): number {
  const m = LATTICE + 1, i0 = t.i * LATTICE, j0 = t.j * LATTICE, down = side > 1, last = side & 1 ? LATTICE : 0, mine = (q: number): number => own[down ? q * m + last : last * m + q];
  let most = 0;
  if (over) for (let q = 0; q < m; q++) most = Math.max(most, mine(q) - over[down ? q * m + last : last * m + q]);
  if (t.level) {
    const n = 2 * LATTICE + 1, fine = down ? latticeOf(land, t.level - 1, 2 * (i0 + last), 2 * j0, 1, n) : latticeOf(land, t.level - 1, 2 * i0, 2 * (j0 + last), n, 1);
    for (let q = 0; q < n; q++) most = Math.max(most, (q & 1 ? (mine(q >> 1) + mine((q >> 1) + 1)) / 2 : mine(q >> 1)) - fine[q]);
  }
  return most;
}
/** The height each point of a tile has on the triangles of the next level up. */
function above(land: Land, t: Tile): Float32Array {
  const f = rimmedOf(land, { level: t.level + 1, i: t.i >> 1, j: t.j >> 1 }), m = LATTICE + 1, out = new Float32Array(m * m), a = (t.i & 1) * (LATTICE / 2) + 1, b = (t.j & 1) * (LATTICE / 2) + 1;
  for (let j = 0, k = 0; j < m; j++)
    for (let i = 0; i < m; i++, k++) {
      const q = (b + (j >> 1)) * RIMMED + a + (i >> 1);
      out[k] = i & 1 ? (j & 1 ? (f[q + 1] + f[q + RIMMED]) / 2 : (f[q] + f[q + 1]) / 2) : j & 1 ? (f[q] + f[q + RIMMED]) / 2 : f[q];
    }
  return out;
}
let whole: Uint32Array | null = null;
/** The triangles of a tile nothing cuts. */
const plain = (): Uint32Array => {
  if (!whole) {
    const m = LATTICE + 1;
    whole = new Uint32Array(LATTICE * LATTICE * 6);
    for (let j = 0, q = 0; j < LATTICE; j++) for (let i = 0; i < LATTICE; i++, q += 6) {
      const a = j * m + i;
      whole.set([a, a + m, a + 1, a + 1, a + m, a + m + 1], q);
    }
  }
  return whole.slice();
};

export const groundMesh = (land: Land, tile: Tile, o: GroundOptions = {}): Mesh => groundLaid(land, tile, o).mesh;
/** The mesh, and of each vertex past those of the lattice the one it hangs from, or -1. */
export function groundLaid(land: Land, tile: Tile, o: GroundOptions = {}): { mesh: Mesh; from: number[] } {
  const m = LATTICE + 1, M = m * m, s = stepOf(land, tile), heights = tileOf(land, tile), rim = rimmedOf(land, tile), rect = tileRect(land, tile), [x0, z0] = rect, over = tile.level < topLevel(land, o.past) ? above(land, tile) : null, [hx, hz] = o.past ? aroundOf(land) : [land.model.size[0] / 2, land.model.size[1] / 2];
  const more: More = { at: [], way: [], morph: [], from: [] }, cuts = cutsIn(land, rect), ways = new Float32Array(M * 3);
  for (let j = 0, k = 0; j < m; j++)
    for (let i = 0; i < m; i++, k++) {
      const q = (j + 1) * RIMMED + i + 1, dx = (rim[q + 1] - rim[q - 1]) / (2 * s), dz = (rim[q + RIMMED] - rim[q - RIMMED]) / (2 * s), l = Math.sqrt(dx * dx + 1 + dz * dz);
      (ways[k * 3] = -dx / l), (ways[k * 3 + 1] = 1 / l), (ways[k * 3 + 2] = -dz / l);
    }
  const outside = rect[0] < -hx || rect[1] < -hz || rect[2] > hx || rect[3] > hz, gone = (i: number, j: number): boolean => outside && (Math.abs(x0 + (i + 0.5) * s) > hx || Math.abs(z0 + (j + 0.5) * s) > hz);
  let index: Uint32Array | number[];
  const walls = new Map<string, WallSink>(), edges: number[] = [], add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, morph: number, from = -1): number => {
    more.at.push(x, y, z), more.way.push(nx, ny, nz), more.morph.push(morph), more.from.push(from);
    return M + more.morph.length - 1;
  };
  // (0 as it lies, 1 an outline goes through it, 2 not there, 3 a floor)
  let state: Uint8Array | null = null;
  if (!cuts.length && !outside) index = plain();
  else {
    const list: number[] = [], st = (state = new Uint8Array(LATTICE * LATTICE));
    for (const d of cuts) squaresOn(d.ring, x0, z0, s, st);
    for (let j = 0; j < LATTICE; j++)
      for (let i = 0; i < LATTICE; i++) {
        const q = j * LATTICE + i, a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        if (gone(i, j)) {
          st[q] = 2;
          continue;
        }
        if (st[q] === 0) {
          const by = cuts.length ? cutAt(cuts, x0 + (i + 0.5) * s, z0 + (j + 0.5) * s) : null;
          if (!by) list.push(a, c, b, b, c, d);
          else if (by.laid.work.kind === 'pit') st[q] = 2;
          else {
            const y = floorOf(by), v = [0, 1, 2, 3].map((e) => add(x0 + (i + (e & 1)) * s, y, z0 + (j + (e >> 1)) * s, 0, 1, 0, y));
            list.push(v[0], v[2], v[1], v[1], v[2], v[3]), (st[q] = 3);
            // (a side of the tile that runs over a floor hangs from the floor)
            if (i === 0) edges.push(v[0], v[2]);
            if (j === LATTICE - 1) edges.push(v[2], v[3]);
            if (i === LATTICE - 1) edges.push(v[3], v[1]);
            if (j === 0) edges.push(v[1], v[0]);
          }
          continue;
        }
        for (const t of [[a, c, b], [b, c, d]]) {
          const p = t.map((k) => [x0 + (k % m) * s, z0 + ((k / m) | 0) * s] as const), [ax, az] = p[0], ux = p[1][0] - ax, uz = p[1][1] - az, vx = p[2][0] - ax, vz = p[2][1] - az, det = ux * vz - uz * vx;
          const mix = (f: ArrayLike<number>, w: number, c: number, x: number, z: number): number => {
            const e = ((x - ax) * vz - (z - az) * vx) / det, g = ((z - az) * ux - (x - ax) * uz) / det, y = f[t[0] * w + c];
            return y + (f[t[1] * w + c] - y) * e + (f[t[2] * w + c] - y) * g;
          };
          for (const poly of splitBy(p.flatMap(([x, z]) => [x, z]), cuts)) {
            const n = poly.length / 2;
            let cx = 0, cz = 0;
            for (let e = 0; e < n; e++) (cx += poly[e * 2] / n), (cz += poly[e * 2 + 1] / n);
            const by = cutAt(cuts, cx, cz);
            if (by && by.laid.work.kind === 'pit') continue;
            const y = by ? floorOf(by) : 0, v: number[] = [];
            for (let e = 0; e < n; e++) {
              const x = poly[e * 2], z = poly[e * 2 + 1];
              if (by) v.push(add(x, y, z, 0, 1, 0, y));
              else {
                const corner = p.findIndex((r) => r[0] === x && r[1] === z);
                v.push(corner >= 0 ? t[corner] : add(x, mix(heights, 1, 0, x, z), z, mix(ways, 3, 0, x, z), mix(ways, 3, 1, x, z), mix(ways, 3, 2, x, z), over ? mix(over, 1, 0, x, z) : 0));
              }
            }
            for (let e = 1; e + 1 < n; e++) list.push(v[0], v[e], v[e + 1]);
            for (let e = 0; e < n; e++) {
              const f = (e + 1) % n, px = poly[e * 2], pz = poly[e * 2 + 1], qx = poly[f * 2], qz = poly[f * 2 + 1];
              if (onEdge(px, qx, rect[0]) || onEdge(px, qx, rect[2]) || onEdge(pz, qz, rect[1]) || onEdge(pz, qz, rect[3])) edges.push(v[e], v[f]);
              if (by) wall(by, y, px, pz, qx, qz, (x, z) => [mix(heights, 1, 0, x, z), over ? mix(over, 1, 0, x, z) : 0]);
            }
          }
        }
      }
    index = list;
  }
  /** The upright face along an edge of a floor, where what lies past it is higher or lower. The pieces go round to the left, so the way out of one is to the right. */
  function wall(by: Done, y: number, px: number, pz: number, qx: number, qz: number, ground: (x: number, z: number) => [number, number]): void {
    const l = Math.sqrt((qx - px) * (qx - px) + (qz - pz) * (qz - pz));
    if (l < 1e-6) return;
    const nx = -(qz - pz) / l, nz = (qx - px) / l, past = cutAt(cuts, (px + qx) / 2 + nx * 1e-4, (pz + qz) / 2 + nz * 1e-4);
    if (past === by || past?.laid.work.kind === 'pit') return;
    const there = past ? floorOf(past) : 0, other = (x: number, z: number): [number, number] => (past ? [there, there] : ground(x, z));
    // (of two floors side by side the higher one has the wall)
    if (past && there >= y) return;
    const name = (by.laid.work as { wall: string }).wall;
    if (!walls.has(name)) walls.set(name, new WallSink());
    walls.get(name)!.face(by.ring, px, pz, qx, qz, nx, nz, y, other(px, pz), other(qx, qz));
  }
  // the skirt: along each side of the tile, from the points that ground ends on
  const hang: number[] = [], tris: number[] = [];
  if (o.skirt !== 0) {
    const drop = (k: number, by: number): number => {
      const e = k * 3 - M * 3, [x, y, z, nx, ny, nz, morph] = k < M ? [x0 + (k % m) * s, heights[k], z0 + ((k / m) | 0) * s, ways[k * 3], ways[k * 3 + 1], ways[k * 3 + 2], over ? over[k] : 0] : [more.at[e], more.at[e + 1], more.at[e + 2], more.way[e], more.way[e + 1], more.way[e + 2], more.morph[k - M]];
      return add(x, y - by, z, nx, ny, nz, morph - by, k);
    }, by = [0, 1, 2, 3].map((side) => o.skirt ?? 0.1 + 1.05 * crack(land, tile, heights, over, side)), of = [z0, z0 + LATTICE * s, x0, x0 + LATTICE * s];
    for (let side = 0; side < 4; side++) {
      const down = side > 1, last = side & 1 ? LATTICE : 0, flip = side === 1 || side === 2, at = (q: number): number => (down ? q * m + last : last * m + q);
      let was = -1;
      for (let q = 0; q < LATTICE; q++) {
        const i = down ? Math.min(last, LATTICE - 1) : q, j = down ? q : Math.min(last, LATTICE - 1);
        if (state && state[j * LATTICE + i] !== 0) {
          was = -1;
          continue;
        }
        if (was < 0) was = drop(at(q), by[side]);
        const a = at(q), b = at(q + 1), c = was, d = (was = drop(b, by[side]));
        flip ? tris.push(a, c, b, b, c, d) : tris.push(a, b, c, b, d, c);
      }
      // (and where an outline comes to the side, from what is left there)
      for (let e = 0; e < edges.length; e += 2) {
        const a = edges[e], b = edges[e + 1], value = (k: number): number => (k < M ? (down ? x0 + (k % m) * s : z0 + ((k / m) | 0) * s) : more.at[(k - M) * 3 + (down ? 0 : 2)]);
        if (Math.abs(value(a) - of[side]) > 1e-6 || Math.abs(value(b) - of[side]) > 1e-6) continue;
        const c = drop(a, by[side]);
        hang.push(a, c, b, b, c, drop(b, by[side]));
      }
    }
  }
  const E = more.morph.length, total = M + E, position = new Float32Array(total * 3), normal = new Float32Array(total * 3), uv = new Float32Array(total * 2), morph = new Float32Array(total);
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k++) (position[k * 3] = x0 + i * s), (position[k * 3 + 1] = heights[k]), (position[k * 3 + 2] = z0 + j * s);
  // (those on a cut edge are means of three)
  for (let k = 0; k < more.way.length; k += 3) {
    const l = Math.sqrt(more.way[k] * more.way[k] + more.way[k + 1] * more.way[k + 1] + more.way[k + 2] * more.way[k + 2]);
    for (let c = 0; c < 3; c++) more.way[k + c] /= l;
  }
  position.set(more.at, M * 3), normal.set(ways), normal.set(more.way, M * 3), morph.set(over ?? heights);
  if (over) morph.set(more.morph, M);
  else for (let k = M; k < total; k++) morph[k] = position[k * 3 + 1];
  for (let k = 0; k < total; k++) (uv[k * 2] = position[k * 3]), (uv[k * 2 + 1] = position[k * 3 + 2]);
  const all = new Uint32Array(index.length + tris.length + hang.length);
  all.set(index), all.set(tris, index.length), all.set(hang, index.length + tris.length);
  const { share, palette } = shares(land, position, more.from, s, tile.level === 0, builtIn(land, rect), o.now), b: Buffers = { position, normal, color: lit(land, position), uv, index: all, share, morph };
  if (o.crown) {
    b.crown = new Uint8Array(total * 2);
    for (let k = 0; k < total; k++) {
      const [shut, high] = o.crown(position[k * 3], position[k * 3 + 2]);
      (b.crown[k * 2] = Math.min(255, Math.max(0, Math.round(shut * 255)))), (b.crown[k * 2 + 1] = Math.min(255, Math.max(0, Math.round((high / 40) * 255))));
    }
  }
  const name = `${tile.level}/${tile.i}/${tile.j}`, groups: Group[] = [{ name: `ground/${name}`, layer: 'ground', palette, parts: { ground: b } }], paints: Record<string, Paint> = { ground: { color: palette.length ? surfaceInfo(palette[0]).color : '#808080', kind: 'ground' } };
  let triangles = all.length / 3;
  if (walls.size) {
    const parts: Record<string, Buffers> = {};
    for (const [id, w] of walls) (parts[id] = w.buffers()), (paints[id] = { color: surfaceInfo(id).color, varies: surfaceInfo(id).varies, kind: 'matte', surface: id }), (triangles += parts[id].index!.length / 3);
    groups.push({ name: `walls/${name}`, layer: 'ground', parts });
  }
  return { mesh: { groups, paints, triangles, lod: tile.level }, from: more.from };
}
const onEdge = (a: number, b: number, side: number): boolean => Math.abs(a - side) < 1e-6 && Math.abs(b - side) < 1e-6;

/** How much light the country round a place lets come to it, as a tint: the foot of a gorge is darker than a down. */
function lit(land: Land, position: Float32Array): Float32Array {
  const out = new Float32Array(position.length);
  for (let k = 0; k < out.length; k += 3) {
    const { nx, nz, cell, open, model } = landAt(land, position[k], position[k + 2]);
    const u = Math.min(nx - 1.001, Math.max(0, (position[k] + model.size[0] / 2) / cell)), v = Math.min(nz - 1.001, Math.max(0, (position[k + 2] + model.size[1] / 2) / cell)), i = Math.floor(u), j = Math.floor(v), q = j * nx + i, a = u - i, b = v - j;
    const sky = (open[q] * (1 - a) + open[q + 1] * a) * (1 - b) + (open[q + nx] * (1 - a) + open[q + nx + 1] * a) * b;
    out[k] = out[k + 1] = out[k + 2] = 0.55 + (0.45 * sky) / 255;
  }
  return out;
}
/** Surfaces a place has at the most (`Cover`). */
const MOST = 4;
/** Surfaces that were laid somewhere in a box. */
function builtIn(land: Land, box: Rect): Set<number> {
  const out = new Set<number>();
  for (const { work: w, box: b } of land.laid) {
    const id = w.kind === 'way' || w.kind === 'lay' ? w.surface : w.kind === 'channel' ? (w.surface ?? 'mud') : '';
    if (id && meets(b, box)) out.add(SURFACE_AT[id]);
  }
  return out;
}
/**
 * What lies at every vertex, as shares of eight surfaces: of what was `built` there, however little of the tile it is (a yard is not to be pasture from
 * afar), and those that matter most. The last vertices hang from others (`from`, -1 for none) and have what those have. `exact`: they lie on the ground as it is, and not pressed down round a brook.
 */
function shares(land: Land, position: Float32Array, from: readonly number[], wide: number, exact: boolean, built: ReadonlySet<number>, now?: Now): { share: Uint8Array; palette: string[] } {
  const n = position.length / 3, M = n - from.length, weight = new Float64Array(SURFACE_IDS.length), o: { wide: number; now?: Now; y?: number } = { wide, now, y: undefined };
  // (four to a place at the most, and none of what is asked for is held on to: thousands of small lists would be more work to clear away than to make)
  const ids = new Uint8Array(n * MOST), much = new Float32Array(n * MOST);
  for (let k = 0; k < n; k++) {
    const x = position[k * 3], z = position[k * 3 + 2], at = k * MOST, hangs = k < M ? -1 : from[k - M];
    if (hangs >= 0) {
      ids.copyWithin(at, hangs * MOST, (hangs + 1) * MOST), much.copyWithin(at, hangs * MOST, (hangs + 1) * MOST);
      continue;
    }
    if (exact) o.y = position[k * 3 + 1];
    const c = coverAt(landAt(land, x, z), x, z, o);
    // (by the square, so that a path across a field counts for more than a trace of everything everywhere)
    for (let q = 0; q < c.ids.length; q++) (ids[at + q] = c.ids[q]), (much[at + q] = c.shares[q]), (weight[c.ids[q]] += c.shares[q] * c.shares[q]);
  }
  const heavy = (a: readonly [number, number], b: readonly [number, number]): number => b[1] - a[1] || a[0] - b[0], there = Array.from(weight, (w, id) => [id, w] as const).filter(([, w]) => w > 0).sort(heavy), first = there.filter(([id]) => built.has(id)).slice(0, 6), top = [...first, ...there.filter((v) => !first.includes(v)).slice(0, 8 - first.length)].sort(heavy), slot = new Int8Array(SURFACE_IDS.length).fill(-1), share = new Uint8Array(n * 8), part = new Float64Array(8);
  top.forEach(([id], q) => (slot[id] = q));
  for (let k = 0; k < n; k++) {
    let all = 0, big = 0, left = 255;
    part.fill(0);
    for (let q = k * MOST; q < (k + 1) * MOST; q++) if (much[q] > 0 && slot[ids[q]] >= 0) (part[slot[ids[q]]] += much[q]), (all += much[q]);
    for (let q = 0; q < 8; q++) {
      const b = all > 0 ? Math.min(left, Math.round((part[q] / all) * 255)) : 0;
      (share[k * 8 + q] = b), (left -= b);
      if (part[q] > part[big]) big = q;
    }
    share[k * 8 + big] += left;
  }
  return { share, palette: top.map(([id]) => SURFACE_IDS[id]) };
}

/** Upright faces of one surface. */
class WallSink {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private morph: number[] = [];
  private index: number[] = [];
  /** Between a floor at `y` and what lies past its edge from p to q (its height there, and at the next level up), seen from the lower side. */
  face(ring: Float64Array, px: number, pz: number, qx: number, qz: number, nx: number, nz: number, y: number, p: [number, number], q: [number, number]): void {
    const dp = p[0] - y, dq = q[0] - y;
    if (Math.abs(dp) < 1e-3 && Math.abs(dq) < 1e-3) return;
    if (dp * dq < -1e-9) {
      // the ground goes through the floor's height here: two faces, each its own way
      const t = dp / (dp - dq), mx = px + (qx - px) * t, mz = pz + (qz - pz) * t, mid: [number, number] = [y, p[1] + (q[1] - p[1]) * t];
      this.face(ring, px, pz, mx, mz, nx, nz, y, p, mid), this.face(ring, mx, mz, qx, qz, nx, nz, y, mid, q);
      return;
    }
    const holds = dp + dq < 0, way = holds ? 1 : -1, first = this.position.length / 3, SINK = 0.25;
    for (const [x, z, h] of [[px, pz, p], [qx, qz, q]] as const) {
      const u = alongRing(ring, x, z), top = holds ? y : h[0], foot = (holds ? h[0] : y) - SINK, topM = holds ? y : h[1], footM = (holds ? h[1] : y) - SINK;
      this.position.push(x, top, z, x, foot, z), this.uv.push(u, top, u, foot), this.morph.push(topM, footM);
      for (let e = 0; e < 2; e++) this.normal.push(nx * way, 0, nz * way);
    }
    // (p to q with the way out to the right)
    holds ? this.index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3) : this.index.push(first, first + 2, first + 1, first + 2, first + 3, first + 1);
  }
  buffers(): Buffers {
    return { position: Float32Array.from(this.position), normal: Float32Array.from(this.normal), color: new Float32Array(this.position.length).fill(1), uv: Float32Array.from(this.uv), morph: Float32Array.from(this.morph), index: Uint32Array.from(this.index) };
  }
}
/** Metres along a ring from its first point to a place on it. */
function alongRing(r: Float64Array, x: number, z: number): number {
  let best = Infinity, gone = 0, at = 0;
  for (let n = r.length, i = 0; i < n; i += 2) {
    const ax = r[i], az = r[i + 1], dx = r[(i + 2) % n] - ax, dz = r[(i + 3) % n] - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2), t = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
    if (d < best - 1e-9) (best = d), (at = gone + l * t);
    gone += l;
  }
  return at;
}
