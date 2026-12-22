// What a land has for somebody to stand on: how much of it is gentle, the largest level square, and how much of the dry ground
// can be walked to from there. For the survey and the tests of places; a game asks `src/game/`.
import { LAKE, NONE, SEA, type Land } from '../../src';

const slope = (degrees: number): number => Math.tan((degrees * Math.PI) / 180);
export interface Level {
  /** Share of the whole that water lies on, or a river. */
  wet: number;
  /** Share of the dry ground under 8 degrees. */
  gentle: number;
  /** The largest square of dry ground that is under 6 degrees everywhere: metres a side, and its middle. */
  side: number;
  at: [number, number];
  /** Share of the dry ground that one can walk to from there, no steeper than 32 degrees and through no water but a stream. */
  reach: number;
}
export function levelOf(land: Land): Level {
  const { nx, nz, cell, height, ice, body, lakes, model } = land, N = nx * nz, [w, d] = model.size, slopes = new Float32Array(N), wet = new Uint8Array(N), square = new Uint16Array(N), y = (k: number): number => height[k] + ice[k];
  for (let k = 0; k < N; k++) wet[k] = body[k] !== NONE && height[k] < (body[k] === SEA ? 0 : lakes[body[k] - LAKE].level) ? 1 : 0;
  for (const r of land.rivers) for (let q = 0; q < r.line.length; q++) {
    // (one wades through a stream, and not through a river)
    const R = Math.floor(r.width[q] / 2 / cell + 0.3), i = Math.round((r.line[q][0] + w / 2) / cell), j = Math.round((r.line[q][1] + d / 2) / cell);
    if (r.width[q] > 9) for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < nz) wet[(j + b) * nx + i + a] = 1;
  }
  let dry = 0, gentle = 0, best = 0, to = 0;
  for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    const s = (slopes[k] = Math.hypot(y(k + 1) - y(k - 1), y(k + nx) - y(k - nx)) / 2 / cell);
    if (wet[k]) continue;
    dry++;
    if (s < slope(8)) gentle++;
    if (s < slope(6)) square[k] = 1 + Math.min(square[k - 1], square[k - nx], square[k - nx - 1]);
    if (square[k] > best) (best = square[k]), (to = k);
  }
  const from = to - Math.floor(best / 2) * (nx + 1), all = best ? [from] : [], seen = new Uint8Array(N);
  if (best) seen[from] = 1;
  for (const k of all) for (const q of [k - 1, k + 1, k - nx, k + nx]) {
    const i = q % nx, j = (q / nx) | 0;
    if (!seen[q] && i > 0 && j > 0 && i < nx - 1 && j < nz - 1 && !wet[q] && slopes[q] < slope(32)) (seen[q] = 1), all.push(q);
  }
  const inner = (nx - 2) * (nz - 2);
  return { wet: 1 - dry / inner, gentle: gentle / Math.max(1, dry), side: best * cell, at: [(from % nx) * cell - w / 2, ((from / nx) | 0) * cell - d / 2], reach: all.length / Math.max(1, dry) };
}
/** What is wrong with a land whatever it is of. */
export function faultsOf(land: Land): string[] {
  const out: string[] = [], bad = land.height.findIndex((v) => !Number.isFinite(v));
  if (bad >= 0) out.push(`no height at point ${bad}`);
  if (!(land.high > land.low)) out.push('flat as a table');
  if (land.model.kinds.length && land.kind.some((k) => k >= land.model.kinds.length)) out.push('country of no kind');
  for (const r of land.rivers) for (let i = 1; i < r.level.length; i++) if (r.level[i] > r.level[i - 1] + 0.01) {
    out.push(`${r.id} runs uphill`);
    break;
  }
  return out;
}
