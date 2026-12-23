// This side of the page's workers: one asks and is promised an answer; and those that make meshes for a view are kept from one
// place to the next, warm and with their pictures drawn, for a view lets go of its own when it is taken down.
import type { WorkerLike } from '../../src/three';
import type { Asks, Told } from './shaper';

/** A request that cannot be met, with every reason. */
export class Refused extends Error {
  conflicts: string[];
  constructor(message: string, conflicts: string[]) {
    super(message);
    this.conflicts = conflicts;
  }
}
/** Asked for no longer: something else was wanted before it was done. */
export class Dropped extends Error {}

export class Away {
  private w: Worker | null = null;
  private number = 0;
  private asked = new Map<number, { give: (v: never) => void; fail: (e: Error) => void; tell?: (share: number, what: string) => void }>();
  private worker(): Worker {
    if (this.w) return this.w;
    const w = (this.w = new Worker(new URL('./shaper.ts', import.meta.url), { type: 'module' }));
    w.addEventListener('message', ({ data }: MessageEvent<Told>) => {
      const a = this.asked.get(data.id);
      if (!a) return;
      if ('tell' in data) return a.tell?.(...data.tell);
      this.asked.delete(data.id);
      if ('failed' in data) a.fail(data.conflicts ? new Refused(data.failed, data.conflicts) : new Error(data.failed));
      else a.give(data.gives as never);
    });
    w.addEventListener('error', (e) => (this.stop(new Error(e.message || 'the worker that makes land could not be started'))));
    return w;
  }
  get busy(): boolean {
    return this.asked.size > 0;
  }
  ask<K extends keyof Asks>(kind: K, ask: Asks[K]['ask'], tell?: (share: number, what: string) => void): Promise<Asks[K]['gives']> {
    const id = this.number++, w = this.worker();
    return new Promise((give, fail) => (this.asked.set(id, { give, fail, tell }), w.postMessage({ id, kind, ask })));
  }
  /** Lets go of all that was asked: a land being shaped cannot be interrupted, so the worker goes and the next question starts another. */
  stop(why: Error = new Dropped('no longer wanted')): void {
    this.w?.terminate(), (this.w = null);
    const all = [...this.asked.values()];
    this.asked.clear(), all.forEach((a) => a.fail(why));
  }
}

interface Kept {
  w: Worker;
  /** Answers still to come, and how many of the next are for somebody who has gone. */
  owed: number;
  skip: number;
  broken: boolean;
}
/** To be given to a `View` as its `worker`: gives workers that outlive it. */
export function pool(make: () => Worker): () => WorkerLike {
  const idle: Kept[] = [];
  return () => {
    const k: Kept = idle.pop() ?? { w: make(), owed: 0, skip: 0, broken: false }, mine: [string, EventListener][] = [];
    const count = (e: Event): void => {
      k.owed--;
      // (it answers in the order it was asked, so what comes first is for the one before)
      if (k.skip > 0) k.skip--, e.stopImmediatePropagation();
    };
    const listen = (type: string, does: EventListener): void => (k.w.addEventListener(type, does), void mine.push([type, does]));
    listen('message', count);
    for (const type of ['error', 'messageerror']) listen(type, () => (k.broken = true));
    return {
      postMessage(m) {
        if ((m as { id?: number }).id !== undefined) k.owed++;
        k.w.postMessage(m);
      },
      addEventListener: (type, does) => listen(type, does as EventListener),
      terminate() {
        for (const [type, does] of mine) k.w.removeEventListener(type, does);
        if (k.broken) k.w.terminate();
        else (k.skip = k.owed), idle.push(k);
      },
    };
  };
}
