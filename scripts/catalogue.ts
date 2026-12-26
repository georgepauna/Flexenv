// Writes docs/CATALOGUE.md: every word a request may use, straight from the registries, so that the list cannot say what is
// not there. `npm run catalogue`; with `--check` nothing is written, and it fails if what is written is not what there is.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BIOMES, HEAVENS, LOOKS, ORES, PLACES, ROCKS, SPECIES, SURFACE_INFO, WEATHERS, WORLDS, type ParamDef, type Shares } from '../src';
import { QUALITIES } from '../src/three/types';

type Row = (string | number)[];
const cell = (v: string | number): string => String(v).replaceAll('|', '\\|'), table = (head: string[], rows: Row[]): string => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n');
const id = (s: string): string => `\`${s}\``, n = (v: number): string => String(Math.round(v * 100) / 100), span = (r: readonly number[]): string => (r[0] === r[1] ? n(r[0]) : `${n(r[0])} to ${n(r[1])}`), ids = (l: readonly string[]): string => (l.length ? l.map(id).join(', ') : 'none');
/** Shares as they are drawn: the commonest first, with how many in a hundred each is. */
const shares = (l: Shares): string => {
  const all = l.reduce((s, [, v]) => s + v, 0);
  return l.length ? [...l].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${id(k)}${l.length > 1 ? ` ${Math.round((v / all) * 100)}` : ''}`).join(', ') : 'none';
};
const param = (d: ParamDef): string => (d.range ? span(d.range) : d.of ? d.of.map(id).join(', ') : `yes or no (yes ${Math.round((d.chance ?? 0.5) * 100)} in 100)`);
const LAYERS: [string, string][] = [['trees', 'Trees'], ['under', 'Shrubs, ferns and what stands under trees'], ['small', 'Flowers and small plants'], ['grass', 'Grass']];

export function catalogue(): string {
  const parts: string[] = [], put = (...s: string[]): number => parts.push(...s), asked = BIOMES.filter((b) => b.only);
  put('# What there is', 'Written by `npm run catalogue` from the registries: change those, not this. Shares are out of a hundred. Metres, degrees Celsius; damp and rain go from 0 to 1.');
  put(table(['', 'How many', 'Asked for as'], [
    ['[Places](#places)', PLACES.length, '`place`, with `params`'], ['[Worlds](#worlds)', WORLDS.length, '`world`'], ['[Kinds of country](#kinds-of-country)', BIOMES.length, '`country.biomes`, `zones[].biomes`'], ['[Plants](#plants)', SPECIES.length, '`country.stand`'], ['[Rocks and stones](#rocks-and-stones)', ROCKS.length, '`country.stand.rocks`, `.stones`'],
    ['[Surfaces](#surfaces)', SURFACE_INFO.length, '`works[].surface`, `country.stone`'], ['[Looks](#looks)', LOOKS.length, '`look`'], ['[Weathers](#weathers)', Object.keys(WEATHERS).length, '`state.weather`'], ['[Skies](#skies)', Object.keys(HEAVENS).length, '`heavens`: `HEAVENS.<name>`'], ['[Qualities](#qualities)', QUALITIES.length, '`quality` of a view'],
  ]));
  put('## Places', 'A kind of place, and what of it can be pinned (a number), narrowed (`[least, most]`) or left to the seed.');
  for (const p of PLACES) {
    const at = WORLDS.filter((w) => w.places.some(([q]) => q === p.id)).map((w) => w.id);
    put(`### ${p.label}: ${id(p.id)}`, `${p.says}. ${p.size.least} to ${p.size.most} m a side, ${p.size.usual} where none is asked.${p.climate?.warmth ? ` Brings its own weather: ${span(p.climate.warmth)} °C${p.climate.rain ? `, rain ${span(p.climate.rain)}` : ''}.` : p.climate?.rain ? ` Brings its own rain: ${span(p.climate.rain)}.` : ''} ${at.length ? `Worlds: ${ids(at)}.` : 'No world goes there of itself.'}`);
    if (Object.keys(p.params).length) put(table(['Parameter', 'What it is', 'Drawn from'], Object.entries(p.params).map(([k, d]) => [id(k), d.says, param(d)])));
  }
  const there = new Set(PLACES.map((p) => p.id));
  put('## Worlds', 'A world gives the place, the weather and the fields where a request leaves them open, and its tags, to which a request may add. The words are shared with Flexoid and Flexitect; `alien`, which is not of people, Flexoid leaves out.');
  put(table(['World', '', 'Places', 'Year, °C', 'Rain', 'Latitude', 'Fields', 'Seen first in'], WORLDS.map((w) => [`${w.label}: ${id(w.id)}`, w.says, shares(w.places.filter(([p]) => there.has(p))), `${span(w.climate.warmth)}, summer to winter ± ${span(w.climate.swing)}`, span(w.climate.rain), span(w.climate.latitude), w.use ? `${span(w.use.share.map((v) => v * 100))} in 100; ${shares(w.use.crops)}; ${w.use.lay.join(' or ')}; ${w.use.bounds.join(' or ')}` : 'none', shares(w.weather)])));
  put(table(['World', 'Ages', 'Cultures', 'Genres'], WORLDS.map((w) => [id(w.id), ids(w.ages), w.cultures.length ? ids(w.cultures) : 'any', w.genres.length ? ids(w.genres) : 'any'])));
  put('## Kinds of country', `Every point of a land is of the kind whose weather is nearest its own. ${asked.length} are never there by weather alone: *made* ones lie where water or a shore makes them or where a place has them, *asked* ones only where a place or a request names them.`);
  for (const b of BIOMES) {
    const s = b.stand, row = (what: string, l: Shares, much: number): Row[] => (l.length && much > 0 ? [[what, n(much), shares(l)]] : []);
    put(`### ${b.label}: ${id(b.id)}`, `${b.only ? `${b.only === 'made' ? 'Made' : 'Asked'}. ` : ''}${n(b.warmth)} °C, damp ${n(b.damp)}. On its ground: ${shares(b.floor)}.${b.shade ? ` Under its trees: ${id(b.shade)}.` : ''}`);
    const rows = [...row('Trees', s.trees, s.close), ...row('Under them', s.under, s.thick), ...row('Flowers', s.small, s.sward), ...row('Grass', s.grass, s.sward), ...row('Rocks', s.rocks.of, s.rocks.share), ...row('Stones', s.stones.of, s.stones.share)];
    if (rows.length) put(table(['', 'How much', 'Of'], rows));
  }
  put('## Plants');
  for (const [layer, label] of LAYERS) put(`### ${label}`, table(['Plant', '', 'Metres tall', 'Year, °C', 'Rain', 'Damp', 'Steepest', 'Of'], SPECIES.filter((s) => s.layer === layer).map((s) => [`${s.label}: ${id(s.id)}`, s.says, span(s.height), span(s.warmth), span(s.rain), span(s.damp), `${n(s.steep)}°${s.under ? `; in water ${span(s.under)} m deep` : ''}`, s.tags.length ? ids(s.tags) : 'any'])));
  put('## Rocks and stones', 'Shapes. What they are of is the rock of the place, unless said.', table(['Shape', '', 'Layer', 'Metres across, high, deep', 'Of'], ROCKS.map((r) => [`${r.label}: ${id(r.id)}`, `${r.says}${r.floats ? ' (floats)' : ''}`, r.layer, r.size.map((v) => span(v)).join(' × '), r.of ? id(r.of) : 'the place’s'])));
  put('### Ore', 'What a boulder, a crag, an outcrop or a tor may bear, by the stone it is of: one in six does. `thingsNear` says which.', table(['Ore', '', 'In'], ORES.map((o) => [`${o.label}: ${id(o.id)}`, o.says, shares(o.in).replace(/ \d+/g, '')])));
  const ground = SURFACE_INFO.filter((s) => s.on === 'ground'), thing = SURFACE_INFO.filter((s) => s.on === 'thing');
  put('## Surfaces', 'What ground is made of, and what a game is told of it: how it holds a foot, how fast one goes on it, how far one sinks, the sound of a step.', table(['Surface', 'Colour, and towards', 'Repeats, m', 'Dull', 'Grip', 'Pace', 'Sinks, m', 'Sound'], ground.map((s) => [`${s.label}: ${id(s.id)}${s.steep ? ' (rock)' : ''}`, `${id(s.color)}, ${id(s.varies)}`, n(s.metres), n(s.rough), n(s.ground!.grip), n(s.ground!.pace), n(s.ground!.sinks), s.ground!.sound])));
  put('On what stands:', table(['Surface', 'Colour, and towards', 'Repeats, m', 'Dull'], thing.map((s) => [`${s.label}: ${id(s.id)}`, `${id(s.color)}, ${id(s.varies)}`, n(s.metres), n(s.rough)])));
  put('## Looks', 'How a place is drawn; every number is a slider (`look: { id, set }`). The land is the same in all of them.', table(['Look', '', 'Leaves', 'Grass', 'Surface', 'Shade', 'Lines, px'], LOOKS.map((l) => [`${l.label}: ${id(l.id)}`, l.says, l.leaves, l.grass, l.surface, l.shade === 'cel' ? `cel, ${l.bands} steps` : l.shade, l.line ? n(l.line) : 'none'])));
  put('## Weathers', table(['Weather', 'Cloud', 'Sees, m', 'What falls', 'Wind, beside the place’s own', 'Thunder'], Object.entries(WEATHERS).map(([k, w]) => [id(k), n(w.cloud), n(w.sight), w.falls === 'none' ? 'nothing' : `${w.falls}, ${n(w.hard)}`, n(w.wind), w.thunder ? n(w.thunder) : 'none'])));
  put('## Skies', table(['Sky', 'Day, hours', 'Year, days', 'Pull, m/s²', 'Air', 'In it'], Object.entries(HEAVENS).map(([k, h]) => [id(k), n(h.hours), n(h.days), n(h.gravity), n(h.air), h.bodies.map((b) => `${b.kind}${b.id === b.kind ? '' : ` ${id(b.id)}`}${b.rings ? ' with rings' : ''}, ${n(b.size)}°`).join('; ')])));
  put('## Qualities', 'How much a machine is asked to do; no look goes with any of them.', table(['Quality', 'Pictures, px', 'Finest ground to, m', 'Plants to, m (each level)', 'Seen to, m', 'Grass to, m', 'Shadows, px', 'Clouds', 'Mirrors', 'Draws'], QUALITIES.map((q) => [id(q.id), q.texture, q.ground, q.plants.join(', '), q.far, q.grass, q.shadow || 'none', q.clouds ? `${q.clouds} steps` : 'painted', q.mirror ? 'yes' : 'no', q.calls])));
  return `${parts.join('\n\n')}\n`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = 'docs/CATALOGUE.md', text = catalogue(), same = existsSync(file) && readFileSync(file, 'utf8') === text;
  if (process.argv.includes('--check')) {
    if (!same) console.error(`${file} is not what the registries have: npm run catalogue`), (process.exitCode = 1);
  } else writeFileSync(file, text), console.log(`${file}: ${PLACES.length} places, ${WORLDS.length} worlds, ${BIOMES.length} kinds of country, ${SPECIES.length} plants, ${ROCKS.length} rocks, ${SURFACE_INFO.length} surfaces`);
}
