// The sea, the lakes and the rivers. All of it lies on the land's own lattice: near the eye finely and farther off in wider
// squares, and where there is a sea, on past the edge of the place to the horizon.
import * as THREE from 'three';
import { meets, type Rect } from '../geom';
import { waterAt, type Tile } from '../land';
import type { Buffers } from '../mesh/types';
import type { Now } from '../sky';
import { fallView } from './fall';
import { foamMap } from './foam';
import { icesOf, liquidMaterial } from './liquid';
import { mirrorOf } from './mirror';
import { finer, lies, opens, openSheet, rectOf, seams, sheetOf, stitch, waterTiles, type Sheet } from './sheets';
import { shoreOf } from './shore';
import { fallMaterials, mistOf, sheetOfFall } from './spray';
import { swells, type Swells } from './swell';
import type { Frame, Piece, Stage } from './types';
import { shaftsOf } from './under';

interface Laid {
  tile: Tile;
  /** Its water in the place, and past the edge; and what falls in it. */
  parts: { mesh: THREE.Mesh; rims: Uint32Array[]; seams: number }[];
  fall?: THREE.Mesh;
  /** When it was last wanted. */
  last: number;
}
/** What each liquid throws back of what falls straight on it, how bright its foam is and how much of its own colour that has, and what light it has of itself. */
const SHADES: Record<string, [number, number, number, number]> = { water: [0.02, 1, 0, 0], acid: [0.03, 0.9, 0.35, 0.14], methane: [0.012, 0.7, 0.1, 0] };
/** Tiles that are kept for a while after they are out of sight. */
const KEPT = 24;
const nameOf = (t: Tile): string => `${t.level}/${t.i}/${t.j}`;

/** All the water of a place and what falls from its sky. `told` hears of each stroke of lightning as it is seen: how far off it was, and in how many seconds its thunder comes. */
export function waterView(stage: Stage, told?: (far: number, seconds: number) => void): Piece {
  const object = new THREE.Group(), made = new Map<string, Laid>(), asked = new Set<string>(), stale = new Set<string>(), wholes = new Map<string, ReturnType<typeof stage.make.ask<'water'>>>(), shore = shoreOf(stage.land), mirror = mirrorOf(stage), V4 = () => ({ value: new THREE.Vector4() });
  const own: Record<string, THREE.IUniform> = {
    uLie: V4(), uIceAt: { value: new Float32Array(11) }, uTint: { value: new THREE.Vector3() }, uShadeOf: V4(), uDrops: { value: 0 }, uFoamMap: { value: foamMap() },
  };
  let sea: Swells, mats: { near: THREE.ShaderMaterial; open: THREE.ShaderMaterial; sheet: THREE.ShaderMaterial; mist: THREE.ShaderMaterial }, mist: THREE.Mesh | undefined, shafts: ReturnType<typeof shaftsOf> | undefined, goal: Tile[] = [], shown = new Set<string>(), left = 0, count = 0, near = 0;
  const eye = new THREE.Vector3(), set = { at: new THREE.Vector3(NaN), near: 0, least: 0 };
  const style = (): void => {
    const { look, quality, land: { model } } = stage, was = sea && [sea, ...Object.values(mats)];
    sea = swells(model, quality.texture <= 128 ? 128 : 256);
    Object.assign(stage.air.uniforms, sea.ripple);
    const c = new THREE.Color(model.waters.tint), u = { ...stage.air.uniforms, ...own, ...sea.uniforms, ...shore.uniforms, ...mirror.uniforms }, o = { look, of: model.waters.of, reaches: quality.texture <= 128 ? 0 : quality.texture <= 256 ? 10 : 14 };
    own.uTint.value.set(c.r, c.g, c.b), own.uShadeOf.value.set(...(SHADES[o.of] ?? SHADES.water)), (near = quality.ground * (opens(stage.land) ? 0.6 : 1));
    mats = { near: liquidMaterial(u, o), open: liquidMaterial(u, { ...o, open: true }), ...fallMaterials(u, look, o.of) };
    for (const l of made.values()) l.parts.forEach(({ mesh }) => (mesh.material = mesh.userData.open ? mats.open : mats.near)), l.fall && (l.fall.material = mats.sheet);
    was?.forEach((x) => x.dispose());
    // (nothing thick is flung up as mist)
    const puffs = o.of === 'lava' || o.of === 'tar' ? null : mistOf(stage.land, Math.min(26, 6 + quality.calls / 90));
    if (mist) object.remove(mist), mist.geometry.dispose(), (mist = undefined);
    if (shafts) object.remove(shafts), shafts.geometry.dispose(), shafts.material.dispose(), (shafts = undefined);
    if (quality.mirror) object.add((shafts = shaftsOf(u, look, mirror)));
    if (puffs) (mist = new THREE.Mesh(puffs, mats.mist)), (mist.renderOrder = 2), object.add(mist);
  };
  style();
  // (lava lights what stands by it: one lamp, over the middle of what of it lies near the eye. It is there from the first, since another lamp makes every material anew)
  const hot = stage.land.model.waters.of === 'lava' ? new THREE.PointLight('#ff5a16', 0, 70, 2) : null, over = new THREE.Vector3();
  let looked = -1;
  if (hot) object.add(hot);
  const heat = (p: THREE.Vector3, n: Now, dt: number): void => {
    if (!hot) return;
    if (looked < 0 || (count - looked) % 12 === 0) {
      let sum = 0;
      looked = count, over.set(0, 0, 0);
      for (let k = 0; k < 48; k++) {
        const r = 2 + 34 * (k / 48) ** 1.5, a = k * 2.4, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, w = waterAt(stage.land, x, z), much = w ? 1 / (4 + r) : 0;
        if (w && Math.abs(w.level - p.y) < 40) (sum += much), over.add(new THREE.Vector3(x, w.level + 3, z).multiplyScalar(much));
      }
      if (sum) over.divideScalar(sum), hot.intensity || hot.position.copy(over);
      hot.userData.much = Math.min(1, sum);
    }
    hot.position.lerp(over, Math.min(1, dt * 3)), (hot.intensity = (170 * hot.userData.much) / n.light.expose);
  };
  const weather = fallView(stage, foamMap(), told);
  object.add(weather.object);
  const take = (l: Laid): void => {
    for (const { mesh } of l.parts) object.remove(mesh), mesh.geometry.dispose();
    if (l.fall) object.remove(l.fall), l.fall.geometry.dispose();
  };
  const meshOf = (s: Sheet, open: boolean): Laid['parts'][number] => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(s.position, 3)).setAttribute('depth', new THREE.BufferAttribute(s.depth, 1)).setAttribute('flow', new THREE.BufferAttribute(s.flow, 2)).setAttribute('of', new THREE.BufferAttribute(s.of, 3)).setIndex(new THREE.BufferAttribute(s.index, 1));
    g.computeBoundingSphere(), (g.boundingSphere!.radius += 9);
    const mesh = new THREE.Mesh(g, open ? mats.open : mats.near);
    (mesh.receiveShadow = true), (mesh.matrixAutoUpdate = false), (mesh.userData.open = open), (mesh.visible = false), (mesh.onBeforeRender = (r, _s, c) => mirror.take(r, c)), object.add(mesh);
    return { mesh, rims: s.rims, seams: 0 };
  };
  /** What a tile is made from: itself, or one of the land's own lattice where it is finer than that. */
  const wholeOf = (t: Tile): Tile => (t.level < 0 ? { level: 0, i: t.i >> -t.level, j: t.j >> -t.level } : t);
  const cut = (s: Sheet | null, t: Tile): Sheet | null => {
    for (let l = -1; s && l >= t.level; l--) s = finer(stage.land, { level: l, i: t.i >> (l - t.level), j: t.j >> (l - t.level) }, s);
    return s;
  };
  const put = (k: string, tile: Tile, water: Buffers | undefined, fall?: Buffers): void => {
    const whole = wholeOf(tile), open = lies(stage.land, tile).outside && opens(stage.land) ? cut(openSheet(stage.land, whole), tile) : null, had = made.get(k), l: Laid = { tile, parts: [], last: count }, here = water?.index!.length ? cut(sheetOf(stage.land, whole, water), tile) : null;
    if (here) l.parts.push(meshOf(here, false));
    if (open) l.parts.push(meshOf(open, true));
    if (fall) (l.fall = new THREE.Mesh(sheetOfFall(stage.land, fall), mats.sheet)), (l.fall.renderOrder = 1), (l.fall.receiveShadow = true), (l.fall.visible = false), object.add(l.fall);
    if (had) take(had);
    made.set(k, l), asked.delete(k), stale.delete(k);
    if (shown.has(k)) show();
  };
  const seenOf = (k: string, is: boolean): void => {
    const l = made.get(k);
    l?.parts.forEach(({ mesh }) => (mesh.visible = is));
    if (l?.fall) l.fall.visible = is;
  };
  /** Draws the tiles of the goal and no others, each edge along what lies beside it. */
  const show = (): void => {
    const names = goal.map(nameOf), side = seams(goal);
    for (const k of shown) if (!names.includes(k)) seenOf(k, false);
    names.forEach((k, n) => (seenOf(k, true), made.get(k)?.parts.forEach((p) => {
      if (p.seams === side[n]) return;
      const index = p.mesh.geometry.index!;
      stitch(index.array as Uint32Array, p.rims, p.seams, side[n]), (p.seams = side[n]), (index.needsUpdate = true);
    })));
    shown = new Set(names);
  };
  const tell = (n: Now): void => {
    const { land: { model, step } } = stage, { state } = n, w = state.weather;
    own.uLie.value.set(state.tide ?? 0, state.flood ?? 0, near, step), (own.uDrops.value = w.falls === 'rain' || w.falls === 'hail' ? w.hard : 0), icesOf(model, n, own.uIceAt.value as Float32Array);
    sea.update(n);
  };
  return {
    object, busy: () => !goal.length || left > 0 || stale.size > 0,
    update(f) {
      const p = eye.setFromMatrixPosition(f.camera.matrixWorld);
      count++, tell(f.now), weather.update(f), heat(p, f.now, f.dt);
      if (shafts) shafts.visible = stage.air.uniforms.uUnder.value.z > 0.5;
      // (a goal is reached before the next is set, so that one who flies fast still sees water; and one who stands still wants no other)
      if (!left) {
        const least = stage.quality.calls < 1000 ? 0 : stage.land.step > 1 ? -2 : -1, still = near === set.near && least === set.least && p.distanceTo(set.at) < near * 0.04;
        if (still && !stale.size) return;
        if (!still) (goal = waterTiles(stage.land, [p.x, p.y, p.z], near, least)), set.at.copy(p), (set.near = near), (set.least = least);
      }
      left = 0;
      for (const t of goal) {
        const k = nameOf(t), l = made.get(k);
        if (l && !stale.has(k)) {
          l.last = count;
          continue;
        }
        left += +!l;
        if (asked.has(k)) continue;
        asked.add(k);
        const [x0, z0, x1, z1] = rectOf(stage.land, t);
        if (lies(stage.land, t).inside) {
          // (four fine ones are of one, which is made once)
          const whole = wholeOf(t), name = nameOf(whole);
          let g = t.level < 0 ? wholes.get(name) : undefined;
          if (!g) (g = stage.make.ask('water', { tile: whole }, Math.hypot((x0 + x1) / 2 - p.x, (z0 + z1) / 2 - p.z) + 50)), t.level < 0 && wholes.set(name, g);
          void g.then((m) => put(k, t, m?.groups[0].parts.water, t.level > 0 || (t.i === whole.i << -t.level && t.j === whole.j << -t.level) ? m?.groups[0].parts.fall : undefined));
        }
        else if (performance.now() < f.until || left === 1) put(k, t, undefined);
        else asked.delete(k);
      }
      if (!left) {
        if (!stale.size) wholes.clear();
        if (goal.some((t) => !shown.has(nameOf(t))) || shown.size !== goal.length) show();
        if (made.size > goal.length + KEPT) for (const [k, l] of [...made].sort((a, b) => a[1].last - b[1].last).slice(0, made.size - goal.length - KEPT)) if (!shown.has(k)) take(l), made.delete(k), stale.delete(k);
      } else if (!shown.size) for (const t of goal) seenOf(nameOf(t), true);
    },
    before: (f) => (sea.paint(f.renderer), mirror.sky(f)),
    restyle: () => (style(), weather.restyle()),
    changed(dirty: Rect[]) {
      weather.changed(dirty), wholes.clear();
      const wanted = new Set(goal.map(nameOf));
      for (const [k, l] of [...made]) if (dirty.some((d) => meets(d, rectOf(stage.land, l.tile)))) wanted.has(k) ? stale.add(k) : (take(l), made.delete(k));
    },
    dispose: () => (weather.dispose(), made.forEach(take), made.clear(), mist?.geometry.dispose(), shafts?.geometry.dispose(), shafts?.material.dispose(), sea.dispose(), Object.values(mats).forEach((m) => m.dispose()), hot?.dispose(), shore.dispose(), mirror.dispose()),
  };
}
