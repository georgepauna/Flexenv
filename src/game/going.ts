// How a land goes underfoot as it is now, with all that was built on it. Everything that looks for a way or a place over the
// whole of a land (`reach`, `routeFor`, `sitesFor`, the marks) reads this and never asks the ground itself, which would take a second.
import { inside, meets } from '../geom';
import { heightAt, waterAt } from '../land';
import type { Laid, Land } from '../land/types';
import { len, lerp } from '../maths';
import { otherThan } from '../scatter/works';
import { along, BRIDGE, BUILT, felt, shores, stamp, WAY, wildGoing, type Going } from './wild';

const laids = new WeakMap<Land, Going>();
/** The points of the raster whose ground or water a work may have changed. */
function touched(g: Going, { work: w, line, reaches, box }: Laid, f: (k: number) => void): void {
  if (w.kind === 'way' || w.kind === 'channel') (line ?? w.line).forEach((p, i) => stamp(g, p[0], p[1], w.width / 2 + Math.max(8, (w.kind === 'channel' ? w.sides + 4 : 5) + (reaches?.[i] ?? 0)), f));
  else if (w.kind === 'level' || w.kind === 'pit' || w.kind === 'pool' || w.kind === 'raise') for (let j = Math.max(0, Math.ceil((box[1] - g.z0) / g.cell)); j <= Math.min(g.nz - 1, Math.floor((box[3] - g.z0) / g.cell)); j++) for (let i = Math.max(0, Math.ceil((box[0] - g.x0) / g.cell)); i <= Math.min(g.nx - 1, Math.floor((box[2] - g.x0) / g.cell)); i++) f(j * g.nx + i);
}
/** The last land of one wild land that was asked about, as it was before bridges were laid over it: one more house in a town is reckoned where it stands and nowhere else. */
const lasts = new WeakMap<Float32Array, { laid: Laid[] } & Pick<Going, 'high' | 'deep' | 'wide' | 'built'>>();
export function goingOf(land: Land): Going {
  if (!land.laid.length) return wildGoing(land);
  let g = laids.get(land);
  if (g) return g;
  const wild = wildGoing(land), last = lasts.get(land.height), other = otherThan(last?.laid ?? [], land.laid), from = last && other ? last : wild;
  g = { ...wild, high: Float32Array.from(from.high), deep: Float32Array.from(from.deep), wide: Float32Array.from(from.wide), shore: new Float32Array(wild.shore.length), built: Uint8Array.from(from.built) };
  const { x0, z0, nx, cell, high, deep, wide, built } = g, redo = new Uint8Array(high.length), again = (k: number): void => {
    if (redo[k] !== 1) return;
    const x = x0 + (k % nx) * cell, z = z0 + ((k / nx) | 0) * cell, w = waterAt(land, x, z);
    (redo[k] = 2), (high[k] = heightAt(land, x, z));
    if (w) (deep[k] = Math.max(wide[k] ? deep[k] : 0, felt(w.depth, len(w.flow[0], w.flow[1])))), wide[k] && (high[k] = w.level);
    else if (!wide[k]) deep[k] = 0;
  };
  // (dug water that something was dug beside has run out, or stands again where that is gone; and so does what lies beside that)
  const news = [...(other ?? land.laid)];
  if (other) for (const l of news) for (const w of land.laid) if ((w.work.kind === 'pool' || w.wet) && meets(l.box, w.box) && !news.includes(w)) news.push(w);
  for (const l of news) touched(g, l, (k) => {
    if (!redo[k]) (redo[k] = 1), (high[k] = wild.high[k]), (deep[k] = wild.deep[k]), (wide[k] = wild.wide[k]), (built[k] = 0);
  });
  for (const l of land.laid) {
    const w = l.work;
    touched(g, l, again);
    if (w.kind === 'way' || w.kind === 'channel') {
      const line = l.line ?? w.line, wet = w.kind === 'channel' && w.water !== undefined;
      for (let i = 0; i + 1 < line.length; i++) along(g, line[i], line[i + 1], (k) => {
        if (!redo[k]) return;
        if (w.kind === 'way') built[k] = WAY;
        else if (wet) (deep[k] = Math.max(deep[k], w.depth)), (wide[k] = Math.max(wide[k], w.width));
      });
    } else if (w.kind === 'level' || w.kind === 'pit' || w.kind === 'pool') touched(g, l, (k) => {
      if (redo[k] && inside(w.outline, x0 + (k % nx) * cell, z0 + ((k / nx) | 0) * cell)) built[k] = BUILT;
    });
  }
  lasts.set(land.height, { laid: land.laid, high: Float32Array.from(high), deep: Float32Array.from(deep), wide: Float32Array.from(wide), built: Uint8Array.from(built) });
  // (over a river a way has left a gap in, a bridge is taken to stand)
  for (const l of land.laid) if (l.work.kind === 'way' && (l.work.over ?? 'gap') === 'gap' && l.line && l.ys) for (const c of l.crossings ?? []) {
    let gone = 0;
    for (let i = 0; i + 1 < l.line.length; i++) {
      const s = gone;
      gone += len(l.line[i + 1][0] - l.line[i][0], l.line[i + 1][1] - l.line[i][1]);
      if (gone >= c.from && s <= c.to) along(g, l.line[i], l.line[i + 1], (k, t) => ((built[k] = BRIDGE), (deep[k] = 0), (high[k] = lerp(l.ys![i], l.ys![i + 1], t))));
    }
  }
  shores(g), laids.set(land, g);
  return g;
}
