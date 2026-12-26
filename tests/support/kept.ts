// Lands that are kept between runs of the tests, for making them is half of all the tests do. `vitest.config.ts` puts this before `shape` where
// `npm run check` asks for it. A land is kept by its model and by the text of every file it is made with: with any of them changed it is made
// anew. Asked for the same land once more a file of tests has it made, so that where two makings are held to each other, they are two.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { landFrom, packLand } from '../../src/land/pack';
import type { Land } from '../../src/land/types';

const asked = new Set<string>();
export function kept<O extends object>(make: (model: Land['model'], o: O) => Land, model: Land['model'], o: O, folder: string): Land {
  // (one who wants to be told how far it is wants it made; and what is no model is to be refused as ever)
  if (Object.keys(o).length || !model?.grid) return make(model, o);
  const key = createHash('sha1').update(JSON.stringify(model)).digest('hex'), file = `${folder}/${key}`;
  if (asked.has(key)) return make(model, o);
  asked.add(key);
  if (existsSync(file)) return landFrom(new Uint8Array(readFileSync(file)));
  const land = make(model, o);
  writeFileSync(`${file}.${process.pid}`, packLand(land)), renameSync(`${file}.${process.pid}`, file);
  return land;
}
