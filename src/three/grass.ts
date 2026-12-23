// Grass and flowers round the eye. A plot of grass is fifteen thousand tufts: they are sorted once into squares of some metres and
// in each square by a number of their own, so that as many as a distance asks for are the first so many of a square and go to
// the graphics card as they lie. The rest is done there: a tuft grows out of the ground where the eye comes nearer, is as wide as
// the gaps round it far off, and has the colour of the ground at its foot, so that nobody sees where the grass ends.
import * as THREE from 'three';
import { speciesOf } from '../flora';
import type { Rect } from '../geom';
import { coverAt, groundAt } from '../land';
import { landAt } from '../mesh/around';
import { PLOT, type Strewn } from '../scatter';
import { SURFACE_IDS, surfaceInfo } from '../surface/ids';
import { before, lay, off, Plots, Shelf, Sight, sortOf, type Batch, type Flavour, type Sort } from './batches';
import { noises } from './groundshader';
import { SNOW_GLSL } from './shaders';
import { turnOf } from './surfaces';
import { type Frame, type Piece, type Stage } from './types';

const LAYERS = ['grass', 'small'] as const;
/** Squares along a side of a plot, by layer: flowers are few. */
const SQUARES = { grass: 8, small: 4 };
/** How wide the band is in which one level gives way to the next, beside the distance it lies at. */
const BAND = 0.16;
/** Up to which share of the distance grass is drawn to it is as thick as it is anywhere, and how thick it is at the end before it sinks away. */
const FULL = 0.3, THIN = 0.2;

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
  /** Anchors, by their place in `Patch.order`, kind by kind. */
  anchors: Run[];
  /** Tufts, written when the square is first near, kind by kind and in each by the number a tuft goes by, the least first; let go when it is far. */
  tufts: { runs: Run[]; m: Float32Array; s: Float32Array; variant: Uint8Array } | null;
  /** Those are of the ground as it was before a change, and are shown until there are new ones. */
  late: boolean;
}
interface Patch {
  strewn: Strewn;
  layer: 'grass' | 'small';
  squares: Square[];
  order: Uint32Array;
}
/**
 * Tufts that stand about each anchor: enough that they touch, whatever their size, on a machine that can do everything, and more
 * of them where a tuft is but some thin blades. Flowers stand where they were strewn, and what was sown stands in its rows.
 */
const about = (s: Sort, blades: boolean): number => (s.layer === 'small' || speciesOf(s.kind).form !== 'grass' ? 1 : Math.min(blades ? 6 : 5, Math.max(1.6, (blades ? 3 : 2) / (s.size[0][0] * s.size[0][0]))));

/** How much of the grass there is stands at a distance, 0 to 1: the same here and in the shader, `most` the distance it is drawn to. */
export const thickAt = (far: number, most: number): number => {
  const u = far / most;
  return u >= 1 ? 0 : (u < FULL ? 1 : 1 - (1 - THIN) * ((u - FULL) / (1 - FULL)) ** 0.8) * Math.min(1, (1 - u) * 8);
};

export function grassView(stage: Stage): Piece & { readonly count: { tufts: number } } {
  const object = new THREE.Group(), sight = new Sight(0.12), sorts = new Map<string, Sort>(), eye = { value: new THREE.Vector3() }, most = { value: 1 }, turned = { value: new THREE.Vector3(1, 1, 1) }, count = { tufts: 0 }, ground = new THREE.Color();
  const flavours = new Map<string, Flavour>();
  /** What the shaders of grass know beyond a plant's. `state`: tint, how much of it is there, the ground's colour in one number, and the number it goes by. */
  const flavourOf = (s: Sort): Flavour => {
    let f = flavours.get(s.key);
    if (f) return f;
    const tall = s.size.reduce((a, x) => a + x[1], 0) / s.size.length, grass = s.layer === 'grass', uTall = { value: new THREE.Vector2(tall, grass ? Math.min(1, Math.max(0, (tall - 0.1) / 0.45)) : 1) };
    f = {
      key: grass ? 'grass' : 'small', own: s.key, tread: true, lines: 0, more(shader) {
        Object.assign(shader.uniforms, { uTall, uTuftEye: eye, uTuftMost: most, uTurned: turned });
        shader.vertexShader = before(before(shader.vertexShader, 'void main() {', `uniform vec2 uTall; uniform float uTuftMost; uniform vec3 uTuftEye, uTurned; varying vec4 vGround; varying float vUp;\n${SNOW_GLSL}`), '#include <project_vertex>', /* glsl */ `
{
  vec3 foot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; float u = distance(foot, uTuftEye) / uTuftMost, size = length(instanceMatrix[1].xyz);
  float thick = (u < ${FULL.toFixed(2)} ? 1.0 : 1.0 - ${(1 - THIN).toFixed(2)} * pow((u - ${FULL.toFixed(2)}) / ${(1 - FULL).toFixed(2)}, 0.8)) * clamp((1.0 - u) * 8.0, 0.0, 1.0);
  float grown = ${grass ? 'smoothstep(state.w, state.w * 1.02 + 0.10, thick * 1.12)' : 'clamp((1.0 - u) * 6.0, 0.0, 1.0)'};
  if (uSnow.x > 0.0) grown *= clamp(1.0 - uSnow.x * snowLine(foot) / (uTall.x * size), 0.0, 1.0);
  vUp = clamp(position.y / uTall.x, 0.0, 1.2);
  transformed.y *= grown; transformed.xz *= ${grass ? 'min(1.0, grown * 3.0) * mix(1.0, 1.75, 1.0 - min(thick * 1.1, 1.0))' : 'min(1.0, grown * 3.0)'};
  if (grown < 0.02) transformed = vec3(0.0, -2.0, 0.0);
  vec3 c = vec3(mod(state.z, 256.0), mod(floor(state.z / 256.0), 256.0), floor(state.z / 65536.0)) / 255.0;
  // (what is green of the ground turns with the year, as it does in the ground's own shader)
  c *= c; c *= mix(vec3(1.0), uTurned, smoothstep(-0.15, 0.1, (c.g - c.r) / max(c.g, 1e-3))); vGround = vec4(c, smoothstep(0.45, 1.0, u));
}`);
        shader.fragmentShader = before(before(shader.fragmentShader, 'void main() {', 'uniform vec2 uTall; varying vec4 vGround; varying float vUp;'), '#include <lights_physical_fragment>', /* glsl */ `
{
  // (dark between tall blades near by, where one can see between them; short grass is little more than the nap of the ground it stands on)
  float own = smoothstep(0.0, ${grass ? '0.62' : '0.35'}, vUp) * (1.0 - ${grass ? '0.72' : '0.25'} * vGround.w) * (0.4 + 0.6 * uTall.y); diffuseColor.rgb = mix(pigmentOf(vGround.rgb) * mix(1.0 - 0.18 * uTall.y, 1.0, vGround.w), diffuseColor.rgb, max(own, snowed));
}`);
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
    const layer = s.layer as 'grass' | 'small', wide = SQUARES[layer], side = PLOT / wide, x0 = s.px * PLOT, z0 = s.pz * PLOT, list = s.kinds.map((k) => sortFor(layer, k)), slots = wide * wide * list.length, first = new Uint32Array(slots + 1), order = new Uint32Array(s.count), slot = new Uint16Array(s.count), squares: Square[] = [];
    const on = (v: number): number => Math.min(wide - 1, Math.max(0, Math.floor(v / side)));
    for (let i = 0; i < s.count; i++) first[(slot[i] = (on(s.at[i * 3 + 2] - z0) * wide + on(s.at[i * 3] - x0)) * list.length + s.kind[i]) + 1]++;
    for (let k = 0; k < slots; k++) first[k + 1] += first[k];
    const at = first.slice();
    for (let i = 0; i < s.count; i++) order[at[slot[i]]++] = i;
    for (let q = 0; q < wide * wide; q++) {
      const anchors = list.map((sort, k): Run => ((o) => ({ sort, from: first[o], n: first[o + 1] - first[o] }))(q * list.length + k)).filter((r) => r.n);
      if (!anchors.length) continue;
      let low = Infinity, high = -Infinity;
      for (const { sort, from, n } of anchors) for (let k = from; k < from + n; k++) ((y) => ((low = Math.min(low, y)), (high = Math.max(high, y + sort.size[0][1]))))(s.at[order[k] * 3 + 1]);
      const x = x0 + ((q % wide) + 0.5) * side, z = z0 + (Math.floor(q / wide) + 0.5) * side, tufts = was?.squares.find((o) => o.x === x && o.z === z)?.tufts ?? null;
      squares.push({ x, z, low, high, anchors, tufts, late: !!tufts });
    }
    return { strewn: s, layer, squares, order };
  };
  const plots = LAYERS.map((layer) => new Plots<Patch>(stage, layer, make, () => {}, 60, 2));

  const spots = noises().blots.image.data as Uint8Array, SIDE = 256, paints = new Map<number, THREE.Color[]>();
  /** One of the soft noises the ground has its spots by, `u` and `v` in widths of their picture. */
  const spot = (u: number, v: number, c: number): number => {
    const x = (u - Math.floor(u)) * SIDE, z = (v - Math.floor(v)) * SIDE, i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, at = (a: number, b: number): number => spots[((b & 255) * SIDE + (a & 255)) * 4 + c];
    return ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz) / 255;
  };
  /** What colour the ground is at a place: what lies there, gone over towards its other colour by the same spots as the ground's own shader has (`lying` there). */
  const tone = (x: number, z: number): THREE.Color => {
    const blot = (c: number): number => Math.min(1, Math.max(0, ((spot(x / 41 + 0.13, z / 41 + 0.41, c) + spot((0.8 * x - 0.6 * z) / 233, (0.6 * x + 0.8 * z) / 233, c)) / 2 - 0.5) * 1.25 + 0.5)), b = [blot(0), blot(1), blot(2)], broad = spot(z / 610, x / 610, 0);
    let all = 0;
    ground.setRGB(0, 0, 0);
    for (const [id, share] of coverAt(landAt(stage.land, x, z), x, z, { wide: 1.2 })) {
      let p = paints.get(id);
      if (!p) {
        const i = surfaceInfo(SURFACE_IDS[id]), own = new THREE.Color(i.color), as = new THREE.Color(stage.land.model.look.paints?.[i.id] ?? i.color), other = new THREE.Color(i.varies);
        paints.set(id, (p = [as, other.setRGB((other.r * as.r) / own.r, (other.g * as.g) / own.g, (other.b * as.b) / own.b)]));
      }
      const n = Math.min(1, Math.max(0, (b[id & 1] * 0.45 + broad * 0.55 - 0.36) / 0.38)), over = n * n * (3 - 2 * n) * 0.85, k = share * (0.88 + 0.24 * b[(id & 1) + 1]);
      (ground.r += (p[0].r + (p[1].r - p[0].r) * over) * k), (ground.g += (p[0].g + (p[1].g - p[0].g) * over) * k), (ground.b += (p[0].b + (p[1].b - p[0].b) * over) * k), (all += share);
    }
    return ground.multiplyScalar(1 / (all || 1));
  };
  const NET = 5, net = new Float32Array(NET * NET * 4);
  /** What the net says at a place in a square, `u` and `v` in its steps: a root of the ground's red, green or blue, or its height. */
  const read = (u: number, v: number, c: number): number => {
    const x = Math.min(NET - 1.001, Math.max(0, u)), z = Math.min(NET - 1.001, Math.max(0, v)), i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, o = (j * NET + i) * 4 + c;
    return (net[o] * (1 - fx) + net[o + 4] * fx) * (1 - fz) + (net[o + NET * 4] * (1 - fx) + net[o + NET * 4 + 4] * fx) * fz;
  };
  /** Writes a square's tufts: as many about each anchor as the machine can do, each stretched from the first variant to the size it has. */
  const ready = (p: Patch, q: Square): NonNullable<Square['tufts']> => {
    const { strewn: s, order } = p, side = PLOT / SQUARES[p.layer], x0 = q.x - side / 2, z0 = q.z - side / 2, per = (NET - 1) / side, keys: Float64Array[] = [], runs: Run[] = [];
    // the ground's colour on a net of points, as roots (a byte of each goes further in the dark), and how it lies
    for (let j = 0; j < NET; j++) for (let i = 0; i < NET; i++) {
      const x = x0 + i / per, z = z0 + j / per;
      const { r, g, b } = tone(x, z);
      net.set([Math.sqrt(Math.min(1, r)), Math.sqrt(Math.min(1, g)), Math.sqrt(Math.min(1, b)), groundAt(stage.land, x, z)], (j * NET + i) * 4);
    }
    let n = 0;
    for (const { sort, from, n: many } of q.anchors) {
      // one number holds the number a tuft goes by, its anchor and which about it it is, so that sorting numbers sorts tufts
      const alone = about(sort, stage.look.grass === 'blades'), much = alone > 1 ? alone * stage.quality.thick : Math.max(0.5, stage.quality.thick), each = Math.ceil(much), key = new Float64Array(many * each);
      let c = 0;
      for (let k = from; k < from + many; k++) for (let e = 0; e < each; e++) {
        const rank = ((Math.imul(s.number[order[k]] * 8 + e + 1, 0x9e3779b1) >>> 0) / 4294967296 + s.turn[order[k]]) % 1;
        if (rank < much / each) key[c++] = Math.floor(((rank * each) / much) * 65536) * 1048576 + order[k] * 8 + e;
      }
      keys.push(key.subarray(0, c).sort()), runs.push({ sort, from: n, n: c }), (n += c);
    }
    const t = { runs, m: new Float32Array(n * 16), s: new Float32Array(n * 4), variant: new Uint8Array(n) };
    runs.forEach(({ sort, from }, r) => keys[r].forEach((key, w) => {
      const low = key % 1048576, i = Math.floor(low / 8), e = low % 8, k = from + w, o = k * 16, v = (s.variant[i] + e) % sort.size.length, own = sort.size[v], first = sort.size[0], wide = own[0] / first[0], high = own[1] / first[1];
      let x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2];
      if (e) {
        const a = s.turn[i] * 5 + e * 2.4, far = Math.min(0.55, Math.max(0.35, first[0]) * (0.4 + 0.6 * ((e * 0.618 + s.tint[i] * 7) % 1))), bx = x + Math.cos(a) * far, bz = z + Math.sin(a) * far;
        (y += read((bx - x0) * per, (bz - z0) * per, 3) - read((x - x0) * per, (z - z0) * per, 3)), (x = bx), (z = bz);
      }
      lay(t.m, o, x, y, z, s.turn[i] + e * 1.9, s.scale[i] * (e ? 0.94 : 1), s.lean[i * 2], s.lean[i * 2 + 1]);
      for (let c = 0; c < 3; c++) (t.m[o + c] *= wide), (t.m[o + 4 + c] *= high), (t.m[o + 8 + c] *= wide);
      let packed = 0;
      for (let c = 2; c >= 0; c--) packed = packed * 256 + Math.round(255 * read((x - x0) * per, (z - z0) * per, c));
      (t.s[k * 4] = (s.tint[i] + e * 0.17) % 1), (t.s[k * 4 + 1] = 1), (t.s[k * 4 + 2] = packed), (t.s[k * 4 + 3] = Math.floor(key / 1048576) / 65536), (t.variant[k] = v);
    }));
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
