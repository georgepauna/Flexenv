// What of a plant there is to be seen, for whoever draws it to just the height and the width that it is said to have.
import { cos, lerp, sin, TAU } from '../maths';
import type { Sink } from '../mesh/build';

/** Eight places round the rim of what a card's picture covers, across it and up it: a twig fills the round within its card, and leaves the corners empty. */
export const RIM = Array.from({ length: 8 }, (_, i): readonly [number, number] => [0.5 + 0.49 * cos((i / 8) * TAU), 0.5 + 0.49 * sin((i / 8) * TAU)]);
/** Every point of a sink, but of a card that shows the whole of its picture those round its rim. From afar cards are as large as boughs, and a plant measured by their corners would be drawn a fifth too small. */
export function seen(s: Sink, see: (x: number, y: number, z: number) => void): void {
  const { pos, uv } = s;
  for (let i = 0; i < s.count; i++) {
    if (uv[i * 2 + 1] || uv[i * 2 + 3] || uv[i * 2 + 5] !== 1 || uv[i * 2 + 7] !== 1) { see(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); continue; }
    for (const [u, v] of RIM) {
      const at = (c: number): number => lerp(lerp(pos[i * 3 + c], pos[i * 3 + 3 + c], u), lerp(pos[i * 3 + 6 + c], pos[i * 3 + 9 + c], u), v);
      see(at(0), at(1), at(2));
    }
    i += 3;
  }
}
