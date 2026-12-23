// High country, and what ice, water and fire make of it. Slopes are what one sees there, so each has a floor, a saddle or
// a shoulder that is level, and a way to it.
import type { V2 } from '../../geom';
import { firnLine } from '../../land/ice';
import { clamp, cos, len, lerp, sin, smooth, TAU } from '../../maths';
import type { Form } from '../../model';
import type { PlaceDef } from '../places';
import { age, along, anywhere, apart, armOf, around, blob, curve, farther, hill, landward, layOf, nearest, offLine, rolls, said, seaIn, shortOf, snake, strip, water, winding } from './kit';

export const MOUNTAIN: PlaceDef[] = [{
  id: 'highlands', label: 'Highlands', says: 'Broad old mountains, bare on top, and a long glen between them with a loch in it', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    high: { says: 'From the glen to the tops, metres', unit: 'm', range: [320, 700], grows: 0.5 },
    loch: { says: 'How long the loch is, beside the whole glen, 0 (none) to 1', range: [0.25, 0.6], pin: [0, 1] },
    side: { says: 'Whether a second glen comes in from the side', chance: 0.6 },
  },
  usual: { warmth: [5, 8], swing: [6, 9], rain: [0.62, 0.85], latitude: [55, 59] },
  bones: (c) => {
    const r = c.rng('highlands'), l = layOf(c, true), S = c.least, high = c.num('high'), way = curve(l.line(winding(r, [r.range(-0.14, 0.14) * S, -l.out], [r.range(-0.14, 0.14) * S, l.out], 3, S * 0.09))), floor = S * 0.05, sides = clamp(high * 2.4, S * 0.12, S * 0.3), forms: Form[] = [{ kind: 'base', height: 190, tilt: l.at(0, 0.011) }, rolls(high * 0.16, S * 0.24, { crest: 0.2, rough: 0.5 })];
    for (const hand of [1, -1]) {
      const u = hand * S * r.range(0.25, 0.37), line = winding(r, [u, -l.out], [u * r.range(0.8, 1.3), l.out], 3, S * 0.07);
      forms.push({ kind: 'range', line: l.line(line), heights: line.map(() => high * r.range(0.62, 1.05)), width: S * r.range(0.27, 0.34), sharp: 0.32, rough: 0.6 });
    }
    if (c.yes('side')) {
      const at = along(way, r.range(0.42, 0.58)), hand = r.chance(0.5) ? 1 : -1;
      forms.push({ kind: 'valley', line: shortOf(curve([l.at(hand * l.out, r.range(-0.4, 0.1) * S), l.at(hand * S * 0.28, r.range(-0.15, 0.1) * S), at], 8), way, floor / 2 + sides * 0.5), floor: floor * 0.6, depth: 85, sides: sides * 0.75, round: 0.4 });
    }
    forms.push({ kind: 'valley', line: way, floor, depth: 95, sides, round: 0.4 });
    // the ice dug deepest in the middle of the glen
    const long = c.num('loch'), from = r.range(0.3, 0.5) - long * 0.25, part = (t: number): V2 => along(way, 0.14 + 0.72 * (from + long * t));
    if (long > 0.02) forms.push({ kind: 'valley', line: Array.from({ length: 7 }, (_, i) => part(i / 6)), floor: floor * 0.7, depth: clamp(S * 0.0075, 9, 36), sides: floor * 0.5, round: 0.5 });
    // (streams are kept from filling it, or from cutting its lip)
    const each = (floor * 0.5) / (long * 0.72 * S);
    for (let t = -each; long > 0.02 && t < 1 + each * 2; t += each) forms.push({ kind: 'hollow', at: part(t), radius: floor * r.range(0.45, 0.75), depth: t > 0.1 && t < 0.9 ? r.range(0.3, 3) : 0.1, flat: 0.3 });
    return { forms, age: age(0.4, { ice: 0.2, repose: 36, loose: 0.7 }), waters: water({ rivers: 0.5, lakes: 0.4, clear: 3, tint: '#1f2a26' }), stones: [['granite', 3], ['slate', 2]] };
  },
}, {
  id: 'range', label: 'Mountain range', says: 'A chain of peaks with a pass over it, foothills before it and level ground at its foot', size: { usual: 4096, least: 1024, most: 16384 },
  params: {
    high: { says: 'From the foot to the peaks, metres', unit: 'm', range: [800, 1300], grows: 0.7 },
    pass: { says: 'How high the pass is, beside the peaks, 0 to 1', range: [0.3, 0.5], pin: [0.1, 0.9] },
    lie: { says: 'How it stands: `wall` one chain from side to side, `massif` one great mountain and its arms, `pair` two chains with a long valley between', of: ['wall', 'massif', 'pair'] },
  },
  usual: { warmth: [6, 9], swing: [7, 10], rain: [0.6, 0.8], latitude: [43, 52] },
  bones: (c) => {
    // high enough that snow outlives the summer on its tops, but where the country is warm to its heights
    const r = c.rng('range'), l = layOf(c, true), S = c.least, high = c.num('high'), lie = c.word('lie'), low = c.num('pass'), foot = clamp(firnLine(c.climate) - high * 0.58, 300, 2300), forms: Form[] = [{ kind: 'base', height: foot }, rolls(high * 0.07, S * 0.26, { crest: 0.25, rough: 0.5 })], at = r.range(-0.2, 0.2) * S;
    const tall = high, chain = (u: number, top: number, saddle: number, w: number): void => {
      const vs = [-l.out * 1.02, saddle - S * r.range(0.3, 0.42), saddle - S * 0.14, saddle, saddle + S * 0.14, saddle + S * r.range(0.3, 0.42), l.out * 1.02];
      forms.push({ kind: 'range', line: l.line(vs.map((v): V2 => [u + r.range(-0.05, 0.05) * S, v])), heights: [0.7, saddle > 0 ? 1 : r.range(0.75, 0.95), r.range(0.7, 0.9), low * 1.05, r.range(0.7, 0.9), saddle > 0 ? r.range(0.75, 0.95) : 1, 0.75].map((k) => k * top), width: w, sharp: 0.72, rough: 0.6 });
      // the way over: a valley up to the saddle from each side
      const [p] = l.line([[u, saddle]]);
      for (const hand of [1, -1]) forms.push({ kind: 'valley', line: curve([p, l.at(u + hand * w * 0.55, saddle + r.range(-0.07, 0.07) * S), l.at(u + hand * w * 1.15, saddle + r.range(-0.12, 0.12) * S)]), floor: S * 0.022, depth: top * 0.06, sides: S * 0.09, round: 0.5 });
    };
    if (lie === 'wall') chain((r.chance(0.5) ? 1 : -1) * r.range(0.1, 0.18) * S, tall, at, S * 0.42);
    else if (lie === 'pair') chain(-S * r.range(0.34, 0.42), tall, at, S * 0.34), chain(S * r.range(0.34, 0.42), tall * r.range(0.65, 0.9), r.range(-0.2, 0.2) * S, S * 0.32);
    else {
      const [mu, mv] = [r.range(-0.1, 0.1) * S, r.range(-0.1, 0.1) * S], turn = r() * TAU, many = r.int(3, 4);
      forms.push({ kind: 'peak', at: l.at(mu, mv), radius: S * 0.3, height: tall * 0.9, shape: 'horn', rough: 0.7 });
      for (let i = 0; i < many; i++) {
        const a = turn + ((i + r.range(-0.18, 0.18)) / many) * TAU, d = (k: number): V2 => l.at(mu + cos(a + k * 0.2) * S * k, mv + sin(a + k * 0.2) * S * k);
        forms.push({ kind: 'range', line: [d(0.05), d(0.18), d(0.3), d(0.42)], heights: [0.78, low * 1.1, r.range(0.5, 0.75), 0.3].map((k) => k * tall), width: S * 0.2, sharp: 0.7, rough: 0.6 });
      }
    }
    return { forms, age: age(0.55, { ice: c.climate.warmth < 14 ? 0.35 : 0, repose: 37, loose: 0.55 }), waters: water({ rivers: 0.4, lakes: 0.5, clear: 7, tint: '#2a5f66' }), stones: [['granite', 3], ['limestone', 2], ['slate', 1]] };
  },
}, {
  id: 'plateau', label: 'Plateau', says: 'High level country with a steep edge, and a few ways up through the valleys cut in it', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    high: { says: 'How high it stands over the low ground, metres', unit: 'm', range: [140, 360], grows: 0.5 },
    ways: { says: 'How many valleys are cut into its edge', range: [2, 4], pin: [0, 10], whole: true },
    lie: { says: 'Where its edge runs: `front` across the place, `corner` round two sides, `table` all the way round', of: ['front', 'corner', 'table'] },
  },
  bones: (c) => {
    const r = c.rng('plateau'), l = layOf(c), S = c.least, high = c.num('high'), lie = c.word('lie'), edge = clamp(high * r.range(0.6, 0.95), S * 0.02, S * 0.1), F = l.out * 9, forms: Form[] = [{ kind: 'base', height: 210, tilt: l.at(0, -0.006) }, rolls(high * 0.07, S * 0.2, { crest: 0.1, rough: 0.5 })];
    const v = r.range(-0.22, -0.04) * S, u = r.range(-0.26, -0.1) * S, ring: V2[] = lie === 'front' ? [...winding(r, [-l.out * 1.4, v + r.range(-0.1, 0.1) * S], [l.out * 1.4, v + r.range(-0.1, 0.1) * S], 5, S * 0.06), [l.out * 1.4, F], [-l.out * 1.4, F]] : lie === 'corner' ? [...winding(r, [u, l.out * 1.4], [u + 0.05 * S, v + 0.08 * S], 3, S * 0.045), ...winding(r, [u + 0.12 * S, v], [l.out * 1.4, v + r.range(-0.08, 0.08) * S], 3, S * 0.045), [F, v], [F, F], [u, F]] : blob(r, [r.range(-0.06, 0.06) * S, r.range(-0.06, 0.06) * S], S * r.range(0.3, 0.35), 0.24, { long: r.range(1, 1.5) });
    forms.push({ kind: 'shelf', outline: l.line(ring), height: high, edge, steps: r.int(1, 3), rough: 0.7 });
    // the ways up: each from the low ground some way into the high, and shallower as it goes
    const rim = lie === 'table' ? ring : ring.slice(1, -3), many = c.num('ways');
    for (let i = 0; i < many; i++) {
      const k = Math.min(rim.length - 1, Math.floor(((i + r.range(0.25, 0.75)) / many) * rim.length)), [a, b] = rim[k], inward: V2 = lie === 'table' ? [-a, -b] : lie === 'corner' && k < 4 ? [1, 0.2] : [r.range(-0.3, 0.3), 1], d = len(...inward), p = (t: number, off = 0): V2 => [a + (inward[0] / d) * t * S + (inward[1] / d) * off * S, b + (inward[1] / d) * t * S - (inward[0] / d) * off * S];
      const foot = (edge * 0.5) / S;
      for (const [t, deep] of [[0.11, 0.44], [0.21, 0.28]] as const) forms.push({ kind: 'valley', line: curve(l.line([p(foot + t, r.range(-0.04, 0.04)), p(foot + t * 0.5, r.range(-0.02, 0.02)), p(foot)]), 4), floor: S * 0.016, depth: high * deep, sides: S * 0.055, round: 0.3 });
    }
    return { forms, age: age(0.38, { repose: 37, loose: 0.45 }), waters: water({ rivers: 0.45, lakes: 0.15 }), stones: [['sandstone', 2], ['limestone', 2], ['basalt', 2], ['granite', 1]] };
  },
}, {
  id: 'fjord', label: 'Fjord', says: 'An arm of the sea between steep walls, falls from the valleys that hang over it, and flat green land at its head', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    walls: { says: 'How high the walls stand over the water, metres', unit: 'm', range: [420, 820], grows: 0.6 },
    wide: { says: 'How wide the water is, metres', unit: 'm', range: [420, 760], grows: 0.8 },
    arm: { says: 'Whether a second arm leaves it', chance: 0.5 },
  },
  climate: { rain: [0.35, 1] }, usual: { warmth: [2, 6], swing: [8, 12], rain: [0.6, 0.8], latitude: [58, 68] },
  bones: (c) => {
    const r = c.rng('fjord'), l = layOf(c, true), S = c.least, high = c.num('walls'), wide = c.num('wide'), head = r.range(0.14, 0.26) * S, hand = r.chance(0.5) ? 1 : -1, sides = clamp(high * 0.8, S * 0.05, S * 0.2), base = high * 0.8, bed = clamp(wide * 0.12, 25, 110);
    // (a wall comes up out of the water some way from the foot of it: the bed is that much narrower than the water)
    const floor = Math.max(wide - sides * 0.84, wide * 0.2), line = winding(r, [r.range(-0.1, 0.1) * S, -l.out], [r.range(-0.1, 0.1) * S, head], 2, S * 0.09), end = line[line.length - 1], up = [[end[0] + r.range(-0.08, 0.08) * S, head + S * 0.16], [end[0] + r.range(-0.2, 0.2) * S, l.out]] as V2[], all = curve(l.line([...line, ...up])), clear = floor / 2 + sides;
    const forms: Form[] = [{ kind: 'base', height: base, tilt: l.at(0, -0.014) }];
    // the tops are thrown up on both sides and not over the water: how deep it lies must not be left to them
    forms.push(rolls(high * 0.3, S * 0.36, { crest: 0.45, rough: 0.55, within: around(c, strip(farther(all), clear * 0.7)), fade: sides }));
    for (const side of [1, -1]) forms.push({ kind: 'range', line: l.line(winding(r, [side * S * r.range(0.4, 0.48), -l.out], [side * S * r.range(0.4, 0.48), l.out], 3, S * 0.04)), heights: [high * 0.3, high * 0.55, high * r.range(0.4, 0.7), high * 0.6, high * 0.4], width: Math.max(S * 0.12, S * 0.42 - clear), sharp: 0.6, rough: 0.7 });
    // valleys that a lesser ice cut: they end high in the wall, where the deep one took away what they led to
    for (let i = 0; i < 3; i++) {
      const at = along(all, 0.34 + i * 0.14 + r.range(-0.03, 0.03)), far = l.at((i % 2 ? hand : -hand) * S * 0.46, r.range(-0.12, 0.12) * S);
      // (they stop short of the middle of the deep one, or its floor would be graded down to theirs)
      let k = 0.1;
      while (k < 0.8 && offLine(all, [at[0] + far[0] * k, at[1] + far[1] * k]) < Math.max(clear * 0.78, S * 0.1)) k += 0.02;
      forms.push({ kind: 'valley', line: [[at[0] + far[0], at[1] + far[1]], [at[0] + far[0] * k, at[1] + far[1] * k]], floor: S * 0.026, depth: base * r.range(0.4, 0.55), sides: S * 0.08, round: 0.7 });
    }
    // one trough from end to end, and in the upper part of it what the river brought: level land, and a bank under water before it
    const front = l.line([[-l.out * 9, head], [end[0] - wide, head + S * 0.02], [end[0], head - S * 0.03], [end[0] + wide, head + S * 0.02], [l.out * 9, head], [l.out * 9, l.out * 9], [-l.out * 9, l.out * 9]]), flow = clamp(S * 0.002, 4, 9);
    forms.push({ kind: 'valley', line: all, floor, depth: base + bed, sides, round: 0.92 }, { kind: 'valley', line: curve(l.line([[end[0], head + S * 0.03], ...up])), floor: Math.max(floor * 1.5, S * 0.16), depth: 1, sides: sides * 0.8, round: 0.9 });
    if (c.yes('arm')) forms.push({ kind: 'valley', line: curve([l.at(hand * l.out * 0.9, r.range(-0.2, 0.02) * S), l.at(hand * S * 0.24, r.range(-0.14, 0.04) * S), along(all, r.range(0.36, 0.44))]), floor: floor * 0.5, depth: base + bed * 0.5, sides: sides * 0.85, round: 0.9 });
    // (low walls bring less down than would lift it out of the sea)
    forms.push({ kind: 'shelf', outline: front, height: bed - head * 0.014 + 1 + 3 * clamp((2560 - S) / 1536), edge: bed * 2.6, rough: 0.15 });
    // (laid at the sea's own level: what comes down the walls lifts it some metres. Ice and streams would dig it out again)
    for (const v of [0.06, 0.16]) forms.push({ kind: 'hollow', at: l.at(lerp(end[0], up[0][0], v / 0.16), head + v * S), radius: S * 0.125 + floor * 0.55, depth: 0.3, flat: 0.88 });
    return { forms, age: age(0.36, { ice: 0.6, repose: 42, loose: 0.3 }), waters: seaIn(c, { rivers: 0.5, lakes: 0.25, clear: 8, tint: '#123c46', said: [said('river', snake(r, curve(l.line([[...up[1]], [...up[0]], [...end], [lerp(end[0], line[line.length - 2][0], 0.25), lerp(end[1], line[line.length - 2][1], 0.25)]])), S * 0.02, S * 0.09), flow)] }), stones: [['granite', 4], ['slate', 1]], beyond: 'same' };
  },
}, {
  id: 'falls', label: 'Falls', says: 'A broad river over the broken edge of the high ground in one leap or two, with a pool under it and green level land before it', size: { usual: 1024, least: 256, most: 2048 },
  params: {
    drop: { says: 'How far the water falls, metres', unit: 'm', range: [28, 64], pin: [6, 200], grows: 0.5 },
    width: { says: 'How wide the river is, metres', unit: 'm', range: [30, 62], pin: [2, 140], grows: 0.5 },
    leaps: { says: 'In how many leaps it comes down', range: [1, 2], pin: [1, 4], whole: true },
  },
  bones: (c) => {
    const r = c.rng('falls'), l = layOf(c), S = c.least, drop = c.num('drop'), wide = c.num('width'), leaps = c.num('leaps'), u = r.range(-0.14, 0.14) * S, v = r.range(-0.02, 0.12) * S, notch = S * r.range(0.07, 0.14), forms: Form[] = [{ kind: 'base', height: 90, tilt: l.at(0, -0.016) }, rolls(5 + drop * 0.22, S * 0.36, { crest: 0.15, rough: 0.5 })], each = drop / leaps, step = Math.max(wide * 2.4, each * 1.1), edge = Math.max(3, each * 0.2);
    // (the river's own shallow valley first: the high ground lifts it whole, and does not let it down to the edge by degrees)
    const upper = winding(r, [u + r.range(-0.24, 0.24) * S, l.out], [u, v + notch + leaps * step + S * 0.05], 2, S * 0.05), lower = winding(r, [u, v - notch * 0.4], [u + r.range(-0.3, 0.3) * S, -l.out], 2, S * 0.09), line = curve(l.line([...upper, [u, v + notch * 0.7], ...lower]), 6);
    forms.push({ kind: 'valley', line, floor: wide * 2.2, depth: 4 + wide * 0.08, sides: S * 0.08, round: 0.3 });
    // One edge for all the leaps, gone back furthest where the river comes over it. The ledges between them are of the river's making, so they draw together away from it.
    const face = (hand: number): V2[] => winding(r, [hand * l.out * 1.4, v + r.range(-0.2, 0) * S], [u + hand * (S * 0.1 + wide), v - notch * 0.3], 3, S * 0.07), brow: V2[] = [...face(-1), [u - wide * 0.9 - S * 0.02, v + notch * 0.7], [u, v + notch], [u + wide * 0.9 + S * 0.02, v + notch * 0.7], ...face(1).reverse()];
    for (let i = 0; i < leaps; i++) {
      const edgeOf = brow.map(([a, b]): V2 => [a, b + i * step * lerp(1, 0.3, smooth(S * 0.05, S * 0.4, Math.abs(a - u)))]);
      forms.push({ kind: 'shelf', outline: landward(l, curve(edgeOf, 6)), height: each, edge, rough: 0.7 });
    }
    // a way up beside it, where a dry valley has worn the edge down to a slope
    const hand = r.chance(0.5) ? 1 : -1, way = r.range(0.2, 0.3) * S;
    forms.push({ kind: 'valley', line: curve(l.line([[u + hand * (way + r.range(0, 0.1) * S), v + leaps * step + S * 0.32], [u + hand * way, v + (leaps - 1) * step * 0.5], [u + hand * way * r.range(0.6, 0.8), v - S * 0.3]])), floor: S * 0.02, depth: 1, sides: S * 0.055 + each * 0.6, round: 0.3 });
    forms.push(...hill(r, l.at(u - hand * r.range(0.22, 0.34) * S, v + r.range(0.22, 0.34) * S), S * r.range(0.16, 0.22), drop * r.range(0.5, 0.9)));
    forms.push({ kind: 'hollow', at: l.at(u + r.range(-0.12, 0.12) * S, v - S * 0.2), radius: S * 0.17, depth: 1.5, flat: 0.8 });
    // the pool it has dug at its foot; and rock in the river over the edge, which sends a part of it down on either side
    const long = line.reduce((t, p, i) => (i ? t + len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0), at = line.reduce((t, p, i) => (i && l.back(p)[1] > v + notch ? t + len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : t), 0) / long, pool = nearest(line, l.at(u, v + notch - each * 0.4 - wide * 0.7));
    forms.push({ kind: 'hollow', at: pool, radius: wide * 1.25 + 8, depth: 2 + wide * 0.06, flat: 0.5 });
    const ways = [said('river', line, wide)], part = (m: number): number => clamp(at + m / long, 0.02, 0.98);
    if (wide > 9) for (const side of [1, -1]) if (side === hand || r.chance(0.65)) {
      const from = part(-(wide * r.range(1.6, 2.6) + leaps * step)), to = part(wide * r.range(1.1, 1.7) + 12 + each * 0.3);
      ways.push(said(`arm${ways.length}`, armOf(line, from, to, side * wide * r.range(0.95, 1.3)), wide * r.range(0.22, 0.42)));
    }
    return { forms, age: age(0, { loose: 0.6, repose: 40 }), waters: water({ rivers: 0.35, lakes: 0, clear: 6, tint: '#1f5c5a', said: ways }), stones: [['basalt', 3], ['limestone', 2], ['granite', 2], ['slate', 1]] };
  },
}, {
  id: 'gorge', label: 'Gorge', says: 'A river far down between two walls, level ground on both rims, and a way in where it opens', size: { usual: 1024, least: 256, most: 2048 },
  params: {
    deep: { says: 'From the rim to the river, metres', unit: 'm', range: [60, 140], grows: 0.5 },
    wide: { says: 'How wide its floor is, metres', unit: 'm', range: [18, 40], grows: 0.4 },
  },
  bones: (c) => {
    const r = c.rng('gorge'), l = layOf(c, true), S = c.least, deep = c.num('deep'), wide = c.num('wide'), flow = wide * r.range(0.35, 0.55), line = winding(r, [r.range(-0.18, 0.18) * S, -l.out], [r.range(-0.18, 0.18) * S, l.out], 4, S * 0.1), way = curve(l.line(line)), forms: Form[] = [{ kind: 'base', height: 120 + deep, tilt: l.at(0, 0.014) }, rolls(4 + deep * 0.09, S * 0.36, { crest: 0.1, rough: 0.5 })];
    const sides = deep * r.range(0.45, 0.65);
    forms.push({ kind: 'valley', line: way, floor: wide, depth: deep, sides, round: 0 });
    // where it opens: one side comes down gently, to the foot of the wall and no farther
    const at = along(way, r.chance(0.5) ? r.range(0.3, 0.38) : r.range(0.62, 0.7)), hand = r.chance(0.5) ? 1 : -1, off = l.at(hand * S * 0.4, r.range(-0.16, 0.16) * S);
    for (const [from, k] of [[1, 0.36], [0.55, 0.3]] as const) forms.push({ kind: 'valley', line: shortOf(curve([[at[0] + off[0] * from, at[1] + off[1] * from], [at[0] + off[0] * 0.3, at[1] + off[1] * 0.3], at], 8), way, wide / 2 + sides * 0.5), floor: S * 0.035, depth: deep * k, sides: S * 0.07, round: 0.2 });
    forms.push({ kind: 'hollow', at: [at[0] + off[0] * 0.16, at[1] + off[1] * 0.16], radius: S * 0.07, depth: 2, flat: 0.6 });
    return { forms, age: age(0.16, { loose: 0.1, repose: 42 }), waters: water({ rivers: 0.3, lakes: 0.1, clear: 7, tint: '#1f6460', said: [said('river', snake(r, way, Math.max(1, (wide - flow) * 0.4), wide * 9), flow)] }), stones: [['limestone', 3], ['slate', 2], ['granite', 1], ['basalt', 1]] };
  },
}, {
  id: 'glacier', label: 'Glacier', says: 'A tongue of ice down its valley, peaks at its head, and bare stones, grey water and level gravel before it', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    peaks: { says: 'How high the peaks stand over the ice, metres', unit: 'm', range: [350, 700], grows: 0.5 },
    lake: { says: 'Whether a lake lies at the foot of the ice', chance: 0.6 },
  },
  climate: { warmth: [-1.5, 4], swing: [9, 40], rain: [0.35, 1] }, usual: { warmth: [-1, 2], swing: [9, 12], rain: [0.5, 0.75], latitude: [60, 70] },
  bones: (c) => {
    const r = c.rng('glacier'), l = layOf(c, true), S = c.least, high = c.num('peaks'), firn = firnLine(c.climate), v = -S * r.range(0.08, 0.16), wide = S * r.range(0.13, 0.17), drop = clamp(S * 0.16, 260, 900), foot = Math.max(90, firn - drop - 80);
    // level gravel at the foot, and a long slope that goes up through the height where snow outlives the summer: the ice begins over that and melts before it is down
    const line = winding(r, [r.range(-0.1, 0.1) * S, S * 0.4], [r.range(-0.1, 0.1) * S, -l.out], 2, S * 0.08), way = curve(l.line(line)), forms: Form[] = [{ kind: 'base', height: foot + 150, tilt: l.at(0, 0.008) }, { kind: 'shelf', outline: l.line([[-l.out * 9, v], [l.out * 9, v], [l.out * 9, l.out * 9], [-l.out * 9, l.out * 9]]), height: drop, edge: S * 0.52, rough: 0.1 }, rolls(high * 0.1, S * 0.25, { crest: 0.2, rough: 0.6 })];
    for (const hand of [1, -1]) forms.push({ kind: 'range', line: l.line(winding(r, [hand * S * 0.37, l.out], [hand * S * r.range(0.36, 0.47), -l.out], 3, S * 0.04)), heights: [high * 1.25, high * 1.35, high, high * 0.8, high * 0.6], width: S * 0.27, sharp: 0.7, rough: 0.65 });
    forms.push({ kind: 'range', line: l.line([[-S * 0.4, S * 0.52], [0, S * r.range(0.56, 0.62)], [S * 0.4, S * 0.52]]), heights: [high * 1.2, high * 1.5, high * 1.2], width: S * 0.24, sharp: 0.7, rough: 0.6 }, { kind: 'valley', line: way, floor: wide, depth: 150, sides: S * 0.12, round: 0.9 });
    if (c.yes('lake')) forms.push({ kind: 'hollow', at: nearest(way, l.at(0, v + S * r.range(-0.02, 0.06))), radius: wide * r.range(0.5, 0.65), depth: 14, flat: 0.5, rim: 5 });
    return { forms, age: age(0.42, { ice: 0.6, repose: 39, loose: 0.45 }), waters: water({ rivers: 0.55, lakes: 0.4, clear: 0.9, tint: '#6f8f92' }), stones: [['granite', 3], ['slate', 2]], never: ['boreal', 'woodland', 'rainwood'], beyond: 'same' };
  },
}, {
  id: 'icefield', label: 'Icefield', says: 'Ice to the skyline, tops of buried mountains out of it, and the edge where it breaks', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    peaks: { says: 'How many tops stand out of the ice', range: [2, 5], pin: [0, 12], whole: true },
    relief: { says: 'How far the ice goes up and down, metres', unit: 'm', range: [40, 110], grows: 0.4 },
    edge: { says: 'What it ends at on one side: the `sea`, a wall of `mountains`, or `none` where it goes on', of: ['sea', 'mountains', 'none'] },
  },
  climate: { warmth: [-40, -5], rain: [0.3, 1] }, usual: { warmth: [-14, -8], swing: [8, 12], rain: [0.4, 0.7], latitude: [66, 80] },
  bones: (c) => {
    const r = c.rng('icefield'), l = layOf(c), S = c.least, high = c.num('relief'), edge = c.word('edge'), firn = Math.max(0, firnLine(c.climate)), sea = edge === 'sea' && firn < 260, base = firn + 260, v = -S * r.range(0.2, 0.3);
    const forms: Form[] = [{ kind: 'base', height: base, tilt: l.at(0, -(sea ? 0.06 : 0.02)) }, rolls(high * 0.5, S * 0.34, { crest: 0, rough: 0.3, warp: 0.3 })];
    // tops of a buried range: ridges with bare sides too steep for snow, now and then a horn or a table by itself
    const grain = r() * TAU;
    for (const [i, at] of apart(c.num('peaks'), anywhere(c, r, 0.12), S * 0.2, (p) => l.back(p)[1] > v + S * 0.18).entries()) {
      const tall = S * r.range(0.05, 0.095) + 70;
      if (i % 3 === 2) {
        forms.push({ kind: 'peak', at, radius: S * r.range(0.06, 0.1), height: tall, shape: r.chance(0.6) ? 'horn' : 'mesa', rough: 0.8 });
        continue;
      }
      const a = grain + r.range(-0.4, 0.4), long = S * r.range(0.07, 0.15), dx = cos(a), dz = sin(a), bend = r.range(-0.3, 0.3) * long, p = (t: number, w = 0): V2 => [at[0] + dx * t * long - dz * (w + bend * (1 - t * t)), at[1] + dz * t * long + dx * (w + bend * (1 - t * t))];
      forms.push({ kind: 'range', line: [-1, -0.5, 0, 0.5, 1].map((t) => p(t)), heights: [0.35, r.range(0.6, 0.95), 1, r.range(0.55, 0.9), 0.3].map((k) => k * tall), width: tall * r.range(1.15, 1.5), sharp: 0.85, rough: 0.75 });
      // (an arm off the middle of it)
      const side = r.chance(0.5) ? 1 : -1, far = long * r.range(0.5, 0.8);
      forms.push({ kind: 'range', line: [p(0.1), p(0.2, side * far * 0.5), p(0.15, side * far)], heights: [0.85, 0.6, 0.25].map((k) => k * tall), width: tall * 1.1, sharp: 0.85, rough: 0.7 });
    }
    if (edge === 'mountains') forms.push({ kind: 'range', line: l.line(winding(r, [-l.out, -v * 1.5], [l.out, -v * 1.5], 4, S * 0.05)), heights: [0.7, 1, 0.8, 1.1, 0.7].map((k) => k * (S * 0.09 + 160)), width: S * 0.22, sharp: 0.75, rough: 0.7 });
    if (sea) forms.push({ kind: 'shelf', outline: landward(l, winding(r, [-l.out * 1.4, v], [l.out * 1.4, v + r.range(-0.1, 0.1) * S], 4, S * 0.05), -1), height: -(base + S * 0.02 + 70), edge: S * 0.13, rough: 0.6 });
    return {
      forms, age: age(0.2, { ice: 0.5, repose: 40, loose: 0.4 }), waters: sea ? seaIn(c, { rivers: 0.2, lakes: 0.2, clear: 16, tint: '#123a4c' }) : water({ rivers: 0.2, lakes: 0.2, clear: 5, tint: '#4a7f92' }), stones: [['granite', 2], ['basalt', 2], ['slate', 1]], beyond: 'same',
      ...(sea ? { things: apart(r.int(3, 7), () => l.at(r.range(-0.44, 0.44) * S, v - S * r.range(0.12, 0.2)), S * 0.1, ([x, z]) => Math.abs(x) < c.size[0] * 0.47 && Math.abs(z) < c.size[1] * 0.47).map((at) => ({ kind: 'iceberg', variant: r.int(0, 5), at, turn: r() * TAU, scale: r.range(0.7, 1.6) })) } : {}),
    };
  },
}, {
  id: 'volcano', label: 'Volcano', says: 'A cone with an open crater, black streams of old lava down its sides, and green low land that they missed', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    high: { says: 'How high it stands, metres', unit: 'm', range: [450, 850], grows: 0.8 },
    crater: { says: 'How wide its crater is, beside the whole mountain, 0 to 1', range: [0.1, 0.16], pin: [0, 0.35] },
    flows: { says: 'How many streams of lava came down it that are still bare', range: [2, 4], pin: [0, 9], whole: true },
    stands: { says: 'Where it stands: out of the `sea`, or on the `land`', of: ['sea', 'land'] },
    lake: { says: 'Whether water stands in the crater, where rain is enough', chance: 0.35 },
  },
  bones: (c) => {
    const r = c.rng('volcano'), l = layOf(c), S = c.least, high = c.num('high'), sea = c.word('stands') === 'sea' && !c.dry, wide = c.num('crater'), lakes = c.yes('lake') ? 0.4 : 0, at = l.at(r.range(-0.12, 0.12) * S, r.range(-0.1, 0.1) * S), R = S * (sea ? 0.35 : 0.4), forms: Form[] = [{ kind: 'base', height: sea ? 26 : 120 }, rolls(sea ? 14 : 26, S * 0.13, { crest: 0.15, rough: 0.5 })];
    forms.push({ kind: 'peak', at, radius: R, height: Math.max(high * 0.6, high - (sea ? 26 : 10)), shape: 'volcano', rough: 0.55, crater: wide });
    // smaller fires broke out on its sides
    for (let i = r.int(1, 3); i > 0; i--) {
      const a = r() * TAU, q = R * r.range(0.5, 0.95);
      forms.push({ kind: 'peak', at: [at[0] + cos(a) * q, at[1] + sin(a) * q], radius: S * r.range(0.04, 0.065), height: (S * r.range(0.013, 0.024) + 12) * 0.7, shape: 'volcano', rough: 0.4, crater: 0.24 });
    }
    const turn = r() * TAU, many = c.num('flows'), flows = Array.from({ length: many }, (_, i): V2[] => {
      const a = turn + ((i + r.range(-0.25, 0.25)) / Math.max(1, many)) * TAU, far = R * r.range(0.85, 1.25), p = (q: number, k: number): V2 => [at[0] + cos(a + k) * q, at[1] + sin(a + k) * q];
      return curve([p(R * Math.max(0.08, wide * 1.1), 0), p(far * 0.4, r.range(-0.12, 0.12)), p(far * 0.7, r.range(-0.2, 0.2)), p(far, r.range(-0.25, 0.25))], 4);
    });
    for (const f of flows) forms.push({ kind: 'range', line: f, heights: [high * 0.012 + 5], width: S * 0.03, sharp: 0, rough: 0.7 });
    if (sea) forms.push({ kind: 'coast', outline: blob(r, [at[0] * 0.5, at[1] * 0.5], S * 0.36, 0.2, { long: r.range(1, 1.25), points: 34 }), shore: clamp(S * 0.045, 40, 200), deep: 90, rough: 0.5, cliff: r.range(0.2, 0.5) });
    return {
      forms, age: age(0.36, { repose: 37, loose: 0.55 }), waters: sea ? seaIn(c, { rivers: 0.4, lakes }) : water({ rivers: 0.4, lakes }), stones: [['basalt', 1]], has: ['volcanic'], beyond: sea ? 'sea' : 'same',
      zones: [{ id: 'place/cone', outline: blob(r, at, R * 0.42, 0.22), fade: S * 0.03, biomes: ['volcanic'] }, ...flows.map((f, i) => ({ id: `place/flow/${i + 1}`, outline: strip(f, (t) => S * lerp(0.012, 0.04, t) * Math.sqrt(clamp((1 - t) * 6, 0.04))), fade: 12, biomes: ['volcanic'], stone: 'lava' }))],
    };
  },
}];
