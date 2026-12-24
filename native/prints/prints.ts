// The cases of `tests/prints.json`, asked one by one by a program that has no JavaScript in it: this and the core are made into C++.
import { givenBy, type Prints } from '../../tests/support/prints';

let stored: Prints = { lands: {}, cases: [] };
/** How many cases there are. */
export const load = (text: string): number => ((stored = JSON.parse(text) as Prints), stored.cases.length);
export const kindOf = (i: number): string => stored.cases[i].of;
export const landOf = (i: number): string => stored.cases[i].land ?? '';
/** What of a case is other than it was; nothing when all is the same. */
export function otherOf(i: number): string {
  const c = stored.cases[i], was = c.gives, is = givenBy(c, stored.lands), what = [c.of, c.land ?? '', JSON.stringify(c.ask)].join(' ');
  if (typeof was === 'string' || typeof is === 'string') return was === is ? '' : what;
  const fields = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((k) => was[k] !== is[k]);
  return fields.length ? `${what}: ${fields.join(', ')}` : '';
}
