// What a sky shows besides its air and its clouds, as plain numbers for every renderer: where the stars are and how they are turned
// just now, the suns, moons and planets as large as they are drawn, and its colours as a look shows them.
import type { P3 } from '../geom';
import type { Look } from '../look';
import { atan, cos, len, PI, pow, smooth, tan } from '../maths';
import type { Model } from '../model';
import { rng } from '../rng';
import { capped, starsTurn, type Now } from '../sky';

export const STARS = 2400;
/** The way to the pole of the milky way, in the stars' own sky. */
const MILKY: P3 = [-0.8677, 0.456, 0.1981];
const even = (v: P3): P3 => ((l) => [v[0] / l, v[1] / l, v[2] / l])(len(...v) || 1);
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The stars, thicker along the milky way, three numbers each: the way to it; and how bright it is, how warm its light, and when it twinkles. */
export function starField(): { at: Float32Array; of: Float32Array } {
  const r = rng(20011), at = new Float32Array(STARS * 3), of = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    let v: P3, l: number;
    do {
      const x = r.range(-1, 1), y = r.range(-1, 1), z = r.range(-1, 1);
      (v = [x, y, z]), (l = x * x + y * y + z * z);
    } while (l > 1 || l < 0.01);
    v = even(v);
    if (i % 3 === 0) {
      const by = -(v[0] * MILKY[0] + v[1] * MILKY[1] + v[2] * MILKY[2]) * r.range(0.75, 1);
      v = even([v[0] + MILKY[0] * by, v[1] + MILKY[1] * by, v[2] + MILKY[2] * by]);
    }
    at.set(v, i * 3);
    // (for every star of one size there are three of the next)
    (of[i * 3] = pow(r() + 0.0012, -0.62) * 0.018), (of[i * 3 + 1] = r()), (of[i * 3 + 2] = r());
  }
  return { at, of };
}

/** A sun, a moon or a planet as a card that is turned to the eye. */
export interface BodyTold {
  id: string;
  kind: 'sun' | 'moon' | 'planet';
  rings: boolean;
  /** The way to it, and which ways are right and up on the card: unit vectors. */
  to: P3;
  right: P3;
  up: P3;
  /** Half as wide as it is drawn, at one metre. (Larger than it is: on a screen the true moon is a crumb.) */
  size: number;
  color: P3;
  /** The way to what it has its light from. */
  lamp: P3;
  bright: number;
  /** Whether any of it is over the edge of the sky. */
  seen: boolean;
}
export interface SkyTold {
  /** The colours of the moment as a look shows them: the haze, towards the sun and away from it, the sky overhead and at its edge, and clouds in the light, underneath and high up. */
  fog: P3;
  glow: P3;
  zenith: P3;
  horizon: P3;
  lit: P3;
  shade: P3;
  high: P3;
  /** How many stars are seen, how strong a glow the northern lights are, which way the pole is (-1 south of the equator), and whether a sun is up, 0 to 1. */
  night: [stars: number, aurora: number, pole: number, sun: number];
  /** How the stars' own sky is turned: three columns. */
  turn: [P3, P3, P3];
  /** How much ice and how much fleece there is high up, and how much of a cloud a kilometre of air takes. */
  veils: P3;
  bodies: BodyTold[];
  /** Behind what no star is seen, four of them: the way to it, and the cosine of half as wide as it is. */
  hidden: [x: number, y: number, z: number, cosine: number][];
}
/** `fill`: how much lighter than it is the look keeps shade (`shadeTold`). */
export function skyTold(model: Model, look: Look, n: Now, fill: number): SkyTold {
  const { light: l, state } = n, bare = model.heavens?.air === 0, drawn = look.sky !== 'real', { cloud, sight } = state.weather;
  // a picture laid out plainly shows nothing over white, and an orange that is brighter than that would come out yellow
  // (and where a look keeps shade lighter than it is, under a shut sky that is everything but the sky: it is kept so too, or snow would glow under slate)
  const lift = 1 + 0.5 * fill * (bare ? 0 : smooth(0.42, 1, cloud)), shown = (c: P3): P3 => ((up: P3): P3 => (look.tone === 'plain' ? capped(up, 1.02 / l.expose) : up))([c[0] * lift, c[1] * lift, c[2] * lift]);
  const [x, y, z, w] = starsTurn(model, state), turn: [P3, P3, P3] = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];
  const lamp = l.bodies.find((b) => b.kind === 'sun'), big = look.sky === 'real' ? 1.7 : look.sky === 'painted' ? 3 : 4.2, hidden: SkyTold['hidden'] = [[0, 1, 0, 2], [0, 1, 0, 2], [0, 1, 0, 2], [0, 1, 0, 2]];
  const bodies = l.bodies.map((b, i): BodyTold => {
    const sun = b.kind === 'sun', size = tan(((b.size * (b.size > 4 ? 1 : sun ? big : big * 1.3)) / 360) * PI), a = even(cross(model.heavens?.bodies[i]?.fixed ? [0, 1, 0] : turn[1], b.to));
    let color = b.color;
    if (sun) {
      // (of the colour its light has when it is through the air; what has no light any more is behind cloud or under the hills)
      const beam = b === lamp || !l.others.length ? l.sun : l.others[0].sun, most = Math.max(...beam), by = Math.min(1, most * 4 + 0.05) / Math.max(most, 0.02);
      color = [beam[0] * by, beam[1] * by, beam[2] * by];
    }
    if (i < 4) hidden[i] = [...b.to, sun ? 2 : cos(atan(size))];
    return { id: b.id, kind: b.kind, rings: !!b.rings, to: b.to, right: [-a[0], -a[1], -a[2]], up: cross(b.to, a), size, color, lamp: lamp?.to ?? [0, 0, 0], bright: sun ? (drawn ? 1.25 / l.expose : 6) : 0.16 / pow(l.expose, 0.2), seen: b.to[1] > -0.03 - size * 2.6 };
  });
  const open = bare ? 0 : 1 - smooth(0.8, 1, cloud);
  return {
    fog: shown(l.fog.color), glow: shown(l.glow), zenith: shown(l.zenith), horizon: shown(l.horizon), lit: shown(l.cloud.lit), shade: shown(l.cloud.shade), high: shown(l.cloud.high),
    night: [l.stars * (bare ? pow(5 / l.expose, 0.8) : 1), l.aurora, model.climate.latitude < 0 ? -1 : 1, l.night ? 0 : Math.min(1, Math.max(...l.sun) * 6)], turn,
    veils: [open * (0.35 + 0.5 * smooth(0, 0.5, cloud)), open * 0.8 * smooth(0.05, 0.6, cloud), 1 / Math.min(70, Math.max(6, sight / 700))], bodies, hidden,
  };
}
