// The documents lead where their links say, wherever in the project that is. (By itself, for it asks nothing of the library: of no other test
// may a file of any kind go or come without its being told, so this one is run every time.)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = join(__dirname, '..'), read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

it('every document leads where its links say', () => {
  const slug = (head: string): string => head.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-'), lost: string[] = [];
  for (const file of ['README.md', ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)]) for (const [, to] of read(file).matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) {
    const [path, head] = to.split('#'), at = path ? join(dirname(file), path) : file;
    if (!existsSync(join(ROOT, at)) || (head && ![...read(at).matchAll(/^#+ (.+)$/gm)].some((m) => slug(m[1]) === head))) lost.push(`${file}: ${to}`);
  }
  expect(lost).toEqual([]);
});
