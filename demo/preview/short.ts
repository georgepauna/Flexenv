// What is shown, written short enough for an address: `place:fjord,world:norse,seed:7,params:(walls:600)`. It is JSON with
// fewer marks (words stand bare, a thing is in round brackets and a list in `!(…)`), so that what somebody is sent can be read
// and mended by hand. JSON itself is understood too.
const BARE = /^[a-zA-Z_][\w./-]*$/;

export function write(v: unknown, top = true): string {
  if (v === null) return '!n';
  if (v === true) return '!t';
  if (v === false) return '!f';
  // (a millimetre is as fine as anything here is meant)
  if (typeof v === 'number') return String(Number.isFinite(v) ? Math.round(v * 1000) / 1000 || 0 : 0);
  if (typeof v === 'string') return BARE.test(v) ? v : `'${v.replace(/[!']/g, '!$&')}'`;
  if (Array.isArray(v)) return `!(${v.map((x) => write(x ?? null, false)).join(',')})`;
  const all = Object.entries(v as object).filter(([, x]) => x !== undefined).map(([k, x]) => `${write(k)}:${write(x, false)}`).join(',');
  return top ? all : `(${all})`;
}

export function read(s: string): unknown {
  let i = 0;
  const wrong = (what: string): never => {
    throw new Error(`${what} at character ${i + 1} of the address`);
  }, eat = (c: string): void => void (s[i] === c ? i++ : wrong(`"${c}" is wanted`));
  const list = <T>(end: string, one: () => T): T[] => {
    const out: T[] = [];
    if (s[i] !== end && i < s.length) for (out.push(one()); s[i] === ','; ) i++, out.push(one());
    return out;
  };
  const word = (): string => {
    if (s[i] === "'") {
      let w = '';
      for (i++; s[i] !== "'"; i++) {
        if (i >= s.length) wrong("a closing ' is wanted");
        w += s[i] === '!' ? s[++i] : s[i];
      }
      return i++, w;
    }
    const from = i;
    while (i < s.length && /[\w./-]/.test(s[i])) i++;
    return i > from ? s.slice(from, i) : wrong('a word is wanted');
  };
  const things = (end: string): Record<string, unknown> => Object.fromEntries(list(end, () => {
    const k = word();
    return eat(':'), [k, value()];
  }));
  const value = (): unknown => {
    if (s[i] === '(') {
      const o = (i++, things(')'));
      return eat(')'), o;
    }
    if (s[i] === '!') {
      const c = s[++i];
      if (c === '(') {
        const l = (i++, list(')', value));
        return eat(')'), l;
      }
      return i++, c === 't' ? true : c === 'f' ? false : c === 'n' ? null : wrong('!t, !f, !n or !( is wanted');
    }
    if (s[i] === "'") return word();
    const w = word();
    return /^-?(\d|\.\d)/.test(w) && Number.isFinite(Number(w)) ? Number(w) : w;
  };
  if (/^\s*\{/.test(s)) return JSON.parse(s);
  const all = things('');
  return i < s.length ? wrong('the end is wanted') : all;
}

/** As the part of an address after its `#`, and back. */
export const toHash = (v: unknown): string => encodeURI(write(v)).replace(/#/g, '%23');
export const fromHash = (h: string): unknown => read(decodeURIComponent(h.replace(/^#/, '')));
