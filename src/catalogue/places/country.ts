// Green country and grass: what most places on Earth are, and where most of what a game has happens. Each has somewhere
// to stand and look from, somewhere to go down to, and level ground between.
import type { V2 } from '../../geom';
import { clamp, lerp, sin, TAU } from '../../maths';
import type { Form } from '../../model';
import type { PlaceDef } from '../places';
import { age, along, anywhere, apart, blob, brown, curve, hill, landward, layOf, offLine, rolls, said, shortOf, snake, water, winding } from './kit';

export const COUNTRY: PlaceDef[] = [{
  id: 'hills', label: 'Hills', says: 'Rolling country with streams between', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    relief: { says: 'From the valleys to the tops, metres', unit: 'm', range: [45, 120], grows: 0.5 },
    broad: { says: 'From one top to the next, metres', unit: 'm', range: [360, 620], grows: 0.4 },
    lie: { says: 'How they lie: `open` all over, `vale` on both sides of a stream\'s valley, `ridge` about one long hill, `bowl` round a hollow with a way out', of: ['open', 'vale', 'ridge', 'bowl'] },
    pond: { says: 'Whether a pond lies among them', chance: 0.4 },
  },
  bones: (c) => {
    const r = c.rng('hills'), l = layOf(c), S = c.least, high = c.num('relief'), L = c.num('broad'), lie = c.word('lie'), way = curve(l.line(winding(r, [r.range(-0.15, 0.15) * S, -l.out], [r.range(-0.15, 0.15) * S, l.out], 2, S * 0.13))), forms: Form[] = [{ kind: 'base', height: 25 + high * 0.6 + S * 0.012, tilt: l.at(0, 0.012) }];
    const low = lie === 'open' ? 1 : lie === 'ridge' ? 0.5 : 0.8;
    forms.push(rolls((high / 2) * low, L, { crest: r.range(0.05, 0.35), rough: r.range(0.35, 0.5) }));
    // (one hill that stands over the rest, to go by)
    if (lie === 'open') forms.push({ kind: 'peak', at: l.at(r.range(-0.28, 0.28) * S, r.range(-0.3, 0.1) * S), radius: L * r.range(0.55, 0.8), height: high * r.range(0.45, 0.7), shape: 'dome', rough: 0.5 });
    if (lie === 'ridge') {
      const u = r.range(-0.22, 0.22) * S;
      forms.push({ kind: 'range', line: l.line(winding(r, [u, -l.out], [u * 0.4, l.out * r.range(0.1, 0.4)], 2, S * 0.08)), heights: [high * 0.5, high * 0.95, high, high * 0.55], width: L * 0.75, sharp: 0.12, rough: 0.5 });
    }
    const floor = clamp(S * 0.075, 44, 110), pond = c.yes('pond');
    if (lie === 'bowl') {
      const at = l.at(r.range(-0.12, 0.12) * S, -0.05 * S), wide = S * r.range(0.2, 0.27);
      forms.push({ kind: 'hollow', at, radius: wide, depth: high * 0.32, flat: 0.5, rim: high * 0.12 }, { kind: 'valley', line: curve([at, ...l.line([[r.range(-0.2, 0.2) * S, 0.3 * S], [r.range(-0.3, 0.3) * S, l.out]])]), floor, depth: high * 0.42, sides: L * 0.32, round: 0.35 });
    } else forms.push({ kind: 'valley', line: way, floor: lie === 'vale' ? floor * 1.5 : floor, depth: high * (lie === 'vale' ? 0.42 : 0.2), sides: L * (lie === 'vale' ? 0.6 : 0.42), round: 0.3 });
    const mere = clamp(S * 0.035, 14, 46);
    return { forms, age: age(0.55, { loose: 0.85 }), waters: water({ rivers: 0.55, lakes: 0.3, ...(pond ? { held: [{ id: 'pond', at: lie === 'bowl' ? l.at(0, -0.05 * S) : (([x, z]) => [x + mere * 0.6, z] as V2)(along(way, r.range(0.34, 0.66))), radius: mere }] } : {}) }) };
  },
}, {
  id: 'valley', label: 'Valley', says: 'A river on a level floor between two high sides', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    walls: { says: 'From the river to the shoulders on both sides, metres', unit: 'm', range: [130, 330], grows: 0.5 },
    floor: { says: 'How wide the level floor is, metres', unit: 'm', range: [230, 480], grows: 0.6 },
    river: { says: 'How wide the river is, metres', unit: 'm', range: [7, 20], grows: 0.4 },
    lie: { says: 'What shape it has: `through` from side to side, `meeting` where another valley comes in, `head` where it begins under high ground', of: ['through', 'meeting', 'head'] },
  },
  bones: (c) => {
    const r = c.rng('valley'), l = layOf(c, true), S = c.least, high = c.num('walls'), floor = c.num('floor'), lie = c.word('lie'), cold = clamp((9 - c.climate.warmth) / 8), sides = clamp(high * r.range(2, 2.7), S * 0.12, S * 0.4), round = lerp(0.3, 0.85, cold);
    const start: V2 = lie === 'head' ? [r.range(-0.1, 0.1) * S, -l.V * 0.72] : [r.range(-0.2, 0.2) * S, -l.out], line = winding(r, start, [r.range(-0.2, 0.2) * S, l.out], r.int(2, 3), S * 0.12), way = curve(l.line(line));
    const forms: Form[] = [{ kind: 'base', height: 130 + high, tilt: l.at(0, 0.004) }, rolls(high * 0.24, clamp(S * 0.42, 300, 1100), { crest: r.range(0.25, 0.5), rough: 0.5 })];
    if (lie === 'head') forms.push({ kind: 'range', line: l.line([[-l.out, -l.V * r.range(0.8, 1)], [0, -l.V * 1.12], [l.out, -l.V * r.range(0.8, 1)]]), heights: [high * 0.5, high * 0.8, high * 0.5], width: S * 0.4, sharp: 0.5, rough: 0.6 });
    const waters = water({ rivers: 0.5, lakes: 0.35, said: [said('river', snake(r, way, Math.max(0, floor / 2 - c.num('river')) * 0.7, clamp(floor * 1.7, 180, 900)), c.num('river'))] });
    if (lie !== 'through') {
      const from = along(way, r.range(0.4, 0.58)), hand = r.chance(0.5) ? 1 : -1, side = curve([l.at(hand * l.out, r.range(-0.35, -0.05) * l.V), l.at(hand * S * 0.27, r.range(-0.2, 0) * l.V), from], 8);
      forms.push({ kind: 'valley', line: shortOf(side, way, floor / 2 + sides * 0.5), floor: floor * 0.45, depth: high * 0.88, sides: sides * 0.7, round });
      waters.said.push(said('side', snake(r, side, floor * 0.1, floor), c.num('river') * 0.5));
    }
    forms.push({ kind: 'valley', line: way, floor, depth: high, sides, round });
    return { forms, age: age(0.36, { repose: 36, loose: 0.75, ice: cold > 0.5 ? 0.35 * cold : 0 }), waters };
  },
}, {
  id: 'plains', label: 'Plains', says: 'Level country to the skyline, a slow river, and a low rise to see it from', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    relief: { says: 'From the low ground to the rises, metres', unit: 'm', range: [5, 18], grows: 0.2 },
    river: { says: 'How wide the river is, metres; 0 for none', unit: 'm', range: [5, 24], pin: [0, 80], grows: 0.4 },
    rise: { says: 'What stands out of it: `bluff` a step beside the river, `knolls` a few low hills, `ridge` one long back', of: ['bluff', 'knolls', 'ridge'] },
  },
  bones: (c) => {
    const r = c.rng('plains'), l = layOf(c, true), S = c.least, high = c.num('relief'), wide = c.num('river'), u = r.range(-0.24, 0.24) * S, line = winding(r, [u, -l.out], [r.range(-0.24, 0.24) * S, l.out], 2, S * 0.09), way = curve(l.line(line)), rise = c.word('rise'), bed = wide * 5 + 60;
    const forms: Form[] = [{ kind: 'base', height: 42, tilt: l.at(0, 0.0024) }, rolls(high * 0.4, clamp(S * 0.4, 260, 1100), { crest: 0, rough: 0.35, warp: 0.3 })], hand = u > 0 ? -1 : 1;
    if (rise === 'bluff') {
      const far = l.out * 9, brow = line.map(([a, b]): V2 => [a + hand * (bed * 0.5 + S * 0.03), b]);
      forms.push({ kind: 'shelf', outline: l.line([[brow[0][0], -far], ...brow, [brow[brow.length - 1][0], far], [hand * far, far], [hand * far, -far]]), height: high * 1.3, edge: high * 5 + 24, rough: 0.55 });
    }
    if (rise === 'ridge') forms.push({ kind: 'range', line: l.line(winding(r, [hand * S * 0.3, -l.out], [hand * S * 0.22, S * 0.22], 1, S * 0.05)), heights: [high * 1.4, high * 2.1, high], width: S * 0.16, sharp: 0, rough: 0.4 });
    if (rise === 'knolls') for (const at of apart(r.int(2, 4), anywhere(c, r, 0.14), S * 0.24, (p) => offLine(way, p) > S * 0.16)) forms.push(...hill(r, at, S * r.range(0.09, 0.15), high * r.range(1.2, 2.4)));
    if (wide >= 1) forms.push({ kind: 'valley', line: way, floor: bed, depth: 2.5 + wide * 0.08, sides: bed * 0.8, round: 0.2 });
    return { forms, age: age(0.4, { loose: 0.95 }), waters: water({ rivers: 0.35, lakes: 0.5, ...(wide >= 1 ? { said: [said('river', snake(r, way, bed * 0.36, clamp(wide * 13, 90, 900)), wide)] } : {}) }) };
  },
}, {
  id: 'steppe', label: 'Steppe', says: 'Grass to the skyline, a cold river in its trench, mountains far off', size: { usual: 4096, least: 1024, most: 16384 },
  params: {
    relief: { says: 'From the hollows to the backs of the swells, metres', unit: 'm', range: [10, 32], grows: 0.2 },
    river: { says: 'How wide the river is, metres; 0 for none', unit: 'm', range: [8, 26], pin: [0, 80], grows: 0.3 },
    mounds: { says: 'How many burial mounds stand on the high ground', range: [2, 6], pin: [0, 40], whole: true },
    crags: { says: 'Whether a hill of bare rock stands out of the grass', chance: 0.6 },
  },
  usual: { warmth: [0, 6], swing: [16, 22], rain: [0.2, 0.32], latitude: [43, 51] },
  bones: (c) => {
    const r = c.rng('steppe'), l = layOf(c, true), S = c.least, high = c.num('relief'), wide = c.num('river'), way = curve(l.line(winding(r, [r.range(-0.3, 0.3) * S, -l.out], [r.range(-0.3, 0.3) * S, l.out], 3, S * 0.1))), bed = wide * 7 + 90;
    const forms: Form[] = [{ kind: 'base', height: 240, tilt: l.at(0.002, 0.004) }, rolls(high * 0.55, clamp(S * 0.3, 380, 1300), { crest: 0.05, rough: 0.3, warp: 0.5 })];
    if (wide >= 1) forms.push({ kind: 'valley', line: way, floor: bed, depth: 9 + high * 0.35, sides: bed * 0.6 + 40, round: 0.45 });
    if (c.yes('crags')) {
      const [at] = apart(1, anywhere(c, r, 0.2), 1, (p) => offLine(way, p) > S * 0.16);
      if (at) for (let i = 0; i < 3; i++) forms.push({ kind: 'peak', at: [at[0] + r.range(-0.07, 0.07) * S, at[1] + r.range(-0.07, 0.07) * S], radius: S * r.range(0.04, 0.075), height: 28 + high * r.range(0.8, 1.8), shape: i ? 'dome' : 'horn', rough: 0.8 });
    }
    // (they stand in a row on a height, as they were put to be seen)
    const from = l.at(r.range(-0.3, 0.3) * S, r.range(-0.2, 0.2) * S), to = r() * TAU, many = c.num('mounds');
    for (let i = 0, d = 0; i < many; i++, d += r.range(70, 160)) {
      const at: V2 = [from[0] + sin(to) * d + r.range(-14, 14), from[1] + sin(to + TAU / 4) * d + r.range(-14, 14)];
      if (offLine(way, at) > bed) forms.push({ kind: 'peak', at, radius: r.range(18, 34), height: r.range(3, 7), shape: 'dome', rough: 0 });
    }
    return { forms, age: age(0.35, { loose: 0.9 }), waters: water({ rivers: 0.3, lakes: 0.35, clear: 5, ...(wide >= 1 ? { said: [said('river', snake(r, way, bed * 0.38, clamp(wide * 15, 160, 900)), wide)] } : {}) }), beyond: 'ranges' };
  },
}, {
  id: 'downs', label: 'Downs', says: 'Chalk hills: smooth dry valleys behind, a steep green scarp in front and a clay vale at its foot', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    scarp: { says: 'How high the scarp stands over the vale, metres', unit: 'm', range: [70, 150], grows: 0.5 },
    combes: { says: 'How many dry valleys run down the long slope behind it', range: [3, 5], pin: [0, 14], whole: true },
  },
  bones: (c) => {
    const r = c.rng('downs'), l = layOf(c), S = c.least, high = c.num('scarp'), edge = high * r.range(1.9, 2.5), v = r.range(-0.2, -0.06) * S;
    // the brow runs across; before it lies the vale, and behind it the chalk goes down again a long way
    const gap = r.range(-0.25, 0.25) * S, ends = r.range(-0.1, 0.1) * S, face = (hand: number): V2[] => winding(r, [hand * l.out * 1.6, v + hand * ends], [gap + hand * S * 0.06, v], 2, S * 0.04);
    // (a hollow goes back into its face, where the way up is)
    const brow = [...face(-1), [gap, v + S * r.range(0.07, 0.13)] as V2, ...face(1).reverse()], behind = (d: number): V2[] => landward(l, brow.map(([u, w]): V2 => [u, w + d]));
    const forms: Form[] = [{ kind: 'base', height: 95, tilt: l.at(0.003, 0) }, rolls(high * 0.06 + 2, clamp(S * 0.3, 200, 640), { crest: 0, rough: 0.3 }), { kind: 'shelf', outline: behind(0), height: high, edge, rough: 0.35 }, { kind: 'shelf', outline: behind(edge), height: -high * 0.72, edge: S * 0.8, rough: 0.2 }];
    const many = c.num('combes');
    for (let i = 0; i < many; i++) {
      const u = lerp(-0.6, 0.6, (i + 0.5) / many) * S + r.range(-0.06, 0.06) * S, from = v + edge + r.range(0.08, 0.2) * S, deep = high * r.range(0.22, 0.36);
      const line = curve(l.line(winding(r, [u, from], [u + r.range(-0.2, 0.2) * S, l.out], 2, S * 0.045)));
      forms.push({ kind: 'valley', line, floor: S * 0.012, depth: deep, sides: S * r.range(0.08, 0.11), round: 0.25 });
      // (it branches, as a river that ran there once did)
      for (const hand of [1, -1]) if (r.chance(0.7)) {
        const t = r.range(0.2, 0.5), [x, z] = along(line, t), out = l.at(hand * r.range(0.08, 0.14) * S, -r.range(0.06, 0.13) * S);
        forms.push({ kind: 'valley', line: [[x + out[0], z + out[1]], [x, z]], floor: S * 0.008, depth: deep * 0.8, sides: S * 0.065, round: 0.25 });
      }
    }
    const brook = winding(r, [-l.out, v - S * r.range(0.2, 0.3)], [l.out, v - S * r.range(0.2, 0.3)], 3, S * 0.04);
    // (rain goes into chalk and runs out at its foot)
    return { forms, age: age(0.2, { loose: 1, repose: 34 }), waters: water({ rivers: 0, lakes: 0, clear: 6, said: [said('brook', snake(r, l.line(brook), S * 0.015, 160), clamp(S * 0.0022, 2, 7))] }), stones: [['chalk', 1]] };
  },
}, {
  id: 'moor', label: 'Moor', says: 'High bare backs of heath, black pools between them, a crown of rock on the tops', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    relief: { says: 'From the bogs to the tops, metres', unit: 'm', range: [70, 170], grows: 0.5 },
    wet: { says: 'How much stands in pools, 0 to 1', range: [0.3, 0.9], pin: [0, 1] },
    edge: { says: 'Whether it ends on one side in a long step down', chance: 0.45 },
  },
  usual: { warmth: [6, 9], rain: [0.65, 0.85], latitude: [51, 58] },
  bones: (c) => {
    const r = c.rng('moor'), l = layOf(c), S = c.least, high = c.num('relief'), L = clamp(S * 0.45, 260, 900), forms: Form[] = [{ kind: 'base', height: 330, tilt: l.at(0.004, 0.009) }, rolls(high * 0.3, L, { crest: 0.05, rough: 0.45, warp: 0.6 })], tops: V2[] = [];
    // long backs that run beside one another and give out
    const hand = r.chance(0.5) ? 1 : -1, backs = S < 1000 ? 1 : 2;
    for (let i = 0; i < backs; i++) {
      const u = hand * (backs === 1 ? 0 : i ? r.range(0.24, 0.36) : r.range(-0.34, -0.14)) * S, line = l.line(winding(r, [u + r.range(-0.1, 0.1) * S, i ? -l.V * r.range(0.1, 0.6) : -l.out], [u + r.range(-0.16, 0.16) * S, i ? l.out : l.V * r.range(0.3, 0.7)], 3, S * 0.09)), tall = line.map(() => high * (i ? 0.62 : 0.85) * r.range(0.6, 1.08));
      forms.push({ kind: 'range', line, heights: tall, width: S * r.range(0.26, 0.36), sharp: 0.05, rough: 0.55 });
      tops.push(...line.slice(1, -1).filter(([x, z]) => Math.abs(x) < c.size[0] * 0.45 && Math.abs(z) < c.size[1] * 0.45));
    }
    if (c.yes('edge')) {
      const v = S * r.range(0.22, 0.32), brow = winding(r, [-l.out * 1.5, v], [l.out * 1.5, v + r.range(-0.08, 0.08) * S], 4, S * 0.05);
      forms.push({ kind: 'shelf', outline: landward(l, brow, -1), height: high * 0.6, edge: high * 0.5, steps: 2, rough: 0.6 });
    }
    // level peat between the backs, where the water stands
    const bog = apart(2, anywhere(c, r, 0.16), S * 0.3, (p) => tops.every((t) => Math.abs(t[0] - p[0]) + Math.abs(t[1] - p[1]) > S * 0.22));
    for (const at of bog) forms.push({ kind: 'hollow', at, radius: S * r.range(0.11, 0.17), depth: 5, flat: 0.75 });
    return {
      forms, age: age(0.42, { loose: 0.85, repose: 32, ice: 0 }), waters: water({ rivers: 0.6, lakes: c.num('wet'), clear: 0.9, tint: '#1c1712' }), stones: [['granite', 3], ['slate', 1], ['sandstone', 1]], never: ['woodland', 'rainwood', 'boreal', 'grassland', 'coldsteppe', 'alpine'],
      things: tops.slice(0, 4).map((at, i) => ({ kind: 'tor', variant: r.int(0, 5), at, turn: r() * TAU, scale: i ? 0.8 : 1.2 })),
    };
  },
}, {
  id: 'savanna', label: 'Savanna', says: 'A great level of grass, hills of piled rock out of it, and a water hole all ways lead to', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    koppies: { says: 'How many hills of piled rock stand on it', range: [2, 5], pin: [0, 16], whole: true },
    high: { says: 'How high they stand, metres', unit: 'm', range: [18, 55], grows: 0.3 },
    hole: { says: 'Metres across the water hole; 0 for none', unit: 'm', range: [50, 120], pin: [0, 600], grows: 0.3 },
    river: { says: 'Whether a river comes through it, brown and slow', chance: 0.5 },
  },
  climate: { warmth: [18, 30], rain: [0.2, 0.5] }, usual: { warmth: [23, 27], swing: [3, 6], rain: [0.27, 0.4], latitude: [-12, 12] },
  bones: (c) => {
    const r = c.rng('savanna'), l = layOf(c, true), S = c.least, high = c.num('high'), hand = r.chance(0.5) ? 1 : -1, way = curve(l.line(winding(r, [hand * S * r.range(0.12, 0.3), -l.out], [hand * S * r.range(0.12, 0.3), l.out], 3, S * 0.07))), pool = l.at(-hand * r.range(0.05, 0.2) * S, r.range(-0.15, 0.15) * S), wide = c.num('hole') / 2;
    const forms: Form[] = [{ kind: 'base', height: 150, tilt: l.at(0.001, 0.003) }, rolls(5 + S * 0.002, clamp(S * 0.45, 260, 1200), { crest: 0, rough: 0.35, warp: 0.4 })], river = c.yes('river');
    for (const at of apart(c.num('koppies'), anywhere(c, r, 0.1), S * 0.2, (p) => (!river || offLine(way, p) > S * 0.09) && Math.abs(p[0] - pool[0]) + Math.abs(p[1] - pool[1]) > S * 0.17 + wide)) {
      const n = r.int(2, 4), big = r.range(0.6, 1);
      for (let i = 0; i < n; i++) forms.push({ kind: 'peak', at: [at[0] + r.range(-1.1, 1.1) * high * (i ? 1 : 0), at[1] + r.range(-1.1, 1.1) * high * (i ? 1 : 0)], radius: high * r.range(1, 1.7), height: high * big * (i ? r.range(0.4, 0.8) : 1), shape: i % 2 ? 'dome' : 'butte', rough: 0.9 });
    }
    if (river) forms.push({ kind: 'valley', line: way, floor: S * 0.035 + 20, depth: 7, sides: S * 0.04 + 20, round: 0.5 });
    return { forms, age: age(0.3, { loose: 0.5, repose: 38 }), waters: water({ ...brown, rivers: 0.25, lakes: 0, held: wide > 4 ? [{ id: 'hole', at: pool, radius: wide }] : [], said: river ? [said('river', snake(r, way, S * 0.014, 260), clamp(S * 0.006, 5, 26))] : [] }), stones: [['granite', 3], ['redrock', 1], ['sandstone', 1]] };
  },
}, {
  id: 'jungle', label: 'Jungle', says: 'Steep little hills under a shut forest, a brown river, and a clearing beside it', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    relief: { says: 'From the river to the tops, metres', unit: 'm', range: [60, 170], grows: 0.5 },
    river: { says: 'How wide the river is, metres', unit: 'm', range: [12, 36], grows: 0.5 },
    clearings: { says: 'How many clearings there are in the forest', range: [1, 3], pin: [0, 12], whole: true },
  },
  climate: { warmth: [20, 30], rain: [0.62, 1] }, usual: { warmth: [24, 27], swing: [1, 4], rain: [0.8, 0.97], latitude: [-10, 14] },
  bones: (c) => {
    const r = c.rng('jungle'), l = layOf(c, true), S = c.least, high = c.num('relief'), wide = c.num('river'), way = curve(l.line(winding(r, [r.range(-0.2, 0.2) * S, -l.out], [r.range(-0.2, 0.2) * S, l.out], 3, S * 0.14))), bed = wide * 3 + S * 0.075;
    const forms: Form[] = [{ kind: 'base', height: 85 + high * 0.5, tilt: l.at(0, 0.003) }, rolls(high * 0.42, clamp(S * 0.22, 170, 420), { crest: r.range(0.35, 0.6), rough: 0.55, warp: 0.5 }), { kind: 'valley', line: way, floor: bed, depth: high * 0.55, sides: S * 0.12, round: 0.2 }];
    const open = apart(c.num('clearings'), () => {
      const [x, z] = along(way, r.range(0.25, 0.75)), a = r() * TAU, d = bed * 0.5 + S * 0.02;
      return [x + sin(a) * d, z + sin(a + TAU / 4) * d];
    }, S * 0.16, (p) => offLine(way, p) > bed * 0.4 && Math.abs(p[0]) < c.size[0] * 0.44 && Math.abs(p[1]) < c.size[1] * 0.44);
    for (const at of open) forms.push({ kind: 'hollow', at, radius: S * 0.06 + 34, depth: 0.5, flat: 0.8 });
    return {
      forms, age: age(0.75, { loose: 0.9, repose: 42 }), waters: water({ ...brown, rivers: 0.7, lakes: 0.35, said: [said('river', snake(r, way, bed * 0.3, clamp(wide * 11, 150, 700)), wide)] }), stones: [['limestone', 2], ['granite', 2], ['basalt', 1]],
      zones: open.map((at, i) => ({ id: `place/clearing/${i + 1}`, outline: blob(r, at, S * 0.034 + 26, 0.25), fade: 10, stand: { close: 0.02, thick: 0.05, sward: 0.95 } })),
    };
  },
}, {
  id: 'meadow', label: 'Meadow', says: 'A glade with a brook and one great tree, and the wood all round it', size: { usual: 256, least: 64, most: 1024 },
  params: {
    open: { says: 'How much of it is open grass, 0 to 1', range: [0.35, 0.6], pin: [0.05, 0.95] },
    relief: { says: 'How far the ground goes up and down, metres', unit: 'm', range: [3, 11], grows: 0.6 },
    water: { says: 'What water it has', of: ['brook', 'pond', 'none'] },
    tree: { says: 'Whether a great tree stands in it by itself', chance: 0.7 },
  },
  bones: (c) => {
    const r = c.rng('meadow'), l = layOf(c, true), S = c.least, high = c.num('relief'), glade = blob(r, l.at(r.range(-0.05, 0.05) * S, 0), Math.sqrt((c.num('open') * c.size[0] * c.size[1]) / 3.14), 0.22, { long: r.range(1, 1.5) }), hand = r.chance(0.5) ? 1 : -1, wet = c.word('water');
    const way = curve(l.line(winding(r, [hand * r.range(0.1, 0.24) * S, -l.out], [hand * r.range(0, 0.24) * S, l.out], 3, S * 0.06))), forms: Form[] = [{ kind: 'base', height: 60, tilt: l.at(hand * -0.02, 0.02) }, rolls(high * 0.5, clamp(S * 0.6, 60, 260), { crest: 0, rough: 0.35 })];
    if (wet === 'brook') forms.push({ kind: 'valley', line: way, floor: S * 0.03 + 3, depth: 1.2 + high * 0.12, sides: S * 0.09 + 5, round: 0.4 });
    const { warmth, rain } = c.climate, mild = warmth > 3 && warmth < 15 && rain > 0.35, tree = l.at(-hand * r.range(0.08, 0.2) * S, r.range(-0.14, 0.14) * S);
    return {
      forms, age: age(0.25, { loose: 1, repose: 32 }), waters: water({ rivers: 0, lakes: 0, clear: 3, said: wet === 'brook' ? [said('brook', snake(r, way, S * 0.018, clamp(S * 0.17, 18, 60)), clamp(S * 0.008, 1, 4))] : [], held: wet === 'pond' ? [{ id: 'pond', at: l.at(hand * 0.14 * S, r.range(-0.1, 0.1) * S), radius: clamp(S * 0.075, 6, 40) }] : [] }),
      // (woods of whatever the weather has; what is always open would leave no edge to the glade)
      never: ['grassland', 'heathland', 'coldsteppe', 'prairie'], stand: { close: 0.95 }, wild: true,
      zones: [{ id: 'place/glade', outline: glade, fade: clamp(S * 0.03, 4, 16), stand: { close: 0, thick: 0.03, sward: 0.95 }, ...(mild ? { biomes: ['grassland'] } : {}) }],
      things: c.yes('tree') && S >= 128 ? [{ kind: warmth > 20 ? (rain > 0.5 ? 'fig' : 'baobab') : warmth < 3 ? 'larch' : warmth > 14 && rain < 0.45 ? 'stonepine' : 'oak', variant: r.int(0, 3), at: tree, turn: r() * TAU }] : [],
    };
  },
}];
