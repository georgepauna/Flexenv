// Kinds of place: each says, from a seed and a few numbers a project can pin, the bones of a land. A place says little of
// weather and of what grows; the world and the request do, so a coast is a coast in the north and in the south seas.
// They are laid out in src/catalogue/places/, a file to each sort of country.
import type { V2 } from '../geom';
import type { Age, Climate, Form, Model, Stand, Thing, Waters } from '../model';
import type { Own } from '../planning/own';
import type { Request } from '../request';
import type { Rng } from '../rng';
import { COUNTRY } from './places/country';
import { MOUNTAIN } from './places/mountain';
import { ROCK } from './places/rock';
import { SHORE } from './places/shore';
import { WATER } from './places/water';
import { worldOf } from './worlds';

export interface ParamDef {
  says: string;
  /** What a number is of: `m` metres. Left out, it is a share, or a number of things where it is `whole`. */
  unit?: 'm';
  /** A number between two, a yes or no by chance, or one of a few words. */
  range?: [number, number];
  chance?: number;
  of?: string[];
  /** What a number may be pinned to; left out, half of the least to twice the greatest. In a place smaller than usual that goes down with what is drawn there (`endsOf`). */
  pin?: [number, number];
  /** A number of things: only whole ones. */
  whole?: boolean;
  /** With the size of the place: `range` is for its usual size, and at another goes with the size to this power. 0 where it is left out. */
  grows?: number;
}
export interface PlaceContext {
  /** Metres along x and along z, and the lesser of the two. */
  size: V2;
  least: number;
  seed: number;
  /** The weather it will have: which way sand lies, how high a glacier must begin. */
  climate: Climate;
  /** Whether it is in a world that has no water to run. */
  dry: boolean;
  /** A stream of its own to each group of decisions. */
  rng(name: string): Rng;
  /** A parameter as it was pinned, picked or drawn. */
  num(name: string): number;
  yes(name: string): boolean;
  word(name: string): string;
}
export interface Bones {
  forms: Form[];
  age: Age;
  waters: Waters;
  /** Rocks it may be of, by share, where the request does not say. */
  stones?: [string, number][];
  /** Biomes it has whatever the weather, or never. */
  has?: string[];
  never?: string[];
  /** What grows otherwise there than in the same country elsewhere. */
  stand?: Partial<Stand>;
  /** Parts of it that are other country, under those a request asks for. */
  zones?: NonNullable<Request['zones']>;
  /** Things that stand there whatever is strewn: the arch, the one great tree. */
  things?: Omit<Thing, 'id'>[];
  /** Nobody keeps fields there, but where the request asks for them. */
  wild?: boolean;
  /** What lies past its edge, where the request does not say; left out, more of the same. */
  beyond?: Model['beyond'];
}
type Range = [number, number];
/** Weather as ranges to draw from. */
export type Weathers = Partial<Record<'warmth' | 'swing' | 'rain' | 'latitude', Range>>;
export interface PlaceDef {
  id: string;
  label: string;
  says: string;
  /** Sizes it makes sense at, metres; the first is what it is where none is asked. */
  size: { usual: number; least: number; most: number };
  params: Record<string, ParamDef>;
  /** What it has as a world has it, where no world is named: ground that nothing wore lies under no air. */
  own?: Own;
  /** Weather it keeps to whatever the world (a glacier is cold wherever it is): what the two have in common, or its own if they have nothing. */
  climate?: Weathers;
  /** Weather it has where no world is asked for. */
  usual?: Weathers;
  bones(c: PlaceContext): Bones;
}
export const PLACES: PlaceDef[] = [];
export const placeOf = (id: string): PlaceDef => {
  const p = PLACES.find((x) => x.id === id);
  if (!p) throw new Error(`no place "${id}": there are ${PLACES.map((x) => x.id).join(', ')}`);
  return p;
};
export function registerPlace(p: PlaceDef): void {
  if (PLACES.some((x) => x.id === p.id)) throw new Error(`the place "${p.id}" is registered twice`);
  PLACES.push(p);
}
/** The kinds of place a world is at home in, with how often each is drawn; without one, every kind there is. */
export function placesFor(world?: string): [place: PlaceDef, share: number][] {
  const w = world === undefined ? undefined : worldOf(world);
  if (world !== undefined && !w) throw new Error(`there is no world "${world}"`);
  return w ? w.places.flatMap(([id, share]) => PLACES.filter((p) => p.id === id).map((p): [PlaceDef, number] => [p, share])) : PLACES.map((p) => [p, 1]);
}

for (const p of [...COUNTRY, ...WATER, ...SHORE, ...MOUNTAIN, ...ROCK]) registerPlace(p);
