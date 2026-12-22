// What runs in a worker. A game has a worker file of its own with `import 'flexenv/worker'` in it (and before that whatever registers
// species, surfaces or places of the game's own), and makes one by `new Worker(new URL('./env.worker.ts', import.meta.url), { type: 'module' })`.
// It is told a land and then jobs, and answers them (`src/make.ts`).
import './index';
import { answerer, type Told } from './make';

const here = globalThis as unknown as { onmessage: (e: { data: Told }) => void; postMessage: (m: unknown, hand: ArrayBuffer[]) => void }, answer = answerer();
here.onmessage = ({ data }) => {
  const a = answer(data);
  if (a) here.postMessage(a.answer, a.hand);
};
