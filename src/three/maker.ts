// A maker that has its jobs done in workers, so that a frame's time goes to nothing but drawing. Whoever asks cannot tell
// it from the one that does them here, but for the time it takes.
import type { Land } from '../land';
import { packLand } from '../land/pack';
import { changeFrom, goesByLand, isOwn, makeHere, Queue, type Answer, type Job, type JobKind, type Maker } from '../make';

/** What of a worker is needed here: a browser's own has it, and one of node's put behind the same names. */
export interface WorkerLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message' | 'error' | 'messageerror', does: (e: Event) => void): void;
  removeEventListener?(type: 'message' | 'error' | 'messageerror', does: (e: Event) => void): void;
  terminate(): void;
}
/**
 * One worker, some, or a function that makes one, and it may be asked for several: `() => new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' })`, where `env.worker.ts` is a file of the game's own that holds
 * `import 'flexenv/worker'`. (A bundler finds a file by its path: the package's name in place of it is not found while one works with `vite dev`.)
 */
export type Workers = WorkerLike | readonly WorkerLike[] | (() => WorkerLike);
export interface AwayOptions {
  /** How many workers; left out, as many as the machine has cores to spare, four at the most. Only for a maker that is given a function that makes one. */
  workers?: number;
  /** Told when a worker does not work (its file is not where it was said to be, or a policy forbids it); the jobs are done on this thread from then on. */
  onFail?: (why: string) => void;
}
/**
 * How many jobs a worker has at once: one it does and one that waits, so that it is never idle while an answer is on its way. Of those that are done in a few milliseconds more: answers are taken between frames, and where
 * a frame is slow two of them would leave it idle for most of it. (Not many more, for what is sent cannot be called back when the eye turns.)
 */
const HELD = 2, QUICK = new Set<JobKind>(['strew', 'strewn', 'sheets', 'water', 'rim']), sizeOf = (kind: JobKind): number => (QUICK.has(kind) ? 0.25 : 1);
/** Workers that somebody has at work, and the number of the last job of all: two that took turns with one would take each other's answers for their own. */
const atWork = new WeakSet<WorkerLike>();
let number = 0;

/** A `Maker` whose jobs are done by workers that run `flexenv/worker`. Those a function made go with it. Those that were given are whoever's gave them: they are left as they are when it is disposed of, and may be given to the next. */
export function makeAway(worker: Workers, land: Land, o: AwayOptions = {}): Maker {
  type Sent = Job & { age: number; id: number };
  const queue = new Queue(), spare = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 2)), made = typeof worker === 'function', hands: { w: WorkerLike; has: Map<number, Sent>; much: number; leave: () => void }[] = [];
  // (what a project draws itself no worker knows of)
  const mine = makeHere(land, () => performance.now());
  let age = 0, here: Maker | null = null, over = false, called = false, telling = 0;
  const send = (h: (typeof hands)[number], j: Job): void => {
    const s: Sent = { ...j, age, id: number++ };
    h.has.set(s.id, s), (h.much += sizeOf(s.kind)), h.w.postMessage({ id: s.id, kind: s.kind, ask: s.ask });
  };
  const feed = (): void => {
    for (;;) {
      // (each goes to whoever has least to do, or the nearest of them would wait behind one another)
      const h = hands.reduce((a, b) => (b.much < a.much ? b : a)), j = h.much < HELD ? queue.next() : undefined;
      if (!j) return;
      send(h, j);
    }
  };
  const soon = (): void => {
    if (called) return;
    (called = true), queueMicrotask(() => ((called = false), over || here || feed()));
  };
  const broken = (why: string): void => {
    if (here || over) return;
    (o.onFail ?? ((w) => console.warn(`flexenv: a worker does not work, so its jobs are done on the page's own thread (${w})`)))(why);
    here = makeHere(land, () => performance.now());
    for (const h of hands) {
      for (const j of h.has.values()) queue.add(j);
      h.leave();
    }
    hands.length = 0;
    for (const j of queue.clear()) void here.ask(j.kind, j.ask, j.near).then(j.give as never, j.fail);
  };
  const packed = packLand(land), take = (w: WorkerLike): void => {
    if (atWork.has(w)) throw new Error('flexenv: this worker is at work for another view. Give each its own, or a function that makes them');
    const hears: ['message' | 'error' | 'messageerror', (e: Event) => void][] = [], hear: WorkerLike['addEventListener'] = (type, does) => (hears.push([type, does]), w.addEventListener(type, does));
    const h: (typeof hands)[number] = { w, has: new Map(), much: 0, leave: () => (atWork.delete(w), made ? w.terminate() : hears.forEach(([type, does]) => w.removeEventListener?.(type, does))) };
    hear('message', (e) => {
      const { data: a } = e as MessageEvent<Answer>;
      const j = h.has.get(a.id);
      if (!j || over || here) return;
      h.has.delete(a.id), (h.much -= sizeOf(j.kind));
      // (what was made of a land that is another now is made again)
      if (j.age !== age && goesByLand(j.kind)) queue.add(j);
      else {
        a.failed !== undefined ? j.fail(new Error(a.failed)) : j.give(a.gives as never);
        telling++, queueMicrotask(() => queueMicrotask(() => telling--));
      }
      feed();
    });
    hear('error', (e) => broken((e as ErrorEvent).message || 'it could not be started'));
    hear('messageerror', () => broken('it sent what cannot be read'));
    atWork.add(w), hands.push(h), w.postMessage({ land: packed });
  };
  if (!made) for (const w of Array.isArray(worker) ? (worker as readonly WorkerLike[]) : [worker as WorkerLike]) take(w);
  else for (let n = 0; n < Math.max(1, o.workers ?? spare) && !here; n++) {
    let w: WorkerLike;
    try {
      w = (worker as () => WorkerLike)();
    } catch (e) {
      // (some browsers say at once that a page may have none, and do not wait for its file)
      broken(String(e));
      break;
    }
    take(w);
  }
  // (none at all)
  if (!hands.length) here ??= makeHere(land, () => performance.now());
  return {
    ask(kind, ask, near) {
      if (here) return here.ask(kind, ask, near);
      if (isOwn(kind, ask)) return mine.ask(kind, ask, near);
      return new Promise((give, fail) => (queue.add({ kind, ask, near, give, fail }), soon()));
    },
    run(until) {
      mine.run(until);
      if (here) here.run(until);
      else queue.sort(), feed();
    },
    change(l) {
      if (l === land) return;
      const told = changeFrom(land, l);
      (land = l), age++;
      if (here) here.change(l);
      else for (const h of hands) h.w.postMessage(told);
    },
    get waiting() {
      return mine.waiting + (here ? here.waiting : hands.reduce((s, h) => s + h.has.size, queue.length + telling));
    },
    dispose() {
      (over = true), mine.dispose(), here?.dispose(), queue.clear(), hands.forEach((h) => (h.leave(), h.has.clear())), (hands.length = 0);
    },
  };
}
