// The slow work that is not drawing, off the page's own thread: a request made into land, a road found, a map painted. It keeps
// the land it made, so that what is asked of that land later need not bring it along.
import { derive, landFrom, packLand, plan, PlanError, routeFor, shape, withGone, withWorks, type GameData, type Land, type Model, type Report, type Request, type Route, type RouteOptions, type V2, type Work } from '../../src';
import { washes, type MapStyle, type Washes } from './map';

export interface Asks {
  shape: { ask: { request: Request; gone?: Model['gone'] }; gives: { land: Uint8Array; game: GameData; report: Report; took: number } };
  /** The land that what is asked next is about, where this has another by now or none. */
  take: { ask: { land: Uint8Array }; gives: null };
  /** Other works on the land it has. */
  change: { ask: { works: Work[]; gone: Model['gone'] }; gives: GameData };
  route: { ask: { from: V2; to: V2; o: RouteOptions }; gives: Route | null };
  map: { ask: { style: MapStyle; long: number }; gives: Washes };
}
export type Told = { id: number; tell: [share: number, what: string] } | { id: number; gives: unknown } | { id: number; failed: string; conflicts?: string[] };

let land: Land | null = null;
const has = (): Land => {
  if (!land) throw new Error('there is no land yet');
  return land;
};
type Does = { [K in keyof Asks]: (ask: Asks[K]['ask'], tell: (share: number, what: string) => void) => Asks[K]['gives'] };
const does: Does = {
  shape({ request, gone }, tell) {
    const from = performance.now(), { model, report } = plan(request);
    land = shape({ ...model, gone: gone ?? [] }, { tell: (share, what) => tell(share * 0.92, what) });
    tell(0.93, 'naming what is worth a name');
    const game = derive(land);
    return { land: packLand(land), game, report, took: performance.now() - from };
  },
  take: ({ land: l }) => ((land = landFrom(l)), null),
  change: ({ works, gone }) => derive((land = withGone(withWorks(has(), works).land, gone).land)),
  route: ({ from, to, o }) => routeFor(has(), from, to, o),
  map: ({ style, long }) => washes(has(), style, long),
};
const lists = (v: unknown, out = new Set<ArrayBuffer>()): Set<ArrayBuffer> => {
  if (ArrayBuffer.isView(v)) out.add(v.buffer as ArrayBuffer);
  else if (v && typeof v === 'object' && !Array.isArray(v)) for (const x of Object.values(v)) lists(x, out);
  return out;
};
const here = globalThis as unknown as { onmessage: (e: { data: { id: number; kind: keyof Asks; ask: never } }) => void; postMessage: (m: Told, hand?: ArrayBuffer[]) => void };
here.onmessage = ({ data: { id, kind, ask } }) => {
  try {
    const gives = does[kind](ask, (share, what) => here.postMessage({ id, tell: [share, what] }));
    here.postMessage({ id, gives }, [...lists(gives)]);
  } catch (e) {
    here.postMessage({ id, failed: (e as Error).message ?? String(e), ...(e instanceof PlanError ? { conflicts: e.conflicts } : {}) });
  }
};
