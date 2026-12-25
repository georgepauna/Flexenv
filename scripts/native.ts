// The core in C++ (native/src): built, held to every fingerprint of tests/prints.json, and what a game may call of it (native/include/flexenv.h)
// to what the TypeScript says of the same places. `npm run native`; needs a compiler with
// C++20 and CMake. Which compiler is CMake's to choose, or by CMAKE_GENERATOR and CXX.
// `npm run native -- view picture.png --place island/2 …` builds the Vulkan renderer instead and draws a place (native/vulkan/test/view.cpp).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { asked, held } from './served';

const at = (p: string): string => fileURLToPath(new URL(`../${p}`, import.meta.url)), build = at(process.env.NATIVE_BUILD ?? 'native/build');
const run = (what: string, args: string[]): Promise<{ code: number; said: string }> => new Promise((done, fail) => {
  const p = spawn(what, args, { cwd: at('.'), stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d: string) => (said += d));
  p.on('error', fail).on('close', (code) => done({ code: code ?? 2, said }));
});
const step = async (name: string, what: string, args: string[]): Promise<string> => {
  const from = performance.now(), { code, said } = await run(what, args);
  if (code) console.error(said.split('\n').slice(-60).join('\n')), console.error(`${name}: failed`), process.exit(1);
  console.log(`${name}: ${((performance.now() - from) / 1000).toFixed(1)} s`);
  return said;
};

// (a compiler may take a gigabyte for one of the long files)
const many = Math.max(1, Math.min(availableParallelism() >> 1, Math.floor(freemem() / 2 ** 30)));
const [what = 'prints', ...more] = process.argv.slice(2), program = `${build}/bin/${what}${process.platform === 'win32' ? '.exe' : ''}`;
for (const line of (await step('set up', 'cmake', ['-S', at('native'), '-B', build])).split('\n')) if (/left out/.test(line)) console.log(line.replace(/^-- /, ''));
await step('built', 'cmake', ['--build', build, '--config', 'Release', '--target', ...(what === 'prints' ? ['prints', 'ends', 'served'] : [what]), '--parallel', String(many)]);
if (what !== 'prints') {
  const { code, said } = await run(program, more);
  console.log(said.trim()), process.exit(code);
}
const beside = (name: string, args: string[] = []): Promise<{ code: number; said: string }> => run(program.replace(/prints(?=[^/]*$)/, name), args);
const ends = await beside('ends');
console.log(ends.said.trim() || `threads that end: broke off with ${ends.code}`);
writeFileSync(`${build}/served.txt`, asked);
const served = await beside('served', [`${build}/served.txt`]), { wrong, told } = served.code ? { wrong: [`broke off with ${served.code}: ${served.said.slice(-300)}`], told: '' } : held(served.said);
console.log(wrong.length ? `as a server asks: ${wrong.join('\n  ')}` : `${told}: 0 other`);
const parts = Math.min(many, 10), from = performance.now();
const said = await Promise.all(Array.from({ length: parts }, (_, k) => run(program, [at('tests/prints.json'), String(k), String(parts)])));
let all = 0, other = 0, ms = 0;
for (const { said: s } of said) for (const line of s.split(/\r?\n/)) {
  const [word, , a, o, t] = line.split(' ');
  if (word === 'sum') (all += +a), (other += +o), (ms += +t);
  else if (line) console.log(line);
}
const broke = said.filter((s) => s.code > 1).length;
console.log(`${all} cases in ${((performance.now() - from) / 1000).toFixed(1)} s (${(ms / 1000).toFixed(1)} s of work in ${parts} parts): ${other} other${broke ? `, and ${broke} parts broke off` : ''}`);
process.exitCode = other || broke || !all || ends.code || wrong.length ? 1 : 0;
