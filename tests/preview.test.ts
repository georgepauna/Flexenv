import { describe, expect, it } from 'vitest';
import { derive, groundAt, now, PLACES, plan, routeFor, shape, stateOf, strew, thingsNear, waterAt, withWorks, type GameData, type Land, type Now, type V2 } from '../src';
import { pool } from '../demo/preview/away';
import { bridgeAt, decksOf } from '../demo/preview/bridges';
import { GALLERY } from '../demo/preview/gallery';
import type { Wants } from '../demo/preview/input';
import { hashOf, keptFrom } from '../demo/preview/kept';
import { washes } from '../demo/preview/map';
import { Walker, type About } from '../demo/preview/moves';
import { slideOf } from '../demo/preview/params';
import { fromHash, read, toHash, write } from '../demo/preview/short';
import { TOOLS } from '../demo/preview/tools';

describe('the address', () => {
  it('writes what it reads, and reads JSON too', () => {
    const v = { place: 'fjord', seed: 7, size: [512, 1024], params: { walls: 600.5, arm: true, lie: 'head' }, note: "it's 2 o'clock! (now)", tint: '#ff0000', none: null, list: [[-1.25, 0.001], []], deep: { a: { b: false } }, seven: '7' };
    expect(read(write(v))).toEqual(v), expect(fromHash('#' + toHash(v))).toEqual(v), expect(read(JSON.stringify(v))).toEqual(v);
    expect(write({ place: 'fjord', world: 'norse', seed: 7, params: { walls: 600 } })).toBe('place:fjord,world:norse,seed:7,params:(walls:600)');
    expect(toHash(v)).not.toMatch(/[\s"#<>]/);
  });
  it('says where it cannot be read', () => {
    for (const bad of ['place', 'place:', 'a:(b:1', 'a:!(1', "a:'x", 'a:1)', 'a:!x', '{"a":']) expect(() => read(bad), bad).toThrow();
  });
  it('keeps what is shown', () => {
    for (const { id: _, title: __, says: ___, card: ____, ...k } of GALLERY) expect(keptFrom(hashOf(k))).toEqual(JSON.parse(JSON.stringify(k)));
    expect(keptFrom('')).toBeNull();
    expect(keptFrom(hashOf({ request: { place: 'hills' }, eye: [1.23, 4, 1.66, 359.96, -2], go: 'fly', gone: [{ layer: 'trees', at: [1.04, 2] }] }))).toEqual({ request: { place: 'hills' }, eye: [1.2, 4, 1.66, 360, -2], go: 'fly', gone: [{ layer: 'trees', at: [1, 2] }] });
  });
});

describe('the panel', () => {
  it('asks for nothing that cannot be made', () => {
    for (const g of GALLERY) expect(() => plan(g.request), g.id).not.toThrow();
    for (const p of PLACES) for (const s of new Set([p.size.least, p.size.usual, Math.min(p.size.most, 8192)])) for (const [name, d] of Object.entries(p.params)) if (d.range) for (const v of slideOf(d, name, p, [s, s]).slice(0, 2)) expect(() => plan({ place: p.id, size: s, params: { [name]: v } }), `${p.id} ${s} ${name} ${v}`).not.toThrow();
  });
});

describe('workers that outlive a view', () => {
  it('are handed on, and what the last one asked for is not given to the next', () => {
    let made = 0, ended = 0;
    const asked: number[] = [];
    class Fake extends EventTarget {
      n = made++;
      postMessage(m: { id?: number }): void {
        if (m.id !== undefined) asked.push(m.id);
      }
      terminate(): void {
        ended++;
      }
      answer(id: number, says: string): void {
        this.dispatchEvent(new MessageEvent('message', { data: { id, says } }));
      }
    }
    const fakes: Fake[] = [], take = pool(() => (fakes.push(new Fake()), fakes[fakes.length - 1] as unknown as Worker)), hear = (w: ReturnType<typeof take>, into: string[]): void => w.addEventListener('message', (e) => into.push((e as MessageEvent<{ says: string }>).data.says));
    const a = take(), first: string[] = [], second: string[] = [];
    hear(a, first), a.postMessage({ land: 1 }), a.postMessage({ id: 0 }), a.postMessage({ id: 1 }), fakes[0].answer(0, 'a0'), a.terminate();
    const b = take(), other = take();
    hear(b, second), b.postMessage({ land: 2 }), b.postMessage({ id: 0 }), fakes[0].answer(1, 'a1'), fakes[0].answer(0, 'b0');
    expect([made, ended]).toEqual([2, 0]), expect(first).toEqual(['a0']), expect(second).toEqual(['b0']);
    // one that broke is not handed on
    other.addEventListener('error', () => {}), fakes[1].dispatchEvent(new Event('error')), other.terminate(), take(), expect([made, ended]).toEqual([3, 1]);
  });
});

const still: Wants = { ahead: 0, side: 0, up: 0, run: false, jump: false, turn: [0, 0], pan: [0, 0], zoom: 0 };
const about = (land: Land, n: Now = now(land.model, stateOf(land.model))): About => ({ land, now: n });
/** Goes a way for some seconds, thirty frames each, and says how far under the ground it ever was. */
function go(w: Walker, a: About, seconds: number, way: number, more: Partial<Wants> = {}, tilt = 0): number {
  let worst = 0;
  for (let i = 0; i < seconds * 30; i++) w.step(a, 1 / 30, { ...still, ahead: 1, ...more }, way, tilt), (worst = Math.max(worst, groundAt(a.land, w.at[0], w.at[2]) - w.at[1]));
  return worst;
}
/** Whether the 20 m round a place are wet, steep or grown over. */
const unfit = (land: Land, x: number, z: number): boolean => [[0, 0], [-10, -10], [10, -10], [10, 10], [-10, 10], [0, 8], [0, -8]].some(([i, j]) => waterAt(land, x + i, z + j) || Math.abs(groundAt(land, x + i, z + j) - groundAt(land, x, z)) > 0.8) || thingsNear(land, 'trees', x, z, 9).length > 0;
describe('the map', () => {
  it('has water where water is, north at the top, and every tree of a small place where it stands', () => {
    const land = shape(plan({ place: 'river', world: 'medieval', seed: 2, size: 512 }).model), m = washes(land, 'air', 128), [sx, sz] = land.model.size;
    expect([m.width, m.height]).toEqual([128, 128]);
    let wet = 0, blue = 0, dry = 0, wrong = 0;
    for (let j = 0; j < 128; j += 3) for (let i = 0; i < 128; i += 3) {
      const k = (j * 128 + i) * 4, deep = waterAt(land, ((i + 0.5) / 128 - 0.5) * sx, ((j + 0.5) / 128 - 0.5) * sz)?.depth ?? 0, looks = m.rgba[k + 2] > m.rgba[k] + 12;
      expect(m.rgba[k + 3]).toBe(255);
      if (deep > 0.3) wet++, (blue += +looks);
      else if (deep === 0) dry++, (wrong += +looks);
    }
    expect(wet).toBeGreaterThan(20), expect(blue / wet).toBeGreaterThan(0.95), expect(wrong / dry).toBeLessThan(0.02);
    const trees = thingsNear(land, 'trees', 0, 0, 90), at = new Set(Array.from({ length: m.trees.length / 3 }, (_, i) => `${m.trees[i * 3].toFixed(1)}/${m.trees[i * 3 + 1].toFixed(1)}`));
    expect(trees.length).toBeGreaterThan(5), expect(trees.filter((t) => !at.has(`${((t.at[0] / sx + 0.5) * 128).toFixed(1)}/${((t.at[2] / sz + 0.5) * 128).toFixed(1)}`)).length).toBeLessThan(trees.length * 0.03);
  });
});

describe('the walker', () => {
  const land = shape(plan({ place: 'hills', seed: 3, size: 256, use: false }).model), a = about(land);
  it('keeps to the ground on every side', () => {
    for (let k = 0; k < 8; k++) {
      const w = new Walker(), way = (k * Math.PI) / 4;
      w.put(a, 0, 0);
      const worst = go(w, a, 14, way, { run: k % 2 === 1 });
      expect(worst, `towards ${k * 45}`).toBeLessThan(0.02), expect(Math.hypot(w.at[0], w.at[2])).toBeGreaterThan(3);
    }
  });
  it('is stopped by a trunk and goes round it', () => {
    const s = strew(land, 'trees', 0, 0);
    let i = 0;
    while (i < s.count && !(s.at[i * 3] > 12 && s.at[i * 3] < 52 && s.at[i * 3 + 2] > 12 && s.at[i * 3 + 2] < 52)) i++;
    const x = s.at[i * 3], z = s.at[i * 3 + 2], w = new Walker();
    w.put(a, x, z + 4);
    let near = Infinity;
    for (let f = 0; f < 150; f++) w.step(a, 1 / 30, { ...still, ahead: 1 }, 0.02, 0), (near = Math.min(near, Math.hypot(w.at[0] - x, w.at[2] - z)));
    expect(near).toBeGreaterThan(0.29), expect(near).toBeLessThan(1.4);
  });
  it('falls into a pit, and gets out of it with its arms', () => {
    // (where it is dry and as good as flat)
    let x = -90, z = -90;
    while (unfit(land, x, z)) (x += 10) > 90 && ((x = -90), (z += 10));
    const works = TOOLS.find((t) => t.id === 'pit')!.lay!(land, [x, z], 0, { size: 8, deep: 2, water: 0 }, {}, 'yours/1'), dug = about(withWorks(land, works).land), w = new Walker();
    w.put(dug, x, z + 8), go(w, dug, 5, 0);
    expect(w.at[1]).toBeLessThan(groundAt(land, x, z + 8) - 1), expect(w.on).toBe(true);
    go(w, dug, 3, Math.PI), expect(w.at[2]).toBeLessThan(z + 3.21);
    for (let k = 0; k < 90; k++) w.step(dug, 1 / 30, { ...still, ahead: 1, jump: k % 20 === 0 }, Math.PI, 0);
    expect(w.at[1]).toBeGreaterThan(groundAt(land, x, z + 8) - 1);
  });
  it('goes over a bridge, up onto it and down from it, both ways', () => {
    // (a road over a river as the page lays one, with the planks the page puts in the gap)
    const river = shape(plan({ place: 'river', world: 'medieval', seed: 4, size: 512, use: false }).model), line = river.rivers.flatMap((r) => [...r.line]).filter(([x, z]) => Math.hypot(x, z) < 120);
    let c: GameData['crossings'][number] | undefined, over = river;
    for (let i = 0; i < line.length && !c; i += 8) for (const [dx, dz] of [[30, 0], [0, 30]]) {
      const ends: [V2, V2] = [[line[i][0] - dx, line[i][1] - dz], [line[i][0] + dx, line[i][1] + dz]], r = c || ends.some((e) => waterAt(river, ...e)) ? null : routeFor(river, ...ends, { width: 4, grade: 0.3, span: 80, id: 'yours/1' });
      if (r) (over = withWorks(river, [...river.model.works, ...r.works]).land), (c = derive(over).crossings.find((q) => q.way === 'yours/1'));
    }
    const bridge = bridgeAt(c!), { at, turn, long } = bridge, s = Math.sin(turn), k = Math.cos(turn), own = decksOf([bridge]), b = { ...about(over), own };
    expect((['trees', 'under', 'rocks', 'small'] as const).flatMap((l) => thingsNear(over, l, at[0], at[2], long / 2)).filter((t) => own(t.at[0], t.at[2], Infinity)), 'nothing grows through it').toEqual([]);
    for (const to of [1, -1]) {
      const w = new Walker(), along = (): number => ((w.at[0] - at[0]) * s + (w.at[2] - at[2]) * k) * to;
      w.put(b, at[0] - s * (long / 2 + 2) * to, at[2] - k * (long / 2 + 2) * to);
      let least = Infinity;
      for (let f = 0; f < 600 && along() < long / 2 + 1; f++) w.step(b, 1 / 30, { ...still, ahead: 1 }, Math.atan2(s * to, -k * to), 0), Math.abs(along()) < c!.span / 2 && (least = Math.min(least, w.at[1]));
      expect(along(), 'comes over').toBeGreaterThan(long / 2), expect(least, 'on the planks').toBeCloseTo(at[1], 1);
    }
  });
  it('swims at the top of the water, dives, and comes up again', () => {
    const sea = shape(plan({ place: 'reef', seed: 2, size: 256 }).model), b = about(sea), w = new Walker();
    let at: [number, number] | null = null;
    for (let r = 0; r < 120 && !at; r += 8) for (const [x, z] of [[r, 0], [-r, 0], [0, r], [0, -r]] as [number, number][]) if ((waterAt(sea, x, z)?.depth ?? 0) > 3) at ??= [x, z];
    w.put(b, ...at!), go(w, b, 2, 0, { ahead: 0 });
    const top = w.at[1];
    expect(w.swims).toBe(true), expect(top + 1.66).toBeGreaterThan(-0.3), expect(top + 1.66).toBeLessThan(1);
    go(w, b, 1.5, 0, { ahead: 0, up: -1 }), expect(w.at[1]).toBeLessThan(top - 1);
    go(w, b, 6, 0, { ahead: 0, up: 0 }), expect(w.at[1]).toBeGreaterThan(top - 0.6);
  });
});
