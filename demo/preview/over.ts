// What is drawn over the land for whoever builds with it: the outline under the pointer, what stops a body, and the names of
// what is worth one.
import * as THREE from 'three';
import { collidersIn, groundAt, ledgesIn, sees, waterAt, type Collider, type GameData, type Land, type P3, type Role, type V2 } from '../../src';
import type { View } from '../../src/three';

const PAPER = '#ffe9b8', ROLES: Record<Role, string> = { post: '#ff8a3c', prop: '#3cc7ff', rail: '#ffd23c', wall: '#ff4f6d', floor: '#58e08a' };
/** How to colour what is no part of the land so that it looks the same at noon and at midnight. */
const plain = (v: View): number => 0.75 / (v.now.light.expose * v.look.bright);

/** A band on the ground along a line: the line of a road to be, the edge of a yard. Seen faintly through whatever is before it. */
export class Drawn {
  readonly object = new THREE.Group();
  private g = new THREE.BufferGeometry();
  private mats = [0.95, 0.28].map((opacity, i) => new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity, depthWrite: false, depthTest: !i, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 }));
  constructor() {
    for (const m of this.mats) this.object.add(Object.assign(new THREE.Mesh(this.g, m), { frustumCulled: false, renderOrder: 9 }));
    this.object.visible = false;
  }
  show(land: Land, lines: { line: readonly V2[]; shut?: boolean; wide?: number; dash?: boolean }[], eye: THREE.Vector3, bad = false): void {
    const at: number[] = [], index: number[] = [];
    for (const { line, shut, wide, dash } of lines) {
      const p: V2[] = [], n = shut ? line.length : line.length - 1;
      for (let i = 0; i < n; i++) {
        const [ax, az] = line[i], [bx, bz] = line[(i + 1) % line.length], m = Math.min(160, Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5)));
        for (let k = 0; k < m; k++) p.push([ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m]);
      }
      p.push(shut ? p[0] : line[line.length - 1]);
      const from = at.length / 3;
      p.forEach(([x, z], i) => {
        const [ax, az] = p[Math.max(0, i - 1)], [bx, bz] = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, w = (wide ?? Math.max(0.12, Math.hypot(eye.x - x, eye.z - z) * 0.006)) / 2, nx = (-(bz - az) / l) * w, nz = ((bx - ax) / l) * w;
        for (const s of [-1, 1]) {
          const qx = x + nx * s, qz = z + nz * s;
          at.push(qx, Math.max(groundAt(land, qx, qz), waterAt(land, qx, qz)?.level ?? -Infinity) + 0.1, qz);
        }
        if (i && !(dash && i % 4 > 1)) index.push(from + i * 2 - 2, from + i * 2 - 1, from + i * 2, from + i * 2, from + i * 2 - 1, from + i * 2 + 1);
      });
    }
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)), this.g.setIndex(index), (this.object.visible = index.length > 0);
    for (const m of this.mats) m.userData.color = bad ? '#ff6a4a' : PAPER;
  }
  hide(): void {
    this.object.visible = false;
  }
  update(v: View): void {
    for (const m of this.mats) m.color.set((m.userData.color as string) ?? PAPER).multiplyScalar(plain(v));
  }
  dispose(): void {
    this.g.dispose(), this.mats.forEach((m) => m.dispose()), this.object.removeFromParent();
  }
}

/** What stops a body round the eye, and the edges it gets up onto: as the game is told of them, and so not where the leaves are. */
export class Solids {
  readonly object = new THREE.Group();
  private at: V2 = [Infinity, Infinity];
  private land: Land | null = null;
  private fill = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  // (seen through whatever hides them: what stops a body is mostly inside what is drawn)
  private wire = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75, depthTest: false, vertexColors: true });
  private box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  private post = new THREE.CylinderGeometry(1, 1, 1, 14, 1).translate(0, 0.5, 0);
  static readonly FAR = 70;
  constructor() {
    this.object.visible = false;
  }
  update(v: View, x: number, z: number): void {
    if (!this.object.visible) return;
    this.fill.color.setScalar(plain(v)), this.wire.color.setScalar(plain(v));
    if (this.land === v.land && Math.hypot(x - this.at[0], z - this.at[1]) < 16) return;
    (this.at = [x, z]), (this.land = v.land), this.clear();
    const r = Solids.FAR, rect: [number, number, number, number] = [x - r, z - r, x + r, z + r], all = collidersIn(v.land, rect), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
    const lines: number[] = [], tints: number[] = [], seg = (a: P3, b: P3, c: string): void => (color.set(c), void (lines.push(...a, ...b), tints.push(color.r, color.g, color.b, color.r, color.g, color.b)));
    const many = <S extends Collider>(list: S[], g: THREE.BufferGeometry, lay: (s: S) => void): void => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(g, this.fill, list.length);
      list.forEach((s, i) => (lay(s), mesh.setMatrixAt(i, m), mesh.setColorAt(i, color.set(ROLES[s.role])))), (mesh.frustumCulled = false), (mesh.renderOrder = 8), this.object.add(mesh);
    };
    const ring = (p: P3[], high: number, c: string): void => p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], ua: P3 = [a[0], a[1] + high, a[2]];
      seg(a, b, c), seg(ua, [b[0], b[1] + high, b[2]], c);
      if (p.length < 9 || i % 5 === 0) seg(a, ua, c);
    });
    many(all.filter((s) => s.shape === 'box'), this.box, (s) => {
      m.compose(new THREE.Vector3(...s.at), q.setFromAxisAngle(up, s.yaw), new THREE.Vector3(...s.size));
      ring([[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]].map((p) => new THREE.Vector3(...(p as P3)).applyMatrix4(m).toArray() as P3), s.size[1], ROLES[s.role]);
    });
    many(all.filter((s) => s.shape === 'cylinder'), this.post, (s) => {
      m.compose(new THREE.Vector3(...s.at), q.identity(), new THREE.Vector3(s.radius, s.height, s.radius));
      ring(Array.from({ length: 15 }, (_, i): P3 => [s.at[0] + Math.cos((i / 15) * 6.2832) * s.radius, s.at[1], s.at[2] + Math.sin((i / 15) * 6.2832) * s.radius]), s.height, ROLES[s.role]);
    });
    for (const s of all) if (s.shape === 'prism') {
      const o = s.outline[0][0], g = new THREE.ExtrudeGeometry(new THREE.Shape(o.map(([a, b]) => new THREE.Vector2(a, -b))), { depth: s.thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, s.y - s.thick, 0), n = g.getAttribute('position').count;
      color.set(ROLES[s.role]), (g.name = 'own'), g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat()), 3));
      this.object.add(Object.assign(new THREE.Mesh(g, this.prism), { renderOrder: 8 })), ring(o.map(([a, b]): P3 => [a, s.y - s.thick, b]), s.thick, ROLES[s.role]);
    }
    for (const l of ledgesIn(v.land, rect)) {
      const c: P3 = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2, (l.a[2] + l.b[2]) / 2], w = Math.min(0.6, l.depth);
      seg(l.a, l.b, '#ffffff'), seg(c, [c[0] + l.inward[0] * w, c[1], c[2] + l.inward[1] * w], '#ffffff');
    }
    const g = new THREE.BufferGeometry();
    g.name = 'own', g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines), 3)), g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tints), 3));
    this.object.add(Object.assign(new THREE.LineSegments(g, this.wire), { frustumCulled: false, renderOrder: 9 }));
  }
  private get prism(): THREE.Material {
    return (this.floors ??= Object.assign(this.fill.clone(), { vertexColors: true, color: this.fill.color }));
  }
  private floors: THREE.Material | null = null;
  private clear(): void {
    for (const x of [...this.object.children] as THREE.Mesh[]) (x as Partial<THREE.InstancedMesh>).isInstancedMesh ? (x as THREE.InstancedMesh).dispose() : x.geometry.dispose(), this.object.remove(x);
  }
  dispose(): void {
    this.clear(), [this.fill, this.wire, this.floors, this.box, this.post].forEach((x) => x?.dispose()), this.object.removeFromParent();
  }
}

type Mark = GameData['marks'][number];
export const NAMES: Record<Mark['kind'], string> = { summit: 'Summit', pass: 'Pass', spring: 'Spring', mouth: 'River mouth', meeting: 'Meeting of waters', fall: 'Waterfall', ford: 'Ford', beach: 'Beach', cove: 'Cove', clearing: 'Clearing', view: 'View', lake: 'Lake', headland: 'Headland', crossing: 'Crossing', spawn: 'Where one begins' };
export const metres = (v: number): string => (v >= 1000 ? `${(v / 1000).toFixed(v < 10000 ? 1 : 0)} km` : `${Math.round(v)} m`);
/** Names over what is worth one, the nearest first where two would lie on one another; pressed, one goes there. */
export class Marks {
  private list: { m: Mark; el: HTMLButtonElement; far: HTMLElement; shown: boolean; seen: boolean }[] = [];
  private turn = 0;
  shown = false;
  private into: HTMLElement;
  private go: (m: Mark) => void;
  constructor(into: HTMLElement, go: (m: Mark) => void) {
    (this.into = into), (this.go = go);
  }
  set(marks: readonly Mark[]): void {
    this.into.replaceChildren();
    this.list = marks.map((m) => {
      const el = document.createElement('button'), far = document.createElement('small');
      (el.type = 'button'), (el.className = `mark ${m.kind}`), (el.tabIndex = -1), el.append(NAMES[m.kind], far), (el.hidden = true), el.addEventListener('click', () => this.go(m)), this.into.append(el);
      return { m, el, far, shown: false, seen: true };
    });
  }
  update(v: View, camera: THREE.PerspectiveCamera, w: number, h: number): void {
    if (!this.shown) return void this.list.forEach((l) => !l.el.hidden && (l.el.hidden = true));
    const p = new THREE.Vector3(), eye = camera.position, taken: [number, number][] = [], near = this.list.map((l) => ({ l, far: Math.hypot(l.m.at[0] - eye.x, l.m.at[1] - eye.y, l.m.at[2] - eye.z) })).sort((a, b) => a.far - b.far);
    // (whether a hill is before one is asked for a few of them a frame)
    for (let i = 0; i < 3 && this.list.length; i++) {
      const l = this.list[this.turn++ % this.list.length];
      l.seen = sees(v.land, eye.toArray() as P3, [l.m.at[0], l.m.at[1] + 3, l.m.at[2]], false);
    }
    for (const { l, far } of near) {
      p.set(l.m.at[0], l.m.at[1] + 2 + far * 0.012, l.m.at[2]).project(camera);
      const x = (p.x * 0.5 + 0.5) * w, y = (0.5 - p.y * 0.5) * h, on = p.z < 1 && far > 6 && x > -20 && x < w + 20 && y > 0 && y < h && l.seen && !taken.some(([a, b]) => Math.abs(a - x) < 96 && Math.abs(b - y) < 24);
      if (on) taken.push([x, y]), (l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`), (l.far.textContent = metres(far));
      if (on === l.el.hidden) l.el.hidden = !on;
    }
  }
}
