// What a frame costs on this machine's graphics card: `npm run measure -- [set…] [--split] [--walk 4] [--only word] [--json file]`.
//
// Unlike the sheets it draws with the real card, and stops if the browser has none: a software renderer says nothing about one. The sets are below; each cell is a place, a look, a quality and the size of the picture.
// What a quality may cost is read from the table of docs/BUDGETS.md, and what is more is marked OVER. While it runs nothing else should ask much of the card or the processor: a row is marked BUSY where more than half of the processor was at work, for a page alone takes two or three of its threads.
const { spawn } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { cpus } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { seed, views } = require('./sheets/places.json');

const ROOT = join(__dirname, '..'), FULL = [1920, 1080], QUALITIES = ['phone', 'low', 'medium', 'high', 'ultra'], LOOKS = ['real', 'natural', 'painted', 'ink', 'toon', 'lowpoly'];
/** The card itself: Direct3D on Windows, Metal on a Mac, what there is elsewhere; and as fast as it goes, not as a screen does. */
const HARDWARE = ['--use-gl=angle', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=gl']), '--ignore-gpu-blocklist', '--enable-gpu', '--force_high_performance_gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'];
const SOFT = /swiftshader|llvmpipe|softpipe|basic render|software/i;
/** Where it is dense, where it is wide, where there is water, and where there is little. */
const PLACES = ['jungle', 'river', 'savanna', 'fjord', 'island', 'canyon'], WORLDS = { river: 'medieval', fjord: 'norse', island: 'southseas' };
const cell = (place, more = {}) => ({ what: place, request: { place, seed, ...(WORLDS[place] ? { world: WORLDS[place] } : {}) }, eye: { ...views[place].eye, up: 1.7 }, look: 'natural', quality: 'medium', size: FULL, state: { day: 172, hour: 9.5, weather: 'fair' }, ...more });
const SETS = {
  // every quality, in six places
  places: PLACES.flatMap((p) => QUALITIES.map((quality) => cell(p, { quality }))),
  // every look, where it is densest and where there is water
  looks: ['jungle', 'river'].flatMap((p) => LOOKS.flatMap((look) => ['medium', 'high'].map((quality) => cell(p, { look, quality })))),
  // larger pictures
  sizes: ['jungle', 'island'].flatMap((p) => ['medium', 'high', 'ultra'].flatMap((quality) => [[2560, 1440], [3840, 2160]].map((size) => cell(p, { quality, size })))),
  // other hours and weathers
  moments: ['jungle', 'river'].flatMap((p) => [{ hour: 18.9, weather: 'fair' }, { hour: 23, weather: 'clear' }, { hour: 14, weather: 'storm' }, { hour: 12, weather: 'snow', day: 15 }].map((s) => cell(p, { what: `${p}, ${s.weather} at ${s.hour}`, quality: 'high', state: { day: 172, ...s } }))),
};

function wanted(argv) {
  const o = { sets: [], split: false, walk: 0, only: [], json: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--split') o.split = true;
    else if (a === '--verbose') o.verbose = true;
    else if (a === '--walk') o.walk = Number(argv[++i]);
    else if (a === '--only') o.only.push(...argv[++i].split(','));
    else if (a === '--json') o.json = argv[++i];
    else if (SETS[a]) o.sets.push(a);
    else throw new Error(`There is no set "${a}". There are: ${Object.keys(SETS).join(', ')}.`);
  }
  if (!o.sets.length) o.sets.push('places');
  const words = (c) => [c.request.place, c.look, c.quality, `${c.size[1]}`];
  // (cells of one place together, the finest first: it is planted once, and what a lower quality does not show is let go)
  const cells = o.sets.flatMap((s) => SETS[s]).filter((c) => o.only.every((w) => words(c).includes(w) || w.split('+').some((x) => words(c).includes(x)))).map((c) => ({ ...c, split: o.split, walk: o.walk }));
  return { ...o, cells: cells.sort((a, b) => PLACES.indexOf(a.request.place) - PLACES.indexOf(b.request.place) || QUALITIES.indexOf(b.quality) - QUALITIES.indexOf(a.quality) || LOOKS.indexOf(a.look) - LOOKS.indexOf(b.look) || b.size[0] - a.size[0]) };
}
/** The pace of the card while it is measured, where it is one of NVIDIA's; a laptop's changes with its heat. */
function pace() {
  const seen = [];
  let p;
  try {
    p = spawn('nvidia-smi', ['--query-gpu=clocks.gr,power.draw,temperature.gpu', '--format=csv,noheader,nounits', '-lms', '100'], { stdio: ['ignore', 'pipe', 'ignore'] });
    p.on('error', () => {}), p.stdout.on('data', (d) => String(d).split('\n').forEach((l) => /\d/.test(l) && seen.push([Date.now(), ...l.split(',').map(Number)])));
  } catch { /* another maker's */ }
  return { between: (a, b) => ((l) => (l.length ? l.reduce((s, x) => s + x[1], 0) / l.length : NaN))(seen.filter((x) => x[0] >= a && x[0] <= b)), stop: () => p?.kill() };
}
/** How much of the whole processor is at work, from 0 to 1. */
function load() {
  const seen = [], now = () => cpus().reduce(([all, idle], { times: t }) => [all + t.user + t.nice + t.sys + t.irq + t.idle, idle + t.idle], [0, 0]);
  let last = now();
  const timer = setInterval(() => ((next) => (next[0] > last[0] && seen.push([Date.now(), 1 - (next[1] - last[1]) / (next[0] - last[0])]), (last = next)))(now()), 250);
  return { between: (a, b) => ((l) => (l.length ? l.reduce((s, x) => s + x[1], 0) / l.length : NaN))(seen.filter((x) => x[0] >= a && x[0] <= b)), stop: () => clearInterval(timer) };
}
/** What a frame of each quality may cost, as docs/BUDGETS.md has it: `| \`high\` | card ms | processor ms | draws | triangles in millions |`. */
const BUDGETS = Object.fromEntries([...readFileSync(join(ROOT, 'docs/BUDGETS.md'), 'utf8').matchAll(/^\| `(\w+)` \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|/gm)].map(([, q, ...n]) => [q, n.map(Number)]));
const over = (c, r) => (c.size.join() === FULL.join() ? ['card', 'processor', 'draws', 'triangles'].filter((_, i) => [r.gpu, r.js, r.calls, r.triangles / 1e6][i] > BUDGETS[c.quality][i]) : []);
const ms = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(1)), many = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`);

async function main() {
  for (const q of QUALITIES) if (!BUDGETS[q]) throw new Error(`docs/BUDGETS.md says no budget for ${q}.`);
  const o = wanted(process.argv.slice(2)), [{ createServer }, { chromium }] = [await import('vite'), require('playwright')], pages = await createServer({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, watch: null } }), results = [], clocks = pace(), loads = load(), t0 = Date.now();
  let browser, failed = 0;
  try {
    await pages.listen(), (browser = await chromium.launch({ channel: 'chromium', args: HARDWARE }));
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(300000);
    page.on('pageerror', (e) => (failed++, console.log(`  PAGE ERROR ${e.stack || e}`))), page.on('console', (l) => l.type() === 'error' && (failed++, console.log(`  PAGE ERROR ${l.text()}`)));
    await page.goto(`http://127.0.0.1:${pages.httpServer.address().port}/measure.html`), await page.waitForFunction(() => window.measure);
    const card = await page.evaluate(() => window.card);
    console.log(card);
    if (SOFT.test(card)) throw new Error('This browser draws in software: nothing is to be learnt from that about a graphics card.');
    await page.evaluate((all) => window.prepare(all), [...new Map(o.cells.map((c) => [JSON.stringify(c.request), c.request])).values()]);
    console.log(`lands made after ${Math.round((Date.now() - t0) / 1000)} s`);
    console.log('| place | look | quality | picture | card ms | 95 of 100 | processor ms | draws | triangles | MHz |\n|---|---|---|---|---|---|---|---|---|---|');
    for (const c of o.cells) {
      const from = Date.now();
      try {
        const r = await page.evaluate((x) => window.measure(x), c), mhz = clocks.between(r.since - 50, r.until + 50), busy = loads.between(r.since, r.until + 250);
        results.push({ ...c, ...r, mhz, busy, took: Date.now() - from });
        console.log(`| ${c.what} | ${c.look} | ${c.quality} | ${c.size.join('×')} | ${ms(r.gpu)} | ${ms(r.gpu95)} | ${ms(r.js)} | ${r.calls} | ${many(r.triangles)} | ${Math.round(mhz)} |${r.broken ? ' DISJOINT' : ''}${busy > 0.5 ? ` BUSY ${Math.round(busy * 100)}%` : ''}${over(c, r).length ? ` OVER: ${over(c, r).join(', ')}` : ''} ${o.verbose ? `whole after ${(r.settle / 1000).toFixed(1)} s` : ''}`);
        if (r.parts) for (const [k, p] of Object.entries(r.parts).sort((a, b) => b[1].ms - a[1].ms).filter(([, p]) => p.ms >= 0.03)) console.log(`      ${k.padEnd(20)} ${ms(p.ms).padStart(6)} ms ${String(Math.round(p.calls)).padStart(5)} draws ${many(p.triangles).padStart(7)}`);
        if (r.walk) console.log(`      walking: card with its waits ${ms(r.walk.gpu)}, 95: ${ms(r.walk.gpu95)}, at ${Math.round(clocks.between(r.walk.since + 500, r.walk.until))} MHz; processor ${ms(r.walk.js)}, 95: ${ms(r.walk.js95)}, most ${ms(r.walk.jsMost)}; ${r.walk.late} of ${r.walk.frames} frames late, the longest ${ms(r.walk.longest)}`);
      } catch (e) {
        failed++, console.log(`| ${c.what} | ${c.look} | ${c.quality} | FAILED: ${String(e.message ?? e).split('\n')[0]}`);
      }
    }
    if (o.json) mkdirSync(dirname(resolve(o.json)), { recursive: true }), writeFileSync(resolve(o.json), JSON.stringify(results, null, 1));
    console.log(`${results.length} measured in ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally {
    clocks.stop(), loads.stop(), await browser?.close(), await pages.close();
  }
  return failed;
}
main().then((failed) => (process.exitCode = failed ? 2 : 0), (e) => (console.error(e.message || e), (process.exitCode = 1)));
