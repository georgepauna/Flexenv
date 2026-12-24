// Who does the jobs of `jobs.ts`, and when: here between frames, the most wanted first, or away in a worker.
import { doJob, KEPT, type JobKind, type Jobs } from './jobs';
import type { Laid, Land } from './land';
import { landFrom } from './land/pack';

export * from './jobs';

/**
 * How much a job is wanted, the least first. A function is asked again each time the next job is chosen, so what is wanted goes with the
 * eye; once it says Infinity the job is dropped, and what was promised for it never comes.
 */
export type Near = number | (() => number);
/** Who does the jobs. A job asked for of a land that has changed since gives what the changed land has. */
export interface Maker {
  ask<K extends JobKind>(kind: K, ask: Jobs[K]['ask'], near: Near): Promise<Jobs[K]['gives']>;
  /** To be called once a frame. Does what is asked for on this thread until a time by its clock, one job at the least; a maker that works elsewhere only looks which jobs are wanted most now. */
  run(until: number): void;
  change(land: Land): void;
  /** Jobs asked for and not yet given. */
  readonly waiting: number;
  dispose(): void;
}
export interface Job {
  kind: JobKind;
  ask: Jobs[JobKind]['ask'];
  near: Near;
  give: (r: never) => void;
  fail: (e: unknown) => void;
}
const nearOf = (j: Job): number => (typeof j.near === 'function' ? j.near() : j.near);
/** Jobs in the order they are wanted. */
export class Queue {
  private list: Job[] = [];
  private how: number[] = [];
  private sorted = true;
  get length(): number {
    return this.list.length;
  }
  add(j: Job): void {
    this.list.push(j), (this.sorted = false);
  }
  /** Asks every job again how much it is wanted, and drops those that are not. */
  sort(): void {
    const all = this.list.map((j) => ({ j, near: nearOf(j) })).filter((x) => x.near < Infinity);
    // (of two that are wanted alike the one asked for first goes first)
    all.reverse().sort((a, b) => b.near - a.near);
    (this.list = all.map((x) => x.j)), (this.how = all.map((x) => x.near)), (this.sorted = true);
  }
  next(): Job | undefined {
    if (!this.sorted) this.sort();
    let j: Job | undefined;
    while ((j = this.list.pop())) {
      this.how.pop();
      if (nearOf(j) < Infinity) return j;
    }
    return undefined;
  }
  clear(): Job[] {
    const all = this.list;
    this.list = [];
    return all;
  }
}
/** Does the jobs on this thread, in the time a frame can spare. */
export function makeHere(land: Land, clock: () => number): Maker {
  const queue = new Queue();
  // (a job is done when whoever asked has been told, which is a moment after it is given)
  let telling = 0;
  const told = (): void => void (telling++, queueMicrotask(() => queueMicrotask(() => telling--)));
  return {
    ask: (kind, ask, near) => new Promise((give, fail) => queue.add({ kind, ask, near, give, fail })),
    run(until) {
      if (!queue.length) return;
      queue.sort();
      for (let j = queue.next(); j; j = clock() < until ? queue.next() : undefined) {
        try {
          j.give(doJob(land, j.kind, j.ask) as never);
        } catch (e) {
          j.fail(e);
        }
        told();
      }
    },
    change: (l) => void (land = l),
    get waiting() {
      return queue.length + telling;
    },
    dispose: () => void queue.clear(),
  };
}

// ---- the other side of a worker ----------------------------------------------------------------------------------
/** What is told to a worker: a land whole and packed; what of it is other now, its works by their place in the land before where they are the same; or a job by a number. */
export type Told = { land: Uint8Array } | { part: Partial<Omit<Land, 'laid'>>; laid: (Laid | number)[] } | { id: number; kind: JobKind; ask: Jobs[JobKind]['ask'] };
export interface Answer {
  id: number;
  gives?: unknown;
  failed?: string;
}
type Lists = Float32Array | Float64Array | Int32Array | Uint32Array | Int16Array | Uint16Array | Int8Array | Uint8Array;
const listsIn = (v: unknown, out: Set<ArrayBuffer>): Set<ArrayBuffer> => {
  if (ArrayBuffer.isView(v)) out.add(v.buffer as ArrayBuffer);
  else if (v && typeof v === 'object') for (const x of Array.isArray(v) ? v : Object.values(v)) listsIn(x, out);
  return out;
};
const copied = (v: unknown): unknown => (ArrayBuffer.isView(v) ? (v as Lists).slice() : Array.isArray(v) ? v.map(copied) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copied(x)])) : v);
/** What a worker does with what it is told: gives an answer to a job, and the lists in it that may be handed over whole and need not be copied. */
export function answerer(): (told: Told) => { answer: Answer; hand: ArrayBuffer[] } | null {
  let land: Land | null = null;
  return (told) => {
    if ('land' in told) land = landFrom(told.land);
    else if ('part' in told) land = { ...land!, ...told.part, laid: told.laid.map((l) => (typeof l === 'number' ? land!.laid[l] : l)) };
    else {
      try {
        const made = doJob(land!, told.kind, told.ask), gives = KEPT.has(told.kind) ? copied(made) : made;
        return { answer: { id: told.id, gives }, hand: [...listsIn(gives, new Set())] };
      } catch (e) {
        return { answer: { id: told.id, failed: String((e as Error).stack ?? e) }, hand: [] };
      }
    }
    return null;
  };
}
/** What to tell a worker that has one land so that it has another: only what is not the same object in both. */
export function changeFrom(was: Land, is: Land): Told {
  const part: Record<string, unknown> = {}, had = new Map(was.laid.map((l, i) => [l, i]));
  for (const k of Object.keys(is) as (keyof Land)[]) if (k !== 'laid' && is[k] !== was[k]) part[k] = is[k];
  return { part, laid: is.laid.map((l) => had.get(l) ?? l) };
}
