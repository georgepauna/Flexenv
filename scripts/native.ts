// The core as C++: made from the TypeScript, built, and held to every fingerprint of tests/prints.json. `npm run native`; needs a
// compiler with C++20 and CMake, and once `npm ci --prefix native`. Which compiler is CMake's to choose, or by CMAKE_GENERATOR and CXX.
// `npm run native -- view picture.png --place island/2 …` builds the Vulkan renderer instead and draws a place (native/vulkan/test/view.cpp).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { fileURLToPath } from 'node:url';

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

if (!existsSync(at('native/node_modules/typescript'))) console.error('first: npm ci --prefix native'), process.exit(1);
// (a compiler may take a gigabyte for one of the long files)
const many = Math.max(1, Math.min(availableParallelism() >> 1, Math.floor(freemem() / 2 ** 30)));
const [what = 'prints', ...more] = process.argv.slice(2), program = `${build}/bin/${what}${process.platform === 'win32' ? '.exe' : ''}`;
for (const line of (await step('made into C++ and set up', 'cmake', ['-S', at('native'), '-B', build])).split('\n')) if (/functions:|structs|left out/.test(line)) console.log(line.replace(/^-- /, ''));
await step('built', 'cmake', ['--build', build, '--config', 'Release', '--target', what, '--parallel', String(many)]);
if (what !== 'prints') {
  const { code, said } = await run(program, more);
  console.log(said.trim()), process.exit(code);
}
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
process.exitCode = other || broke || !all ? 1 : 0;
