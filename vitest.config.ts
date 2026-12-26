import { mkdirSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import { KEPT, keyOf, reached, ROOT } from './scripts/support/reads.ts';

/** `npm run check` takes lands that were made before from the disk: see `tests/support/kept.ts`. */
const lands = (): Plugin => {
  const shape = join(ROOT, 'src/land/index.ts'), lands = join(KEPT, 'lands'), folder = join(lands, keyOf(reached(shape).files, process.version, process.arch)), head = 'export function shape(model: Model, o: ShapeOptions = {}): Land {';
  // (half a gigabyte for each state of the rules: of the three that were last in use)
  mkdirSync(folder, { recursive: true }), utimesSync(folder, new Date(), new Date());
  for (const [, old] of readdirSync(lands).map((f) => [statSync(join(lands, f)).mtimeMs, join(lands, f)] as const).sort((a, b) => b[0] - a[0]).slice(3)) rmSync(old, { recursive: true });
  return {
    name: 'lands-kept', enforce: 'pre',
    transform(code, id) {
      if (join(id) !== shape) return;
      if (!code.includes(head)) throw new Error('`shape` has another head than vitest.config.ts knows');
      return `import { kept } from '../../tests/support/kept';\n${code.replace(head, () => `export function shape(model: Model, o: ShapeOptions = {}): Land { return kept(shapeAnew, model, o, ${JSON.stringify(folder)}); }\nfunction shapeAnew(model: Model, o: ShapeOptions = {}): Land {`)}`;
    },
  };
};
export default defineConfig({
  plugins: process.env.FLEXENV_KEPT ? [lands()] : [],
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000, maxWorkers: Math.min(8, Math.max(1, availableParallelism() - 1)), globalSetup: ['tests/fullspeed.ts'] },
});
