// What a game would put on the land itself, for the land only leaves room for it: a bridge of planks at each crossing, and
// sides and a floor in each open pit. Dressed by the view, so that they stand in the same light, rain and look.
import * as THREE from 'three';
import { groundAt, surfaceMaps, type Floors, type Land, type P3, type V2 } from '../../src';
import type { View } from '../../src/three';
import { bridgeAt, decksOf, type Bridge, type Crossing } from './bridges';

/** Boxes and strips in one mesh, with a picture laid on them by the metre. */
class Boards {
  private at: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private tint: number[] = [];
  private index: number[] = [];
  /** Four corners, counter-clockwise from outside; `us` metres along and `vs` up or across for each. */
  quad(p: P3[], us: number[], vs: number[], tint: number | number[] = 1): void {
    const n = this.at.length / 3, a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), b = new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0])), f = a.cross(b).normalize();
    p.forEach((q, i) => {
      const t = typeof tint === 'number' ? tint : tint[i];
      this.at.push(...q), this.nor.push(f.x, f.y, f.z), this.uv.push(us[i], vs[i]), this.tint.push(t, t, t);
    });
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** A box by its middle and its sides, stood by `m`. */
  box(m: THREE.Matrix4, at: P3, [w, h, d]: P3, tint = 1): void {
    const v = (x: number, y: number, z: number): P3 => new THREE.Vector3(at[0] + (x * w) / 2, at[1] + (y * h) / 2, at[2] + (z * d) / 2).applyMatrix4(m).toArray() as P3, off = (at[0] * 7.3 + at[1] * 3.1 + at[2] * 5.7) % 1;
    const face = (p: P3[], a: number, b: number): void => (a > b ? this.quad(p, [off, off + a, off + a, off], [off, off, off + b, off + b], tint) : this.quad(p, [off, off, off + b, off + b], [off, off + a, off + a, off], tint));
    face([v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)], w, d), face([v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)], w, d);
    face([v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)], w, h), face([v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)], w, h);
    face([v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)], d, h), face([v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)], d, h);
  }
  geometry(metres: number): THREE.BufferGeometry | null {
    if (!this.index.length) return null;
    const g = new THREE.BufferGeometry(), put = (name: string, a: number[], w: number): void => void g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), w));
    put('position', this.at, 3), put('normal', this.nor, 3), put('uv', this.uv.map((v) => v / metres), 2), put('color', this.tint, 3), g.setIndex(this.index);
    return g;
  }
}
/** A point every metre or so along a ring. */
function finely(ring: readonly V2[], by = 1): V2[] {
  return ring.flatMap(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / by));
    return Array.from({ length: n }, (_, k): V2 => [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  });
}

export class Stands {
  readonly object = new THREE.Group();
  private bridges: Bridge[] = [];
  private maps = new Map<string, THREE.DataTexture>();
  private view: View;
  constructor(view: View) {
    this.view = view;
  }

  /** What a foot finds that the land has not: what `About.own` asks. */
  readonly own: Floors = (x, z, from) => decksOf(this.bridges)(x, z, from);
  private picture(surface: string): THREE.DataTexture {
    const style = this.view.look.surface, key = `${surface}/${style}`;
    let t = this.maps.get(key);
    if (!t) {
      const m = surfaceMaps(surface, { size: 128, style }), rgba = m.color.slice();
      for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
      t = new THREE.DataTexture(rgba, m.size, m.size), (t.colorSpace = THREE.SRGBColorSpace), (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.minFilter = THREE.LinearMipmapLinearFilter), (t.magFilter = THREE.LinearFilter), (t.generateMipmaps = true), (t.anisotropy = 4), (t.needsUpdate = true), (t.userData.metres = m.metres);
      this.maps.set(key, t);
    }
    return t;
  }
  private put(b: Boards, surface: string): void {
    const map = this.picture(surface), g = b.geometry(map.userData.metres as number);
    if (!g) return;
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.95, vertexColors: true }));
    (mesh.castShadow = mesh.receiveShadow = true), this.object.add(this.view.dress(mesh));
  }
  build(land: Land, crossings: readonly Crossing[]): void {
    this.clear();
    const wood = new Boards(), earth = new Boards();
    this.bridges = crossings.map(bridgeAt), this.bridges.forEach((q, i) => this.bridge(wood, q, crossings[i].level - crossings[i].deep));
    for (const l of land.laid) if (l.work.kind === 'pit') this.pit(earth, land, l.work.outline, (l.y ?? 0) - l.work.depth);
    this.put(wood, 'deadwood'), this.put(earth, 'dirt');
  }
  /** `bed` is how high the bottom of what it goes over is. */
  private bridge(b: Boards, { at, turn, long, wide }: Bridge, bed: number): void {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(...at), planks = Math.round(long / 0.32), foot = bed - 0.6 - at[1], bays = Math.max(1, Math.round(long / 5));
    for (let i = 0; i < planks; i++) b.box(m, [((i * 0.37) % 0.12) - 0.06, -0.035, -long / 2 + (i + 0.5) * (long / planks)], [wide, 0.07, long / planks - 0.025], 0.82 + ((i * 0.618) % 1) * 0.3);
    for (const x of [-1, 1]) {
      b.box(m, [x * (wide / 2 - 0.3), -0.24, 0], [0.22, 0.34, long], 0.7);
      for (const y of [0.55, 1]) b.box(m, [x * (wide / 2 - 0.08), y, 0], [0.07, 0.1, long], 0.95);
      for (let i = 0; i <= bays * 2; i++) b.box(m, [x * (wide / 2 - 0.08), 0.42, -long / 2 + 0.1 + (i * (long - 0.2)) / (bays * 2)], [0.12, 1.24, 0.12], 0.85);
      // (piers stand in the water between the banks alone)
      for (let i = 1; i < bays; i++) b.box(m, [x * (wide / 2 - 0.3), (foot - 0.35) / 2, -long / 2 + (i * long) / bays], [0.3, -foot - 0.35, 0.3], 0.6);
    }
    for (let i = 1; i < bays; i++) b.box(m, [0, -0.5, -long / 2 + (i * long) / bays], [wide - 0.2, 0.26, 0.3], 0.65);
  }
  private pit(b: Boards, land: Land, outline: readonly V2[], floor: number): void {
    let area = 0;
    outline.forEach(([x, z], i) => ((area += x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * z)));
    // (so that what is inside is to the left of each side as it is gone along)
    const ring = finely(area > 0 ? outline : [...outline].reverse()), shape = ring.map(([x, z]) => new THREE.Vector2(x, z));
    let along = 0;
    const top = ring.map(([x, z], i) => {
      const [ax, az] = ring[(i + ring.length - 1) % ring.length], [bx, bz] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, bz - az) || 1, ox = (bz - az) / l, oz = -(bx - ax) / l;
      return groundAt(land, x + ox * 0.08, z + oz * 0.08);
    });
    ring.forEach(([ax, az], i) => {
      const k = (i + 1) % ring.length, [bx, bz] = ring[k], l = Math.hypot(bx - ax, bz - az), dim = (y: number): number => 0.35 + 0.65 * Math.exp((y - top[i]) * 0.4);
      const mid = floor + Math.max(0, top[i] - floor) * 0.55, mid2 = floor + Math.max(0, top[k] - floor) * 0.55;
      b.quad([[ax, floor, az], [bx, floor, bz], [bx, mid2, bz], [ax, mid, az]], [along, along + l, along + l, along], [floor, floor, mid2, mid], [dim(floor), dim(floor), dim(mid2), dim(mid)]);
      b.quad([[ax, mid, az], [bx, mid2, bz], [bx, top[k], bz], [ax, top[i], az]], [along, along + l, along + l, along], [mid, mid2, top[k], top[i]], [dim(mid), dim(mid2), 1, 1]);
      along += l;
    });
    const dark = 0.42;
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(shape, [])) {
      const c = [p, r, q].map((n): P3 => [ring[n][0], floor, ring[n][1]]);
      b.quad([c[0], c[1], c[2], c[2]], [...c.map((v) => v[0]), c[2][0]], [...c.map((v) => v[2]), c[2][2]], dark);
    }
  }
  private clear(): void {
    for (const x of [...this.object.children] as THREE.Mesh[]) x.geometry.dispose(), (x.material as THREE.Material).dispose(), this.object.remove(x);
  }
  dispose(): void {
    this.clear(), this.maps.forEach((t) => t.dispose()), this.object.removeFromParent();
  }
}
