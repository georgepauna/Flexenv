// Rocks: every form is shut, stands in the room it says it takes, can be stood on where it says so, and is the same whoever asks.
import { afterAll, describe, expect, it } from 'vitest';
import { inside, type P3, type Solid } from '../src/geom';
import { LOOKS, type Look } from '../src/look';
import type { Buffers } from '../src/mesh/types';
import { ORES, registerRock, ROCK_VARIANTS, rockForm, rockMesh, rockOf, ROCKS, type RockForm } from '../src/rocks';
import { surfaceInfo } from '../src/surface';

const FORMS = [...ROCKS], STONES = ['granite', 'limestone', 'sandstone', 'slate', 'basalt', 'lava', 'chalk'], VARIANTS = [...Array(ROCK_VARIANTS).keys()], LEVELS = [0, 1, 2] as const;
const stoneOf = (v: number, l: number): string => STONES[(v * 2 + l) % STONES.length];
const drawn = (id: string, v: number, stone: string, look: Look, lod: 0 | 1 | 2): { b: Buffers; triangles: number } => {
  const m = rockMesh(id, v, stone, { look, lod }), [g] = m.groups;
  expect(m.groups.length).toBe(1);
  expect(Object.keys(g.parts)).toEqual(Object.keys(m.paints));
  return { b: Object.values(g.parts)[0], triangles: m.triangles };
};
const cornersOf = (b: Buffers, t: number): P3[] => [0, 1, 2].map((k) => [0, 1, 2].map((a) => b.position[b.index![t + k] * 3 + a]) as P3);
const crossed = ([a, b, c]: P3[]): P3 => {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
};
/** Where a line straight down through a place goes in and out of a mesh, each with which it is: from the top down. */
function through(b: Buffers, x: number, z: number): [number, number][] {
  const out: [number, number][] = [], p = b.position, q = b.index!;
  for (let t = 0; t < q.length; t += 3) {
    const i = q[t] * 3, j = q[t + 1] * 3, k = q[t + 2] * 3, area = (p[j] - p[i]) * (p[k + 2] - p[i + 2]) - (p[k] - p[i]) * (p[j + 2] - p[i + 2]);
    if (Math.abs(area) < 1e-12) continue;
    const s = ((x - p[i]) * (p[k + 2] - p[i + 2]) - (p[k] - p[i]) * (z - p[i + 2])) / area, r = ((p[j] - p[i]) * (z - p[i + 2]) - (x - p[i]) * (p[j + 2] - p[i + 2])) / area;
    if (s >= 0 && r >= 0 && s + r <= 1) out.push([p[i + 1] + (p[j + 1] - p[i + 1]) * s + (p[k + 1] - p[i + 1]) * r, area < 0 ? 1 : -1]);
  }
  return out.sort((a, c) => c[0] - a[0]);
}
/** The stretches of stone under a place, each its top and its foot. */
function stretches(b: Buffers, x: number, z: number): [number, number][] {
  const out: [number, number][] = [];
  let deep = 0, from = 0;
  for (const [y, way] of through(b, x, z)) {
    if (deep === 0 && way > 0) from = y;
    deep += way;
    if (deep === 0) out.push([from, y]);
  }
  return out;
}
const topOf = (s: Solid): number => (s.shape === 'prism' ? s.y : s.at[1] + (s.shape === 'box' ? s.size[1] : s.height));
const stopped = (solids: Solid[], x: number, y: number, z: number): boolean => solids.some((s) => {
  if (s.shape === 'cylinder') return y > s.at[1] && y < s.at[1] + s.height && (x - s.at[0]) ** 2 + (z - s.at[2]) ** 2 < s.radius ** 2;
  // (no rock's box is turned)
  if (s.shape === 'box') return y > s.at[1] && y < s.at[1] + s.size[1] && Math.abs(x - s.at[0]) < s.size[0] / 2 && Math.abs(z - s.at[2]) < s.size[2] / 2;
  return y < s.y && y > s.y - s.thick && s.outline.some(([ring, ...holes]) => inside(ring, x, z) && !holes.some((h) => inside(h, x, z)));
});
/** What a mesh covers of a picture taken level from the front or the side, `n` places across. */
function outline(b: Buffers, axis: 0 | 2, size: number, n = 90): Uint8Array {
  const g = new Uint8Array(n * n), p = b.position, q = b.index!, at = (i: number): [number, number] => [(p[i * 3 + axis] / size + 0.5) * n, (p[i * 3 + 1] / size) * n];
  for (let t = 0; t < q.length; t += 3) {
    const a = at(q[t]), c = at(q[t + 1]), d = at(q[t + 2]), area = (c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], c[1], d[1]))); y <= Math.min(n - 1, Math.max(a[1], c[1], d[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], c[0], d[0]))); x <= Math.min(n - 1, Math.max(a[0], c[0], d[0])); x++) {
      const s = ((x + 0.5 - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y + 0.5 - a[1])) / area, r = ((c[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (c[1] - a[1])) / area;
      if (s >= 0 && r >= 0 && s + r <= 1) g[y * n + x] = 1;
    }
  }
  return g;
}
/** How far two outlines lie apart, all the way round, beside the size of the picture. */
function apart(a: Uint8Array, b: Uint8Array): number {
  const n = Math.sqrt(a.length);
  let off = 0, round = 0;
  a.forEach((v, i) => ((off += v ^ b[i]), v && (i % n === 0 || i % n === n - 1 || !a[i - 1] || !a[i + 1] || !a[i + n]) && round++));
  return off / Math.max(round, 1) / n;
}

describe.each(FORMS.map((f) => [f.id, f] as const))('%s', (id, f) => {
  // (a third of all there is, so that each variant meets each look and each level, and each look each level)
  it('is shut, turned outward, within its budget, and as big as it says it is', () => {
    for (const v of VARIANTS) LOOKS.forEach((look, l) => {
      const lod = LEVELS[(v + l) % 3], { b, triangles } = drawn(id, v, stoneOf(v, l), look, lod), what = `${id} ${v}, ${look.id}, level ${lod}`, { size } = rockOf(id, v), n = b.position.length;
      for (const [name, a, of] of [['position', b.position, n], ['normal', b.normal, n], ['color', b.color, n], ['uv', b.uv, (n / 3) * 2]] as const) expect(a.length === of && a.every(Number.isFinite), `${name} of ${what}`).toBe(true);
      expect(b.color.every((c) => c > 0 && c <= 1), `colour of ${what}`).toBe(true);
      expect(b.index!.length, what).toBe(triangles * 3);
      expect(triangles, what).toBeLessThanOrEqual(lod === 2 ? 60 : lod === 1 ? 700 : ['boulder', 'slab'].includes(id) ? 3000 : f.layer === 'stones' ? 1700 : 8000);
      // corners that lie in one place are one: each edge is then gone along once each way
      const places = new Map<string, number>(), edges = new Set<string>(), same = Array.from({ length: n / 3 }, (_, i) => {
        const key = `${b.position[i * 3]},${b.position[i * 3 + 1]},${b.position[i * 3 + 2]}`;
        return places.get(key) ?? (places.set(key, places.size), places.size - 1);
      });
      let twice = 0, open = 0, volume = 0, with_ = 0, area = 0, long = 0;
      const lo = [Infinity, Infinity], hi = [-Infinity, 0, -Infinity];
      for (let t = 0; t < b.index!.length; t += 3) {
        const q = cornersOf(b, t), c = crossed(q), a = Math.sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2);
        (volume += (q[0][0] * c[0] + q[0][1] * c[1] + q[0][2] * c[2]) / 6), (area += a * 3);
        for (let k = 0; k < 3; k++) {
          const i = b.index![t + k], j = b.index![t + ((k + 1) % 3)], key = `${same[i]}>${same[j]}`, nx = b.normal[i * 3], ny = b.normal[i * 3 + 1], nz = b.normal[i * 3 + 2];
          edges.has(key) ? twice++ : edges.add(key);
          if (nx * c[0] + ny * c[1] + nz * c[2] > 0) with_ += a;
          long = Math.max(long, Math.abs(nx * nx + ny * ny + nz * nz - 1));
          const u = q[k], w = q[(k + 1) % 3], at = u[1] >= 0 ? u : w[1] >= 0 ? u.map((e, s) => e + ((w[s] - e) * u[1]) / (u[1] - w[1])) : null;
          if (at) (lo[0] = Math.min(lo[0], at[0])), (lo[1] = Math.min(lo[1], at[2])), (hi[0] = Math.max(hi[0], at[0])), (hi[1] = Math.max(hi[1], at[1])), (hi[2] = Math.max(hi[2], at[2]));
        }
      }
      for (const e of edges) if (!edges.has(e.split('>').reverse().join('>'))) open++;
      expect([open, twice], `edges open and gone twice, ${what}`).toEqual([0, 0]);
      expect(volume, what).toBeGreaterThan(0);
      expect(with_ / area, `normals with their faces, ${what}`).toBeGreaterThan(0.95);
      expect(long, `length of normals, ${what}`).toBeLessThan(1e-3);
      for (const [a, is] of [hi[0] - lo[0], hi[1], hi[2] - lo[1]].entries()) expect(Math.abs(is / size[a] - 1), `${'xyz'[a]} of ${what}: ${is} for ${size[a]}`).toBeLessThan(0.08);
      // it goes on into the ground, so that no slope shows its foot
      let deep = 0;
      for (let i = 1; i < n; i += 3) deep = Math.min(deep, b.position[i]);
      expect(-deep, `under the ground, ${what}`).toBeGreaterThan(Math.min(0.9 * f.sunk, 0.03) * size[1]);
    });
  });
  it('has level tops where it says, and stops a body where its stone is', () => {
    for (const v of VARIANTS) {
      const look = LOOKS[v % LOOKS.length], { size, tops, solids } = rockOf(id, v), { b } = drawn(id, v, stoneOf(v, 1), look, 0);
      for (const { outline: ring, y } of tops) {
        const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0;
        for (let i = 0; i < 36; i++) {
          const x = x0 + (((i % 6) + 0.5) / 6) * w, z = z0 + ((Math.floor(i / 6) + 0.5) / 6) * d;
          if (inside(ring, x, z)) expect(Math.abs((through(b, x, z)[0]?.[0] ?? -99) - y), `${id} ${v}, ${look.id}: the top at ${x}, ${z}`).toBeLessThan(0.16);
        }
        expect(solids.some((s) => Math.abs(topOf(s) - y) < 0.35), `${id} ${v}: something to stand on at ${y}`).toBe(true);
      }
      if (!solids.length) {
        expect(size[1], `${id} ${v} stops nobody`).toBeLessThan(0.35);
        continue;
      }
      let both = 0, stone = 0, solid = 0;
      for (let i = 0; i < 18; i++) for (let k = 0; k < 18; k++) {
        const x = ((i + 0.5) / 18 - 0.5) * size[0], z = ((k + 0.5) / 18 - 0.5) * size[2], here = stretches(b, x, z);
        for (let j = 0; j < 18; j++) {
          const y = ((j + 0.5) / 18) * size[1], s = here.some(([t, u]) => y < t && y > u), h = stopped(solids, x, y, z);
          (both += s && h ? 1 : 0), (stone += s ? 1 : 0), (solid += h ? 1 : 0);
        }
      }
      expect(both / stone, `${id} ${v}: how much of its stone stops one`).toBeGreaterThan(0.65);
      expect(both / solid, `${id} ${v}: how much of what stops one is stone`).toBeGreaterThan(0.6);
    }
  });
  it('stops one where it is seen to, if it is small enough to be climbed', () => {
    if (!['boulder', 'slab', 'outcrop', 'iceblock', 'coralrock'].includes(id)) return;
    for (const v of VARIANTS) {
      const { size, solids } = rockOf(id, v), look = LOOKS[v % LOOKS.length], { b } = drawn(id, v, stoneOf(v, 5), look, 0), over = (x: number, z: number): number => Math.max(0, ...solids.filter((s) => stopped([s], x, topOf(s) - 0.01, z)).map(topOf)), N = 26;
      let seen = 0, off = 0, high = [0, 0, 0];
      for (let i = 0; i < N * N; i++) {
        const x = (((i % N) + 0.5) / N - 0.5) * size[0], z = ((Math.floor(i / N) + 0.5) / N - 0.5) * size[2], y = through(b, x, z)[0]?.[0] ?? 0;
        if (y > high[1]) high = [x, y, z];
        if (y < 0.35) continue;
        // (as high as somewhere a hand's length about it: a sheer side may stand a little to one side of where it is seen)
        const near = [0, 0.12, 0.25].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => over(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4))));
        seen++, (off += y < Math.min(...near) - 0.25 || y > Math.max(...near) + 0.25 ? 1 : 0);
      }
      expect(off / seen, `${id} ${v}, ${look.id}: how much of it is seen more than 0.25 m from what stops one`).toBeLessThan(0.03);
      expect(high[1] - over(high[0], high[2]), `${id} ${v}, ${look.id}: how far one falls on its highest place`).toBeLessThan(0.35);
    }
  });
  it('keeps its outline from level to level', () => {
    for (const v of VARIANTS) {
      const look = LOOKS[(v + 1) % LOOKS.length], stone = stoneOf(v, 3), big = Math.max(...rockOf(id, v).size) * 1.02, [near, ...far] = LEVELS.map((lod) => ([0, 2] as const).map((a) => outline(drawn(id, v, stone, look, lod).b, a, big)));
      far.forEach((g, i) => g.forEach((o, a) => expect(apart(near[a], o), `${id} ${v}, ${look.id}, level ${i + 1} from ${a ? 'the side' : 'the front'}`).toBeLessThan(0.05)));
    }
  });
});

describe('rocks', () => {
  it('are of life\'s sizes, in the ranges their forms give, and each variant is another', () => {
    for (const f of FORMS) {
      const seen = VARIANTS.map((v) => rockOf(f.id, v).size);
      for (const s of seen) s.forEach((w, a) => (expect(w).toBeGreaterThanOrEqual(f.size[a][0] - 1e-9), expect(w).toBeLessThanOrEqual(f.size[a][1] + 1e-9)));
      expect(new Set(seen.map(String)).size, f.id).toBe(ROCK_VARIANTS);
    }
  });
  it('take up the same room whoever asks, whatever they are of and however they are drawn', () => {
    const was = FORMS.map((f) => JSON.stringify(rockOf(f.id, 1)));
    for (const f of FORMS) for (const look of [LOOKS[0], LOOKS[5]]) rockMesh(f.id, 1, 'lava', { look, lod: 2 });
    expect(FORMS.map((f) => JSON.stringify(rockOf(f.id, 1)))).toEqual(was);
  });
  it('do not depend on what was asked for before', () => {
    const look = LOOKS[1], ask = (id: string): number[] => {
      const { b } = drawn(id, 2, 'limestone', look, 1);
      return [...b.position, ...b.normal, ...b.uv, ...b.color, ...b.index!];
    }, first = FORMS.map((f) => ask(f.id)), again = [...FORMS].reverse().map((f) => ask(f.id)).reverse();
    expect(again).toEqual(first);
  });
  it('are drawn otherwise by another look and in another stone', () => {
    const at = (look: number, stone: string): string => String(drawn('crag', 0, stone, LOOKS[look], 1).b.position.slice(0, 60));
    expect(new Set([at(0, 'granite'), at(0, 'slate'), at(0, 'basalt'), at(4, 'granite'), at(5, 'granite')]).size).toBe(5);
  });
  it('lose their beds and joints once they lie about, and keep their colour', () => {
    for (const stone of STONES) for (const id of ['boulder', 'slab', 'crag']) {
      const { stone: paint } = rockMesh(id, 0, stone, { look: LOOKS[0], lod: 2 }).paints;
      expect(paint.color).toBe(surfaceInfo(stone).color);
      expect(paint.surface).toBe(id === 'crag' || stone === 'slate' || stone === 'lava' ? stone : 'fieldstone');
    }
  });
  it('leave of a cliff in the sea a tower that thins as it goes up, with a broken head', () => {
    for (const v of VARIANTS) {
      const { size: [, H] } = rockOf('stack', v), { b } = drawn('stack', v, 'chalk', LOOKS[0], 0), wide = (from: number, to: number): number => {
        const x: number[] = [], z: number[] = [];
        for (let i = 0; i < b.position.length; i += 3) if (b.position[i + 1] > H * from && b.position[i + 1] < H * to) x.push(b.position[i]), z.push(b.position[i + 2]);
        return (Math.max(...x) - Math.min(...x)) * (Math.max(...z) - Math.min(...z));
      };
      expect(wide(0.8, 0.95), `${v}`).toBeLessThan(0.75 * wide(0.25, 0.45)), expect(rockOf('stack', v).tops, `${v}`).toEqual([]);
    }
  });
  it('let a man through an arch', () => {
    for (const v of VARIANTS) {
      const { size, solids } = rockOf('arch', v), { b } = drawn('arch', v, 'sandstone', LOOKS[0], 0);
      let free = 0;
      for (let i = 0; i < 80; i++) {
        const x = ((i + 0.5) / 80 - 0.5) * size[0];
        let shut = false;
        for (let k = 0; k < 12 && !shut; k++) {
          const z = ((k + 0.5) / 12 - 0.5) * size[2] * 1.05;
          shut = [0.3, 1.1, 2, 2.4].some((y) => stopped(solids, x, y, z) || stretches(b, x, z).some(([t, u]) => y < t && y > u));
        }
        if (!shut) free += size[0] / 80;
      }
      expect(free, `arch ${v}`).toBeGreaterThan(size[0] * 0.25);
    }
  });
  it('float as ice does, seven or so parts in eight under the water', () => {
    for (const v of VARIANTS) for (const look of [LOOKS[1], LOOKS[5]]) {
      const { size } = rockOf('iceberg', v), { b } = drawn('iceberg', v, 'granite', look, 1);
      let over = 0, under = 0;
      for (let i = 0; i < 24; i++) for (let k = 0; k < 24; k++) for (const [t, u] of stretches(b, ((i + 0.5) / 24 - 0.5) * size[0] * 1.3, ((k + 0.5) / 24 - 0.5) * size[2] * 1.3)) (over += Math.max(0, t) - Math.max(0, u)), (under += Math.min(0, t) - Math.min(0, u));
      expect(under / (over + under), `iceberg ${v}, ${look.id}`).toBeGreaterThan(0.8);
      expect(under / (over + under), `iceberg ${v}, ${look.id}`).toBeLessThan(0.93);
    }
  });
  it('lay stone on them in metres', () => {
    const { b } = drawn('tor', 1, 'granite', LOOKS[0], 0);
    let flat = 0, all = 0;
    for (let t = 0; t < b.index!.length; t += 3) {
      const c = crossed(cornersOf(b, t)), [i, j, k] = [0, 1, 2].map((e) => b.index![t + e] * 2), u = b.uv;
      (all += Math.sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2)), (flat += Math.abs((u[j] - u[i]) * (u[k + 1] - u[i + 1]) - (u[k] - u[i]) * (u[j + 1] - u[i + 1])));
    }
    expect(flat / all).toBeGreaterThan(0.75);
    expect(flat / all).toBeLessThanOrEqual(1.001);
  });
});

describe('a rock that bears ore', () => {
  const bearing = ORES.flatMap((o) => ['boulder', 'crag', 'outcrop', 'tor'].map((form, i) => ({ ore: o.id, form, stone: o.in[i % o.in.length][0] })));
  it.each(bearing)('$form of $stone with $ore: is shut, keeps its size, and shows it from every side', ({ ore, form, stone }) => {
    for (const v of VARIANTS) {
      const lod = LEVELS[v % 3], look = LOOKS[(v + form.length) % LOOKS.length], plain = rockMesh(form, v, stone, { look, lod }), m = rockMesh(form, v, stone, { look, lod, ore }), { parts } = m.groups[0], what = `${form} ${v}, ${ore}, ${look.id}, level ${lod}`, { size } = rockOf(form, v);
      expect(Object.keys(parts)).toEqual(ore === 'tin' ? ['stone', 'ore', 'vein'] : ['stone', 'ore']), expect(Object.keys(m.paints)).toEqual(Object.keys(parts));
      expect(Object.values(parts).reduce((s, b) => s + b.index!.length / 3, 0)).toBe(m.triangles);
      expect(m.triangles, what).toBeLessThanOrEqual(lod === 2 ? 450 : plain.triangles * 1.6 + 1500);
      // (its parts together are one skin still: each edge gone along once each way)
      const edges = new Set<string>(), seen = [0, 0, 0, 0, 0, 0, 0, 0];
      let twice = 0, open = 0, area = 0, shows = 0;
      for (const [name, b] of Object.entries(parts)) {
        expect(b.color.every((c) => c > 0 && c <= 1), `colour of ${what}`).toBe(true);
        expect([...b.position, ...b.normal, ...b.uv].every(Number.isFinite), what).toBe(true), expect(b.normal.length).toBe(b.position.length), expect(b.color.length).toBe(b.position.length);
        for (let t = 0; t < b.index!.length; t += 3) {
          const q = cornersOf(b, t), c = crossed(q), a = Math.sqrt(c[0] ** 2 + c[1] ** 2 + c[2] ** 2);
          for (let k = 0; k < 3; k++) {
            const e = `${q[k]}>${q[(k + 1) % 3]}`;
            edges.has(e) ? twice++ : edges.add(e);
          }
          if (Math.min(q[0][1], q[1][1], q[2][1]) < 0) continue;
          area += a;
          if (name === 'stone') continue;
          shows += a;
          // (as wide as it is to an eye far off that way, whatever stands before it)
          for (let i = 0; i < 8; i++) seen[i] += Math.max(0, c[0] * Math.cos((i * Math.PI) / 4) + c[2] * Math.sin((i * Math.PI) / 4)) / 2;
        }
      }
      for (const e of edges) if (!edges.has(e.split('>').reverse().join('>'))) open++;
      expect([open, twice], `edges open and gone twice, ${what}`).toEqual([0, 0]);
      expect(shows / area, `how much of it is ore, ${what}`).toBeGreaterThan(0.004), expect(shows / area, what).toBeLessThan(0.36);
      expect(Math.min(...seen) / (Math.sqrt(size[0] * size[2]) * size[1]), `ore seen from the side it is least seen from, ${what}`).toBeGreaterThan(0.001);
      expect(rockOf(form, v).size).toBe(size);
    }
  });
  it('is told from plain rock by its colour, and stands as the plain one does', () => {
    const lum = (hex: string): number[] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    for (const { ore, form, stone } of bearing) {
      const m = rockMesh(form, 2, stone, { look: LOOKS[1], lod: 1, ore }), b = lum(surfaceInfo(stone).color);
      // (tin by the quartz it lies in)
      expect(Math.hypot(...lum((m.paints.vein ?? m.paints.ore).color).map((v, k) => v - b[k])), `${ore} in ${stone}`).toBeGreaterThan(60);
      const wide = (x: Buffers[], k: number): number[] => x.reduce(([lo, hi], q) => q.position.reduce(([l, h], v, i) => (i % 3 === k ? [Math.min(l, v), Math.max(h, v)] : [l, h]), [lo, hi]), [Infinity, -Infinity]);
      for (const k of [0, 1, 2]) wide(Object.values(m.groups[0].parts), k).forEach((v, i) => expect(Math.abs(v - wide(Object.values(rockMesh(form, 2, stone, { look: LOOKS[1], lod: 1 }).groups[0].parts), k)[i])).toBeLessThan(ore === 'flint' ? 0.25 : 1e-6));
    }
    expect(() => rockMesh('crag', 0, 'granite', { look: LOOKS[1], ore: 'gold' })).toThrow(/no ore "gold": there are copper, tin, iron, flint/);
  });
});
describe('a form of one\'s own', () => {
  const mine: RockForm = { id: 'test-idol', label: 'Idol', says: 'Something somebody left', layer: 'rocks', size: [[1, 1.4], [2, 3], [1, 1.4]], sunk: 0.1, like: 'tor' };
  afterAll(() => void ROCKS.splice(0, ROCKS.length, ...FORMS));
  it('is shaped as the one it is like, or by a maker of its own, and is taken once', () => {
    registerRock(mine);
    expect(rockForm(mine.id)).toBe(mine);
    expect(rockOf(mine.id, 0).size[1]).toBeGreaterThanOrEqual(2);
    expect(drawn(mine.id, 0, 'granite', LOOKS[1], 1).triangles).toBeGreaterThan(50);
    expect(() => registerRock(mine)).toThrow(/twice/);
    const box = rockMesh('cobble', 0, 'granite', { look: LOOKS[1], lod: 2 });
    registerRock({ ...mine, id: 'test-own' }, () => box);
    expect(rockMesh('test-own', 3, 'granite', { look: LOOKS[1] })).toBe(box);
    expect(() => rockOf('no such rock', 0)).toThrow();
  });
});
