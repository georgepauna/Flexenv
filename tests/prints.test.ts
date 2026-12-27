// What the core makes is what it made: every number, to the last bit, by its fingerprint. Where a change is meant to change that,
// `npm run prints` writes them anew. Lands are in `prints-land.test.ts` and `prints-places.test.ts`.
import { describe, expect, it } from 'vitest';
import * as env from '../src';
import { differences, of } from './support/differences';
import { print, TABLES } from './support/prints';

describe('a print', () => {
  it('goes by what a number is and not by how it is written, by every length, and by the names of fields and not their order', () => {
    expect(print(-0)).toBe(print(0)), expect(print(new Float32Array([-0]))).toBe(print(new Float32Array(1)));
    expect(print([1, [2]])).not.toBe(print([[1], 2])), expect(print(['ab', 'c'])).not.toBe(print(['a', 'bc'])), expect(print(1)).not.toBe(print(1 + 2 ** -52));
    expect(print({ a: 1, b: 2 })).toBe(print({ b: 2, a: 1, c: undefined })), expect(print({ a: 1, b: null })).not.toBe(print({ a: 1 }));
    expect(() => print({ f: () => 0 })).toThrow('a function has no fingerprint'), expect(() => print([new Map()])).toThrow('a Map has no fingerprint');
  });
  it('is the same in any language that keeps the rule in docs/DEVELOPMENT.md', () => {
    // (these were reckoned by a few lines of Python, written from the rule)
    expect([print(null), print(1), print('oak'), print([0.1, true]), print(new Float32Array([0.1, NaN])), print(new Int16Array([-1])), print({ b: [2], a: 1 })]).toEqual(
      ['050c5707c108d225', 'e23cc47f08c84137', '00e121aba344cb5a', '2176877700883a1a', 'd7ea940ba0f6ebe1', '0b987b414698cb92', '7471121fb4e70a13']);
  });
  it('is kept of everything there is', () => {
    const has = (kind: string, field: string): unknown[] => [...new Set(of(kind).map((c) => c.ask[field]))].filter((v) => v !== undefined).sort(), all = (l: readonly string[]): string[] => [...l].sort(), ids = (l: readonly { id: string }[]): string[] => all(l.map((x) => x.id));
    expect(has('plant', 'species')).toEqual(ids(env.SPECIES)), expect(has('plantOf', 'species')).toEqual(ids(env.SPECIES)), expect(has('rock', 'form')).toEqual(ids(env.ROCKS)), expect(has('rockOf', 'form')).toEqual(ids(env.ROCKS));
    expect(has('surface', 'id')).toEqual(all(env.SURFACE_IDS)), expect(has('leaf', 'shape')).toEqual(all(env.LEAF_SHAPES)), expect(has('table', 'name')).toEqual(all(Object.keys(TABLES)));
    expect(has('plan', 'place')).toEqual(ids(env.PLACES)), expect(has('plan', 'world')).toEqual(ids(env.WORLDS)), expect([...new Set(of('now').map((c) => c.ask.state.weather))].sort()).toEqual(all(Object.keys(env.WEATHERS)));
  });
});
describe('what is made is what was made', () => {
  for (const [what, kinds] of Object.entries({
    'functions, chance and noise': ['maths', 'rng', 'hash', 'hash2', 'noise'], 'what there is': ['table'], plans: ['plan'], 'weather and light': ['weather', 'now', 'fall'], plants: ['plantOf', 'plant'], rocks: ['rockOf', 'rock'], 'what is drawn as big triangles': ['facets'], 'how far off things are drawn': ['things', 'coats'], surfaces: ['surface'], leaves: ['leaf'],
  })) it(what, () => expect(differences(kinds)).toEqual([]));
});
