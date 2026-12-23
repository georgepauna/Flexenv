// Country that water made: lakes, rivers and what lies between them.
import type { V2 } from '../../geom';
import { clamp, cos, len, lerp, sin, TAU } from '../../maths';
import type { Form } from '../../model';
import type { Bones, PlaceDef } from '../places';
import { age, along, anywhere, apart, armOf, around, blob, brown, curve, hill, layOf, nearest, notSand, offLine, rolls, said, seaIn, shortOf, snake, strip, water, winding } from './kit';

export const WATER: PlaceDef[] = [{
  id: 'lakeland', label: 'Lakeland', says: 'Lakes with islands in them, low rock and wood between, a stream from each to the next', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    lakes: { says: 'How much of what could hold water does, 0 to 1', range: [0.6, 1], pin: [0, 1] },
    relief: { says: 'From the shores to the tops, metres', unit: 'm', range: [22, 60], grows: 0.4 },
    lie: { says: 'How the water lies: `great` one lake with islands and arms, `chain` long lakes one below another, `many` small ones everywhere', of: ['great', 'chain', 'many'] },
  },
  bones: (c) => {
    const r = c.rng('lakeland'), l = layOf(c, true), S = c.least, high = c.num('relief'), lie = c.word('lie'), forms: Form[] = [{ kind: 'base', height: 120, tilt: l.at(0, 0.004) }, rolls(high * 0.5, clamp(S * 0.21, 160, 460), { crest: 0.2, rough: 0.6, warp: 0.6 })];
    if (lie === 'great') {
      // broad basins on a crooked line, narrow between; arms go out from it into the land to one side and the other, and islands stand in it
      const line = curve(winding(r, l.at(r.range(-0.14, 0.14) * S, -l.V * 0.62), l.at(r.range(-0.14, 0.14) * S, l.V * 0.56), 3, S * 0.13), 3), many = 5;
      for (let i = 0; i < many; i++) forms.push({ kind: 'hollow', at: along(line, (i + 0.5) / many), radius: S * (i % 2 ? r.range(0.055, 0.08) : r.range(0.1, 0.15)), depth: r.range(13, 24), flat: 0.4 });
      for (let i = 0, arms = r.int(4, 5), side = r.chance(0.5) ? 1 : -1; i < arms; i++, side = -side) {
        const from = along(line, (i + r.range(0.3, 0.7)) / arms), long = r.range(0.22, 0.34) * S, bend = r.range(-0.6, 0.6);
        for (const [t, wide] of [[0.35, 0.05], [0.55, 0.043], [0.78, 0.04], [1, 0.032]]) {
          const [dx, dz] = l.at(side * long * t, bend * long * t * t);
          forms.push({ kind: 'hollow', at: [from[0] + dx, from[1] + dz], radius: S * wide * r.range(0.9, 1.25), depth: 13 - 4 * t, flat: 0.35 });
        }
      }
      for (const at of apart(r.int(6, 9), () => {
        const [x, z] = along(line, r.range(0.05, 0.95));
        return [x + r.range(-0.1, 0.1) * S, z + r.range(-0.1, 0.1) * S];
      }, S * 0.075)) forms.push(...hill(r, at, S * r.range(0.026, 0.056), r.range(24, 38)));
    }
    if (lie === 'chain') {
      const line = curve(l.line(winding(r, [r.range(-0.15, 0.15) * S, -l.out], [r.range(-0.15, 0.15) * S, l.out], 2, S * 0.12)), 4), n = r.int(3, 4);
      forms.push({ kind: 'valley', line, floor: S * 0.06, depth: high * 0.5, sides: S * 0.12, round: 0.7 });
      for (let i = 0; i < n; i++) for (const t of [-0.045, 0, 0.045]) forms.push({ kind: 'hollow', at: along(line, 0.2 + (0.6 * (i + 0.5)) / n + t), radius: S * r.range(0.05, 0.085), depth: r.range(9, 20), flat: 0.4 });
    }
    return { forms, age: age(0.32, { loose: 0.6, ice: 0.55 }), waters: water({ rivers: 0.55, lakes: c.num('lakes'), clear: 6 }), stones: [['granite', 4], ['slate', 1]] };
  },
}, {
  id: 'river', label: 'River', says: 'A river in loops through its meadows, an island in it, and a steep bank on one side', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    width: { says: 'How wide the river is, metres', unit: 'm', range: [16, 42], grows: 0.5, pin: [4, 160] },
    bends: { says: 'How far it swings from side to side: 0 straight, 1 in loops', range: [0.45, 1], pin: [0, 1] },
    banks: { says: 'How high the country stands over its meadows, metres', unit: 'm', range: [18, 55], grows: 0.4 },
    island: { says: 'Whether it parts round an island', chance: 0.6 },
  },
  bones: (c) => {
    const r = c.rng('river'), l = layOf(c, true), S = c.least, wide = c.num('width'), high = c.num('banks'), bed = clamp(wide * 11, S * 0.16, S * 0.42), way = curve(l.line(winding(r, [r.range(-0.12, 0.12) * S, -l.out], [r.range(-0.12, 0.12) * S, l.out], 2, S * 0.1))), line = snake(r, way, c.num('bends') * (bed / 2 - wide) + 1, clamp(wide * 12, 120, 900));
    const forms: Form[] = [{ kind: 'base', height: 35 + high, tilt: l.at(0, 0.003) }, rolls(high * 0.35, clamp(S * 0.3, 220, 800), { crest: 0.1, rough: 0.45 }), { kind: 'valley', line: way, floor: bed, depth: high, sides: clamp(high * 4.5, 60, S * 0.3), round: 0.35 }], waters = water({ rivers: 0.45, lakes: 0.35, clear: 2, tint: '#2c4a40', said: [said('river', line, wide)] });
    if (c.yes('island')) {
      const t = r.range(0.42, 0.55);
      waters.said.push(said('arm', armOf(line, t - 0.05, t + 0.05, (r.chance(0.5) ? 1 : -1) * wide * r.range(2.2, 3.4)), wide * 0.5));
    }
    // (a loop that the river left behind)
    const old = along(way, r.range(0.15, 0.35)), hand = r.chance(0.5) ? 1 : -1, off = l.at(hand * bed * 0.36, 0);
    if (S >= 1000) waters.held.push({ id: 'mere', at: [old[0] + off[0], old[1] + off[1]], radius: wide * 1.3 });
    return { forms, age: age(0.4, { loose: 0.9 }), waters };
  },
}, {
  id: 'greatriver', label: 'Great river', says: 'A river too wide to swim, level land that it floods on both sides, and dry high ground past that', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    width: { says: 'How wide the river is, metres', unit: 'm', range: [110, 240], pin: [30, 600], grows: 0.5 },
    plain: { says: 'How wide the level land along it is, metres, with the river', unit: 'm', range: [1100, 2000], grows: 1 },
    high: { says: 'How high the ground past that stands over it, metres', unit: 'm', range: [22, 80], grows: 0.3 },
    islands: { says: 'How many islands lie in the river', range: [1, 3], pin: [0, 8], whole: true },
  },
  bones: (c) => {
    const r = c.rng('greatriver'), l = layOf(c, true), S = c.least, wide = c.num('width'), plain = Math.max(c.num('plain'), wide * 3), high = c.num('high'), way = curve(l.line(winding(r, [r.range(-0.12, 0.12) * S, -l.out], [r.range(-0.12, 0.12) * S, l.out], 2, S * 0.07))), line = snake(r, way, plain * 0.22, clamp(wide * 11, 900, 3000)), dry = clamp((0.3 - c.climate.rain) / 0.2);
    const forms: Form[] = [{ kind: 'base', height: 90 + high, tilt: l.at(0, 0.0008) }, rolls(high * 0.3, clamp(S * 0.22, 300, 900), { crest: 0.15, rough: 0.5 })], sides = clamp(high * r.range(3, 6), 80, S * 0.2);
    // (a dry valley down to it on each side, where the way into the high country is)
    for (const hand of [1, -1]) {
      const at = along(way, r.range(0.35, 0.65)), [dx, dz] = l.at(hand * S * 0.9, r.range(-0.3, 0.1) * S);
      forms.push({ kind: 'valley', line: shortOf(curve(winding(r, [at[0] + dx, at[1] + dz], at, 2, S * 0.05), 8), way, plain / 2 + sides * 0.5), floor: S * 0.03, depth: high * 0.92, sides: S * 0.06, round: 0.3 });
    }
    forms.push({ kind: 'valley', line: way, floor: plain, depth: high, sides, round: 0.3 });
    const waters = water({ ...brown, clear: 1.2, rivers: lerp(0.35, 0.1, dry), lakes: 0.3, said: [said('river', line, wide)] }), many = c.num('islands');
    for (let i = 0; i < many; i++) {
      const t = lerp(0.3, 0.7, many > 1 ? i / (many - 1) : r.range(0.3, 0.7)), half = clamp((wide * r.range(2.4, 4)) / (l.out * 2), 0.02, 0.09);
      waters.said.push(said(`arm${i + 1}`, armOf(line, t - half, t + half, (r.chance(0.5) ? 1 : -1) * wide * r.range(1.6, 2.4)), wide * r.range(0.3, 0.5)));
    }
    // (what it floods is green, whatever falls on the country round it)
    return { forms, age: age(0.4, { loose: 0.8 }), waters, stones: [['sandstone', 3], ['limestone', 2]], ...(dry > 0.2 ? { zones: [{ id: 'place/flooded', outline: strip(way, plain * 0.54), fade: 50, rain: 0.42 * dry }] } : {}) };
  },
}, {
  id: 'delta', label: 'Delta', says: 'Where a river comes apart into arms and builds flat land out into the sea', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    arms: { says: 'How many arms it has', range: [3, 5], pin: [1, 7], whole: true },
    width: { says: 'How wide the river is before it parts, metres', unit: 'm', range: [50, 110], grows: 0.6 },
  },
  usual: { warmth: [12, 24], rain: [0.35, 0.7], latitude: [22, 45] },
  bones: (c) => {
    const r = c.rng('delta'), l = layOf(c), S = c.least, wide = c.num('width'), many = c.num('arms'), top = r.range(-0.26, -0.12) * S, sea = r.range(0.2, 0.3) * S, lean = r.range(-0.12, 0.12) * S;
    // the land it built stands out into the sea as a fan, with a tongue at the mouth of every arm
    const ends = Array.from({ length: many }, (_, i): V2 => {
      const t = many > 1 ? i / (many - 1) - 0.5 : 0;
      return [t * S * 0.92 + r.range(-0.03, 0.03) * S, sea + (0.13 - 0.75 * t * t) * S];
    }), between = ends.slice(1).map(([u, v], i): V2 => [(u + ends[i][0]) / 2, (v + ends[i][1]) / 2 - S * r.range(0.05, 0.09)]), side = sea - S * 0.2;
    const shore = [[-l.out * 9, side], [-S * 0.62, side], ...ends.flatMap((p, i) => (i < between.length ? [p, between[i]] : [p])), [S * 0.62, side], [l.out * 9, side], [l.out * 9, -l.out * 9], [-l.out * 9, -l.out * 9]] as V2[];
    const main = Math.floor(many / 2), stem = winding(r, [lean + r.range(-0.1, 0.1) * S, -l.out], [lean, top], 2, S * 0.05), way = (from: V2, i: number, wild: number): V2[] => winding(r, from, [ends[i][0] * 1.08, ends[i][1] + S * 0.2], 2, S * wild);
    const full = snake(r, curve(l.line([...stem, ...way([lean, top], main, 0.03).slice(1)])), wide * 1.1, wide * 13), waters = seaIn(c, { rivers: 0.08, lakes: 0.7, clear: 2.5, tint: '#2e5648', said: [said('river', full, wide)] });
    // the outer arms leave it first
    ends.forEach((_, i) => {
      const off = Math.abs(i - main);
      if (!off) return;
      const at = nearest(full, l.at(lean, lerp(top, top + S * 0.2, clamp((many / 2 - off) / 2)) + r.range(-0.02, 0.02) * S));
      const arm = snake(r, curve([at, ...l.line(way(l.back(at), i, 0.035)).slice(1)]), wide * 0.6, wide * 9), broad = wide * r.range(0.35, 0.65), last = arm.reduce((n, p, q) => (offLine(full, p) < (wide + broad) * 0.75 ? q : n), 0);
      // (it leaves the river where it last touches it, or it would come to it again and end there)
      waters.said.push(said(`arm${i + 1}`, last > 0 && last < arm.length - 2 ? [nearest(full, arm[last]), ...arm.slice(last + 1)] : arm, broad));
    });
    return { forms: [{ kind: 'base', height: 4.6, tilt: l.at(0, 0.0016) }, rolls(1.1, clamp(S * 0.12, 160, 520), { crest: 0, rough: 0.4 }), { kind: 'coast', outline: l.line(shore), shore: clamp(S * 0.03, 36, 140), deep: 22, rough: 0.45 }], age: age(0.2, { loose: 1 }), waters, has: ['marsh'], beyond: 'same' };
  },
}, {
  id: 'marsh', label: 'Marsh', says: 'Reeds, black pools and winding water, with firm ground in few places and one way through', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    dry: { says: 'How much of it is firm ground, 0 to 1', range: [0.25, 0.55], pin: [0.05, 0.9] },
    creeks: { says: 'How many creeks wind through it', range: [2, 4], pin: [0, 8], whole: true },
    wood: { says: 'Whether a part of it is drowned forest', chance: 0.4 },
  },
  climate: { rain: [0.8, 1] }, usual: { rain: [0.88, 0.98], warmth: [7, 12] },
  bones: (c) => {
    const r = c.rng('marsh'), l = layOf(c, true), S = c.least, firm = c.num('dry'), forms: Form[] = [{ kind: 'base', height: 9, tilt: l.at(0, 0.0012) }, rolls(0.7, clamp(S * 0.17, 60, 260), { crest: 0, rough: 0.6, warp: 0.8 })];
    // the way through: a low back that winds from one side to the other
    const way = winding(r, [r.range(-0.2, 0.2) * S, -l.out], [r.range(-0.2, 0.2) * S, l.out], 3, S * 0.12), line = curve(l.line(way), 3);
    forms.push({ kind: 'range', line, heights: [2.6], width: clamp(S * 0.05, 26, 110), sharp: 0, rough: 0.15 });
    // firm ground in as many places as make that share of it
    const many = Math.max(1, Math.round(1 + firm * 7)), R = S * Math.sqrt(firm / many / 3.4), spots = apart(many, anywhere(c, r, 0.04), R * 1.9), isles = spots.map((at) => blob(r, at, R * r.range(0.8, 1.15), 0.3, { long: r.range(1, 1.8), points: 20 }));
    const pools = apart(Math.round(44 * (1.05 - firm)), anywhere(c, r, 0.02), S * 0.115, (p) => offLine(line, p) > S * 0.06 && spots.every(([x, z]) => len(p[0] - x, p[1] - z) > R));
    // (a pool is two or three that ran together, so none is round)
    for (const at of pools) {
      const wide = S * r.range(0.022, 0.055) + 4, turn = r() * TAU;
      for (let k = 0; k < 3; k++) forms.push({ kind: 'hollow', at: [at[0] + cos(turn + k * r.range(0.2, 0.9)) * wide * 0.95 * k, at[1] + sin(turn + k * r.range(0.2, 0.9)) * wide * 0.95 * k], radius: wide * r.range(0.6, 1.05), depth: r.range(1.1, 2), flat: 0.5 });
    }
    for (const outline of isles) forms.push({ kind: 'shelf', outline, height: r.range(1.5, 2.6), edge: 20, rough: 0.4 });
    const waters = water({ rivers: 0, lakes: 1, clear: 0.7, tint: '#231d10' }), creeks = c.num('creeks');
    for (let i = 0; i < creeks; i++) {
      const u = lerp(-0.42, 0.42, (i + 0.5) / creeks) * S;
      waters.said.push(said(`creek${i + 1}`, snake(r, l.line(winding(r, [u, -l.out], [u + r.range(-0.15, 0.15) * S, l.out], 2, S * 0.06)), S * 0.045, clamp(S * 0.13, 40, 260)), clamp(S * r.range(0.004, 0.011), 2, 22), 0.9));
    }
    // (what is not firm is peat and moss under sedge, and no meadow)
    const zones: NonNullable<Bones['zones']> = [{ id: 'place/fen', outline: [[-S * 9, -S * 9], [S * 9, -S * 9], [S * 9, S * 9], [-S * 9, S * 9]], fade: 1, biomes: ['marsh'] }, ...[...isles, strip(line, S * 0.012 + 5)].map((outline, i): NonNullable<Bones['zones']>[number] => ({ id: `place/firm/${i + 1}`, outline, fade: 12, biomes: ['grassland'], stand: { close: 0.12, trees: [['willow', 2], ['alder', 3], ['birch', 3]], thick: 0.12, small: [['buttercups', 3], ['cottongrass', 2]], sward: 0.95 } }))];
    if (c.yes('wood')) zones.push({ id: 'place/drowned', outline: blob(r, l.at(r.range(0.12, 0.26) * S * (r.chance(0.5) ? 1 : -1), r.range(-0.2, 0.2) * S), S * 0.24, 0.3, { long: 1.5 }), fade: 26, biomes: [c.climate.warmth < 5 ? 'boreal' : 'woodland'], stand: { close: 0.8, trees: [['alder', 4], ['willow', 2], ['deadtree', 1.2], ['snag', 0.8]] } });
    return { forms, age: age(0.03, { loose: 1, repose: 30 }), waters, zones, has: ['marsh'], never: ['grassland', 'woodland', 'boreal', 'rainwood', 'monsoon', 'jungle', 'drywood', 'alpine', 'coldsteppe', 'prairie', 'snowfield'], wild: true, stand: { close: 0.05, trees: [['willow', 3], ['alder', 3], ['birch', 1.5], ['deadtree', 1]], under: [['sedgeclump', 5], ['reeds', 4], ['cattails', 1.5]], thick: 0.42, grass: [['sedge', 3], ['tussock', 1]], sward: 0.75 } };
  },
}, {
  id: 'oasis', label: 'Oasis', says: 'A pool with palms round it, sand on every side, and rock behind for shade', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    pool: { says: 'Metres across the water', unit: 'm', range: [70, 170], pin: [12, 900], grows: 0.5 },
    dunes: { says: 'How high the sand stands round it, metres', unit: 'm', range: [9, 26], pin: [0, 140], grows: 0.4 },
    rock: { says: 'What stands over it: `cliff` a long wall of rock, `butte` one block, `none` sand alone', of: ['cliff', 'butte', 'none'] },
  },
  climate: { warmth: [14, 32], rain: [0, 0.12] }, usual: { warmth: [21, 26], swing: [8, 12], rain: [0.01, 0.06], latitude: [20, 33] },
  bones: (c) => {
    const r = c.rng('oasis'), l = layOf(c), S = c.least, R = Math.min(c.num('pool') / 2, S * 0.2), high = c.num('dunes'), rock = c.word('rock'), at = l.at(r.range(-0.1, 0.1) * S, r.range(-0.08, 0.08) * S), L = clamp(high * 11, 70, S * 0.4), room = R * 1.5 + clamp(S * 0.09, 30, 130);
    const wadi = curve([l.at(r.range(-0.3, 0.3) * S, -l.out), l.at(r.range(-0.2, 0.2) * S, -0.3 * S), at], 4), forms: Form[] = [{ kind: 'base', height: 110 }, rolls(4 + high * 0.12, clamp(S * 0.4, 120, 600), { crest: 0, rough: 0.35, within: around(c, blob(r, at, room * 1.5, 0.1)), fade: room * 0.6 }), { kind: 'hollow', at, radius: room * 1.4, depth: 6, flat: 0.45 }];
    if (S >= 500) forms.push({ kind: 'valley', line: wadi, floor: S * 0.03, depth: 4, sides: S * 0.05, round: 0.3 });
    const [cu, cv] = [r.range(-0.12, 0.12) * S, 0.1 * S + room];
    if (rock === 'cliff') forms.push({ kind: 'shelf', outline: l.line([...winding(r, [-S * r.range(0.3, 0.7), cv + 0.1 * S], [S * r.range(0.3, 0.7), cv + 0.1 * S], 4, S * 0.05), [S * 0.6, l.out * 5], [-S * 0.6, l.out * 5]]), height: S * r.range(0.045, 0.075) + 12, edge: S * 0.03 + 6, steps: 2, rough: 0.8 });
    if (rock === 'butte') forms.push({ kind: 'peak', at: ((p: V2): V2 => [p[0] + at[0], p[1] + at[1]])(l.at(cu, cv)), radius: S * 0.13 + 14, height: S * r.range(0.05, 0.085) + 14, shape: r.chance(0.5) ? 'butte' : 'mesa', rough: 0.8 });
    if (high >= 1) forms.push({ kind: 'dunes', height: high, length: L, to: c.climate.wind.to, shape: r.weighted([['barchan', 2], ['line', 1]]), within: around(c, blob(r, at, room, 0.2)), fade: clamp(L * 0.6, 30, 160) });
    return { forms, age: age(0.12, { loose: 0.6, repose: 34 }), waters: water({ rivers: 0, lakes: 0, clear: 2.5, tint: '#1f5a50', held: [{ id: 'pool', at, radius: R, level: 102.4 }] }), stones: [['sandstone', 3], ['redrock', 2], ['limestone', 1]], has: ['oasis'], never: notSand };
  },
}];
