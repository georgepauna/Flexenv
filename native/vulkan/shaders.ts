// Makes the shaders of the Vulkan renderer into headers, which are kept in the repository so that a game needs no compiler of shaders:
// `npm run shaders`, after any change to the text of a shader (`texts.ts`). glslc comes with the Vulkan SDK (or `GLSLC`).
//
// What WebGL says of a uniform is taken out of the text: what the shared frame knows is read from there (`FRAME`), every other number
// goes into one block and every picture gets a place of its own, and the C++ that fills them is written beside the shaders.
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MANY } from '../../src/paint/water';
import { TRAINS } from '../../src/sky';
import { FACETS, facetsOf } from './facet_texts';
import { CONSTANTS, FRAME, INPUTS, KIND_ROOM, LIST, PAINT, PLACE, PLACED, PUSHED, SHORT, SLAB, textOf, THINGS_IN, VARIES, type Shader } from './texts';

const HERE = fileURLToPath(new URL('.', import.meta.url)), exe = process.platform === 'win32' ? 'glslc.exe' : 'glslc';
const sdks = 'C:/VulkanSDK', newest = existsSync(sdks) ? readdirSync(sdks).filter((v) => existsSync(join(sdks, v, 'Bin', exe))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() : undefined;
const glslc = process.env.GLSLC ?? (process.env.VULKAN_SDK ? join(process.env.VULKAN_SDK, process.platform === 'win32' ? 'Bin' : 'bin', exe) : newest ? join(sdks, newest, 'Bin', exe) : 'glslc');

/** A compiled shader as a row of numbers. */
function wordsOf(name: string, spv: string): string {
  const b = readFileSync(spv), words = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), rows: string[] = [];
  for (let i = 0; i < words.length; i += 16) rows.push([...words.subarray(i, i + 16)].map((w) => (w < 10 ? `${w}` : `0x${w.toString(16)}`)).join(','));
  console.log(`${name}: ${b.length} bytes`);
  return `inline constexpr uint32_t ${name}[] = {\n${rows.join(',\n')}};\n`;
}
/** The look of flat triangles has shaders of its own, written for Vulkan alone: they are only compiled. */
async function facets(): Promise<void> {
  const made = await Promise.all(FACETS.map(async (s) => {
    const file = join(dir, `facet.${s.name}.${s.stage}`), spv = join(dir, `facet.${s.name}.spv`);
    writeFileSync(file, `#version 450\n#extension GL_GOOGLE_include_directive : require\n${s.stage === 'frag' ? '#define FLEX_FRAGMENT\n' : ''}${(s.defines ?? []).map((d) => `#define ${d}\n`).join('')}${s.text}`);
    try {
      await run(glslc, ['--target-env=vulkan1.1', '-O', '-w', '-I', join(HERE, 'flex'), file, '-o', spv]);
    } catch (e) {
      console.error((e as { stderr: string }).stderr.split('\n').slice(0, 30).join('\n')), console.error(`${s.name}: see ${file}`), process.exit(1);
    }
    return wordsOf(s.name, spv);
  }));
  writeFileSync(join(HERE, 'facet_shaders.h'), `// Made by native/vulkan/shaders.ts from facet_texts.ts. A change is made there, not here.\n// of the text ${facetsOf()}\n#pragma once\n#include <cstdint>\n#ifndef SPV\n/** A shader's words and how many bytes they are. */\n#define SPV(name) name, sizeof(name)\n#endif\nnamespace flexenv::facet_shaders {\n${made.join('')}}  // namespace flexenv::facet_shaders\n`);
}

// (all at the same time: each is a program of its own, and they wait for one another in nothing)
const run = promisify(execFile), all = <T>(one: (s: Shader) => Promise<T>): Promise<T[]> => Promise.all(LIST.map(one));
const dir = mkdtempSync(join(tmpdir(), 'flexspv'));
if (process.argv.includes('facets')) await facets(), rmSync(dir, { recursive: true }), process.exit(0);
interface Told { type: string; name: string; many?: number }
const blocks: Record<string, Told[]> = { ground: [], water: [], sky: [], trains: [], things: [], fall: [] }, pictures: Record<string, Told[]> = { ground: [], water: [], sky: [], trains: [], things: [], fall: [] };
/** What is told of a paint, a block of its own in set 2. */
const paint = PAINT.map((p): Told => { const [, type, name, many] = /^(\w+) (\w+)(?:\[(\d+)\])?$/.exec(p)!; return { type, name, many: many ? +many : undefined }; });
const found = new Map<Shader, string>();
const plain = await all(async (s) => {
  const file = join(dir, `${s.name}.${s.stage}`);
  writeFileSync(file, `#version 450\n${(s.defines ?? []).map((d) => `#define ${d}\n`).join('')}${s.text.replace(/texture2D\(/g, 'texture(')}`);
  // (what is left out by a switch must not ask for a place, so the switches are thrown first)
  return (await run(glslc, ['-E', file], { encoding: 'utf8', maxBuffer: 1 << 26 })).stdout.replace(/^#(version|line).*$/gm, '');
});
for (const [i, s] of LIST.entries()) {
  const t = plain[i];
  const names = (list: string): { name: string; many?: number }[] => list.split(',').map((n) => { const m = /^\s*(\w+)\s*(?:\[\s*(\d+)\s*\])?\s*$/.exec(n); if (!m) throw new Error(`${s.name}: no name is "${n}"`); return { name: m[1], many: m[2] ? +m[2] : undefined }; });
  const frame = s.frame ?? FRAME, block = blocks[s.group], said = new Set<string>(), things = s.group === 'things';
  const out = t.replace(/\buniform\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;{}]+);/g, (_, type: string, list: string) => {
    for (const n of names(list)) {
      if (n.name in frame || (things && paint.some((p) => p.name === n.name))) continue;
      const to = type.startsWith('sampler') ? pictures[s.group] : block, had = to.find((x) => x.name === n.name);
      if (had && (had.type !== type || had.many !== n.many)) throw new Error(`${s.name}: ${n.name} is told in two ways`);
      if (!had) to.push({ type, ...n });
    }
    return '';
  }).replace(/\b(flat\s+)?varying\s+(mediump\s+)?(\w+)\s+([^;]+);/g, (_, flat: string | undefined, short: string | undefined, type: string, list: string) => names(list).map(({ name }) => {
    const at = things ? (THINGS_IN.place[name] ?? -1) : (PLACE[name] ?? VARIES.indexOf(name));
    if (at < 0) throw new Error(`${s.name}: ${name} has no place among what varies`);
    if (said.has(name)) return '';
    return said.add(name), `layout(location = ${at}) ${flat ? 'flat ' : ''}${s.stage === 'vert' ? 'out' : 'in'} ${short ?? ''}${type} ${name};`;
  }).join(' ')).replace(/\battribute\s+(\w+)\s+([^;]+);/g, (_, type: string, list: string) => names(list).map(({ name }) => {
    if (PUSHED[s.group].some((p) => p.endsWith(` ${name}`))) return '';
    const inputs = things ? THINGS_IN.input : INPUTS;
    if (!(name in inputs)) throw new Error(`${s.name}: ${name} is no part of a corner`);
    return `layout(location = ${inputs[name]}) in ${type} ${name};`;
  }).join(' ')).replace(/\bgl_VertexID\b/g, s.group === 'ground' ? '(gl_VertexIndex - first)' : 'gl_VertexIndex');
  found.set(s, out);
}
// (each lies where std140 has it: by the size of its own, and what comes many times over or is three numbers wide by sixteen bytes)
const SIZE: Record<string, [align: number, size: number, c: string]> = { float: [4, 4, 'float'], int: [4, 4, 'int32_t'], uint: [4, 4, 'uint32_t'], vec2: [8, 8, 'float[2]'], vec3: [16, 12, 'float[3]'], vec4: [16, 16, 'float[4]'], mat4: [16, 64, 'float[16]'], uvec2: [8, 8, 'uint32_t[2]'], uvec4: [16, 16, 'uint32_t[4]'] };
const structOf = (name: string, says: string, list: Told[]): string => {
  let at = 0;
  const lines = list.map(({ type, name: n, many }) => {
    const [align, size, c] = SIZE[type], [, base, wide] = /^(\w+)(\[\d+\])?$/.exec(c)!, by = many ? 16 : align;
    if (many && size > 16) throw new Error(`${n}: no rows of those`);
    at = Math.ceil(at / by) * by;
    const from = at;
    at += many ? many * 16 : size;
    return `  alignas(${by}) ${base} ${n}${many ? `[${many}][4]` : (wide ?? '')};  // ${from}`;
  });
  return `/** ${says} */\nstruct ${name} {\n${lines.join('\n')}\n};\nstatic_assert(sizeof(${name}) == ${Math.ceil(at / 16) * 16});\n`;
};
const blockOf = (group: Shader['group'], list = blocks[group]): string => (list.length ? `layout(std140, set = 1, binding = 0) uniform Own {\n${list.map((t) => `  ${group === 'ground' && SHORT.includes(t.name) ? 'mediump ' : ''}${t.type} ${t.name}${t.many ? `[${t.many}]` : ''};`).join('\n')}\n};\n` : '');
const paintBlock = `layout(std140, set = 2, binding = 0) uniform Paint {\n${paint.map((t) => `  ${t.type} ${t.name}${t.many ? `[${t.many}]` : ''};`).join('\n')}\n};\n`;
const picturesOf = (group: Shader['group']): string => pictures[group].map((t, i) => `layout(set = 1, binding = ${i + 1}) uniform highp ${t.type} ${t.name};\n`).join('');

let out = `// Made by native/vulkan/shaders.ts from the text of the shaders in src/. A change is made there, not here.
// of the text ${textOf()}
#pragma once
#include <cstddef>
#include <cstdint>
#ifndef SPV
/** A shader's words and how many bytes they are. */
#define SPV(name) name, sizeof(name)
#endif
namespace flexenv::shaders {
${structOf('Ground', 'What the shaders of the ground are told of a place and of the moment, beside what the shared frame knows: by the names of the uniforms in src/three.', blocks.ground)}
${structOf('Water', 'The same for water.', blocks.water)}
${structOf('Sky', 'And for the sky, its clouds and what mirrors them.', blocks.sky)}
${structOf('Trains', 'What the picture of ripples is painted from.', blocks.trains)}
${structOf('Things', 'What the shaders of plants, rocks and grass are told of a moment.', blocks.things)}
${structOf('Fall', 'And those of what falls and drifts through the air.', blocks.fall)}
${structOf('Paint', 'And of a paint (native/vulkan/things.ts says what each number is).', paint)}
/** What goes with the call that draws a tile of ground, and a sheet of water; and what the corners of a tile are told of it. */
${Object.entries({ Tile: PUSHED.ground, Sheet: PUSHED.water, Placed: PLACED }).map(([name, list]) => `struct ${name} {\n${list.map((p) => { const [type, n] = p.split(' '), [, base, wide] = /^(\w+)(\[\d+\])?$/.exec(SIZE[type][2])!; return `  ${base} ${n}${wide ?? ''};`; }).join('\n')}\n};`).join('\n')}
constexpr int TRAINS = ${TRAINS}, MANY = ${MANY};
constexpr uint32_t KIND_ROOM = ${KIND_ROOM};
${(['ground', 'water', 'sky', 'things', 'fall'] as const).map((g) => `/** Which picture is bound where in set 1 of what draws ${g === 'water' || g === 'things' ? g : g === 'fall' ? 'what falls' : `the ${g}`}; 0 is the block of numbers. */\nnamespace ${g}_at { enum : uint32_t { ${pictures[g].map((t, i) => `${t.name} = ${i + 1}`).join(', ')} }; }`).join('\n')}
`;
for (const made of await all(async (s) => {
  const file = join(dir, `${s.name}.made.${s.stage}`), spv = join(dir, `${s.name}.spv`), frame = s.frame ?? FRAME;
  const head = s.bare ? '' : `${s.stage === 'frag' ? '#define FLEX_FRAGMENT\n' : ''}#include "flex_frame.glsl"\n${Object.entries(frame).map(([k, v]) => `#define ${k} ${v}\n`).join('')}`;
  writeFileSync(file, `#version 450\n#extension GL_GOOGLE_include_directive : require\n${head}${CONSTANTS}${blockOf(s.group)}${picturesOf(s.group)}${s.group === 'things' ? paintBlock : ''}${s.stage === 'frag' && /\blamps\b/.test(found.get(s)!) ? `layout(push_constant) uniform Pushed { ${PUSHED[s.group].map((p) => `${p};`).join(' ')} };\n` : ''}${found.get(s)!}`);
  try {
    await run(glslc, ['--target-env=vulkan1.1', '-O', '-w', '-I', join(HERE, 'flex'), file, '-o', spv]);
  } catch (e) {
    console.error((e as { stderr: string }).stderr.split('\n').slice(0, 30).join('\n')), console.error(`${s.name}: see ${file}`), process.exit(1);
  }
  return wordsOf(s.name, spv);
})) out += made;
writeFileSync(join(HERE, 'flexenv_shaders.h'), `${out}}  // namespace flexenv::shaders\n`);
await facets();
rmSync(dir, { recursive: true });
// (the test program's own, made as the shared files make theirs)
const { shadersInto, SPV } = (await import(new URL('./flex/flex_make.mjs', import.meta.url).href)) as { SPV: string; shadersInto(to: string, space: string[], folder: string, list: string[][], glslc: string): void };
shadersInto(join(HERE, 'test/slab.h'), [SPV, ''], join(HERE, 'test'), SLAB, glslc);
console.log(`${blocks.ground.length} numbers and ${pictures.ground.length} pictures of ground, ${blocks.water.length} and ${pictures.water.length} of water, ${blocks.sky.length} and ${pictures.sky.length} of sky, ${blocks.things.length} and ${pictures.things.length} of things, ${blocks.fall.length} and ${pictures.fall.length} of what falls`);
