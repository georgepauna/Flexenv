// reads: ../native/vulkan/test ../native/vulkan/flex ../native/vulkan/flexenv_shaders.h
// The Vulkan renderer draws with the text of the three.js view's shaders, compiled once and kept. After a change to that text the two
// would part without a word: this says so.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { facetsOf } from '../native/vulkan/facet_texts';
import { SLAB, textOf } from '../native/vulkan/texts';

it('the compiled shaders are made of the text there is now (else: npm run shaders)', () => {
  const kept = readFileSync(join(__dirname, '../native/vulkan/flexenv_shaders.h'), 'utf8');
  expect(/^\/\/ of the text (\w+)/m.exec(kept)?.[1]).toBe(textOf());
});
it('and those of the faceted look are made of theirs', () => {
  const kept = readFileSync(join(__dirname, '../native/vulkan/facet_shaders.h'), 'utf8');
  expect(/^\/\/ of the text (\w+)/m.exec(kept)?.[1]).toBe(facetsOf());
});
it('and so are those of the test program', async () => {
  const { sourcesOf, saidSources } = (await import(pathToFileURL(join(__dirname, '../native/vulkan/flex/flex_make.mjs')).href)) as { sourcesOf: (folder: string, list: string[][]) => string; saidSources: (file: string) => string };
  expect(saidSources(join(__dirname, '../native/vulkan/test/slab.h'))).toBe(sourcesOf(join(__dirname, '../native/vulkan/test'), SLAB));
});
