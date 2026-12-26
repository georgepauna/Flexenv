// What a project draws itself in place of the rules: a scanned rock face, a painted leaf, a sculpted oak. It changes what is seen and
// nothing else. How large a tree is, what stops a body and how a foot sounds stay as the rules have them, so an authored thing
// must fill the size they give (`plantOf`, `rockOf`).
import { SPECIES } from './flora/registry';
import type { PlantOptions } from './flora/types';
import type { Mesh } from './mesh/types';
import { ROCKS } from './rocks/forms';
import type { RockOptions } from './rocks/types';
import { SURFACE_AT } from './surface/ids';
import type { LeafPicture, MapOptions, SurfaceMaps } from './surface';

/** Each gives what it has for what is asked, or null where it has nothing (another look, another level): there the rules draw. */
export interface OwnArt {
  /** Pictures of ground, rock and bark, by the surface (`SURFACE_IDS`). Their mean colour should be near the surface's (`surfaceInfo(id).color`), which is what far ground is painted in. */
  surfaces?: Record<string, (o: MapOptions) => Pick<SurfaceMaps, 'color' | 'detail'> & Partial<Pick<SurfaceMaps, 'metres' | 'deep'>> | null>;
  /** Pictures on cards, by their name: one of `LEAF_SHAPES`, or a new one that a mesh of the project's own names in its paint. */
  leaves?: Record<string, (o: MapOptions) => Omit<LeafPicture, 'size'> | null>;
  /** The shape of a plant, by its species, and of a rock, by its form. */
  plants?: Record<string, (variant: number, o: Required<PlantOptions>) => Mesh | null>;
  rocks?: Record<string, (variant: number, stone: string, o: RockOptions & Required<Pick<RockOptions, 'lod'>>) => Mesh | null>;
}
type Kind = keyof OwnArt;
const kept: { [K in Kind]-?: Map<string, NonNullable<OwnArt[K]>[string]> } = { surfaces: new Map(), leaves: new Map(), plants: new Map(), rocks: new Map() };

/** Takes a project's own art from here on. To be called before the first `View` is made: what has been drawn is not drawn again. With a worker too it is asked on the thread that brought it, so the worker need not know of it. */
export function bringOwn(art: OwnArt): void {
  const known: Record<Kind, (id: string) => boolean> = { surfaces: (id) => id in SURFACE_AT, leaves: () => true, plants: (id) => SPECIES.some((s) => s.id === id), rocks: (id) => ROCKS.some((f) => f.id === id) };
  const lists = Object.entries(art) as [Kind, Record<string, never>][];
  // (all of it is looked at before any is taken)
  for (const [kind, list] of lists) {
    if (!kept[kind]) throw new Error(`there is no art of the kind "${kind}": there are ${Object.keys(kept).join(', ')}`);
    for (const id of Object.keys(list)) if (!known[kind](id)) throw new Error(`own art for "${id}", which is none of the ${kind} there are`);
  }
  for (const [kind, list] of lists) for (const [id, draw] of Object.entries(list)) kept[kind].set(id, draw);
}
export const ownOf = <K extends Kind>(kind: K, id: string): NonNullable<OwnArt[K]>[string] | undefined => kept[kind].get(id) as NonNullable<OwnArt[K]>[string] | undefined;
