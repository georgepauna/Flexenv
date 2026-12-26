// Tests what a change can have touched: the types, every file of tests that has not yet passed with just what it reads now, and the core in C++
// likewise. `npm run check`; in `docs/DEVELOPMENT.md` it says what for and how fast.
// What a test reads is the text of all it imports, directly or not, and of every file it names. Where that is letter for letter what it was
// when the test last passed, it would pass again, and is not run: so where `check` says that all is well, all tests have passed as things stand.
// `-- --all` runs them all the same; `-- --list` says what would be run; `-- land scatter` keeps to files of these names; `-- --now` does not wait
// for room on a busy machine. `npm test` knows nothing of this and makes everything anew: GitHub runs it at every push.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { forget, KEPT, keyOf, nameOf, reached, ROOT, under } from './support/reads';

const flags = process.argv.slice(2), all = flags.includes('--all'), list = flags.includes('--list'), named = flags.filter((f) => !f.startsWith('--')), PASSED = join(KEPT, 'passed.json');
// (what every test stands on: this Node, the libraries, and how tests are run)
const baseOf = (): string => keyOf([...['package-lock.json', 'tsconfig.json', 'tests/fullspeed.ts', 'tests/support/kept.ts'].map((f) => join(ROOT, f)), ...reached(join(ROOT, 'vitest.config.ts')).files], process.version, process.platform, process.arch);
type Passed = Record<string, string[]>;
const passed = (): Passed => (existsSync(PASSED) ? (JSON.parse(readFileSync(PASSED, 'utf8')) as Passed) : {}), before = passed(), now: Record<string, string> = {};

const run = (program: string, args: string[], quiet = false): Promise<number> => new Promise((done) => {
  const p = spawn(program, args, { cwd: ROOT, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'inherit', 'inherit'], env: { ...process.env, ...(all ? {} : { FLEXENV_KEPT: '1' }) } });
  let said = '';
  for (const s of [p.stdout, p.stderr]) s?.setEncoding('utf8').on('data', (d: string) => (said += d));
  p.on('error', (e) => (console.error(String(e)), done(2))).on('close', (code) => { if (quiet && code) console.log(said); done(code ?? 2); });
});
const node = (program: string, args: string[], quiet = false): Promise<number> => run(process.execPath, [join(ROOT, 'node_modules', program), ...args], quiet);
const began = performance.now(), took = (from = began): string => `${((performance.now() - from) / 1000).toFixed(1)} s`;

/** What share of the processor stands idle, over a second. */
const idle = async (): Promise<number> => {
  const at = (): number[] => cpus().reduce(([i, a], { times: t }) => [i + t.idle, a + t.idle + t.user + t.sys + t.irq + t.nice], [0, 0]), [i, a] = at();
  await new Promise((r) => setTimeout(r, 1000));
  const [j, b] = at();
  return (j - i) / (b - a);
};
const base = baseOf(), tests = readdirSync(join(ROOT, 'tests')).filter((f) => f.endsWith('.test.ts') && (!named.length || named.some((n) => f.includes(n)))).map((f) => {
  const file = `tests/${f}`, { files, wild } = reached(join(ROOT, file)), key = keyOf(files, base);
  return { file, key, due: all || wild || !before[file]?.includes(key), why: wild ? 'asks the disk for what its text does not tell' : `reads ${files.length} files` };
});
// (the renderer is no part of what `npm run native` holds to the TypeScript)
const nativeKeyOf = (): string => keyOf([...under(join(ROOT, 'native')).filter((f) => !/[\\/]vulkan[\\/]/.test(f)), join(ROOT, 'tests/prints.json'), ...reached(join(ROOT, 'scripts/native.ts')).files], base), nativeKey = nativeKeyOf();
const due = tests.filter((t) => t.due), nativeDue = !named.length && !flags.includes('--no-native') && (all || !before.native?.includes(nativeKey));
if (list) {
  for (const t of tests) console.log(`${t.due ? 'due   ' : 'passed'} ${t.file} (${t.why})`);
  console.log(`${nativeDue ? 'due   ' : 'passed'} native`), process.exit(0);
}
console.log(`${due.length} of ${tests.length} files of tests are due${nativeDue ? ', and the core in C++' : ''}; the rest has passed as it is`);
mkdirSync(KEPT, { recursive: true });
const bad: string[] = [], types = performance.now();
const typed = node('typescript/bin/tsc', ['--noEmit', '-p', '.'], true).then((code) => (code && bad.push('types'), console.log(`types: ${code ? 'WRONG' : 'right'}, ${took(types)}`)));
if (due.length) {
  // (lands are long rasters: more at once than this wait for the memory and for one another)
  const threads = availableParallelism(), told = join(KEPT, `told-${process.pid}.json`), workers = +(process.env.WORKERS ?? Math.max(1, Math.min(8, Math.ceil(threads * 0.4))));
  // (beside another long run both take many times as long, and tests run out of their time that have no fault: so one waits for the other, ten minutes at most)
  const room = Math.min(workers, due.length) / threads, waits = performance.now();
  if (due.length > 4 && !flags.includes('--now')) for (let said = false; (await idle()) < room * 0.75 && performance.now() - waits < 600000; said = true, await new Promise((r) => setTimeout(r, 4000))) if (!said) console.log('the machine is busy with other work: waiting for room (`-- --now` does not)');
  if (performance.now() - waits > 5000) console.log(`waited ${took(waits)}`);
  const code = await node('vitest/vitest.mjs', ['run', ...due.map((t) => t.file), `--maxWorkers=${workers}`, '--reporter=default', '--reporter=json', `--outputFile.json=${told}`]);
  const by = existsSync(told) ? (JSON.parse(readFileSync(told, 'utf8')) as { testResults: { name: string; status: string }[] }).testResults : [];
  for (const t of due) if (by.some((r) => nameOf(resolve(r.name)) === t.file && r.status === 'passed')) now[t.file] = t.key; else bad.push(t.file);
  if (code && !bad.length) bad.push('vitest');
  rmSync(told, { force: true });
}
await typed;
if (nativeDue) if (await node('tsx/dist/cli.mjs', ['scripts/native.ts'])) bad.push('the core in C++'); else now.native = nativeKey;
// (what was written over while it was tested has not been tested)
forget();
const same = baseOf() === base, late = [...due.filter((t) => now[t.file] && (!same || keyOf(reached(join(ROOT, t.file)).files, base) !== t.key)).map((t) => t.file), ...(now.native && (!same || nativeKeyOf() !== nativeKey) ? ['native'] : [])];
for (const f of late) delete now[f];
if (late.length) bad.push(`changed meanwhile, to be tested again: ${late.join(', ')}`);
// (a few of each are kept, so that what is put aside and taken up again need not be tested anew)
const then = passed();
for (const [what, key] of Object.entries(now)) then[what] = [key, ...(then[what] ?? []).filter((k) => k !== key)].slice(0, 12);
writeFileSync(`${PASSED}.${process.pid}`, JSON.stringify(then)), renameSync(`${PASSED}.${process.pid}`, PASSED);
console.log(bad.length ? `NOT RIGHT: ${bad.join(', ')} (${took()})` : `all is well${named.length ? ' with these' : ''} as things stand (${took()})`);
process.exitCode = bad.length ? 1 : 0;
