// Trees of the look `faceted` whose boughs are seen from below: open under the crown, as tall and as wide as before, and closed for the sun.
import { describe, expect, it } from 'vitest';
import { GROWERS, SPECIES } from '../src/flora/registry';
import '../src/flora/trees';
import { treeOf } from '../src/flora/trees/grow';
import { lookOf } from '../src/look';

const look = lookOf('faceted'), LODS = [0, 1, 2] as const, by = (id: string) => SPECIES.find((s) => s.id === id)!;
const mesh = (id: string, v: number, lod: 0 | 1 | 2, shade: boolean, as = look) => GROWERS[by(id).form].mesh(by(id), v, { look: as, lod, shade });
const points = (id: string, v: number, lod: 0 | 1 | 2, shade: boolean): [number, number, number][] => mesh(id, v, lod, shade).groups.flatMap((g) => Object.values(g.parts)).flatMap((p) => Array.from({ length: p.position.length / 3 }, (_, i): [number, number, number] => [p.position[i * 3], p.position[i * 3 + 1], p.position[i * 3 + 2]]));
/** How tall a tree is, and how far it reaches. */
const span = (all: [number, number, number][]) => ({ high: Math.max(...all.map((p) => p[1])), wide: Math.max(...all.map((p) => Math.hypot(p[0], p[2]))) });

describe('boughs that show', () => {
  it('stay within the triangles of a tree of this look, every variant', () => {
    const over: string[] = [];
    // (a joshua tree was over it before, and has no boughs that were hidden)
    for (const s of SPECIES.filter((s) => GROWERS[s.form].mesh === GROWERS[by('oak').form].mesh && s.id !== 'joshua')) for (const lod of LODS) for (const v of [0, 1, 2, 3, 4]) { const n = mesh(s.id, v, lod, false).triangles; if (n > [2600, 900, 140][lod]) over.push(`${s.id} ${v} at ${lod}: ${n}`); }
    expect(over).toEqual([]);
  });
  it('leaves room under the crown of a tree with boughs, from near and from afar', () => {
    for (const id of ['oak', 'maple', 'beech', 'linden', 'ash', 'apple', 'cherry']) for (const lod of LODS) {
      let more = 0;
      for (const v of [0, 1, 2, 3]) {
        const t = treeOf(by(id), v), low = (shade: boolean) => {
          // the lowest leaf over a ring round the trunk: what is under it is open to the eye
          const ring = points(id, v, lod, shade).filter((p) => { const c = t.axis(p[1]), r = Math.hypot(p[0] - c[0], p[2] - c[2]) / t.crown; return r > 0.3 && r < 0.75; }).map((p) => p[1] / t.height).sort((a, b) => a - b);
          return ring[Math.floor(ring.length * 0.1)] ?? 1;
        };
        more += low(false) - low(true);
      }
      expect(more / 4, `${id} at ${lod}`).toBeGreaterThan(0.03);
    }
  });
  it('is as tall and about as wide as the closed one', () => {
    for (const id of ['oak', 'maple', 'birch', 'olive']) for (const lod of LODS) for (const v of [0, 1, 2]) {
      const a = span(points(id, v, lod, false)), b = span(points(id, v, lod, true));
      expect(a.high / b.high, `${id} ${v} at ${lod}`).toBeCloseTo(1, 1), expect(Math.abs(a.wide / b.wide - 1), `${id} ${v} at ${lod}`).toBeLessThan(0.2);
    }
  });
  it('leaves a crown that weeps, stands in tiers, in a column or in plates as it is, and every other look', () => {
    for (const id of ['willow', 'spruce', 'poplar', 'cypress', 'cedar']) for (const lod of LODS) expect(mesh(id, 1, lod, false), id).toEqual(mesh(id, 1, lod, true));
    for (const as of ['real', 'lowpoly', 'toon'] as const) expect(mesh('oak', 1, 1, false, lookOf(as)), as).toEqual(mesh('oak', 1, 1, true, lookOf(as)));
  });
});
