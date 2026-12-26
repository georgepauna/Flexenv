// The renderer's shared files (native/vulkan/flex/) are Flexitect's, letter for letter: a game that takes in several libraries has them once.
// Their stamp says whether this copy is whole, and whether its shaders are as new as their GLSL. A change is made there and copied here.
// reads: ../native/vulkan/flex
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';

it('the shared files of the renderer carry their stamp (else: copy the whole folder again)', async () => {
  const { faults } = (await import(pathToFileURL(join(__dirname, '../native/vulkan/flex/flex_make.mjs')).href)) as { faults: () => string[] };
  expect(faults()).toEqual([]);
});
