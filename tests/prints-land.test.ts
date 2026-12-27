// The fingerprints of lands as they are walked and drawn, small ones, and of all that is made of them. Every place there is, on a
// coarse raster, is in `prints-places.test.ts`; what needs no land in `prints.test.ts`.
import { describe, expect, it } from 'vitest';
import { differences, stored } from './support/differences';
import { KINDS } from './support/prints';

const WHAT = { 'its form': ['land'], 'what is asked at a place': ['points', 'moment', 'patch'], 'ground and water as they are drawn': ['ground', 'country', 'rim', 'water', 'sheets', 'facetland', 'facetfalls', 'heightfield'], 'what stands there': ['strew', 'own', 'tufts'], 'what a game is told': ['derive', 'solids', 'ways'] };
for (const land of Object.keys(stored.lands).filter((k) => !stored.lands[k].cell)) describe(`${land} is what it was`, () => {
  for (const [what, kinds] of Object.entries(WHAT)) it(what, () => expect(differences(kinds, land)).toEqual([]));
});
it('no kind of question about a land is left out, nor one of which there are no prints', () => {
  expect([...new Set(stored.cases.filter((c) => c.land !== undefined).map((c) => c.of))].sort()).toEqual(Object.values(WHAT).flat().sort());
  expect(KINDS.filter((k) => !stored.cases.some((c) => c.of === k))).toEqual([]);
});
