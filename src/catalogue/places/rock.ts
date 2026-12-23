// Dry country and bare rock: what wind, rare floods and old seas left. Nothing hides its shape, so the shape is all.
import type { V2 } from '../../geom';
import { clamp, cos, len, lerp, sin, TAU } from '../../maths';
import type { Form, Thing, Waters } from '../../model';
import type { PlaceContext, PlaceDef } from '../places';
import { age, along, anywhere, apart, around, blob, curve, hill, landward, layOf, notSand, offLine, rolls, said, shortOf, snake, strip, water, winding } from './kit';

/** Stone that lies in storeys, red where the country is dry. */
const storeys = (c: PlaceContext): [string, number][] => (c.climate.rain < 0.4 ? [['redrock', 4], ['sandstone', 3], ['limestone', 1.5]] : [['sandstone', 4], ['limestone', 2], ['redrock', 1]]);
const inside = (c: PlaceContext, [x, z]: V2, edge: number): boolean => Math.abs(x) < c.size[0] * (0.5 - edge) && Math.abs(z) < c.size[1] * (0.5 - edge);

export const ROCK: PlaceDef[] = [{
  id: 'dunes', label: 'Dunes', says: 'A sea of sand: ridges a hundred metres high and kilometres long, small ones on their backs, hard flat pans between, and rock that shows through', size: { usual: 4096, least: 256, most: 8192 },
  params: {
    high: { says: 'How high the greatest dunes stand, metres', unit: 'm', range: [42, 100], pin: [2, 240], grows: 0.6 },
    shape: { says: 'What the wind makes of them: `barchan` horned dunes on open ground, `line` long ridges, `star` great heaps', of: ['barchan', 'line', 'star'] },
    pans: { says: 'How many hard flat pans lie between them', range: [1, 3], pin: [0, 9], whole: true },
    rock: { says: 'Whether rock stands out of the sand', chance: 0.5 },
  },
  climate: { rain: [0, 0.2] }, usual: { warmth: [21, 27], swing: [8, 12], rain: [0.01, 0.06], latitude: [18, 32] },
  bones: (c) => {
    const r = c.rng('dunes'), l = layOf(c), S = c.least, high = c.num('high'), shape = c.word('shape'), long = clamp(high * (shape === 'star' ? 8 : shape === 'line' ? 7 : 8.5), 60, S * 0.34), forms: Form[] = [{ kind: 'base', height: 180, tilt: l.at(0, 0.003) }, rolls(4 + high * 0.1, S * 0.4, { crest: 0, rough: 0.3 })];
    const pans = apart(c.num('pans'), anywhere(c, r, 0.14), S * 0.24), fade = clamp(long * 0.4, 30, 320), rings = pans.map((at) => blob(r, at, S * r.range(0.07, 0.12) + 24, 0.25, { long: r.range(1, 1.9) })), field = rings.length ? { within: around(c, ...rings), fade } : {}, to = c.climate.wind.to;
    if (c.yes('rock')) {
      const at = l.at((r.chance(0.5) ? 1 : -1) * S * r.range(0.2, 0.34), r.range(-0.3, 0.3) * S);
      for (let i = 0; i < 3; i++) forms.push({ kind: 'peak', at: [at[0] + r.range(-0.06, 0.06) * S * i, at[1] + r.range(-0.06, 0.06) * S * i], radius: (S * r.range(0.045, 0.075) + 14) / (1 + i * 0.4), height: (high * r.range(1.1, 1.7)) / (1 + i * 0.3), shape: r.pick(['butte', 'mesa'] as const), rough: 0.9 });
    }
    // one field of sand with holes in it, where the wind keeps the ground clean; and what this year's wind made ride on what a thousand years made
    forms.push({ kind: 'dunes', height: high, length: long, to, shape: shape as 'barchan' | 'line' | 'star', ...field });
    if (high > 24) forms.push({ kind: 'dunes', height: clamp(high * 0.055, 1.6, 6), length: clamp(high * 1.1, 30, 120), to, shape: 'barchan', ...field });
    for (const [i, at] of pans.entries()) forms.push({ kind: 'hollow', at, radius: S * 0.1, depth: i ? 2.5 : 3, flat: 0.8 });
    return { forms, age: age(0.05, { loose: 1, repose: 33 }), waters: water({ rivers: 0, lakes: 0 }), stones: storeys(c), has: ['desert'], never: notSand, wild: true };
  },
}, {
  id: 'mesa', label: 'Mesas', says: 'Flat-topped rocks and their fallen stones on a wide dry plain, with room to ride between', size: { usual: 4096, least: 512, most: 8192 },
  params: {
    high: { says: 'How high the greatest stand, metres', unit: 'm', range: [120, 260], grows: 0.5 },
    many: { says: 'How many tables and towers there are', range: [5, 9], pin: [1, 24], whole: true },
    wash: { says: 'Whether a dry river bed winds between them', chance: 0.7 },
  },
  usual: { warmth: [17, 22], swing: [9, 13], rain: [0.08, 0.17], latitude: [30, 40] },
  bones: (c) => {
    const r = c.rng('mesa'), l = layOf(c, true), S = c.least, high = c.num('high'), many = c.num('many'), wash = c.yes('wash'), way = curve(l.line(winding(r, [r.range(-0.2, 0.2) * S, -l.out], [r.range(-0.2, 0.2) * S, l.out], 4, S * 0.1))), forms: Form[] = [{ kind: 'base', height: 640, tilt: l.at(0, 0.005) }, rolls(high * 0.09, S * 0.24, { crest: 0.1, rough: 0.5 })];
    // the greatest stands to one side, a table as long as three; the rest are what is left of its like
    const hand = r.chance(0.5) ? 1 : -1, lead = l.at(hand * S * r.range(0.2, 0.28), r.range(-0.2, 0.08) * S), big = S * r.range(0.075, 0.1), turn = r() * TAU, parts = r.int(3, 4), tables: { at: V2; wide: number }[] = [], stands = (at: V2, wide: number, tall: number, shape: 'mesa' | 'butte'): void => void (tables.push({ at, wide }), forms.push({ kind: 'peak', at, radius: wide, height: tall, shape, rough: 0.85 }));
    for (let i = 0; i < parts; i++) {
      const q = (i - (parts - 1) / 2) * big * 1.05, bend = r.range(-0.35, 0.35) * big;
      stands([lead[0] + cos(turn) * q - sin(turn) * bend, lead[1] + sin(turn) * q + cos(turn) * bend], big * r.range(0.8, 1.15) + high * 0.35, high, 'mesa');
    }
    const rest = apart(many - 1, anywhere(c, r, 0.07), S * 0.14, (p) => len(p[0] - lead[0], p[1] - lead[1]) > big * (1 + parts * 0.55) + S * 0.07 && offLine(way, p) > S * 0.07);
    for (const [i, at] of rest.entries()) {
      const tall = high * r.range(0.6, 1.02), slim = i >= 2 && r.chance(0.6);
      stands(at, S * (slim ? r.range(0.014, 0.022) : r.range(0.034, 0.06)) + tall * 0.45, tall, slim ? 'butte' : 'mesa');
    }
    // towers that came away from a table, close before its wall
    for (const { at, wide } of [...tables]) if (r.chance(0.6)) {
      const a = r() * TAU, d = wide * r.range(1.02, 1.25), p: V2 = [at[0] + cos(a) * d, at[1] + sin(a) * d];
      if (inside(c, p, 0.02) && offLine(way, p) > S * 0.05) stands(p, S * r.range(0.008, 0.013) + high * 0.3, high * r.range(0.45, 0.85), 'butte');
    }
    if (wash) forms.push({ kind: 'valley', line: way, floor: S * 0.018 + 6, depth: 7, sides: S * 0.028, round: 0.6 });
    return { forms, age: age(0.12, { loose: 0.12, repose: 38 }), waters: water({ rivers: c.dry ? 0.12 : 0.35, lakes: 0, clear: 1.2, tint: '#6b5236' }), stones: storeys(c), beyond: 'same' };
  },
}, {
  id: 'canyon', label: 'Canyon', says: 'A river far below its rim, benches of rock between, side canyons that lead down, and a level floor to stand on', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    deep: { says: 'From the rim to the river, metres', unit: 'm', range: [260, 480], grows: 0.6 },
    floor: { says: 'How wide the floor is, metres', unit: 'm', range: [170, 360], pin: [20, 1500], grows: 0.7 },
    sides: { says: 'How many side canyons come into it', range: [3, 5], pin: [0, 10], whole: true },
  },
  usual: { warmth: [16, 21], swing: [9, 13], rain: [0.1, 0.22], latitude: [30, 40] },
  bones: (c) => {
    const r = c.rng('canyon'), l = layOf(c, true), S = c.least, deep = c.num('deep'), floor = c.num('floor'), way = curve(l.line(winding(r, [r.range(-0.16, 0.16) * S, -l.out], [r.range(-0.16, 0.16) * S, l.out], 4, S * 0.13)), 6), wide = deep * r.range(1.15, 1.5), forms: Form[] = [{ kind: 'base', height: 900 + deep, tilt: l.at(0, 0.008) }, rolls(deep * 0.07, S * 0.34, { crest: 0.1, rough: 0.5 })];
    // a wide upper canyon with a bench at its foot, and in it the one that the river still cuts
    const upper = r.range(0.42, 0.56), bench = deep * r.range(0.5, 1), half = floor / 2 + wide * (1 - upper) + bench;
    // Side canyons go up from the floor by steps to the high ground, so each is a way down. They are cut first and end short of the middle: a hole of theirs there would let the whole floor down.
    for (let i = 0, n = c.num('sides'); i < n; i++) {
      const at = along(way, clamp((i + 0.5 + r.range(-0.28, 0.28)) / n, 0.08, 0.92) * 0.8 + 0.1), hand = i % 2 ? 1 : -1, far = half + S * r.range(0.13, 0.24), off = l.at(hand, r.range(-0.55, 0.55)), p = (q: number, w = 0): V2 => [at[0] + off[0] * q - off[1] * w, at[1] + off[1] * q + off[0] * w], bend = r.range(-0.03, 0.03) * S;
      const line = shortOf(curve([p(far, bend * 2), p(far * 0.7, bend), p(far * 0.35, -bend * 0.6), at], 6), way, floor * 0.3 + deep * 0.4);
      for (const [from, k] of [[0, 0.3], [0.3, 0.27], [0.6, 0.3]] as const) forms.push({ kind: 'valley', line: line.slice(Math.min(line.length - 2, Math.floor(from * line.length))), floor: floor * 0.2, depth: deep * k, sides: deep * 0.36, round: 0 });
    }
    forms.push({ kind: 'valley', line: way, floor: half * 2, depth: deep * upper, sides: wide * upper, round: 0 }, { kind: 'valley', line: way, floor, depth: deep * (1 - upper), sides: wide * (1 - upper), round: 0 });
    forms.push({ kind: 'beds', thick: clamp(deep * 0.09, 14, 44), hard: 0.8 });
    const flow = clamp(floor * 0.13, 6, 60);
    return { forms, age: age(0.32, { loose: 0.3, repose: 38 }), waters: water({ rivers: c.dry ? 0.2 : 0.4, lakes: 0, clear: 1.2, tint: '#6d5538', said: [said('river', snake(r, way, floor * 0.3, floor * 2.4), flow)] }), stones: storeys(c), beyond: 'same' };
  },
}, {
  id: 'badlands', label: 'Badlands', says: 'Soft striped hills cut into a thousand gullies, with flat pale washes between them that lead everywhere', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    relief: { says: 'How high the hills stand over the washes, metres', unit: 'm', range: [38, 85], grows: 0.4 },
    washes: { says: 'How many washes run through them', range: [2, 4], pin: [0, 9], whole: true },
  },
  usual: { warmth: [11, 18], swing: [10, 14], rain: [0.1, 0.24], latitude: [36, 48] },
  bones: (c) => {
    const r = c.rng('badlands'), l = layOf(c, true), S = c.least, high = c.num('relief'), many = c.num('washes'), forms: Form[] = [{ kind: 'base', height: 760, tilt: l.at(0, 0.006) }, rolls(high * 0.62, clamp(S * 0.17, 80, 420), { crest: 0.6, rough: 0.6, warp: 0.6 })];
    const back = winding(r, [-l.out, r.range(-0.2, 0.2) * S], [l.out, r.range(-0.2, 0.2) * S], 4, S * 0.09);
    forms.push({ kind: 'range', line: l.line(back), heights: back.map(() => high * r.range(0.7, 1.2)), width: S * 0.24, sharp: 0.5, rough: 0.8 });
    const main = curve(l.line(winding(r, [r.range(-0.26, 0.26) * S, -l.out], [r.range(-0.26, 0.26) * S, l.out], 4, S * 0.08)), 5), floor = S * 0.07 + 10;
    for (let i = 1; i < many; i++) {
      const at = along(main, r.range(0.22, 0.78)), hand = i % 2 ? 1 : -1, off = l.at(hand * l.out, r.range(-0.4, 0.4) * S);
      forms.push({ kind: 'valley', line: shortOf(curve([[at[0] + off[0], at[1] + off[1]], [at[0] + off[0] * 0.45 + r.range(-0.08, 0.08) * S, at[1] + off[1] * 0.45 + r.range(-0.08, 0.08) * S], at], 8), main, floor / 2 + high * 0.6), floor: floor * 0.65, depth: high * 0.56, sides: high * 1.1, round: 0.75 });
    }
    if (many > 0) forms.push({ kind: 'valley', line: main, floor, depth: high * 0.62, sides: high * 1.3, round: 0.75 });
    forms.push({ kind: 'hollow', at: along(main, r.range(0.35, 0.65)), radius: S * 0.09 + 12, depth: high * 0.12, flat: 0.75 }, { kind: 'beds', thick: clamp(high * 0.13, 4, 14), hard: 0.3 });
    return { forms, age: age(0.62, { loose: 0.42, repose: 42 }), waters: water({ rivers: c.dry ? 0.15 : 0.35, lakes: 0, clear: 0.6, tint: '#8d7b5c' }), stones: [['sandstone', 3], ['redrock', 2], ['chalk', 1]], wild: true, stand: { close: 0.03, thick: 0.12, sward: 0.1 } };
  },
}, {
  id: 'karst', label: 'Karst', says: 'Towers of limestone, green to their tops, out of flat fields with a slow river between them; or high bare rock full of sinks', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    lie: { says: 'What the rain made of it: `towers`, or `sinks` in high ground', of: ['towers', 'sinks'] },
    high: { says: 'How high the towers stand, or the high ground over its low edge, metres', unit: 'm', range: [70, 160], grows: 0.4 },
    many: { says: 'How many towers or sinks there are', range: [24, 44], pin: [2, 120], whole: true },
  },
  usual: { warmth: [17, 23], swing: [5, 9], rain: [0.62, 0.8], latitude: [18, 28] },
  bones: (c) => {
    const r = c.rng('karst'), l = layOf(c, true), S = c.least, high = c.num('high'), many = c.num('many'), stones: [string, number][] = [['limestone', 1]];
    if (c.word('lie') === 'sinks') {
      const v = -S * r.range(0.2, 0.3), forms: Form[] = [{ kind: 'base', height: 190, tilt: l.at(0, -0.008) }, rolls(high * 0.16, S * 0.16, { crest: 0, rough: 0.7 })];
      forms.push({ kind: 'shelf', outline: landward(l, winding(r, [-l.out * 1.4, v], [l.out * 1.4, v + r.range(-0.1, 0.1) * S], 4, S * 0.06)), height: high, edge: high * 1.1, steps: 2, rough: 0.8 });
      const sinks = apart(many, () => l.at(r.range(-0.46, 0.46) * S, r.range(-0.12, 0.46) * S), S * 0.085, (p) => inside(c, p, 0.03));
      const pools: Waters['held'] = [], field = l.at(r.range(-0.2, 0.2) * S, r.range(0.06, 0.2) * S);
      // most are dry and have earth in them; the roof of a few fell in down to the water
      for (const at of sinks) {
        const R = S * r.range(0.018, 0.05), deep = pools.length < 3 && r.chance(0.25) && len(at[0] - field[0], at[1] - field[1]) > S * 0.18;
        forms.push({ kind: 'hollow', at, radius: R, depth: R * r.range(0.25, 0.5) + 3, flat: r.range(0.1, 0.4) });
        if (deep) pools.push({ id: `sink${pools.length + 1}`, at, radius: R * 0.55 });
      }
      forms.push({ kind: 'hollow', at: field, radius: S * 0.13, depth: S * 0.012 + 5, flat: 0.75 });
      return { forms, age: age(0.24, { loose: 0.4, repose: 40 }), waters: water({ rivers: 0.3, lakes: 0, clear: 9, tint: '#1a5a5c', held: pools }), stones, has: ['karstwood'], beyond: 'same' };
    }
    const way = curve(l.line(winding(r, [r.range(-0.2, 0.2) * S, -l.out], [r.range(-0.2, 0.2) * S, l.out], 4, S * 0.12)), 5), flow = clamp(S * 0.018, 9, 60), forms: Form[] = [{ kind: 'base', height: 42, tilt: l.at(0, 0.0012) }, rolls(3, S * 0.2, { crest: 0, rough: 0.4 }), { kind: 'valley', line: way, floor: flow * 3, depth: 4, sides: S * 0.05, round: 0.4 }];
    // they stand in groups, some run together into one wall with many heads, and open fields lie between
    const groups = apart(clamp(Math.round(many / 6), 2, 9), anywhere(c, r, 0.04), S * 0.24, (p) => offLine(way, p) > S * 0.12), towers = apart(many, () => {
      const g = r.pick(groups), a = r() * TAU, q = S * 0.16 * Math.sqrt(r());
      return [g[0] + cos(a) * q, g[1] + sin(a) * q];
    }, S * 0.042, (p) => offLine(way, p) > flow + S * 0.045 && inside(c, p, 0.01));
    for (const at of towers) {
      const tall = high * r.range(0.4, 1.1);
      forms.push({ kind: 'peak', at, radius: Math.max(S * r.range(0.026, 0.05), tall * 0.55), height: tall, shape: 'butte', rough: r.range(0.85, 1) });
    }
    return { forms, age: age(0.12, { loose: 0.35, repose: 42 }), waters: water({ rivers: 0.25, lakes: 0.4, clear: 2.4, tint: '#2c5a4c', said: [said('river', snake(r, way, S * 0.04, flow * 14), flow)] }), stones, has: ['karstwood'], beyond: 'same' };
  },
}, {
  id: 'craters', label: 'Cratered ground', says: 'Pits of every age and size on pits, wide old plains between the great ones', size: { usual: 4096, least: 512, most: 16384 },
  params: {
    count: { says: 'How many craters show', range: [90, 240], pin: [0, 900], whole: true },
    great: { says: 'Metres across the greatest', unit: 'm', range: [900, 1700], pin: [40, 9000], grows: 1 },
    relief: { says: 'How far the ground under them goes up and down, metres', unit: 'm', range: [30, 110], pin: [0, 600], grows: 0.5 },
  },
  usual: { warmth: [-40, -10], swing: [30, 60], rain: [0, 0.01], latitude: [-20, 20] }, own: { sky: [['airless', 3], ['rust', 1]], dry: true, only: ['barren'] },
  bones: (c) => {
    const r = c.rng('craters'), l = layOf(c), S = c.least, wide = Math.min(c.num('great'), S * 0.8), relief = c.num('relief'), forms: Form[] = [{ kind: 'base', height: 200 }, rolls(relief * 0.5, S * 0.4, { crest: 0.1, rough: 0.55 })];
    forms.push({ kind: 'craters', count: c.num('count'), radius: [Math.max(6, S * 0.006), wide * 0.24] });
    // the great one is younger than most, so that its wall and its fallen storeys still stand; and level ground was poured into an old one
    const at = l.at(r.range(-0.2, 0.2) * S, r.range(-0.2, 0.2) * S), old = l.at((l.back(at)[0] > 0 ? -1 : 1) * S * r.range(0.22, 0.32), r.range(-0.3, 0.3) * S);
    forms.push({ kind: 'hollow', at: old, radius: wide * 0.3, depth: wide * 0.022, flat: 0.8, rim: wide * 0.012 }, { kind: 'craters', count: 1, radius: [wide * 0.5, wide * 0.5], within: blob(r, at, S * 0.02, 0) });
    return { forms, age: age(0, { loose: 0.7, repose: 36 }), waters: water({ rivers: 0, lakes: 0 }), stones: [['regolith', 3], ['basalt', 3]], beyond: 'same', wild: true };
  },
}, {
  id: 'crater', label: 'Crater', says: 'One great ring wall with level ground inside it, a gap to come in by, and perhaps a lake', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    wide: { says: 'Metres across from rim to rim', unit: 'm', range: [950, 1350], pin: [80, 7000], grows: 1 },
    wall: { says: 'How high the wall stands over the floor, metres', unit: 'm', range: [90, 190], grows: 0.6 },
    inside: { says: 'What lies in it: a `lake`, a `hill` in the middle, or `open` ground', of: ['lake', 'hill', 'open'] },
  },
  bones: (c) => {
    const r = c.rng('crater'), l = layOf(c), S = c.least, R = Math.min(c.num('wide') / 2, S * 0.42), wall = c.num('wall'), what = c.word('inside'), at = l.at(r.range(-0.05, 0.05) * S, r.range(-0.05, 0.05) * S), a = r() * TAU, f = r() * TAU, n = 14, at0 = (i: number): number => (i / n) * TAU, forms: Form[] = [{ kind: 'base', height: 140, tilt: l.at(0, 0.004) }, rolls(8 + wall * 0.06, S * 0.2, { crest: 0.1, rough: 0.5 })];
    // the wall is a chain bent into a ring, higher on one side, with its two ends at the gap
    const ring = (q: number, k: number, off = 0): V2 => [at[0] + cos(a + k + off) * q, at[1] + sin(a + k + off) * q], ridge = Array.from({ length: n + 1 }, (_, i): V2 => ring(R * 0.84 * (1 + 0.07 * sin(2 * at0(i) + f) + 0.04 * sin(3 * at0(i) - f) + 0.02 * sin(7 * at0(i) + f)), 0.2 + ((TAU - 0.4) * i) / n));
    forms.push({ kind: 'range', line: curve(ridge, 2), heights: curve(ridge, 2).map((_, i, all) => wall * (0.8 + 0.2 * cos(((i / all.length) - 0.5) * TAU + f)) * (i < 2 || i > all.length - 3 ? 0.62 : 1)), width: R * 0.36, sharp: 0.55, rough: 0.5 }, { kind: 'hollow', at, radius: R * 0.62, depth: what === 'lake' ? wall * 0.16 : 0.5, flat: 0.75 });
    forms.push({ kind: 'valley', line: [ring(R * 0.35, 0), ring(R * 0.85, 0, r.range(-0.06, 0.06)), ring(R * 1.5, 0, r.range(-0.2, 0.2))], floor: R * 0.1, depth: wall * 0.05, sides: R * 0.16, round: 0.5 });
    if (what === 'hill') forms.push(...hill(r, at, R * 0.2, wall * r.range(0.35, 0.6), 0.8));
    const pool = R * r.range(0.24, 0.34), wet = what === 'lake' && c.climate.rain > 0.03;
    return { forms, age: age(c.dry ? 0.1 : 0.36, { loose: 0.55, repose: 37 }), waters: water({ rivers: c.dry ? 0 : 0.35, lakes: 0, clear: 9, tint: '#16505c', held: wet ? [{ id: 'lake', at: ring(R * 0.17, TAU / 2), radius: pool }] : [] }), stones: [['basalt', 2], ['granite', 2], ['sandstone', 1]], beyond: 'same' };
  },
}, {
  id: 'spires', label: 'Spires', says: 'A wood of rock needles over green ground, passages between them, and an open floor in the midst', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    high: { says: 'How high the greatest stand, metres', unit: 'm', range: [55, 120], grows: 0.4 },
    close: { says: 'How close together they stand, 0 to 1', range: [0.35, 0.8], pin: [0.05, 1] },
    floor: { says: 'Metres across the open ground between them', unit: 'm', range: [170, 280], pin: [30, 1600], grows: 0.8 },
  },
  usual: { warmth: [10, 17], swing: [8, 12], rain: [0.42, 0.7], latitude: [24, 40] },
  bones: (c) => {
    const r = c.rng('spires'), l = layOf(c, true), S = c.least, high = c.num('high'), close = c.num('close'), open = Math.min(c.num('floor') / 2, S * 0.3), hall = l.at(r.range(-0.08, 0.08) * S, r.range(-0.1, 0.1) * S), way = curve(l.line([[r.range(-0.24, 0.24) * S, -l.out], [r.range(-0.2, 0.2) * S, -0.27 * S], l.back(hall), [r.range(-0.2, 0.2) * S, 0.27 * S], [r.range(-0.24, 0.24) * S, l.out]])), forms: Form[] = [{ kind: 'base', height: 420, tilt: l.at(0, 0.012) }, rolls(high * 0.2, S * 0.26, { crest: 0.2, rough: 0.5 })];
    const free = (p: V2, room: number): boolean => len(p[0] - hall[0], p[1] - hall[1]) > open + room && offLine(way, p) > S * 0.022 + room;
    // thin walls of rock, all the way the cracks in it ran; blocks and needles are what is left of others
    const grain = r() * TAU, many = Math.round(lerp(20, 72, close)), gap = S * lerp(0.095, 0.05, close), rows = apart(many, anywhere(c, r, 0.02), gap, (p) => free(p, S * 0.035)), fins: V2[] = [];
    for (const at of rows) {
      const tall = high * r.range(0.4, 1), a = grain + r.range(-0.16, 0.16), long = S * r.range(0.022, 0.055), [dx, dz] = [cos(a) * long, sin(a) * long];
      if (r.chance(0.45)) forms.push({ kind: 'peak', at, radius: S * r.range(0.022, 0.04) + 5, height: tall, shape: 'butte', rough: 1 });
      else forms.push({ kind: 'shelf', outline: strip([[at[0] - dx, at[1] - dz], [at[0] + dz * 0.12, at[1] - dx * 0.12], [at[0] + dx, at[1] + dz]], (t) => (S * 0.006 + 7) * (0.75 + 0.5 * sin(t * 7 + a))), height: tall * 0.85, edge: S * 0.004 + 6, rough: 0.5 }), fins.push([at[0] + dx * 1.35, at[1] + dz * 1.35], [at[0] - dx * 1.4, at[1] - dz * 1.4]);
    }
    forms.push({ kind: 'hollow', at: hall, radius: open * 1.25, depth: 3, flat: 0.8 }, { kind: 'valley', line: way, floor: S * 0.022 + 4, depth: 5, sides: S * 0.04, round: 0.4 });
    const needles: Omit<Thing, 'id'>[] = fins.filter((p) => r.chance(0.7) && free(p, 6) && inside(c, p, 0.02)).map((at) => ({ kind: 'spire', variant: r.int(0, 5), at, turn: r() * TAU, scale: clamp((high * r.range(0.25, 0.65)) / 28, 0.4, 2.2) }));
    return { forms, things: needles, age: age(0.1, { loose: 0.35, repose: 42 }), waters: water({ rivers: c.dry ? 0 : 0.35, lakes: 0.1, clear: 5 }), stones: c.dry ? [['redrock', 3], ['sandstone', 2]] : [['limestone', 2], ['sandstone', 2], ['granite', 2]], beyond: 'same' };
  },
}];
