// Grass and flowers round the eye. A plot of grass is fifteen thousand tufts: they are sorted once into squares of some metres and
// in each square by a number of their own, so that as many as a distance asks for are the first so many of a square and go to
// the graphics card as they lie. The rest is done there: a tuft grows out of the ground where the eye comes nearer, is as wide as
// the gaps round it far off, and has the colour of the ground at its foot, so that nobody sees where the grass ends.
import * as THREE from 'three';
import type { Rect } from '../geom';
import { FULL, THIN, thickAt } from '../paint/things';
import { heightsIn, SQUARES, tuftsIn } from '../paint/tufts';
import { PLOT, type Strewn } from '../scatter';
import { before, lay, off, Plots, Shelf, Sight, sortOf, type Batch, type Flavour, type Sort } from './batches';
import { SNOW_GLSL } from './shaders';
import { turnOf } from './surfaces';
import { type Frame, type Piece, type Stage } from './types';

const LAYERS = ['grass', 'small'] as const;
/** How wide the band is in which one level gives way to the next, beside the distance it lies at. */
const BAND = 0.16;
/**
 * What the shaders do with a tuft. In the corners' `foot`, `u` (how far off it is, as a share of how far there is grass), `size` (its scale, upright), `by` (the number it goes by) and `soil` (roots of the ground's colour at its foot)
 * are there already, and what moves is `transformed`. `grass`: whether it is that and not a flower, or what tells a shader so.
 */
export const TUFT_GLSL = (grass: boolean | string): { corners: string; points: string } => {
  const pick = (is: string, not: string): string => (typeof grass === 'string' ? `(${grass} ? ${is} : ${not})` : grass ? is : not);
  return {
    corners: /* glsl */ `
  float thick = (u < ${FULL.toFixed(2)} ? 1.0 : 1.0 - ${(1 - THIN).toFixed(2)} * pow((u - ${FULL.toFixed(2)}) / ${(1 - FULL).toFixed(2)}, 0.8)) * clamp((1.0 - u) * 8.0, 0.0, 1.0);
  float grown = ${pick('smoothstep(by, by * 1.02 + 0.10, thick * 1.12)', 'clamp((1.0 - u) * 6.0, 0.0, 1.0)')};
  if (uSnow.x > 0.0) grown *= clamp(1.0 - uSnow.x * snowLine(foot) / (uTall.x * size), 0.0, 1.0);
  vUp = clamp(position.y / uTall.x, 0.0, 1.2);
  transformed.y *= grown; transformed.xz *= min(1.0, grown * 3.0) * ${pick('mix(1.0, 1.75, 1.0 - min(thick * 1.1, 1.0))', '1.0')};
  if (grown < 0.02) transformed = vec3(0.0, -2.0, 0.0);
  // (what is green of the ground turns with the year, as it does in the ground's own shader)
  vec3 c = soil * soil; c *= mix(vec3(1.0), uTurned, smoothstep(-0.15, 0.1, (c.g - c.r) / max(c.g, 1e-3))); vGround = vec4(c, smoothstep(0.45, 1.0, u));`,
    points: /* glsl */ `
{
  // (dark between tall blades near by, where one can see between them; short grass is little more than the nap of the ground it stands on)
  float own = smoothstep(0.0, ${pick('0.62', '0.35')}, vUp) * (1.0 - ${pick('0.72', '0.25')} * vGround.w) * (0.4 + 0.6 * uTall.y); float white = RIME; vec3 root = pigmentOf(vGround.rgb); if (white > 0.0) root = mix(root, RIMED, white * 0.4); diffuseColor.rgb = mix(root * mix(1.0 - 0.18 * uTall.y, 1.0, vGround.w), diffuseColor.rgb, max(own, snowed)); if (white > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, RIMED, white * 0.55 * smoothstep(0.45, 1.0, vUp) * (1.0 - vGround.w));
}`,
  };
};
/** A run of one kind in a square: from where, how many. */
interface Run {
  sort: Sort;
  from: number;
  n: number;
}
interface Square {
  x: number;
  z: number;
  low: number;
  high: number;
  /** Which of its plot's squares it is. */
  at: number;
  /** Tufts, written when the square is first near, kind by kind and in each by the number a tuft goes by, the least first; let go when it is far. */
  tufts: { runs: Run[]; m: Float32Array; s: Float32Array; variant: Uint8Array } | null;
  /** Those are of the ground as it was before a change, and are shown until there are new ones. */
  late: boolean;
}
interface Patch {
  strewn: Strewn;
  layer: 'grass' | 'small';
  squares: Square[];
}

export function grassView(stage: Stage): Piece & { readonly count: { tufts: number } } {
  const object = new THREE.Group(), sight = new Sight(0.12), sorts = new Map<string, Sort>(), eye = { value: new THREE.Vector3() }, most = { value: 1 }, turned = { value: new THREE.Vector3(1, 1, 1) }, count = { tufts: 0 };
  const flavours = new Map<string, Flavour>();
  /** What the shaders of grass know beyond a plant's. `state`: tint, how much of it is there, the ground's colour in one number, and the number it goes by. */
  const flavourOf = (s: Sort): Flavour => {
    let f = flavours.get(s.key);
    if (f) return f;
    const tall = s.size.reduce((a, x) => a + x[1], 0) / s.size.length, grass = s.layer === 'grass', glsl = TUFT_GLSL(grass), uTall = { value: new THREE.Vector2(tall, grass ? Math.min(1, Math.max(0, (tall - 0.1) / 0.45)) : 1) };
    f = {
      key: grass ? 'grass' : 'small', own: s.key, tread: true, lines: 0, more(shader) {
        Object.assign(shader.uniforms, { uTall, uTuftEye: eye, uTuftMost: most, uTurned: turned });
        shader.vertexShader = before(before(shader.vertexShader, 'void main() {', `uniform vec2 uTall; uniform float uTuftMost; uniform vec3 uTuftEye, uTurned; varying vec4 vGround; varying float vUp;\n${SNOW_GLSL}`), '#include <project_vertex>', /* glsl */ `
{
  vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, soil = vec3(mod(state.z, 256.0), mod(floor(state.z / 256.0), 256.0), floor(state.z / 65536.0)) / 255.0; float u = distance(foot, uTuftEye) / uTuftMost, size = length(instanceMatrix[1].xyz), by = state.w;${glsl.corners}
}`);
        shader.fragmentShader = before(before(shader.fragmentShader, 'void main() {', 'uniform vec2 uTall; varying vec4 vGround; varying float vUp;'), '#include <lights_physical_fragment>', glsl.points);
      },
    };
    flavours.set(s.key, f);
    return f;
  };
  const shelf = new Shelf(stage, sight, object, flavourOf, () => false);
  let stirred = true;
  const sortFor = (layer: 'grass' | 'small', kind: string): Sort => {
    let s = sorts.get(`${layer}/${kind}/`);
    if (!s) sorts.set(`${layer}/${kind}/`, (s = sortOf(layer, kind, '', stage.quality)));
    return s;
  };

  const make = (s: Strewn, was?: Patch): Patch => {
    const layer = s.layer as 'grass' | 'small', wide = SQUARES[layer], squares: Square[] = [];
    for (let q = 0; q < wide * wide; q++) {
      const [low, high] = heightsIn(s, q);
      if (low > high) continue;
      const x = (s.px + ((q % wide) + 0.5) / wide) * PLOT, z = (s.pz + (Math.floor(q / wide) + 0.5) / wide) * PLOT, tufts = was?.squares.find((o) => o.at === q)?.tufts ?? null;
      squares.push({ x, z, low, high, at: q, tufts, late: !!tufts });
    }
    return { strewn: s, layer, squares };
  };
  const plots = LAYERS.map((layer) => new Plots<Patch>(stage, layer, make, () => {}, 60, 2));

  /** Writes a square's tufts: as many about each anchor as the machine can do, each stretched from the first variant to the size it has. */
  const ready = (p: Patch, q: Square): NonNullable<Square['tufts']> => {
    const u = tuftsIn(stage.land, p.strewn, q.at, { blades: stage.look.grass === 'blades', thick: stage.quality.thick }), n = u.turn.length, t = { runs: u.runs.map(({ kind, from, n }): Run => ({ sort: sortFor(p.layer, p.strewn.kinds[kind]), from, n })), m: new Float32Array(n * 16), s: new Float32Array(n * 4), variant: u.variant };
    for (let k = 0; k < n; k++) {
      const o = k * 16, wide = u.size[k * 2], high = u.size[k * 2 + 1];
      lay(t.m, o, u.at[k * 3], u.at[k * 3 + 1], u.at[k * 3 + 2], u.turn[k], u.scale[k], u.lean[k * 2], u.lean[k * 2 + 1]);
      for (let c = 0; c < 3; c++) (t.m[o + c] *= wide), (t.m[o + 4 + c] *= high), (t.m[o + 8 + c] *= wide);
      (t.s[k * 4] = u.tint[k]), (t.s[k * 4 + 1] = 1), (t.s[k * 4 + 2] = u.ground[k * 3] + u.ground[k * 3 + 1] * 256 + u.ground[k * 3 + 2] * 65536), (t.s[k * 4 + 3] = u.by[k]);
    }
    return t;
  };
  /** What each variant told apart near by is stretched by to be of its own size: a square's tufts are written in the size of the first, which every other level draws. */
  const backs = new Map<Sort, Float32Array>();
  const backOf = (s: Sort): Float32Array => {
    let b = backs.get(s);
    if (!b) backs.set(s, (b = new Float32Array(Array.from({ length: s.variants[0] + 1 }, (_, v) => (v ? [s.size[0][0] / s.size[v - 1][0], s.size[0][1] / s.size[v - 1][1], s.size[0][0] / s.size[v - 1][0]] : [1, 1, 1])).flat())));
    return b;
  };
  const near0: (Batch | null)[] = [];
  /** Puts the tufts of a square into the batches of their levels: a run of one kind as it lies where all of it is of one level, or else each by itself. */
  const fill = (layer: 'grass' | 'small', { runs, m, s, variant }: NonNullable<Square['tufts']>, near: number, wide: number, reach: number): void => {
    const much = layer === 'grass' ? thickAt(near, reach) * 1.12 : 1, { x: ex, y: ey, z: ez } = sight.eye;
    for (const { sort, from, n } of runs) {
      let many = n;
      if (much < 1) {
        // (how many go by a number under so much: they lie in order)
        let lo = 0, hi = n;
        while (lo < hi) ((mid) => (s[(from + mid) * 4 + 3] < much ? (lo = mid + 1) : (hi = mid)))((lo + hi) >> 1);
        many = lo;
      }
      const [r0, r1] = sort.ranges.near, a0 = r0 * (1 - BAND), a1 = r1 * (1 - BAND), one = near < r1 ? shelf.batch(sort, 1, 0, near) : null, two = near + wide > a1 ? shelf.batch(sort, 2, 0, near) : null, whole = near >= r1 ? two : near >= r0 && near + wide <= a1 ? one : null;
      if (whole) {
        whole.picture.pour(m, s, from, many);
        continue;
      }
      const back = backOf(sort), kinds = sort.variants[0];
      for (let v = 0; v < kinds; v++) near0[v] = near < r0 ? shelf.batch(sort, 0, v, near) : null;
      for (let k = from, end = from + many; k < end; k++) {
        const o = k * 16, q = k * 4, x = m[o + 12] - ex, y = m[o + 13] - ey, z = m[o + 14] - ez, d = Math.sqrt(x * x + y * y + z * z);
        let zero = d < a0 ? 1 : d < r0 ? (r0 - d) / (r0 - a0) : 0;
        const last = d < a1 ? 0 : d < r1 ? (d - a1) / (r1 - a1) : 1, v = variant[k] % kinds;
        // (what cannot be drawn yet leaves its place to the next)
        if (zero && !near0[v]) zero = 0;
        if (zero) near0[v]!.picture.put(true, m, o, back, v * 3 + 3, s[q], zero < 1 ? -zero : 1, s[q + 2], s[q + 3]);
        if (zero < 1 && last < 1) one?.picture.put(true, m, o, back, 0, s[q], zero ? 1 - zero : last ? -(1 - last) : 1, s[q + 2], s[q + 3]);
        if (last) two?.picture.put(true, m, o, back, 0, s[q], last, s[q + 2], s[q + 3]);
      }
    }
  };
  /** How far a square is from the eye, metres. */
  const farOf = (s: Square, half: number): number => {
    const { x, y, z } = sight.eye, dx = Math.max(0, Math.abs(x - s.x) - half), dz = Math.max(0, Math.abs(z - s.z) - half), dy = Math.max(0, y - s.high, s.low - y);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };
  let unready = false, ahead = false;
  return {
    object, count,
    busy: () => stirred || unready || shelf.coming > 0 || plots.some((p) => p.busy),
    update(f: Frame) {
      turned.value.set(...turnOf('meadow', f.now.lying.year)), shelf.season(f.now.lying.year);
      const q = stage.quality, reach = stage.look.grass === 'none' ? 0 : q.grass;
      LAYERS.forEach((_, i) => void (plots[i].update(f, i ? q.grass : reach) && (stirred = true)));
      if (shelf.changed) (shelf.changed = false), (stirred = true);
      const look = sight.look(f.camera, stage.air.uniforms.uSunTo.value, 0, stirred || unready, f.eye);
      if (!look && !ahead) return;
      if (look) (stirred = unready = false), (ahead = true), shelf.each((b) => b.begin()), eye.value.copy(sight.eye), (most.value = q.grass);
      let made = 0, left = false;
      plots.forEach((layer, i) => {
        const side = PLOT / SQUARES[LAYERS[i]], round = side * 0.75;
        for (const { px, pz, made: p } of layer.at.values()) {
          if (off(px, pz, sight.eye.x, sight.eye.z) > q.grass * 1.5) continue;
          for (const s of p.squares) {
            const near = farOf(s, side / 2);
            if (near > q.grass * 1.5) s.tufts = null;
            if (near >= q.grass || (!look && s.tufts && !s.late)) continue;
            const seen = !look || sight.sees(s.x, (s.low + s.high) / 2, s.z, round + (s.high - s.low) / 2, near);
            if (!seen) continue;
            if (!s.tufts || s.late) {
              // (a few squares a frame: the ground under each has to be asked for its colour)
              if ((made > 0 || !look) && performance.now() >= f.until) left = true;
              else (s.tufts = ready(p, s)), (s.late = false), made++;
            }
            if (look && s.tufts) fill(p.layer, s.tufts, near, side * 1.42 + s.high - s.low, q.grass);
          }
        }
      });
      // where nothing has to be sorted the time goes to what is behind the eye, for when it turns
      if (!look) return void (ahead = left);
      (unready = left), (count.tufts = 0);
      shelf.each((b) => (b.end(), (count.tufts += b.picture.all))), shelf.tidy();
    },
    restyle() {
      sorts.clear(), backs.clear(), flavours.clear(), shelf.restyle(), (stirred = true);
      for (const p of plots) for (const [k, b] of p.at) p.at.set(k, { ...b, made: make(b.made.strewn, b.made) });
    },
    changed(dirty: Rect[]) {
      plots.forEach((p) => p.change(dirty));
    },
    dispose() {
      plots.forEach((p) => p.dispose()), shelf.dispose();
    },
  };
}
