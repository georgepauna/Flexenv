// A round crown on a post: what stands for a species until its grower is written.
import { faceted, Sink } from '../mesh/build';
import { cos, sin, TAU } from '../maths';
import { hash, stream } from '../rng';
import type { Grower, Species } from './types';

export const unwritten = (id: string): Species => ({ id, label: id, says: '', tags: [], layer: 'trees', form: 'ball', height: [6, 12], spread: 0.6, girth: 0.05, clear: 0.3, warmth: [-10, 30], rain: [0, 1], damp: [0, 1], steep: 40, bark: 'bark', leaves: ['#6f8a3c', '#4f7030', '#b07a2c', null], leaf: 'oval', p: {} });
export const ball: Grower = {
  plant(s, variant) {
    const height = stream(hash(variant, s.id), 'size').range(...s.height);
    return { species: s.id, variant, height, trunk: (height * s.girth) / 2, crown: (height * s.spread) / 2, clear: height * s.clear, solids: s.layer === 'trees' ? [{ shape: 'cylinder', at: [0, 0, 0], radius: (height * s.girth) / 2, height: height * 0.7 }] : [] };
  },
  mesh(s, variant, o) {
    const p = ball.plant(s, variant), bark = new Sink(), leaf = new Sink(), sides = o.lod ? 5 : 8;
    for (let j = 0; j < 2; j++) for (let i = 0; i <= sides; i++) bark.vertex([cos((i / sides) * TAU) * p.trunk * (j ? 0.6 : 1), j * p.height * 0.7, sin((i / sides) * TAU) * p.trunk * (j ? 0.6 : 1)], [cos((i / sides) * TAU), 0, sin((i / sides) * TAU)], [i / sides, j * p.height * 0.7]);
    for (let i = 0; i < sides; i++) bark.tri(i, i + sides + 1, i + 1), bark.tri(i + 1, i + sides + 1, i + sides + 2);
    const cy = (p.height + p.clear) / 2, ry = (p.height - p.clear) / 2, rings = o.lod ? 4 : 7;
    leaf.moves = [0.3, 0.05, 0.5];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * TAU, b = (j / rings) * (TAU / 2), n: [number, number, number] = [cos(a) * sin(b), cos(b), sin(a) * sin(b)];
      leaf.vertex([n[0] * p.crown, cy + n[1] * ry, n[2] * p.crown], n, [i / sides, j / rings]);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) {
      const a = j * (sides + 1) + i;
      leaf.tri(a, a + 1, a + sides + 1), leaf.tri(a + 1, a + sides + 2, a + sides + 1);
    }
    const f = o.look.facet ? faceted : (b: ReturnType<Sink['buffers']>) => b, parts = { bark: f(bark.buffers()), leaves: f(leaf.buffers()) };
    return { groups: [{ name: s.id, layer: 'plant', parts }], paints: { bark: { color: '#5e4a38', kind: 'matte', surface: s.bark }, leaves: { color: s.leaves[1], kind: 'matte' } }, triangles: (bark.idx.length + leaf.idx.length) / 3, lod: o.lod };
  },
};
