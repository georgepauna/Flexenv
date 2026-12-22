// What plants there are, and who makes them. A species is data; a grower makes every species of its form.
import type { Grower, Species } from './types';

export const SPECIES: Species[] = [];
export const GROWERS: Record<string, Grower> = {};
export function registerSpecies(...list: Species[]): void {
  for (const s of list) {
    if (SPECIES.some((x) => x.id === s.id)) throw new Error(`the species "${s.id}" is registered twice`);
    SPECIES.push(s);
  }
}
export function registerGrower(form: string, g: Grower): void {
  if (GROWERS[form]) throw new Error(`the form "${form}" has a grower already`);
  GROWERS[form] = g;
}
