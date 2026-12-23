// The species of this folder: how big, where they live, their colours through the year, and their growers' own numbers.
import { registerSpecies } from '../registry';
import type { Species } from '../types';

type Two = [number, number];
interface Of {
  layer?: Species['layer'];
  form: string;
  height: Two;
  spread: number;
  girth: number;
  clear?: number;
  warmth: Two;
  rain: Two;
  damp: Two;
  steep?: number;
  bark?: string;
  leaves: Species['leaves'];
  leaf: string;
  tags?: string[];
  p?: Record<string, number>;
}
/** What a species wears beside its leaves. */
interface Dress {
  /** Its bark or stem. */
  bark: string;
  /** Drops its leaves: fine twigs are drawn under them, so that a bare bush is not three sticks. */
  bare?: boolean;
  flower?: {
    color: string;
    /** Through the year, where flower becomes berry; null while there is neither. */
    turns?: [string | null, string | null, string | null, string | null];
    /** How much of the bush it colours far off. */
    share?: number;
    picture?: string;
    /** Buttons in threes, not cards. */
    berry?: boolean;
    /** Flat heads as wide as a hand, held level: an elder's. */
    umbel?: boolean;
    many: number;
    /** Metres. */
    size: number;
    aspect?: number;
    /** The least it looks up: -1 anywhere, 0 the upper half. */
    low?: number;
  };
}
export const DRESS: Record<string, Dress> = {
  hazel: { bark: '#85725c', bare: true },
  hawthorn: { bark: '#6a5f55', bare: true, flower: { color: '#f4efe6', turns: ['#f6f1e8', null, '#a62c22', null], share: 0.2, many: 120, size: 0.36 } },
  elder: { bark: '#8b8068', bare: true, flower: { color: '#f3eeda', turns: ['#f3eeda', '#eee8cf', '#35263a', null], share: 0.07, umbel: true, many: 34, size: 0.27, low: -0.2 } },
  holly: { bark: '#7d786c', flower: { color: '#c1261d', turns: [null, null, '#c1261d', '#c1261d'], share: 0.05, berry: true, many: 34, size: 0.045, low: -0.5 } },
  juniper: { bark: '#7a5a44' },
  gorse: { bark: '#5f5138', flower: { color: '#f2c01d', share: 0.16, many: 170, size: 0.19, low: -0.25 } },
  broom: { bark: '#5d7434', flower: { color: '#f1c22a', turns: ['#f4c828', '#cdb53a', '#6d7c34', '#5f7038'], share: 0.12, many: 110, size: 0.17, low: -0.6 } },
  sage: { bark: '#75675a' },
  heather: { bark: '#5a4636', flower: { color: '#a9528a', turns: ['#7f6b4c', '#b0568f', '#94567a', '#75593f'], share: 0.62, picture: 'heather', many: 230, size: 0.15, aspect: 0.7 } },
  bilberry: { bark: '#6d7a3c', bare: true, flower: { color: '#2f3558', turns: ['#c98a86', '#39406a', '#2f3558', null], share: 0.03, berry: true, many: 18, size: 0.011 } },
  dwarfbirch: { bark: '#573f35', bare: true },
  dwarfwillow: { bark: '#6b5a3c', bare: true },
  lavender: { bark: '#7a7660', flower: { color: '#7d62b4', turns: ['#8c9a78', '#7d62b4', '#8d7f96', '#97907c'], share: 0.3, picture: 'lavender', many: 95, size: 0.36, aspect: 0.3, low: 0.1 } },
  oleander: { bark: '#7f776a', flower: { color: '#e2769c', share: 0.04, many: 60, size: 0.34, low: 0.15 } },
  creosote: { bark: '#564a42', flower: { color: '#e6c93e', turns: ['#ecce3c', '#c9bb48', '#a59a58', '#9a9060'], share: 0.08, many: 26, size: 0.12 } },
  thornbush: { bark: '#6f6154', bare: true },
  seagrape: { bark: '#a09080', flower: { color: '#7b8f3a', turns: [null, '#86a042', '#6d3a58', '#6d3a58'], share: 0.03, berry: true, many: 16, size: 0.05, low: -0.8 } },
  bramble: { bark: '#7d4540', flower: { color: '#8e3038', turns: [null, '#8a3038', '#2c1d30', null], share: 0.05, berry: true, many: 40, size: 0.022, low: -0.2 } },
  hedgebush: { bark: '#6a5d4e' },
};
const of = (id: string, label: string, says: string, o: Of): Species => ({ id, label, says, tags: [], layer: 'under', clear: 0, steep: 40, bark: 'bark', p: {}, ...o });
const all = (c: string): Species['leaves'] => [c, c, c, c];

registerSpecies(
  // ---- a head of leaves on a trunk
  of('palm', 'Coconut palm', 'A leaning ringed trunk with a swollen foot and a mop of long drooping fronds, nuts at its heart.', { layer: 'trees', form: 'palm', height: [9, 15], spread: 0.56, girth: 0.03, warmth: [20, 32], rain: [0.25, 1], damp: [0.15, 0.85], steep: 35, bark: 'palmbark', leaves: ['#7f9c3c', '#688f35', '#688f35', '#74903a'], leaf: 'palm', p: { leaves: 24, wide: 0.42, fold: 0.35, hang: 0.85, lean: 0.24, teeth: 9, skirt: 3 } }),
  of('datepalm', 'Date palm', 'A straight stout trunk studded with the stumps of old leaves, a dense grey-green head and hanging dates.', { layer: 'trees', form: 'palm', height: [9, 17], spread: 0.48, girth: 0.05, warmth: [17, 32], rain: [0, 0.35], damp: [0.3, 0.9], steep: 25, bark: 'palmbark', leaves: all('#6f8552'), leaf: 'datepalm', p: { leaves: 36, wide: 0.27, fold: 0.6, hang: 0.25, lean: 0.03, teeth: 9, skirt: 7, stubs: 110 } }),
  of('treefern', 'Tree fern', 'A dark shaggy stem under a wide flat umbrella of lacy fronds, the youngest still rolled up.', { layer: 'trees', form: 'palm', height: [4, 9], spread: 0.85, girth: 0.045, warmth: [12, 28], rain: [0.55, 1], damp: [0.45, 1], steep: 45, bark: 'palmbark', leaves: ['#7ea03f', '#5f8c38', '#5f8c38', '#5f8c38'], leaf: 'treefern', p: { leaves: 20, wide: 0.36, fold: 0.15, hang: 0.35, lean: 0.06, teeth: 10, skirt: 8 } }),
  of('cycad', 'Cycad', 'A thick scaly column with a stiff dark crown and a great cone in the middle: a tree from before flowers.', { layer: 'trees', form: 'palm', height: [2.6, 5], spread: 0.92, girth: 0.125, warmth: [14, 30], rain: [0.2, 0.9], damp: [0.1, 0.7], steep: 40, bark: 'palmbark', leaves: ['#6d8f3f', '#466f35', '#466f35', '#466f35'], leaf: 'cycad', p: { leaves: 30, wide: 0.24, fold: 0.5, hang: 0.1, lean: 0.05, teeth: 9, skirt: 6, stubs: 90 } }),
  // ---- shrubs
  of('hazel', 'Hazel', 'Many straight grey-brown stems out of one foot, fanning into a round leafy top.', { form: 'shrub', height: [3, 5.5], spread: 0.95, girth: 0.028, clear: 0.14, warmth: [2, 17], rain: [0.35, 0.9], damp: [0.3, 0.8], steep: 45, bark: 'smoothbark', leaves: ['#93aa48', '#66863a', '#b8942e', null], leaf: 'hazel', p: { tips: 66, stems: 8, base: 0.13, stiff: 0.7, short: 0.5, arch: 0.1, crook: 0.012, mid: 0.66, foot: 0.42, top: 2, lobe: 0.4, shell: 0.5, twig: 0.62, cards: 520, open: 0.85, aspect: 0.95, show: 26, few: 6, lumps: 7 } }),
  of('hawthorn', 'Hawthorn', 'A dense crooked thorn, white with blossom in spring and red with haws in autumn.', { form: 'shrub', height: [3, 6], spread: 0.92, girth: 0.05, clear: 0.2, warmth: [2, 17], rain: [0.3, 0.85], damp: [0.2, 0.75], steep: 45, bark: 'bark', leaves: ['#86a24a', '#557833', '#a4682e', null], leaf: 'small', p: { tips: 80, bole: 0.26, stems: 2, base: 0.05, stiff: 0.3, short: 0.12, arch: 0.05, crook: 0.045, mid: 0.52, foot: 0.45, top: 2, lobe: 0.5, shell: 0.5, twig: 0.5, cards: 470, open: 0.95, aspect: 0.9, show: 24, few: 4, lumps: 7 } }),
  of('elder', 'Elder', 'A loose arching bush with corky stems, held over with flat cream plates of flowers in June and hung with black berries in September.', { form: 'shrub', height: [2.4, 4.8], spread: 0.95, girth: 0.035, clear: 0.12, warmth: [3, 18], rain: [0.35, 0.95], damp: [0.35, 0.85], steep: 45, bark: 'bark', leaves: ['#8fae4c', '#5f8a38', '#a3a04a', null], leaf: 'ash', p: { tips: 70, stems: 5, base: 0.1, stiff: 0.55, short: 0.35, arch: 0.16, crook: 0.02, mid: 0.6, foot: 0.5, top: 1.9, lobe: 0.4, shell: 0.45, twig: 0.6, cards: 430, open: 0.8, aspect: 0.95, show: 16, few: 4, lumps: 6 } }),
  of('holly', 'Holly', 'A dark shining cone, leafy to the ground, with red berries in the cold months.', { form: 'shrub', height: [3, 8], spread: 0.52, girth: 0.036, clear: 0.03, warmth: [4, 18], rain: [0.4, 1], damp: [0.3, 0.8], steep: 45, bark: 'smoothbark', leaves: ['#4a7038', '#335a30', '#335a30', '#335a30'], leaf: 'holly', p: { flame: 1, tips: 84, bole: 0.5, stems: 1, base: 0, stiff: 0.2, short: 0.05, arch: -0.05, crook: 0.01, mid: 0.2, foot: 0.72, top: 1.35, lobe: 0.35, shell: 0.35, twig: 0.55, cards: 560, open: 0.9, aspect: 0.9, hang: 0.25, show: 10, few: 1, lumps: 7 } }),
  of('juniper', 'Juniper', 'Blue-green and prickly, several ragged stems from one foot, as often lying out as upright.', { form: 'shrub', height: [1.3, 3.4], spread: 0.78, girth: 0.05, clear: 0.02, warmth: [-6, 17], rain: [0.1, 0.8], damp: [0.05, 0.6], steep: 55, bark: 'bark', leaves: ['#6c8a68', '#587660', '#587660', '#566f5e'], leaf: 'cypress', p: { spires: 1, tips: 130, shell: 0.35, twig: 0.36, cards: 600, open: 0.55, aspect: 0.62, show: 8, few: 3, lumps: 7 } }),
  of('gorse', 'Gorse', 'A green cushion of spines, on fire with yellow flowers.', { form: 'shrub', height: [1, 2.2], spread: 1.12, girth: 0.035, clear: 0.02, warmth: [4, 15], rain: [0.4, 0.95], damp: [0.15, 0.7], steep: 55, bark: 'bark', leaves: ['#5f7d38', '#4c6a33', '#4c6a33', '#4c6a33'], leaf: 'gorse', p: { tips: 80, stems: 4, base: 0.15, stiff: 0.4, short: 0.25, arch: 0.02, crook: 0.02, mid: 0.42, foot: 0.78, top: 2.1, lobe: 0.5, shell: 0.35, twig: 0.3, cards: 460, open: 0.75, aspect: 0.7, show: 10, few: 3, lumps: 8 } }),
  of('broom', 'Broom', 'A sheaf of green whips, hung with yellow in spring.', { form: 'shrub', height: [1.2, 2.3], spread: 0.95, girth: 0.014, warmth: [5, 18], rain: [0.25, 0.8], damp: [0.1, 0.6], steep: 50, bark: 'succulent', leaves: ['#7c9a42', '#5d7d36', '#5d7d36', '#5a7436'], leaf: 'broom', p: { sheaf: 26, canes: 26, tips: 156, rise: 1.5, lean: 0.95, bend: 0.75, late: 1.6, least: 0.75, from: 0.22, base: 0.14, twig: 0.42, cards: 430, open: 0.35, aspect: 0.55, show: 26, few: 6, lumps: 5 } }),
  of('sage', 'Sagebrush', 'Silver-grey and aromatic, a low twisted bush of dry country.', { form: 'shrub', height: [0.5, 1.3], spread: 1.25, girth: 0.06, clear: 0.08, warmth: [-2, 18], rain: [0.03, 0.4], damp: [0, 0.35], steep: 45, bark: 'deadwood', leaves: ['#9dab8a', '#8c9a80', '#949a82', '#8d9180'], leaf: 'sage', p: { tips: 70, stems: 4, base: 0.12, stiff: 0.3, short: 0.2, arch: 0.02, crook: 0.045, mid: 0.6, foot: 0.4, top: 2.3, lobe: 0.55, shell: 0.4, twig: 0.24, cards: 430, open: 0.6, aspect: 0.62, show: 18, few: 4, lumps: 6 } }),
  of('heather', 'Heather', 'A springy low mat, purple over the whole hill in late summer.', { form: 'shrub', height: [0.24, 0.5], spread: 2.7, girth: 0.03, clear: 0, warmth: [-3, 13], rain: [0.45, 1], damp: [0.25, 0.9], steep: 50, bark: 'bark', leaves: ['#66743c', '#5b6a3a', '#5c5f38', '#57533a'], leaf: 'heather', p: { squash: 0.6, tips: 96, stems: 6, base: 0.4, stiff: 0.3, short: 0.4, arch: 0.05, crook: 0.03, mid: 0.3, foot: 0.93, top: 2.6, lobe: 0.45, shell: 0.25, twig: 0.17, cards: 380, open: 0.4, aspect: 0.62, show: 8, few: 1, lumps: 9 } }),
  of('bilberry', 'Bilberry', 'Knee-high, bright green under northern trees, blue-black berries, then scarlet.', { form: 'shrub', height: [0.22, 0.48], spread: 1.9, girth: 0.02, clear: 0.05, warmth: [-5, 11], rain: [0.4, 1], damp: [0.35, 0.85], steep: 50, bark: 'smoothbark', leaves: ['#9ab54c', '#6f9638', '#ab432c', null], leaf: 'small', p: { tips: 90, stems: 9, base: 0.6, stiff: 0.5, short: 0.6, arch: 0.03, crook: 0.02, mid: 0.55, foot: 0.85, top: 2.6, lobe: 0.45, shell: 0.4, twig: 0.15, cards: 420, open: 0.7, aspect: 0.85, show: 26, few: 3, lumps: 8 } }),
  of('dwarfbirch', 'Dwarf birch', 'Wiry dark twigs and round leaves the size of a coin, blood red in autumn.', { form: 'shrub', height: [0.35, 0.95], spread: 1.55, girth: 0.022, clear: 0.05, warmth: [-12, 3], rain: [0.25, 0.9], damp: [0.35, 0.95], steep: 45, bark: 'bark', leaves: ['#90a945', '#647f38', '#b5421e', null], leaf: 'round', p: { tips: 84, stems: 8, base: 0.35, stiff: 0.4, short: 0.3, arch: 0.06, crook: 0.035, mid: 0.6, foot: 0.6, top: 2.3, lobe: 0.6, shell: 0.5, twig: 0.2, cards: 400, open: 0.8, aspect: 0.8, show: 28, few: 4, lumps: 7 } }),
  of('dwarfwillow', 'Dwarf willow', 'A tree that creeps: a mat of round leaves a hand high, yellow before the snow.', { form: 'shrub', height: [0.12, 0.3], spread: 4.6, girth: 0.05, clear: 0, warmth: [-14, 1], rain: [0.25, 0.9], damp: [0.4, 1], steep: 50, bark: 'bark', leaves: ['#a3b66e', '#7b9450', '#c79c2e', null], leaf: 'round', p: { squash: 0.5, tips: 100, stems: 7, base: 0.5, stiff: 0.2, short: 0.15, arch: 0, crook: 0.08, mid: 0.4, foot: 0.95, top: 3, lobe: 0.6, shell: 0.3, twig: 0.16, cards: 420, open: 0.6, aspect: 0.8, show: 24, few: 3, lumps: 9 } }),
  of('lavender', 'Lavender', 'A grey-green cushion bristling with violet spikes.', { form: 'shrub', height: [0.5, 0.9], spread: 1.25, girth: 0.03, clear: 0, warmth: [9, 20], rain: [0.12, 0.5], damp: [0.05, 0.4], steep: 40, bark: 'deadwood', leaves: ['#93a47c', '#84957a', '#8a9478', '#868c74'], leaf: 'sage', p: { head: 0.42, tips: 80, stems: 4, base: 0.2, stiff: 0.3, short: 0.4, arch: 0, crook: 0.02, mid: 0.35, foot: 0.8, top: 2, lobe: 0.2, shell: 0.3, twig: 0.2, cards: 260, open: 0.35, aspect: 0.5, show: 5, few: 1, lumps: 4 } }),
  of('oleander', 'Oleander', 'Tall straight stems with leaves like lances and pink flowers all summer, along dry streams.', { form: 'shrub', height: [2, 4], spread: 0.86, girth: 0.02, warmth: [13, 28], rain: [0.03, 0.55], damp: [0.3, 0.95], steep: 35, bark: 'smoothbark', leaves: ['#6d8a4a', '#54743f', '#54743f', '#54743f'], leaf: 'olive', p: { canes: 18, tips: 126, rise: 1.5, lean: 1, bend: 0.5, late: 1.5, least: 0.7, from: 0.3, base: 0.14, twig: 0.74, cards: 420, open: 0.65, aspect: 0.75, show: 18, few: 5, lumps: 6 } }),
  of('creosote', 'Creosote bush', 'Thin dark stems from one point and few small leaves, each bush well apart from the next.', { form: 'shrub', height: [1.2, 2.7], spread: 1.05, girth: 0.018, clear: 0.2, warmth: [14, 30], rain: [0, 0.2], damp: [0, 0.2], steep: 40, bark: 'bark', leaves: ['#7f8f42', '#6f7e3c', '#6f7a3e', '#6f783f'], leaf: 'small', p: { airy: 0.81, squash: 0.75, tips: 78, stems: 11, base: 0.07, stiff: 0.8, short: 0.55, arch: 0.05, crook: 0.03, mid: 0.8, foot: 0.3, top: 2.2, lobe: 0.7, shell: 0.6, twig: 0.3, cards: 230, open: 0.7, aspect: 0.8, show: 40, few: 7, lumps: 7 } }),
  of('thornbush', 'Thornbush', 'A flat tangle of grey twigs and white thorns with a haze of small leaves.', { form: 'shrub', height: [1.5, 3.2], spread: 1.35, girth: 0.04, clear: 0.25, warmth: [15, 32], rain: [0.03, 0.45], damp: [0, 0.45], steep: 40, bark: 'bark', leaves: ['#8da455', '#7f904a', '#a3975a', '#988a62'], leaf: 'acacia', p: { airy: 0.77, squash: 0.55, tips: 80, stems: 4, base: 0.08, stiff: 0.2, short: 0.1, arch: 0.1, crook: 0.05, mid: 0.78, foot: 0.3, top: 3, lobe: 0.5, shell: 0.45, twig: 0.4, cards: 230, open: 0.8, aspect: 0.8, show: 40, few: 5, lumps: 6 } }),
  of('seagrape', 'Sea grape', 'Leaves like dinner plates on a sprawling grey bush at the top of a beach.', { form: 'shrub', height: [1.5, 4], spread: 1.25, girth: 0.045, clear: 0.05, warmth: [21, 32], rain: [0.25, 0.9], damp: [0.1, 0.7], steep: 35, bark: 'smoothbark', leaves: ['#8dab4a', '#6d9340', '#789040', '#828f42'], leaf: 'fig', p: { tips: 60, stems: 5, base: 0.12, stiff: 0.2, short: 0.2, arch: 0.1, crook: 0.05, mid: 0.5, foot: 0.6, top: 2, lobe: 0.6, shell: 0.45, twig: 1, cards: 330, open: 0.9, aspect: 1, show: 18, few: 5, lumps: 6 } }),
  of('bramble', 'Bramble', 'Red arching canes that root where they touch, thorns, and blackberries.', { form: 'shrub', height: [0.8, 1.7], spread: 1.9, girth: 0.013, warmth: [2, 17], rain: [0.35, 0.95], damp: [0.25, 0.8], steep: 50, bark: 'smoothbark', leaves: ['#87a24a', '#4f7033', '#6d5030', '#5f5434'], leaf: 'hazel', p: { canes: 20, tips: 130, rise: 1.4, lean: 0.75, bend: 2.5, late: 1, least: 0.55, from: 0.12, base: 0.3, twig: 0.34, cards: 420, open: 0.95, aspect: 0.95, show: 20, few: 7, lumps: 6 } }),
  of('hedgebush', 'Hedge', 'A metre and a half of clipped beech that joins its like into a line, and keeps its brown leaves all winter.', { form: 'hedge', height: [1.35, 1.75], spread: 0.95, girth: 0.04, clear: 0, warmth: [1, 24], rain: [0.25, 1], damp: [0.15, 0.85], steep: 30, bark: 'bark', leaves: ['#86a848', '#56802f', '#9a7a34', '#8a6540'], leaf: 'beech', p: { unit: 1.5, deep: 0.85, twig: 0.3 } }),
  // ---- great leaves from the ground
  of('banana', 'Banana', 'Not a tree but a rolled sheaf of leaf stalks, with huge torn paddles and a hanging bunch.', { form: 'banana', height: [2.8, 5.2], spread: 0.95, girth: 0.07, clear: 0.4, warmth: [18, 32], rain: [0.4, 1], damp: [0.4, 0.95], steep: 35, bark: 'smoothbark', leaves: all('#6f9a3a'), leaf: 'banana', p: { wide: 0.34 } }),
  of('elephantear', 'Elephant ear', 'Hearts a metre long on tall stalks, in the shade of the rain forest.', { form: 'ear', height: [1, 2.3], spread: 1.2, girth: 0.05, warmth: [18, 32], rain: [0.5, 1], damp: [0.55, 1], steep: 40, leaves: all('#5c8f3e'), leaf: 'elephantear' }),
  of('fern', 'Fern', 'A shuttlecock of arching fronds with the young ones rolled up in the middle.', { form: 'fern', height: [0.6, 1.25], spread: 1.55, girth: 0.05, warmth: [0, 26], rain: [0.4, 1], damp: [0.4, 1], steep: 60, leaves: ['#8fb548', '#5f8f38', '#7d8c3a', '#6a7a3c'], leaf: 'fern' }),
  of('bracken', 'Bracken', 'Waist-high and all over the hillside: green tables on single stalks, russet from the first frost.', { form: 'bracken', height: [0.8, 1.7], spread: 1.35, girth: 0.015, warmth: [2, 20], rain: [0.35, 1], damp: [0.2, 0.75], steep: 55, leaves: ['#93b04a', '#6c9339', '#a8622a', '#855230'], leaf: 'bracken' }),
  of('cycadlow', 'Low cycad', 'A stiff dark crown of leaves on a stump of scales, as it stood under the feet of dinosaurs.', { form: 'palm', height: [0.8, 1.6], spread: 1.75, girth: 0.3, warmth: [14, 30], rain: [0.2, 0.95], damp: [0.1, 0.75], steep: 45, bark: 'palmbark', leaves: ['#6d8f3f', '#466f35', '#466f35', '#466f35'], leaf: 'cycad', p: { leaves: 19, wide: 0.26, fold: 0.5, hang: 0.1, lean: 0, teeth: 8, skirt: 0, stubs: 30 } }),
  // ---- dry country
  of('saguaro', 'Saguaro', 'The great candelabra cactus: a ribbed column, and arms only after its first century.', { layer: 'trees', form: 'saguaro', height: [5, 11], spread: 0.3, girth: 0.085, clear: 0.35, warmth: [15, 30], rain: [0, 0.25], damp: [0, 0.3], steep: 40, bark: 'succulent', leaves: ['#7c9858', '#66854c', '#66854c', '#66854c'], leaf: 'bare' }),
  of('joshua', 'Joshua tree', 'A yucca that would be a tree: shaggy limbs forking every which way, a burr of daggers on every end.', { layer: 'trees', form: 'joshua', height: [4, 8.5], spread: 0.85, girth: 0.078, clear: 0.35, warmth: [8, 24], rain: [0.02, 0.3], damp: [0, 0.3], steep: 35, bark: 'palmbark', leaves: ['#8a9a62', '#748a56', '#748a56', '#748a56'], leaf: 'drygrass' }),
  of('yucca', 'Yucca', 'A ball of blue-green daggers, and in good years a tall spike of white bells.', { form: 'yucca', height: [1.2, 2.3], spread: 0.72, girth: 0.1, warmth: [8, 28], rain: [0.02, 0.45], damp: [0, 0.4], steep: 45, bark: 'palmbark', leaves: ['#8ea078', '#758c68', '#758c68', '#758c68'], leaf: 'drygrass' }),
  of('agave', 'Agave', 'A great rosette of thick blue-grey leaves, each with a black needle for a tip.', { form: 'rosette', height: [0.8, 1.6], spread: 1.5, girth: 0.3, warmth: [11, 30], rain: [0, 0.45], damp: [0, 0.4], steep: 50, bark: 'succulent', leaves: ['#a3b7a4', '#86a08f', '#86a08f', '#86a08f'], leaf: 'bare', p: { leaves: 30, wide: 0.27, stem: 0, flowers: 0 } }),
  of('aloe', 'Aloe', 'Toothed fleshy leaves on a short shaggy stem, and torches of red and yellow above them.', { form: 'rosette', height: [1.1, 2.6], spread: 0.8, girth: 0.11, clear: 0.2, warmth: [14, 30], rain: [0.03, 0.45], damp: [0, 0.45], steep: 50, bark: 'succulent', leaves: ['#8fae72', '#739461', '#739461', '#739461'], leaf: 'bare', p: { leaves: 26, wide: 0.19, stem: 0.22, flowers: 0.3 } }),
  of('pricklypear', 'Prickly pear', 'Pads that grow out of pads, red fruit along their rims.', { form: 'pads', height: [0.9, 2.1], spread: 1.15, girth: 0.12, warmth: [9, 30], rain: [0, 0.4], damp: [0, 0.35], steep: 45, bark: 'succulent', leaves: ['#8dab5c', '#6f934f', '#6f934f', '#6f934f'], leaf: 'bare' }),
  of('barrelcactus', 'Barrel cactus', 'A ribbed cask with hooked golden spines and a ring of flowers on its head.', { form: 'barrel', height: [0.5, 1.3], spread: 0.85, girth: 0.75, warmth: [14, 30], rain: [0, 0.25], damp: [0, 0.3], steep: 45, bark: 'succulent', leaves: ['#7d9a58', '#64864a', '#64864a', '#64864a'], leaf: 'bare' }),
  // ---- jointed and woven
  of('bamboo', 'Bamboo', 'A stand of jointed canes as thick as an arm, hanging over at their feathery tips.', { layer: 'trees', form: 'bamboo', height: [8, 14], spread: 0.55, girth: 0.11, clear: 0.35, warmth: [9, 30], rain: [0.45, 1], damp: [0.35, 0.95], steep: 40, bark: 'bamboo', leaves: ['#a3b850', '#84a040', '#8fa343', '#8a9a48'], leaf: 'bamboo' }),
  of('horsetail', 'Giant horsetail', 'A jointed green mast with a ring of thin branches at every joint: the tree of the coal swamps.', { tags: ['prehistoric'], layer: 'trees', form: 'horsetail', height: [7, 15], spread: 0.42, girth: 0.05, clear: 0.35, warmth: [12, 32], rain: [0.5, 1], damp: [0.65, 1], steep: 25, bark: 'bamboo', leaves: all('#6f9440'), leaf: 'larch' }),
  of('tumbleweed', 'Tumbleweed', 'A ball of dry twigs that the wind has torn off its root.', { form: 'tumbleweed', height: [0.45, 1], spread: 1.12, girth: 0.04, warmth: [4, 28], rain: [0, 0.3], damp: [0, 0.3], steep: 25, bark: 'deadwood', leaves: ['#a08a58', '#b0935c', '#a5834e', '#9a8058'], leaf: 'bare' }),
  // ---- lying and dead
  of('log', 'Fallen log', 'A trunk that fell long ago: moss along its back, brackets of fungus, one end snapped.', { form: 'log', height: [0.42, 0.85], spread: 6.8, girth: 1, warmth: [-6, 28], rain: [0.3, 1], damp: [0.25, 1], steep: 25, bark: 'bark', leaves: all('#5e4a38'), leaf: 'bare' }),
  of('stump', 'Tree stump', 'Cut one winter: the rings to count, a torn edge where it fell, roots like a hand.', { form: 'stump', height: [0.45, 0.85], spread: 2.7, girth: 1.35, warmth: [-6, 28], rain: [0.15, 1], damp: [0.1, 1], steep: 35, bark: 'bark', leaves: all('#5e4a38'), leaf: 'bare' }),
  of('driftwood', 'Driftwood', 'A tree the sea has had: bleached, smooth, its roots still spread.', { form: 'driftwood', height: [0.6, 1.3], spread: 3.6, girth: 0.28, warmth: [-10, 32], rain: [0, 1], damp: [0, 1], steep: 20, bark: 'deadwood', leaves: all('#b3a894'), leaf: 'bare' }),
  of('termites', 'Termite mound', 'A red earth castle, harder than brick, taller than whoever looks at it.', { form: 'termites', height: [1.6, 3.8], spread: 0.78, girth: 0.45, warmth: [19, 34], rain: [0.05, 0.6], damp: [0, 0.5], steep: 25, bark: 'redearth', leaves: ['#a9683f', '#9c5733', '#9c5733', '#9c5733'], leaf: 'bare' }),
);
