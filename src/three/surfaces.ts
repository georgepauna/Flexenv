// The pictures of every surface that lies on the ground, as one texture of many layers: so one material draws all ground,
// whatever lies on a tile. A layer is made when a surface is first asked for; until its picture is there the surface shows
// its plain colour. Another manner or size is made beside what is shown and takes its place when it is whole.
import * as THREE from 'three';
import { KIND_ROWS as ROWS, kindOf, KINDS as COLUMNS, turnOf } from '../paint/ground';
import type { SurfaceMaps } from '../surface';
import type { Stage } from './types';

/** Pictures that were made, for every view of the page: another place, or the same in its old look again, need not wait for them. */
const kept = new Map<string, SurfaceMaps>(), MOST = 48e6;
let held = 0;
const keep = (key: string, m: SurfaceMaps): void => {
  kept.set(key, m), (held += m.color.length + m.detail.length);
  for (const [k, o] of kept) {
    if (held <= MOST || k === key) break;
    kept.delete(k), (held -= o.color.length + o.detail.length);
  }
};
interface Sheets {
  key: string;
  size: number;
  style: SurfaceStyle;
  color: THREE.DataArrayTexture;
  detail: THREE.DataArrayTexture;
  deep: Float32Array;
  has: Set<string>;
  /** Those that could not be made, and are not waited for: they keep their plain colour. */
  lacks: Set<string>;
  /** Pictures asked for and still to come. */
  waits: number;
}
type SurfaceStyle = Stage['look']['surface'];
export interface Surfaces {
  /** To be put among a shader's: `uColors` (sRGB colour, and height), `uDetails` (facing in x and y, dullness, light), `uKinds` (see `SURFACES_GLSL`). */
  uniforms: { uColors: THREE.IUniform; uDetails: THREE.IUniform; uKinds: THREE.IUniform };
  /** The layer of a surface: the same for as long as the view lives. Its picture is asked for if it was not yet. */
  layer(id: string, near?: number): number;
  restyle(lost?: boolean): void;
  /** Gives what grows its colour at a time of the year (`Lying.year`). */
  turn(year: number): void;
  /** Whether a picture that was asked for is still to come. */
  busy(): boolean;
  dispose(): void;
}
/** Reads of a surface what `Surfaces` keeps of it: metres its picture covers, metres from its lowest height to its highest, how dull it is, whether its picture is there; whether it is drawn from the side too, whether it may be shifted, its own number, whether it is blades that water sinks between; its colour and the one it varies towards, linear; and what the time of the year makes of them. */
export const SURFACES_GLSL = /* glsl */ `
uniform highp sampler2DArray uColors; uniform highp sampler2DArray uDetails; uniform highp sampler2D uKinds;
#define kindOf(layer, row) texelFetch(uKinds, ivec2(int(layer), row), 0)
/* what makes the colour of its whole picture white; what the year does to it; and what it takes to go over to its other colour, with that of the year in it. (Another renderer may have them ready) */
#define overOf(layer) (1.0 / max(textureLod(uColors, vec3(0.5, 0.5, layer), 16.0).rgb, 0.003))
#define turnedOf(layer) kindOf(layer, 4).rgb
#define otherOf(layer) (kindOf(layer, 3).rgb / max(kindOf(layer, 2).rgb, vec3(0.01)) * kindOf(layer, 4).rgb)
`;

export { turnOf } from '../paint/ground';

/** Has a picture in layers sent whole the next time: a card that is another, or has lost what it had, knows none of those that came before the newest. */
export const whole = (t: THREE.DataArrayTexture): void => void (t.clearLayerUpdates(), (t.userData.sent = false), (t.needsUpdate = true));

export function makeSurfaces(stage: Stage): Surfaces {
  const layers = new Map<string, number>(), info = new Float32Array(COLUMNS * ROWS * 4), kinds = new THREE.DataTexture(info, COLUMNS, ROWS, THREE.RGBAFormat, THREE.FloatType);
  let shown: Sheets | null = null, coming: Sheets | null = null, over = false;
  const uniforms: Surfaces['uniforms'] = { uColors: { value: null }, uDetails: { value: null }, uKinds: { value: kinds } };
  const texture = (size: number, depth: number, srgb: boolean): THREE.DataArrayTexture => {
    const t = new THREE.DataArrayTexture(new Uint8Array(size * size * depth * 4), size, size, depth);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.generateMipmaps = true), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.magFilter = THREE.LinearFilter), (t.anisotropy = stage.quality.id === 'phone' ? 2 : stage.quality.id === 'low' ? 4 : 8), (t.needsUpdate = true), (t.onUpdate = () => void (t.userData.sent = true));
    return t;
  };
  const sheets = (style: SurfaceStyle, size: number): Sheets => {
    const depth = size >= 1024 ? 12 : 16;
    return { key: `${style}/${size}`, size, style, color: texture(size, depth, true), detail: texture(size, depth, false), deep: new Float32Array(COLUMNS), has: new Set(), lacks: new Set(), waits: 0 };
  };
  const drop = (s: Sheets | null): void => (s?.color.dispose(), s?.detail.dispose());
  const show = (s: Sheets): void => {
    if (shown !== s) drop(shown), (shown = s);
    (uniforms.uColors.value = s.color), (uniforms.uDetails.value = s.detail);
    for (const [id, l] of layers) (info[l * 4 + 1] = s.deep[l]), (info[l * 4 + 3] = s.has.has(id) ? 1 : 0);
    kinds.needsUpdate = true;
  };
  const tell = (id: string, l: number): void => {
    const k = kindOf(id, stage.land.model.look.paints?.[id]);
    (k[1] = info[l * 4 + 1]), (k[3] = info[l * 4 + 3]);
    for (let row = 0; row < ROWS - 1; row++) info.set(k.slice(row * 4, row * 4 + 4), (row * COLUMNS + l) * 4);
  };
  let year = 1.5;
  const turned = (id: string, l: number): void => {
    info.set(turnOf(id, year), (4 * COLUMNS + l) * 4);
  };
  const put = (s: Sheets, id: string, m: SurfaceMaps): void => {
    const l = layers.get(id)!;
    if (l >= s.color.image.depth) {
      // room for more: all of them once over, which is seldom
      const depth = Math.min(COLUMNS, Math.max(l + 1, s.color.image.depth + 8)), color = texture(s.size, depth, true), detail = texture(s.size, depth, false);
      (color.image.data as Uint8Array).set(s.color.image.data as Uint8Array), (detail.image.data as Uint8Array).set(s.detail.image.data as Uint8Array), drop(s), (s.color = color), (s.detail = detail);
    }
    const at = l * s.size * s.size * 4;
    for (const [t, d] of [[s.color, m.color], [s.detail, m.detail]] as const) {
      (t.image.data as Uint8Array).set(d, at);
      // (one that was never sent goes whole)
      if (t.userData.sent) t.addLayerUpdate(l);
      t.needsUpdate = true;
    }
    (s.deep[l] = m.deep), s.has.add(id);
  };
  const settle = (): void => {
    if (coming && [...layers.keys()].every((id) => coming!.has.has(id) || coming!.lacks.has(id))) show(coming), (coming = null);
    else if (shown && !coming) show(shown);
  };
  const ask = (s: Sheets, id: string, near: number): void => {
    const key = `${id}/${s.key}`, had = kept.get(key);
    if (had) return put(s, id, had);
    s.waits++;
    void stage.make.ask('surface', { id, size: s.size, style: s.style }, () => (over || (s !== shown && s !== coming) ? Infinity : near)).then((m) => {
      if (over) return;
      s.waits--, keep(key, m);
      if (s === shown || s === coming) put(s, id, m), settle();
    }, (e) => (s.waits--, s.lacks.add(id), console.error(e), over || settle()));
  };
  const start = (): void => {
    const s = sheets(stage.look.surface, stage.look.facet ? 8 : stage.quality.texture);
    if (shown) drop(coming), (coming = s);
    else shown = s;
    if (!stage.look.facet) for (const id of layers.keys()) ask(s, id, 1);
    else for (const id of layers.keys()) s.has.add(id);
    shown === s ? show(s) : settle();
  };
  (kinds.minFilter = kinds.magFilter = THREE.NearestFilter), start();
  return {
    uniforms,
    layer(id, near = 0) {
      let l = layers.get(id);
      if (l === undefined) {
        layers.set(id, (l = layers.size));
        if (l >= COLUMNS) throw new Error(`more than ${COLUMNS} surfaces in one place`);
        tell(id, l), turned(id, l), (kinds.needsUpdate = true);
        if (!stage.look.facet) for (const s of [shown, coming]) s && ask(s, id, near);
        settle();
      }
      return l;
    },
    restyle(lost) {
      if (lost) for (const s of new Set([shown, coming])) if (s) whole(s.color), whole(s.detail);
      for (const [id, l] of layers) tell(id, l);
      if (`${stage.look.surface}/${stage.look.facet ? 8 : stage.quality.texture}` !== (coming ?? shown)?.key) start();
      else kinds.needsUpdate = true;
    },
    turn(y) {
      if (Math.abs(y - year) < 0.01) return;
      year = y;
      for (const [id, l] of layers) turned(id, l);
      kinds.needsUpdate = true;
    },
    busy: () => !!coming || !!shown?.waits,
    dispose: () => ((over = true), drop(shown), drop(coming), kinds.dispose()),
  };
}
