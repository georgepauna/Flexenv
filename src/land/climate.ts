// What the ground of each point is like: how deep its earth lies, how damp it is, how much of the sky it sees, and which
// kind of country that makes it. Weather sets the bounds, water draws them again near by, and none of them is a smooth curve.
import { biomeOf } from '../catalogue/biomes';
import { clamp, lerp, log, smooth } from '../maths';
import type { Model } from '../model';
import { fbm2, noise2 } from '../noise';
import { hash } from '../rng';
import { DI, DJ, ROOT2 } from './flow';
import { Line } from './line';
import type { Frame } from './raise';
import { blur, cubic, grain, linear } from './raster';
import { clayOf } from './rock';
import { NONE, SEA, type Land, type River } from './types';
import type { Lying } from './waters';
import { seaOf, type Ground } from './wear';

export interface Fields {
  soil: Float32Array;
  damp: Uint8Array;
  open: Uint8Array;
  kind: Uint8Array;
  beyond?: Land['beyond'];
}

/** Metres to the nearest point where `is` holds, along the eight ways, up to `far`. */
function awayFrom(is: (k: number) => boolean, { nx, nz, cell }: Frame, far: number): Float32Array {
  const N = nx * nz, f = new Float32Array(N), d2 = cell * ROOT2;
  for (let k = 0; k < N; k++) f[k] = is(k) ? 0 : far;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    let v = f[k];
    if (i > 0) v = Math.min(v, f[k - 1] + cell);
    if (j > 0) (v = Math.min(v, f[k - nx] + cell)), i > 0 && (v = Math.min(v, f[k - nx - 1] + d2)), i < nx - 1 && (v = Math.min(v, f[k - nx + 1] + d2));
    f[k] = v;
  }
  for (let j = nz - 1, k = N - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--, k--) {
    let v = f[k];
    if (i < nx - 1) v = Math.min(v, f[k + 1] + cell);
    if (j < nz - 1) (v = Math.min(v, f[k + nx] + cell)), i > 0 && (v = Math.min(v, f[k + nx - 1] + d2)), i < nx - 1 && (v = Math.min(v, f[k + nx + 1] + d2));
    f[k] = v;
  }
  return f;
}

/** How much of the sky each point sees, 0 to 1: how high the land stands round it, looked for eight ways, near by and far off. */
function skyOf(h: Float32Array, frame: Frame): Float32Array {
  const scan = (f: Float32Array, { nx, nz, cell }: Frame, steps: readonly number[], from: number): Float32Array => {
    const out = new Float32Array(nx * nz);
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
      let s = 0;
      for (let d = 0; d < 8; d++) {
        const l = d & 1 ? cell * ROOT2 : cell;
        let up = 0;
        for (let q = from; q < steps.length; q++) {
          const n = steps[q], a = i + DI[d] * n, b = j + DJ[d] * n;
          if (a < 0 || b < 0 || a >= nx || b >= nz) break;
          const t = (f[b * nx + a] - f[k]) / (l * n);
          if (t > up) up = t;
        }
        // (a place at the foot of a slope of 45 degrees one way misses half of the light from there)
        s += (up * up) / (1 + up * up);
      }
      out[k] = 1 - s / 8;
    }
    return out;
  };
  const near = scan(h, frame, [1, 2, 4], 0), r = Math.max(1, Math.round(Math.max(frame.nx, frame.nz) / 170)), low: Frame = { nx: Math.floor((frame.nx - 1) / r) + 1, nz: Math.floor((frame.nz - 1) / r) + 1, cell: frame.cell * r }, coarse = new Float32Array(low.nx * low.nz);
  for (let j = 0; j < low.nz; j++) for (let i = 0; i < low.nx; i++) coarse[j * low.nx + i] = h[j * r * frame.nx + i * r];
  const far = scan(coarse, low, [2, 3, 5, 7, 10, 14, 20, 28, 40], 0), sky = new Float32Array(h.length);
  for (let j = 0, k = 0; j < frame.nz; j++) for (let i = 0; i < frame.nx; i++, k++) sky[k] = Math.min(near[k], linear(far, low.nx, low.nz, i / r, j / r));
  return sky;
}

/** Which kind of country weather makes: the one whose own is nearest, with a zone's kinds before the others in it. */
function chooser(model: Model): (warm: number, wet: number, zone: string | undefined) => number {
  const all = model.kinds.map((k, at) => ({ at, zone: k.zone, b: biomeOf(k.biome) })), wild = all.filter((k) => k.b.only !== 'made'), zoned = new Map<string | undefined, Float64Array>();
  for (const z of [undefined, ...model.zones.map((q) => q.id)]) {
    // (a zone may name country that water makes elsewhere: a marsh, a beach)
    const own = (z === undefined ? wild : all).filter((k) => k.zone === z);
    // (which, its warmth and its damp, one kind after another: this is asked for every point there is)
    zoned.set(z, Float64Array.from((own.length ? own : wild.filter((k) => k.zone === undefined)).flatMap((k) => [k.at, k.b.warmth, k.b.damp])));
  }
  let last: string | undefined, kinds = zoned.get(undefined)!;
  return (warm, wet, zone) => {
    if (zone !== last) (last = zone), (kinds = zoned.get(zone)!);
    let best = 0, far = Infinity;
    for (let i = 0; i < kinds.length; i += 3) {
      const a = (kinds[i + 1] - warm) / 12, c = (kinds[i + 2] - wet) / 0.35, f = a * a + c * c;
      if (f < far) (far = f), (best = kinds[i]);
    }
    return best;
  };
}
/** The zone a place is in, the last that has it, its edge frayed over the metres it says; and what the zones add to the weather there. */
function zones(model: Model): (x: number, z: number, out: { zone: string | undefined; warm: number; rain: number }) => void {
  const all = model.zones.map((q, n) => ({ q, line: new Line(q.outline, true), fray: fbm2(hash(model.seed, `zone/${n}`), { octaves: 5, gain: 0.62 }) }));
  return (x, z, out) => {
    (out.zone = undefined), (out.warm = 0), (out.rain = 0);
    for (const { q, line, fray } of all) {
      const off = line.off(x, z), wide = Math.max(1, q.fade);
      if (off > wide * 1.5) continue;
      const d = off + fray(x / (wide * 3), z / (wide * 3)) * wide * 1.1, share = 1 - smooth(-wide * 0.5, wide * 0.5, d);
      if (d < 0) out.zone = q.id;
      (out.warm += (q.warmth ?? 0) * share), (out.rain += (q.rain ?? 0) * share);
    }
  };
}
/** What the hills do to the rain: more where the wind comes up against them, less behind. Points of a coarse raster, about 1. */
function rainOver(model: Model, { nx, nz, cell }: Frame, h: Float32Array): Float32Array {
  const [wx, wz] = model.climate.wind.to, out = new Float32Array(nx * nz), even = blur(h, nx, nz, 1);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const y = Math.max(0, even[k]);
    let wall = 0;
    for (const s of [2, 4, 6, 9, 13, 18, 25]) wall = Math.max(wall, (cubic(even, nx, nz, i - wx * s, j - wz * s) - y) * (1 - s / 34));
    const ahead = Math.max(0, cubic(even, nx, nz, i + wx * 3, j + wz * 3)) - Math.max(0, cubic(even, nx, nz, i - wx * 3, j - wz * 3));
    out[k] = 1 + 0.35 * clamp(ahead / (6 * cell) / 0.35, -0.5, 1) + 0.25 * smooth(200, 1400, y) - 0.5 * smooth(120, 1100, wall);
  }
  return blur(out, nx, nz, 1);
}

export function fields(model: Model, g: Ground, ice: Float32Array, w: Lying, found: readonly River[], wide: Ground | null): Fields {
  const { nx, nz, cell, h, sea, rock } = g, N = nx * nz, { climate, age } = model, hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2, soil = new Float32Array(N), damp = new Uint8Array(N), open = new Uint8Array(N), kind = new Uint8Array(N), top = Float32Array.from(h, (y, k) => y + ice[k]);
  const slopes = new Float32Array(N), wetness = new Float32Array(N);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const dx = (top[k + (i < nx - 1 ? 1 : 0)] - top[k - (i > 0 ? 1 : 0)]) / ((i > 0 && i < nx - 1 ? 2 : 1) * cell), dz = (top[k + (j < nz - 1 ? nx : 0)] - top[k - (j > 0 ? nx : 0)]) / ((j > 0 && j < nz - 1 ? 2 : 1) * cell);
    slopes[k] = Math.sqrt(dx * dx + dz * dz);
    // how much water comes to a point for how little it goes on: about 2 on a ridge, 6 on a hillside, 12 on a valley's floor
    wetness[k] = log(w.area[k] / cell / (slopes[k] + 0.012));
  }
  const sodden = blur(wetness, nx, nz, Math.max(1, Math.round(5 / cell)), 2), bend = blur(top, nx, nz, Math.max(1, Math.round(14 / cell)), 2), sky = skyOf(top, g);
  const toSea = model.waters.sea ? awayFrom((k) => sea[k] === 1, g, 400) : null, toLake = w.lakes.length ? awayFrom((k) => w.lakeOf[k] >= 0 && !w.lakes[w.lakeOf[k]].salt, g, 400) : null, bank = banks(g, found);
  const rains = wide ? rainOver(model, wide, wide.h) : rainOver(model, g, top), rf: Frame = wide ?? g, rain = (x: number, z: number): number => linear(rains, rf.nx, rf.nz, x / rf.cell + (rf.nx - 1) / 2, z / rf.cell + (rf.nz - 1) / 2);
  const seed = hash(model.seed, 'kinds'), ragged = grain(seed, g, 230, 0.66), ragged2 = grain(seed + 1, g, 230, 0.58), patch = noise2(seed + 2), choose = chooser(model), zoneAt = zones(model), here = { zone: undefined as string | undefined, warm: 0, rain: 0 }, south = climate.latitude >= 0 ? 1 : -1, clay = clayOf(model);
  const at = (id: string): number => model.kinds.findIndex((k) => k.biome === id && !k.zone), beach = at('beach'), palm = at('palmshore'), shore = palm >= 0 && (beach < 0 || climate.warmth > 21) ? palm : beach, riparian = at('riparian'), marsh = at('marsh'), mangrove = at('mangrove'), oasis = at('oasis'), dry = smooth(0.3, 0.1, climate.rain);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = i * cell - hx, z = j * cell - hz, y = top[k], s = slopes[k], dz = (top[k + (j < nz - 1 ? nx : 0)] - top[k - (j > 0 ? nx : 0)]) / (2 * cell), r1 = ragged[k], r2 = ragged2[k];
    zoneAt(x, z, here);
    const toWater = Math.min(bank.far[k], toLake ? toLake[k] : 1e9), over = Math.max(0, bank.over[k]), sog = clamp((sodden[k] - 6.5) / 7, -0.6, 1);
    const falls = clamp((climate.rain + here.rain) * rain(x, z)), near = smooth(60, 4, toWater + over * 6), rainy = falls * 0.9 + sog * (0.12 + 0.22 * falls) - 0.12 * smooth(0.4, 1.1, s), wet = clamp(rainy + near * lerp(0.18, 0.55, dry));
    damp[k] = Math.round(wet * 255);
    open[k] = Math.round(clamp(sky[k]) * 255);
    // earth gathers where the ground is hollow and lies level, and a steep place keeps none
    const hollow = clamp((bend[k] - top[k]) / 2.5, -1, 1), stays = 1 - smooth(0.42, 0.95, s + 0.12 * r1), deep = (0.95 + 0.75 * hollow + 1.5 * smooth(0.2, 1, sog) * smooth(0.2, 0.04, s)) * lerp(0.45, 1, clamp(climate.rain * 1.6)) * (0.5 + 0.5 * age.loose);
    soil[k] = ice[k] > 0.5 ? 0 : Math.max(0, stays * deep * (1 - rock[k]) * (1 - clay * smooth(0.04, 0.2, s)));
    const warm = climate.warmth + here.warm - Math.max(0, y) * 0.0065 + clamp((-dz * south) / 0.6, -1, 1) * 0.9 + r1 * 3.2;
    // (a river wets its banks and brings no other rain to the country it runs through: what stands on them is told apart below)
    let best = choose(warm, clamp(clamp(rainy) + r2 * 0.2), here.zone);
    if (!here.zone) {
      const bog = smooth(0.78, 0.9, falls);
      // what water makes, from the widest to the narrowest
      if (oasis >= 0 && dry > 0.3 && toWater + over * 9 < 75 + 70 * r1) best = oasis;
      if (riparian >= 0 && bank.far[k] < 5 + bank.wide[k] * 1.1 + 9 * (r2 + 0.4) && over < 2.2 + 1.5 * r1) best = riparian;
      // (where rain hardly stops the whole of a level country is bog, and not its hollows alone)
      if (marsh >= 0 && s < 0.07 && wet + 0.25 * r2 > lerp(0.86, 0.78, smooth(0.03, 0, s)) - 0.12 * bog && sog > 0.25 - 0.85 * bog && patch(x / 90, z / 90) + r1 * 0.6 > -0.25 - 0.3 * bog) best = marsh;
      if (toSea) {
        const sands = 5 * smooth(0.5, 0.05, s) + 1.4 * r1;
        if (mangrove >= 0 && climate.warmth > 20 && toSea[k] < 90 && y > -1.6 && y < 1.5 && s < 0.08 && patch(x / 260 + 7, z / 260) + r1 * 0.5 + (bank.far[k] < 120 ? 0.5 : 0) > 0.12) best = mangrove;
        else if (shore >= 0 && toSea[k] < 70 && y < Math.min(4.2, sands) && s < 0.42 && y > -40) best = shore;
      }
    }
    kind[k] = best;
  }
  return { soil, damp, open, kind, ...(wide ? { beyond: round(model, wide, g, rains, choose) } : {}) };
}
/** How far each point is from the nearest river's edge, how high over its water, and how wide that river is. */
function banks(g: Ground, found: readonly River[]): { far: Float32Array; over: Float32Array; wide: Float32Array } {
  const { nx, nz, cell, h } = g, N = nx * nz, far = new Float32Array(N).fill(1e9), over = new Float32Array(N), wide = new Float32Array(N), hx = (nx - 1) / 2, hz = (nz - 1) / 2;
  for (const r of found) for (let s = 0; s + 1 < r.line.length; s++) {
    const [ax, az] = r.line[s], [bx, bz] = r.line[s + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, w = r.width[s], reach = Math.min(150, 26 + w * 2.2);
    for (let j = Math.max(0, Math.floor((Math.min(az, bz) - reach) / cell + hz)); j <= Math.min(nz - 1, (Math.max(az, bz) + reach) / cell + hz); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - reach) / cell + hx)); i <= Math.min(nx - 1, (Math.max(ax, bx) + reach) / cell + hx); i++) {
      const x = (i - hx) * cell, z = (j - hz) * cell, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), px = x - ax - dx * t, pz = z - az - dz * t, d = Math.max(0, Math.sqrt(px * px + pz * pz) - w / 2), k = j * nx + i;
      if (d < far[k] && d < reach) (far[k] = d), (over[k] = h[k] - lerp(r.level[s], r.level[s + 1], t)), (wide[k] = w);
    }
  }
  return { far, over, wide };
}
/** The country round the place: which kinds, and the sea. */
function round(model: Model, wide: Ground, place: Ground, rains: Float32Array, choose: ReturnType<typeof chooser>): Land['beyond'] {
  const { nx, nz, cell, h } = wide, { climate } = model, own: number[] = [];
  // (an arm of the sea that has its end just past the edge is the place's sea, though no water of the country round comes to it)
  for (let j = 0; j < place.nz; j++) for (let i = 0; i < place.nx; i++) if (place.sea[j * place.nx + i]) {
    const u = ((i - (place.nx - 1) / 2) * place.cell) / cell + (nx - 1) / 2, v = ((j - (place.nz - 1) / 2) * place.cell) / cell + (nz - 1) / 2;
    if (Number.isInteger(u) && Number.isInteger(v)) own.push(v * nx + u);
  }
  const sea = seaOf(h, wide, model.waters.sea, own), kind = new Uint8Array(nx * nz), body = new Uint16Array(nx * nz), ragged = grain(hash(model.seed, 'kinds'), wide, 230, 0.66);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    body[k] = sea[k] ? SEA : NONE;
    kind[k] = choose(climate.warmth - Math.max(0, h[k]) * 0.0065 + ragged[k] * 3.2, clamp(climate.rain * rains[k] * 0.95), undefined);
  }
  // (it goes on under its shore as `Land.body` does: between a point in the sea and one on land the ground says where the water ends)
  for (let pass = 0; pass < 2; pass++) {
    const was = body.slice();
    for (let j = 1; j < nz - 1; j++) for (let i = 1, k = j * nx + 1; i < nx - 1; i++, k++) if (was[k] === NONE && h[k] >= 0) for (let d = 0; d < 8 && body[k] === NONE; d++) body[k] = was[k + DI[d] + DJ[d] * nx];
  }
  return { nx, nz, cell, height: Float32Array.from(h), body, kind };
}
