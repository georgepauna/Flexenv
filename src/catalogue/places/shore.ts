// Where land meets the sea, and the sea by itself. A shore has cliffs on some stretches and sand on others, somewhere a
// boat is out of the wind, and level ground behind.
import type { V2 } from '../../geom';
import { clamp, cos, len, sin, TAU } from '../../maths';
import type { Form } from '../../model';
import type { PlaceContext, PlaceDef } from '../places';
import type { Rng } from '../../rng';
import { age, along, anywhere, apart, blob, curve, hill, landward, layOf, offLine, rolls, said, seaIn, snake, strip, winding } from './kit';

/** Rock that stands in the sea's way: chalk in the mild north, granite, slate; dark lava where it is hot. */
const cliffs = (c: PlaceContext): [string, number][] => (c.climate.warmth > 20 ? [['basalt', 3], ['limestone', 2]] : c.climate.warmth > 12 ? [['limestone', 4], ['sandstone', 1], ['granite', 1]] : [['granite', 3], ['slate', 2], ['chalk', 1], ['sandstone', 1]]);
/** Low land out of deep water: a table that comes up just over the sea and runs in all but level. */
const isle = (r: Rng, at: V2, radius: number, over: number, deep: number, o: { long?: number; turn?: number; wild?: number; edge?: number } = {}): Form => ({ kind: 'shelf', outline: blob(r, at, radius, o.wild ?? 0.17, { long: o.long ?? r.range(1, 1.8), turn: o.turn, points: 30 }), height: deep + over, edge: o.edge ?? clamp(radius * 0.5, 14, 160), rough: 0.4 });

export const SHORE: PlaceDef[] = [{
  id: 'coast', label: 'Coast', says: 'Open shore: long beaches, a headland or two, fields and dunes behind', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    high: { says: 'How high the country stands behind the shore, metres', unit: 'm', range: [16, 60], grows: 0.3 },
    cliffs: { says: 'How much of the shore is cliff, 0 to 1', range: [0.1, 0.55], pin: [0, 1] },
    lie: { says: 'What it has: `heads` that stand out, a `river` that comes down to the sea, a `spit` of sand with quiet water behind', of: ['heads', 'river', 'spit'] },
  },
  bones: (c) => {
    const r = c.rng('coast'), l = layOf(c), S = c.least, high = c.num('high'), lie = c.word('lie'), v = r.range(-0.16, 0.02) * S, shore = winding(r, [-l.out * 1.4, v + r.range(-0.08, 0.08) * S], [l.out * 1.4, v + r.range(-0.08, 0.08) * S], 3, S * 0.05);
    const land = lie === 'heads' ? [...shore.slice(0, 2), ...[r.range(-0.36, -0.14), ...(r.chance(0.6) ? [r.range(0.16, 0.38)] : [])].flatMap((u): V2[] => [[(u - 0.09) * S, v], [(u - 0.04) * S, v - S * r.range(0.09, 0.17)], [(u + 0.04) * S, v - S * r.range(0.09, 0.17)], [(u + 0.1) * S, v + 0.02 * S]]), ...shore.slice(-1)] : shore;
    const forms: Form[] = [{ kind: 'base', height: 9 + high * 0.55, tilt: l.at(0, -high / S) }, rolls(high * 0.38, clamp(S * 0.32, 220, 900), { crest: 0.15, rough: 0.5 })], waters = seaIn(c, { rivers: 0.45 });
    if (lie === 'river') {
      const u = r.range(-0.2, 0.2) * S, way = curve(l.line([...winding(r, [u + r.range(-0.2, 0.2) * S, l.out], [u, v + 0.02 * S], 2, S * 0.07), [u, v - 0.35 * S]])), wide = clamp(S * 0.011, 6, 60);
      forms.push({ kind: 'valley', line: way, floor: wide * 8, depth: 7 + high * 0.6, sides: S * 0.1, round: 0.3 }), waters.said.push(said('river', snake(r, way, wide * 2.4, wide * 13), wide));
    }
    forms.push({ kind: 'coast', outline: landward(l, land), shore: clamp(S * 0.07, 45, 230), deep: 34, rough: 0.5, cliff: c.num('cliffs') });
    if (lie === 'spit') {
      // sand the sea carried along the shore, from the land out: open water before it, a flat lagoon behind
      const hand = r.chance(0.5) ? 1 : -1, off = v - S * r.range(0.11, 0.15), line = l.line(curve([[hand * 0.62 * S, v + 0.02 * S], [hand * 0.36 * S, off + 0.02 * S], [0, off], [-hand * 0.24 * S, off + 0.03 * S]], 4));
      forms.push({ kind: 'range', line, heights: [34, 24, 23, 26, 25, 24, 26, 25, 25, 24, 22], width: S * 0.055 + 30, sharp: 0, rough: 0.12 });
    }
    return { forms, age: age(0.45, { loose: 0.8 }), waters, stones: cliffs(c) };
  },
}, {
  id: 'bay', label: 'Bay', says: 'A beach between two headlands: anchorage before it, level ground behind it, hills round that', size: { usual: 2048, least: 512, most: 4096 },
  params: {
    mouth: { says: 'How wide it is open to the sea, beside the whole place, 0 to 1', range: [0.24, 0.46], pin: [0.1, 0.8] },
    heads: { says: 'How high the headlands stand, metres', unit: 'm', range: [35, 100], grows: 0.4 },
    stream: { says: 'Whether a stream comes down into it', chance: 0.6 },
    islet: { says: 'Whether an islet lies in its mouth', chance: 0.4 },
  },
  bones: (c) => {
    const r = c.rng('bay'), l = layOf(c), S = c.least, high = c.num('heads'), mouth = (c.num('mouth') * S) / 2, u = r.range(-0.08, 0.08) * S, back = S * r.range(0.1, 0.2), front = -S * r.range(0.2, 0.3), wide = mouth * r.range(1.15, 1.5), [a, b] = [r.range(-0.07, 0.07) * S, r.range(-0.07, 0.07) * S];
    const shore: V2[] = [[-l.out * 1.4, front + S * 0.12 + a], [u - mouth - S * 0.22, front + 0.04 * S + a], [u - mouth - S * 0.07, front + a], [u - mouth, front + 0.05 * S + a], [u - wide, (front + back) / 2], [u - wide * 0.72, back - 0.04 * S], [u, back], [u + wide * 0.72, back - 0.04 * S], [u + wide, (front + back) / 2], [u + mouth, front + 0.05 * S + b], [u + mouth + S * 0.07, front + b], [u + mouth + S * 0.22, front + 0.04 * S + b], [l.out * 1.4, front + S * 0.12 + b]];
    const forms: Form[] = [{ kind: 'base', height: 12, tilt: l.at(0, -0.012) }, rolls(6 + high * 0.08, clamp(S * 0.2, 160, 560), { crest: 0.1, rough: 0.5 })], waters = seaIn(c, { rivers: 0.35, lakes: 0.3 });
    // the headlands are the ends of two hills that come down to the sea
    for (const [hand, e] of [[-1, a], [1, b]] as const) forms.push({ kind: 'range', line: l.line([[u + hand * (mouth + S * 0.05), front + e], [u + hand * (wide + S * 0.17), S * 0.06], [u + hand * (wide * 0.7 + S * 0.26), S * r.range(0.3, 0.5)]]), heights: [high * r.range(0.75, 1), high * r.range(1, 1.5), high * r.range(1.2, 1.9)], width: S * r.range(0.17, 0.23), sharp: 0.2, rough: 0.5 });
    forms.push({ kind: 'hollow', at: l.at(u, back + S * 0.09), radius: wide * 0.85, depth: 3, flat: 0.7 });
    if (c.yes('stream')) {
      const way = curve(l.line(winding(r, [u + r.range(-0.2, 0.2) * S, l.out], [u + r.range(-0.6, 0.6) * wide, back - S * 0.12], 3, S * 0.05)));
      forms.push({ kind: 'valley', line: way, floor: S * 0.05, depth: 8, sides: S * 0.09, round: 0.3 }), waters.said.push(said('stream', snake(r, way, S * 0.018, S * 0.14), clamp(S * 0.0035, 2.5, 12)));
    }
    forms.push({ kind: 'coast', outline: landward(l, curve(shore, 3)), shore: clamp(S * 0.055, 40, 170), deep: 30, rough: 0.28, cliff: 0.42 });
    if (c.yes('islet')) forms.push(...hill(r, l.at(u + r.range(-0.4, 0.4) * mouth, front - S * r.range(0.06, 0.12)), S * 0.055, 40 + high * 0.3, 0.8));
    return { forms, age: age(0.45, { loose: 0.7 }), waters, stones: cliffs(c) };
  },
}, {
  id: 'cliffs', label: 'Cliffs', says: 'High land that ends at the sea in a wall, stacks before it, and one way down to a beach', size: { usual: 1024, least: 512, most: 4096 },
  params: {
    high: { says: 'How high the wall is, metres', unit: 'm', range: [45, 110], pin: [15, 400], grows: 0.4 },
    stacks: { says: 'How many stacks and skerries stand before it', range: [2, 6], pin: [0, 20], whole: true },
  },
  bones: (c) => {
    const r = c.rng('cliffs'), l = layOf(c), S = c.least, high = c.num('high'), v = r.range(-0.14, 0) * S, gap = r.range(-0.28, 0.28) * S, side = (hand: number): V2[] => {
      const out: V2[] = [];
      for (let u = l.out * 1.4; u > S * 0.09; u -= S * r.range(0.1, 0.2)) out.push([gap + hand * u, v + (out.length % 2 ? 1 : -1) * r.range(0.015, 0.07) * S]);
      return out;
    }, shore: V2[] = [...side(-1), [gap - S * 0.05, v + S * 0.02], [gap, v + S * 0.09], [gap + S * 0.05, v + S * 0.02], ...side(1).reverse()];
    const forms: Form[] = [{ kind: 'base', height: high, tilt: l.at(r.range(-0.03, 0.03), r.range(-0.02, 0.035)) }, rolls(high * 0.12, clamp(S * 0.34, 200, 700), { crest: 0, rough: 0.4 })];
    const way = curve(l.line([[gap + r.range(-0.2, 0.2) * S, v + S * 0.62], [gap + r.range(-0.06, 0.06) * S, v + S * 0.3], [gap, v + S * 0.1], [gap, v - S * 0.1]]));
    forms.push({ kind: 'valley', line: way, floor: S * 0.05, depth: high * 0.96, sides: high * 1.5 + S * 0.03, round: 0.2 }, { kind: 'coast', outline: landward(l, shore), shore: clamp(high * 0.5, 26, 110), deep: 26, rough: 0.55, cliff: 1 });
    // what is left of the wall where it stood before, its foot under the water
    const wall = l.line(shore), stacks = apart(c.num('stacks'), () => l.at(r.range(-0.46, 0.46) * S, v - S * r.range(0, 0.22)), 34, (p) => {
      const [u, q] = l.back(p), off = offLine(wall, p);
      return off > 42 && off < 130 && q < v + S * 0.02 && Math.abs(u - gap) > S * 0.06 && Math.abs(p[0]) < c.size[0] * 0.48 && Math.abs(p[1]) < c.size[1] * 0.48;
    });
    const things = stacks.map((at) => ({ kind: 'stack', variant: r.int(0, 5), at, turn: r() * TAU, scale: clamp((high * r.range(0.35, 0.8)) / 30, 0.6, 2.4), y: -5 }));
    // (each on the shoal that the sea has left of the rock it was cut from: the bed is thirty metres down before long)
    for (const { at, scale } of things) forms.push({ kind: 'peak', at, radius: 14 * scale + 22, height: 30, top: -3, shape: 'butte', rough: 0.5 });
    return { forms, things, age: age(0.18, { loose: 0.4, repose: 38 }), waters: seaIn(c, { rivers: 0.3, lakes: 0.1 }), stones: c.climate.warmth > 13 ? cliffs(c) : [['chalk', 4], ['granite', 2], ['slate', 1], ['basalt', 1]] };
  },
}, {
  id: 'island', label: 'Island', says: 'High ground out of the sea, a sheltered bay, beaches and cliffs all round', size: { usual: 2048, least: 512, most: 8192 },
  params: {
    peak: { says: 'How high it stands, metres', unit: 'm', range: [130, 400], grows: 0.85 },
    cliffs: { says: 'How much of its shore is cliff, 0 to 1', range: [0.1, 0.6], pin: [0, 1] },
    shape: { says: 'What shape it has: `round` about one mountain, `long` along a ridge, `horseshoe` round a bay, `twins` two hills with low land between', of: ['round', 'long', 'horseshoe', 'twins'] },
  },
  bones: (c) => {
    const r = c.rng('island'), l = layOf(c, true), S = c.least, high = Math.max(c.num('peak') * 0.6, c.num('peak') - 13), shape = c.word('shape'), forms: Form[] = [{ kind: 'base', height: 13 }, rolls(9, clamp(S * 0.13, 120, 420), { crest: 0.15, rough: 0.5 })], ring: V2[] = [], n = 36, f = r() * TAU, g = r() * TAU, bay = r.range(-0.4, 0.4), stretch = shape === 'long' || shape === 'twins' ? 1.35 : 1.08;
    // its shore, by the way one looks from the middle: a bay is cut into one side of any, and deep into a horseshoe
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, bite = Math.max(0, 1 - Math.abs(((a - bay + TAU * 1.5) % TAU) - TAU / 2) / (shape === 'horseshoe' ? 0.62 : 0.36)), waist = shape === 'twins' ? 0.42 * Math.max(0, 1 - sin(a) * sin(a) * 2.6) : 0;
      const q = (1 + 0.1 * sin(2 * a + f) + 0.08 * sin(3 * a + g) + 0.05 * sin(5 * a - f)) * (1 - bite * bite * (3 - 2 * bite) * (shape === 'horseshoe' ? 0.78 : 0.34)) * (1 - waist);
      ring.push([cos(a) * q * (shape === 'long' ? 0.66 : shape === 'twins' ? 0.95 : 1), sin(a) * q * stretch]);
    }
    // (as great as leaves water all round it)
    const reach = l.line(ring), R = Math.min(S * r.range(0.32, 0.37), ...[0, 1].map((k) => (c.size[k] * 0.43) / Math.max(...reach.map((p) => Math.abs(p[k]))))), far = R * 0.5;
    if (shape === 'round') forms.push({ kind: 'peak', at: l.at(-R * r.range(0.12, 0.26), r.range(-0.2, 0.2) * R), radius: R * 0.86, height: high, shape: high > R * 0.5 ? 'horn' : 'cone', rough: 0.7 }, ...hill(r, l.at(R * 0.1, (r.chance(0.5) ? 1 : -1) * R * 0.55), R * 0.36, high * 0.3));
    else if (shape === 'long') forms.push({ kind: 'range', line: l.line(winding(r, [-R * 0.2, -R * stretch * 0.72], [-R * 0.2, R * stretch * 0.72], 2, R * 0.1)), heights: (([a, b]) => [0.3, a / Math.max(a, b), b / Math.max(a, b), 0.3].map((k) => k * high))([r.range(0.7, 1), r.range(0.8, 1)]), width: R * 0.5, sharp: 0.5, rough: 0.6 });
    else if (shape === 'horseshoe') forms.push({ kind: 'range', line: l.line(curve([0.95, 1.55, 2.35, 3.14, 3.95, 4.75, 5.35].map((a): V2 => [cos(a + bay) * R * 0.66, sin(a + bay) * R * 0.66 * stretch]), 2)), heights: [0.3, 0.45, 0.6, 0.75, 0.9, 1, 1, 0.95, 0.8, 0.7, 0.55, 0.42, 0.3].map((k) => k * high), width: R * 0.42, sharp: 0.6, rough: 0.6 });
    else forms.push({ kind: 'peak', at: l.at(0, -far * stretch * 1.15), radius: R * 0.62, height: high, shape: 'cone', rough: 0.7 }, ...hill(r, l.at(0, far * stretch * 1.15), R * 0.5, high * r.range(0.35, 0.6), 0.7));
    forms.push({ kind: 'coast', outline: reach.map(([x, z]) => [x * R, z * R]), shore: clamp(S * 0.05, 34, 220), deep: 60, rough: 0.42, cliff: c.num('cliffs') });
    // somewhere to live: level ground behind the bay
    forms.push({ kind: 'hollow', at: l.at(cos(bay) * R * (shape === 'horseshoe' ? -0.02 : 0.42), sin(bay) * R * 0.42), radius: R * 0.24 + 20, depth: 4, flat: 0.75 });
    for (const at of apart(r.int(0, 2), () => {
      const a = r() * TAU;
      return l.at(cos(a) * R * 1.32, sin(a) * R * 1.32 * stretch);
    }, S * 0.2, ([x, z]) => Math.abs(x) < c.size[0] * 0.44 && Math.abs(z) < c.size[1] * 0.44)) forms.push(isle(r, at, S * 0.028, 4, 60), ...hill(r, at, S * 0.026, 12 + high * r.range(0.04, 0.14), 0.8));
    return { forms, age: age(0.5, { repose: 38, loose: 0.6 }), waters: seaIn(c, { rivers: 0.5, lakes: 0.2 }), stones: cliffs(c), beyond: 'sea' };
  },
}, {
  id: 'archipelago', label: 'Archipelago', says: 'Islands of every size with narrow water between them, one great enough to live on', size: { usual: 4096, least: 1024, most: 8192 },
  params: {
    islands: { says: 'How many islands there are, rocks not counted', range: [6, 11], pin: [2, 24], whole: true },
    high: { says: 'How high the greatest stands, metres', unit: 'm', range: [60, 220], grows: 0.5 },
  },
  bones: (c) => {
    const r = c.rng('archipelago'), l = layOf(c, true), S = c.least, high = c.num('high'), deep = 30, many = c.num('islands'), chain = curve(l.line(winding(r, [r.range(-0.2, 0.2) * S, -l.V * 0.8], [r.range(-0.2, 0.2) * S, l.V * 0.8], 2, S * 0.17))), turn = r() * TAU;
    const forms: Form[] = [{ kind: 'base', height: -deep }, rolls(7, S * 0.12, { crest: 0, rough: 0.4 })], main = along(chain, r.range(0.35, 0.65)), R = S * r.range(0.17, 0.21);
    const others = apart(many - 1, () => {
      const [x, z] = along(chain, r());
      return [x + r.range(-0.22, 0.22) * S, z + r.range(-0.22, 0.22) * S];
    }, S * 0.17, (p) => len(p[0] - main[0], p[1] - main[1]) > R + S * 0.11 && Math.abs(p[0]) < c.size[0] * 0.45 && Math.abs(p[1]) < c.size[1] * 0.45);
    // all lie the way the rock under them does
    for (const [i, at] of [main, ...others].entries()) {
      const radius = i ? S * r.range(0.04, 0.115) : R, tall = high * (i ? r.range(0.15, 0.6) : 1), way = turn + r.range(-0.25, 0.25), long = r.range(1.2, 2.1);
      forms.push(isle(r, at, radius, r.range(4, 7), deep, { long, turn: way, wild: 0.24 }));
      // (its hill stands to one side, so that the other is low)
      const a = r() * TAU, off = radius * (i ? 0.2 : 0.42), top: V2 = [at[0] + cos(a) * off, at[1] + sin(a) * off];
      forms.push(...hill(r, top, radius * (i ? 0.62 : 0.55), tall, 0.8)), i || forms.push(...hill(r, [at[0] - cos(a) * off * 1.3, at[1] - sin(a) * off * 1.3], radius * 0.36, tall * 0.35, 0.8));
    }
    for (const at of apart(Math.round(many * 1.2), anywhere(c, r, 0.06), S * 0.08, (p) => offLine(chain, p) < S * 0.36)) forms.push({ kind: 'peak', at, radius: S * r.range(0.012, 0.024), height: deep + r.range(1, 14), shape: 'cone', rough: 1 });
    return { forms, age: age(0.4, { loose: 0.55, repose: 38 }), waters: seaIn(c, { rivers: 0.4, lakes: 0.4 }), stones: cliffs(c), beyond: 'sea' };
  },
}, {
  id: 'atoll', label: 'Atoll', says: 'A ring of low sand islands on a reef, a shallow lagoon in it, and one pass to the open sea', size: { usual: 2048, least: 1024, most: 8192 },
  params: {
    islets: { says: 'How many islands stand on the ring', range: [4, 8], pin: [1, 16], whole: true },
    lagoon: { says: 'How deep the lagoon is, metres', unit: 'm', range: [6, 16], pin: [2, 60] },
    passes: { says: 'How many ways there are through the reef', range: [1, 2], pin: [0, 4], whole: true },
  },
  climate: { warmth: [20, 31] }, usual: { warmth: [25, 28], swing: [1, 3], rain: [0.6, 0.9], latitude: [-18, 12] },
  bones: (c) => {
    const r = c.rng('atoll'), l = layOf(c, true), S = c.least, deep = c.num('lagoon'), long = Math.min(l.V / l.U, r.range(1, 1.5)), R = S * 0.35, n = 56, f = r() * TAU, g = r() * TAU, off = (a: number): number => 1 + 0.1 * sin(2 * a + f) + 0.09 * sin(3 * a + g) + 0.05 * sin(5 * a + f) + 0.02 * sin(9 * a + g);
    const ring = (k: number, by = 0): V2[] => l.line(Array.from({ length: n }, (_, i): V2 => {
      const a = (i / n) * TAU, q = R * off(a) * k + by;
      return [(cos(a) * q) / Math.sqrt(long), sin(a) * q * Math.sqrt(long)];
    })), crest = ring(1), whole = [...crest, crest[0]], arc = (a: number, b: number, n: number): V2[] => Array.from({ length: n }, (_, i) => along(whole, (((a + ((b - a) * i) / (n - 1)) % 1) + 1) % 1));
    const flat = clamp(S * 0.06, 60, 220), gates = Array.from({ length: c.num('passes') }, (_, i) => (r.range(0.1, 0.3) + i * r.range(0.4, 0.55)) % 1), many = c.num('islets'), first = gates[0] ?? 0, shut: [number, number][] = [];
    // the reef runs from pass to pass, just under the water; the outside of it goes down a long way
    gates.forEach((a, i) => shut.push([a + 0.022, (gates[i + 1] ?? gates[0] + 1) - 0.022]));
    const forms: Form[] = [{ kind: 'base', height: -deep }, rolls(deep * 0.16, S * 0.09, { crest: 0, rough: 0.5 }), { kind: 'coast', outline: ring(1, flat * 0.9), shore: clamp(S * 0.03, 26, 120), deep: 95, rough: 0.3 }];
    for (const [a, b] of gates.length ? shut : [[0, 0.5], [0.5, 1]] as [number, number][]) forms.push({ kind: 'shelf', outline: strip(arc(a, b, 22), (t) => flat * (0.62 + 0.14 * sin(t * 17 + f) + 0.1 * sin(t * 41 + g)) * Math.sqrt(clamp(Math.min(t, 1 - t) * 14, 0.08))), height: deep - 0.9, edge: flat * 0.45, rough: 0.7 });
    // the islands lie on it: sand and broken coral that storms threw up, long and flat, no two alike
    for (let i = 0; i < many; i++) {
      const at = first + (i + 0.5) / many + r.range(-0.14, 0.14) / many, half = (r.range(0.14, 0.44) * 0.9) / many, wide = flat * r.range(0.3, 0.62), wave = r() * TAU;
      forms.push({ kind: 'shelf', outline: strip(arc(at - half, at + half, 14), (t) => wide * Math.sqrt(Math.max(0.04, 1 - (2 * t - 1) * (2 * t - 1))) * (1 + 0.22 * sin(t * 9 + wave))), height: r.range(2.9, 4.2), edge: clamp(wide * 0.5, 9, 34), rough: 0.6 });
    }
    // (heads of coral in the lagoon, that a boat goes round)
    for (const at of apart(r.int(4, 9), () => {
      const a = r() * TAU, q = R * r.range(0.1, 0.72);
      return l.at((cos(a) * q) / Math.sqrt(long), sin(a) * q * Math.sqrt(long));
    }, S * 0.07)) forms.push({ kind: 'peak', at, radius: S * r.range(0.012, 0.03), height: deep - 1.2, shape: 'dome', rough: 0.8 });
    return { forms, age: age(0, { loose: 1, repose: 34 }), waters: seaIn(c, { rivers: 0, lakes: 0.2, clear: 26, tint: '#0a5876' }), stones: [['limestone', 1]], has: ['reef'], beyond: 'sea' };
  },
}, {
  id: 'reef', label: 'Reef', says: 'Shallow bright water over coral, lanes of sand between, a bank that stands dry, and the edge where it drops', size: { usual: 1024, least: 256, most: 4096 },
  params: {
    deep: { says: 'How deep the water over it is, metres', unit: 'm', range: [4, 9], pin: [2, 25] },
    bank: { says: 'Metres across the sand bank that stands out of the water; 0 for none', unit: 'm', range: [90, 180], pin: [0, 800], grows: 0.6 },
    edge: { says: 'How far down it drops at its edge, metres', unit: 'm', range: [25, 70], pin: [0, 200] },
  },
  climate: { warmth: [20, 31] }, usual: { warmth: [24, 28], swing: [1, 4], rain: [0.4, 0.8], latitude: [-22, 24] },
  bones: (c) => {
    const r = c.rng('reef'), l = layOf(c), S = c.least, deep = c.num('deep'), wide = c.num('bank') / 2, v = -S * r.range(0.18, 0.3), rim = winding(r, [-l.out * 1.4, v + r.range(-0.1, 0.1) * S], [l.out * 1.4, v + r.range(-0.1, 0.1) * S], 5, S * 0.055), forms: Form[] = [{ kind: 'base', height: -deep }, rolls(deep * 0.42, clamp(S * 0.09, 40, 200), { crest: 0.6, rough: 0.6, warp: 0.6 })];
    // spurs of coral run out towards the edge, with sand between them
    for (let u = -0.62 * S; u < 0.62 * S; u += S * r.range(0.06, 0.12)) forms.push({ kind: 'range', line: l.line([[u, v + S * 0.02], [u + r.range(-0.04, 0.04) * S, v + S * r.range(0.14, 0.3)]]), heights: [deep * 0.75, deep * 0.35], width: S * 0.03 + 6, sharp: 0, rough: 0.5 });
    if (c.num('edge') >= 1) forms.push({ kind: 'shelf', outline: landward(l, rim, -1), height: -c.num('edge'), edge: c.num('edge') * 1.1 + 10, steps: 2, rough: 0.9 });
    const at = l.at(r.range(-0.18, 0.18) * S, r.range(0.04, 0.24) * S);
    if (wide >= 4) forms.push(isle(r, at, wide * 1.25, 2.3, deep, { edge: wide * 0.42, long: r.range(1.2, 2) }));
    return { forms, age: age(0, { loose: 1, repose: 40 }), waters: seaIn(c, { rivers: 0, lakes: 0, clear: 30, tint: '#0b6484' }), stones: [['limestone', 1]], has: ['reef'], beyond: 'sea', wild: true };
  },
}, {
  id: 'ocean', label: 'Ocean', says: 'Open water to the horizon, with a mountain under it that may break the surface', size: { usual: 4096, least: 512, most: 16384 },
  params: {
    deep: { says: 'How deep it is, metres', unit: 'm', range: [60, 260], pin: [5, 3000], grows: 0.3 },
    rock: { says: 'What comes up in it: `none`, `skerries` awash, `rock` with a landing place', of: ['none', 'skerries', 'rock'] },
  },
  bones: (c) => {
    const r = c.rng('ocean'), l = layOf(c), S = c.least, deep = c.num('deep'), rock = c.word('rock'), at = l.at(r.range(-0.22, 0.22) * S, r.range(-0.22, 0.22) * S), forms: Form[] = [{ kind: 'base', height: -deep, tilt: l.at(0, deep * 0.12 / S) }, rolls(deep * 0.16, S * 0.3, { crest: 0.3, rough: 0.5 })];
    const foot = clamp(deep * 3.2, S * 0.1, S * 0.32), top = clamp(S * 0.022, 16, 60);
    forms.push({ kind: 'peak', at, radius: foot, height: deep * (rock === 'none' ? r.range(0.5, 0.8) : 0.94), shape: 'cone', rough: 0.7 });
    if (rock === 'rock') forms.push({ kind: 'peak', at, radius: top * 5.5, height: deep + top * r.range(0.9, 1.5), shape: 'mesa', rough: 0.9 });
    if (rock !== 'none') for (const p of apart(rock === 'rock' ? 3 : r.int(4, 7), () => [at[0] + r.range(-0.09, 0.09) * S, at[1] + r.range(-0.09, 0.09) * S], S * 0.03, (q) => rock !== 'rock' || len(q[0] - at[0], q[1] - at[1]) > top * 5)) forms.push({ kind: 'peak', at: p, radius: S * r.range(0.008, 0.018) + 6, height: deep + r.range(0.4, 9), shape: 'butte', rough: 1 });
    const cold = c.climate.warmth < -1;
    return { forms, age: age(0, { loose: 0.3, repose: 40 }), waters: seaIn(c, { rivers: 0, lakes: 0, clear: c.climate.warmth > 21 ? 30 : 14, tint: c.climate.warmth > 13 ? '#0a3560' : '#0f3346' }), stones: cliffs(c), beyond: 'sea', wild: true, ...(cold ? { things: apart(r.int(4, 9), anywhere(c, r, 0.08), S * 0.12).map((p) => ({ kind: 'iceberg', variant: r.int(0, 5), at: p, turn: r() * TAU, scale: r.range(0.8, 1.6) })) } : {}) };
  },
}];
