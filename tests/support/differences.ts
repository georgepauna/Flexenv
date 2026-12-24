// The prints that are stored, and what of them is other now.
import { readFileSync } from 'node:fs';
import { givenBy, KINDS, refusing, type Prints } from './prints';

refusing((v) => Object.getPrototypeOf(v) === Object.prototype);
export const stored = JSON.parse(readFileSync(new URL('../prints.json', import.meta.url), 'utf8')) as Prints;
export const of = (kind: string): Prints['cases'] => stored.cases.filter((c) => c.of === kind);
/** Every case of these kinds (and of this land) that gives something else than it did, and which of its fields; the first few of each kind, and how many more. From the bottom up: the first is the one to look at. */
export function differences(kinds: readonly string[], land?: string, few = 6): string[] {
  return KINDS.filter((k) => kinds.includes(k)).flatMap((kind) => {
    const other = of(kind).filter((c) => c.land === land).flatMap((c) => {
      const was = c.gives, is = givenBy(c, stored.lands), what = [kind, c.land, JSON.stringify(c.ask)].filter((v) => v !== undefined).join(' ');
      if (typeof was === 'string' || typeof is === 'string') return was === is ? [] : [what];
      const fields = [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((k) => was[k] !== is[k]);
      return fields.length ? [`${what}: ${fields.join(', ')}`] : [];
    });
    return other.length > few ? [...other.slice(0, few), `and ${other.length - few} more of ${kind} (meant? \`npm run prints\` writes them anew)`] : other;
  });
}
