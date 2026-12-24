// What a foot finds. Coming down at a place from the height it is at, the first floor within a step: the ground, ice that
// bears, the top of a rock, a log. `floorAt` is the height alone, for every foot of every body of every frame; `footing`
// says what it is and how it goes there.
import type { V2 } from '../geom';
import { coverAt, groundAt, iceAt, waterAt } from '../land';
import type { Land } from '../land/types';
import { lerp, smooth } from '../maths';
import { ROCKS } from '../rocks';
import { countryAt, lieOf } from '../scatter/lie';
import { puddleAt, snowAt, snowLies, wetAt } from '../sky/lying';
import type { Now } from '../sky/types';
import { SURFACE_IDS, surfaceInfo, type Ground } from '../surface/ids';
import { bodiesAt, off, offBody, over, STEP, topOf, type Body } from './bodies';
import type { Floor, Floors, Footing } from './types';

/** Ice no thicker than this gives under a body, metres. */
export const BEARS = 0.1;
// what the last question found, so that asking makes no garbage
const found: { y: number; body: Body | null; ice: boolean; own: Floor | null } = { y: 0, body: null, ice: false, own: null };
function find(land: Land, x: number, z: number, from: number, now: Now | undefined, own: Floors | undefined): number {
  (found.body = null), (found.ice = false);
  if ((found.own = own?.(x, z, from) ?? null)) return (found.y = found.own.y);
  let y = groundAt(land, x, z);
  const most = from + STEP, list = bodiesAt(land, x, z);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b.bears || !over(b, x, z)) continue;
    const t = topOf(b, x, z);
    if (t > y && t <= most) (y = t), (found.body = b);
  }
  if (now !== undefined) {
    const w = waterAt(land, x, z, now);
    if (w && w.ice >= BEARS && w.level > y && w.level <= most) (y = w.level), (found.ice = true), (found.body = null);
  }
  return (found.y = y);
}
/**
 * The height of the floor under a foot at `from`: the highest of the ground, what bears on it and, with `now`, ice that bears, that is no more
 * than a step (0.35 m) above it. Where the ground itself is higher it is the ground all the same: a wall to whoever stands
 * below it, as Flexoid's `Terrain.ground` has it. Without `from`, the highest there is. A body with a longer step asks
 * from so much higher. `own` are the game's own floors, which come before all of these.
 */
export const floorAt = (land: Land, x: number, z: number, from = Infinity, now?: Now, own?: Floors): number => find(land, x, z, from, now, own);

/** How much of its grip each kind of ground loses in the wet. */
const SLIPS: Record<Ground['sound'], number> = { grass: 0.25, leaves: 0.25, dirt: 0.3, mud: 0.15, sand: 0, gravel: 0.1, rock: 0.35, snow: 0.1, ice: 0.4, water: 0, wood: 0.45, ash: 0.3, crop: 0.2, paving: 0.25 };
const WOOD: Ground = { sound: 'wood', grip: 0.9, pace: 0.9, sinks: 0 };
const isStone = (kind: string): boolean => ROCKS.some((f) => f.id === kind);
/** What a thing that bears is of. */
function surfaceOf(land: Land, b: Body): string {
  if (b.kind === 'coralhead') return 'reef';
  if (!isStone(b.kind)) return b.kind === 'termites' ? 'redearth' : 'deadwood';
  return ROCKS.find((f) => f.id === b.kind)?.of ?? b.stone ?? countryAt(lieOf(land), b.x, b.z, 0.5).kind.stone;
}
/** All that a foot finds at a place, coming down from height `from`, at a moment. */
export function footing(land: Land, x: number, z: number, from = Infinity, now?: Now, own?: Floors): Footing {
  const y = find(land, x, z, from, now, own), { body, ice, own: laid } = found, bare = !body && !ice && !laid, water = ice ? null : waterAt(land, x, z, now), deep = water ? water.level - y : 0;
  const f: Footing = { y, on: laid ? laid.on : body ? body.solid.of : ice ? 'frozen' : iceAt(land, x, z) > 0.3 ? 'glacier' : 'ground', surface: 'ice', sinks: 0, grip: 0, pace: 0, sound: 'ice' };
  let most = 0;
  const take = (id: string, share: number): void => {
    const g = surfaceInfo(id).ground ?? WOOD;
    (f.sinks += g.sinks * share), (f.grip += g.grip * share), (f.pace += g.pace * share);
    if (share > most) (most = share), (f.surface = id), (f.sound = g.sound);
  };
  if (bare) {
    const { ids, shares } = coverAt(land, x, z, { wide: 0.4, y });
    for (let q = 0; q < ids.length; q++) take(SURFACE_IDS[ids[q]], shares[q]);
  } else take(laid ? (laid.surface ?? 'deadwood') : body ? surfaceOf(land, body) : 'ice', 1);
  if (now) {
    const wet = deep > 0 ? 1 : ice ? 0 : Math.max(wetAt(land, x, z, now), puddleAt(land, x, z, now)), snow = deep > 0 ? 0 : body || laid ? snowLies(land, x, z, y, 1, now) : snowAt(land, x, z, now);
    f.grip *= 1 - SLIPS[f.sound] * wet;
    if (bare && (f.sound === 'dirt' || f.sound === 'crop')) (f.sinks += 0.03 * wet), (f.pace *= 1 - 0.1 * wet);
    if (snow > 0.005) {
      const t = smooth(0, 0.08, snow), s = surfaceInfo('snow').ground!;
      if (snow > 0.04) (f.surface = 'snow'), (f.sound = 'snow');
      // (a foot packs the snow under it and goes no deeper than the shin)
      (f.grip = lerp(f.grip, Math.min(f.grip, s.grip), t)), (f.sinks = lerp(f.sinks, Math.min(0.4, snow * 0.8), t)), (f.pace *= 1 - 0.6 * smooth(0.03, 0.6, snow));
    }
  }
  if (deep > 0.02) (f.water = deep), (f.sound = 'water'), (f.pace *= 1 - 0.75 * smooth(0.1, 1.2, deep)), (f.grip *= 0.85);
  return f;
}

/**
 * Where a body that stands at `at`, `radius` wide and `height` tall, comes to be when what it is in has pushed it out: trunks, rocks,
 * hedges and walls that stand higher over its feet than a step and lower than its head. The way it was going along a wall is
 * kept, so a body slides. `radius` is a metre at the most.
 */
export function keepOut(land: Land, at: readonly [number, number, number], radius: number, height: number): V2 {
  let [x, , z] = at;
  const y = at[1];
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const b of bodiesAt(land, x, z)) {
      if (b.foot >= y + height || topOf(b, x, z) <= y + STEP || x < b.box[0] - radius || x > b.box[2] + radius || z < b.box[1] - radius || z > b.box[3] + radius || offBody(b, x, z) >= radius - 1e-6) continue;
      const by = radius - off.far;
      (x += off.x * by), (z += off.z * by), (moved = true);
    }
    if (!moved) break;
  }
  return [x, z];
}
