// What some worlds have that the list they share with Flexoid and Flexitect does not say: their own sky, the country that
// grows nowhere else, what their water is.
import type { Liquid, Stand, Waters } from '../model';

type Shares = [string, number][];
export interface Own {
  /** Skies by name (`HEAVENS`) and share; left out, Earth's. */
  sky?: Shares;
  /** No water runs or stands there. */
  dry?: true;
  /** The only country there is in it, whatever the weather. */
  only?: string[];
  /** Country it has beside what weather makes, and what it never has. */
  has?: string[];
  never?: string[];
  /** Another country in a part of it, by share; `''` for none. */
  patch?: Shares;
  stand?: Partial<Stand>;
  stones?: Shares;
  /** What lies in its hollows, by share, and how plain water looks there. */
  of?: [Liquid, number][];
  water?: Pick<Waters, 'clear' | 'tint'>;
}
/** Yucca, tumbleweed, agave and cactuses are of one continent, and so is the country they make. */
export const NEW_WORLD: readonly string[] = ['prairie', 'sagebrush', 'semidesert'];
const OLD: Own = { never: [...NEW_WORLD] };
const OWN: Record<string, Own> = {
  ...Object.fromEntries(['classical', 'nile', 'firstcities', 'ironage', 'medieval', 'norse', 'caravan', 'steppe', 'southasia', 'africa', 'renaissance', 'sail'].map((w) => [w, OLD])),
  stoneage: { ...OLD, has: ['coldsteppe'] },
  fantasy: { has: ['elderwood'], never: ['rainwood', ...NEW_WORLD] },
  eastasia: { has: ['cherrywood'], never: ['rainwood', 'drywood', ...NEW_WORLD] },
  southseas: { has: ['islandwood'], never: ['jungle', ...NEW_WORLD] },
  gothic: { has: ['gloomwood'], never: ['woodland', 'boreal', 'rainwood', 'grassland', ...NEW_WORLD], water: { clear: 1.2, tint: '#1a2020' } },
  gaslight: { never: [...NEW_WORLD], water: { clear: 1, tint: '#3a3426' } },
  scifi: { sky: [['rust', 4], ['airless', 2], ['ringed', 1.5], ['locked', 1], ['twins', 1]], dry: true, only: ['barren', 'icecap'], patch: [['', 3], ['crystalwaste', 1]], stones: [['redrock', 3], ['basalt', 2], ['granite', 1]] },
  wasteland: { only: ['deadland'], patch: [['', 2], ['burnt', 1]], of: [['water', 5], ['acid', 2], ['tar', 1]], water: { clear: 0.5, tint: '#4a4a22' } },
  alien: { sky: [['twins', 2], ['ringed', 3], ['violet', 3], ['locked', 1]], only: ['otherworld'], patch: [['', 2], ['crystalwaste', 1]], stones: [['slate', 2], ['basalt', 2], ['granite', 1]], water: { clear: 9, tint: '#2a3f7a' } },
};
const NONE: Own = {};
export const ownOf = (world: string | undefined): Own => (world && Object.hasOwn(OWN, world) ? OWN[world] : NONE);
/** The same under a sky: bare ground is of the dust the air is red with. */
export const under = (own: Own, sky: string | undefined): Own => (own.only && sky === 'rust' ? { ...own, only: own.only.map((id) => (id === 'barren' ? 'redwaste' : id)) } : own);

/** How far one sees into what is not water, and its colour. */
export const LIQUIDS: Record<Exclude<Liquid, 'water'>, Pick<Waters, 'clear' | 'tint'>> = { lava: { clear: 0.05, tint: '#ff5a1c' }, tar: { clear: 0.05, tint: '#0d0b0a' }, acid: { clear: 2.5, tint: '#8fae2a' }, methane: { clear: 6, tint: '#6b4a26' } };
