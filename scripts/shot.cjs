// Contact sheets: `npm run sheet -- <name> [file.png] [--scale 2]`.
//
// A sheet is a list of views (scripts/sheets/*.cjs, or a JSON file of the same shape). The page demo/sheet.html
// draws them one after another; this opens it in Chromium with a software GL, waits, and keeps the picture in
// sheets/. Drawing takes from seconds to minutes: there is no graphics card behind it.
const { existsSync, mkdirSync, readFileSync } = require('node:fs');
const { basename, dirname, join, resolve } = require('node:path');

const ROOT = join(__dirname, '..');
const SOFTWARE_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const MINUTE = 60000;

function wanted(argv) {
  const words = [];
  let scale = 1;
  for (let i = 0; i < argv.length; i++) argv[i] === '--scale' ? (scale = Number(argv[++i])) : words.push(argv[i]);
  const [name = 'first', file] = words;
  const known = require('./sheets/index.cjs');
  const spec = known[name] || (existsSync(name) && JSON.parse(readFileSync(name, 'utf8')));
  if (!spec) throw new Error(`There is no sheet "${name}". There are: ${Object.keys(known).sort().join(', ')}.`);
  return { spec, scale, file: resolve(file || join('sheets', `${basename(name, '.json')}.png`)) };
}

const thousands = (n) => `${Math.round(n / 1000)}k`;
function told(view) {
  if (view.error) return `  FAILED ${view.what}: ${view.error}`;
  const took = view.ms ? Object.entries(view.ms).map(([what, ms]) => `${what} ${Math.round(ms)} ms`) : [];
  return `  ${[view.what, `${thousands(view.triangles)} triangles`, `${view.calls} draws`, ...took].join(', ')}`;
}

async function take({ spec, scale, file }) {
  const [{ createServer }, { chromium }] = [await import('vite'), require('playwright')];
  // Nothing is watched: a source file saved while a sheet is being drawn must not reload the page under it.
  const still = { host: '127.0.0.1', port: 0, hmr: false, watch: null };
  const pages = await createServer({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', server: still });
  let browser;
  try {
    await pages.listen();
    browser = await chromium.launch({ args: SOFTWARE_GL });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale });
    const faults = [];
    page.on('pageerror', (e) => faults.push(e.stack || String(e)));
    page.on('console', (line) => { if (line.type() === 'error') faults.push(line.text()); });
    // (a source file that does not parse is answered with a 500, and the page would be waited for in vain)
    const broken = new Promise((_, no) => page.on('response', (r) => { if (r.status() >= 500) no(new Error(`${r.url()} did not load: ${faults.join('; ') || r.status()}`)); }));
    await page.addInitScript((views) => { window.__SPEC = views; }, spec);
    const { port } = pages.httpServer.address();
    await Promise.race([page.goto(`http://127.0.0.1:${port}/${spec.page || 'sheet.html'}`, { timeout: 3 * MINUTE }), broken]);
    await Promise.race([page.waitForFunction(() => window.__done, undefined, { timeout: 25 * MINUTE }), broken]);
    mkdirSync(dirname(file), { recursive: true });
    await page.locator('#sheet').screenshot({ path: file });
    const views = (await page.evaluate(() => window.__info)) || [];
    for (const view of views) console.log(told(view));
    for (const fault of faults) console.log(`  PAGE ERROR ${fault}`);
    console.log(file);
    return faults.length + views.filter((v) => v.error).length;
  } finally {
    await browser?.close();
    await pages.close();
  }
}

Promise.resolve(process.argv.slice(2)).then(wanted).then(take).then(
  (faults) => { process.exitCode = faults ? 2 : 0; },
  (e) => { console.error(e.message || e); process.exitCode = 1; },
);
