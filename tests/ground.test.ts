// What is walked, what is drawn of it and the water on it say the same, at every level and across every cut.
import { describe, expect, it } from 'vitest';
import { groundAt, groundMesh, heightAt, LATTICE, levelAt, now, plan, rectangle, riverAt, shape, stateOf, tileOf, tilesFor, topLevel, waterAt, waterMesh, type Buffers, type Land, type Tile, type V2, type Work } from '../src';
import { bodyAt, latticeOf, rimmedOf } from '../src/land/sample';
import { groundTile } from '../src/mesh/tile';
import { landOf } from './support/lands';
import { corners, drawn, fall, madeLand, mid, shore, up, vale } from './support/made';

const built: Work[] = [
  { id: 'road', kind: 'way', line: [[-150, -90], [-90, -60], [-40, -48], [40, -52], [90, -40], [120, 10], [125, 80]], width: 5, skirt: { slope: 30 }, surface: 'track', grade: 0.12 },
  { id: 'pad', kind: 'level', outline: rectangle([-80, 20], 24, 16, 0.4), skirt: { slope: 33 } },
  { id: 'cellar', kind: 'pit', outline: rectangle([-80, 20], 7, 5, 0.4), depth: 2.5 },
  { id: 'terrace', kind: 'level', outline: rectangle([95, 90], 26, 14, 1.2), skirt: 0, wall: 'limestone' },
  { id: 'step', kind: 'level', outline: rectangle([70, 100], 16, 12, 1.2), skirt: 0, wall: 'limestone' },
  { id: 'pond', kind: 'pool', outline: rectangle([-120, 100], 18, 12, 0.3), depth: 1.5, edge: 3 },
  // (straight along the lattice, on tile borders and through them)
  { id: 'square', kind: 'pit', outline: rectangle([-128, -128], 8, 6), depth: 3 },
  { id: 'small', kind: 'pit', outline: rectangle([-20.3, 100.4], 0.6, 0.5, 0.2), depth: 1 },
];
const land = vale(built), sea = shore(), ground = (l: Land, t: Tile): Buffers => groundMesh(l, t, { skirt: 0 }).groups[0].parts.ground;
const tilesOf = (l: Land, level: number): Tile[] => {
  const s = LATTICE * l.step * 2 ** level, out: Tile[] = [], n = Math.ceil(l.model.size[0] / 2 / s);
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) out.push({ level, i, j });
  return out;
};

describe('the ground', () => {
  it('is walked where it is drawn: over cuts, floors, works and river beds', () => {
    for (const l of [land, sea]) {
      let worst = 0, many = 0, least = Infinity;
      for (const t of tilesOf(l, 0)) {
        const b = ground(l, t);
        for (let k = (t.i + t.j) & 7; k < b.index!.length / 3; k += l === land && t.i < 2 && t.i > -4 ? 3 : 16) {
          const p = corners(b, k * 3), a = up(p);
          least = Math.min(least, a);
          if (a < 1e-5) continue;
          // (a place in each corner of it and its middle)
          for (const w of [[1 / 3, 1 / 3], [0.96, 0.02], [0.02, 0.96], [0.02, 0.02]]) {
            const at = [0, 1, 2].map((e) => p[0][e] * w[0] + p[1][e] * w[1] + p[2][e] * (1 - w[0] - w[1]));
            (worst = Math.max(worst, Math.abs(groundAt(l, at[0], at[2]) - at[1]))), many++;
          }
        }
      }
      expect(many).toBeGreaterThan(10000);
      expect(worst).toBeLessThan(2e-3);
      expect(least).toBeGreaterThan(-1e-9);
    }
  });
  it('gives the same to one who asks once and to one who keeps asking', () => {
    const a = vale(built), b = vale(built);
    for (const t of tilesOf(b, 0)) tileOf(b, t);
    for (let i = 0; i < 3000; i++) {
      const x = ((i * 37.77) % 500) - 250, z = ((i * 91.13) % 500) - 250;
      expect(groundAt(a, x, z)).toBe(groundAt(b, x, z));
    }
  });
  it('meets itself at the edges of tiles, and hangs a skirt as deep as the crack to the levels beside it', () => {
    for (const level of [0, 1, 2]) {
      const a = tileOf(land, { level, i: 0, j: -1 }), b = tileOf(land, { level, i: 1, j: -1 }), m = LATTICE + 1;
      if (level < 2) for (let q = 0; q < m; q++) expect(a[q * m + LATTICE]).toBe(b[q * m]);
    }
    for (const l of [land, sea]) for (const level of [0, 1]) for (const t of tilesOf(l, level).filter((q) => (q.i * 3 + q.j) % 3 === 0)) {
      const b = groundMesh(l, t).groups[0].parts.ground, own = tileOf(l, t), s = l.step * 2 ** level, m = LATTICE + 1, x1 = (t.i + 1) * LATTICE * s, n = own.length;
      let hang = Infinity;
      // the skirt of its side to the east, as it hangs under each point of the edge
      for (let k = n; k < b.position.length / 3; k++) {
        const j = (b.position[k * 3 + 2] - t.j * LATTICE * s) / s;
        if (b.position[k * 3] === x1 && Number.isInteger(j) && j > 0 && j < LATTICE && b.position[k * 3 + 1] < own[j * m + LATTICE] - 0.05) hang = Math.min(hang, own[j * m + LATTICE] - b.position[k * 3 + 1]);
      }
      const coarse = latticeOf(l, level + 1, ((t.i + 1) * LATTICE) / 2, (t.j * LATTICE) / 2, 1, LATTICE / 2 + 1);
      expect(Math.max(...Array.from({ length: m }, (_, q) => own[q * m + LATTICE] - (q & 1 ? (coarse[q >> 1] + coarse[(q >> 1) + 1]) / 2 : coarse[q >> 1])))).toBeLessThan(hang);
    }
  });
  it('knows where it slides to at the next level', () => {
    const t = { level: 0, i: 1, j: -1 }, b = ground(land, t), next = drawn(ground(land, { level: 1, i: 0, j: -1 }));
    for (let k = 0; k < 65 * 65; k += 13) {
      const y = next(b.position[k * 3], b.position[k * 3 + 2]);
      if (y.length) expect(Math.min(...y.map((v) => Math.abs(v - b.morph![k])))).toBeLessThan(1e-3);
    }
  });
  it('faces up at every level, and its shares add up', () => {
    for (const level of [0, 1, 2]) for (const t of tilesOf(land, level)) {
      const g = groundMesh(land, t).groups[0], b = g.parts.ground;
      expect(g.palette!.length).toBeLessThanOrEqual(8);
      const n = b.position.length / 3, all = Array.from({ length: n }, (_, k) => k);
      expect(all.every((k) => b.share!.subarray(k * 8, k * 8 + 8).reduce((s, v) => s + v, 0) === 255)).toBe(true);
      expect(all.every((k) => Math.abs(Math.hypot(...b.normal.subarray(k * 3, k * 3 + 3)) - 1) < 1e-3 && b.normal[k * 3 + 1] > 0)).toBe(true);
      expect(b.position.every(Number.isFinite)).toBe(true);
    }
  });
  it('has what was laid on it at every level, however little of a tile that is', () => {
    // (a place with more surfaces of its own than a tile has places for)
    const l = shape(plan({ place: 'coast', seed: 3, size: 512, works: [{ id: 'yard', kind: 'lay', outline: [[rectangle([40, -30], 10, 8, 0)]], surface: 'slate' }] }).model);
    for (let level = 0; level <= topLevel(l); level++) {
      const s = LATTICE * l.step * 2 ** level;
      expect(groundMesh(l, { level, i: Math.floor(40 / s), j: Math.floor(-30 / s) }).groups[0].palette, `level ${level}`).toContain('slate');
    }
  });
  it('is not noisy underfoot, and rougher on rock than on turf', () => {
    const plain = (soil: number): number => {
      const l = madeLand({ size: [256, 256], height: () => 20, soil });
      let s = 0;
      for (let i = 0; i < 4000; i++) s += Math.abs(groundAt(l, (i * 0.37) % 120, (i * 1.13) % 120) - groundAt(l, ((i * 0.37) % 120) + 1, (i * 1.13) % 120));
      return s / 4000;
    };
    expect(plain(1.5)).toBeLessThan(0.05), expect(plain(1.5)).toBeGreaterThan(0.002);
    expect(plain(0)).toBeGreaterThan(plain(1.5) * 2), expect(plain(0)).toBeLessThan(0.25);
  });
  it('goes on past the edge of the place without a step', () => {
    for (const z of [-200, 3, 150]) expect(Math.abs(heightAt(land, 256.01, z) - heightAt(land, 255.99, z))).toBeLessThan(0.05);
    // and where the land knows the country round it, that is what lies there
    const n = 65, cell = 32, beyond = { nx: n, nz: n, cell, height: Float32Array.from({ length: n * n }, (_, k) => 5 + ((k % n) - 32) * cell * 0.01), body: new Uint16Array(n * n), kind: new Uint8Array(n * n) };
    expect(heightAt({ ...land, beyond }, 400, 100)).toBeCloseTo(9, 0);
    expect(heightAt({ ...land, beyond }, 40, 100)).toBe(heightAt(land, 40, 100));
  });
  it('steps no more over the edge of the place than anywhere in it, on rock too', () => {
    // (how the rock is cut goes by how the ground lies, and at the edge that was told from one side: 2.9 m in one)
    const l = landOf({ place: 'valley', seed: 7, size: 512 }), most = (back: number): number => {
      const h = 256 - back;
      let worst = 0;
      for (let t = 0.5 - h; t < h; t++) for (const [x, z, a, b] of [[t, -h, 0, -1], [t, h, 0, 1], [-h, t, -1, 0], [h, t, 1, 0]]) {
        const y = [-3, -2, -1, 0, 1, 2, 3].map((d) => heightAt(l, x + a * d, z + b * d)), by = y.slice(1).map((v, i) => Math.abs(v - y[i]));
        worst = Math.max(worst, Math.max(by[2], by[3]) - Math.max(by[0], by[1], by[4], by[5]));
      }
      return worst;
    };
    expect(most(0)).toBeLessThan(1.3 * Math.max(most(12), most(30)));
  });
});

describe('tiles', () => {
  it('cover the place once, without a hole, and no two that touch are more than a level apart', () => {
    const big = landOf({ place: 'hills', seed: 3 }), half = big.model.size[0] / 2;
    for (const [eye, near] of [[[0, 60, 0], 96], [[-half + 3, 70, 12], 40], [[200, 400, -300], 150], [[5, 60, 5], 9], [[3 * half, 60, 0], 200]] as [[number, number, number], number][]) {
      const tiles = tilesFor(big, eye, near), cell = LATTICE * big.step, n = Math.round((half * 2) / cell), own = new Int32Array(n * n).fill(-1);
      tiles.forEach((t, q) => {
        const w = 2 ** t.level;
        for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) {
          const i = t.i * w + a + n / 2, j = t.j * w + b + n / 2;
          if (i < 0 || j < 0 || i >= n || j >= n) continue;
          expect(own[j * n + i]).toBe(-1), (own[j * n + i] = q);
        }
      });
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        expect(own[j * n + i]).toBeGreaterThanOrEqual(0);
        for (const q of [i ? j * n + i - 1 : -1, j ? (j - 1) * n + i : -1]) if (q >= 0) expect(Math.abs(tiles[own[q]].level - tiles[own[j * n + i]].level)).toBeLessThanOrEqual(1);
      }
      expect(Math.max(...tiles.map((t) => t.level))).toBeLessThanOrEqual(topLevel(big));
    }
  });
  it('hang their skirts from the tops of a wood down to the ground, or the sky shows between two levels of it', () => {
    const l = landOf({ place: 'jungle', seed: 5, size: 512 }), M = (LATTICE + 1) ** 2;
    let tall = 0, hung = 0;
    for (const t of tilesOf(l, 2)) {
      const { wood, position: at } = groundTile(l, t, { wood: true });
      // (the lattice, then the foot of each point of its edge: straight under it)
      for (let k = M; k < at.length / 3; k++) {
        expect(wood![k * 4 + 1], `${t.i}, ${t.j}: ${k}`).toBe(0), hung++;
      }
      for (let k = 0; k < M; k++) if (wood![k * 4 + 1]) tall++;
    }
    expect(tall).toBeGreaterThan(M), expect(hung).toBeGreaterThan(tilesOf(l, 2).length * 4 * LATTICE - 1);
  });
});

describe('water', () => {
  it('does not stand out over a drop beside it, however wide the squares it is told in', () => {
    const tarn = madeLand({ size: [256, 256], height: (x, z) => (x > 30 ? 40.6 - 8 * Math.min(4, x - 30) : 40.6 - 5 * Math.max(0, 1 - Math.hypot(x, z) / 28)), lakes: [{ id: 'tarn', at: [0, 0], level: 40 }] });
    let many = 0;
    for (const level of [0, 1, 2, 3]) for (const t of tilesOf(tarn, level)) {
      const b = waterMesh(tarn, t)?.groups[0].parts.water, p = b?.position;
      for (const v of p ? new Set(b.index) : []) many++, expect(40 - groundAt(tarn, p![v * 3], p![v * 3 + 2]), `level ${level} at ${p![v * 3]} ${p![v * 3 + 2]}`).toBeLessThan(5.2);
    }
    expect(many).toBeGreaterThan(1000);
  });
  it('is drawn where it stands, at its level, and nowhere over dry ground', () => {
    const wrong: string[] = [];
    for (const l of [land, sea]) for (const t of tilesOf(l, 0)) {
      const w = waterMesh(l, t), s = LATTICE * l.step, at = w ? drawn(w.groups[0].parts.water) : () => [];
      for (let k = 0; k < 900; k++) {
        const x = (t.i + ((k * 0.6180339) % 1)) * s, z = (t.j + ((k * 0.7548777) % 1)) * s, g = groundAt(l, x, z), wet = waterAt(l, x, z), y = at(x, z).filter((v) => v > g + 0.18);
        // (a hand's breadth is nothing at a bank)
        if (wet && wet.depth > 0.1 && !at(x, z).some((v) => Math.abs(v - wet.level) < 0.1)) wrong.push(`${wet.of} is not drawn at ${x}, ${z}`);
        for (const v of y) if (!wet || Math.abs(wet.level - v) > 0.12) wrong.push(`drawn ${v - g} m over the ground at ${x}, ${z}`);
      }
    }
    expect(wrong).toEqual([]);
  });
  it('says the same to one who asks once and to one who has asked for the ground there many times, its current as well', () => {
    // (a server that asks here and there, and a game that walks: whose tiles are made is no matter)
    const once: Land = { ...land }, often: Land = { ...land };
    let flows = 0;
    for (const r of land.rivers) for (let i = 4; i < r.line.length; i += 9) {
      const [x, z] = r.line[i], first = waterAt(once, x + 0.4, z - 0.3);
      for (let k = 0; k < 300; k++) groundAt(often, x + (k % 20) * 0.2 - 2, z + (k % 15) * 0.2 - 1.5);
      expect(waterAt(often, x + 0.4, z - 0.3), `${r.id} at ${i}`).toEqual(first);
      if (first && Math.hypot(...first.flow) > 0.01) flows++;
    }
    expect(flows).toBeGreaterThan(20);
  });
  it('lies flat to the last digit on a lake and the sea, and tells its depth over the drawn ground', () => {
    let many = 0, wrong = 0;
    for (const [l, whose, y] of [[land, 1, Math.fround(fall(150))], [sea, 0, 0]] as const) for (const level of [0, 1, 2]) for (const t of tilesOf(l, level)) {
      const b = waterMesh(l, t)?.groups[0].parts.water, h = tileOf(l, t), s = l.step * 2 ** level;
      for (let k = 0; b && k < b.whose!.length; k++) {
        const x = b.position[k * 3] / s - t.i * LATTICE, z = b.position[k * 3 + 2] / s - t.j * LATTICE;
        if (b.whose![k] !== whose) continue;
        many++;
        if (b.position[k * 3 + 1] !== y || (Number.isInteger(x) && Number.isInteger(z) && Math.abs(b.depth![k] - y + h[z * (LATTICE + 1) + x]) > 1e-4)) wrong++;
      }
    }
    expect(many).toBeGreaterThan(5000), expect(wrong).toBe(0);
  });
  it('runs down a river and never up, into the lake at the lake\'s level', () => {
    for (const [l, r] of [[land, land.rivers[0]], [land, land.rivers[1]], [sea, sea.rivers[0]]] as const) {
      let last = Infinity;
      for (const [x, z] of r.line) {
        const y = levelAt(l, x, z);
        // (where two meet it lies in the plane of the greater one)
        expect(y).toBeLessThanOrEqual(last + 0.02), (last = y);
        expect(waterAt(l, x, z), `${r.id} at ${x}, ${z}`).not.toBeNull();
      }
    }
    expect(waterAt(land, mid(150), 150)!.level).toBeCloseTo(fall(150), 3);
    const flow = waterAt(land, mid(40), 40)!.flow;
    expect(flow[1]).toBeGreaterThan(0.5);
  });
  it('steps down at a fall and stands deep under it', () => {
    const above = waterAt(sea, 0, -62)!, below = waterAt(sea, 0, -56)!;
    expect(above.level - below.level).toBeGreaterThan(20);
    expect(below.depth).toBeGreaterThan(2);
    const m = waterMesh(sea, { level: 0, i: 0, j: -1 })!.groups[0].parts, f = m.fall;
    let hi = -Infinity, lo = Infinity;
    for (let k = 1; k < f.position.length; k += 3) (hi = Math.max(hi, f.position[k])), (lo = Math.min(lo, f.position[k]));
    expect(hi).toBeCloseTo(29.8, 1), expect(lo).toBeLessThan(9.01);
    // and no other triangle stands on end
    const w = m.water;
    let steep = 0;
    for (let t = 0; t < w.index!.length; t += 3) {
      const y = corners(w, t).map((p) => p[1]);
      steep = Math.max(steep, Math.max(...y) - Math.min(...y));
    }
    expect(steep).toBeLessThan(1);
  });
  it('down many steps is no wider at the last than at the first', () => {
    const line: V2[] = [[-250, 0]], level = [100], falls: { at: number; pool: number }[] = [];
    for (let k = 0; k < 14; k++) falls.push({ at: line.length, pool: 2 }), line.push([-200 + k * 9, 0], [-198.5 + k * 9, 0]), level.push(level[level.length - 1] - 0.05, level[level.length - 1] - 5);
    line.push([250, 0]), level.push(level[level.length - 1] - 1);
    const l = madeLand({ height: (x) => 102 - 5 * Math.min(14, Math.max(0, Math.floor((x + 199) / 9) + 1)), rivers: [{ id: 'beck', line, level, width: 6, depth: 0.6, falls }] });
    for (const [x] of l.rivers[0].line) expect(riverAt(l, x, 0)!.width, `${x}`).toBeLessThanOrEqual(6 * 1.5 + 1e-6);
  });
  it('that shoots out over a ledge is one sheet from its lip to the last foot', () => {
    const steps = (ledge: number): Land => madeLand({ height: (x) => (x < 0 ? 30 : x < ledge ? 18 : 2), rivers: [{ id: 'beck', line: [[-200, 0], [0, 0], [1.5, 0], [ledge, 0], [ledge + 1.5, 0], [200, 0]], level: [31, 30.8, 19, 18.9, 3, 2.8], width: 8, depth: 0.6, speed: 5, falls: [{ at: 1, pool: 1 }, { at: 3, pool: 1 }] }] });
    const sheets = (l: Land): number[][] => {
      const { uv, position: p } = waterMesh(l, { level: 0, i: 0, j: 0 })!.groups[0].parts.fall, out: number[][] = [];
      for (let k = 0; k < p.length / 3; k++) (!uv![k * 2] && !uv![k * 2 + 1] && out.push([-Infinity, Infinity])), (out[out.length - 1] = [Math.max(out[out.length - 1][0], p[k * 3 + 1]), Math.min(out[out.length - 1][1], p[k * 3 + 1])]);
      return out.map((s) => s.map(Math.round));
    };
    expect(sheets(steps(5))).toEqual([[31, 3]]), expect(sheets(steps(30))).toEqual([[31, 19], [19, 3]]);
  });
  it('is not buried where a level is too coarse for a river', () => {
    for (const [l, r] of [[land, land.rivers[0]], [land, land.rivers[1]], [sea, sea.rivers[0]]] as const) for (const level of [1, 2, 3]) {
      const s = LATTICE * l.step * 2 ** level, of = new Map<string, [(x: number, z: number) => number[], (x: number, z: number) => number[]]>();
      let seen = 0, all = 0;
      for (let i = 4; i < r.line.length - 8; i++) {
        const [x, z] = r.line[i], a = Math.floor(x / s), b = Math.floor(z / s), k = `${a},${b}`;
        if (Math.abs(x) > 250 || Math.abs(z) > 250 || r.falls.some((f) => Math.abs(i - f.at) < 2 + (3 * l.step * 2 ** level) / 2) || heightAt(l, x, z) > r.level[i]) continue;
        if (!of.has(k)) {
          const t = { level, i: a, j: b }, w = waterMesh(l, t);
          of.set(k, [drawn(ground(l, t)), w ? drawn(w.groups[0].parts.water) : () => []]);
        }
        const [g, w] = of.get(k)!;
        all++;
        if (Math.max(-Infinity, ...w(x, z)) > Math.max(-Infinity, ...g(x, z))) seen++;
      }
      expect(all).toBeGreaterThan(20), expect(seen / all, `${r.id} at level ${level}`).toBeGreaterThan(0.97);
    }
  });
  it('keeps two waters apart: a lake stops at its lip, and the river that leaves it runs below it', () => {
    // a tarn at 20 m whose outlet goes down a slope, with the lake's raster lying over the first of it
    const l = madeLand({ size: [256, 256], height: (x, z) => (z < 0 ? 20.6 - 4 * Math.max(0, 1 - Math.hypot(x, z + 40) / 42) ** 0.5 : 20.6 - z * 0.12) + Math.abs(x) * 0.02, lakes: [{ id: 'tarn', at: [0, -40], level: 20 }], rivers: [{ id: 'out', line: [[0, 0], [0, 40], [0, 120]], level: [20, 15.2, 5.6], width: 5, from: 'tarn' }] });
    for (let z = 6; z < 110; z += 3) for (let x = -14; x <= 14; x += 2) expect(waterAt(l, x, z)?.of ?? 'out', `${x}, ${z}`).toBe('out');
    expect(waterAt(l, 0, -40)!.of).toBe('tarn');
    expect(waterAt(l, 0, 30)!.level).toBeCloseTo(16.4, 1);
    // ground behind a bank that is lower than the lake is dry, whatever the raster of bodies says
    const dyke = madeLand({ size: [256, 256], height: (x) => (Math.abs(x) < 6 ? 12 : x < 0 ? 5 : 6), lakes: [{ id: 'meer', at: [-60, 0], level: 10 }] });
    const behind = { ...dyke, body: dyke.body.map((b, k) => (k % dyke.nx > 63 && k % dyke.nx < 74 ? 2 : b)) };
    expect(waterAt(behind, -60, 0)!.depth).toBeGreaterThan(4);
    for (let x = 8; x < 30; x += 2) expect(waterAt(behind, x, 0)).toBeNull();
    expect(bodyAt(behind, 20, 0)).toBe(0);
  });
  it('comes up a beach with the tide, and a river with its flood', () => {
    const at = (state: object): never => ({ state: { tide: 0, flood: 0, ...state }, lying: { frozen: 0 } }) as never, high = at({ tide: 1.5 }), low = at({ tide: -1.5 });
    let shoreAt = (n: never): number => { let z = 60; while (z < 250 && !waterAt(sea, 100, z, n)) z += 0.25; return z; };
    const a = shoreAt(high), b = shoreAt(at({})), c = shoreAt(low);
    expect(a).toBeLessThan(b - 5), expect(c).toBeGreaterThan(b + 5);
    // (all the way: the raster of bodies ends sooner)
    expect(groundAt(sea, 100, a)).toBeCloseTo(1.5, 1);
    expect(waterAt(land, mid(0), 0, at({ flood: 0.4 }))!.level).toBeCloseTo(waterAt(land, mid(0), 0)!.level + 0.4, 5);
  });
  it('freezes with the moment: a lake before a river', () => {
    const cold = now(land.model, stateOf(land.model, { ice: 0.3 })), lake = waterAt(land, 10, 205, cold)!, river = waterAt(land, mid(0), 0, cold)!;
    expect(lake.ice).toBeGreaterThan(0.05), expect(river.ice).toBeLessThan(lake.ice);
    expect(waterAt(land, 10, 205)!.ice).toBe(0);
  });
  it('is fast enough to walk by', () => {
    const time = (f: () => void): number => { let best = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); f(); best = Math.min(best, performance.now() - t); } return best; };
    expect(time(() => { for (let i = 0; i < 20000; i++) heightAt(land, ((i * 37.77) % 500) - 250, ((i * 91.13) % 500) - 250); }) / 20).toBeLessThan(30);
    expect(time(() => void latticeOf(land, 0, 0, 0, 67, 67))).toBeLessThan(120);
    expect(rimmedOf(land, { level: 0, i: 0, j: 0 })).toBe(rimmedOf(land, { level: 0, i: 0, j: 0 }));
    expect(riverAt(land, mid(0), 0)!.river.id).toBe('main');
  });
});
