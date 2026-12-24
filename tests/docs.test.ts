// The code in README.md and docs/CONTRACT.md is taken out and tried: that it compiles against the library as it is, and that
// what needs no page runs. What a piece takes for granted (a body, a frame's `dt`) is in GIVEN.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { transformWithOxc } from 'vite';
import { describe, expect, it } from 'vitest';
import { catalogue } from '../scripts/catalogue';
import * as core from '../src';
import { QUALITIES } from '../src/three';

const ROOT = join(__dirname, '..'), read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');
const PIECES = ['README.md', 'docs/CONTRACT.md'].flatMap((file) => [...read(file).matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => ({ name: `${file.replace(/\W+/g, '-')}-${read(file).slice(0, m.index).split('\n').length + 1}`, code: m[1] })));
/** The structure's own library has a `derive` and a `groundAt` too. */
const THEIRS = 'declare const structure: { bounds: { min: P3; max: P3 } }; declare function derive(s: typeof structure): typeof structure; declare function groundAt(walk: unknown, x: number, z: number, from: number): number | null; declare function placeGame(s: typeof structure, o: { at: number[]; turn: number; id: string }): { colliders: Collider[] };\n';
const GIVEN = `import type * as THREE from 'three';
import type { Collider as Solid, Floors as F, GameData, Land as L, Mesh, Model as M, Now, P3 as Place, SurfaceMaps, Work as W } from 'flexenv';
import type { View } from 'flexenv/three';
declare global {
  type P3 = Place; type Rect = [number, number, number, number]; type Work = W; type Land = L; type Model = M; type Collider = Solid; type Floors = F;
  var land: L, model: M, game: GameData, view: View, scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, object: THREE.Object3D, n: Now, more: W[], c: Extract<Solid, { shape: 'prism' }>;
  var body: { x: number; y: number; z: number }, x: number, z: number, vx: number, vz: number, dt: number, tall: number, until: number, i: number, j: number, row: number, column: number, tile: { level: number; i: number; j: number }, eye: Place, way: Place, goal: Place, pace: number, own: F;
  var houses: { id: string; bounds: { min: P3; max: P3 }; walk: unknown; colliders: Solid[] }[], underfoot: (x: number, z: number, from?: number) => number, Vector3: typeof THREE.Vector3, sculpted: Mesh[];
  function swim(level: number, flow: readonly number[]): void; function wade(deep: number): void; function begin(land: L): void; function scanned(size: number): SurfaceMaps;
}
`;
const uses = (code: string, name: string): boolean => new RegExp(`(?<![\\w'/]|[^.]\\.)${name}(?=\\()`).test(code), words = (code: string): string => code.replace(/\/\/.*/g, '');
/** The functions of the library a piece asks without saying where they are from. */
const unsaid = (code: string): string[] => Object.keys(core).filter((name) => uses(words(code), name) && !new RegExp(`import[^;]*\\b${name}\\b`).test(code) && !(/Flexitect's/.test(code) && /^(derive|groundAt)$/.test(name) && uses(code, name)));

describe('the code in the documents', () => {
  it('compiles', () => {
    expect(PIECES.length).toBeGreaterThan(20);   // (none are found where the documents have Windows line ends)
    const at = join(ROOT, 'node_modules/.docs');
    rmSync(at, { recursive: true, force: true }), mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'given.d.ts'), GIVEN), writeFileSync(join(at, 'my-species.ts'), 'export {};\n'), writeFileSync(join(at, 'env.worker.ts'), 'export {};\n');
    for (const p of PIECES) writeFileSync(join(at, `${p.name}.ts`), `${unsaid(p.code).length ? `import { ${unsaid(p.code).join(', ')} } from 'flexenv'; ` : ''}export {}; ${/Flexitect's/.test(p.code) ? THEIRS : ''}\n${p.code}`);
    writeFileSync(join(at, 'tsconfig.json'), JSON.stringify({ extends: '../../tsconfig.json', compilerOptions: { noImplicitAny: false, noUnusedLocals: false, noUnusedParameters: false, paths: { flexenv: ['../../src/index.ts'], 'flexenv/three': ['../../src/three/index.ts'], 'flexenv/worker': ['../../src/worker.ts'] } }, include: ['*.ts'] }));
    let said = '';
    try {
      execFileSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', at], { encoding: 'utf8' });
    } catch (e) {
      said = (e as { stdout: string }).stdout;
    }
    expect(said).toBe('');
  });

  /** Runs the piece that has these words in it among what is given, and hands back what `asked` comes to at its end. */
  const run = async (has: string, given: Record<string, unknown>, asked: string): Promise<never> => {
    const { code } = PIECES.find((p) => p.code.includes(has))!, plain = (await transformWithOxc(`${words(code).replace(/^import .*$/gm, '')}\n;told(() => (${asked}));`, 'piece.ts')).code;
    let told: unknown;
    const all: Record<string, unknown> = { ...core, ...given, told: (f: () => unknown) => (told = f()) };
    new Function(...Object.keys(all), `{ ${plain} }`)(...Object.values(all));
    return told as never;
  };
  const at = (land: core.Land): { x: number; y: number; z: number } => (([x, y, z]) => ({ x, y, z }))(core.derive(land).marks.find((m) => m.kind === 'spawn')!.at);

  it('gives what it says of a place one walks in', async () => {
    const land = core.shape(core.plan({ place: 'meadow', world: 'medieval', seed: 3, size: 128 }).model), n = core.now(land.model, core.stateOf(land.model)), body = at(land), step = { vx: 3, vz: 1, dt: 1 / 60 }, given = { land, n, ...step };
    const here: { x: number; y: number; solids: core.Collider[] } = await run('const solids = collidersIn', { ...given, body }, '{ x, y, solids }');
    expect(here.x).toBeCloseTo(body.x + 0.05, 5), expect(Math.abs(here.y - body.y)).toBeLessThan(0.1), expect(here.solids.length).toBeGreaterThan(0);
    const walks = { ...body };
    for (let k = 0; k < 60; k++) await run('a walker, whole', { ...given, body: walks }, 'body');
    expect(Math.hypot(walks.x - body.x, walks.z - body.z)).toBeGreaterThan(2.5), expect(walks.y).toBeCloseTo(core.floorAt(land, walks.x, walks.z, walks.y), 1);
    const drawn: core.Changed[] = [], dug: core.Changed = await run("id: 'pond'", { land, view: { change: (c: core.Changed) => drawn.push(c) } }, 'change');
    expect(drawn).toEqual([dug]), expect(dug.land.model.works.length).toBe(land.model.works.length + 1), expect(core.waterAt(dug.land, 6, 4)!.depth).toBeCloseTo(1.5, 1);
    const swims: boolean[] = [], pool = { ...given, land: dug.land, x: 6, z: 4, tall: 1.8, body: { x: 6, y: core.floorAt(dug.land, 6, 4), z: 4 }, swim: () => swims.push(true), wade: () => swims.push(false) };
    await run('swim(w.level', pool, 'deep'), expect(swims).toEqual([true]);
    expect(await run('heightfield(land', { ...given, i: 0, j: 0, row: 3, column: 5 }, 'y - floorAt(land, h.at[0] + column * h.step, h.at[1] + row * h.step)')).toBeCloseTo(0, 2);
    expect(await run('groundTriangles(land', { ...given, tile: { level: 0, i: 0, j: 0 } }, 'position.length > 9 && index.length % 3')).toBe(0);
    expect(await run('do left = prepare', { ...given, body, until: Infinity }, 'left')).toBe(0);
    expect(Math.abs((await run('rayThings(land, eye', { ...given, eye: [body.x, body.y + 1.7, body.z], way: [0, -1, 0] }, 'hit.far') as number) - 1.7)).toBeLessThan(0.05);
  });
  it('gives the island that is asked for', async () => {
    const asked: core.Request[] = [];
    await run("place: 'island'", { plan: (r: core.Request) => asked.push(r) }, '0');
    const land = core.shape(core.plan(asked[0]).model), yard = [[-9, 21], [9, 39], [0, 30]].map(([x, z]) => core.floorAt(land, x, z));
    expect(Math.abs(core.floorAt(land, 80, -40) - 120)).toBeLessThan(1), expect(Math.max(...yard) - Math.min(...yard)).toBeLessThan(0.01);
  });
  it('leads where its links say', () => {
    const slug = (head: string): string => head.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-'), lost: string[] = [];
    for (const file of ['README.md', ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)]) for (const [, to] of read(file).matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) {
      const [path, head] = to.split('#'), at = path ? join(dirname(file), path) : file;
      if (!existsSync(join(ROOT, at)) || (head && ![...read(at).matchAll(/^#+ (.+)$/gm)].some((m) => slug(m[1]) === head))) lost.push(`${file}: ${to}`);
    }
    expect(lost).toEqual([]);
  });
  it('lists what there is (`npm run catalogue` writes it anew)', () => expect(read('docs/CATALOGUE.md') === catalogue()).toBe(true));
  it('counts what there is', () => {
    const [plants, rocks, surfaces, weathers, skies] = read('README.md').match(/\*\*(\d+) plants, (\d+) rocks, (\d+) surfaces, (\d+) weathers, (\d+) skies\*\*/)!.slice(1).map(Number), of = (what: string): number => Number(read('README.md').match(new RegExp(`\\*\\*(\\d+) ${what}`))![1]);
    expect({ plants, rocks, surfaces, weathers, skies, places: of('kinds of place'), worlds: of('worlds'), looks: of('looks'), qualities: of('qualities') }).toEqual({
      plants: core.SPECIES.length, rocks: core.ROCKS.length, surfaces: core.SURFACE_INFO.length, weathers: Object.keys(core.WEATHERS).length, skies: Object.keys(core.HEAVENS).length, places: core.PLACES.length, worlds: core.WORLDS.length, looks: core.LOOKS.length, qualities: QUALITIES.length,
    });
  });
});
