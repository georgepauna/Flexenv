// What is made of this folder by a machine: `node flex/flex_make.mjs [glslc]`, after any change to a file in it. The shaders of
// the finish become flex_finish_shaders.h, which is kept in git so that a game needs no compiler of shaders (glslc comes with the
// Vulkan SDK); and every header is given the folder's stamp. `--check` only says whether both are true, and ends with 1 if not.
//
// The stamp is what all the files add up to, line ends left out, for git writes those as each computer has them. A program that
// takes in two copies of a header gets it once if their stamps are the same and an error that says so if they are not: with a
// plain guard the first copy would stand for both, and a library would read another's memory by its own idea of what lies where.
// It is in the name of the namespace as well, so that two files of a program that were given different copies do not link.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const sum = (texts) => { const h = createHash('sha256'); for (const [name, text] of texts) h.update(`${name}\n${text.length}\n${text}`); return h.digest('hex').slice(0, 8); };
/** Writes a file only if something in it is new, with the line ends that it had. */
function write(file, text) {
  const was = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (was.replaceAll('\r\n', '\n') !== text) writeFileSync(file, was.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text);
}

// ---- shaders
/** The files a shader is made of: itself, and whatever it includes. */
function partsOf(file, found = new Set()) {
  if (found.has(file)) return found;
  found.add(file);
  for (const [, name] of read(file).matchAll(/^\s*#include "([^"]+)"/gm)) partsOf(resolve(dirname(file), name), found);
  return found;
}
/** What the GLSL of a list of shaders adds up to; a header says it of itself in its second line. */
export const sourcesOf = (folder, list) => sum([...new Set(list.flatMap(([, file]) => [...partsOf(resolve(folder, file))]))].map((f) => [basename(f), read(f)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
export const saidSources = (file) => /^\/\/ Of GLSL that adds up to ([0-9a-f]{8})\.$/m.exec(read(file))?.[1];
/** Compiles shaders into a header: `list` is of a name, a file and what is defined for it; `space` what stands before and after them. */
export function shadersInto(to, space, folder, list, given) {
  const exe = process.platform === 'win32' ? 'glslc.exe' : 'glslc', sdks = 'C:/VulkanSDK';
  const newest = existsSync(sdks) ? readdirSync(sdks).filter((v) => existsSync(join(sdks, v, 'Bin', exe))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() : undefined;
  const glslc = given ?? (process.env.VULKAN_SDK ? join(process.env.VULKAN_SDK, process.platform === 'win32' ? 'Bin' : 'bin', exe) : newest ? join(sdks, newest, 'Bin', exe) : 'glslc');
  const dir = mkdtempSync(join(tmpdir(), 'flexspv'));
  let out = `// Made from the GLSL beside it. A change is made there, not here.\n// Of GLSL that adds up to ${sourcesOf(folder, list)}.\n#pragma once\n${space[0]}\n`;
  for (const [name, file, ...more] of list) {
    const spv = join(dir, `${name}.spv`);
    execFileSync(glslc, ['--target-env=vulkan1.1', '-O', '-w', ...more, join(folder, file), '-o', spv], { stdio: 'inherit' });
    const b = readFileSync(spv), words = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), rows = [];
    for (let i = 0; i < words.length; i += 16) rows.push([...words.subarray(i, i + 16)].map((w) => (w < 10 ? `${w}` : `0x${w.toString(16)}`)).join(','));
    out += `inline constexpr uint32_t ${name}[] = {\n${rows.join(',\n')}};\n`;
    console.log(`${name}: ${b.length} bytes`);
  }
  rmSync(dir, { recursive: true });
  write(to, `${out}${space[1]}\n`);
}
/** For a header of shaders: a shader's words and how many bytes they are. */
export const SPV = '#include <cstddef>\n#include <cstdint>\n#ifndef SPV\n/** A shader\'s words and how many bytes they are. */\n#define SPV(name) name, sizeof(name)\n#endif';

// ---- the stamp
const STAMP = /\b(FLEX_[A-Z_]+_H(?: !=)? 0x|namespace v1_)[0-9a-f]{8}\b/g;
const guard = (name) => [`#pragma once\n#if defined(${name}) && ${name} != 0x00000000\n#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."\n#endif\n#ifndef ${name}\n#define ${name} 0x00000000\n`, `#endif  // ${name}\n`];
/** What a folder's files add up to, and which of its headers do not say so. */
export function stampOf(folder = HERE) {
  const files = readdirSync(folder).filter((f) => /\.(h|glsl|frag|vert|comp|mjs)$/.test(f)).sort(), stamp = sum(files.map((f) => [f, read(join(folder, f)).replace(STAMP, '$100000000')]));
  const wrong = files.filter((f) => {
    if (!f.endsWith('.h')) return false;
    const text = read(join(folder, f)), [first, last] = guard(basename(f).replace('.', '_').toUpperCase()), all = [...text.matchAll(STAMP)];
    return !text.replace(STAMP, '$100000000').includes(first) || !text.endsWith(last) || all.length < 3 || all.some((m) => !m[0].endsWith(stamp));
  });
  return { stamp, files, wrong };
}

const FINISH = ['whole.vert', 'keep.frag', 'hollow.frag', 'down.frag', 'up.frag', 'eye.frag', 'soft.frag', 'round.frag', 'last.frag'].map((f) => [`flex_${f.replace('.', '_')}`, `flex_${f}`]);
FINISH.push(['flex_keep_many_frag', 'flex_keep.frag', '-DMANY'], ['flex_keep_ink_frag', 'flex_keep.frag', '-DINK'], ['flex_keep_ink_many_frag', 'flex_keep.frag', '-DINK', '-DMANY']);
const SHADERS = 'flex_finish_shaders.h';
/** What is not as it should be in such a folder, or nothing. */
export function faults(folder = HERE) {
  const { stamp, wrong } = stampOf(folder), o = wrong.map((f) => `${f} does not carry the folder's stamp ${stamp} and its guard`);
  if (saidSources(join(folder, SHADERS)) !== sourcesOf(folder, FINISH)) o.push(`${SHADERS} is older than its GLSL`);
  return o;
}
export function make(glslc) {
  const [first, last] = guard('FLEX_FINISH_SHADERS_H'), to = join(HERE, SHADERS);
  shadersInto(to, [`${SPV}\nnamespace flex {\ninline namespace v1_00000000 {`, '}  // namespace v1_00000000\n}  // namespace flex'], HERE, FINISH, glslc);
  write(to, `${read(to).replace('#pragma once\n', first)}${last}`);
  const { stamp, files } = stampOf();
  for (const f of files) if (f.endsWith('.h')) write(join(HERE, f), read(join(HERE, f)).replace(STAMP, `$1${stamp}`));
  console.log(`the folder's stamp is ${stamp}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--check')) make(process.argv[2]);
  const found = faults();
  for (const f of found) console.error(f);
  if (found.length) process.exit(1);
}
