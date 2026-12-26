// The core in C++ (native/src): built, held to every fingerprint of tests/prints.json, and what a game may call of it (native/include/flexenv.h)
// to what the TypeScript says of the same places. `npm run native`; needs a compiler with
// C++20 and CMake. Which compiler is CMake's to choose, or by CMAKE_GENERATOR and CXX.
// `npm run native -- view picture.png --place island/2 …` builds the Vulkan renderer instead and draws a place (native/vulkan/test/view.cpp).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { join } from 'node:path';
import { asked, held } from './served';
import { ninja } from './support/ninja';
import { KEPT, keyOf, reached, ROOT } from './support/reads';

const build = join(ROOT, process.env.NATIVE_BUILD ?? 'native/build'), fast = ninja(), env = fast?.env ?? process.env;
const run = (what: string, args: string[]): Promise<{ code: number; said: string }> => new Promise((done, fail) => {
  const p = spawn(what, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env });
  let said = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d: string) => (said += d));
  p.on('error', fail).on('close', (code) => done({ code: code ?? 2, said }));
});
const took = (from: number): string => `${((performance.now() - from) / 1000).toFixed(1)} s`;
const step = async (name: string, what: string, args: string[]): Promise<string> => {
  const from = performance.now(), { code, said } = await run(what, args);
  if (code) console.error(said.split('\n').slice(-60).join('\n')), console.error(`${name}: failed`), process.exit(1);
  console.log(`${name}: ${took(from)}`);
  return said;
};

// (a compiler may take a gigabyte for one of the long files; and no more than eight at once, for others work on the same machine)
const many = Math.max(1, Math.min(8, availableParallelism() >> 1, Math.floor(freemem() / 2 ** 30)));
const [what = 'prints', ...more] = process.argv.slice(2), program = (name: string): string => `${build}/bin/${name}${process.platform === 'win32' ? '.exe' : ''}`;
// (a folder that another kind of build was set up in is set up anew)
const cache = join(build, 'CMakeCache.txt');
if (fast && existsSync(cache) && !/^CMAKE_GENERATOR:INTERNAL=Ninja\r?$/m.test(readFileSync(cache, 'utf8'))) rmSync(cache), rmSync(join(build, 'CMakeFiles'), { recursive: true, force: true });
for (const line of (await step('set up', 'cmake', ['-S', join(ROOT, 'native'), '-B', build, ...(fast?.args ?? [])])).split('\n')) if (/left out/.test(line)) console.log(line.replace(/^-- /, ''));
await step('built', 'cmake', ['--build', build, '--config', 'Release', '--target', ...(what === 'prints' ? ['prints', 'ends', 'served'] : [what]), '--parallel', String(many)]);
if (what !== 'prints') {
  const { code, said } = await run(program(what), more);
  console.log(said.trim()), process.exit(code);
}
// Threads that end and what a server asks of each place, and then the prints in parts.
const from = performance.now(), parts = many, places = asked.map((ask, i) => (writeFileSync(`${build}/served-${i}.txt`, ask), `${build}/served-${i}.txt`));
const [ends, served] = await Promise.all([run(program('ends'), []), Promise.all(places.map((file) => run(program('served'), [file])))]), said = await Promise.all(Array.from({ length: parts }, (_, k) => run(program('prints'), [join(ROOT, 'tests/prints.json'), String(k), String(parts)])));
console.log(ends.said.trim() || `threads that end: broke off with ${ends.code}`);
// (what the TypeScript says of those places is kept for `npm run check`, as long as all it is made with is what it was)
const folder = join(KEPT, 'served', keyOf(reached(join(ROOT, 'scripts/served.ts')).files, process.version)), known = (what: string, make: () => string): string => {
  const file = join(folder, `${what}.json`);
  if (!process.env.FLEXENV_KEPT) return make();
  if (!existsSync(file)) mkdirSync(folder, { recursive: true }), writeFileSync(file, make());
  return readFileSync(file, 'utf8');
};
const broken = served.flatMap((s, i) => (s.code ? [`place ${i} broke off with ${s.code}: ${s.said.slice(-300)}`] : [])), { wrong, told } = broken.length ? { wrong: broken, told: '' } : held(served.map((s) => s.said), known);
console.log(wrong.length ? `as a server asks: ${wrong.join('\n  ')}` : `${told}: 0 other`);
let all = 0, other = 0, ms = 0;
for (const { said: s } of said) for (const line of s.split(/\r?\n/)) {
  const [word, , a, o, t] = line.split(' ');
  if (word === 'sum') (all += +a), (other += +o), (ms += +t);
  else if (line) console.log(line);
}
const broke = said.filter((s) => s.code > 1).length;
console.log(`${all} cases (${(ms / 1000).toFixed(1)} s of work in ${parts} parts): ${other} other${broke ? `, and ${broke} parts broke off` : ''}; all of it in ${took(from)}`);
process.exitCode = other || broke || !all || ends.code || wrong.length ? 1 : 0;
