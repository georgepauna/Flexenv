// A table of what the places come to over many seeds: heights, water, level ground, times, and what is wrong with them.
// `npm run survey` for all of them, or `npm run survey -- fjord,canyon 1-12`. More, in any order:
//   --size 512 | least | most   another size than the usual
//   --world norse               in a world
//   --points 128                points a side at most, of the raster they are made on (a land is rougher on a finer one)
//   --each                      a line for every seed, with what was drawn
import { PLACES, plan, shape } from '../src';
import { faultsOf, levelOf } from './support/level';

const args = process.argv.slice(2), take = (name: string, value = false): string | undefined => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : value ? args.splice(i, 2)[1] : args.splice(i, 1)[0];
};
const each = !!take('--each'), size = take('--size', true), world = take('--world', true), points = Number(take('--points', true) ?? 160), [from, to] = (args[1] ?? '1-6').split('-').map(Number), ids = args[0] ? args[0].split(',') : PLACES.map((p) => p.id);
/** Where one is not meant to stand: open water. */
const AFLOAT = new Set(['ocean']);
const span = (v: number[], digits = 0): string => (Math.max(...v) - Math.min(...v) < 0.5 * 10 ** -digits ? v[0].toFixed(digits) : `${Math.min(...v).toFixed(digits)}..${Math.max(...v).toFixed(digits)}`), per = (v: number[]): string => span(v.map((x) => x * 100));
const row = (cells: string[]): string => cells.map((c, i) => (i ? c.padStart([0, 13, 13, 9, 9, 7, 9, 12, 9, 9, 10, 10][i]) : c.padEnd(12))).join(' ');
console.log(row(['place', 'lowest m', 'highest m', 'water %', 'rivers', 'falls', '< 8° %', 'level m', 'reach %', 'plan ms', 'shape ms', 'model kB']));
let wrong = 0;
for (const id of ids) {
  const p = PLACES.find((q) => q.id === id);
  if (!p) throw new Error(`there is no place "${id}"`);
  const rows: number[][] = [], faults: string[] = [];
  for (let seed = from; seed <= (to ?? from); seed++) {
    const t0 = performance.now(), { model, report } = plan({ place: id, seed, ...(world ? { world } : {}), size: size === undefined ? p.size.usual : size === 'least' || size === 'most' ? p.size[size] : Number(size) }), t1 = performance.now();
    let { cell } = model.grid;
    while (Math.max(...model.size) / cell > points) cell *= 2;
    const land = shape({ ...model, grid: { ...model.grid, cell } }), t2 = performance.now(), l = levelOf(land), bad = faultsOf(land);
    if (l.side < 40 && !AFLOAT.has(id)) bad.push(`level ground of ${l.side.toFixed(0)} m at most`);
    // (ten hectares to walk about in are enough, however large the country is that one cannot get to)
    if (l.reach < 0.08 && l.reach * (1 - l.wet) * model.size[0] * model.size[1] < 1e5 && !AFLOAT.has(id)) bad.push('its level ground leads nowhere');
    if (t1 - t0 > 50 && seed > from) bad.push(`planned in ${(t1 - t0).toFixed(0)} ms`);
    faults.push(...bad.map((b) => `${id} ${seed}: ${b}`));
    rows.push([land.low, land.high, l.wet, land.rivers.length, land.rivers.reduce((n, r) => n + r.falls.length, 0), l.gentle, l.side, l.reach, t1 - t0, t2 - t1, JSON.stringify(model).length / 1024]);
    if (each) console.log(`  ${id} ${seed}: ${Object.entries(report.chose).filter(([k]) => k !== 'place' && k !== 'size').map(([k, v]) => `${k} ${v}`).join(', ')} | ${land.low.toFixed(0)}..${land.high.toFixed(0)} m, water ${(l.wet * 100).toFixed(0)} %, level ${l.side.toFixed(0)} m at ${l.at.map((v) => v.toFixed(0)).join(', ')}`);
  }
  const col = (i: number): number[] => rows.map((r) => r[i]);
  console.log(row([id, span(col(0)), span(col(1)), per(col(2)), span(col(3)), span(col(4)), per(col(5)), span(col(6)), per(col(7)), span(col(8)), span(col(9)), span(col(10), 1)]));
  for (const f of faults) console.log(`   ! ${f}`);
  wrong += faults.length;
}
console.log(wrong ? `${wrong} faults` : 'no faults');
