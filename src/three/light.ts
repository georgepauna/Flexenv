// The lamps of the moment, for the land and for whatever a game puts on it: the sun (at night the moon) with shadows that go
// with the eye, a second sun where there is one, the sky from above and the ground from below. Then the two things that no
// lamp of an engine does: the shade of whole hills, as far as one sees, and the sky as an environment for what mirrors it.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import type { P3 } from '../geom';
import type { Land } from '../land';
import { cubic } from '../land/raster';
import { skyAt, type Daylight, type Now } from '../sky';
import type { Air } from './air';
import { groundFar, type Frame, type Quality, type Stage } from './types';

/**
 * `hillsLit(place)`: how much of the main light the hills let come to a place, 0 to 1. The land's own height is swept once along
 * the way of the light, and what is left at each point is how high the shade stands over it: so a tree on a slope is told in shade by its foot and in light by its top.
 */
export const HILLS_GLSL = /* glsl */ `
uniform highp sampler2D uHills; uniform vec4 uHillsAt;
float hillsLit(vec3 place) {
  vec2 uv = (place.xz - uHillsAt.xy) * uHillsAt.zw; if (uHillsAt.z <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  // (the sun is no point: the edge of a shade is the softer the longer it is)
  vec2 h = texture(uHills, uv).rg; return smoothstep(-0.5, 0.5, (place.y - h.x) / max(h.y, 0.5));
}`;
/** What three.js asks its shadows with, but that a place is lifted off its own shade by as much more in the farther of the two maps as that is coarser: by one measure for both either the near one stands off its things or the far one has a grain. For `#include <shadowmap_pars_fragment>`. */
export const SHADOWS_GLSL = (): string => THREE.ShaderChunk.shadowmap_pars_fragment.replace('sunLightShadow.shadowNormalBias', '( sunLightShadow.shadowNormalBias * mix( 1.0, 3.7, smoothstep( sunShadowCascade[ shadowIndex * SUN_LIGHT_CASCADES ].z, sunShadowCascade[ shadowIndex * SUN_LIGHT_CASCADES ].y, vSunShadowWorldPosition.w ) ) )');
/** Points a side of that sweep, and how far the light may go on before it is swept anew, as a share of the length of shadows. */
const SWEEP = 256, MOVED = 0.012;
/** How much of its colour the sky's light loses on what it falls on. */
const PALE = 0.35;
/** Points of a picture that tell how near and how far off the ground in it is. */
const RIMS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;

/** Fills `out` with two numbers a point: how high the shade stands, metres over the sea, and over how many metres its edge is soft. `to` is the way to the light. */
export function shadeOfHills(h: Float32Array, nx: number, nz: number, cell: number, to: P3, out: Float32Array): void {
  const flat = Math.hypot(to[0], to[2]), low = to[1] / Math.max(flat, 1e-4), NONE = -1e5;
  if (flat < 0.02 || low <= 0) {
    for (let k = 0; k < nx * nz; k++) (out[k * 2] = to[1] <= 0 && flat >= 0.02 ? 1e5 : NONE), (out[k * 2 + 1] = 1);
    return;
  }
  // a row at a time away from the light, each from the one before it, askew by as much as the light goes sideways meanwhile
  const along = Math.abs(to[0]) >= Math.abs(to[2]), n = along ? nx : nz, m = along ? nz : nx, a = along ? 1 : nx, b = along ? nx : 1, main = along ? to[0] : to[2], side = along ? to[2] : to[0], from = main > 0 ? n - 1 : 0, step = main > 0 ? -1 : 1, slip = side / Math.abs(main), far = cell * Math.sqrt(1 + slip * slip), falls = low * far, soft = 0.009 * far;
  for (let q = 0; q < n; q++) {
    const i = from + q * step;
    for (let j = 0; j < m; j++) {
      const k = i * a + j * b;
      (out[k * 2] = NONE), (out[k * 2 + 1] = 1);
      if (!q) continue;
      const v = j + slip, c = Math.min(m - 2, Math.max(0, Math.floor(v))), t = Math.min(1, Math.max(0, v - c)), was = (i - step) * a, e = was + c * b, f = e + b, over = h[e] + (h[f] - h[e]) * t, shade = out[e * 2] + (out[f * 2] - out[e * 2]) * t;
      if (v < 0 || v > m - 1) continue;
      // (the edge begins sharp at each crest and is the softer the farther it has come)
      if (over > shade) (out[k * 2] = over - falls), (out[k * 2 + 1] = 1 + soft);
      else (out[k * 2] = shade - falls), (out[k * 2 + 1] = (out[e * 2 + 1] + (out[f * 2 + 1] - out[e * 2 + 1]) * t) + soft);
    }
  }
}

export interface Lamps {
  object: THREE.Group;
  /** The main light. It casts shadows as far as the quality says, sharp near the eye and coarser past that; its `position` is the way to it. */
  sun: SunLight | THREE.DirectionalLight;
  /** The sky, and what is under it, as three.js takes an environment; null until the first frame. It is made anew as the light changes, always the same object from one to the next. */
  readonly environment: THREE.Texture | null;
  update(f: Frame): void;
  restyle(): void;
  changed(): void;
  dispose(): void;
}
const same = (a: THREE.Vector3, b: P3, by: number): boolean => Math.abs(a.x - b[0]) < by && Math.abs(a.y - b[1]) < by && Math.abs(a.z - b[2]) < by;

export function makeLamps(stage: Stage): Lamps {
  const object = new THREE.Group(), second = new THREE.DirectionalLight(0xffffff, Math.PI), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI), hills = hillsOf(stage.air), around = environment();
  let sun!: Lamps['sun'], flat: THREE.Camera | null = null, off = 0, deep = 0, wide = 0;
  const shadows = (q: Quality): void => {
    const s = sun.shadow;
    if (s.mapSize.x !== q.shadow) s.map?.dispose(), (s.map = null), s.mapSize.set(q.shadow, q.shadow);
    // (three.js fits both its maps to what is seen as far as this)
    const far = ((s.camera as THREE.OrthographicCamera).far = deep || q.shade);
    (s.bias = -0.0001), (s.normalBias = (1.3 * (wide || far)) / q.shadow), (s.radius = q.shadow >= 2048 ? 1.6 : 1.2);
  };
  const lamp = (): void => {
    const q = stage.quality, was = sun;
    sun = q.shadow ? new SunLight(0xffffff, Math.PI) : new THREE.DirectionalLight(0xffffff, Math.PI);
    if (was) object.remove(was), was.dispose();
    object.add(sun);
    if (q.shadow) (sun.castShadow = true), shadows(q), nearer((sun as SunLight).shadow);
  };
  /**
   * A camera without perspective shows as much from any distance and is mostly put far off, where three.js, which fits its maps to what lies before a camera, would find air alone. So it is shown one that stands `off` metres nearer and begins
   * to see there, whatever its own `near` is, and how far things are (`_cascadeData`: where each map begins and ends) is told again as from where the camera is.
   */
  const nearer = (s: SunLight['shadow'] & { _cascadeData?: THREE.Vector4[] }): void => {
    const fit = s.updateMatrices, at = new THREE.Matrix4(), lens = new THREE.Matrix4();
    s.updateMatrices = (light, camera) => {
      if (!camera || camera !== flat) return fit.call(s, light, camera);
      const l = off / Math.hypot(...([8, 9, 10] as const).map((k) => camera.matrixWorld.elements[k]));
      at.copy(camera.matrixWorld), [12, 13, 14].forEach((k) => (at.elements[k] -= at.elements[k - 4] * l));
      lens.copy(camera.projectionMatrixInverse), (lens.elements[10] = lens.elements[14] = 0);
      fit.call(s, light, Object.create(camera, { matrixWorld: { value: at }, projectionMatrixInverse: { value: lens }, near: { value: 0 }, far: { value: deep } }) as THREE.Camera);
      s._cascadeData?.forEach((c, i) => c.set(i ? c.x + off : c.x, c.y + off, c.z + off, c.w));
    };
  };
  /** How deep the ground in the picture of a camera without perspective lies, from the nearest of it and the trees that stand there to the farthest, and how far off that begins. */
  const flatly = (f: Frame): void => {
    const q = stage.quality, was = `${deep}/${wide}`, far = f.mid && q.shadow ? RIMS.map(([x, y]) => groundFar(stage.land, f.camera, x, y)).filter((d) => d < Infinity) : [];
    (flat = far.length ? f.camera : null), (off = deep = wide = 0);
    if (flat) {
      const p = f.camera.projectionMatrix.elements, e = f.camera.matrixWorld.elements, across = Math.hypot(2 / p[0], 2 / p[5]), from = Math.min(...far) - 6 - (30 * Math.abs(e[9])) / Math.hypot(e[8], e[9], e[10]), to = Math.max(...far) + 6;
      // (in steps, or their points would crawl over the ground with every step of the camera; and no deeper than leaves them fine enough: what is nearest is kept)
      deep = Math.min(2 ** (Math.ceil(4 * Math.log2(Math.max(q.shade, to - from))) / 4), Math.max(3 * q.shade, 2 * across));
      (off = from), (wide = Math.hypot(across, deep / 2) / 2);
    }
    if (was !== `${deep}/${wide}` && q.shadow) shadows(q);
  };
  lamp(), object.add(sky, second), object.add(second.target);
  return {
    object,
    get sun() {
      return sun;
    },
    get environment() {
      return around.texture;
    },
    update(f) {
      const { light: l } = f.now;
      // (an eye, and a photograph's white, take some of the blue of what the sky lights for white: with all of it shade is slate and not shade)
      const [r, g, b] = l.above, white = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sun.color.setRGB(...l.sun), sky.color.setRGB(r + (white - r) * PALE, g + (white - g) * PALE, b + (white - b) * PALE), sky.groundColor.setRGB(...l.below);
      sun.position.set(...l.to);
      const two = l.others[0];
      second.visible = !!two;
      if (two) second.color.setRGB(...two.sun), second.position.set(...two.to);
      flatly(f), hills.update(l.to), around.update(f);
    },
    restyle() {
      if (!!stage.quality.shadow !== sun instanceof SunLight) lamp();
      else if (stage.quality.shadow) shadows(stage.quality);
    },
    changed: () => hills.changed(stage.land),
    dispose: () => (sun.dispose(), second.dispose(), sky.dispose(), hills.dispose(), around.dispose()),
  };

  function hillsOf(air: Air): { update(to: P3): void; changed(land: Land): void; dispose(): void } {
    const data = new Float32Array(SWEEP * SWEEP * 2), half = new Uint16Array(SWEEP * SWEEP * 2), t = new THREE.DataTexture(half, SWEEP, SWEEP, THREE.RGFormat, THREE.HalfFloatType), at: THREE.Vector4 = air.uniforms.uHillsAt.value, last = new THREE.Vector3();
    let h: Float32Array = new Float32Array(0), wide = 1;
    (t.minFilter = t.magFilter = THREE.LinearFilter), (t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping);
    air.uniforms.uHills.value = t;
    const changed = (land: Land): void => {
      // the place with as much again round it: hills outside throw their shade in
      const { model, beyond: b } = land, [w, d] = model.size, long = Math.max(w, d) * (b ? 1.6 : 1);
      (wide = long / (SWEEP - 1)), (h = new Float32Array(SWEEP * SWEEP));
      for (let j = 0, k = 0; j < SWEEP; j++) for (let i = 0; i < SWEEP; i++, k++) {
        const x = i * wide - long / 2, z = j * wide - long / 2;
        if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) h[k] = cubic(land.height, land.nx, land.nz, (x + w / 2) / land.cell, (z + d / 2) / land.cell) + Math.max(0, cubic(land.ice, land.nx, land.nz, (x + w / 2) / land.cell, (z + d / 2) / land.cell));
        else h[k] = b ? cubic(b.height, b.nx, b.nz, x / b.cell + (b.nx - 1) / 2, z / b.cell + (b.nz - 1) / 2) : -1e4;
      }
      at.set(-long / 2 - wide / 2, -long / 2 - wide / 2, 1 / (long + wide), 1 / (long + wide)), last.set(9, 9, 9);
    };
    changed(stage.land);
    return {
      changed,
      update(to) {
        // (as the sun sinks shadows grow the faster: what counts is how far their ends have gone)
        const by = MOVED * Math.max(0.02, to[1]) * (to[1] > 0 ? 1 : 100);
        if (same(last, to, by)) return;
        last.set(...to), shadeOfHills(h, SWEEP, SWEEP, wide, to, data);
        for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.max(-65000, Math.min(65000, data[i])));
        t.needsUpdate = true;
      },
      dispose: () => (t.dispose(), at.set(0, 0, 0, 0), (air.uniforms.uHills.value = null)),
    };
  }
}

/** The sky all round as a small picture, made on this thread from the same numbers as the sky that is drawn, and turned into what three.js mirrors. */
function environment(): { readonly texture: THREE.Texture | null; update(f: Frame): void; dispose(): void } {
  const W = 48, H = 24, data = new Uint16Array(W * H * 4), picture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType), seen = new THREE.Vector3(9, 9, 9), was = new THREE.Vector3();
  (picture.mapping = THREE.EquirectangularReflectionMapping), (picture.minFilter = picture.magFilter = THREE.LinearFilter), (picture.wrapS = THREE.RepeatWrapping);
  let make: THREE.PMREMGenerator | null = null, target: THREE.WebGLRenderTarget | null = null, mist = -1, kept: object | undefined;
  const paint = (l: Daylight, n: Now): void => {
    const cloud = n.state.weather.cloud * n.state.weather.cloud * 0.85, put = THREE.DataUtils.toHalfFloat;
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
      const up = ((j + 0.5) / H - 0.5) * Math.PI, a = ((i + 0.5) / W - 0.5) * Math.PI * 2, c = Math.cos(up), way: P3 = [c * Math.cos(a), Math.sin(up), c * Math.sin(a)], s = skyAt(l.sky, [way[0], Math.max(way[1], 0.005), way[2]]), t = Math.min(1, Math.max(0, -way[1] * 9)), over = cloud * Math.min(1, Math.max(0, way[1] * 4)), sunny = Math.max(0, way[0] * l.to[0] + way[1] * l.to[1] + way[2] * l.to[2]) ** 6;
      for (let q = 0; q < 3; q++) data[k + q] = put(Math.min(30, (s[q] * (1 - over) + (l.cloud.shade[q] * (1 - sunny * 0.5) + l.cloud.lit[q] * sunny * 0.5) * over) * (1 - t) + l.below[q] * t));
      data[k + 3] = put(1);
    }
    picture.needsUpdate = true;
  };
  return {
    get texture() {
      return target?.texture ?? null;
    },
    update({ renderer, now: n }) {
      const l = n.light, bright = Math.max(...l.above, 1e-4);
      // (on another card, or on this one after its context was lost, there is nothing of it)
      if (kept !== renderer.properties) (kept = renderer.properties), make?.dispose(), target?.dispose(), (make = target = null);
      // (made anew when the light has turned by a degree or two, or is so much stronger or weaker that one would see it)
      if (target && same(seen, l.to, 0.03) && was.distanceTo(new THREE.Vector3(...l.above)) < bright * 0.06 && Math.abs(mist - n.state.weather.cloud) < 0.05) return;
      seen.set(...l.to), was.set(...l.above), (mist = n.state.weather.cloud);
      make ??= new THREE.PMREMGenerator(renderer);
      paint(l, n);
      const out = renderer.getRenderTarget();
      target = make.fromEquirectangular(picture, target as never);
      renderer.setRenderTarget(out);
    },
    dispose: () => (picture.dispose(), make?.dispose(), target?.dispose()),
  };
}
