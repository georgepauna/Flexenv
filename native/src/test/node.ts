// Node's side of native/port.py: writes the models that the cases ask for, or what a case gives in full, one line to a number.
//   tsx native/src/test/node.ts models <file>
//   tsx native/src/test/node.ts dump <folder> <case>.<field> …
import { readFileSync, writeFileSync } from 'node:fs';
import { plan, type Request } from '../../../src/core';
import { landOf, MAKES, type Prints } from '../../../tests/support/prints';

const [what, to, ...which] = process.argv.slice(2), stored = JSON.parse(readFileSync(new URL('../../../tests/prints.json', import.meta.url), 'utf8')) as Prints;
if (what === 'models') {
  const out: Record<string, unknown> = {}, take = (r: Request): void => void (out[JSON.stringify(r)] ??= plan(r).model);
  for (const l of Object.values(stored.lands)) take(l.request);
  for (const c of stored.cases) if (c.of === 'plan') take(c.ask as Request); else if (c.ask.request) take(c.ask.request as Request);
  writeFileSync(to, JSON.stringify(out));
} else for (const w of which) {
  const dot = w.indexOf('.'), field = w.slice(dot + 1), c = stored.cases[+w.slice(0, dot)], all = MAKES[c.of].does(c.ask, c.land === undefined ? undefined : landOf(stored.lands[c.land])), lines: string[] = [];
  const see = (v: unknown, at: string): void => {
    if (v === undefined || v === null) lines.push(`${at} -`);
    else if (typeof v === 'string') lines.push(`${at} ${JSON.stringify(v)}`);
    else if (typeof v !== 'object') lines.push(`${at} ${String(v)}`);
    else if (ArrayBuffer.isView(v) || Array.isArray(v)) {
      const l = v as unknown[];
      lines.push(`${at} list ${l.length}`);
      for (let i = 0; i < l.length; i++) see(l[i], `${at}[${i}]`);
    } else {
      const o = v as Record<string, unknown>, keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
      lines.push(`${at} names ${keys.length}`);
      for (const k of keys) see(o[k], `${at}.${k}`);
    }
  };
  see(field === 'all' ? all : (all as Record<string, unknown>)[field], '');
  writeFileSync(`${to}/${w}.txt`, lines.join('\n') + '\n');
}
