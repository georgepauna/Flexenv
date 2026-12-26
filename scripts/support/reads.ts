// What a source file reads, by its own text: what a test or a land stands on, so that what was found of it holds as long as that is letter for
// letter what it was. (Read by `scripts/check.ts` and, for lands that are kept between runs, by `vitest.config.ts`.)
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url)), KEPT = join(ROOT, 'node_modules/.cache/flexenv');
export const sum = (...parts: (string | Uint8Array)[]): string => parts.reduce((h, p) => h.update(p).update('\0'), createHash('sha1')).digest('hex');
export const nameOf = (file: string): string => relative(ROOT, file).replaceAll('\\', '/');
const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();
/** All files of a folder, but for what is built there. */
export const under = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^(build.*|node_modules)$/.test(e.name) ? [] : under(join(dir, e.name))) : [join(dir, e.name)]));

interface Reads { files: string[]; wild: boolean; told: boolean }
const prints = new Map<string, string>(), known = new Map<string, Reads>();
const printOf = (file: string): string => prints.get(file) ?? (prints.set(file, sum(readFileSync(file))), prints.get(file)!);
/** Reads everything from the disk again. */
export const forget = (): void => (prints.clear(), known.clear());
/** What files say, and where they lie. */
export const keyOf = (files: string[], ...more: string[]): string => sum(...more, ...[...new Set(files)].sort().flatMap((f) => [nameOf(f), printOf(f)]));

/** The files that stand in a file's text (what it imports, and every path that is written there), and whether it asks the disk for others (`wild`). One that says which, in a line `// reads: ../docs ../README.md`, does not. */
function reads(file: string): Reads {
  const had = known.get(file);
  if (had) return had;
  const is: Reads = { files: [], wild: false, told: false };
  known.set(file, is);
  if (!/\.[cm]?[jt]s$/.test(file)) return is;
  const text = readFileSync(file, 'utf8'), at = (said: string): string => resolve(dirname(file), said);
  for (const [, , said] of text.matchAll(/(['"`])(\.{1,2}\/[^'"`\n$]*)\1/g)) {
    const to = [at(said), `${at(said)}.ts`, join(at(said), 'index.ts')].find(isFile);
    if (to) is.files.push(to);
  }
  const told = [...text.matchAll(/^\/\/ reads: (.+)$/gm)].flatMap(([, l]) => l.trim().split(/\s+/).map(at));
  for (const p of told) is.files.push(...(isFile(p) ? [p] : under(p)));
  // (a file that is read by a path that stands there is among them already)
  const asks = [...text.matchAll(/^import \{([^}]*)\} from '(?:node:)?(?:fs|child_process|worker_threads)[^']*'/gm)].flatMap(([, l]) => l.split(',').map((n) => n.trim().split(' ').pop()!)).filter(Boolean);
  const rest = text.replace(/^import [^;]*;/gm, '').replace(/\breadFileSync\((?:join\(__dirname, |new URL\()'\.{1,2}\/[^']*'/g, '');
  is.told = told.length > 0, is.wild = !is.told && asks.some((n) => new RegExp(`\\b${n}\\(`).test(rest));
  return is;
}
/** The same of a file with all that it reads, and all that they read. (What it says itself of the disk it says for them too.) */
export function reached(file: string): Reads {
  const seen = new Set([file]);
  let wild = false;
  for (const f of seen) {
    const r = reads(f);
    wild ||= r.wild;
    for (const to of r.files) seen.add(to);
  }
  const { told } = reads(file);
  return { files: [...seen], wild: wild && !told, told };
}
