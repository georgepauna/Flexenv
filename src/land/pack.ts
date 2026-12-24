// A land in one piece, to keep it or send it on without making it again.
import type { Land } from './types';

type Numbers = Float32Array | Float64Array | Int32Array | Uint32Array | Uint16Array | Uint8Array;
const KINDS = { Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Uint8Array };
type KindName = keyof typeof KINDS;
const kindOf = (v: unknown): KindName | null => (ArrayBuffer.isView(v) ? ((Object.keys(KINDS) as KindName[]).find((k) => v instanceof KINDS[k]) ?? null) : null);

const MARK = 0x444e4c46;
/**
 * A land with its model as one run of bytes, to be written to a file, posted to a worker or sent to a player: what `landFrom`
 * makes of it again is the same to the last bit. It is long numbers as they are, so it is worth compressing on its way.
 */
export function packLand(land: Land): Uint8Array {
  const parts: Numbers[] = [];
  let size = 0;
  const plain = (v: unknown): unknown => {
    const kind = kindOf(v);
    if (kind) {
      const n = v as Numbers, at = size;
      parts.push(n), (size += Math.ceil(n.byteLength / 8) * 8);
      return { $: kind, at, n: n.length };
    }
    if (typeof v === 'number' && !Number.isFinite(v)) return { $: 'number', is: String(v) };
    if (Array.isArray(v)) return v.map(plain);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x)]));
    return v;
  };
  const head = new TextEncoder().encode(JSON.stringify(plain(land))), from = Math.ceil((8 + head.length) / 8) * 8, out = new Uint8Array(from + size);
  new Uint32Array(out.buffer, 0, 2).set([MARK, head.length]), out.set(head, 8);
  let at = from;
  for (const p of parts) out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at), (at += Math.ceil(p.byteLength / 8) * 8);
  return out;
}
export function landFrom(packed: Uint8Array): Land {
  // (a copy that begins at 0, or numbers of eight bytes could not be read from it)
  const all = packed.slice(), [mark, length] = new Uint32Array(all.buffer, 0, 2);
  if (mark !== MARK) throw new Error('these bytes are no land that `packLand` made');
  const from = Math.ceil((8 + length) / 8) * 8;
  const live = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(live);
    if (!v || typeof v !== 'object') return v;
    const o = v as { $?: string; at?: number; n?: number; is?: string };
    if (o.$ === 'number') return Number(o.is);
    if (o.$) return new KINDS[o.$ as KindName](all.buffer.slice(from + o.at!, from + o.at! + o.n! * KINDS[o.$ as KindName].BYTES_PER_ELEMENT));
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, live(x)]));
  };
  return live(JSON.parse(new TextDecoder().decode(all.subarray(8, 8 + length)))) as Land;
}
