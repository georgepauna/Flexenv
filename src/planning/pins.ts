// What a request pins to the map: a summit here, a lake there, no water in the middle. Some of it can be laid down (a said
// river runs where it is said); the rest is tried on a coarse land made of the model, and told where it does not hold.
import { alongLine, boxOf, inside, offRing, type Ring, type V2 } from '../geom';
import { shape } from '../land';
import { LAKE, NONE, SEA, type Land } from '../land/types';
import { clamp, cos, len, sin, tan, PI, TAU } from '../maths';
import type { Form, Model, Work } from '../model';
import type { Constraint } from '../request';
import { linear } from '../land/raster';

type Pin<K extends string> = Extract<Constraint, { place: K }>;
type Ban = Extract<Constraint, { forbid: unknown }>;
const metres = (v: number): string => `${Math.round(v)} m`, spot = (p: V2): string => `[${p.map((v) => Math.round(v)).join(', ')}]`;
const saying = (c: Constraint): string => ('forbid' in c ? `no ${c.forbid === 'steep' ? 'steep ground' : c.forbid} round ${spot(middle(c.within))}` : c.place === 'river' ? `the river from ${spot(c.line[0])} to ${spot(c.line[c.line.length - 1])}` : `the ${c.place} at ${spot(c.at)}`);
const middle = (r: Ring): V2 => {
  const b = boxOf(r);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
};
const round = ([x, z]: V2, radius: number, n = 20): Ring => Array.from({ length: n }, (_, i) => [Math.round((x + radius * cos((i / n) * TAU)) * 100) / 100, Math.round((z + radius * sin((i / n) * TAU)) * 100) / 100]);
/** How wide the foot of a summit is, where nobody says. */
const footOf = (p: Pin<'peak'>, size: V2): number => p.radius ?? clamp((p.height ?? 60) * 2.3, 40, Math.min(...size) * 0.45);

/** Pins that no land could hold together, each said once. */
export function clashes(pins: readonly Constraint[], size: V2): string[] {
  const out: string[] = [], within = ([x, z]: V2): boolean => Math.abs(x) <= size[0] / 2 && Math.abs(z) <= size[1] / 2, ringOf = (c: Constraint): Ring | null => ('forbid' in c || c.place === 'river' ? null : round(c.at, c.place === 'peak' ? footOf(c, size) * 0.3 : c.radius));
  for (const c of pins) {
    if (!('forbid' in c) && c.place !== 'river' && !within(c.at)) out.push(`${saying(c)} is outside the place, which is ${size.join(' x ')} m about its middle`);
    if (!('forbid' in c) && c.place === 'river' && !c.line.some(within)) out.push(`${saying(c)} is all outside the place`);
    if ('forbid' in c && !c.within.some(within) && !inside(c.within, 0, 0)) out.push(`${saying(c)}: the outline is outside the place`);
    if (!('forbid' in c) && c.place !== 'peak' && c.place !== 'river' && c.radius > Math.min(...size) / 2) out.push(`${saying(c)} is ${metres(c.radius * 2)} across, more than the place`);
  }
  pins.forEach((a, i) => pins.slice(i + 1).forEach((b) => {
    if ((a.soft || b.soft) || ('forbid' in a && 'forbid' in b)) return;
    if (!('forbid' in a) && !('forbid' in b)) {
      if (a.place === 'river' && b.place === 'river') return;
      const [p, q] = a.place === 'river' ? [b, a] : [a, b];
      // (a river may go through a lake)
      if (p.place === 'lake' && q.place === 'river') return;
      if (q.place === 'river' ? alongLine(q.line, ...(p as Pin<'peak'>).at).far < (q.width ?? 6) / 2 + (p.place === 'clearing' ? p.radius : 5) : len((p as Pin<'peak'>).at[0] - q.at[0], (p as Pin<'peak'>).at[1] - q.at[1]) < reachOf(p as Pin<'peak'>) + reachOf(q)) out.push(`${saying(a)} and ${saying(b)} lie on one another`);
      return;
    }
    const [ban, pin] = 'forbid' in a ? [a, b as Exclude<Constraint, Ban>] : [b as Ban, a], ring = ringOf(pin);
    if (ban.forbid === 'water' && (pin.place === 'lake' ? offRing(ban.within, ...pin.at) < pin.radius * 0.8 : pin.place === 'river' && pin.line.some((p, n) => n > 0 && [0, 0.25, 0.5, 0.75, 1].some((t) => inside(ban.within, pin.line[n - 1][0] + (p[0] - pin.line[n - 1][0]) * t, pin.line[n - 1][1] + (p[1] - pin.line[n - 1][1]) * t))))) out.push(`${saying(pin)} lies where water is forbidden`);
    if (ban.forbid === 'steep' && pin.place === 'peak' && (pin.height ?? 0) > footOf(pin, size) * 0.5 && ring!.some((p) => inside(ban.within, ...p))) out.push(`${saying(pin)} stands where steep ground is forbidden`);
  }));
  return out;
}
const reachOf = (p: Pin<'peak'> | Pin<'lake'> | Pin<'clearing'>): number => (p.place === 'peak' ? 8 : p.radius);

/** A land of the model on a raster of about a hundred and thirty points a side. By itself it takes a third of the time that it takes with the country round it, which sends it water. */
const trial = (m: Model, alone = false): Land => {
  const long = Math.max(...m.size);
  let cell = m.grid.cell;
  while (cell * 2 <= long / 128) cell *= 2;
  return shape({ ...m, grid: { ...m.grid, cell }, works: [], use: undefined, ...(alone ? { beyond: 'void' } : {}) });
};
const pointsIn = (l: Land, ring: Ring): number[] => {
  const [w, d] = l.model.size, b = boxOf(ring), out: number[] = [];
  for (let j = Math.max(0, Math.ceil((b[1] + d / 2) / l.cell)); j <= Math.min(l.nz - 1, (b[3] + d / 2) / l.cell); j++) for (let i = Math.max(0, Math.ceil((b[0] + w / 2) / l.cell)); i <= Math.min(l.nx - 1, (b[2] + w / 2) / l.cell); i++) if (inside(ring, i * l.cell - w / 2, j * l.cell - d / 2)) out.push(j * l.nx + i);
  return out;
};
const heightIn = (l: Land, [x, z]: V2): number => linear(l.height, l.nx, l.nz, (x + l.model.size[0] / 2) / l.cell, (z + l.model.size[1] / 2) / l.cell);
const slopeIn = (l: Land, k: number): number => {
  const i = k % l.nx, j = (k - i) / l.nx, a = i > 0 ? k - 1 : k, b = i < l.nx - 1 ? k + 1 : k, c = j > 0 ? k - l.nx : k, d = j < l.nz - 1 ? k + l.nx : k;
  return len((l.height[b] - l.height[a]) / ((b - a) * l.cell), (l.height[d] - l.height[c]) / (((d - c) / l.nx) * l.cell));
};
const wetIn = (l: Land, k: number): boolean => l.body[k] !== NONE && l.height[k] < (l.body[k] === SEA ? 0 : l.lakes[l.body[k] - LAKE].level);
/** The river that comes into an outline, if one does; not further in than its bank does not count. */
const riverIn = (l: Land, ring: Ring): string | undefined => l.rivers.find((r) => r.line.some((p, i) => offRing(ring, ...p) < r.width[i] / 2))?.id;

/** Lays pins into a model and tries it. `missed` says of each why it does not hold, or nothing. `thirsty`: no more water than was said, which is the last way out of having some where none may be. */
export function tryPins(bare: Model, pins: readonly Constraint[], o: { thirsty: boolean }): { model: Model; missed: (string | null)[] } {
  const works: Work[] = [], forms: Form[] = [], peaks = new Map<number, Extract<Form, { kind: 'peak' }>>(), said = [...bare.waters.said], held = [...bare.waters.held], id = (what: string, i: number): string => `pinned/${what}/${i + 1}`;
  pins.forEach((c, i) => {
    if ('forbid' in c) {
      if (c.forbid === 'trees') works.push({ id: id('no trees', i), kind: 'clear', outline: [[c.within]], layers: ['trees'], margin: 2 });
    } else if (c.place === 'lake') held.push({ id: id('lake', i), at: c.at, radius: c.radius });
    else if (c.place === 'river') said.push({ id: id('river', i), line: c.line, width: c.width ?? 6, depth: clamp(0.35 * Math.sqrt(c.width ?? 6), 0.3, 8) });
    else if (c.place === 'clearing') works.push({ id: id('clearing', i), kind: 'level', outline: round(c.at, c.radius), skirt: { slope: 26 } }, { id: id('clearing/open', i), kind: 'clear', outline: [[round(c.at, c.radius)]], layers: ['trees', 'under', 'rocks'], margin: 3 });
  });
  const no = pins.filter((c): c is Ban => 'forbid' in c && c.forbid === 'water');
  const base: Model = { ...bare, waters: { ...bare.waters, said, held, ...(o.thirsty && no.length ? { rivers: 0, lakes: 0, said: said.filter((r) => r.id.startsWith('pinned/')) } : {}) }, works: [...works, ...bare.works] };
  let land = trial(base, true);
  pins.forEach((c, i) => {
    if ('forbid' in c || c.place !== 'peak') return;
    const radius = footOf(c, bare.size), up = Math.max(12, (c.height ?? Infinity) === Infinity ? Math.max(40, radius * 0.4) : c.height! - heightIn(land, c.at));
    peaks.set(i, { kind: 'peak', at: c.at, radius, height: up, shape: up > radius * 0.42 ? 'horn' : up > radius * 0.25 ? 'cone' : 'dome', rough: 0.5 });
  });
  const made = (): Model => ({ ...base, forms: [...base.forms, ...forms, ...[...peaks.values()].map((f) => ({ ...f, height: Math.round(f.height * 10) / 10 }))] });
  /** The highest ground near where a summit was asked for. */
  const topOf = (c: Pin<'peak'>): { y: number; far: number } => {
    let y = -Infinity, far = 0;
    for (const k of pointsIn(land, round(c.at, Math.max(land.cell * 2.2, footOf(c, bare.size) * 0.4)))) if (land.height[k] > y) (y = land.height[k]), (far = len((k % land.nx) * land.cell - bare.size[0] / 2 - c.at[0], ((k / land.nx) | 0) * land.cell - bare.size[1] / 2 - c.at[1]));
    return { y, far };
  };
  // (rain takes some of a summit: it is raised by as much as is missing until it stands as high as it was asked to)
  const near = (c: Pin<'peak'>, y: number): boolean => c.height === undefined || Math.abs(y - c.height) <= Math.max(4, c.height * 0.05);
  const raise = (times: number, alone: boolean): void => {
    for (let t = 0; t < times; t++) {
      land = trial(made(), alone);
      let good = true;
      for (const [i, f] of peaks) {
        const c = pins[i] as Pin<'peak'>, { y } = topOf(c);
        if (near(c, y)) continue;
        (good = false), (f.height = Math.max(4, f.height + (c.height! - y) * 1.1));
      }
      if (good) return;
    }
  }, tell = (): (string | null)[] => pins.map((c, i): string | null => {
    const why = whyNot(c, i);
    return why ? `${saying(c)}: ${why}` : null;
  });
  if (peaks.size) raise(4, true);
  // (what does not hold by itself will not with more water: the long way only for one that may do)
  const first = tell();
  if (first.some((why, i) => why && !pins[i].soft)) return { model: made(), missed: first };
  if (peaks.size) raise(2, false);
  else land = trial(base);
  return { model: made(), missed: tell() };

  function whyNot(c: Constraint, i: number): string | null {
    if ('forbid' in c) {
      if (c.forbid === 'trees') return null;
      const all = pointsIn(land, c.within);
      if (c.forbid === 'water') {
        const wet = all.filter((k) => wetIn(land, k)).length, r = riverIn(land, c.within);
        return wet ? `${land.body[all.find((k) => wetIn(land, k))!] === SEA ? 'the sea' : 'a lake'} covers ${Math.max(1, Math.round((wet / all.length) * 100))} % of it` : r ? 'a stream runs through it' : null;
      }
      const most = tan(((c.slope ?? 25) * PI) / 180), steep = all.filter((k) => slopeIn(land, k) > most).length;
      return steep > all.length * 0.02 ? `${Math.round((steep / all.length) * 100)} % of it is steeper than ${c.slope ?? 25} degrees` : null;
    }
    if (c.place === 'peak') {
      const { y, far } = topOf(c);
      return !near(c, y) ? `it comes to ${metres(y)} and not to ${metres(c.height!)}` : far > Math.max(land.cell * 2, footOf(c, bare.size) * 0.36) ? 'the ground beside it stands higher' : null;
    }
    if (c.place === 'lake') {
      const l = land.lakes.find((q) => q.id === id('lake', i));
      return l && l.area > 0.4 * PI * c.radius * c.radius ? null : wetIn(land, pointsIn(land, round(c.at, land.cell * 1.5))[0] ?? 0) ? 'other water lies there' : 'the ground there holds no water';
    }
    if (c.place === 'river') {
      const own = land.rivers.filter((r) => r.id === id('river', i) || r.id.startsWith(`${id('river', i)}/`)), wide = Math.max(land.cell * 3, (c.width ?? 6) * 2), on = c.line.filter((p) => Math.abs(p[0]) < bare.size[0] / 2 && Math.abs(p[1]) < bare.size[1] / 2 && !own.some((r) => alongLine(r.line, ...p).far < wide) && !wetIn(land, pointsIn(land, round(p, land.cell * 1.5))[0] ?? 0));
      return own.length && !on.length ? null : own.length ? `it cannot run by ${spot(on[0])}` : 'no water runs there';
    }
    const all = pointsIn(land, round(c.at, Math.max(c.radius, land.cell * 1.5))), wet = all.some((k) => wetIn(land, k)) || riverIn(land, round(c.at, c.radius + 2)) !== undefined, hs = all.map((k) => land.height[k]);
    return wet ? 'water lies there' : Math.max(...hs) - Math.min(...hs) > Math.max(6, c.radius * 1.1) ? `the ground there rises ${metres(Math.max(...hs) - Math.min(...hs))} from one side to the other` : null;
  }
}
