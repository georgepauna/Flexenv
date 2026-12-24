// The fingerprint of every kind of place, on a coarse raster and by itself: each rule of form, water and ice has its say in one.
import { describe, expect, it } from 'vitest';
import { PLACES } from '../src';
import { differences, stored } from './support/differences';

const coarse = Object.entries(stored.lands).filter(([, l]) => l.cell);
describe('a place is what it was', () => {
  for (const [land, { request }] of coarse) it(request.place!, () => expect(differences(['land'], land)).toEqual([]));
  it('and none is left out', () => expect(coarse.map(([, l]) => l.request.place).sort()).toEqual(PLACES.map((p) => p.id).sort()));
});
