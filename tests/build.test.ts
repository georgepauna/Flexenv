// The shapes everything that stands is made of face outward, all round.
import { describe, expect, it } from 'vitest';
import type { P3 } from '../src';
import { Sink } from '../src/mesh/build';

/** The least, over all triangles, of how far the way it is wound agrees with the normals it is given. */
const agree = (s: Sink): number => {
  let least = Infinity;
  const at = (l: number[], i: number): P3 => [l[i * 3], l[i * 3 + 1], l[i * 3 + 2]];
  for (let t = 0; t < s.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(s.pos, s.idx[t + k])), n = [0, 1, 2].map((k) => at(s.nor, s.idx[t + k])), u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.sqrt(f[0] ** 2 + f[1] ** 2 + f[2] ** 2);
    if (l > 1e-9) for (const m of n) least = Math.min(least, (f[0] * m[0] + f[1] * m[1] + f[2] * m[2]) / l);
  }
  return least;
};
describe('a sink', () => {
  it('winds a pipe, a ball and a card the way they face', () => {
    const pipe = new Sink(), ball = new Sink(), card = new Sink();
    pipe.tube([[0, 0, 0], [0.2, 1, 0], [0.9, 2, 0.4], [2, 2.2, 1]], [0.3, 0.25, 0.2, 0], 7);
    ball.blob([1, 2, 3], 2, (w) => 1 + 0.2 * w[0]);
    card.card([0, 0, 0], [0, 1, 0], [1, 0, 0], 2, 1, undefined, 0.3);
    for (const s of [pipe, ball, card]) expect(agree(s)).toBeGreaterThan(0.4);
  });
});
