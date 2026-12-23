// The sea, the lakes and the rivers. All of it lies on the land's own lattice: near the eye finely and farther off in wider
// squares, and where there is a sea, on past the edge of the place to the horizon.
import * as THREE from 'three';
import { meets, type Rect } from '../geom';
import { waterAt, type Tile } from '../land';
import type { Jobs } from '../make';
import { warmthOn, type Now } from '../sky';
import { fallView } from './fall';
import { straight } from './finish';
import { foamMap } from './foam';
import { icesOf, liquidMaterial, type LiquidOptions } from './liquid';
import { mirrorOf } from './mirror';
import { opens, rectOf, seams, stitch, waterTiles, type Sheet } from '../mesh/sheets';
import { bedsOf, shoreOf } from './shore';
import { fallMaterials, mistOf, sheetOfFall, wetOf } from './spray';
import { swells, type Swells } from './swell';
import { eyeOf, type Piece, type Quality, type Stage } from './types';
import { shaftsOf } from './under';
import { wakesOf, type Wakes } from './wake';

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
/** What a metre of water takes of the red, the green and the blue, whatever is in it: so pale sand under it is turquoise. */
const TAKES = [0.3, 0.048, 0.016] as const;
/** What a point of the water may cost at each quality: see `LiquidOptions`. */
const budgetOf = ({ calls, texture }: Quality): Omit<LiquidOptions, 'look' | 'of' | 'open' | 'sees'> =>
  texture <= 128 ? { few: 8, nigh: 22, sharp: 1, skies: 2, reaches: 0, steps: 0, rounds: false } : calls < 1000 ? { few: 10, nigh: 35, sharp: 2, skies: 2, reaches: 6, steps: 0, rounds: false } : calls < 2000 ? { few: 14, nigh: 50, sharp: 4, skies: 2, reaches: 7, steps: 0, rounds: true } : calls < 4000 ? { few: 18, nigh: 70, sharp: 8, skies: 3, reaches: 9, steps: 16, rounds: true } : { few: 20, nigh: 90, sharp: 8, skies: 4, reaches: 14, steps: 26, rounds: true };
/** Tiles that are kept for a while after they are out of sight. */
const KEPT = 24;
const nameOf = (t: Tile): string => `${t.level}/${t.i}/${t.j}`;

/** All the water of a place and what falls from its sky. `told` hears of each stroke of lightning as it is seen: how far off it was, and in how many seconds its thunder comes. */
export function waterView(stage: Stage, told?: (far: number, seconds: number) => void): Piece {
  const object = new THREE.Group(), made = new Map<string, Laid>(), asked = new Set<string>(), stale = new Set<string>(), shore = shoreOf(stage.land), mirror = mirrorOf(stage), V4 = () => ({ value: new THREE.Vector4() });
  const own: Record<string, THREE.IUniform> = {
    uLie: V4(), uIceAt: { value: new Float32Array(11) }, uTint: { value: new THREE.Vector3() }, uShadeOf: V4(), uDrops: { value: 0 }, uFoamMap: { value: foamMap() }, uTakes: V4(), uWeed: { value: 0 }, uBedOf: { value: bedsOf(stage.land) },
  };
  let sea: Swells, wakes: Wakes, mats: { near: THREE.ShaderMaterial; open: THREE.ShaderMaterial; sheet: THREE.ShaderMaterial; mist: THREE.ShaderMaterial; wet: THREE.ShaderMaterial }, mist: THREE.Mesh | undefined, wet: THREE.Mesh | undefined, shafts: ReturnType<typeof shaftsOf> | undefined, goal: Tile[] = [], shown = new Set<string>(), left = 0, count = 0, near = 0, gone = false;
  const eye = new THREE.Vector3(), set = { at: new THREE.Vector3(NaN), near: 0, least: 0 };
  const style = (): void => {
    const { look, quality, land: { model } } = stage, was = sea && [sea, wakes, ...Object.values(mats)], budget = budgetOf(quality), dense = 3 / Math.max(1, model.waters.clear);
    (sea = swells(model, quality.texture <= 128 ? 128 : 256, budget.few, budget.sharp)), (wakes = wakesOf(quality.texture <= 128 ? 160 : quality.calls < 2000 ? 256 : 384));
    Object.assign(stage.air.uniforms, sea.ripple);
    const c = new THREE.Color(model.waters.tint), u = { ...stage.air.uniforms, ...own, ...sea.uniforms, ...shore.uniforms, ...mirror.uniforms, ...wakes.uniforms }, o = { look, of: model.waters.of, ...budget, sees: !straight(stage) };
    own.uTint.value.set(c.r, c.g, c.b), own.uShadeOf.value.set(...(SHADES[o.of] ?? SHADES.water)), (near = quality.ground * (opens(stage.land) ? 0.6 : 1));
    // (what is clear hides little by itself; what is thick with mud hides all)
    const takes = o.of === 'water' ? TAKES : [0, 0, 0];
    own.uTakes.value.set(takes[0], takes[1], takes[2], dense * (0.3 + 0.5 * THREE.MathUtils.smoothstep(dense, 0.25, 1.5)));
    mats = { near: liquidMaterial(u, o), open: liquidMaterial(u, { ...o, open: true }), ...fallMaterials(u, look, o.of) };
    for (const l of made.values()) l.parts.forEach(({ mesh }) => (mesh.material = mesh.userData.open ? mats.open : mats.near)), l.fall && (l.fall.material = mats.sheet);
    was?.forEach((x) => x.dispose());
    // (nothing thick is flung up as mist)
    const puffs = o.of === 'lava' || o.of === 'tar' ? null : mistOf(stage.land, Math.min(26, 6 + quality.calls / 90));
    if (mist) object.remove(mist), mist.geometry.dispose(), (mist = undefined);
    if (shafts) object.remove(shafts), shafts.geometry.dispose(), shafts.material.dispose(), (shafts = undefined);
    if (quality.texture > 128) object.add((shafts = shaftsOf(u, look, mirror, quality.mirror)));
    if (wet) object.remove(wet), wet.geometry.dispose(), (wet = undefined);
    const damp = puffs && quality.texture > 128 ? wetOf(stage.land) : null;
    if (damp) (wet = new THREE.Mesh(damp, mats.wet)), (wet.renderOrder = -1), (wet.onBeforeRender = (r, _s, c) => mirror.take(r, c)), object.add(wet);
    if (puffs) (mist = new THREE.Mesh(puffs, mats.mist)), (mist.renderOrder = 2), object.add(mist);
  };
  style();
  // (lava lights what stands by it: a few lamps, each over the middle of what of it lies near the eye on one side. They are there from the first, since another lamp makes every material anew)
  const hot = stage.land.model.waters.of === 'lava' ? Array.from({ length: stage.quality.calls < 1000 ? 1 : stage.quality.calls < 2000 ? 2 : 3 }, () => ({ lamp: new THREE.PointLight('#ff5a16', 0, 70, 2), over: new THREE.Vector3(), much: 0 })) : [];
  let looked = -1;
  for (const { lamp } of hot) object.add(lamp);
  const heat = (p: THREE.Vector3, n: Now, dt: number): void => {
    if (!hot.length) return;
    if (looked < 0 || (count - looked) % 12 === 0) {
      const sums = hot.map(() => 0), overs = hot.map(() => new THREE.Vector3()), POINTS = 32 * hot.length;
      looked = count;
      for (let k = 0; k < POINTS; k++) {
        const r = 2 + 38 * (k / POINTS) ** 1.5, a = k * 2.4, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, w = waterAt(stage.land, x, z), much = w ? 1 / (4 + r) : 0, side = Math.floor(((((k * 2.4) / (Math.PI * 2)) % 1) * hot.length));
        if (w && Math.abs(w.level - p.y) < 40) (sums[side] += much), overs[side].add(new THREE.Vector3(x, w.level + 3, z).multiplyScalar(much));
      }
      hot.forEach((h, i) => (sums[i] && (h.over.copy(overs[i]).divideScalar(sums[i]), h.much || h.lamp.position.copy(h.over)), (h.much = Math.min(1, sums[i]))));
    }
    for (const h of hot) h.lamp.position.lerp(h.over, Math.min(1, dt * 3)), (h.lamp.intensity = (190 * h.much) / Math.sqrt(hot.length) / n.light.expose);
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
  const put = (k: string, tile: Tile, { here, open, fall }: Jobs['sheets']['gives']): void => {
    const had = made.get(k), l: Laid = { tile, parts: [], last: count };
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
    // (duckweed: in summer, on what is still and brown)
    const c = own.uTint.value as THREE.Vector3, { clear, of } = model.waters;
    own.uWeed.value = of !== 'water' || n.lying.frozen > 0 ? 0 : THREE.MathUtils.smoothstep(warmthOn(model, state.day), 8, 17) * (1 - THREE.MathUtils.smoothstep(clear, 0.8, 1.7)) * (1 - THREE.MathUtils.smoothstep(0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z, 0.06, 0.12));
    sea.update(n);
  };
  return {
    object, busy: () => !goal.length || left > 0 || stale.size > 0,
    update(f) {
      const p = eyeOf(f, eye);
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
        const [x0, z0, x1, z1] = rectOf(stage.land, t), far = Math.hypot((x0 + x1) / 2 - p.x, (z0 + z1) / 2 - p.z) + 50;
        void stage.make.ask('sheets', { tile: t }, () => (gone ? Infinity : far)).then((m) => gone || put(k, t, m), (e) => (console.error(e), gone || put(k, t, { here: null, open: null })));
      }
      if (!left) {
        if (goal.some((t) => !shown.has(nameOf(t))) || shown.size !== goal.length) show();
        if (made.size > goal.length + KEPT) for (const [k, l] of [...made].sort((a, b) => a[1].last - b[1].last).slice(0, made.size - goal.length - KEPT)) if (!shown.has(k)) take(l), made.delete(k), stale.delete(k);
      } else if (!shown.size) for (const t of goal) seenOf(nameOf(t), true);
    },
    before: (f) => (sea.paint(f.renderer), wakes.paint(f, (stage.air.uniforms.uTread.value as THREE.Vector4[]).filter((t) => t.z > 0 && waterAt(stage.land, t.x, t.y))), mirror.sky(f)),
    restyle: () => (style(), weather.restyle()),
    changed(dirty: Rect[]) {
      weather.changed(dirty), shore.changed(stage.land, dirty);
      const wanted = new Set(goal.map(nameOf));
      for (const [k, l] of [...made]) if (dirty.some((d) => meets(d, rectOf(stage.land, l.tile)))) wanted.has(k) ? stale.add(k) : (take(l), made.delete(k));
    },
    dispose: () => ((gone = true), weather.dispose(), made.forEach(take), made.clear(), mist?.geometry.dispose(), wet?.geometry.dispose(), shafts?.geometry.dispose(), shafts?.material.dispose(), sea.dispose(), wakes.dispose(), Object.values(mats).forEach((m) => m.dispose()), hot.forEach((h) => h.lamp.dispose()), shore.dispose(), mirror.dispose()),
  };
}
