// Places worth going to: a dozen requests and one more, each with the hour, the weather and the look that suit it, and where to stand.
import type { Kept } from './kept';

export interface Shown extends Kept {
  id: string;
  title: string;
  says: string;
  /** What its card is drawn from until somebody has been there: sky overhead and at its edge, three ridges from far to near, the ground before them; how the ridges run; and water, if there is any. */
  card: { sky: [string, string]; ridges: [string, string, string]; lie: 'peaks' | 'hills' | 'flat' | 'dunes' | 'mesas' | 'needles'; water?: string; sun?: string };
}
export const GALLERY: Shown[] = [
  { id: 'fjord', title: 'The long arm of the sea', says: 'A Norse fjord in deep winter', request: { place: 'fjord', world: 'norse', seed: 2, look: 'natural', state: { day: 48, hour: 11, weather: 'fair' } }, go: 'fly', eye: [-900, -330, 45, 98, 0], card: { sky: ['#5b7ea6', '#d9e2e8'], ridges: ['#b9c6d2', '#8c9cab', '#4b5a64'], lie: 'peaks', water: '#2f4c5e' } },
  { id: 'oasis', title: 'The well of palms', says: 'A caravan halt, late in the day', request: { place: 'oasis', world: 'caravan', seed: 2, look: 'natural', state: { day: 100, hour: 17.2, weather: 'clear' } }, eye: [20, -120, 1.66, 265, 1], card: { sky: ['#6fa3c9', '#f2d9a8'], ridges: ['#e0b878', '#cf9a58', '#a8753f'], lie: 'dunes', water: '#3f7f86', sun: '#fff1c4' } },
  { id: 'atoll', title: 'A ring of sand', says: 'An atoll of the south seas at noon', request: { place: 'atoll', world: 'southseas', seed: 2, look: 'natural', state: { day: 170, hour: 11, weather: 'fair' } }, eye: [448, -464, 1.66, 72, 2], card: { sky: ['#2f86cf', '#cfeaf5'], ridges: ['#7fc6cf', '#4c8f5a', '#e9dcb6'], lie: 'flat', water: '#2fb3b8' } },
  { id: 'downs', title: 'Strip fields', says: 'Medieval downs on a May morning', request: { place: 'downs', world: 'medieval', seed: 2, look: 'painted', state: { day: 135, hour: 8.5, weather: 'fair' } }, go: 'fly', eye: [368, -640, 10, 288, -5], card: { sky: ['#6fa7d8', '#f3ecd2'], ridges: ['#a8bf8f', '#86a85a', '#5f8440'], lie: 'hills' } },
  { id: 'canyon', title: 'The red cut', says: 'A desert canyon before sunset', request: { place: 'canyon', world: 'americas', seed: 2, climate: { warmth: 21, rain: 0.05 }, look: 'natural', state: { day: 200, hour: 17.5, weather: 'clear' } }, go: 'fly', eye: [-900, -560, 140, 105, -7], card: { sky: ['#4e86bd', '#f4cf9a'], ridges: ['#d08a5c', '#b3603a', '#7b3a26'], lie: 'mesas', sun: '#ffe2ac' } },
  { id: 'volcano', title: 'The mountain is awake', says: 'Lava, ash and evening', request: { place: 'volcano', seed: 2, waters: { of: 'lava' }, params: { stands: 'land', lake: true }, look: 'natural', state: { day: 172, hour: 19.4, weather: 'embers' } }, go: 'fly', eye: [368, -208, 55, 326, -13], card: { sky: ['#2b2230', '#b8552c'], ridges: ['#5a3a38', '#3a2a2c', '#1d1718'], lie: 'peaks', water: '#ff6a1e' } },
  { id: 'alien', title: 'Under another sun', says: 'A wood that something else grew', request: { place: 'spires', world: 'alien', seed: 2, look: 'natural', state: { day: 172, hour: 16.5, weather: 'spores' } }, eye: [200, -180, 1.66, 225, 3], card: { sky: ['#3f4a8c', '#e6a8c8'], ridges: ['#a678b8', '#6a4a92', '#33285a'], lie: 'needles', sun: '#ffd9f0' } },
  { id: 'primeval', title: 'Before anybody', says: 'Primeval jungle, early', request: { place: 'jungle', seed: 2, country: { biomes: ['primeval'] }, use: false, look: 'natural', state: { day: 172, hour: 8, weather: 'fair' } }, eye: [-100, 330, 1.66, 45, 4], card: { sky: ['#9fb8b0', '#e4ead2'], ridges: ['#7fa08a', '#43694a', '#1f3d28'], lie: 'hills', water: '#6b6a48' } },
  { id: 'karst', title: 'Towers in the mist', says: 'East Asian karst, as a painter has it', request: { place: 'karst', world: 'eastasia', seed: 2, params: { lie: 'towers' }, look: 'painted', state: { day: 110, hour: 7.6, weather: 'mist' } }, go: 'fly', eye: [60, 330, 45, 20, -2], card: { sky: ['#b9cbd6', '#f4efe2'], ridges: ['#a9bcc0', '#7d9a90', '#4f7360'], lie: 'needles', water: '#9db4b4' } },
  { id: 'marsh', title: 'Black water', says: 'A gothic marsh, inked', request: { place: 'marsh', world: 'gothic', seed: 2, look: 'ink', state: { day: 310, hour: 16, weather: 'mist' } }, go: 'fly', eye: [-466, 170, 3, 0, -2], card: { sky: ['#8b8f98', '#d8d3c4'], ridges: ['#9a9c98', '#5e625c', '#2a2b28'], lie: 'flat', water: '#3a3f42' } },
  { id: 'savanna', title: 'All ways lead to water', says: 'Savanna as a cartoon', request: { place: 'savanna', world: 'africa', seed: 2, look: 'toon', state: { day: 40, hour: 16.8, weather: 'fair' } }, eye: [-470, 300, 1.66, 50, 0], card: { sky: ['#4aa3e0', '#ffe6a0'], ridges: ['#d8b85a', '#b89a3c', '#8a7a2e'], lie: 'flat', sun: '#fff6c8' } },
  { id: 'range', title: 'The pass', says: 'High mountains in few facets', request: { place: 'range', world: 'fantasy', seed: 2, look: 'lowpoly', state: { day: 172, hour: 9.5, weather: 'fair' } }, go: 'fly', eye: [400, 100, 20, 300, 6], card: { sky: ['#3f8fd8', '#d8ecf4'], ridges: ['#c3d2dc', '#7f98a4', '#4c7a4a'], lie: 'peaks' } },
  { id: 'glade', title: 'A glade in October', says: 'Small, and made in a moment', request: { place: 'meadow', world: 'medieval', seed: 2, use: false, look: 'natural', state: { day: 288, hour: 15.5, weather: 'fair' } }, eye: [30, 60, 1.66, 300, 3], card: { sky: ['#6d9cc8', '#f2e2c0'], ridges: ['#d09a4a', '#b4702e', '#7a6a34'], lie: 'hills', sun: '#fff0c0' } },
  { id: 'craters', title: 'No air, no sound', says: 'A dead moon and a black sky', request: { place: 'craters', world: 'scifi', heavens: 'airless', seed: 2, look: 'natural', state: { day: 172, hour: 7.3, weather: 'clear' } }, go: 'fly', eye: [-120, 60, 14, 350, -6], card: { sky: ['#05060a', '#0b0d14'], ridges: ['#8c8a88', '#6a6866', '#454341'], lie: 'mesas', sun: '#ffffff' } },
];

/** A little landscape from a handful of colours. */
export function cardOf({ id, card: { sky, ridges, lie, water, sun } }: Shown): string {
  const W = 160, H = 96;
  let n = 7;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const roll = (): number => ((n = (Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) % 1000) / 1000;
  const HOW = { peaks: [30, 9, 0], hills: [12, 5, 1], flat: [3, 5, 1], dunes: [11, 4, 1], mesas: [20, 6, 2], needles: [30, 12, 0] }[lie], ridge = (at: number, much: number): string => {
    const k = HOW[1] + 2, p = Array.from({ length: k + 1 }, (_, i): [number, number] => [(i / k) * W, at - (i % 2 === 0 && lie !== 'flat' ? 0.25 + roll() * 0.3 : 0.6 + roll() * 0.4) * HOW[0] * much]);
    if (HOW[2] === 2) return `M0 ${H}` + p.map(([x, y], i) => `L${(x - 7).toFixed(1)} ${(i ? p[i - 1][1] : y).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`).join('') + `L${W} ${H}Z`;
    if (HOW[2] === 1) return `M0 ${H}L0 ${p[0][1].toFixed(1)}` + p.slice(1).map(([x, y], i) => `Q${((p[i][0] + x) / 2).toFixed(1)} ${(Math.min(p[i][1], y) - HOW[0] * 0.25).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`).join('') + `L${W} ${H}Z`;
    return `M0 ${H}` + p.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('') + `L${W} ${H}Z`;
  };
  const line = 62;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".68" stop-color="${sky[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#sky-${id})"/>${sun ? `<circle cx="${30 + roll() * 90}" cy="26" r="6" fill="${sun}"/>` : ''}<path d="${ridge(line, 1.25)}" fill="${ridges[0]}"/><path d="${ridge(line + 5, 0.8)}" fill="${ridges[1]}"/>${water ? `<path d="M0 ${line + 4}H${W}V${H}H0Z" fill="${water}"/><path d="M0 ${line + 5}H${W}v2H0Z" fill="#fff" opacity=".18"/>` : ''}<path d="${ridge(line + (water ? 28 : 20), 0.45)}" fill="${ridges[2]}"/></svg>`;
}
