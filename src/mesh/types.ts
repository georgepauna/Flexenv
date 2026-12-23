// Geometry as plain typed arrays, in the shape Flexitect gives it: groups, and in each a set of buffers to a paint. A
// converter written for one library's mesh takes the other's. What a landscape needs more is optional: an index, how
// far wind moves a vertex, and how much of each surface lies on the ground at it.
export interface Buffers {
  position: Float32Array;
  normal: Float32Array;
  /** A tint a vertex, linear, multiplied into the paint's colour. */
  color: Float32Array;
  /** In metres, laid so that grain runs the way the thing does; on a leaf card 0 to 1 over its picture. */
  uv: Float32Array;
  index?: Uint32Array;
  /** Three numbers a vertex: how far wind moves it (metres at a gale, of the whole bough and of the leaf alone) and when in the gust (0 to 1). */
  sway?: Float32Array;
  /** Ground: how much of each of the group's surfaces (`Group.palette`, in its order) lies at a vertex: eight numbers a vertex, adding to 255. */
  share?: Uint8Array;
  /** Ground: the height each vertex has at the next level up, so that a change of level slides and does not jump. */
  morph?: Float32Array;
  /** Ground: how much of the sky over a vertex is shut out by the trees that stand there, and how high they are (255: 40 m): what a far wood is painted by. */
  crown?: Uint8Array;
  /** Water: how deep it is, and how it runs in plan, m/s. */
  depth?: Float32Array;
  flow?: Float32Array;
  /** Water: whose it is: 0 the sea's, which tide moves; 1 a lake's, 2 a river's, 3 what was dug. */
  whose?: Uint8Array;
}
export interface Paint {
  color: string;
  /** Another it varies towards from one plant to the next (`Strewn.tint`). */
  varies?: string;
  /** Its colour in spring, summer, autumn and winter in place of `color`; null where it is not there. */
  turns?: [string | null, string | null, string | null, string | null];
  kind: 'matte' | 'leaf' | 'glass' | 'ice' | 'water' | 'glow' | 'metal' | 'ground';
  /** What it is made of: an id of `SURFACE_IDS`. */
  surface?: string;
  /** A picture cut out of it: a name of `LEAF_SHAPES`; `uv` is then 0 to 1 over the picture. */
  picture?: string;
  /** Seen from both sides. */
  both?: boolean;
}
export interface Group {
  name: string;
  layer: 'ground' | 'water' | 'plant' | 'rock' | 'ice' | 'backdrop';
  parts: Record<string, Buffers>;
  /** Of ground: the surfaces its `share` speaks of, eight at the most, the commonest first. */
  palette?: string[];
}
export interface Mesh {
  groups: Group[];
  paints: Record<string, Paint>;
  triangles: number;
  /** The level it was made for. */
  lod: number;
}
