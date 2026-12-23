// The light of a moment: where the sun, the moon and other bodies stand, what the air makes of their light, what clouds and
// haze leave of it, and how far an eye opens to it.
import { biomeOf } from '../catalogue/biomes';
import type { P3 } from '../geom';
import { clamp, exp, lerp, log, pow, smooth } from '../maths';
import type { Model } from '../model';
import { hash, roll2 } from '../rng';
import { surfaceInfo } from '../surface/ids';
import { capped, lifted, RAY, scattered, skyAt, through } from './dome';
import { bodiesAt, EARTH, type Body } from './heavens';
import { both, lightOf, lumen, mix, plus, times } from './tint';
import type { Daylight, Sky, State } from './types';
import { snowOn } from './year';

/** What the sun gives above the air, so that a white sheet facing it well up in a clear sky is 1. */
const SUN: P3 = [1.09, 1.11, 1.15];
/** By starlight alone (many times what a meter finds); what an eye makes of moonlight, and of the sky it lights; what the highest air still catches when the sun is well under; a shut sky's grey. */
const STARLIT: P3 = [0.0064, 0.0092, 0.0166], MOONLIT: P3 = [1.12, 1.32, 1.6], BY_MOON: P3 = [0.56, 0.88, 1.36], DUSK: P3 = [0.0062, 0.0115, 0.031], GREY: P3 = [0.96, 1, 1.07], NONE: P3 = [0, 0, 0];

/**
 * How light the land is at the least, as the eye that has opened to it sees it: a midnight without a moon, under a storm, is still to be played in, and was black but for the sky. What is lacking comes from all round, more from above than from below, and
 * only to what stands on the land: the sky over it is as dark as it is, or it would be no night. A storm at noon is nearly twice as light. (Not all of the lack is made up, so that a storm is still darker than a clear night.)
 * In mist so thick that nothing stands clear of it less is given, and the mist has its part: what stands in it goes into something as light as itself.
 */
const LEAST = 0.15, FROM_BELOW = 0.6;

/** What stands for the sun in a sky that has none, as that of a hollow world: it never comes up. */
const SUNLESS: Body = { id: '', kind: 'sun', to: [0, -1, 0], color: [1, 1, 1], size: 0.5, full: 1, light: 0 };

/** How far under the sun has gone (a sine) when the lamp becomes the moon's: seven degrees, when neither gives any light. */
const LATE = -0.12;
/** And how far when nothing of it is left in the sky. */
const OUT = -0.21;

interface Place {
  /** The colour of its ground on the whole, for the light it throws back. */
  ground: P3;
  /** What the air here scatters: Earth's, or as much of it as this world has. */
  air: number;
  own?: { day: P3; edge: P3; dusk: P3 };
  tint: P3;
  fades: P3;
}
const kept = new WeakMap<Model, Place>();
function placeOf(m: Model): Place {
  let p = kept.get(m);
  if (p) return p;
  const h = m.heavens, air = clamp(h?.air ?? 1, 0, 3), ground: P3 = [0, 0, 0], tint = lightOf(m.waters.tint), most = Math.max(...tint, 1e-3);
  let all = 0;
  for (const k of m.kinds) {
    // (most of a country is of the kind its own weather makes)
    const b = biomeOf(k.biome), warm = (b.warmth - m.climate.warmth) / 6, damp = (b.damp - m.climate.rain) / 0.25, near = 1 / (0.2 + warm * warm + damp * damp);
    for (const [id, share] of b.floor) {
      const c = lightOf(surfaceInfo(id).color), s = share * near * near;
      for (let q = 0; q < 3; q++) ground[q] += c[q] * s;
      all += s;
    }
  }
  // (light that has gone down through water has kept what the water shows: a blue lake takes the red first)
  p = { ground: all ? times(ground, 1 / all) : [0.2, 0.2, 0.14], air, tint, fades: tint.map((v) => (0.25 - 0.55 * log(clamp(v / most, 0.03, 1))) / Math.max(m.waters.clear, 0.5)) as P3 };
  if (h && air > 0 && !(h.day === EARTH.day && h.edge === EARTH.edge && h.dusk === EARTH.dusk)) {
    const at: P3 = [0.5, 0.8660254, 0], noon = airOf(air, 20000, [{ to: at, light: SUN }]), of = (hex: string, way: P3): P3 => times(lightOf(hex), 1 / lifted(lumen(scattered(noon, way)) + 1e-7));
    const dusk = lightOf(h.dusk);
    p.own = { day: of(h.day, [0, 1, 0]), edge: of(h.edge, [-0.0499, 0.0249, 0.9984]), dusk: times(dusk, 1 / Math.max(lumen(dusk), 0.05)) };
  }
  kept.set(m, p);
  return p;
}
function airOf(air: number, sight: number, lights: Sky['lights'], haze?: P3): Sky {
  // (haze that hides a hill at so many metres reaches up with the air it hangs in; what lies lower is `fog`)
  const m = air > 0 ? clamp(260 / sight, 0.0045, 0.16) * Math.sqrt(air) : 0, t = haze ?? [1, 1, 1];
  return { lights, ray: times(RAY, air), mie: times(t, m), lost: t.map((v) => m * (0.08 + lerp(1, 1.35 - 0.35 * v, 0.7))) as P3, ozone: Math.min(air, 1), gain: 1, most: 1e6, night: NONE, edge: NONE };
}
/** Northern lights: on dark clear nights, some more than others, in a ring round the poles; how strong, 0 to 1. */
function auroraAt(m: Model, s: State, dark: number): number {
  const band = smooth(54, 64, Math.abs(m.climate.latitude)) * smooth(84, 74, Math.abs(m.climate.latitude));
  if (band * dark <= 0 || (m.heavens && m.heavens.air <= 0)) return 0;
  const seed = hash(m.seed, 'aurora'), t = (s.day + s.hour / 24) * 8, i = Math.floor(t), night = Math.floor(s.day + s.hour / 24 + 0.5), wave = lerp(roll2(seed, i, 1), roll2(seed, i + 1, 1), smooth(0, 1, t - i));
  return band * dark * clamp(roll2(seed, night, 0) * 1.5 - 0.3) * (0.45 + 0.55 * wave);
}

export function daylight(model: Model, s: State): Daylight {
  const p = placeOf(model), airy = p.air > 0, w = s.weather, cover = airy ? clamp(w.cloud) : 0, bodies = bodiesAt(model, s), suns = bodies.filter((b) => b.kind === 'sun'), upper = (a: Body, b: Body): Body => (b.to[1] > a.to[1] ? b : a), highest = suns.length ? suns.reduce(upper) : SUNLESS, night = highest.to[1], pale = bodies.filter((b) => b.kind !== 'sun');
  const tints = w.haze ? (w.tints ?? 1) : 0, hazy: P3 = w.haze ? lightOf(w.haze) : NONE, tone: P3 = w.haze ? mix([1, 1, 1], times(hazy, 1 / Math.max(...hazy, 1e-3)), tints) : [1, 1, 1];
  // by day the suns; as they go under, what shines by their light. The one is gone before the other comes, so a lamp can go from one to the other unseen
  const dark = smooth(-0.06, -0.19, night), moonlit = smooth(LATE, -0.2, night), own = p.own ? { ...p.own, low: (1 - smooth(0.02, 0.4, night)) * smooth(-0.29, -0.16, night) } : undefined, air = airOf(p.air, w.sight, [], w.haze ? tone : undefined);
  // (an eye opens as light goes, but not so far that dusk is day: some of that is told in the light, `gain`, and the rest is for the picture, `expose`)
  const gain = airy ? 1 + 9 * pow(smooth(0.16, -0.16, night), 3.3) : 1;
  const beam = (b: Body): P3 => {
    const c = b.to[1], up = smooth(-0.012, 0.014, c);
    if (up <= 0) return NONE;
    if (b.kind !== 'sun') return times(MOONLIT, (b.light * b.full * moonlit * smooth(0, 0.16, c)) / gain);
    if (!airy) return times(b.color, b.light * up);
    const t = through(air, Math.max(c, 0)), light = both(both(t, SUN), times(b.color, 1 / Math.max(...b.color)));
    // (another world's low sun is of the colour it says dusk has there)
    return times(own ? mix(light, times(own.dusk, lumen(light)), 0.75 * (1 - smooth(0, 0.3, c))) : light, b.light * up);
  };
  const beams = bodies.map((b) => ({ b, light: beam(b) })).sort((x, y) => lumen(y.light) - lumen(x.light)), main = night > LATE ? (beams.find((x) => x.b.kind === 'sun' && lumen(x.light) > 0) ?? { b: highest, light: NONE }) : (beams.find((x) => x.b.kind !== 'sun' && lumen(x.light) > 0) ?? { b: pale.length ? pale.reduce(upper) : highest, light: NONE });
  // (where two suns or two moons shine alike the lamp goes from the one to the other: they are dim for as long, as if a thin cloud went over both, and what they lose comes from everywhere)
  const rival = beams.find((x) => x !== main && (x.b.kind === 'sun') === (main.b.kind === 'sun') && lumen(x.light) > 0), sure = rival ? smooth(0, 0.35, 1 - lumen(rival.light) / Math.max(lumen(main.light), 1e-9)) : 1;

  // the clear sky, by whatever two lights shine through it most: suns, till they are so far under that even the highest air has none of it, and only then the moons
  const shining = (from: Body[], of: (b: Body) => P3): Sky['lights'] => from.map((b) => ({ to: b.to, light: of(b) })).filter((x) => lumen(x.light) > 0).sort((x, y) => lumen(y.light) * (y.to[1] + 0.3) - lumen(x.light) * (x.to[1] + 0.3)).slice(0, 2);
  air.lights = night > OUT ? shining(suns, (b) => times(both(SUN, times(b.color, 1 / Math.max(...b.color))), b.light * smooth(OUT, -0.15, b.to[1]))) : shining(pale, (b) => times(BY_MOON, (0.13 * b.light * b.full * smooth(OUT, -0.27, night) * smooth(-0.2, -0.06, b.to[1])) / gain));
  if (own) air.own = own;
  const to = main.b.to, low = 0.035, l = 0.99939, see = airy ? (x: number, y: number, z: number): P3 => skyAt(air, [x, y, z]) : (): P3 => NONE;
  let zenith = see(0, 1, 0);
  // the sky's edge on the side of a body and away from it, and the light of the whole of it
  const round = ({ to: [x, y, z] }: Body): { glow: P3; horizon: P3; above: P3 } => {
    const flat = Math.sqrt(Math.max(1 - y * y, 1e-6)), ax = x / flat, az = z / flat, glow = see(ax * l, low, az * l), horizon = mix(see(-ax * l, low, -az * l), see(-az * l, low, ax * l), 0.5);
    return { glow, horizon, above: plus(plus(times(zenith, 0.4), see(-az * 0.8, 0.6, ax * 0.8), 0.44), mix(horizon, glow, 0.25), 0.16) };
  };
  // (for long after the lamp is the moon's the sky is still the sun's, so the one goes over into the other)
  const late = smooth(-0.16, -0.24, night), bySun = late < 1 ? round(main.b.kind === 'sun' ? main.b : highest) : undefined, byMoon = main.b.kind === 'sun' ? undefined : round(main.b);
  const other = rival && sure < 1 ? round(rival.b) : undefined, between = (k: 'horizon' | 'above'): P3 => {
    const one = bySun && byMoon ? mix(bySun[k], byMoon[k], late) : (bySun ?? byMoon ?? round(main.b))[k];
    return other ? mix(one, other[k], 0.5 * (1 - sure)) : one;
  };
  let horizon = between('horizon'), above = between('above'), direct = times(main.light, sure);
  if (rival) above = plus(above, plus(times(main.light, clamp(to[1])), rival.light, clamp(rival.b.to[1])), 0.6 * (1 - sure));
  let glow = byMoon ? mix(horizon, byMoon.glow, moonlit) : mix(horizon, (bySun ?? round(main.b)).glow, smooth(LATE, -0.06, night));
  glow = mix(horizon, glow, sure);
  const up = clamp(to[1]), others = beams.filter((x) => x !== main && x.b.kind === 'sun' && lumen(x.light) > 0).map((x) => ({ b: x.b, light: times(x.light, sure) }));

  // clouds: through a shut sky comes an even grey light, less of it the thicker they are; through a broken one the sun comes whole, now and then
  // (the ground throws back what falls on it, and snow nearly all; a shut sky throws that down again, which is why a snowy day is light)
  const snowy = smooth(0.01, 0.12, s.snow ?? Math.max(snowOn(model, s.day + s.hour / 24, 0), w.falls === 'snow' ? 0.14 * smooth(0, 0.35, w.hard) : 0));
  const shut = smooth(0.42, 1, cover), all = plus(times(direct, up), above), under = both(times([1, 1, 1], lumen(all) * lerp(0.62, 0.065, pow(clamp(w.dark), 0.7)) * (1 + 0.6 * snowy * shut)), GREY), past = 1 - shut * (1 - 0.12 * (1 - w.dark) * (1 - w.dark));
  // (the higher a cloud, the longer it has the sun: ice eight kilometres up burns red when the land has been in the shade for a quarter of an hour)
  const sunny = main.b.kind === 'sun', upThere = (h: number, sinks: number): P3 => times(sunny ? both(both(through(air, h > 4 ? to[1] : Math.max(to[1] + 0.02, 0), h), SUN), times(main.b.color, 1 / Math.max(...main.b.color))) : MOONLIT, sure * (sunny ? main.b.light * smooth(sinks, 0.03, to[1]) : (main.b.light * main.b.full * moonlit * smooth(0, 0.16, to[1])) / gain));
  const topLight = airy ? plus(times(upThere(2, -0.035), 1.05), above, 0.5) : NONE, high = airy ? plus(upThere(8.5, -0.09), above, 0.3) : NONE;
  const cloud = { high: mix(high, times(under, 1.2), shut), lit: mix(topLight, times(under, 1.45), shut), shade: mix(plus(plus(times(zenith, 0.5), horizon, 0.25), topLight, 0.3 * Math.sqrt(up) * (1 - w.dark)), times(under, 0.82), shut) };
  direct = times(direct, past), (above = mix(above, plus(under, above, 0.06), shut)), (above = plus(above, cloud.lit, 0.16 * cover * (1 - shut)));
  const veiled = shut * 0.96;
  (zenith = mix(zenith, times(under, 0.94), veiled)), (horizon = mix(horizon, mix(cloud.shade, under, 0.4), 0.96 * smooth(0.3, 0.9, cover))), (glow = mix(glow, plus(times(under, 1.06), direct, 0.2), veiled));

  // haze, mist and dust: nearer than some kilometres it is what one sees instead of the sky, lit by all there is (and pales a little by what goes from grain to grain)
  const dense = airy ? 3 / Math.max(w.sight, 1) : 0, thins = lerp(0.0004, 0.02, w.lies), thick = 1 - exp(-Math.max(0, 4500 / w.sight - 0.12)), deep = dense / thins, lit = plus(times(above, 0.95), direct, 0.34 * Math.sqrt(up)), white = both(mix(lit, [lumen(lit), lumen(lit), lumen(lit)], tints), mix([1, 1, 1], tone, 0.85));
  // (how much of a night's own light the sky has: less than falls from all of it on the land, or no tree would stand out dark against it; but mist is as light as what it hangs over)
  let over = 0;
  if (airy) {
    over = 1 - exp(-0.55 * Math.max(0, deep - 0.05));
    const left = exp((-0.32 * Math.max(0, deep - 0.05)) / Math.max(to[1], 0.12));
    (horizon = mix(horizon, white, thick)), (glow = mix(glow, plus(times(white, 1.12), both(direct, tone), 0.3), thick)), (zenith = mix(zenith, white, over));
    (above = mix(above, plus(white, direct, 0.1 * up), over * 0.8)), (direct = both(times(direct, left), mix([1, 1, 1], tone, clamp(deep))));
  }

  // under a dark ceiling the edge of the sky, where the clouds end, is what is light, and yellowish beside the slate of what hangs overhead (but not where nobody sees so far)
  const brood = shut * w.dark * w.dark * (1 - thick), slate: P3 = mix([1, 1, 1], [0.6, 0.67, 0.78], brood), rim: P3 = mix([1, 1, 1], [1.45, 1.42, 1.26], brood);
  (zenith = both(zenith, slate)), (horizon = both(horizon, rim)), (glow = both(glow, rim)), (cloud.lit = both(cloud.lit, slate)), (cloud.shade = both(cloud.shade, slate));

  const starry = times(plus(times(STARLIT, dark), DUSK, airy ? smooth(0.03, -0.1, night) * smooth(-0.3, -0.11, night) : 0), 1 - 0.12 * cover * (0.4 + w.dark));

  // (of what takes light from a clean day's view a good part is the air itself, which takes blue six times as fast as red; in mist there is nothing but mist)
  const hue: P3 = dense > 0 ? [0, 1, 2].map((q) => 1 + (Math.min(1, (RAY[1] * p.air) / 1000 / dense) * (RAY[q] - RAY[1])) / RAY[1]) as P3 : [1, 1, 1];
  const told = (c: P3): P3 => times(c, gain), bright = lumen(above) + lumen(direct) * (0.35 + 0.65 * up) + others.reduce((a, x) => a + lumen(x.light) * past * (0.35 + 0.65 * clamp(x.b.to[1])), 0), opens = Math.max(1, pow(1.2 / (bright * gain + lumen(starry) + 1e-4), 0.54 - 0.1 * w.dark * shut)), expose = (7 * opens) / (opens + 6), most = 2.2 / expose, dim = airy ? lerp(0.25, 0.8, over) : 0, rims = airy ? lerp(0.45, 0.85, thick) : 0;
  const seen = lumen(told(above)) + lumen(starry) + lumen(told(direct)) * up, murk = airy ? 1 - smooth(200, 1200, w.sight) : 0, lack = times(STARLIT, (0.9 * Math.max(0, (LEAST * (1 - 0.4 * murk)) / expose - seen)) / lumen(STARLIT)), misty = times(lack, 0.75 * murk);
  return {
    to, sun: told(direct), night: night <= LATE, bodies: bodies.map(({ light: _, ...b }) => b), others: others.map((x) => ({ to: x.b.to, sun: told(times(x.light, past)) })),
    above: plus(plus(told(above), starry), lack), below: plus(both(plus(told(plus(times(direct, up), above)), starry), mix(p.ground, [0.8, 0.83, 0.88], snowy)), lack, FROM_BELOW),
    zenith: plus(told(zenith), starry, dim), horizon: capped(plus(plus(told(horizon), starry, rims), misty), most), glow: capped(plus(plus(told(glow), starry, rims), misty), most), sky: { ...air, gain, most, night: times(starry, dim), edge: plus(times(starry, rims), misty) }, cloud: { lit: capped(plus(told(cloud.lit), starry, 0.35), most), shade: plus(told(cloud.shade), starry, 0.15), high: capped(plus(told(cloud.high), starry, 0.25), most) },
    fog: { color: capped(plus(plus(told(horizon), starry, rims), misty), most), dense, hue, thins }, under: { color: both(told(plus(times(direct, up * 0.9), above)), times(p.tint, 0.9)), dense: 3 / Math.max(1, model.waters.clear), fades: p.fades },
    stars: airy ? dark * (1 - smooth(0.1, 0.95, cover)) * smooth(1500, 9000, w.sight) * (1 - 0.45 * moonlit * pale.reduce((most, b) => Math.max(most, b.full * smooth(0, 0.3, b.to[1])), 0)) : lerp(0.55, 1, dark), aurora: auroraAt(model, s, dark * (1 - smooth(0.2, 0.9, cover)) * smooth(1500, 9000, w.sight)), expose,
  };
}
