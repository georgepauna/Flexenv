// The moment: where the sun stands, what light it gives, the weather, the wind, the waves and what lies on the land.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heightAt, normalAt, plan, waterAt, withWorks, type Heavens, type Land, type Model } from '../src';
import { WORLDS } from '../src/catalogue/worlds';
import { CLOUD_TILE } from '../src/paint/clouds';
import { advance, blend, calmAt, calmOver, EARTH, frozenAt, GUST_GLSL, GUST_LOOP, gustAt, HEAVENS, heavensOf, moonAge, now, puddleAt, skyAt, SKY_GLSL, snowAt, snowLies, snowLine, starsTurn, stateOf, sunAt, sweptBy, swellOf, TRAINS, waveAt, WAVE_GLSL, WAVE_LOOP, waveNormal, waveOver, waveTable, waveTime, WEATHERS, weatherAt, wetAt, type Daylight, type StateLike, type Weather } from '../src/sky';
import { frostTold } from '../src/paint/light';
import { lightOf as paint } from '../src/sky/tint';
import { AIR_GLSL } from '../src/three/shaders';
import { landOf } from './support/lands';

const DEG = 180 / Math.PI, high = (latitude: number, day: number, hour: number, h?: Heavens): number => Math.asin(sunAt(latitude, day, hour, h)[1]) * DEG;
const MIDSUMMER = 171, MIDWINTER = 354.5, SPRING = 78.6, luma = (c: readonly number[]): number => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const modelAt = (latitude: number, more: Partial<Model['climate']> = {}, heavens?: Heavens): Model => {
  const m = structuredClone(plan({ place: 'hills', seed: 3 }).model);
  return { ...m, climate: { ...m.climate, warmth: 10, swing: 8, rain: 0.6, ...more, latitude }, ...(heavens ? { heavens } : {}) };
};
const mild = modelAt(50), lightOf = (hour: number, more: StateLike = {}, m = mild): Daylight => now(m, stateOf(m, { day: MIDSUMMER, hour, weather: 'clear', ...more })).light;

describe('the sun and what goes with it', () => {
  it('stands at noon as high as the latitude and the day have it', () => {
    for (const [latitude, day, want] of [[51.5, MIDSUMMER, 61.9], [51.5, MIDWINTER, 15.1], [51.5, SPRING, 38.5], [0, SPRING, 90], [23.44, MIDSUMMER, 90], [-33.9, MIDWINTER, 79.5], [-33.9, MIDSUMMER, 32.7], [69.6, MIDSUMMER, 43.8]]) expect(Math.abs(high(latitude, day, 12) - want), `${latitude} on ${day}`).toBeLessThan(0.6);
    // from the north it is in the south at noon, and from the south in the north; it comes up in the east
    expect(sunAt(51.5, 100, 12)[2]).toBeGreaterThan(0), expect(sunAt(-33.9, 100, 12)[2]).toBeLessThan(0);
    expect(sunAt(40, 100, 7)[0]).toBeGreaterThan(0.5), expect(sunAt(40, 100, 17)[0]).toBeLessThan(-0.5);
  });
  it('comes up at six when day and night are as long, wherever one is', () => {
    for (const latitude of [-60, -20, 0, 35, 66]) for (const hour of [6, 18]) expect(Math.abs(high(latitude, SPRING, hour)), `${latitude} at ${hour}`).toBeLessThan(0.5);
    // sixteen and a half hours of day at London's midsummer, less at its midwinter
    const long = (day: number): number => Array.from({ length: 1440 }, (_, i) => high(51.5, day, i / 60)).filter((a) => a > 0).length / 60;
    expect(long(MIDSUMMER)).toBeCloseTo(16.4, 0), expect(long(MIDWINTER)).toBeCloseTo(7.7, 0);
  });
  it('never sets on a polar summer day and never comes up on a winter one', () => {
    const all = (day: number): number[] => Array.from({ length: 48 }, (_, i) => high(75, day, i / 2));
    expect(Math.min(...all(MIDSUMMER))).toBeGreaterThan(5), expect(Math.max(...all(MIDWINTER))).toBeLessThan(-5);
  });
  it('is full a fortnight after it is new, the moon', () => {
    const first = moonAge(0, 0), at = (age: number): number => (((age - first + 1) % 1) * 29.530588 + 0.0001), full = lightOf(0, { day: at(0.5) - 0.5, hour: 12 }).bodies.find((b) => b.kind === 'moon')!, fresh = lightOf(0, { day: at(0) - 0.5, hour: 12 }).bodies.find((b) => b.kind === 'moon')!;
    expect(full.full).toBeGreaterThan(0.98), expect(fresh.full).toBeLessThan(0.02);
    expect(Math.abs(moonAge(40 + 29.530588, 0) - moonAge(40, 0))).toBeLessThan(1e-6);
  });
  it('goes among stars that turn with the day', () => {
    const turned = (q: readonly number[], v: readonly number[]): number[] => {
      const [x, y, z, w] = q, t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
      return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
    };
    for (const latitude of [-40, 5, 52]) for (const [day, hour] of [[10, 3], [SPRING, 9.5], [200, 22]]) {
      const m = modelAt(latitude), q = starsTurn(m, { day, hour }), pole = turned(q, [0, 1, 0]);
      expect(Math.hypot(...q)).toBeCloseTo(1, 9);
      // the pole stands in the north as high as the latitude, whatever the hour
      expect(Math.asin(pole[1]) * DEG).toBeCloseTo(latitude, 6), expect(pole[0]).toBeCloseTo(0, 9);
    }
    // on the first of spring the sun is at the stars' own +X
    const m = modelAt(48), s = { day: SPRING, hour: 15 }, x = turned(starsTurn(m, s), [1, 0, 0]);
    sunAt(48, SPRING, 15).forEach((v, i) => expect(Math.abs(v - x[i])).toBeLessThan(0.02));
  });
});

describe('the light of a moment', () => {
  it('is blue overhead at noon, red round a low sun, and paler at the edge', () => {
    const noon = lightOf(12), dusk = lightOf(20.1);
    expect(noon.zenith[2]).toBeGreaterThan(noon.zenith[0] * 1.6), expect(luma(noon.horizon)).toBeGreaterThan(luma(noon.zenith));
    expect(luma(noon.sun)).toBeGreaterThan(0.75), expect(luma(noon.sun)).toBeLessThan(1.05);
    expect(dusk.glow[0]).toBeGreaterThan(dusk.glow[2] * 1.5), expect(dusk.sun[0]).toBeGreaterThan(dusk.sun[2] * 2);
    // the sun is under and the sky is what is left: blue
    const blue = lightOf(21);
    expect(blue.above[2]).toBeGreaterThan(blue.above[0] * 1.3), expect(luma(blue.sun)).toBeLessThan(0.02);
  });
  it('grows from dawn to noon', () => {
    let last = -1;
    for (let hour = 3; hour <= 12; hour += 0.25) {
      const l = lightOf(hour), all = luma(l.sun) * Math.max(l.to[1], 0) * +!l.night + luma(l.above);
      if (hour > 3.3) expect(all, `${hour} h`).toBeGreaterThan(last);
      last = all;
    }
  });
  it('goes from the sun to the moon without a jump', () => {
    for (const m of [mild, modelAt(0), modelAt(66)]) for (const day of [60, MIDSUMMER]) {
      let last: Daylight | undefined;
      // every ten seconds while the sun is low or not long under
      for (let i = 0; i < 24 * 360; i++) {
        const hour = i / 360, up = sunAt(m.climate.latitude, day, hour)[1];
        if (up < -0.3 || up > 0.15) { last = undefined; continue; }
        const l = lightOf(hour, { day }, m);
        if (last) {
          // (the lamp may go over to another body only when it gives no light)
          if (l.to[0] * last.to[0] + l.to[1] * last.to[1] + l.to[2] * last.to[2] < 0.99) expect(luma(l.sun) + luma(last.sun), `${hour} h`).toBeLessThan(0.001);
          for (const k of ['above', 'zenith', 'horizon', 'glow'] as const) expect(Math.abs(luma(l[k]) - luma(last[k])), `${k} at ${hour} h`).toBeLessThan(Math.max(luma(l[k]), 0.03) * 0.08);
          expect(Math.abs(l.expose / last.expose - 1)).toBeLessThan(0.02);
        }
        last = l;
      }
    }
  });
  it('leaves night dark, and still to be seen', () => {
    const day = lightOf(12), full = lightOf(0, { day: MIDSUMMER }), none = lightOf(0, { day: 186 }), shown = (l: Daylight): number => (luma(l.sun) * Math.max(l.to[1], 0) + luma(l.above)) * l.expose;
    expect(full.night).toBe(true), expect(day.night).toBe(false);
    expect(shown(full)).toBeLessThan(shown(day) * 0.35), expect(shown(none)).toBeLessThan(shown(full)), expect(shown(none)).toBeGreaterThan(0.012);
    expect(none.stars).toBeGreaterThan(0.95), expect(full.stars).toBeLessThan(none.stars), expect(day.stars).toBe(0);
    expect(none.expose).toBeGreaterThan(3), expect(none.expose).toBeLessThan(7), expect(day.expose).toBeLessThan(1.1);
  });
  it('leaves no night black: a storm without a moon is still to be played in', () => {
    // (what falls on level ground, as bright as it is shown; grass gives back a tenth of it, and of a hundredth of that a screen makes nothing: at 0.03 a phone drew a wood as its outline and no more)
    const shown = (l: Daylight): number => (luma(l.sun) * Math.max(l.to[1], 0) + luma(l.above)) * l.expose, clear = shown(lightOf(0, { day: 186 }));
    for (const weather of Object.keys(WEATHERS)) for (const [day, hour] of [[186, 0], [MIDSUMMER, 0], [MIDWINTER, 0]]) {
      const l = lightOf(hour, { day, weather });
      expect(shown(l), `${weather} on ${day}`).toBeGreaterThan(WEATHERS[weather].sight < 200 ? 0.08 : 0.13), expect(shown(l), `${weather} on ${day}`).toBeLessThan(0.15);
      // (it is the land that is lit so, and not the sky, or it would be no night)
      const noon = lightOf(12, { day, weather });
      expect(luma(l.zenith) * l.expose, weather).toBeLessThan(0.3 * luma(noon.zenith) * noon.expose), expect(shown(l), weather).toBeLessThan(shown(noon));
      // (what stands in thick mist goes into something as light as itself; in clean air land is darker than the sky it stands before is not)
      if (WEATHERS[weather].sight < 200) expect(luma(l.horizon) / luma(l.above), weather).toBeGreaterThan(0.6);
    }
    expect(shown(lightOf(0, { day: 186, weather: 'storm' }))).toBeLessThan(clear);
  });
  it('goes from one lamp to the next and from hour to hour without a jump, under one moon or several', () => {
    const jumps: string[] = [], told = (l: Daylight): Record<string, number> => ({ stars: l.stars, expose: l.expose / 4, above: luma(l.above) * l.expose, horizon: luma(l.horizon) * l.expose });
    for (const [name, latitude] of [['earth', 50], ['violet', 5], ['ringed', 45]] as const) for (const weather of ['clear', 'fair', 'mist']) for (const day of [54, 100, 186]) {
      const m = modelAt(latitude, {}, name === 'earth' ? undefined : HEAVENS[name]), at = (hour: number): Record<string, number> => told(lightOf(hour, { day, weather }, m));
      let was = at(0);
      for (let i = 1; i <= 480; i++) {
        const is = at(i / 20);
        for (const k in is) if (Math.abs(is[k] - was[k]) > 0.02) {
          // (within a second it is hardly another)
          let lo = (i - 1) / 20, hi = i / 20, a = was[k], b = is[k];
          while (hi - lo > 1 / 3600) { const mid = (lo + hi) / 2, c = at(mid)[k]; Math.abs(c - a) > Math.abs(b - c) ? ((hi = mid), (b = c)) : ((lo = mid), (a = c)); }
          if (Math.abs(b - a) > 0.015) jumps.push(`${name} ${weather} day ${day} hour ${lo.toFixed(3)}: ${k} ${a.toFixed(3)} to ${b.toFixed(3)}`);
        }
        was = is;
      }
    }
    expect(jumps).toEqual([]);
  });
  it('is an even bright grey under a shut sky, and a dark one before a storm', () => {
    const clear = lightOf(12), grey = lightOf(12, { weather: 'overcast' }), storm = lightOf(12, { weather: 'storm' });
    for (const l of [grey, storm]) expect(Math.max(...l.above) / Math.min(...l.above)).toBeLessThan(1.3), expect(luma(l.sun)).toBeLessThan(luma(l.above) * 0.35);
    expect(luma(grey.above)).toBeGreaterThan(luma(clear.above) * 0.8), expect(luma(storm.above)).toBeLessThan(luma(grey.above) * 0.5);
    expect(luma(storm.zenith)).toBeLessThan(luma(storm.horizon));
    // (the light band under a storm is its far edge: where nobody sees so far the sky is one with what falls)
    const white = lightOf(12, { weather: 'blizzard' }), tone = (c: readonly number[]): number => c[2] / c[0];
    expect(tone(storm.horizon)).toBeLessThan(tone(storm.above) * 0.95), expect(Math.abs(tone(white.horizon) / tone(white.above) - 1)).toBeLessThan(0.06), expect(luma(white.horizon) / luma(white.above)).toBeCloseTo(0.95, 1);
    const dust = lightOf(12, { weather: 'sandstorm' });
    // (dust has its colour once, and not that of a sky it has coloured already as well: that is a sweet's)
    const sand = paint(WEATHERS.sandstorm.haze!);
    expect(dust.horizon[0] / dust.horizon[2]).toBeLessThan((sand[0] / sand[2]) * 1.05);
    expect(dust.horizon[0]).toBeGreaterThan(dust.horizon[2] * 1.6), expect(dust.fog.dense).toBeGreaterThan(clear.fog.dense * 50);
  });
  it('fades land into the sky that is behind it', () => {
    for (const hour of [5, 9, 15, 19.5]) {
      const l = lightOf(hour), flat = Math.hypot(l.to[0], l.to[2]), way = [(l.to[0] / flat) * 0.99939, 0.035, (l.to[2] / flat) * 0.99939] as const, near = skyAt(l.sky, [...way]);
      expect(l.fog.color).toEqual(l.horizon);
      near.forEach((v, i) => expect(Math.abs(v - l.glow[i]), `${hour} h`).toBeLessThan(0.05 + 0.15 * v));
    }
  });
  it('has northern lights in the north, by dark, some nights', () => {
    const strong = (latitude: number, hour: number): number[] => { const m = modelAt(latitude); return Array.from({ length: 60 }, (_, i) => lightOf(hour, { day: 330 + i }, m).aurora); }, north = strong(68, 23);
    expect(Math.max(...north)).toBeGreaterThan(0.5), expect(Math.min(...north)).toBeLessThan(0.05), expect(Math.max(...strong(-68, 12))).toBe(0), expect(Math.max(...strong(45, 23))).toBe(0), expect(Math.max(...strong(68, 13))).toBe(0);
  });
  it('has pale blue overhead at sunset and gold only by the sun', () => {
    const l = lightOf(20), to = lightOf(20).to, flat = Math.hypot(to[0], to[2]), towards = skyAt(l.sky, [(to[0] / flat) * 0.995, 0.1, (to[2] / flat) * 0.995]);
    expect(to[1]).toBeGreaterThan(0), expect(to[1]).toBeLessThan(0.06);
    expect(l.zenith[2]).toBeGreaterThan(l.zenith[0] * 2), expect(towards[0]).toBeGreaterThan(towards[2] * 2);
    // (green is never the most of it, wherever one looks, or an evening looks ill)
    for (let hour = 16; hour < 22; hour += 0.25) for (const y of [0.05, 0.3, 0.7, 1]) for (let a = 0; a < 6; a++) {
      const r = Math.sqrt(1 - y * y), c = skyAt(lightOf(hour).sky, [Math.sin(a) * r, y, Math.cos(a) * r]);
      expect(c[1] / Math.max(c[0], c[2]), `${hour} h`).toBeLessThan(1.12);
    }
  });
  it('leaves the highest clouds the sun when the land has lost it', () => {
    const hour = Array.from({ length: 200 }, (_, i) => 19 + i / 60).find((h) => lightOf(h).to[1] < -0.02 && !lightOf(h).night)!, { cloud, sun } = lightOf(hour), day = lightOf(12).cloud, late = lightOf(hour + 1).cloud;
    expect(luma(sun)).toBeLessThan(0.002), expect(cloud.high[0]).toBeGreaterThan(cloud.lit[0] * 2), expect(cloud.high[0]).toBeGreaterThan(cloud.high[2] * 1.5);
    expect(luma(day.high)).toBeGreaterThan(0.9), expect(luma(late.high)).toBeLessThan(luma(cloud.high) / 3);
  });
  it('goes from one sun to another, and from one moon to another, without a jump', () => {
    // two suns whose light crosses as the one goes down and the other is still up; and two moons that cross in the night
    const suns = modelAt(20, {}, heavensOf('twins')), moons = modelAt(30, {}, { ...EARTH, bodies: [EARTH.bodies[0], { id: 'a', kind: 'moon', size: 1, color: '#ffffff', light: 0.03, lag: 10 }, { id: 'b', kind: 'moon', size: 1, color: '#ffeecc', light: 0.03, lag: 14 }] });
    for (const m of [suns, moons]) {
      const all = Array.from({ length: 24 * 360 }, (_, i) => lightOf(i / 360, {}, m)), between = (i: number, k: 'above' | 'horizon' | 'glow'): number => Math.abs(luma(all[i][k]) - luma(all[i - 1][k])) / Math.max(luma(all[i].above), luma(all[i - 1].above));
      let turned = 0;
      for (let i = 2; i < all.length - 1; i++) {
        const l = all[i], last = all[i - 1];
        if (l.to[0] * last.to[0] + l.to[1] * last.to[1] + l.to[2] * last.to[2] < 0.99) turned++, expect(Math.max(luma(l.sun), luma(last.sun)), `the lamp at ${i / 360} h`).toBeLessThan(0.05 * luma(l.above));
        // (a step ten seconds long is no greater than those beside it, however fast the light comes up)
        for (const k of ['above', 'horizon', 'glow'] as const) expect(between(i, k), `${k} at ${i / 360} h`).toBeLessThan(0.01 + 1.5 * Math.max(between(i - 1, k), between(i + 1, k)));
      }
      expect(turned).toBeGreaterThan(1);
    }
  });
  it('is right for other worlds', () => {
    const at = (name: string, hour: number, latitude = 20): Daylight => { const m = modelAt(latitude, {}, heavensOf(name)); return lightOf(hour, { day: 50 }, m); };
    const bare = at('airless', 11);
    expect(luma(bare.zenith)).toBe(0), expect(bare.fog.dense).toBe(0), expect(bare.stars).toBeGreaterThan(0.5), expect(luma(bare.sun)).toBeGreaterThan(0.9), expect(luma(bare.above)).toBeLessThan(0.02);
    expect(at('twins', 12).others.length).toBe(1), expect(at('ringed', 3).bodies.some((b) => b.rings)).toBe(true);
    expect(at('locked', 3).to).toEqual(at('locked', 15).to);
    // its own colours by day
    const rust = at('rust', 12), violet = at('violet', 12);
    expect(rust.zenith[0]).toBeGreaterThan(rust.zenith[2] * 1.3), expect(violet.zenith[2]).toBeGreaterThan(violet.zenith[1] * 1.4);
    expect(() => heavensOf('nowhere')).toThrow(/there are earth/), expect(heavensOf({ hours: 10 }).tilt).toBe(EARTH.tilt);
  });
  it('is there without a sun: a hollow world has its own bodies or none, and is dark and not broken', () => {
    const rock = { ...EARTH.bodies[1], id: 'glow', kind: 'planet' as const, light: 0.06, fixed: [0, 0.8, -0.6] as [number, number, number] };
    for (const bodies of [[], [rock]]) for (const hour of [0, 12]) {
      const m = modelAt(20, {}, { ...EARTH, bodies }), l = lightOf(hour, {}, m), noon = lightOf(12);
      for (const v of [...l.sun, ...l.above, ...l.below, ...l.zenith, ...l.horizon, ...l.cloud.lit, l.expose]) expect(v).toBeGreaterThanOrEqual(0);
      // (as dark as a night is, as the eye sees it that has opened to it)
      expect(l.night).toBe(true), expect(luma(l.zenith)).toBeLessThan(0.1 * luma(noon.zenith)), expect(luma(l.above) * l.expose).toBeLessThan(0.15), expect(luma(l.above)).toBeGreaterThan(0), expect(luma(l.sun) > 0).toBe(!!bodies.length);
    }
  });
  it('is a number at any time and place', () => {
    for (const h of [undefined, ...Object.values(HEAVENS)]) for (const latitude of [-90, -23.44, 0, 23.44, 90]) {
      const m = modelAt(latitude, {}, h);
      for (const day of [0, 80, MIDSUMMER, 355]) for (const hour of [0, 6, 12, 18]) for (const weather of ['clear', 'storm', 'fog']) {
        const l = lightOf(hour, { day, weather }, m);
        for (const v of [...l.sun, ...l.above, ...l.below, ...l.zenith, ...l.horizon, ...l.glow, ...l.cloud.lit, ...l.cloud.shade, ...l.under.color, l.expose, l.stars]) if (!(v >= 0 && v < 20)) throw new Error(`${v} at ${latitude}, day ${day}, ${hour} h, ${weather}`);
      }
    }
  });
});

describe('the weather', () => {
  it('knows every weather a world names', () => {
    for (const w of WORLDS) for (const [id] of w.weather) expect(WEATHERS[id], `${id} of ${w.id}`).toBeDefined();
    expect(() => stateOf(mild, { weather: 'frogs' })).toThrow(/there are clear/);
  });
  it('says what is wrong with a state, in place of a black picture', () => {
    const w = WEATHERS.fair;
    expect(() => stateOf(mild, { hour: NaN })).toThrow(/hour/), expect(() => stateOf(mild, { weather: { cloud: 1 } as Weather })).toThrow(/`dark` is a number/), expect(() => stateOf(mild, { weather: { ...w, haze: '#fff' } })).toThrow(/#rrggbb/);
    // (what is not said is left as it was; and black smoke is a haze like another)
    expect(stateOf(mild, { hour: undefined, time: undefined })).toEqual(stateOf(mild)), expect(luma(lightOf(12, { weather: { ...w, haze: '#000000', sight: 300 } }).above)).toBeGreaterThan(0);
    expect(blend({ ...w, sight: 0 }, w, 0.5).sight).toBeGreaterThan(0);
  });
  it('goes over from one to another', () => {
    const a = WEATHERS.rain, b = WEATHERS.sandstorm;
    expect(blend(a, b, 0)).toEqual(a), expect(blend(a, b, 1)).toEqual(b);
    let last = a;
    for (let t = 0.01; t <= 1.0001; t += 0.01) {
      const w = blend(a, b, Math.min(t, 1));
      if (w.falls !== last.falls) expect(w.hard + last.hard).toBeLessThan(0.05);
      else expect(Math.abs(w.hard - last.hard)).toBeLessThan(0.05);
      expect(Math.abs(w.cloud - last.cloud)).toBeLessThan(0.02), expect(Math.abs(Math.log(w.sight / last.sight))).toBeLessThan(0.05);
      last = w;
    }
  });
  it('brings the light over with it, whatever falls: snow whitens the ground a little at a time', () => {
    const names = Object.keys(WEATHERS), shown = (l: Daylight, k: 'sun' | 'above' | 'below' | 'horizon' | 'zenith'): number => luma(l[k]) * l.expose;
    for (const a of names) for (const b of names) if (a !== b && (WEATHERS[a].falls === 'snow') !== (WEATHERS[b].falls === 'snow')) for (const t of [0.25, 0.4995, 0.9]) {
      const [l, next] = [t, t + 0.001].map((q) => lightOf(12, { weather: blend(WEATHERS[a], WEATHERS[b], q) }));
      for (const k of ['sun', 'above', 'below', 'horizon', 'zenith'] as const) expect(Math.abs(shown(l, k) - shown(next, k)), `${k}, ${a} to ${b}`).toBeLessThan(0.02);
    }
  });
  it('lets one see as far as such weather does', () => {
    // how much of a dark hill is gone at so many metres
    const gone = (weather: string, far: number): number => 1 - Math.exp(-lightOf(12, { weather }).fog.dense * far);
    expect(gone('clear', 5000)).toBeLessThan(0.25), expect(gone('clear', 40000)).toBeLessThan(0.9), expect(gone('fair', 5000)).toBeLessThan(0.35), expect(gone('fair', 40000)).toBeGreaterThan(0.8);
    expect(gone('haze', 10000)).toBeGreaterThan(0.9), expect(gone('mist', 1000)).toBeGreaterThan(0.9), expect(gone('fog', 100)).toBeGreaterThan(0.9), expect(gone('fog', 5)).toBeLessThan(0.2);
    // (clean air takes blue first, mist takes all alike)
    const { hue } = lightOf(12).fog, thick = lightOf(12, { weather: 'fog' }).fog.hue;
    expect(hue[0]).toBeLessThan(0.9), expect(hue[2]).toBeGreaterThan(1.3), thick.forEach((v) => expect(v).toBeCloseTo(1, 1));
    for (const [a, b] of [['clear', 'fair'], ['fair', 'cloudy'], ['cloudy', 'overcast'], ['overcast', 'rain'], ['rain', 'downpour'], ['mist', 'fog']]) expect(WEATHERS[a].sight).toBeGreaterThan(WEATHERS[b].sight);
  });
  it('wanders by itself, without a jump and the same for everybody', () => {
    let last: Weather | undefined;
    const seen = new Set<string>();
    for (let i = 0; i < 40 * 144; i++) {
      const w = weatherAt(mild, 100 + Math.floor(i / 144), (i % 144) / 6);
      seen.add(w.falls);
      if (last) {
        for (const k of ['cloud', 'dark', 'gusts', 'lies'] as const) if (Math.abs(w[k] - last[k]) > 0.13) throw new Error(`${k} jumps from ${last[k]} to ${w[k]}`);
        if (Math.abs(Math.log(w.sight / last.sight)) > 0.6) throw new Error(`sight jumps from ${last.sight} to ${w.sight}`);
        if (w.falls !== last.falls && w.hard + last.hard > 0.3) throw new Error(`${last.falls} turns to ${w.falls}`);
      }
      last = w;
    }
    expect(seen.has('rain') && seen.has('none')).toBe(true), expect(weatherAt(mild, 107, 9)).toEqual(weatherAt(structuredClone(mild), 107, 9));
  });
  it('brings the same clouds back after a hundred maps of wind, at every scale they are looked at', () => {
    const text = readFileSync(new URL('../src/three/clouds.ts', import.meta.url), 'utf8'), whole = (v: number): number => Math.abs(v - Math.round(v)), tile = CLOUD_TILE / 1000;
    const maps = [...text.matchAll(/uCloudDrift \* ([\d.]+)/g)].map((m) => Number(m[1])), blocks = [...text.matchAll(/uCloudBlock, p \/ ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(maps.length).toBeGreaterThan(4), expect(blocks.length).toBe(3);
    for (const k of maps) expect(whole(k * 100), `drift * ${k}`).toBeLessThan(1e-9);
    for (const k of blocks) expect(whole((tile * 100) / k), `p / ${k}`).toBeLessThan(1e-9);
  });
  it('is as wet and as cold as the climate', () => {
    const share = (m: Model, from: number, what: string[]): number => { let n = 0; for (let i = 0; i < 1600; i++) n += +what.includes(weatherAt(m, from + i / 16, (i % 16) * 1.5).falls); return n / 1600; };
    const dry = modelAt(28, { warmth: 25, rain: 0.04 }), wet = modelAt(5, { warmth: 26, swing: 1, rain: 0.9 }), cold = modelAt(64, { warmth: -2, swing: 13, rain: 0.6 });
    expect(share(dry, 0, ['rain'])).toBeLessThan(0.06), expect(share(wet, 0, ['rain'])).toBeGreaterThan(0.25), expect(share(wet, 0, ['snow'])).toBe(0);
    expect(share(cold, 330, ['snow'])).toBeGreaterThan(0.12), expect(share(cold, 330, ['rain'])).toBeLessThan(0.02), expect(share(cold, 150, ['snow'])).toBeLessThan(0.02);
  });
});

/** Runs the text of a shader as far as these three need it, so that what is written twice is checked to be the same twice. */
type Value = number | number[] | boolean;
type Env = Record<string, Value>;
type Run = (e: Env) => Value;
class Out {
  readonly value: Value | undefined;
  constructor(value: Value | undefined) {
    this.value = value;
  }
}
function glsl(source: string, uniforms: Env): Record<string, (...a: Value[]) => Value[]> {
  const t = [...source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').matchAll(/\d+\.?\d*(?:e[-+]?\d+)?|[A-Za-z_]\w*|[-+*/<>=!]=|&&|\|\||\+\+|\S/g)].map((m) => m[0]), types = /^(float|int|vec[234]|void|bool)$/;
  let i = 0;
  const made: Record<string, (...a: Value[]) => Value[]> = {}, take = (want?: string): string => { if (want && t[i] !== want) throw new Error(`"${want}" wanted before ${t.slice(i, i + 8).join(' ')}`); return t[i++]; }, has = (x: string): boolean => t[i] === x && !!++i;
  const each = (a: Value, b: Value, f: (x: number, y: number) => number): Value => (Array.isArray(a) ? a.map((v, k) => f(v, Array.isArray(b) ? b[k] : +b)) : Array.isArray(b) ? b.map((v) => f(+a, v)) : f(+a, +b));
  const two: Record<string, (a: Value, b: Value) => Value> = { '+': (a, b) => each(a, b, (x, y) => x + y), '-': (a, b) => each(a, b, (x, y) => x - y), '*': (a, b) => each(a, b, (x, y) => x * y), '/': (a, b) => each(a, b, (x, y) => x / y), '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '&&': (a, b) => !!a && !!b, '||': (a, b) => !!a || !!b };
  const one = (f: (x: number) => number) => (a: Value): Value => (Array.isArray(a) ? a.map(f) : f(+a)), max = (a: Value, b: Value): Value => each(a, b, Math.max), min = (a: Value, b: Value): Value => each(a, b, Math.min), vec = (n: number) => (...a: Value[]): Value => { const v = a.flat() as number[]; return v.length === 1 ? Array(n).fill(v[0]) : v; };
  const own: Record<string, (...a: Value[]) => Value> = { sin: one(Math.sin), cos: one(Math.cos), exp: one(Math.exp), abs: one(Math.abs), length: (a) => Math.hypot(...(a as number[])), sqrt: one(Math.sqrt), float: (a) => a, vec2: vec(2), vec3: vec(3), vec4: vec(4), max, min, pow: (a, b) => each(a, b, Math.pow), clamp: (a, lo, hi) => min(max(a, lo), hi), mix: (a, b, k) => two['+'](two['*'](a, two['-'](1, k)), two['*'](b, k)), dot: (a, b) => (a as number[]).reduce((s, v, k) => s + v * (b as number[])[k], 0) };
  const rank: Record<string, number> = { '||': 1, '&&': 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '+': 4, '-': 4, '*': 5, '/': 5 };
  const unit = (): Run => {
    let x: Run;
    const w = take();
    if (w === '(') (x = expr()), take(')');
    else if (w === '-') { const y = unit(); return (e) => two['*'](y(e), -1); }
    else if (/^\d/.test(w)) x = () => Number(w);
    else if (has('(')) {
      const args: Run[] = [], names: string[] = [];
      while (!has(')')) names.push(t[i]), args.push(expr()), has(',');
      x = (e) => {
        if (own[w]) return own[w](...args.map((a) => a(e)));
        const [value, ...outs] = made[w](...args.map((a) => a(e)));
        outs.forEach((v, k) => v !== undefined && set(e, names[k], v));
        return value;
      };
    } else x = (e) => e[w];
    for (;;) {
      if (has('.')) { const f = [...take()].map((c) => 'xyzwrgba'.indexOf(c) % 4), y = x; x = (e) => (f.length > 1 ? f.map((k) => (y(e) as number[])[k]) : (y(e) as number[])[f[0]]); }
      else if (has('[')) { const k = expr(), y = x; take(']'), (x = (e) => (y(e) as unknown as Value[])[k(e) as number]); }
      else return x;
    }
  };
  const binary = (least: number): Run => {
    let a = unit();
    while (rank[t[i]] >= least) { const o = take(), b = binary(rank[o] + 1), l = a; a = (e) => two[o](l(e), b(e)); }
    return a;
  };
  const expr = (): Run => {
    const name = t[i], o = t[i + 1];
    if (/^[-+*]?=$/.test(o)) { i += 2; const v = expr(); return (e) => { const got = v(e); return set(e, name, o === '=' ? got : two[o[0]](e[name], got)); }; }
    const a = binary(1);
    if (!has('?')) return a;
    const yes = expr();
    take(':');
    const no = expr();
    return (e) => (a(e) ? yes(e) : no(e));
  };
  const set = (e: Env, name: string, v: Value): Value => { let at = e; while (at && !Object.hasOwn(at, name)) at = Object.getPrototypeOf(at) as Env; (at ?? e)[name] = v; return v; };
  const line = (): Run => {
    if (has('{')) { const all: Run[] = []; while (!has('}')) all.push(line()); return (up) => { const e = Object.create(up) as Env; for (const s of all) s(e); return 0; }; }
    if (has('if')) { take('('); const c = expr(); take(')'); const yes = line(), no = has('else') ? line() : undefined; return (e) => (c(e) ? yes(e) : (no?.(e) ?? 0)); }
    if (has('for')) {
      take('('); const first = line(), c = expr(); take(';'); const name = take(); take('++'), take(')'); const body = line();
      return (up) => { const e = Object.create(up) as Env; for (first(e); c(e); e[name] = (e[name] as number) + 1) try { body(e); } catch (x) { if (x === 'break') break; throw x; } return 0; };
    }
    if (has('break')) { take(';'); return () => { throw 'break'; }; }
    if (has('return')) { const v = t[i] === ';' ? () => 0 : expr(); take(';'); return (e) => { throw new Out(v(e)); }; }
    if (types.test(t[i])) {
      take();
      const parts: [string, Run | undefined][] = [];
      do parts.push([take(), has('=') ? expr() : undefined]); while (has(','));
      take(';');
      return (e) => { for (const [n, v] of parts) e[n] = v ? v(e) : 0; return 0; };
    }
    const all = [expr()];
    while (has(',')) all.push(expr());
    take(';');
    return (e) => { for (const s of all) s(e); return 0; };
  };
  while (i < t.length) {
    if (has('uniform')) { while (!has(';')) i++; continue; }
    take();
    const name = take(), args: { name: string; out: boolean }[] = [];
    take('(');
    while (!has(')')) { const out = has('out'); take(), args.push({ name: take(), out }), has(','); }
    const body = line();
    made[name] = (...a) => {
      const e = Object.assign(Object.create(uniforms) as Env, Object.fromEntries(args.map((x, k) => [x.name, a[k]])));
      let value: Value = 0;
      try { body(e); } catch (x) { if (!(x instanceof Out)) throw x; value = x.value ?? 0; }
      return [value, ...args.map((x) => (x.out ? e[x.name] : undefined) as Value)];
    };
  }
  return made;
}

describe('the wind and the waves', () => {
  const blown = (speed: number, more: StateLike = {}) => now(mild, stateOf(mild, { weather: 'fair', wind: { to: [0.6, 0.8], speed }, ...more }));
  it('blows in gusts that travel with it', () => {
    const n = blown(12, { weather: 'storm', run: 1000 }), all = Array.from({ length: 4000 }, (_, i) => gustAt(n, (i % 64) * 23, Math.floor(i / 64) * 29)), mean = all.reduce((a, b) => a + b) / all.length;
    expect(mean).toBeGreaterThan(0.9), expect(mean).toBeLessThan(1.1), expect(Math.min(...all)).toBeGreaterThan(0), expect(Math.max(...all)).toBeGreaterThan(1.35);
    // what is here now is so many metres on when the air has gone so far
    const later = blown(12, { weather: 'storm', run: 1050 });
    expect(gustAt(later, 7 + 0.6 * 50, 9 + 0.8 * 50)).toBeCloseTo(gustAt(n, 7, 9), 9);
    expect(gustAt(blown(12, { run: 1000 + GUST_LOOP }), 7, 9)).toBeCloseTo(gustAt(blown(12, { run: 1000 }), 7, 9), 8);
  });
  it('is as strong as country and weather have it', () => {
    const speed = (weather: string): number => now(mild, stateOf(mild, { weather })).wind.speed;
    expect(speed('fog')).toBeLessThan(speed('fair')), expect(speed('gale')).toBeGreaterThan(speed('fair') * 2), expect(speed('storm')).toBeGreaterThan(9);
  });
  it('makes a sea as high as such a wind does', () => {
    const height = (speed: number): number => {
      const n = blown(speed, { time: 77 });
      let sum = 0;
      for (let i = 0; i < 20000; i++) sum += waveAt(n, ((i * 7919) % 20011) * 1.7, ((i * 104729) % 20021) * 1.3) ** 2;
      return 4 * Math.sqrt(sum / 20000);
    };
    // four times the spread is the height of the greatest third
    expect(Math.abs(height(10) - 1.5)).toBeLessThan(0.2), expect(Math.abs(height(20) - 5)).toBeLessThan(0.6), expect(height(1)).toBeLessThan(0.35);
    for (let s = 1; s < 25; s++) expect(height(s + 1)).toBeGreaterThan(height(s));
  });
  it('goes round without a jump, and none when the wind changes', () => {
    const a = blown(11, { time: 599.99 }), b = blown(11, { time: 600.01 }), c = blown(11, { time: 0.01 }), d = blown(11.01, { time: 599.99 });
    for (let i = 0; i < 50; i++) {
      const x = i * 13.7, z = i * -9.1;
      expect(Math.abs(waveAt(a, x, z) - waveAt(b, x, z))).toBeLessThan(0.08), expect(waveAt(b, x, z)).toBeCloseTo(waveAt(c, x, z), 4), expect(Math.abs(waveAt(a, x, z) - waveAt(d, x, z))).toBeLessThan(0.02);
    }
    expect(Math.abs(waveAt(blown(11, { time: 1e7 }), 5, 5) - waveAt(blown(11, { time: 1e7 % WAVE_LOOP }), 5, 5))).toBeLessThan(1e-4);
  });
  it('runs as deep water lets it, in whole turns of its loop, the longest first', () => {
    const s = swellOf(mild, { speed: 8 }), other = swellOf(mild, { speed: 19 });
    expect(s.k.length).toBe(TRAINS), expect(other.k).toBe(s.k), expect(other.way).toBe(s.way);
    for (let i = 0; i < TRAINS; i++) {
      expect((s.w[i] * s.w[i]) / s.k[i]).toBeCloseTo(9.81, 3), expect(Math.hypot(s.way[i * 2], s.way[i * 2 + 1])).toBeCloseTo(1, 5);
      const turns = (s.w[i] * WAVE_LOOP) / (2 * Math.PI);
      expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-3);
      if (i) expect(s.k[i]).toBeGreaterThan(s.k[i - 1]);
    }
  });
  it('leans as it is steep', () => {
    const n = blown(12, { time: 31 }), e = 0.01;
    for (let i = 0; i < 40; i++) {
      const x = i * 5.3, z = i * 3.1, [a, b, c] = waveNormal(n, x, z, 0.3);
      expect(-a / b).toBeCloseTo((waveAt(n, x + e, z, 0.3) - waveAt(n, x - e, z, 0.3)) / (2 * e), 3), expect(-c / b).toBeCloseTo((waveAt(n, x, z + e, 0.3) - waveAt(n, x, z - e, 0.3)) / (2 * e), 3), expect(Math.hypot(a, b, c)).toBeCloseTo(1, 9);
    }
  });
  it('carries what is in the air on as hard as its gusts blow, and is back where it was after a whole loop of them', () => {
    const wind = (run: number) => blown(12, { weather: 'storm', run }).wind, h = 0.01;
    for (let run = 3; run < GUST_LOOP; run += 97.3) expect(1 + (sweptBy(wind(run + h))[0] - sweptBy(wind(run - h))[0]) / (2 * h)).toBeCloseTo(sweptBy(wind(run))[1], 4);
    expect(sweptBy(wind(700 + GUST_LOOP))[0]).toBeCloseTo(sweptBy(wind(700))[0], 8), expect(sweptBy({ ...wind(700), gusts: 0 })).toEqual([0, 1]);
  });
  it('is the same in a shader: gusts and waves', () => {
    const n = blown(13, { weather: 'storm', run: 9123.4, time: 432.1 }), { gustAt: gust } = glsl(GUST_GLSL, {}), table = waveTable(n.swell);
    const wave = glsl(WAVE_GLSL, { uWaves: Array.from({ length: TRAINS }, (_, i) => [...table.slice(i * 4, i * 4 + 4)]) as unknown as Value, uWaveTime: waveTime(n), uWaveCount: TRAINS });
    for (let i = 0; i < 60; i++) {
      const x = i * 17.3 - 400, z = 250 - i * 11.9, calm = (i % 5) / 5, [y, dx, dz] = wave.waveAt(x, z, calm)[0] as number[], [a, b, c] = waveNormal(n, x, z, calm);
      expect(gust(x, z, ...n.wind.to, n.wind.run % GUST_LOOP, n.wind.gusts)[0]).toBeCloseTo(gustAt(n, x, z), 9);
      expect(Math.abs(y - waveAt(n, x, z, calm))).toBeLessThan(1e-4), expect(Math.abs(dx + a / b)).toBeLessThan(1e-4), expect(Math.abs(dz + c / b)).toBeLessThan(1e-4);
      expect(wave.calmAt(i / 9, 0.7)[0]).toBeCloseTo(calmAt(i / 9, 0.7), 12);
    }
  });
  it('has as much air before a camera without perspective as before one that stands where it seems to: it hung kilometres off, and all was mist', () => {
    const text = AIR_GLSL.slice(AIR_GLSL.indexOf('float airGone('), AIR_GLSL.indexOf('vec3 throughAir(')), stands = /^#define STANDS (.*)$/m.exec(AIR_GLSL)![1], { fog } = lightOf(12, { weather: 'fair' });
    const gone = (more: Env, place: number[]): number => glsl(text.replace(/\bSTANDS\b/g, stands), { uFog: [fog.dense, fog.thins], uFogFloor: 0, uGrade: [1, 1, 1, 1], uUnder: [0, 0, 0], ...more }).airGone(place)[0] as number, eye = [40, 70, 10];
    for (const place of [[0, 0, 0], [-90, 12, 30], [300, 3, -200]]) {
      const near = gone({ isOrthographic: false, cameraPosition: eye, uStands: [0, 0, 0] }, place), flat = gone({ isOrthographic: true, cameraPosition: [2300, 4000, 600], uStands: eye }, place);
      expect(flat).toBe(near), expect(near).toBeGreaterThan(0), expect(near).toBeLessThan(0.1);
    }
  });
  it('is the same in a shader: the sky', () => {
    for (const heavens of [undefined, HEAVENS.twins]) for (const hour of [5, 12, 18.5, 20.7]) {
      const m = modelAt(45, {}, heavens), { sky } = lightOf(hour, { weather: 'fair' }, m), none = [0, 0, 0], s = glsl(SKY_GLSL, { uSkyRay: sky.ray, uSkyMie: sky.mie, uSkyLost: sky.lost, uSkyNight: sky.night, uSkyEdge: sky.edge, uOwnDay: sky.own?.day ?? none, uOwnEdge: sky.own?.edge ?? none, uOwnDusk: sky.own?.dusk ?? none, uSkyMore: [sky.ozone, sky.gain, sky.own?.low ?? 0, sky.own ? 1 : 0], uSkyMost: sky.most });
      for (let i = 0; i < 12; i++) {
        const y = (i % 4) / 3.2, a = i * 0.9, r = Math.sqrt(1 - y * y), way = [Math.cos(a) * r, y, Math.sin(a) * r] as [number, number, number];
        let sum: number[] = none;
        for (const { to, light } of sky.lights) {
          const [, , , , ray, mist, even] = s.airAlong(way, to, light, none, none, none), c = s.airPhase(ray, mist, even, to[0] * way[0] + to[1] * way[1] + to[2] * way[2])[0] as number[];
          sum = sum.map((v, k) => v + c[k]);
        }
        const got = s.skyTold(sum, way, sky.lights[0]?.to ?? way)[0] as number[], want = skyAt(sky, way);
        got.forEach((v, k) => expect(Math.abs(v - want[k]), `${hour} h`).toBeLessThan(0.002 + want[k] * 0.004));
      }
    }
  });
});

describe('what lies on the land', () => {
  const norse = landOf({ world: 'norse', place: 'hills', seed: 2, size: 1024 }), warm = landOf({ place: 'hills', seed: 3 }), at = (land: Land, s: StateLike) => now(land.model, stateOf(land.model, { weather: 'fair', ...s }));
  const places = (land: Land, n = 40): [number, number][] => Array.from({ length: n * n }, (_, i) => [((i % n) / n - 0.49) * land.model.size[0], (Math.floor(i / n) / n - 0.49) * land.model.size[1]]);
  it('has snow in winter where it is cold, and nowhere else', () => {
    const cold = modelAt(62, { warmth: 2, swing: 11, rain: 0.6 }), snow = (m: Model, day: number): number => { const { lying } = now(m, stateOf(m, { day, weather: 'fair' })); return lying.line < 50 ? lying.snow : 0; };
    expect(snow(cold, 50)).toBeGreaterThan(0.35), expect(snow(cold, 135)).toBe(0), expect(snow(cold, 200)).toBe(0), expect(snow(cold, 330)).toBeLessThan(snow(cold, 45));
    // turned over in the south, and never by the equator but on the tops
    const south = modelAt(-62, { warmth: 2, swing: 11, rain: 0.6 }), hot = modelAt(3, { warmth: 26, swing: 2, rain: 0.8 });
    expect(snow(south, 230)).toBeGreaterThan(0.35), expect(snow(south, 40)).toBe(0), expect(snowLine(hot, 20)).toBeGreaterThan(3500);
    // higher, longer
    expect(snowLine(cold, 160)).toBeGreaterThan(snowLine(cold, 120)), expect(snowLine(cold, 120)).toBeGreaterThan(snowLine(cold, 60));
  });
  it('keeps the frost it is told, and lets the sun take it', () => {
    const told = (s: StateLike) => frostTold(at(warm, { day: 100, ...s }));
    expect(told({ hour: 12 })[0]).toBe(0), expect(stateOf(warm.model, {})).not.toHaveProperty('frost'), expect(told({ hour: 12, frost: 0.6 })[0]).toBe(0.6), expect(told({ hour: 12, frost: 3 })[0]).toBe(1);
    expect(advance(warm.model, stateOf(warm.model, { frost: 0.4 }), 5).frost).toBe(0.4);
    // at noon it goes, at night it stays, and under a shut sky nearly so
    expect(told({ hour: 12, frost: 1, weather: 'clear' })[1]).toBeGreaterThan(0.9), expect(told({ hour: 0, frost: 1, weather: 'clear' })[1]).toBe(0), expect(told({ hour: 12, frost: 1, weather: 'rain' })[1]).toBeLessThan(0.2);
  });
  it('knows the seasons of both halves of a planet', () => {
    const year = (latitude: number, day: number): number => now(modelAt(latitude), stateOf(mild, { day })).lying.year;
    expect(Math.floor(year(50, 200))).toBe(1), expect(Math.floor(year(50, 20))).toBe(3), expect(Math.floor(year(-50, 200))).toBe(3), expect(Math.floor(year(-50, 20))).toBe(1);
    expect(year(2, 20)).toBe(year(2, 200));
  });
  it('lies on level ground and not on cliffs, water or in summer', () => {
    const winter = at(norse, { day: 45 }), summer = at(norse, { day: 200 });
    let deep = 0, level = 0;
    for (const [x, z] of places(norse)) {
      const s = snowAt(norse, x, z, winter), up = normalAt(norse, x, z)[1], w = waterAt(norse, x, z, winter);
      if (up < 0.6) expect(s).toBe(0);
      if (w && frozenAt(norse, x, z, winter) <= 0) expect(s).toBe(0);
      if (!w && up > 0.95) (deep += s), level++;
      if (heightAt(norse, x, z) < 400) expect(snowAt(norse, x, z, summer)).toBe(0);
    }
    expect(deep / level).toBeGreaterThan(0.15);
    // a mesh that has its height and slope already is told the same
    const [x, z] = places(norse).find(([a, b]) => !waterAt(norse, a, b) && normalAt(norse, a, b)[1] > 0.9)!;
    expect(snowLies(norse, x, z, heightAt(norse, x, z), normalAt(norse, x, z)[1], winter)).toBeCloseTo(snowAt(norse, x, z, winter), 9);
  });
  it('keeps off what has a roof', () => {
    const dry = places(norse).find(([x, z]) => !waterAt(norse, x, z) && normalAt(norse, x, z)[1] > 0.97)!, [x, z] = dry, y = heightAt(norse, x, z);
    const { land } = withWorks(norse, [{ id: 'roof', kind: 'cover', outline: [[x - 6, z - 6], [x + 6, z - 6], [x + 6, z + 6], [x - 6, z + 6]], y: y - 1, height: 8 }]), winter = at(land, { day: 45 }), rain = at(land, { day: 200, weather: 'rain' });
    expect(snowAt(land, x, z, winter)).toBe(0), expect(snowAt(norse, x, z, at(norse, { day: 45 }))).toBeGreaterThan(0.05), expect(snowAt(land, x + 20, z, winter) + snowAt(land, x - 20, z, winter) + snowAt(land, x, z + 20, winter)).toBeGreaterThan(0);
    expect(wetAt(land, x, z, rain)).toBeLessThan(wetAt(norse, x, z, rain));
  });
  it('freezes still water in a hard winter, from the shores inwards', () => {
    const frost = at(norse, { day: 45, ice: 0.3 }), wet = places(norse, 90).map(([x, z]) => ({ x, z, w: waterAt(norse, x, z) })).filter((p) => p.w);
    expect(wet.length).toBeGreaterThan(5);
    for (const { x, z } of wet) expect(frozenAt(norse, x, z, at(norse, { day: 200 }))).toBe(0);
    for (const { x, z, w } of wet) if (frozenAt(norse, x, z, frost) > 0.02) expect(waveOver(norse, x, z, frost), w!.kind).toBe(0);
    const mildest = at(warm, { day: 30, ice: 0.12 }), lake = places(warm, 90).map(([x, z]) => ({ x, z, w: waterAt(warm, x, z) })).filter((p) => p.w?.kind === 'lake');
    for (const { x, z, w } of lake) if (w!.depth < 0.3) expect(frozenAt(warm, x, z, mildest)).toBeGreaterThan(0.1);
  });
  it('is wet in the rain, with puddles where it is level', () => {
    const rain = at(warm, { weather: 'downpour' }), sun = at(warm, { weather: 'clear' }), land = places(warm).filter(([x, z]) => !waterAt(warm, x, z));
    let pools = 0;
    for (const [x, z] of land) {
      expect(wetAt(warm, x, z, rain)).toBeGreaterThan(0.6), expect(puddleAt(warm, x, z, sun)).toBe(0);
      const p = puddleAt(warm, x, z, rain);
      if (p > 0) pools++, expect(normalAt(warm, x, z)[1]).toBeGreaterThan(0.969);
    }
    expect(pools).toBeGreaterThan(0), expect(pools).toBeLessThan(land.length * 0.7);
  });
  it('has no puddle on a slope', () => {
    const rain = now(warm.model, stateOf(warm.model, { day: 200, weather: 'downpour' }));
    let steep = 0, wet = 0;
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 0.618) % 1 - 0.5) * 900, z = ((i * 0.7549) % 1 - 0.5) * 900, up = normalAt(warm, x, z)[1], p = puddleAt(warm, x, z, rain);
      if (p > 0) wet++, expect(Math.acos(up) * DEG).toBeLessThan(4);
      if (Math.acos(up) * DEG > 4) steep++;
    }
    expect(wet).toBeGreaterThan(20), expect(steep).toBeGreaterThan(1000);
  });
  it('lets lava and tar hardly heave', () => {
    const lake = warm.lakes.length ? warm : landOf({ place: 'lakeland', seed: 3 }), at = Array.from({ length: 20000 }, (_, i) => [((i * 0.618) % 1 - 0.5) * lake.model.size[0], ((i * 0.7549) % 1 - 0.5) * lake.model.size[1]] as const).find(([x, z]) => (waterAt(lake, x, z)?.depth ?? 0) > 2)!;
    expect(at).toBeDefined();
    for (const of of ['lava', 'tar'] as const) {
      const thick: Land = { ...lake, model: { ...lake.model, waters: { ...lake.model.waters, of } } };
      expect(waterAt(thick, ...at)!.liquid).toBe(of), expect((1 - calmOver(thick, ...at)) / (1 - calmOver(lake, ...at))).toBeCloseTo(0.06, 5);
    }
  });
  it('lets a lake lie calmer than the sea', () => {
    const lake = places(warm, 90).find(([x, z]) => waterAt(warm, x, z)?.kind === 'lake'), dry = places(warm).find(([x, z]) => !waterAt(warm, x, z))!;
    if (lake) expect(calmOver(warm, ...lake)).toBeGreaterThan(0.7);
    expect(calmOver(warm, ...dry)).toBe(1), expect(calmAt(0)).toBe(1), expect(calmAt(20)).toBeLessThan(0.001);
  });
});

describe('a moment settled', () => {
  it('follows from the model and the state alone, and changes neither', () => {
    const s = stateOf(mild, { day: 44, hour: 16.3, weather: 'rain', time: 812 }), kept = JSON.stringify([mild, s]), a = now(mild, s), b = now(structuredClone(mild), JSON.parse(JSON.stringify(s)));
    now(mild, stateOf(mild, { hour: 2, weather: 'gale' }));
    expect(JSON.stringify(b)).toBe(JSON.stringify(now(mild, s))), expect(b.light).toEqual(a.light), expect(JSON.stringify([mild, s])).toBe(kept);
  });
  it('is quick enough to be asked each frame', () => {
    const s = stateOf(mild, { weather: 'fair' });
    let best = Infinity;
    // (the best of many: the machine that tests may have other work)
    for (let k = 0; k < 40; k++) { const t = performance.now(); for (let i = 0; i < 100; i++) now(mild, { ...s, hour: (k * 100 + i) * 0.006, time: i }); best = Math.min(best, (performance.now() - t) / 100); }
    expect(best).toBeLessThan(0.1);
  });
  it('goes on by itself', () => {
    const s = stateOf(mild, { day: 364, hour: 23, weather: 'gale', time: 10 }), on = advance(mild, s, 60, { hoursPerSecond: 0.05 }), wind = now(mild, s).wind;
    expect(on.time).toBe(70), expect(on.hour).toBeCloseTo(2, 9), expect(on.day).toBe(365), expect(on.run).toBeCloseTo(wind.run + wind.speed * 60, 6), expect(on.weather).toBe(s.weather);
    expect(advance(mild, s, 3600).hour).toBeCloseTo(0, 9), expect(advance(modelAt(20, {}, HEAVENS.ringed), s, 3600).hour).toBeCloseTo(23.4, 9);
    // in one step or in many
    let many = s;
    for (let i = 0; i < 60; i++) many = advance(mild, many, 1, { hoursPerSecond: 0.05 });
    expect(many.hour).toBeCloseTo(on.hour, 9), expect(many.run!).toBeCloseTo(on.run!, 6);
    expect(advance(mild, s, 1, { wander: true }).weather).toEqual(weatherAt(mild, 364, s.hour + 1 / 3600)), expect(JSON.parse(JSON.stringify(on))).toEqual(on);
  });
});
