// Fewer triangles for the same shape: the edge whose loss moves the skin least is drawn together to a point, again and
// again. What is flat goes first and edges stay; the skin stays shut and simple, for an edge is only taken whose two ends
// have two neighbours in common and no more.
import { solve, type Skin } from './skin';

/** `light` says how much a place counts beside others: what nobody sees can go first. */
export function thinned(s: Skin, most: number, light?: (x: number, y: number, z: number) => number): Skin {
  const at = s.at.slice(), tri = s.tri.slice(), V = at.length / 3, T = tri.length / 3, head = new Int32Array(V).fill(-1), tail = new Int32Array(V), next = new Int32Array(T * 3).fill(-1), Q = new Float64Array(V * 10), dead = new Uint8Array(T), stamp = new Int32Array(V), gone = new Uint8Array(V);
  let left = T;
  for (let c = 0; c < T * 3; c++) {
    const v = tri[c];
    head[v] < 0 ? (head[v] = c) : (next[tail[v]] = c);
    tail[v] = c;
  }
  for (let t = 0; t < T; t++) {
    const a = tri[t * 3] * 3, b = tri[t * 3 + 1] * 3, c = tri[t * 3 + 2] * 3, ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-14) continue;
    (x /= l), (y /= l), (z /= l);
    const w = l * (light ? light(at[a], at[a + 1], at[a + 2]) : 1), d = -(x * at[a] + y * at[a + 1] + z * at[a + 2]);
    for (const v of [a, b, c]) {
      const q = (v / 3) * 10;
      (Q[q] += w * x * x), (Q[q + 1] += w * x * y), (Q[q + 2] += w * x * z), (Q[q + 3] += w * y * y), (Q[q + 4] += w * y * z), (Q[q + 5] += w * z * z), (Q[q + 6] += w * x * d), (Q[q + 7] += w * y * d), (Q[q + 8] += w * z * d), (Q[q + 9] += w * d * d);
    }
  }
  // a heap of edges by what each would cost; one whose ends have changed since is passed over
  let size = 0, room = T * 3 + 1024, cost = new Float64Array(room), ea = new Int32Array(room), eb = new Int32Array(room), sa = new Int32Array(room), sb = new Int32Array(room);
  const more = (): void => {
    room *= 2;
    const n = new Float64Array(room), i4 = (o: Int32Array): Int32Array<ArrayBuffer> => { const q = new Int32Array(room); return q.set(o), q; };
    n.set(cost), (cost = n), (ea = i4(ea)), (eb = i4(eb)), (sa = i4(sa)), (sb = i4(sb));
  };
  const P = new Float64Array(3), q = new Float64Array(10);
  const price = (a: number, b: number): number => {
    for (let k = 0; k < 10; k++) q[k] = Q[a * 10 + k] + Q[b * 10 + k];
    const mx = (at[a * 3] + at[b * 3]) / 2, my = (at[a * 3 + 1] + at[b * 3 + 1]) / 2, mz = (at[a * 3 + 2] + at[b * 3 + 2]) / 2, dx = at[a * 3] - at[b * 3], dy = at[a * 3 + 1] - at[b * 3 + 1], dz = at[a * 3 + 2] - at[b * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
    // (the point of least cost, held a little to the middle of the edge: on a flat place any point costs nothing)
    const s = (q[0] + q[3] + q[5]) * 0.003 + 1e-15;
    solve(q[0] + s, q[1], q[2], q[3] + s, q[4], q[5] + s, -q[6] - q[0] * mx - q[1] * my - q[2] * mz, -q[7] - q[1] * mx - q[3] * my - q[4] * mz, -q[8] - q[2] * mx - q[4] * my - q[5] * mz, P);
    const far = P[0] * P[0] + P[1] * P[1] + P[2] * P[2];
    if (!(far < l2 * 2.25)) P[0] = P[1] = P[2] = 0;
    const x = (P[0] += mx), y = (P[1] += my), z = (P[2] += mz);
    return Math.max(0, q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + q[3] * y * y + 2 * q[4] * y * z + q[5] * z * z + 2 * (q[6] * x + q[7] * y + q[8] * z) + q[9]) + l2 * s * 0.02;
  };
  const push = (a: number, b: number): void => {
    if (size === room) more();
    const c = price(a, b), A = stamp[a], B = stamp[b];
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (cost[p] <= c) break;
      (cost[i] = cost[p]), (ea[i] = ea[p]), (eb[i] = eb[p]), (sa[i] = sa[p]), (sb[i] = sb[p]), (i = p);
    }
    (cost[i] = c), (ea[i] = a), (eb[i] = b), (sa[i] = A), (sb[i] = B);
  };
  const pop = (): void => {
    size--;
    const c = cost[size], a = ea[size], b = eb[size], A = sa[size], B = sb[size];
    let i = 0;
    for (;;) {
      let k = i * 2 + 1;
      if (k >= size) break;
      if (k + 1 < size && cost[k + 1] < cost[k]) k++;
      if (cost[k] >= c) break;
      (cost[i] = cost[k]), (ea[i] = ea[k]), (eb[i] = eb[k]), (sa[i] = sa[k]), (sb[i] = sb[k]), (i = k);
    }
    (cost[i] = c), (ea[i] = a), (eb[i] = b), (sa[i] = A), (sb[i] = B);
  };
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const a = tri[t * 3 + k], b = tri[t * 3 + ((k + 1) % 3)];
    if (a < b) push(a, b);
  }
  const mark = new Int32Array(V).fill(-1), ring: number[] = [];
  let turn = 0;
  // whether a triangle would turn over, or be drawn out to a line, if its corner `v` went to P
  const spoils = (v: number, other: number): boolean => {
    for (let c = head[v]; c >= 0; c = next[c]) {
      const t = (c / 3) | 0;
      if (dead[t]) continue;
      const i = tri[t * 3 + ((c + 1) % 3)] * 3, j = tri[t * 3 + ((c + 2) % 3)] * 3, o = v * 3;
      if (i / 3 === other || j / 3 === other) continue;
      const ex = at[j] - at[i], ey = at[j + 1] - at[i + 1], ez = at[j + 2] - at[i + 2], ax = at[o] - at[i], ay = at[o + 1] - at[i + 1], az = at[o + 2] - at[i + 2], bx = P[0] - at[i], by = P[1] - at[i + 1], bz = P[2] - at[i + 2];
      const nx = ey * az - ez * ay, ny = ez * ax - ex * az, nz = ex * ay - ey * ax, mx = ey * bz - ez * by, my = ez * bx - ex * bz, mz = ex * by - ey * bx, m2 = mx * mx + my * my + mz * mz, n2 = nx * nx + ny * ny + nz * nz;
      const dot = nx * mx + ny * my + nz * mz, e2 = ex * ex + ey * ey + ez * ez, b2 = bx * bx + by * by + bz * bz;
      if (m2 < 1e-6 * e2 * (e2 + b2) || (n2 > 1e-6 * e2 * e2 && dot * Math.abs(dot) < 0.06 * n2 * m2)) return true;
    }
    return false;
  };
  while (left > most && size) {
    const a = ea[0], b = eb[0], fresh = !gone[a] && !gone[b] && sa[0] === stamp[a] && sb[0] === stamp[b];
    pop();
    if (!fresh) continue;
    turn++;
    let both = 0;
    for (let c = head[a]; c >= 0; c = next[c]) if (!dead[(c / 3) | 0]) for (const v of [tri[((c / 3) | 0) * 3 + ((c + 1) % 3)], tri[((c / 3) | 0) * 3 + ((c + 2) % 3)]]) mark[v] = turn;
    for (let c = head[b]; c >= 0; c = next[c]) if (!dead[(c / 3) | 0]) {
      // (each neighbour of b is met once as the next corner of a triangle round it)
      const v = tri[((c / 3) | 0) * 3 + ((c + 1) % 3)];
      if (mark[v] === turn) both++;
    }
    if (both !== 2 || left <= 4) continue;
    price(a, b);
    if (spoils(a, b) || spoils(b, a)) continue;
    for (let c = head[b]; c >= 0; c = next[c]) {
      const t = (c / 3) | 0;
      if (dead[t]) continue;
      if (tri[t * 3] === a || tri[t * 3 + 1] === a || tri[t * 3 + 2] === a) (dead[t] = 1), left--;
      else tri[c] = a;
    }
    (next[tail[a]] = head[b]), (tail[a] = tail[b]), (gone[b] = 1), stamp[a]++;
    (at[a * 3] = P[0]), (at[a * 3 + 1] = P[1]), (at[a * 3 + 2] = P[2]);
    for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    // the corners of the dead are let go of, and the edges round what is left are priced anew
    let last = -1;
    ring.length = 0;
    for (let c = head[a]; c >= 0; c = next[c]) {
      const t = (c / 3) | 0;
      if (dead[t]) continue;
      last < 0 ? (head[a] = c) : (next[last] = c);
      (last = c), ring.push(tri[t * 3 + ((c + 1) % 3)]);
    }
    (next[last] = -1), (tail[a] = last);
    for (const v of ring) push(a, v);
  }
  const to = new Int32Array(V).fill(-1), out: number[] = [], keep = new Uint32Array(left * 3);
  let w = 0;
  for (let t = 0; t < T; t++) if (!dead[t]) for (let k = 0; k < 3; k++) {
    const v = tri[t * 3 + k];
    if (to[v] < 0) (to[v] = out.length / 3), out.push(at[v * 3], at[v * 3 + 1], at[v * 3 + 2]);
    keep[w++] = to[v];
  }
  return { at: Float64Array.from(out), tri: keep };
}
