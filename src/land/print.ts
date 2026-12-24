import type { Land } from './types';

/** Sixteen hexadecimal digits that stand for a land: every raster to its last bit, the rivers and the lakes. Two machines that made the same land print the same. What was built on it and what was felled (`works` and `gone` of its model) is not in them. */
export function printOf(land: Land): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const eat = (n: number): void => {
    a = Math.imul(a ^ n, 0x01000193);
    a ^= a >>> 15;
    b = Math.imul(b ^ n, 0x85ebca6b);
    b ^= b >>> 13;
  };
  const one = new Float64Array(1), two = new Uint32Array(one.buffer);
  const see = (v: unknown): void => {
    // (0 and -0 are the same height)
    if (typeof v === 'number') (one[0] = v + 0), eat(two[0]), eat(two[1]);
    else if (typeof v === 'string') for (let i = 0; i < v.length; i++) eat(v.charCodeAt(i));
    else if (v instanceof Float32Array) {
      const w = new Uint32Array(v.buffer, v.byteOffset, v.length);
      for (let i = 0; i < w.length; i++) eat(w[i] === 0x80000000 ? 0 : w[i]);
    } else if (ArrayBuffer.isView(v)) for (const n of v as Uint8Array | Uint16Array) eat(n);
    else if (Array.isArray(v)) eat(v.length), v.forEach(see);
    else if (typeof v === 'boolean') eat(v ? 1 : 2);
    else if (v === undefined || v === null) eat(0);
  };
  const { height, ice, body, drain, soil, damp, open, kind, beyond } = land;
  see([land.nx, land.nz, land.cell, land.step, height, ice, body, drain, soil, damp, open, kind, land.low, land.high]);
  if (beyond) see([beyond.nx, beyond.nz, beyond.cell, beyond.height, beyond.body, beyond.kind, beyond.ice]);
  for (const r of land.rivers) see([r.id, r.from, r.into, r.line, r.level, r.width, r.bank, r.depth, r.speed]), r.falls.forEach((f) => see([f.at, f.top, f.foot, f.pool]));
  for (const l of land.lakes) see([l.id, l.level, l.middle, l.deep, l.area, l.out, l.salt]);
  const hex = (n: number): string => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}
