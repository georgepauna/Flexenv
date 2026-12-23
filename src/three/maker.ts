// A maker that has its jobs done in workers, so that a frame's time goes to nothing but drawing. Whoever asks cannot tell
// it from the one that does them here, but for the time it takes.
import { packLand, type Land } from '../land';
import { changeFrom, goesByLand, isOwn, makeHere, Queue, type Answer, type Job, type Maker } from '../make';

/** What of a worker is needed here: a browser's own has it, and one of node's put behind the same names. */
export interface WorkerLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message' | 'error' | 'messageerror', does: (e: Event) => void): void;
  terminate(): void;
}
export interface AwayOptions {
  /** How many workers; left out, as many as the machine has cores to spare, four at the most. Only for a maker that is given a function that makes one. */
  workers?: number;
  /** Told when a worker does not work (its file is not where it was said to be, or a policy forbids it); the jobs are done on this thread from then on. */
  onFail?: (why: string) => void;
}
/** Jobs a worker has at once: one it does and one that waits, so that it is never idle while an answer is on its way. */
const HELD = 2;

/** `worker` is a worker that runs `flexenv/worker`, or a function that makes one: `() => new Worker(new URL('flexenv/worker', import.meta.url), { type: 'module' })`. */
export function makeAway(worker: WorkerLike | (() => WorkerLike), land: Land, o: AwayOptions = {}): Maker {
  type Sent = Job & { age: number; id: number };
  const queue = new Queue(), spare = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 2)), hands: { w: WorkerLike; has: Map<number, Sent> }[] = [];
  // (what a project draws itself no worker knows of)
  const mine = makeHere(land, () => performance.now());
  let number = 0, age = 0, here: Maker | null = null, over = false, called = false, telling = 0;
  const send = (h: (typeof hands)[number], j: Job): void => {
    const s: Sent = { ...j, age, id: number++ };
    h.has.set(s.id, s), h.w.postMessage({ id: s.id, kind: s.kind, ask: s.ask });
  };
  const feed = (): void => {
    // (the first of two for each before the second for any, or the nearest jobs would all wait behind one another)
    for (let n = 1; n <= HELD; n++) for (const h of hands) if (h.has.size < n) {
      const j = queue.next();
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
      h.w.terminate();
    }
    hands.length = 0;
    for (const j of queue.clear()) void here.ask(j.kind, j.ask, j.near).then(j.give as never, j.fail);
  };
  const packed = packLand(land);
  for (let n = 0; n < (typeof worker === 'function' ? Math.max(1, o.workers ?? spare) : 1); n++) {
    const h = { w: typeof worker === 'function' ? worker() : worker, has: new Map<number, Sent>() };
    h.w.addEventListener('message', (e) => {
      const { data: a } = e as MessageEvent<Answer>;
      const j = h.has.get(a.id);
      if (!j || over) return;
      h.has.delete(a.id);
      // (what was made of a land that is another now is made again)
      if (j.age !== age && goesByLand(j.kind)) queue.add(j);
      else {
        a.failed !== undefined ? j.fail(new Error(a.failed)) : j.give(a.gives as never);
        telling++, queueMicrotask(() => queueMicrotask(() => telling--));
      }
      feed();
    });
    h.w.addEventListener('error', (e) => broken((e as ErrorEvent).message || 'it could not be started'));
    h.w.addEventListener('messageerror', () => broken('it sent what cannot be read'));
    h.w.postMessage({ land: packed });
    hands.push(h);
  }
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
      (over = true), mine.dispose(), here?.dispose(), queue.clear(), hands.forEach((h) => (h.w.terminate(), h.has.clear())), (hands.length = 0);
    },
  };
}
