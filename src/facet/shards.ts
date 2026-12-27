// A cloth of small triangles that goes on over all its sides without a seam. A mesh cannot have as many triangles as a painter lays side by side, but it need not: a renderer lays this over what is one flat
// piece to it, as large as triangles are to be seen there. Each of them has a tone of its own, which grows from one of its sides to the other; and told apart from that, so that one may take less of it, paint: short dabs as of a dry brush on canvas, and here and there a crease along an edge.
import type { V2 } from '../geom';
import { cos, sin, smooth, TAU } from '../maths';
import { hash, hash2, roll2 } from '../rng';

/** Points along a side of it, as they would stand in rows; a triangle's edge is about 1.2 of the ways between two of them. */
export const CLOTH = 20;
/** What tells a pixel that the place its triangle goes by is itself; one more is the next pixel. In whole pixels, so that all of a triangle are told the very same place. */
export const HERE = 128;
/** By how much paint may make it lighter or darker than it is without. */
export const PAINT = 0.25;
export interface ShardCloth {
  /** Pixels along a side. */
  side: number;
  /**
   * Four a pixel, row by row. How light it is on the screen beside what lies there (128: as light); how much lighter or darker the paint makes that (128: not at all, 0 and 255: by `PAINT`); and, along and
   * across, how many pixels it is from this one (`HERE`: none) to the one whose light and colour all of its triangle has: somewhere about its middle, but not just there, so that where two surfaces meet some triangles are of the one and some of the other.
   */
  data: Uint8Array;
}
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
const told = (off: number): number => Math.max(0, Math.min(255, HERE + off));

interface Shard { at: [V2, V2, V2]; mid: V2 }
/** The net: points strewn loosely, some left out, so that triangles are of many sizes; and of all triangles between them those round which no other point lies (Delaunay's). */
function netOf(seed: number): Shard[] {
  const N = CLOTH, points: V2[] = [], cell: number[][] = Array.from({ length: N * N }, () => []);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (roll2(seed, i, j) < 0.13) continue;
    cell[j * N + i].push(points.length), points.push([i + 0.5 + (roll2(seed + 1, i, j) - 0.5) * 0.92, j + 0.5 + (roll2(seed + 2, i, j) - 0.5) * 0.92]);
  }
  const out: Shard[] = [], R = 3;
  points.forEach((p, a) => {
    // (what lies round it, over the seam as well)
    const near: { at: V2; k: number }[] = [], ci = Math.floor(p[0]), cj = Math.floor(p[1]);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) for (const k of cell[(((j % N) + N) % N) * N + (((i % N) + N) % N)]) if (k !== a) near.push({ at: [points[k][0] + Math.floor(i / N) * N, points[k][1] + Math.floor(j / N) * N], k });
    for (let q = 0; q < near.length; q++) for (let r = 0; r < near.length; r++) {
      const b = near[q], c = near[r];
      // (each is found from three sides, and is that of its first point)
      if (b.k < a || c.k < a || q === r) continue;
      const bx = b.at[0] - p[0], by = b.at[1] - p[1], cx = c.at[0] - p[0], cy = c.at[1] - p[1], d = 2 * (bx * cy - by * cx);
      if (d <= 1e-9) continue;
      const bb = bx * bx + by * by, cc = cx * cx + cy * cy, ux = (cy * bb - by * cc) / d, uy = (bx * cc - cx * bb) / d, rr = ux * ux + uy * uy;
      if (rr > 4) continue;
      if (near.some((o, e) => { if (e === q || e === r) return false; const x = o.at[0] - p[0] - ux, y = o.at[1] - p[1] - uy; return x * x + y * y < rr; })) continue;
      out.push({ at: [p, b.at, c.at], mid: [p[0] + (bx + cx) / 3, p[1] + (by + cy) / 3] });
    }
  });
  return out;
}
/** Uneven numbers from 0 to 1 that go into one another, one to a way of 1. */
function soft(seed: number, x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const a = roll2(seed, i, j), b = roll2(seed, i + 1, j), c = roll2(seed, i, j + 1), d = roll2(seed, i + 1, j + 1);
  return a + (b - a) * s + (c - a + (a - b - c + d) * s) * t;
}

/** The same cloth every time. `side`: how many pixels it has along a side; with more than some 1200 a middle can lie farther off than a byte tells. */
export function shardCloth(side: number): ShardCloth {
  const seed = hash(0, 'facet cloth'), tones = hash(seed, 'tones'), brush = hash(seed, 'brush'), creases = hash(seed, 'creases'), data = new Uint8Array(side * side * 4), k = side / CLOTH;
  netOf(seed).forEach(({ at: [a, b, c], mid }, n) => {
    const h = hash2(tones, n, 0), light = (roll2(tones, n, 1) + roll2(tones, n, 2) - 1) * 0.62 + (roll2(tones, n, 3) - 0.5) * 0.76, turn = ((h >>> 8) & 255) * (TAU / 256), gx = cos(turn), gy = sin(turn);
    const go = ((h >>> 16) & 255) * (TAU / 256), sx = cos(go), sy = sin(go), grows = 0.5 + (h >>> 24) / 510, own = hash2(brush, n, 0), on: V2 = [Math.floor((mid[0] + (roll2(tones, n, 4) - 0.5) * 0.9) * k), Math.floor((mid[1] + (roll2(tones, n, 5) - 0.5) * 0.9) * k)];
    // each of its edges: along which way one is inside, and what crease there is, light or dark, or none
    const edges = ([[a, b], [b, c], [c, a]] as const).map(([p, q]) => {
      const x = q[0] - p[0], y = q[1] - p[1], l = Math.sqrt(x * x + y * y), who = roll2(creases, Math.round(((((p[0] + q[0]) % (2 * CLOTH)) + 2 * CLOTH) % (2 * CLOTH)) * 500), Math.round(((((p[1] + q[1]) % (2 * CLOTH)) + 2 * CLOTH) % (2 * CLOTH)) * 500));
      return { x: -y / l, y: x / l, off: (y * p[0] - x * p[1]) / l, crease: who < 0.35 ? 0.05 + 0.14 * who : who > 0.6 ? -0.075 : 0 };
    });
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]) * k), x1 = Math.ceil(Math.max(a[0], b[0], c[0]) * k), y0 = Math.floor(Math.min(a[1], b[1], c[1]) * k), y1 = Math.ceil(Math.max(a[1], b[1], c[1]) * k);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i + 0.5) / k, y = (j + 0.5) / k;
      let crease = 0, inside = true;
      for (const e of edges) {
        const d = e.x * x + e.y * y + e.off;
        if (d < 0) { inside = false; break; }
        crease += e.crease * (1 - smooth(0.012, 0.055, d));
      }
      if (!inside) continue;
      const dx = x - mid[0], dy = y - mid[1], along = dx * sx + dy * sy, beside = dy * sx - dx * sy;
      // (threads one way and the other, none longer than a fifth of the triangle, and more of them where the paint is dry)
      const weave = (soft(own, along * 8 + 40, beside * 19 + 40) - 0.5) * 0.62 + (soft(own + 1, along * 17 + 40, beside * 7 + 40) - 0.5) * 0.48, dry = 0.35 + 1.3 * soft(own + 2, x * 2.7 + 40, y * 2.7 + 40);
      const o = ((((j % side) + side) % side) * side + (((i % side) + side) % side)) * 4;
      (data[o] = byte(0.5 * (1 + 0.24 * light + 0.13 * grows * (dx * gx + dy * gy)) + 0.001)), (data[o + 1] = byte(0.5 + (0.21 * weave * dry + crease * (0.55 + 0.45 * dry)) / (2 * PAINT) + 0.001));
      (data[o + 2] = told(on[0] - i)), (data[o + 3] = told(on[1] - j));
    }
  });
  return { side, data };
}
