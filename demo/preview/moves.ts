// Three ways to go about a place: on foot, by the library's own ground, water and solids; through the air; and round a point
// as one turns a model on a table. Each says where the eye is; going from one to another is a glide.
import { floorAt, footing, groundAt, keepOut, normalAt, STEP, waterAt, waveOver, type Footing, type Land, type Now, type P3 } from '../../src';
import type { Wants } from './input';

/** What a body goes about in: the land and the moment, and what a game has put there itself (a bridge) as another floor over the land's. */
export interface About {
  land: Land;
  now: Now;
  /** The height of a floor of the game's own under a foot at `from`, if there is one. */
  deck?: (x: number, z: number, from: number) => number | null;
}
/** Metres: how tall and how wide a walker is, and how high its eyes are. */
export const TALL = 1.8, WIDE = 0.3, EYES = 1.66;
const WALK = 2.4, RUN = 7.5, SWIM = 1.5, /** Rise to a metre past which a slope is slid down, and past which it cannot be gone up. */ SLIPS = 1.05, WALL = 1.25, /** The highest a pair of arms gets one up. */ CLIMB = 2.7;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v)), ease = (t: number): number => t * t * (3 - 2 * t), toward = (a: number, b: number, k: number): number => a + (b - a) * (1 - Math.exp(-k));

export class Walker {
  /** Where its feet are. */
  at: P3 = [0, 0, 0];
  speed: P3 = [0, 0, 0];
  on = true;
  swims = false;
  foot: Footing | null = null;
  private climbs: { from: P3; to: P3; t: number } | null = null;
  private gone = 0;

  floor(a: About, x: number, z: number, from: number): number {
    const y = floorAt(a.land, x, z, from, a.now), deck = a.deck?.(x, z, from) ?? null;
    return deck !== null && (deck > y || y > from + STEP) ? deck : y;
  }
  /** What it stands on: planks of the game's own go before the bank under them. */
  private footing(a: About): Footing {
    const [x, y, z] = this.at, f = footing(a.land, x, z, y, a.now), deck = a.deck?.(x, z, y) ?? -Infinity;
    return deck > f.y ? { y: deck, on: 'deck', surface: 'deadwood', sinks: 0, grip: 0.9, pace: 1, sound: 'wood' } : f;
  }
  /** Puts it on whatever there is at a place, or in the water; `up` metres over that at the most, to fall from. */
  put(a: About, x: number, z: number, up = 0): void {
    const w = waterAt(a.land, x, z, a.now), floor = this.floor(a, x, z, Infinity), deep = w && w.ice < 0.1 ? w.level - floor : 0;
    this.at = [x, deep > 1 ? w!.level - 1.45 : floor + up, z], (this.speed = [0, 0, 0]), (this.on = up < 0.05 && deep <= 1), (this.climbs = null);
  }
  /** `way` is where the eye looks, radians from north, clockwise, and up. */
  step(a: About, dt: number, w: Wants, way: number, tilt: number): void {
    if (this.climbs) return this.climb(dt);
    const { land, now } = a, s = Math.sin(way), c = Math.cos(way), l = Math.max(1, Math.hypot(w.ahead, w.side)), wx = (s * w.ahead + c * w.side) / l, wz = (-c * w.ahead + s * w.side) / l;
    this.foot = this.on || this.swims ? this.footing(a) : this.foot;
    if (w.jump && !this.swims && this.reaches(a, s, -c)) return;
    const n = Math.min(12, Math.max(1, Math.ceil((dt * Math.max(RUN, Math.hypot(...this.speed))) / 0.22)));
    for (let i = 0; i < n; i++) this.small(a, dt / n, w, wx, wz, tilt, i === 0 && w.jump);
  }
  /** A ledge before it that is too high to step on and not too high to get up onto. */
  private reaches(a: About, dx: number, dz: number): boolean {
    for (const far of [0.55, 0.8, 1.1]) {
      const x = this.at[0] + dx * far, z = this.at[2] + dz * far, y = this.floor(a, x, z, this.at[1] + CLIMB - STEP), up = y - this.at[1];
      if (up < 0.45 || up > CLIMB || Math.hypot(...keepOut(a.land, [x, y, z], WIDE, TALL).map((v, i) => v - (i ? z : x))) > 0.25) continue;
      this.climbs = { from: [...this.at], to: [x, y, z], t: 0 }, (this.speed = [0, 0, 0]);
      return true;
    }
    return false;
  }
  private climb(dt: number): void {
    const k = this.climbs!, up = k.to[1] - k.from[1];
    k.t = Math.min(1, k.t + dt / (0.35 + up * 0.22));
    // (up first, and over the edge at the end)
    const y = ease(Math.min(1, k.t / 0.75)), on = ease(clamp((k.t - 0.5) / 0.5, 0, 1));
    this.at = [k.from[0] + (k.to[0] - k.from[0]) * on, k.from[1] + up * y, k.from[2] + (k.to[2] - k.from[2]) * on];
    if (k.t >= 1) (this.climbs = null), (this.on = true);
  }
  private small(a: About, h: number, w: Wants, wx: number, wz: number, tilt: number, jumps: boolean): void {
    const { land, now } = a, v = this.speed, [x, y, z] = this.at, water = waterAt(land, x, z, now), here = this.floor(a, x, z, y), deep = water && water.ice < 0.1 ? water.level - here : 0;
    this.swims = deep > 1 && y < water!.level - 0.95;
    if (this.swims) {
      const top = water!.level + waveOver(land, x, z, now) - 1.45, fast = SWIM * (w.run ? 1.8 : 1), under = y < top - 0.35, along = w.ahead > 0 && (under || tilt < -0.45) ? tilt : 0, dives = w.up < 0 || along < -0.2;
      const up = dives ? Math.min(w.up, 0) * 1.4 + Math.sin(along) * fast : w.up > 0 ? 1.6 : under && along > 0 ? Math.sin(along) * fast : clamp((top - y) * 3, -1, under ? 0.35 : 2), flat = Math.cos(along);
      (v[0] = toward(v[0], wx * fast * flat + water!.flow[0], h * 4)), (v[2] = toward(v[2], wz * fast * flat + water!.flow[1], h * 4)), (v[1] = toward(v[1], up, h * 6)), (this.on = false);
    } else {
      const f = this.foot, grip = f?.grip ?? 1, nor = f?.on === 'ground' || f?.on === 'glacier' ? normalAt(land, x, z) : [0, 1, 0], slope = Math.hypot(nor[0], nor[2]) / nor[1], dx = nor[0] / (slope * nor[1] || 1), dz = nor[2] / (slope * nor[1] || 1), pull = -(wx * dx + wz * dz) * Math.min(1, slope);
      // slower up than down, slower in mud, snow and water; and off the ground hardly to be turned
      const fast = (w.run ? RUN : WALK) * (f?.pace ?? 1) * (this.on ? 1 - 0.55 * Math.max(0, pull) : 1), hold = this.on ? h * (1.5 + 9 * grip * grip) : h * 0.8;
      (v[0] = toward(v[0], wx * fast, hold)), (v[2] = toward(v[2], wz * fast, hold));
      if (this.on && slope > SLIPS) {
        const up = v[0] * dx + v[2] * dz, slide = 2 + 7 * (slope - SLIPS);
        if (up < slide) (v[0] += dx * (slide - up) * h * 6), (v[2] += dz * (slide - up) * h * 6);
      }
      if (this.on && jumps && slope < SLIPS) (v[1] = 4.1), (this.on = false);
      if (!this.on) v[1] -= (land.model.heavens?.gravity ?? 9.81) * h;
      // (nobody falls faster than air lets a body, and none goes through a floor in one step)
      v[1] = Math.max(v[1], -45);
    }
    const [bx, bz] = land.model.size, to = this.goes(a, clamp(x + v[0] * h, 1 - bx / 2, bx / 2 - 1), clamp(z + v[2] * h, 1 - bz / 2, bz / 2 - 1), h);
    const floor = this.floor(a, to[0], to[1], this.at[1]), next = this.on ? this.at[1] : this.at[1] + v[1] * h;
    this.gone = Math.hypot(to[0] - x, to[1] - z);
    if (this.swims) this.at = [to[0], Math.max(floor, next), to[1]];
    else if (this.on) {
      // down a slope or a step it keeps its feet on the ground; over an edge it falls
      if (floor < this.at[1] - Math.max(STEP, this.gone * 1.6)) (this.on = false), (v[1] = 0), (this.at = [to[0], this.at[1], to[1]]);
      else this.at = [to[0], floor, to[1]];
    } else if (next <= floor) (this.at = [to[0], floor, to[1]]), (this.on = true), (v[1] = 0);
    else this.at = [to[0], next, to[1]];
  }
  /** Where it comes to on its way to a place: kept out of trunks and rocks, and along whatever is too high or too steep to go up. */
  private goes(a: About, x: number, z: number, h: number): [number, number] {
    const [ax, ay, az] = this.at, free = (qx: number, qz: number): [number, number] | null => {
      const [kx, kz] = keepOut(a.land, [qx, ay, qz], WIDE, TALL), far = Math.hypot(kx - ax, kz - az), y = this.floor(a, kx, kz, ay), up = y - ay;
      // (ground that rises so in so little is a wall of earth; a stone, a stair or a plank as high is a step, and so is the ground beside one)
      const steps = up <= 0.03 || up <= far * WALL || y > groundAt(a.land, kx, kz) + 0.02 || (this.foot?.on !== 'ground' && this.foot?.on !== 'glacier');
      return this.swims || far < 1e-4 || (up <= STEP && steps) ? [kx, kz] : null;
    };
    const straight = free(x, z);
    if (straight) return straight;
    const by = free(x, az) ?? free(ax, z);
    if (!by) (this.speed[0] *= 1 - Math.min(1, h * 20)), (this.speed[2] *= 1 - Math.min(1, h * 20));
    return by ?? [ax, az];
  }
}

/** Where the eye is and the way it looks: radians from north, clockwise, and up. */
export interface Pose {
  at: P3;
  way: number;
  tilt: number;
}
/** (of the ground alone: what stands on it has to be laid out before it can be asked for, and who flies comes to new country all the time) */
const under = (a: About, x: number, z: number): number => Math.max(groundAt(a.land, x, z), waterAt(a.land, x, z, a.now)?.level ?? -Infinity);

export class Flyer {
  at: P3 = [0, 0, 0];
  /** Metres a second. */
  fast = 40;
  speed: P3 = [0, 0, 0];
  step(a: About, dt: number, w: Wants, way: number, tilt: number): void {
    if (w.zoom) this.fast = clamp(this.fast * 2 ** (w.zoom * 0.7), 2, 800);
    const s = Math.sin(way), c = Math.cos(way), ct = Math.cos(tilt), st = Math.sin(tilt), l = Math.max(1, Math.hypot(w.ahead, w.side, w.up)), v = (this.fast * (w.run ? 4 : 1)) / l, to: P3 = [(s * ct * w.ahead + c * w.side) * v, (st * w.ahead + w.up) * v, (-c * ct * w.ahead + s * w.side) * v];
    for (let i = 0; i < 3; i++) (this.speed[i] = toward(this.speed[i], to[i], dt * 5)), (this.at[i] += this.speed[i] * dt);
    const [bx, bz] = a.land.model.size;
    (this.at[0] = clamp(this.at[0], -bx * 0.9, bx * 0.9)), (this.at[2] = clamp(this.at[2], -bz * 0.9, bz * 0.9));
    this.at[1] = clamp(this.at[1], groundAt(a.land, this.at[0], this.at[2]) + 0.6, a.land.high + 6000);
  }
}

export class Turner {
  to: P3 = [0, 0, 0];
  far = 300;
  private drift: [number, number] = [0, 0];
  step(a: About, dt: number, w: Wants, way: number, tilt: number, high: number): Pose {
    const s = Math.sin(way), c = Math.cos(way), [bx, bz] = a.land.model.size;
    this.far = clamp(this.far * 2 ** (-w.zoom - w.up * dt * 1.2), 6, Math.max(bx, bz) * 2.2);
    // (what is under the pointer stays under it)
    const k = (this.far * 1.05) / high, px = -w.pan[0] * k, pz = (w.pan[1] * k) / Math.max(0.35, Math.sin(-tilt)), v = this.far * (w.run ? 1.6 : 0.7);
    (this.drift[0] = toward(this.drift[0], w.side * v, dt * 6)), (this.drift[1] = toward(this.drift[1], w.ahead * v, dt * 6));
    const side = px + this.drift[0] * dt, ahead = pz + this.drift[1] * dt;
    (this.to[0] = clamp(this.to[0] + c * side + s * ahead, -bx / 2, bx / 2)), (this.to[2] = clamp(this.to[2] + s * side - c * ahead, -bz / 2, bz / 2));
    this.to[1] = toward(this.to[1], under(a, this.to[0], this.to[2]), dt * 8);
    const flat = Math.cos(tilt) * this.far, at: P3 = [this.to[0] - s * flat, this.to[1] - Math.sin(tilt) * this.far, this.to[2] + c * flat];
    at[1] = Math.max(at[1], under(a, at[0], at[2]) + 2);
    const d = Math.hypot(this.to[0] - at[0], this.to[2] - at[2]);
    return { at, way, tilt: Math.atan2(this.to[1] - at[1], d) };
  }
}

const around = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** From one pose to another that may itself move: straight, or over what is between if it is far. */
export class Glide {
  private t = 1;
  private long = 1;
  private high = 0;
  private from: Pose = { at: [0, 0, 0], way: 0, tilt: 0 };
  start(from: Pose, to: P3): void {
    const far = Math.hypot(from.at[0] - to[0], from.at[2] - to[2]), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    (this.from = { ...from, at: [...from.at] }), (this.t = calm ? 1 : 0), (this.long = clamp(0.5 + far / 500, 0.6, 2.6)), (this.high = far > 60 ? far * 0.12 : 0);
  }
  get going(): boolean {
    return this.t < 1;
  }
  over(p: Pose, dt: number): Pose {
    if (this.t >= 1) return p;
    this.t = Math.min(1, this.t + dt / this.long);
    const k = ease(this.t), { from } = this, mix = (a: number, b: number): number => a + (b - a) * k;
    return { at: [mix(from.at[0], p.at[0]), mix(from.at[1], p.at[1]) + this.high * 4 * k * (1 - k), mix(from.at[2], p.at[2])], way: from.way + around(p.way - from.way) * k, tilt: mix(from.tilt, p.tilt) };
  }
}
