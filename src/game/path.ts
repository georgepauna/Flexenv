// A way for a body from one place to another over the land as it is: by gates and fords, round trunks, rocks and walls. The raster of
// the land knows in a moment which way about it is; along that way the ground itself is gone over by points half a metre apart, each
// moved aside from what stands too near it; and what is found is pulled tight, so that a body goes straight where it can.
import { alongLine, meets, type P3, type Rect, type Solid, type V2 } from '../geom';
import { groundAt, openAt, waterAt } from '../land';
import type { Land } from '../land/types';
import { cos, len, PI, sin } from '../maths';
import { bodiesAt, bodiesFrom, CELL, CLOSE, off, offBody, STEP, topOf, type Body } from './bodies';
import { floorAt } from './footing';
import { goingOf } from './going';
import { Heap } from './heap';
import { barsOf, footOn } from './reach';
import type { Floors } from './types';
import { BRIDGE, BUILT, felt, pointAt, spotOf, stands, WADE, wildGoing } from './wild';

export interface PathOptions {
  /** How far a body reaches from its middle, metres (0.3), a metre at the most. */
  radius?: number;
  /** The steepest ground it goes up and down, metres a metre (0.84, 40 degrees). A step of 0.35 m it always takes, and floors of the game's own as steep as they were built, step by step. */
  steepest?: number;
  /** The deepest it wades, metres (0.9). Water that runs fast counts for deeper. More than that is a swimmer's: Infinity for one who swims anywhere. */
  wade?: number;
  /** What stands there of the game's own (a structure's colliders), as `collidersIn` tells the land's. Floors and steps among them stop nobody. Hand over the same list again as long as it is the same: it is sorted once. */
  solids?: readonly (Solid & { role: string })[];
  /** The game's own floors, as `floorAt` takes them. A bridge is one: without it a way ends at the gap it leaves. */
  own?: Floors;
  /** How far aside of the straight line between the two it may go, metres; left out, as far as it must. Where there is no way so near to it there is none. */
  within?: number;
}
export interface Path {
  /** Its corners, from where one stands to where one goes, or to the nearest place to that where a body can stand. */
  line: V2[];
  long: number;
}

/** Points of the ground to a metre and along the side of a square; how tall a body is taken to be; how far a point is moved to be clear, and what is kept clear beside the radius. */
const PER = 2, SIDE = CELL * PER, HEAD = 1.8, ASIDE = 0.3, SPARE = 0.04;
/** Within so many metres of the nearest solid it is looked at closely; and nobody goes so near to where the ground falls off sheer. */
const NEAR = 0.45, EDGE = 0.15;
/** A square of ground as a body of one width finds it. */
interface Square {
  /** Where one stands at each point, moved clear of what is near, and how high. */
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  slope: Float32Array;
  /** How deep water feels there, and how high it stands. */
  deep: Float32Array;
  level: Float32Array;
  /** 0 nothing is near, 1 something is, 2 no body can stand here. */
  tight: Uint8Array;
  solids: readonly Body[];
  /** The faces of pits and walls: from above there is a drop past them. */
  drops: readonly Body[];
}
/** The ground for one width of body, square by square as it is come to; and for the solids that were handed over with it. */
interface Field {
  land: Land;
  radius: number;
  squares: Map<number, Square>;
}
const FIELDS = 3, SQUARES = 2000, fields = new WeakMap<object, Field[]>(), sorted = new WeakMap<object, Map<number, Body[]>>();
const keyOf = (i: number, j: number): number => (i + 32768) * 65536 + j + 32768;
function fieldOf(land: Land, radius: number, solids: object | undefined): Field {
  const by = solids ?? land;
  let list = fields.get(by);
  if (!list) fields.set(by, (list = []));
  let f = list.find((q) => q.land === land && q.radius === radius);
  if (!f) {
    list.push((f = { land, radius, squares: new Map() }));
    if (list.length > FIELDS) list.shift();
  }
  return f;
}
/** The game's own solids by the squares they come near. */
function sortedOf(solids: NonNullable<PathOptions['solids']>): Map<number, Body[]> {
  let m = sorted.get(solids);
  if (m) return m;
  sorted.set(solids, (m = new Map()));
  for (const c of solids) if (c.role !== 'floor' && c.role !== 'step') for (const b of bodiesFrom(c)) {
    const [x0, z0, x1, z1]: Rect = b.box;
    for (let i = Math.floor((x0 - CLOSE) / CELL); i <= Math.floor((x1 + CLOSE) / CELL); i++) for (let j = Math.floor((z0 - CLOSE) / CELL); j <= Math.floor((z1 + CLOSE) / CELL); j++) {
      const k = keyOf(i, j), l = m.get(k);
      l ? l.push(b) : m.set(k, [b]);
    }
  }
  return m;
}
/** How far the nearest is of what stands in the way of a body whose feet are at `y`; `off` is left as it is for that one. */
function clearOf(solids: readonly Body[], x: number, z: number, y: number, by: number, step = STEP - SURE, head = y + HEAD): number {
  let best = Infinity, ox = 0, oz = 0;
  for (const b of solids) {
    if (x < b.box[0] - by || x > b.box[2] + by || z < b.box[1] - by || z > b.box[3] + by || b.foot >= head || topOf(b, x, z) <= y + step) continue;
    if (offBody(b, x, z) < best) (best = off.far), (ox = off.x), (oz = off.z);
  }
  (off.far = best), (off.x = ox), (off.z = oz);
  return best;
}
/** Moves a place out of what is nearer to it than `need`, and gives how far off the nearest still is; `spot` has where that is. */
const spot = { x: 0, z: 0, y: 0 };
function aside(solids: readonly Body[], x: number, z: number, y: number, need: number, floor: (x: number, z: number) => number): number {
  let far = clearOf(solids, x, z, y, need + NEAR);
  for (let pass = 0; far < need && pass < 4; pass++) {
    (x += off.x * (need - far + 0.005)), (z += off.z * (need - far + 0.005)), (y = floor(x, z));
    far = clearOf(solids, x, z, y, need + NEAR);
  }
  (spot.x = x), (spot.z = z), (spot.y = y);
  return far;
}
const rows = new Float64Array((SIDE + 2) * (SIDE + 2));
function survey({ land, radius }: Field, i: number, j: number, more: readonly Body[] | undefined): Square {
  const n = SIDE * SIDE, s: Square = { x: new Float32Array(n), z: new Float32Array(n), y: new Float32Array(n), slope: new Float32Array(n), deep: new Float32Array(n), level: new Float32Array(n), tight: new Uint8Array(n), solids: bodiesAt(land, (i + 0.5) * CELL, (j + 0.5) * CELL), drops: [] };
  s.drops = s.solids.filter((b) => b.solid.role === 'wall' && b.top - b.foot > STEP);
  if (more) s.solids = [...s.solids, ...more];
  const at = (a: number, of: number): number => of * CELL + (a + 0.5) / PER, g = goingOf(land), wet = g.shore[pointAt(g, (i + 0.5) * CELL, (j + 0.5) * CELL)] < CELL + g.cell * 2, need = radius + SPARE, W = SIDE + 2;
  for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) rows[b * W + a] = groundAt(land, at(a - 1, i), at(b - 1, j));
  // (down into a pit it goes by its edge, which is looked at by itself: it makes no slope of the ground beside a stair that comes up out of it)
  const pits = land.laid.some((l) => l.work.kind === 'pit' && meets(l.box, [i * CELL - 1, j * CELL - 1, (i + 1) * CELL + 1, (j + 1) * CELL + 1])), step = (q: number, h: number, a: number, b: number): number => (pits && openAt(land, at(a, i), at(b, j)) ? 0 : Math.abs(rows[q] - h) * PER);
  for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) {
    const k = b * SIDE + a, q = (b + 1) * W + a + 1, h = rows[q], open = pits && openAt(land, at(a, i), at(b, j)), dx = open ? 0 : Math.min(step(q - 1, h, a - 1, b), step(q + 1, h, a + 1, b)), dz = open ? 0 : Math.min(step(q - W, h, a, b - 1), step(q + W, h, a, b + 1)), x0 = at(a, i), z0 = at(b, j);
    let x = x0, z = z0, y = s.solids.length ? floorAt(land, x, z, h) : h;
    // (how steep it is by the gentler of two sides, so that the foot and the brow of a ledge are the level ground they are)
    s.slope[k] = Math.sqrt(dx * dx + dz * dz);
    if (s.solids.length) {
      if (clearOf(s.solids, x, z, h, need + NEAR, 0) < need + NEAR) {
        const far = aside(s.solids, x, z, y, need, (u, v) => floorAt(land, u, v, groundAt(land, u, v)));
        ({ x, z, y } = spot), (s.tight[k] = far < need || len(x - x0, z - z0) > ASIDE ? 2 : 1);
      } else if (s.drops.some((b) => offBody(b, x, z) < NEAR)) s.tight[k] = 1;
    }
    // (on the low side of a slope the floor of a pit stands over the ground beside it, with no face to it)
    if (pits && !s.tight[k]) s.tight[k] = 1;
    if (wet) {
      const w = waterAt(land, x, z);
      if (w) (s.level[k] = w.level), (s.deep[k] = felt(Math.max(0, w.level - y), len(w.flow[0], w.flow[1])));
    }
    (s.x[k] = x), (s.z[k] = z), (s.y[k] = y);
  }
  return s;
}

/** The heights over the last half metre and more of a line that is gone over, and how far they may rise in it. */
const past = new Float64Array(8), LEAP = 0.5;
/** One question: what may be gone over by whom. */
class Walk {
  readonly land: Land;
  readonly radius: number;
  readonly steepest: number;
  readonly wade: number;
  readonly own: Floors | undefined;
  /** It goes on the water where it cannot stand, whatever the bed is like. */
  readonly swims: boolean;
  private readonly field: Field;
  private readonly solids: Map<number, Body[]> | undefined;
  /** The square that was asked for last. */
  private lastKey = -1;
  private last: Square | null = null;
  /** What the last question about a place found: how high one stands there and how deep in water, and whether something is near or it is steep, and whether that is a floor of the game's own. */
  y = 0;
  deep = 0;
  close = false;
  laid = false;
  /** The straight way, if it is to go no farther aside of that than so much. */
  straight: V2[] | null = null;
  most = Infinity;
  goal: V2 = [Infinity, 0];
  constructor(land: Land, o: PathOptions) {
    (this.land = land), (this.radius = Math.min(1, o.radius ?? 0.3)), (this.steepest = o.steepest ?? 0.84), (this.wade = o.wade ?? WADE), (this.own = o.own), (this.swims = this.wade > WADE);
    (this.field = fieldOf(land, this.radius, o.solids)), (this.solids = o.solids && sortedOf(o.solids));
  }
  square(i: number, j: number): Square {
    const { squares } = this.field, k = keyOf(i, j);
    if (k === this.lastKey) return this.last!;
    let s = squares.get(k);
    if (s) return (this.lastKey = k), (this.last = s);
    if (squares.size >= SQUARES) squares.delete(squares.keys().next().value!);
    squares.set(k, (s = survey(this.field, i, j, this.solids?.get(k))));
    return s;
  }
  /** The floors of the game's own that one could come to at a place from height `y` in half a metre, a stair being steeper than a step; null for the ground. */
  floors(x: number, z: number, y: number): (number | null)[] {
    const a = this.own?.(x, z, y)?.y ?? null, b = this.own?.(x, z, y + LEAP)?.y ?? null;
    return a === b ? [a] : [a, b];
  }
  /** Where one stands at the points of a square: on the ground, or on what floors the game has over it at about `y`. */
  places(i: number, j: number, y: number | null): Pick<Square, 'x' | 'z'> {
    const s = this.square(i, j), { own } = this;
    if (!own || y === null || !s.solids.length) return { x: s.x, z: s.z };
    const x = Float32Array.from(s.x), z = Float32Array.from(s.z);
    for (let k = 0; k < x.length; k++) {
      const u = i * CELL + ((k % SIDE) + 0.5) / PER, v = j * CELL + (((k / SIDE) | 0) + 0.5) / PER, f = own(u, v, y);
      // (by what is in the way of whoever comes up to it: on a stair from the tread below)
      if (f && Math.abs(f.y - s.y[k]) > STEP) aside(s.solids, u, v, f.y - 0.2, this.radius + SPARE, (a, b) => (own(a, b, y)?.y ?? f.y) - 0.2), (x[k] = spot.x), (z[k] = spot.z);
    }
    return { x, z };
  }
  /** Whether a place is as near to the straight way as was asked, or no more than `more` farther. */
  within(x: number, z: number, more = 0): boolean {
    return !this.straight || alongLine(this.straight, x, z).far <= this.most + more;
  }
  /** Whether nothing is nearer to a place than the body is wide. */
  private free(s: Square, x: number, z: number, y: number, head?: number): boolean {
    return clearOf(s.solids, x, z, y, this.radius, undefined, head) >= this.radius - HAIR;
  }
  /** Whether the body can stand at a place it comes to with its feet at `from`: before it is up on the low side of a rock, the high side may hold it off. */
  at(x: number, z: number, from: number): boolean {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), s = this.square(i, j), k = Math.min(SIDE - 1, Math.floor((z - j * CELL) * PER)) * SIDE + Math.min(SIDE - 1, Math.floor((x - i * CELL) * PER)), f = this.own?.(x, z, from);
    // (its head is where the higher of two treads has it, and a tread over that, for who turns a little sooner: or it meets the wall over the opening of a cellar. Nor does it go where a stair comes down on its head: its next step might be up on that)
    if (f) return (this.laid = true), (this.y = f.y), (this.deep = 0), (this.close = true), this.free(s, x, z, Math.min(from, f.y), Math.max(from, f.y) + HEAD + (Math.abs(from - f.y) > HAIR ? 0.2 : 0)) && !((this.own!(x, z, f.y + HEAD - STEP * 2)?.y ?? -Infinity) > f.y + STEP);
    this.laid = false;
    const h = groundAt(this.land, x, z);
    (this.y = s.tight[k] ? floorAt(this.land, x, z, h) : h), (this.deep = s.deep[k]), (this.close = s.tight[k] > 0 || s.slope[k] > this.steepest * 0.6);
    const floats = this.swims && this.deep > STEP;
    if (floats) this.y = Math.max(this.y, s.level[k] - STEP);
    return (floats || s.slope[k] <= this.steepest * ASLANT) && s.deep[k] <= this.wade && Math.abs(x) <= this.land.model.size[0] / 2 && Math.abs(z) <= this.land.model.size[1] / 2 && (!s.tight[k] || (this.free(s, x, z, Math.min(from, this.y)) && !this.brink(s, x, z)));
  }
  /** Whether it stands so near to a drop that to one side of it there is none of the ground it stands on. */
  private brink(s: Square, x: number, z: number): boolean {
    const y = this.y;
    return s.drops.some((b) => topOf(b, x, z) <= y + STEP && offBody(b, x, z) < EDGE) && AROUND.some(([a, b]) => floorAt(this.land, x + a * EDGE, z + b * EDGE, y, undefined, this.own) < y - STEP);
  }
  /** How high somebody has come who goes a hand's breadth to each side of a line. */
  private readonly lanes = [0, 0];
  /** Whether he meets a floor there that is too high to step onto, or goes under a stair that the body is on: nobody walks to the centimetre, but for where it is to go. */
  private missed(x: number, z: number, h: number, u: number, v: number): boolean {
    const { own, y, goal, lanes } = this;
    if (len(x - goal[0], z - goal[1]) < 0.3) return false;
    for (let k = 0; k < 2; k++) {
      const px = x + u * SIDES[k], pz = z + v * SIDES[k], top = own!(px, pz, y)?.y;
      // (off the side of a stair he is down on the floor beside it, and of no more account until he is on it again)
      const from = lanes[k] >= h - STEP ? lanes[k] : (top ?? y), a = from === y || (top === undefined && !this.laid) ? top : own!(px, pz, from)?.y, now = a ?? (this.laid ? from : y);
      if (now > from + STEP || (top !== undefined && top <= y + STEP && top > now + STEP)) return true;
      // (nor so near to an open edge that he falls off)
      if (this.laid && lanes[k] >= h - STEP && (a ?? groundAt(this.land, px, pz)) < y - STEP) return true;
      lanes[k] = now;
    }
    return false;
  }
  /** Whether it can go straight from one place to another, with its feet at `y` to begin with, and in no more than ankle-deep water unless it is to wade. */
  clear(ax: number, az: number, y: number, bx: number, bz: number, wades: boolean): boolean {
    const l = len(bx - ax, bz - az), n = Math.max(1, Math.ceil(l * 4)), rise = Math.max((this.steepest * ROUGH * 2 * l) / n, STEP);
    let one = y, two = y, close = true, stairs = 0;
    const u = ((az - bz) / (l || 1)) * 0.1, v = ((bx - ax) / (l || 1)) * 0.1;
    past.fill(y);
    if (this.own) for (let k = 0; k < 2; k++) { const f = this.own(ax + u * SIDES[k], az + v * SIDES[k], y)?.y ?? y; this.lanes[k] = f > y + STEP ? y : f; }
    for (let i = 1; i <= n; i++) {
      let h = one + stairs;
      // (where something is near, a stone that slopes may come to be more than a step high between two places that are looked at)
      for (let q = close ? 1 : 3; q <= 3; q++) {
        const t = (i - 1 + q / 3) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!this.at(x, z, h) || Math.abs(this.y - h) > STEP || (!wades && this.deep > ANKLE)) return false;
        if (!close && this.close) {
          (close = true), (q = 0);
          continue;
        }
        const m = i * 3 + q, was = past[(m + 2) % 8];
        // (what the game itself has laid goes up as steep as it was built, step by step)
        for (let e = close ? 0 : 2; this.own && l && e >= 0; e--) if (this.missed(x - ((bx - ax) * e) / n / 3, z - ((bz - az) * e) / n / 3, h, u, v)) return false;
        if (this.laid) stairs += this.y - h;
        (h = past[m % 8] = this.y), !close && (past[(m - 1) % 8] = past[(m - 2) % 8] = one + stairs);
        // (whoever walks looks half a metre on, from wherever he is: there it may be the floor under a stair that he sees)
        if (h - was > Math.max(rise, LEAP) && !(this.laid && floorAt(this.land, x, z, was, undefined, this.own) - was <= LEAP + 0.08)) return false;
      }
      if (Math.abs(h - stairs - two) > rise) return false;
      (two = one), (one = h - stairs), (close = this.close);
    }
    return Math.abs(one - y) <= Math.max(this.steepest * ROUGH * l, STEP);
  }
  /** Whether a body that something is too near to, or that stands up on something, gets out of there to a place: as `keepOut` lets it, no nearer to anything than it is. */
  leaves(ax: number, az: number, y: number, bx: number, bz: number): boolean {
    const n = Math.ceil(len(bx - ax, bz - az) * 10), low = y;
    let free = -Infinity;
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, h = floorAt(this.land, x, z, y, undefined, this.own), far = Math.min(this.radius, clearOf(this.square(Math.floor(x / CELL), Math.floor(z / CELL)).solids, x, z, y, this.radius));
      if (h - y > STEP || h - low > LEAP || far < free - HAIR) return false;
      // (off the edge of what it stood on it is beside that)
      (free = h < y - SURE ? -Infinity : far), (y = h);
    }
    return true;
  }
}
/** A body that was stopped by something stands as near to it as it is wide, by rounding a hair nearer. */
const HAIR = 0.01;
const SIDES: readonly number[] = [-1, 1];
const AROUND: V2[] = [[1, 0], [0, 1], [-1, 0], [0, -1], [0.71, 0.71], [-0.71, 0.71], [-0.71, -0.71], [0.71, -0.71]];
const ANKLE = 0.15;
/** Ground no steeper than one climbs over a few metres is so much steeper in places over half a one, and more so across the way one goes. */
const ROUGH = 1.05, ASLANT = 1.5;
/** What is just a step high is a step from one side and not from the other: only so much less is counted on. */
const SURE = 0.03;
/** How much rather a way is gone on with than another begun: what that leaves crooked is pulled tight. */
const EAGER = 1.15;

/** The way about over the raster, as `reach` goes, or null; `shut` are points that turned out to let nobody through. */
function about(walk: Walk, from: V2, to: V2, starts: readonly number[], ends: ReadonlySet<number>, shut: ReadonlySet<number>): V2[] | null {
  const { land, wade, own } = walk, g = goingOf(land), wild = wildGoing(land), bars = barsOf(land, g), { nx, nz, cell, high, built } = g, N = nx * nz, cost = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = new Heap(), rise = Math.max(walk.steepest, STEP / cell), left = (k: number): number => len(g.x0 + (k % nx) * cell - to[0], g.z0 + ((k / nx) | 0) * cell - to[1]);
  // (over a cellar goes a floor, and down into it a stair: there it is for the ground itself to say, close by)
  const holes = new Uint8Array(own ? N : 0), over = (k: number): boolean => built[k] === BUILT && own !== undefined && (holes[k] ||= openAt(land, ...spotOf(g, k)) && own(...spotOf(g, k), Infinity) ? 2 : 1) === 2;
  // (a bridge that is only taken to stand is none, unless the game has one there)
  const deep = (k: number, y: number): number => (built[k] !== BRIDGE && g.deep[k] <= wade) || own?.(...spotOf(g, k), y) ? 0 : built[k] === BRIDGE ? wild.deep[k] : g.deep[k];
  for (const k of starts) (cost[k] = len(...((p) => [p[0] - from[0], p[1] - from[1]] as V2)(spotOf(g, k)))), heap.push(cost[k] + left(k), k);
  while (heap.size) {
    const k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    if (ends.has(k)) {
      const line: V2[] = [];
      for (let q = k; q >= 0; q = came[q]) line.push(spotOf(g, q));
      return line.reverse();
    }
    const i = k % nx, j = (k - i) / nx;
    for (let b = j > 0 ? -1 : 0; b <= (j < nz - 1 ? 1 : 0); b++) for (let a = i > 0 ? -1 : 0; a <= (i < nx - 1 ? 1 : 0); a++) {
      const q = k + b * nx + a, d = a && b ? cell * 1.4142 : cell;
      if (done[q] || shut.has(q)) continue;
      const cellar = over(q) || over(k), up = cellar ? 0 : Math.abs(high[q] - high[k]);
      if (up > rise * d || (!cellar && (b === 0 ? bars[a > 0 ? k : q] & 1 : a === 0 ? bars[b > 0 ? k : q] & 2 : a === b ? bars[a > 0 ? k : q] & 4 : bars[b > 0 ? k - 1 : k - nx] & 8))) continue;
      const wet = deep(q, high[k]), steep = stands(g, q);
      // (what is nearly too steep over two metres is too steep in places over half a metre: rather by gentler ground)
      const all = cost[k] + d * (1 + (0.6 * up) / d + (wet > ANKLE ? 1.5 : 0) + 6 * Math.max(0, Math.max(steep, up / d) / walk.steepest - 0.7));
      if (wet > wade || all >= cost[q] - 1e-3 || steep > walk.steepest || !walk.within(...spotOf(g, q), cell)) continue;
      (cost[q] = all), (came[q] = k), heap.push(all + left(q) * EAGER, q);
    }
  }
  return null;
}

/** What is known of the points of a square while one way is looked for. */
interface Visit {
  s: Square;
  i: number;
  j: number;
  /** Where one stands at each point: of the square, unless it is a floor of the game's own over that. */
  x: Float32Array;
  z: Float32Array;
  cost: Float32Array;
  y: Float32Array;
  came: Int32Array;
  /** Which stretch of the way about each is by, and how far on that still goes from there: -1 not asked yet, Infinity too far from it. */
  by: Uint16Array;
  left: Float32Array;
  done: Uint8Array;
}
interface Stand {
  x: number;
  z: number;
  y: number;
  wet: boolean;
}
/** What of the game's own floors is so much higher than another is gone over by itself, metres: no two treads of a stair are one, nor what is under them. */
const STOREY = 0.3, GROUND: readonly null[] = [null];
/** From the first of a row of places to the last over the ground itself, no farther than `wide` from the row. Of a house every storey is gone over by itself. */
function over(walk: Walk, way: readonly Stand[], wide: number): Stand[] | null {
  const a = way[0], b = way[way.length - 1], visits: Visit[] = [], byKey = new Map<number, number>(), heap = new Heap(), rest = new Float32Array(way.length), n = SIDE * SIDE;
  for (let i = way.length - 2; i >= 0; i--) rest[i] = rest[i + 1] + len(way[i + 1].x - way[i].x, way[i + 1].z - way[i].z);
  const visit = (i: number, j: number, y: number | null): number => {
    const key = (y === null ? 0 : Math.round(y / STOREY) * 2 + 1) * 4294967296 + keyOf(i, j);
    let v = byKey.get(key);
    if (v === undefined) byKey.set(key, (v = visits.push({ s: walk.square(i, j), i, j, ...walk.places(i, j, y), cost: new Float32Array(n).fill(Infinity), y: new Float32Array(n), came: new Int32Array(n).fill(-1), by: new Uint16Array(n), left: new Float32Array(n).fill(-1), done: new Uint8Array(n) }) - 1));
    return v;
  };
  /** Finds by which stretch of it a point is, one of those next to `by`. */
  const beside = (v: Visit, k: number, by: number): void => {
    const x = v.x[k], z = v.z[k];
    let at = by, far = Infinity, left = 0;
    for (let i = Math.max(0, by - 3); i <= Math.min(way.length - 2, by + 4); i++) {
      const { x: px, z: pz } = way[i], ex = way[i + 1].x - px, ez = way[i + 1].z - pz, t = Math.max(0, Math.min(1, ((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez || 1))), d = (px + ex * t - x) * (px + ex * t - x) + (pz + ez * t - z) * (pz + ez * t - z);
      if (d < far) (far = d), (at = i), (left = rest[i + 1] + (rest[i] - rest[i + 1]) * (1 - t));
    }
    (v.by[k] = at), (v.left[k] = far <= wide * wide && walk.within(x, z) ? left : Infinity);
  };
  const put = (v: number, k: number, cost: number, y: number, came: number): void => {
    const q = visits[v];
    (q.cost[k] = cost), (q.y[k] = y), (q.came[k] = came), heap.push(cost + q.left[k] * EAGER, v * n + k);
  };
  /** Whether the floor it has just come to is the one it was looked for on, or the next tread of it: a point that was moved off a wall may lie on that. */
  const there = (floor: number | null): boolean => (floor === null ? !walk.laid : walk.laid && Math.abs(walk.y - floor) < STEP);
  // (from every point about where it stands that it can go straight to)
  for (let e = -2; e <= 2; e++) for (let d = -2; d <= 2; d++) {
    const x = a.x + d / PER, z = a.z + e / PER, i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = Math.min(SIDE - 1, Math.floor((z - j * CELL) * PER)) * SIDE + Math.min(SIDE - 1, Math.floor((x - i * CELL) * PER));
    for (const floor of walk.floors(x, z, a.y)) {
      const v = visit(i, j, floor), t = visits[v];
      if ((t.s.tight[k] < 2 || walk.own) && walk.clear(a.x, a.z, a.y, t.x[k], t.z[k], true) && there(floor)) beside(t, k, 0), put(v, k, len(t.x[k] - a.x, t.z[k] - a.z), walk.y, -1);
    }
  }
  while (heap.size) {
    const m = heap.pop(), v = (m / n) | 0, k = m % n, { s, i, j, cost, y: ys, by, done, x: xs, z: zs } = visits[v], c = k % SIDE, r = (k - c) / SIDE, x = xs[k], z = zs[k], y = ys[k];
    if (done[k]) continue;
    done[k] = 1;
    if (len(x - b.x, z - b.z) < 1.2 && walk.clear(x, z, y, b.x, b.z, true) && Math.abs(walk.y - b.y) < STEP) {
      const out: Stand[] = [b];
      for (let q = m; q >= 0; ) {
        const { s: t, x: px, z: pz, y: h, came } = visits[(q / n) | 0], e = q % n;
        out.push({ x: px[e], z: pz[e], y: h[e], wet: t.deep[e] > ANKLE }), (q = came[e]);
      }
      return [...out, a].reverse();
    }
    for (let e = -1; e <= 1; e++) for (let d = -1; d <= 1; d++) {
      if (!d && !e) continue;
      const p = c + d, o = r + e, q = (o & (SIDE - 1)) * SIDE + (p & (SIDE - 1)), ni = i + (p < 0 ? -1 : p >= SIDE ? 1 : 0), nj = j + (o < 0 ? -1 : o >= SIDE ? 1 : 0);
      for (const floor of walk.own ? walk.floors(ni * CELL + ((q % SIDE) + 0.5) / PER, nj * CELL + (((q / SIDE) | 0) + 0.5) / PER, y) : GROUND) {
        const w = visit(ni, nj, floor), t = visits[w], { s: u } = t;
        if (t.done[q] || t.left[q] === Infinity) continue;
        if (t.left[q] < 0) {
          beside(t, q, by[k]);
          if (t.left[q] === Infinity) continue;
        }
        const tx = t.x[q], tz = t.z[q], l = len(tx - x, tz - z), all = cost[k] + l * (1 + 0.6 * Math.min(1, u.slope[q]) + (u.deep[q] > ANKLE ? 1.5 : 0));
        if (all >= t.cost[q] - 1e-3) continue;
        let h = u.y[q];
        // (between two of these points it may be steeper than from one to the other)
        if (walk.own || walk.swims || u.tight[q] || s.tight[k] || u.slope[q] > walk.steepest * 0.8 || Math.abs(h - y) > walk.steepest * 0.8 * l) {
          if (!walk.clear(x, z, y, tx, tz, true) || !there(floor)) continue;
          h = walk.y;
        } else if (u.deep[q] > walk.wade || Math.abs(tx) > walk.land.model.size[0] / 2 || Math.abs(tz) > walk.land.model.size[1] / 2) continue;
        put(w, q, all, h, m);
      }
    }
  }
  return null;
}
/** The last of a row of places that can be gone to straight from one of them, or that one itself: twice as far on each time, then by halves. */
function ahead(walk: Walk, row: readonly Stand[], i: number): number {
  const p = row[i], sees = (j: number): boolean => {
    let wades = false;
    for (let k = i; k <= j && !wades; k++) wades = row[k].wet;
    return walk.clear(p.x, p.z, p.y, row[j].x, row[j].z, wades) && Math.abs(walk.y - row[j].y) < STEP;
  };
  let good = i, bad = row.length;
  for (let by = 1; good + 1 < bad; by *= 2) {
    const j = Math.min(bad - 1, i + by);
    if (j <= good) break;
    if (sees(j)) good = j;
    // (what stands at the very next may be gone by to the one after)
    else if (good > i || by > 2) bad = j;
  }
  if (good === i) return i;
  while (bad - good > 1) {
    const j = (good + bad) >> 1;
    sees(j) ? (good = j) : (bad = j);
  }
  return good;
}
/** Goes along a way as straight as it can, over the ground itself where something is in the way; or tells at which of its places nobody gets on. */
function along(walk: Walk, row: readonly Stand[]): Stand[] | number {
  const out = [row[0]];
  for (let i = 0; i < row.length - 1; ) {
    let j = ahead(walk, row, i);
    if (j > i) out.push(row[j]);
    else {
      let found: Stand[] | null = null;
      for (const [far, wide] of LOOKS) {
        for (j = i + 1; j < row.length - 1 && len(row[j].x - row[i].x, row[j].z - row[i].z) < far; ) j++;
        if ((found = over(walk, row.slice(i, j + 1), wide))) break;
      }
      if (!found) return i;
      out.push(...found.slice(1));
    }
    i = j;
  }
  return out;
}
/** Takes out of a way what it does not need, and goes across its corners. */
function tight(walk: Walk, row: readonly Stand[]): Stand[] {
  const few: Stand[] = [], out: Stand[] = [row[0]];
  for (let i = 0; ; i = Math.max(i + 1, ahead(walk, row, i))) {
    few.push(row[i]);
    if (i === row.length - 1) break;
  }
  for (let i = 1; i < few.length; i++) {
    const p = few[i], a = out[out.length - 1], b = few[i + 1];
    if (b) {
      const la = len(a.x - p.x, a.z - p.z), lb = len(b.x - p.x, b.z - p.z), to = (q: Stand, t: number): Stand | null => {
        const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
        // (it goes there: evenly from corner to corner is lower than the treads of a stair, and under those there may be a floor as well)
        return walk.clear(p.x, p.z, p.y, x, z, true) ? { x, z, y: walk.y, wet: walk.deep > ANKLE } : null;
      };
      let d = Math.min(la, lb), cut: Stand[] | null = null;
      for (; d > 0.5 && !cut; d /= 2) {
        const q = to(a, d / la), r = to(b, d / lb);
        if (!q || !r) continue;
        if (2 * d - len(r.x - q.x, r.z - q.z) < 0.05) break;
        if (walk.clear(q.x, q.z, q.y, r.x, r.z, q.wet && r.wet) && Math.abs(walk.y - r.y) < STEP) cut = [q, r];
      }
      if (cut) {
        out.push(...cut);
        continue;
      }
    }
    out.push(p);
  }
  return out;
}

/** Where something is in the way: to a place how far on it is looked for how one gets by, and how far aside, metres: a trunk, a hedge, a house or a crag. And how often another way about is tried. */
const LOOKS = [[4, 6], [14, 10], [36, 24]], TRIES = 7;
/** Thirty-two ways round. */
const FINE: V2[] = Array.from({ length: 32 }, (_, i): V2 => [cos((i * PI) / 16), sin((i * PI) / 16)]);
/** Sixteen ways round, near enough. */
const WAYS: V2[] = [...AROUND, [0.92, 0.38], [0.38, 0.92], [-0.38, 0.92], [-0.92, 0.38], [-0.92, -0.38], [-0.38, -0.92], [0.38, -0.92], [0.92, -0.38]];
/**
 * How a body goes from one place to another over the land as it is, or null where it cannot: round trunks, rocks, hedges and walls, through gates, over what is no higher than a step,
 * in no deeper water than it wades and up nothing steeper than it climbs. `routeFor` finds the way somebody would have made. A place told as `[x, y, z]` is the floor a body stands on that comes down there from height
 * `y`; one told as `[x, z]` is the ground or the floor on it, and only where nobody could stand on that the topmost floor there is, as of a bridge. Its first question about a stretch of country strews it.
 */
export function pathFor(land: Land, from: V2 | P3, to: V2 | P3, o: PathOptions = {}): Path | null {
  const plan = (p: V2 | P3): V2 => [p[0], p.length === 3 ? p[2] : p[1]], [start, goal] = [plan(from), plan(to)];
  if ([start, goal].some(([x, z]) => Math.abs(x) > land.model.size[0] / 2 || Math.abs(z) > land.model.size[1] / 2)) return null;
  const walk = new Walk(land, o), here = (x: number, z: number): Stand => ({ x, z, y: walk.y, wet: walk.deep > ANKLE });
  walk.goal = goal;
  /** Whether there is a step from a place, or to it: from a pocket between stones or on a slope there may be none. */
  const steps = ({ x, z, y }: Stand, out: boolean, ways: readonly V2[] = AROUND): boolean => ways.some(([a, b]) => (out ? walk.clear(x, z, y, x + a * 0.7, z + b * 0.7, true) : walk.at(x + a * 0.7, z + b * 0.7, y) && walk.clear(x + a * 0.7, z + b * 0.7, walk.y, x, z, true)));
  /** The nearest place to one where the body can stand with its feet on what is there, a metre and a half off at the most; on a stone that it might not get up on only if there is no other. */
  const stand = (p: V2 | P3, out: boolean): Stand | null => {
    const [x, z] = plan(p), y = p.length === 3 ? p[1] : null, foot = (u: number, v: number): number => (y === null ? groundAt(land, u, v) : walk.own?.(u, v, y) ? y : Math.max(y, groundAt(land, u, v)));
    let first: Stand | null = null;
    if (walk.at(x, z, foot(x, z)) || (y === null && walk.own?.(x, z, Infinity) && !walk.own(x, z, foot(x, z)) && walk.at(x, z, Infinity))) {
      first = here(x, z);
      // (in a passage hardly wider than the body there is one or two of them)
      if (steps(first, out) || steps(first, out, FINE)) return first;
    }
    const floor = floorAt(land, x, z, foot(x, z), undefined, walk.own);
    for (const top of out ? [false] : [false, true]) for (let r = 0.25; r <= (out ? 3 : 1.5); r += 0.25) for (const [a, b] of WAYS) {
      const u = x + r * a, v = z + r * b;
      if (!walk.at(u, v, top ? Infinity : foot(u, v)) || Math.abs(walk.y - floor) >= HEAD) continue;
      const s = here(u, v);
      if (out && !walk.leaves(x, z, floor, u, v)) continue;
      if (steps(s, out)) return s;
      first ??= s;
    }
    return first;
  }, a = stand(from, true), b = stand(to, false);
  if (!a || !b) return null;
  walk.goal = [b.x, b.z];
  if (o.within !== undefined) (walk.straight = [[a.x, a.z], [b.x, b.z]]), (walk.most = o.within);
  const told = (row: readonly Stand[]): Path => {
    const line = row.filter((p, i) => !i || p.x !== row[i - 1].x || p.z !== row[i - 1].z).map((p): V2 => [p.x, p.z]);
    if (line[0][0] !== start[0] || line[0][1] !== start[1]) line.unshift(start);
    return { line, long: line.reduce((s, p, i) => (i ? s + len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0) };
  };
  if (ahead(walk, [a, b], 0)) return told([a, b]);
  const g = goingOf(land), shut = new Set<number>(), round = (p: Stand, out: boolean): number[] => {
    // (those points of the raster it can go straight to: the nearest of all may lie over the hedge)
    const k = pointAt(g, p.x, p.z), list: number[] = [];
    for (let e = -2; e <= 2; e++) for (let d = -2; d <= 2; d++) {
      const i = (k % g.nx) + d, j = ((k / g.nx) | 0) + e, q = j * g.nx + i;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
      const [x, z] = spotOf(g, q);
      if (out ? walk.clear(p.x, p.z, p.y, x, z, true) : walk.at(x, z, p.y) && walk.clear(x, z, walk.y, p.x, p.z, true)) list.push(q);
    }
    return list.length ? list : [footOn(g, p.x, p.z, walk.wade)];
  }, starts = round(a, true), ends = new Set(round(b, false));
  for (let t = 0; t < TRIES; t++) {
    const way = about(walk, [a.x, a.z], [b.x, b.z], starts, ends, shut);
    if (!way) return null;
    // (a point of the raster where nobody can stand is gone by)
    const row = [a];
    for (const [x, z] of way) {
      const { y } = row[row.length - 1];
      if (walk.within(x, z) && (walk.at(x, z, walk.own?.(x, z, y) ? y : groundAt(land, x, z)) || (walk.own && walk.at(x, z, Infinity)))) row.push(here(x, z));
    }
    row.push(b);
    const found = along(walk, row);
    if (typeof found !== 'number') return told(tight(walk, found));
    // (there the raster was wrong: a ledge, or rocks side by side)
    const held = way.findIndex(([x, z]) => x === row[found].x && z === row[found].z);
    // (and each time more about it, or it is tried a pace aside until there are no more tries)
    for (let i = held + 1; i < Math.min(way.length, held + 4); i++) for (let e = -t; e <= t; e++) for (let d = -t; d <= t; d++) {
      const k = pointAt(g, way[i][0] + d * g.cell, way[i][1] + e * g.cell);
      if (!ends.has(k)) shut.add(k);
    }
  }
  return null;
}
