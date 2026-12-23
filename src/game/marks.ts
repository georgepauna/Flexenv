// What in a land is worth a name, found by rule: each kind of mark from what makes one. They are found in the land as it was
// before anything was built, once, so a mark keeps its name whatever a game lays on the land; only the bridges, the heights
// of the ground and the place one begins go by what is there now.
import { inside, type V2 } from '../geom';
import { groundAt, waterAt } from '../land';
import { blur, linear } from '../land/raster';
import type { Land, River } from '../land/types';
import type { Layer } from '../model';
import { clamp, cos, len, lerp, sin, smooth, TAU } from '../maths';
import { isKept } from '../fields';
import { plantOf, speciesOf } from '../flora';
import { ROCKS, rockOf } from '../rocks';
import { thingsNear, treesOver } from '../scatter';
import { groveAt, heightLeaves, lieOf, shutAt } from '../scatter/lie';
import { nearAny } from '../scatter/works';
import { STEP } from './bodies';
import { goingOf } from './going';
import { legsOf, reach, slopeAt, type Reached } from './reach';
import type { Mark } from './types';
import { BUILT, DAMP, distances, parts, pointAt, spotOf, wildGoing, type Going } from './wild';

type Found = Omit<Mark, 'at' | 'id'> & { at: V2; id?: string; /** Its height, where that is not the ground's. */ y?: number };
const unit = (x: number, z: number): V2 => {
  const l = len(x, z);
  return l > 1e-9 ? [x / l, z / l] : [0, 1];
};
/** Those of a list that no better one lies near, the best first. */
function apart<T extends { at: V2 }>(list: readonly T[], worth: (t: T) => number, by: (t: T) => number, most: number): T[] {
  const out: T[] = [];
  for (const { t } of list.map((t) => ({ t, w: worth(t) })).sort((a, b) => b.w - a.w || a.t.at[0] - b.t.at[0] || a.t.at[1] - b.t.at[1])) {
    if (out.length >= most) break;
    if (out.every((q) => len(q.at[0] - t.at[0], q.at[1] - t.at[1]) >= by(t))) out.push(t);
  }
  return out;
}

// ---- tops, and the ways between them ----
/** The land on a raster of some 256 points a side, with the water standing in it: what is seen from afar. */
interface Coarse {
  nx: number;
  nz: number;
  cell: number;
  h: Float32Array;
  /** 1 where there is a sea or a lake. */
  wet: Uint8Array;
  g: Going;
}
/** The same as `Going`, a quarter or less of its points: water is not lost between two, so a river is still in the way. */
function fewer(g: Going, c: Coarse): Going {
  const by = Math.round(c.cell / g.cell);
  if (by < 2) return g;
  const deep = new Float32Array(c.nx * c.nz);
  for (let j = 0, k = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++, k++) {
    const q = Math.min(c.nz - 1, Math.floor(j / by)) * c.nx + Math.min(c.nx - 1, Math.floor(i / by));
    if (g.deep[k] > deep[q]) deep[q] = g.deep[k];
  }
  return { ...g, nx: c.nx, nz: c.nz, cell: c.cell, high: c.h, deep };
}
function coarseOf(land: Land, g: Going): Coarse {
  const by = Math.max(1, Math.round((Math.max(g.nx, g.nz) - 1) / 256)), nx = Math.floor((g.nx - 1) / by) + 1, nz = Math.floor((g.nz - 1) / by) + 1, h = new Float32Array(nx * nz), wet = new Uint8Array(nx * nz);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const q = j * by * g.nx + i * by;
    (h[k] = g.high[q] + (g.wide[q] ? 0 : g.deep[q])), (wet[k] = land.body[q] && g.deep[q] > DAMP ? 1 : 0);
  }
  return { nx, nz, cell: g.cell * by, h, wet, g };
}
const spot = (c: Coarse, k: number): V2 => [c.g.x0 + (k % c.nx) * c.cell, c.g.z0 + ((k / c.nx) | 0) * c.cell];
/**
 * Summits by how far one must come down from them to go up to anything higher, and passes, which are the places where one does:
 * the raster is let rise out of the water point by point from the highest, and wherever two pieces of land meet the lower
 * summit has found its height and the two have found their pass.
 */
function tops(c: Coarse, land: Land): { summits: Found[]; passes: Found[] } {
  const { nx, nz, h, cell } = c, N = nx * nz, low = Math.max(land.low, land.model.waters.sea ? 0 : -Infinity), relief = Math.max(1, land.high - low), least = Math.max(5, relief * 0.07), keys = new Float64Array(N);
  for (let k = 0; k < N; k++) keys[k] = Math.floor(((h[k] - land.low + 200) / (relief + 400)) * 4e6) * N + (N - 1 - k);
  keys.sort();
  const up = new Int32Array(N).fill(-1), peak = new Int32Array(N), root = (k: number): number => {
    while (up[k] !== k) k = up[k] = up[up[k]];
    return k;
  }, found: { k: number; high: number }[] = [], saddles: { k: number; a: number; b: number; high: number }[] = [], rim = (k: number): boolean => k % nx < 3 || k % nx > nx - 4 || k < 3 * nx || k >= N - 3 * nx;
  for (let q = N - 1; q >= 0; q--) {
    const k = N - 1 - (keys[q] % N), i = k % nx, j = (k - i) / nx;
    (up[k] = k), (peak[k] = k);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const e = i + a, f = j + b, n = f * nx + e;
      if ((!a && !b) || e < 0 || f < 0 || e >= nx || f >= nz || up[n] < 0) continue;
      let r = root(n), s = root(k);
      if (r === s) continue;
      if (h[peak[r]] < h[peak[s]] || (h[peak[r]] === h[peak[s]] && peak[r] > peak[s])) {
        const t = r;
        (r = s), (s = t);
      }
      const p = peak[s], over = h[p] - h[k];
      if (over >= least) found.push({ k: p, high: over }), saddles.push({ k, a: peak[r], b: p, high: over });
      up[s] = r;
    }
    if (q === 0) found.push({ k: peak[root(k)], high: h[peak[root(k)]] - low });
  }
  const summits: Found[] = found.filter((f) => !rim(f.k) && f.high >= least && !c.g.deep[pointAt(c.g, ...spot(c, f.k))]).map((f) => ({ kind: 'summit', at: spot(c, f.k), size: f.high }));
  // (a pass is worth the name where it goes between two that stand well over it, on dry ground, and not at the edge of what is known)
  const passes: Found[] = saddles.filter((s) => !rim(s.k) && !rim(s.a) && !rim(s.b) && Math.min(s.high, h[s.a] - h[s.k]) >= least * 1.4 && !c.g.deep[pointAt(c.g, ...spot(c, s.k))]).map((s) => {
    const [x, z] = spot(c, s.k), [ax, az] = spot(c, s.a), [bx, bz] = spot(c, s.b), i = s.k % nx, j = (s.k - i) / nx;
    // through it lies the way that falls to both sides
    let most = -Infinity, way: V2 = unit(-(bz - az), bx - ax);
    for (let q = 0; q < 8; q++) {
      const a = (q * TAU) / 16, dx = cos(a), dz = sin(a), r = clamp(Math.round(40 / cell), 2, 6), at = (m: number): number => h[clamp(Math.round(j + dz * m), 0, nz - 1) * nx + clamp(Math.round(i + dx * m), 0, nx - 1)], down = Math.min(h[s.k] - at(r), h[s.k] - at(-r));
      if (down > most) (most = down), (way = [dx, dz]);
    }
    return { kind: 'pass', at: [x, z], facing: way, size: Math.min(s.high, h[s.a] - h[s.k]) };
  });
  const long = Math.max(...land.model.size);
  return { summits: apart(summits, (s) => s.size, () => long * 0.05, 9), passes: apart(passes, (s) => s.size, () => long * 0.08, 6) };
}

// ---- along rivers ----
const wayOf = (r: River, i: number): V2 => {
  const a = r.line[Math.max(0, i - 1)], b = r.line[Math.min(r.line.length - 1, i + 1)];
  return unit(b[0] - a[0], b[1] - a[1]);
};
/** Where the water last stands as high as it goes over a fall, and how high: at the lip itself the ground is already on its way down to the foot. Between two falls that follow close it may stand so high nowhere, and it is where it stands highest. */
function brinkOf(land: Land, r: River, n: number): { at: V2; y: number } {
  const { at, top } = r.falls[n], first = n ? r.falls[n - 1].at + 1 : 0;
  let gone = 0, best: { at: V2; y: number } | null = null;
  for (let i = at; i > first && gone < BACK; i--) {
    const [ax, az] = r.line[i], [bx, bz] = r.line[i - 1], l = len(bx - ax, bz - az), m = Math.max(1, Math.ceil(l / 0.25));
    for (let k = 0; k < m; k++) {
      const p: V2 = [lerp(ax, bx, k / m), lerp(az, bz, k / m)], y = waterAt(land, ...p)?.level ?? -Infinity;
      if (y > (best?.y ?? -Infinity)) best = { at: p, y };
      if (y > top - 0.1) return best!;
    }
    gone += l;
  }
  return best ?? { at: r.line[at], y: top };
}
/** Farther up from its lip than this no fall is looked for, metres. */
const BACK = 12;
function rivers(land: Land, g: Going): Found[] {
  const out: Found[] = [], [hx, hz] = [land.model.size[0] / 2 - 2, land.model.size[1] / 2 - 2], named = new Map(land.rivers.map((r) => [r.id, r])), within = (p: V2): boolean => Math.abs(p[0]) < hx && Math.abs(p[1]) < hz;
  for (const r of land.rivers) {
    const n = r.line.length;
    if (n < 3) continue;
    if (r.from === 'spring' && within(r.line[0])) out.push({ id: `spring/${r.id}`, kind: 'spring', at: r.line[0], facing: wayOf(r, 0), size: r.width[0], of: r.id });
    const end = r.line[n - 1], last = { at: end, y: r.level[n - 1], facing: wayOf(r, n - 1), size: r.width[n - 1], of: r.id };
    // (a brook that runs into another is a meeting to nobody)
    if (named.has(r.into)) within(end) && r.width[n - 1] >= 2 && out.push({ ...last, id: `meeting/${r.id}`, kind: 'meeting' });
    else if (r.into !== 'out' && r.into !== 'ice' && within(end)) out.push({ ...last, id: `mouth/${r.id}`, kind: 'mouth' });
    r.falls.forEach((f, q) => {
      if (f.top - f.foot >= 1.5 && within(r.line[f.at])) out.push({ id: `fall/${r.id}.${q + 1}`, kind: 'fall', ...brinkOf(land, r, q), facing: wayOf(r, f.at), size: f.top - f.foot, of: r.id });
    });
    fords(land, g, r).forEach((f, q) => out.push({ ...f, id: `ford/${r.id}.${q + 1}` }));
  }
  return out;
}
/** Where a river is best gone through: shallow and slow beside the rest of it, its banks low, and wide enough to be worth telling of. */
function fords(land: Land, g: Going, r: River): Found[] {
  const list: (Found & { ease: number })[] = [], n = r.line.length;
  let gone = 0;
  for (let i = 4; i < n - 4; i++) {
    gone += len(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]);
    if (gone < 12) continue;
    gone = 0;
    const w = r.width[i], [x, z] = r.line[i], way = wayOf(r, i), across: V2 = [-way[1], way[0]];
    if (w < 3 || r.depth[i] > 0.75 || r.speed[i] > 1.5 || r.falls.some((f) => Math.abs(f.at - i) < 8)) continue;
    let steep = 0;
    for (const s of [1, -1]) {
      const a = w / 2 + 1.5, b = a + Math.max(g.cell, r.bank[i] + 8), h = (d: number): number => linear(land.height, land.nx, land.nz, (x + across[0] * d * s - g.x0) / g.cell, (z + across[1] * d * s - g.z0) / g.cell);
      steep = Math.max(steep, Math.abs(h(b) - r.level[i]) / (b - w / 2), Math.abs(h(b + 12) - h(b)) / 12);
    }
    const ease = 0.5 * smooth(0.75, 0.25, r.depth[i]) + 0.2 * smooth(1.5, 0.4, r.speed[i]) + 0.3 * smooth(0.35, 0.06, steep);
    if (steep < 0.3 && ease > 0.35) list.push({ kind: 'ford', at: [x, z], y: r.level[i], facing: across, size: w, of: r.id, ease });
  }
  const long = Math.max(...land.model.size);
  return apart(list, (f) => f.ease, () => Math.max(160, long * 0.16), 4).map(({ ease: _, ...f }) => f);
}

// ---- along shores ----
function shores(land: Land, g: Going): Found[] {
  const { nx, nz, cell, deep, wide } = g, N = nx * nz, long = Math.max(...land.model.size), sea = new Uint8Array(N), out: Found[] = [];
  // open water: the sea, and lakes too wide to throw a stone over
  let any = false;
  const great = new Set(land.lakes.map((l, i) => (l.area > 40000 ? i + 2 : -1)));
  for (let k = 0; k < N; k++) if (deep[k] > DAMP && !wide[k] && (land.body[k] === 1 || great.has(land.body[k]))) (sea[k] = 1), (any = true);
  if (!any) return out;
  const edge: number[] = [];
  for (let j = 3; j < nz - 3; j++) for (let i = 3; i < nx - 3; i++) {
    const k = j * nx + i;
    if (!sea[k] && deep[k] <= DAMP && (sea[k - 1] || sea[k + 1] || sea[k - nx] || sea[k + nx])) edge.push(k);
  }
  const outTo = (k: number, r: number): V2 => {
    const i = k % nx, j = (k - i) / nx;
    let x = 0, z = 0;
    for (let b = Math.max(-j, -r); b <= Math.min(nz - 1 - j, r); b++) for (let a = Math.max(-i, -r); a <= Math.min(nx - 1 - i, r); a++) if (sea[k + b * nx + a]) (x += a), (z += b);
    return unit(x, z);
  };
  // beaches: gentle shore that goes on for a while, both sides of the water's edge
  const flat = new Uint8Array(N), span = Math.max(1, Math.round(6 / cell));
  for (const k of edge) {
    const [x, z] = outTo(k, span + 1), i = k % nx, j = (k - i) / nx, at = (d: number): number => g.high[clamp(Math.round(j + z * d), 0, nz - 1) * nx + clamp(Math.round(i + x * d), 0, nx - 1)], rise = (at(-span) - at(span)) / (2 * span * cell);
    if (rise > 0.005 && rise < 0.16 && slopeAt(g, k) < 0.2) flat[k] = 1;
  }
  const seen = new Uint8Array(N), r = Math.max(1, Math.round(9 / cell)) + 1, beaches: Found[] = [];
  for (const first of edge) {
    if (!flat[first] || seen[first]) continue;
    const list = [first];
    seen[first] = 1;
    let sx = 0, sz = 0;
    for (let c = 0; c < list.length; c++) {
      const k = list[c], i = k % nx, j = (k - i) / nx;
      (sx += i), (sz += j);
      for (let b = Math.max(0, j - r); b <= Math.min(nz - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(nx - 1, i + r); a++) if (flat[b * nx + a] && !seen[b * nx + a]) (seen[b * nx + a] = 1), list.push(b * nx + a);
    }
    if (list.length * cell < Math.max(40, long * 0.02)) continue;
    // a long shore is several beaches, each told where the middle of it is
    const pieces = Math.max(1, Math.min(6, Math.round((list.length * cell) / Math.max(260, long * 0.18))));
    if (pieces === 1) {
      const mx = sx / list.length, mz = sz / list.length;
      let best = first, far = Infinity;
      for (const k of list) {
        const d = ((k % nx) - mx) * ((k % nx) - mx) + (((k / nx) | 0) - mz) * (((k / nx) | 0) - mz);
        if (d < far) (far = d), (best = k);
      }
      beaches.push({ kind: 'beach', at: spotOf(g, best), facing: outTo(best, r + 2), size: (list.length * cell) / 2 });
    } else {
      const some = apart(list.map((k) => ({ at: spotOf(g, k), k })), (q) => -slopeAt(g, q.k), () => (list.length * cell) / pieces / 1.6, pieces);
      for (const q of some) beaches.push({ kind: 'beach', at: q.at, facing: outTo(q.k, r + 2), size: (list.length * cell) / pieces / 2 });
    }
  }
  out.push(...apart(beaches, (b) => b.size, () => long * 0.1, 8));
  // coves and headlands: how much of what lies round a place on the shore is land, looked at close by and from farther off, for a bay may be of any size
  const by = Math.max(1, Math.round((Math.max(nx, nz) - 1) / 256)), cx = Math.floor((nx - 1) / by) + 1, cz = Math.floor((nz - 1) / by) + 1, dry = new Float32Array(cx * cz), bends: { k: number; at: V2; much: number; R: number }[] = [];
  for (let j = 0, q = 0; j < cz; j++) for (let i = 0; i < cx; i++, q++) dry[q] = sea[j * by * nx + i * by] ? 0 : 1;
  for (const R of [clamp(long * 0.04, 36, 160), clamp(long * 0.1, 80, 420)]) {
    const share = blur(dry, cx, cz, Math.max(1, Math.round((R * 0.6) / (cell * by))), 2), away = Math.ceil((R * 0.8) / cell);
    for (const k of edge) {
      const i = k % nx, j = (k - i) / nx, s = share[Math.min(cz - 1, Math.round(j / by)) * cx + Math.min(cx - 1, Math.round(i / by))];
      if (i > away && i < nx - away && j > away && j < nz - away && (s > 0.62 || (s < 0.38 && s > 0.05))) bends.push({ k, at: spotOf(g, k), much: s - 0.5, R });
    }
  }
  const most = clamp(Math.round(long / 500), 2, 7);
  for (const kind of ['cove', 'headland'] as const) for (const f of apart(bends.filter((b) => (kind === 'cove' ? b.much > 0 && land.body[b.k] !== 0 : b.much < 0)), (b) => Math.abs(b.much), (b) => b.R * 2.6, most)) out.push({ kind, at: f.at, facing: outTo(f.k, Math.max(2, Math.round((f.R * 0.7) / cell))), size: f.R });
  return out;
}

// ---- in and out of the woods ----
export interface Woods {
  nx: number;
  nz: number;
  cell: number;
  /** How shut the wood is over each point, 0 to 1, and how high it stands in the way of what lies behind it, metres. */
  shut: Float32Array;
  high: Float32Array;
}
const woods = new WeakMap<Float32Array, Woods>();
/** How the wild woods lie, some hundred points a side: from how they are laid out, and no tree is asked. */
export function woodsOf(land: Land, g: Going): Woods {
  let w = woods.get(land.height);
  if (!w) woods.set(land.height, (w = woodsIn(land, g)));
  return w;
}
function woodsIn(land: Land, g: Going): Woods {
  const cell = Math.max(g.cell, Math.max(...land.model.size) / 104), nx = Math.floor(land.model.size[0] / cell) + 1, nz = Math.floor(land.model.size[1] / cell) + 1, shut = new Float32Array(nx * nz), high = new Float32Array(nx * nz), l = lieOf(land), tall = l.countries.map((c) => {
    const all = c.kind.stand.trees.reduce((s, [, share]) => s + share, 0);
    return c.kind.stand.trees.reduce((s, [id, share]) => s + ((speciesOf(id).height[0] + speciesOf(id).height[1]) / 2) * (share / all), 0);
  });
  if (!l.countries.some((c) => c.kind.stand.trees.length && c.kind.stand.close > 0.15)) return { nx, nz, cell, shut, high };
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = g.x0 + i * cell, z = g.z0 + j * cell, q = pointAt(g, x, z);
    if (g.deep[q] > DAMP) continue;
    const c = l.countries[land.kind[q]];
    if (!c.kind.stand.trees.length) continue;
    const s = shutAt(c, groveAt(l, x, z)) * smooth(1.2, 0.7, slopeAt(g, q)) * heightLeaves(l, c, x, z, g.high[q]);
    if (s > 0.02 && !(land.model.use && isKept(land, x, z, 1))) (shut[k] = s), (high[k] = tall[land.kind[q]] * smooth(0.12, 0.45, s));
  }
  return { nx, nz, cell, shut, high };
}
export const shutBy = (w: Woods, g: Going, x: number, z: number): number => w.shut[clamp(Math.round((z - g.z0) / w.cell), 0, w.nz - 1) * w.nx + clamp(Math.round((x - g.x0) / w.cell), 0, w.nx - 1)];
/** Open ground with a wood all round it. */
function clearings(land: Land, g: Going, w: Woods): Found[] {
  const { nx, nz, cell, shut } = w, far = distances(Float32Array.from(shut, (s) => (s > 0.4 ? 0 : 1)), nx, nz, cell), list: (Found & { ring: number })[] = [], long = Math.max(...land.model.size);
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i, d = far[k];
    if (d < Math.max(12, cell * 1.4) || d > 110 || far[k - 1] > d || far[k + 1] > d || far[k - nx] > d || far[k + nx] > d) continue;
    const x = g.x0 + i * cell, z = g.z0 + j * cell, q = pointAt(g, x, z);
    if (g.shore[q] < 6 || slopeAt(g, q) > 0.25) continue;
    let ring = 0;
    for (let a = 0; a < 16; a++) {
      const r = d * 1.25 + cell * 1.2;
      if (shutBy(w, g, x + cos((a * TAU) / 16) * r, z + sin((a * TAU) / 16) * r) > 0.3) ring++;
    }
    if (ring >= 11) list.push({ kind: 'clearing', at: [x, z], size: d, ring: ring / 16 });
  }
  // the raster is coarse, so each is gone over again from its middle out to the trees, and its middle put where that is
  const out: Found[] = [];
  for (const f of apart(list, (q) => q.ring * Math.min(q.size, 60), () => long * 0.08, 10)) {
    let at = f.at, size = 0;
    for (let pass = 0; pass < 2; pass++) {
      let x = 0, z = 0;
      const r: number[] = [];
      for (let a = 0; a < 12; a++) {
        const c = cos((a * TAU) / 12), n = sin((a * TAU) / 12);
        let d = 3;
        while (d < 120 && (pass ? treesOver(land, at[0] + c * d, at[1] + n * d)[0] : shutBy(w, g, at[0] + c * d, at[1] + n * d)) < 0.35) d += Math.max(3, d * 0.15);
        r.push(d), (x += (c * d) / 6), (z += (n * d) / 6);
      }
      size = r.sort((a, b) => a - b)[3];
      if (!pass) at = [at[0] + x * 0.8, at[1] + z * 0.8];
    }
    if (size >= 10 && treesOver(land, ...at)[0] < 0.2 && g.deep[pointAt(g, ...at)] <= DAMP) out.push({ kind: 'clearing', at, size });
  }
  return out.slice(0, 8);
}

// ---- what is seen ----
const WAYS = 40, SECTOR = 5;
/** How much there is to see from a place out to `far` metres: ground, km², and more of it what lies deep under the eye or high over it, and water; the way most of it lies; and how far off that is in the mean, metres. A wood hides what is behind it. */
function seenFrom(land: Land, c: Coarse, w: Woods, x: number, z: number, y: number, far: number, ways = WAYS): { much: number; way: V2; reach: number } {
  const { beyond: b } = land, depth = Math.max(30, (land.high - land.low) * 0.4), woody = c.cell / w.cell, u0 = (x - c.g.x0) / c.cell, v0 = (z - c.g.z0) / c.cell, by = new Float64Array(ways), long = new Float64Array(ways);
  let much = 0;
  for (let q = 0; q < ways; q++) {
    const dx = cos((q / ways) * TAU), dz = sin((q / ways) * TAU);
    let top = -Infinity;
    for (let r = c.cell * 1.5, step = c.cell; r < far; r += step, step = Math.max(c.cell, r * 0.045)) {
      const u = u0 + (dx * r) / c.cell, v = v0 + (dz * r) / c.cell;
      let h: number, wood = 0, wet = 0;
      if (u >= 0 && v >= 0 && u <= c.nx - 1 && v <= c.nz - 1) {
        const k = Math.round(v) * c.nx + Math.round(u);
        (h = c.h[k]), (wet = c.wet[k]), (wood = w.high[Math.min(w.nz - 1, Math.round(v * woody)) * w.nx + Math.min(w.nx - 1, Math.round(u * woody))]);
      } else if (b) h = linear(b.height, b.nx, b.nz, clamp((x + dx * r) / b.cell + (b.nx - 1) / 2, 0, b.nx - 1), clamp((z + dz * r) / b.cell + (b.nz - 1) / 2, 0, b.nz - 1)), land.model.waters.sea && h < 0 && ((h = 0), (wet = 1));
      else break;
      const t = (h + wood - y) / r;
      if (t < top) continue;
      top = t;
      // (what lies far off fills less of the eye than what is near, and a plain is soon seen)
      const e = r * step * smooth(far * 1.3, far * 0.2, r) * (wet ? 0.8 : 0.3 + 0.7 * smooth(0, depth, Math.abs(h - y)));
      (by[q] += e), (long[q] += e * r), (much += e);
    }
  }
  let best = -1, way: V2 = [0, -1], reach = 0;
  for (let q = 0; q < ways; q++) {
    let s = 0, l = 0;
    for (let e = -SECTOR; e <= SECTOR; e++) (s += by[(q + e + ways) % ways]), (l += long[(q + e + ways) % ways]);
    if (s > best) (best = s), (way = [cos((q / ways) * TAU), sin((q / ways) * TAU)]), (reach = l / (s || 1));
  }
  return { much: (much * TAU) / ways / 1e6, way, reach };
}
function views(land: Land, c: Coarse, w: Woods, marks: readonly Found[]): Found[] {
  const { nx, nz, cell, h, g } = c, long = Math.max(...land.model.size), mean = blur(h, nx, nz, Math.max(2, Math.round((long * 0.05) / cell)), 1), list: (Found & { much: number })[] = [], at: V2[] = marks.filter((m) => m.kind === 'summit' || m.kind === 'headland' || m.kind === 'pass').map((m) => m.at);
  // places that stand over what is round them, the spur of a hill as well as its top
  const spurs: { at: V2; over: number }[] = [];
  for (let j = 4; j < nz - 4; j += 2) for (let i = 4; i < nx - 4; i += 2) {
    const k = j * nx + i, over = h[k] - mean[k];
    if (over > 2 && over >= h[k - 2] - mean[k - 2] && over >= h[k + 2] - mean[k + 2] && over >= h[k - 2 * nx] - mean[k - 2 * nx] && over >= h[k + 2 * nx] - mean[k + 2 * nx]) spurs.push({ at: spot(c, k), over });
  }
  at.push(...apart(spurs, (s) => s.over, () => long * 0.04, 60).map((s) => s.at));
  let mid = 0;
  for (const p of at) {
    const k = pointAt(g, ...p);
    // (nor is a rock that the next tide is over, however far one sees from it)
    if (g.deep[k] > DAMP || slopeAt(g, k) > 0.7 || (land.model.waters.sea && g.high[k] < Math.min(4, land.high * 0.4)) || waterAt(land, ...p)) continue;
    const { much, way, reach } = seenFrom(land, c, w, p[0], p[1], g.high[k] + 2.5, Math.min(3500, long * 1.4)), open = much * (1 - 0.6 * shutBy(w, g, ...p));
    (mid += open), list.push({ kind: 'view', at: p, facing: way, size: reach, much: open });
  }
  mid /= list.length || 1;
  const most = list.reduce((m, f) => Math.max(m, f.much), 0);
  // (the best there is, however flat the land, and others that are better than most)
  return apart(list.filter((f) => f.much === most || f.much > mid * 1.05), (f) => f.much, () => long * 0.16, 10).map(({ much: _, ...f }) => f);
}

// ---- where one begins ----
/** Places to begin, the best first: dry, level and open, water within a walk, something to look at, on the largest piece of ground that hangs together; among mountains down where the rivers are. */
function begins(land: Land, c: Coarse, w: Woods, marks: readonly Found[]): Found[] {
  const { g } = c, whole = fewer(g, c), { of, sizes } = parts(whole, legsOf({ climb: 35, wade: 0.6 })), main = sizes[0]?.[0] ?? 0, [hx, hz] = [land.model.size[0] / 2, land.model.size[1] / 2], long = Math.max(hx, hz) * 2, step = Math.max(g.cell, long / 128), floor = land.model.waters.sea ? Math.max(0, land.low) : land.low, relief = Math.max(1, land.high - floor), deep = smooth(40, 260, relief);
  let list: { at: V2; worth: number }[] = [];
  // (asked for less and less until there is somewhere, and more of it than a shelf at the edge of the ice: a rock in the sea has no meadow by a stream)
  for (const [steep, edge, only] of [[0.12 + 0.12 * deep, 0.1, true], [0.3, 0.05, true], [1.2, 0, true], [9, 0, false]] as const) {
    for (let z = -hz * (1 - edge * 2) + step / 2; z < hz * (1 - edge * 2); z += step) for (let x = -hx * (1 - edge * 2) + step / 2; x < hx * (1 - edge * 2); x += step) {
      const k = pointAt(g, x, z), s = slopeAt(g, k), shut = shutBy(w, g, x, z);
      if (g.deep[k] > DAMP || (only && of[pointAt(whole, x, z)] !== main) || s > steep || (steep < 0.25 && (shut > 0.12 || g.shore[k] < 8 || land.damp[k] > 215 || land.ice[k] > 0))) continue;
      const near = g.shore[k], wide = smooth(0, 60, near);
      list.push({ at: [x, z], worth: 0.3 * (1 - s / steep) + 0.3 * smooth(700, 90, near) * smooth(6, 30, near) * wide + 0.12 * (1 - len(x / hx, z / hz) / 1.42) + 0.15 * (land.open[k] / 255) - 0.3 * shut - 0.45 * deep * smooth(0.1, 0.6, (g.high[k] - floor) / relief) });
    }
    if (list.length > 12) break;
  }
  if (!list.length) return [];
  list = apart(list, (s) => s.worth, () => long * 0.03, 48);
  const tried = list.map((s) => {
    const v = seenFrom(land, c, w, s.at[0], s.at[1], g.high[pointAt(g, ...s.at)] + 2, Math.min(2500, long), 24);
    return { ...s, ...v };
  }), most = Math.max(1e-9, ...tried.map((t) => t.much));
  // something with a name within a walk makes a beginning
  const named = (at: V2): number => marks.reduce((n, m) => n + (len(m.at[0] - at[0], m.at[1] - at[1]) < Math.max(200, long * 0.15) ? 1 : 0), 0);
  return apart(tried.map((t) => ({ at: t.at, worth: t.worth + 0.35 * Math.sqrt(t.much / most) + 0.04 * Math.min(4, named(t.at)), way: t.way, much: t.much })), (t) => t.worth, () => long * 0.05, 16).map((t) => ({ kind: 'spawn', at: t.at, facing: t.way, size: 6 }));
}

interface Wild {
  /** The land without anything built, put or felled. */
  bare: Land;
  marks: Found[];
  begins: Found[];
  /** The clear spot at each of the places to begin that was asked for. */
  rooms: Map<Found, Room>;
  /** Where fields have hedges or walls: what is come to from the first of these. */
  come: Reached | null;
}
/** How much of the ground one is to come to from where one begins. */
const FAIR = 0.2;
const kept = new WeakMap<Float32Array, Wild>();
function wildMarks(land: Land): Wild {
  let k = kept.get(land.height);
  if (k) return k;
  const bare: Land = land.laid.length || land.model.gone.length ? { ...land, model: { ...land.model, works: [], gone: [] }, laid: [] } : land, g = wildGoing(bare), c = coarseOf(bare, g), w = woodsOf(bare, g), { summits, passes } = tops(c, bare), found = [...summits, ...passes, ...rivers(bare, g), ...shores(bare, g), ...clearings(bare, g, w)];
  for (const l of bare.lakes) if (l.area > 300) found.push({ id: `lake/${l.id}`, kind: 'lake', at: l.middle, y: l.level, size: Math.sqrt(l.area / 3.1416), of: l.id });
  // (five of them; a ledge under a rock face or a thicket is no view, whatever is behind it)
  let left = 5;
  for (const v of views(bare, c, w, found)) {
    const { at, facing, clear } = roomAt(bare, about(bare, v.at, 4, ['trees', 'under', 'rocks']), v.at, v.facing!, TAU / 10, 4);
    if (clear > OPEN / 3) found.push({ ...v, at, facing }), left--;
    if (!left) break;
  }
  // (what no river, no lake and no way gave a name is numbered, the greatest of its kind first)
  const count = new Map<string, number>();
  for (const m of found) if (!m.id) {
    const n = (count.get(m.kind) ?? 0) + 1;
    count.set(m.kind, n), (m.id = `${m.kind}${n}`);
  }
  // (nobody begins in a pen, if there is another place: the first that a fair share of the land is come to from, or else the one with the most. Without hedges and walls they are all on ground that hangs together)
  const list = begins(bare, c, w, found), pens = land.model.use && /hedge|wall/.test(land.model.use.bounds);
  let come: Reached | null = null, first = 0;
  if (pens) for (let i = 0; i < list.length && !(come && come.share >= FAIR); i++) {
    if (come?.has(...list[i].at)) continue;
    const r = reach(bare, list[i].at);
    if (!come || r.share > come.share) (come = r), (first = i);
  }
  k = { bare, rooms: new Map(), marks: found, begins: first ? [...list.slice(first), ...list.slice(0, first)] : list, come };
  kept.set(land.height, k);
  return k;
}
/** Every mark of a land, and last where one begins. */
export function marksOf(land: Land): Mark[] {
  const wild = wildMarks(land), { marks, begins: list } = wild, g = goingOf(land), stand = (m: Found): Mark => {
    const { at, y, id, ...rest } = m;
    return { ...rest, id: id!, at: [at[0], y ?? groundAt(land, at[0], at[1]), at[1]] };
  }, out = marks.map(stand);
  for (const l of land.laid) l.crossings?.forEach((c, i) => out.push({ id: `crossing/${l.work.id}.${i + 1}`, kind: 'crossing', at: [c.at[0], c.level + c.over, c.at[1]], facing: [sin(c.turn), cos(c.turn)], size: c.to - c.from, of: l.work.id }));
  // the first beginning that no yard or pit was made of (a way to it leaves it where it is), moved off whatever tree or stone stands there
  let spawn = list[0] ?? MIDDLE, room: Room | null = null;
  for (const s of list) {
    if (!isOpen(land, g, ...s.at) || g.deep[pointAt(g, ...s.at)] > DAMP) continue;
    const r = clearAt(land, g, wild, s), clear = r.worth > -Infinity;
    if (!room || clear) (spawn = s), (room = r);
    // (nor is it one that is built up all round; but in a thicket there never was a clear spot)
    if (clear || r === wild.rooms.get(s)) break;
  }
  const { at, facing } = room ?? clearAt(land, g, wild, spawn), wet = waterAt(land, ...at);
  out.push(stand({ ...spawn, id: 'spawn', at, facing, ...(wet ? { y: wet.level } : {}) }));
  return out;
}
/** Whether no yard, pool or pit was made of a place: the raster knows no better than to the half of its cell. */
const isOpen = (land: Land, g: Going, x: number, z: number): boolean => g.built[pointAt(g, x, z)] !== BUILT && !land.laid.some(({ work: w, box: [x0, z0, x1, z1] }) => (w.kind === 'level' || w.kind === 'pool' || w.kind === 'pit') && x >= x0 && x <= x1 && z >= z0 && z <= z1 && inside(w.outline, x, z));
const MIDDLE: Found = { kind: 'spawn', at: [0, 0], facing: [0, -1], size: 6 };
/** The spot at a place to begin that is clear of trunks and stones: as the wild land has it, whatever was felled about it, unless something that was built or put there now stands in it or before it. */
function clearAt(land: Land, g: Going, { bare, rooms, come }: Wild, begin: Found): Room {
  const by = 12, comes = come?.has(...begin.at) ? come.has : undefined, free = (x: number, z: number): boolean => isOpen(land, g, x, z), stood = (l: Land): Near[] => about(l, begin.at, by, ['trees', 'under', 'rocks', 'stones']);
  let room = rooms.get(begin);
  if (!room) rooms.set(begin, (room = roomAt(bare, stood(bare), begin.at, begin.facing!, TAU / 5, by, comes)));
  if (!nearAny(land.laid, ...begin.at, by * 2 + OPEN)) return room;
  const now = land.model.gone.length ? { ...land, model: { ...land.model, gone: [] } } : land, near = stood(now), [x, z] = room.at, may = (px: number, pz: number): boolean => (!comes || comes(px, pz)) && free(px, pz);
  // (in a thicket there is no clear spot, and only what is new in it counts)
  const shut = room.worth > -Infinity ? null : stood(bare), stays = shut ? !near.some((t) => len(t.x - x, t.z - z) < t.r + 2 && !shut.some((o) => o.x === t.x && o.z === t.z)) : roomAt(now, near, room.at, room.facing, 0, 0).worth > room.worth - 1e-6;
  if (stays && free(x, z)) return room;
  const next = roomAt(now, near, begin.at, begin.facing!, TAU / 5, by, may);
  return next.worth > -Infinity || now === land ? next : roomAt(land, stood(land), begin.at, begin.facing!, TAU / 5, by, may);
}
/** What stands near a place and is higher than a step: how high, and how wide about its middle at the height of an eye. */
interface Near {
  x: number;
  z: number;
  h: number;
  r: number;
}
/** How far one is to see past what stands near, metres. */
const OPEN = 16;
/** A place to stand and the way to look from it: how far one sees that way, OPEN at the most, and what the place is worth by that and by how level it is. */
interface Room {
  at: V2;
  facing: V2;
  clear: number;
  worth: number;
}
/** What of these layers matters to whoever stands up to `by` metres from a place. Only what is round it is asked for: to grow every plant of a land takes longer than all the rest of this. */
const about = (land: Land, [x, z]: V2, by: number, layers: readonly Layer[]): Near[] => layers.flatMap((layer) => thingsNear(land, layer, x, z, by + (layer === 'rocks' || layer === 'trees' ? 14 : 4)).flatMap((t) => {
  const r = ROCKS.some((f) => f.id === t.kind) ? rockOf(t.kind, t.variant) : null, p = r ? null : plantOf(t.kind, t.variant), h = (r ? r.size[1] : p!.height) * t.scale;
  // (a tree whose boughs hang to where an eye is stands in the way as wide as its crown)
  return h < STEP ? [] : [{ x: t.at[0], z: t.at[2], h, r: (r ? len(r.size[0], r.size[2]) / 2 : layer === 'trees' && p!.clear * t.scale > 2 ? p!.trunk : p!.crown * 0.85) * t.scale }];
}));
/**
 * The nearest place to one from which the way ahead is open, with two metres clear about it of trunks, bushes and rocks, level enough and not far up or down from it; and the way to look from there, turned
 * no more than it must be, and `most` radians at the most, for nothing to stand before the eyes. Where all is shut it is the place, and the way, that sees farthest.
 * `may` says where it may be moved to: not over a hedge.
 */
function roomAt(land: Land, near: readonly Near[], [x, z]: V2, [fx, fz]: V2, most: number, by: number, may?: (x: number, z: number) => boolean): Room {
  const steps = Math.round(most / (TAU / 30)), y = groundAt(land, x, z), steep = (a: number, b: number): number => len(groundAt(land, a + 1.5, b) - groundAt(land, a - 1.5, b), groundAt(land, a, b + 1.5) - groundAt(land, a, b - 1.5)) / 3;
  let room: Room = { at: [x, z], facing: [fx, fz], clear: 0, worth: -Infinity }, open = -Infinity;
  for (let r = 0; r <= by; r += 2) for (let a = 0; a < (r ? 12 : 1); a++) {
    const px = x + r * cos((a * TAU) / 12), pz = z + r * sin((a * TAU) / 12), h = groundAt(land, px, pz);
    if (!near.every((t) => len(t.x - px, t.z - pz) > t.r + 2) || Math.abs(h - y) > r * 0.4 || (r && may && !may(px, pz)) || waterAt(land, px, pz)) continue;
    const slope = 15 * Math.max(0, steep(px, pz) - 0.25), less = r * 0.2 + slope;
    // (a turn of 12 degrees to one side, to the other, then twice that)
    for (let i = 0; i <= steps * 2; i++) {
      const n = (i + 1) >> 1, b = ((i & 1 ? 1 : -1) * n * TAU) / 30, dx = fx * cos(b) - fz * sin(b), dz = fx * sin(b) + fz * cos(b);
      let clear = OPEN;
      // (nor is one to stand with a bank before one's face)
      for (const u of [1.5, 3, 6, 10]) if (u < clear && groundAt(land, px + dx * u, pz + dz * u) > h + 1.4) clear = u;
      for (const t of near) {
        const u = (t.x - px) * dx + (t.z - pz) * dz, off = Math.abs((t.x - px) * dz - (t.z - pz) * dx);
        if (t.h > 1.2 && u > 0 && u - t.r < clear && off < t.r + 0.6 + u * 0.1) clear = Math.max(0, u - t.r);
      }
      if (clear - n * 0.7 - less > open) (open = clear - n * 0.7 - less), (room = { at: [px, pz], facing: [dx, dz], clear, worth: clear - slope });
    }
    if (open >= OPEN - steps * 0.35 - r * 0.2) break;
  }
  return room;
}
