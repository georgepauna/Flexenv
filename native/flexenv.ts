// What a game in C++ calls. This file is made into C++ with everything it stands on, and what it exports becomes `flexenv.h`
// (native/translate/api.mjs): an interface is a struct, a function a function, and what is said of them here is said there.
// It holds no rules of its own: how a land lies and what is seen of it the core decides. A place is held by the thread that asked
// for it and no other knows it: a game has threads that make things, each with the same place, and one that draws and holds only its model.
import {
  advance, aroundOf, bedsOf, calmOver, cloudPicture, cloudsTold, countryHigh, doJob, drifted, foamPicture, frozenAt, groundAt, groundSeen, GUST_LOOP, hasMoved, highest, hillsOf, icesOf, kindOf, LATTICE, liquidTold, lookOf, lookTold, massed, noises, now, paled, plan, reachOf, RIPPLE,
  CHOP, dropsOf, sameMood, shadeOfHills, shadeTold, shape, shoreFar, skyLights, skyMood, standing, stateOf, stepOf, SWEEP, swellTold, tileRect, topLevel, trainsOf, TRAINS, treesOf, turnOf, waterAt, waveAt, waveTable, waveTime, weedOf, WOODS, woodColors,
  type Drift, type Land, type Look, type Model, type P3, type Paint, type Report, type Request, type Seen, type State, type Tile, type V2, type Work,
} from '../src/core';
import { opens, seams, waterTiles, type Sheet } from '../src/mesh/sheets';
import { hash } from '../src/rng';
import { lightOf } from '../src/sky/tint';

interface Held {
  model: Model;
  land?: Land;
  /** What was worked out once: the hills under the sun's sweep, and the paint of each look's leaves. */
  hills?: ReturnType<typeof hillsOf>;
  leaves: Map<string, Map<string, Paint>>;
  drift: Drift;
  /** What the hills' shade and the painted sky were last asked for at. */
  sun: P3;
  mood: number[];
}
const held = new Map<number, Held>();
let last = 0;
const of = (place: number): Held => {
  const h = held.get(place);
  if (!h) throw new Error(`no place ${place} on this thread`);
  return h;
};
const landOf = (place: number): Land => {
  const { land } = of(place);
  if (!land) throw new Error(`place ${place} was held without its land`);
  return land;
};
/** A look by its name, or for none the place's own. Only what is drawn as it is. */
const looked = (h: Held, name: string): Look => {
  const l = lookOf(name || h.model.look);
  if (l.surface !== 'real' || l.shade !== 'real' || l.water !== 'real' || l.sky !== 'real' || l.facet) throw new Error(`the look "${l.id}" is not drawn by Vulkan yet: there are real and natural`);
  return l;
};

/** A place that was planned: its model as JSON, which is all of it (keep it, send it, hold it on any thread), and what was chosen. */
export interface Plan {
  model: string;
  report: Report;
}
/** What a place is asked for by. */
export interface Asked extends Omit<Request, 'works'> {
  /** What is built there from the beginning, as JSON: a list of `Work` (src/model.ts). */
  works?: string;
}
/** Plans a place. The same request gives the same model wherever it is asked for, to the last bit. */
export function planned(request: Asked): Plan {
  const { works, ...rest } = request, { model, report } = plan(works ? { ...rest, works: JSON.parse(works) as Work[] } : rest);
  return { model: JSON.stringify(model), report };
}
/** Holds a place on this thread and gives the number to ask for it by. `land`: with its land, which takes from a tenth of a second to some seconds; what only wants to know the moment needs none. */
export function hold(model: string, land: boolean): number {
  const m = JSON.parse(model) as Model;
  held.set(++last, { model: m, land: land ? shape(m) : undefined, leaves: new Map(), drift: { at: [0, 0], gone: 0 }, sun: [9, 9, 9], mood: [] });
  return last;
}
export function letGo(place: number): void {
  held.delete(place);
}

/** What stays the same of a place as long as its land does. Metres. */
export interface Facts {
  size: V2;
  low: number;
  high: number;
  /** Between two points of the ground at its finest; and the side of a tile of it, whose tile (0, 0) begins at the middle. Every level is twice the one before, up to `top`. */
  step: number;
  side: number;
  top: number;
  /** From the middle to where the ground's own tiles end and the country's begin. */
  around: V2;
  /** Whether a sea goes on past its edge. */
  open: boolean;
  /** The highest that anything stands in it and round it. */
  highest: number;
  /** The colour of the bed near the shore and farther down, as light. */
  beds: [P3, P3];
}
export function facts(place: number): Facts {
  const land = landOf(place);
  return { size: [land.model.size[0], land.model.size[1]], low: land.low, high: land.high, step: land.step, side: LATTICE * land.step, top: topLevel(land, true), around: aroundOf(land), open: opens(land), highest: highest(land), beds: bedsOf(land) };
}
/** How high the ground is at a place, or the water that stands on it. */
export function heightOver(place: number, x: number, z: number): number {
  const land = landOf(place);
  return Math.max(groundAt(land, x, z), waterAt(land, x, z)?.level ?? -1e9);
}

/** Two numbers a point, `wide` by `high` points; `by`: what a place in plan is multiplied by, and what is added, to find its point (0 to 1). */
export interface Field {
  wide: number;
  high: number;
  data: Float32Array;
  by: [number, number, number, number];
}
/** The pictures that a place is drawn with and that stay as they are. Those in bytes have 256 points a side and four numbers a point. */
export interface Pictures {
  blots: Uint8Array;
  crowns: Uint8Array;
  foam: Uint8Array;
  clouds: Uint8Array;
  /** Metres to the shore, and how high the land stands; the same past the edge, where there is a country. */
  shore: Field;
  country?: Field;
  /** What ripples are painted from, by the metre and from afar: four numbers a train. */
  ripples: Float32Array;
  chop: Float32Array;
}
export function pictures(place: number): Pictures {
  const land = landOf(place), { nx, nz, cell, kind, model, beyond: b } = land, trees = treesOf(model), up = new Float32Array(nx * nz), { blots, crowns } = noises(), field = (wide: number, high: number, cell: number, at: (k: number) => [number, number]): Field => {
    const data = new Float32Array(wide * high * 2);
    for (let k = 0; k < wide * high; k++) data.set(at(k), k * 2);
    return { wide, high, data, by: [1 / (wide * cell), 1 / (high * cell), 0.5, 0.5] };
  };
  standing(land, [0, 0, nx, nz], up);
  const far = shoreFar(land, up);
  return {
    blots, crowns, foam: foamPicture(), clouds: cloudPicture().data, ripples: trainsOf(model, RIPPLE, 'ripples'), chop: trainsOf(model, CHOP, 'chop'),
    shore: field(nx, nz, cell, (k) => [far[k], up[k] + (far[k] < 0 ? (trees[kind[k]] ?? 0) : 0)]), country: b ? field(b.nx, b.nz, b.cell, (k) => [0, countryHigh(land, trees, k)]) : undefined,
  };
}

/** The shade that whole hills throw while the light comes from one way: two numbers a point, how high it stands and over how many metres its edge is soft; where the picture begins, and how wide and deep it is. */
export interface HillShade {
  points: number;
  data: Float32Array;
  from: number;
  wide: number;
}
export function hillShade(place: number, to: P3): HillShade {
  const h = of(place), { high, wide, long } = (h.hills ??= hillsOf(landOf(place))), data = new Float32Array(SWEEP * SWEEP * 2);
  shadeOfHills(high, SWEEP, SWEEP, wide, to, data);
  return { points: SWEEP, data, from: -(long + wide) / 2, wide: long + wide };
}

/** Water that stands where the eye is: its level and depth, and how much of the waves it lacks. */
export interface Over {
  level: number;
  depth: number;
  calm: number;
}
/** A tile of water, and which of its sides lie along wider squares, a bit to each: 1 west, 2 east, 4 north, 8 south. */
export interface Wet {
  tile: Tile;
  seams: number;
}
/** What is to be drawn for an eye. */
export interface Chosen {
  ground: Seen[];
  water: Wet[];
  over?: Over;
}
/** The tiles that are seen from a place: ground at its finest to `near` metres and woods painted from `far` on, water by its own `near`, where the sea is cut down to level `least`. */
export function chosen(place: number, state: State, eye: P3, near: number, far: number, wet: number, least: number): Chosen {
  const land = landOf(place), n = now(land.model, state), tiles = waterTiles(land, eye, wet, least), sides = seams(tiles), w = waterAt(land, eye[0], eye[2], n);
  const over = w ? { level: w.level, depth: w.depth, calm: n.lying.frozen > 0 && frozenAt(land, eye[0], eye[2], n) > 0.02 ? 1 : calmOver(land, eye[0], eye[2]) } : undefined;
  return { ground: groundSeen(land, eye, near, far), water: tiles.map((tile, i) => ({ tile, seams: sides[i] })), over };
}

/** A tile of ground for the card. The numbers at its corners are told in `GroundTile` (src/mesh/tile.ts). */
export interface Ground {
  position: Float32Array;
  normal: Int16Array;
  above: Int16Array;
  morph: Float32Array;
  share: Uint8Array;
  over: Uint8Array;
  lies: Uint8Array;
  lands: Uint8Array;
  /** Nothing, but where woods are painted. */
  wood: Uint8Array;
  index: Uint32Array;
  /** The surfaces that lie on it, eight at the most. */
  palette: string[];
  /** Where it begins and ends in plan; metres between two points of it and squares along a side; the least and greatest height of all that is drawn of it. */
  box: [number, number, number, number];
  step: number;
  side: number;
  low: number;
  high: number;
}
/** Metres that the woods painted on a tile may rise over its ground. */
const WOODED = 36;
/** Makes a tile that `chosen` asks for; nothing where there is nothing to see of it. Upright faces of what was built are not in it. */
export function ground(place: number, seen: Seen): Ground | null {
  const land = landOf(place), { tile, country, wood } = seen, t = country ? doJob(land, 'country', { tile, past: true }) : doJob(land, 'ground', { tile, wood, past: true });
  if (!t) return null;
  const box = tileRect(land, tile), step = stepOf(land, tile) * (country ? 2 : 1), side = Math.round((box[2] - box[0]) / step);
  if (t.wood) massed(t, side + 1, box[0], box[1], step);
  return { position: t.position, normal: t.normal, above: t.above, morph: t.morph, share: t.share, over: t.over, lies: t.lies, lands: t.place, wood: t.wood ?? new Uint8Array(0), index: Uint32Array.from(t.index), palette: t.palette, box: [box[0], box[1], box[2], box[3]], step, side, low: t.low, high: t.high + (t.wood ? WOODED : 0) };
}
/** The water of a tile: what lies in the place, and what of the open sea past its edge. */
export interface Sheets {
  here?: Sheet;
  open?: Sheet;
}
/** Makes a tile of water. What falls is not in it. */
export function water(place: number, tile: Tile): Sheets {
  const { here, open } = doJob(landOf(place), 'sheets', { tile });
  return { here: here ?? undefined, open: open ?? undefined };
}

/** What a surface that lies on the ground is, at a time of the year: twenty numbers (`kindOf` and `turnOf` in src/paint/ground.ts). */
export function kind(place: number, id: string, year: number): number[] {
  return [...kindOf(id, of(place).model.look.paints?.[id]), ...turnOf(id, year)];
}
/** The two pictures of a surface: colour with height, and the way it faces, how dull it is and how much light reaches it; and metres from its lowest height to its highest. */
export interface Surface {
  deep: number;
  color: Uint8Array;
  detail: Uint8Array;
}
export function surface(place: number, id: string, size: number, look: string): Surface {
  const { deep, color, detail } = doJob(landOf(place), 'surface', { id, size, style: looked(of(place), look).surface });
  return { deep, color, detail };
}
/** What the woods of each country look like from afar at a time of the year: four numbers to each of 64. */
export function woods(place: number, year: number, look: string): Float32Array {
  const h = of(place), land = landOf(place), out = new Float32Array(64 * 4);
  let leaves = h.leaves.get(look);
  if (!leaves) {
    leaves = new Map<string, Paint>();
    for (const k of h.model.kinds.slice(0, 64)) for (const [species] of k.stand.trees) if (!leaves.has(species)) {
      const { paints } = doJob(land, 'plant', { species, variant: 0, lod: 2, look: looked(h, look) });
      leaves.set(species, paints.leaves ?? Object.values(paints)[0]);
    }
    h.leaves.set(look, leaves);
  }
  woodColors(land, year, leaves, out);
  return out;
}

/** What a state is to begin with; what is left out is as the place has it. */
export interface Begins {
  day?: number;
  hour?: number;
  /** By name: one of `WEATHERS` (src/sky/weather.ts). */
  weather?: string;
}
export function stateAt(place: number, from: Begins): State {
  return stateOf(of(place).model, { day: from.day, hour: from.hour, weather: from.weather });
}
/** How time goes by. */
export interface Passing {
  /** Hours of the day in a second of the game; left out, as fast as real ones. */
  hoursPerSecond?: number;
  /** The weather goes its own way. */
  wander?: boolean;
}
/** The state some seconds later. */
export function later(place: number, state: State, seconds: number, how: Passing): State {
  return advance(of(place).model, state, seconds, { hoursPerSecond: how.hoursPerSecond, wander: how.wander });
}

/** The light and the air of a moment, as one frame of a game is told of them. */
export interface Light {
  /** The way to the sun, or at night the moon, and its light: 1 is a white sheet in full sun. The same of a second one. */
  sunTo: P3;
  sun: P3;
  secondTo: P3;
  second: P3;
  /** What a white wall has from the sky and from the ground below, as things take it. */
  above: P3;
  below: P3;
  fog: P3;
  glow: P3;
  hue: P3;
  thick: number;
  thins: number;
  /** From what height on the air grows thinner. */
  floor: number;
  /** What to multiply light by, and whether it is laid out as film does. */
  exposure: number;
  film: boolean;
  wind: V2;
  speed: number;
  gusts: number;
  run: number;
  /** Whether the eye is under water, how high that stands, and what it does to what is seen. */
  drowned: boolean;
  level: number;
  murk: number;
  underColor: P3;
  underFades: P3;
  snow: number;
  line: number;
  wet: number;
  pools: number;
  seed: number;
  year: number;
  /** How far the clouds have gone, in maps; from what number of the map on there is a cloud, and how much of the sun one takes. */
  drift: V2;
  cloudFrom: number;
  cloudTakes: number;
}
/** What a look and a moment make of ground, water and sky: by the names of the uniforms in src/three. */
export interface Told {
  uShade: number[];
  uShadowTint: number[];
  uMore: number[];
  uGrade: number[];
  uPoster: number;
  uExpose: number;
  uAbove: P3;
  uBelow: P3;
  uLine: P3;
  uGround: number[];
  uShore: number[];
  uWaves: Float32Array;
  uWaveAgo: Float32Array;
  uWaveTime: number;
  uFoam: number[];
  uSurf: number;
  uSteep: V2;
  uIceAt: Float32Array;
  uTint: P3;
  uShadeOf: number[];
  uTakes: number[];
  uDrops: number;
  uWeed: number;
  uWind: number[];
  uRun: number;
  uTide: number;
  uFlood: number;
  uTo: P3[];
  uLight: P3[];
  uSkyRay: P3;
  uSkyMie: P3;
  uSkyLost: P3;
  uSkyNight: P3;
  uSkyEdge: P3;
  uSkyMore: number[];
  uSkyMost: number;
  uOwnDay: P3;
  uOwnEdge: P3;
  uOwnDusk: P3;
  uZenith: P3;
  uHorizon: P3;
  uGlow: P3;
}
export interface Moment {
  light: Light;
  told: Told;
  /** Since it was last said here: whether the sun has gone so far that the hills' shade is another, and whether the sky looks so different that its mirror is to be painted anew. */
  turned: boolean;
  changed: boolean;
}
/** Who looks: from where, and the water that stands there (`Chosen.over`). */
export interface Eye {
  at: P3;
  over?: Over;
}
/** Settles a state for the one frame that is drawn at it. `low`: how low the land goes (`Facts`); `few`: how many trains of waves a point of the screen reckons with. */
export function moment(place: number, state: State, look: string, low: number, from: Eye, few: number): Moment {
  const { at: eye, over } = from, h = of(place), { model } = h, l = looked(h, look), n = now(model, state), { light: d, wind: w, lying: y } = n, floor = Math.max(0, low), t = lookTold(l), [tinted, fill] = shadeTold(l, n, floor), none: P3 = [0, 0, 0];
  if (model.waters.of === 'lava' || model.waters.of === 'tar') throw new Error(`${model.waters.of} is not drawn by Vulkan yet`);
  h.drift = drifted(h.drift, n);
  const { drift, cloud } = cloudsTold(model, n, h.drift), waves = waveTable(n.swell), ago = new Float32Array(TRAINS * 4), swell = swellTold(n, few, waves, ago), ices = new Float32Array(11), liquid = liquidTold(model), lamps = skyLights(n), s = d.sky, two = d.others[0];
  const drowned = !!over && eye[1] < over.level + waveAt(n, eye[0], eye[2], over.calm) && eye[1] > over.level - over.depth;
  icesOf(model, n, ices);
  const mood = skyMood(n), turned = hasMoved(h.sun, d.to), changed = !sameMood(mood, h.mood);
  if (turned) h.sun = d.to;
  if (changed) h.mood = mood;
  return {
    turned, changed,
    light: {
      sunTo: d.to, sun: d.sun, secondTo: two?.to ?? none, second: two?.sun ?? none, above: paled(d.above), below: d.below, fog: d.fog.color, glow: d.glow, hue: d.fog.hue, thick: d.fog.dense * l.haze, thins: d.fog.thins, floor, exposure: d.expose * l.bright, film: l.tone === 'film',
      wind: w.to, speed: w.speed, gusts: w.gusts, run: w.run, drowned, level: over?.level ?? 0, murk: d.under.dense, underColor: d.under.color, underFades: d.under.fades, snow: y.snow, line: y.line, wet: y.wet, pools: y.pools, seed: hash(model.seed, 'snowline'), year: y.year, drift, cloudFrom: cloud[0], cloudTakes: cloud[3],
    },
    told: {
      // (the haze is in how thick the air is told to be)
      uShade: t.shade, uShadowTint: [t.tint[0], t.tint[1], t.tint[2], tinted], uMore: [fill, l.rim, 0, 0], uGrade: [t.grade[0], t.grade[1], t.grade[2], 1], uPoster: t.poster, uExpose: d.expose, uAbove: d.above, uBelow: d.below, uLine: [t.line[0] / d.expose, t.line[1] / d.expose, t.line[2] / d.expose],
      uGround: [l.grain, l.relief, 1, 0], uShore: [...reachOf(n), 0], uWaves: waves, uWaveAgo: ago, uWaveTime: waveTime(n), uFoam: swell.foam, uSurf: swell.surf, uSteep: swell.steep, uIceAt: ices, uTint: liquid.tint, uShadeOf: liquid.shade, uTakes: liquid.takes, uDrops: dropsOf(n), uWeed: weedOf(model, n),
      uWind: [w.to[0], w.to[1], w.speed, w.gusts], uRun: w.run - Math.floor(w.run / GUST_LOOP) * GUST_LOOP, uTide: state.tide ?? 0, uFlood: state.flood ?? 0, uTo: lamps.to, uLight: lamps.light,
      uSkyRay: s.ray, uSkyMie: s.mie, uSkyLost: s.lost, uSkyNight: s.night, uSkyEdge: s.edge, uSkyMore: [s.ozone, s.gain, s.own?.low ?? 0, s.own ? 1 : 0], uSkyMost: s.most, uOwnDay: s.own?.day ?? none, uOwnEdge: s.own?.edge ?? none, uOwnDusk: s.own?.dusk ?? none, uZenith: d.zenith, uHorizon: d.horizon, uGlow: d.glow,
    },
  };
}
/** What a look asks of the finish (`flex::Look`), and the colour of its shade; colours as light. */
export interface Finishing {
  line: number;
  lineColor: P3;
  lineOwn: number;
  folds: number;
  hollows: number;
  corners: number;
  opens: number;
  bloom: number;
  smear: number;
  saturation: number;
  shadow: P3;
}
export function finishing(place: number, look: string): Finishing {
  const l = looked(of(place), look), film = l.tone === 'film';
  return { line: l.line, lineColor: lightOf(l.lineColor), lineOwn: l.lineOwn, folds: 0.5, hollows: 0.85, corners: film ? 0.16 : 0.05, opens: film ? 0.9 : 0.35, bloom: l.bloom, smear: l.smear, saturation: l.saturation, shadow: lightOf(l.shadow) };
}
/** From where on, of the metres to which plants are drawn, the woods of a tile are painted: they begin to rise there, and stand by the second. */
export function woodsFrom(): V2 {
  return [WOODS[0], WOODS[1]];
}
