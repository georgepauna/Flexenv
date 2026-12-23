// Goes through the preview page as somebody would and says what went wrong: `npm run build:preview`, then
// `node scripts/shots-preview.cjs [folder for the pictures] [names of parts…]`. It serves dist-preview from a folder under the root of a
// site, as GitHub Pages does, and opens it in the Chromium that is installed here. It ends with 1 if anything failed.
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { chromium } = require('playwright');

const [out = 'sheets/preview', ...only] = process.argv.slice(2), root = path.resolve(__dirname, '../dist-preview'), UNDER = '/some/where/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const failed = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (what, is, more = '') => (console.log(`  ${is ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${more}`}`), is || failed.push(what));

(async () => {
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('there is no dist-preview: `npm run build:preview` first');
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((q, r) => {
    const file = path.join(root, decodeURIComponent(q.url.split(/[?#]/)[0]).replace(UNDER, '/').replace(/\/$/, '/index.html'));
    if (!q.url.startsWith(UNDER) || !file.startsWith(root) || !fs.existsSync(file)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }), fs.createReadStream(file).pipe(r);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}${UNDER}`, browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  /** A page of its own for a part of the check, small, since a processor draws it; what it says on its console counts against it. */
  async function part(name, options, does) {
    if (only.length && !only.includes(name)) return;
    console.log(name);
    const context = await browser.newContext({ viewport: { width: 660, height: 420 }, acceptDownloads: true, ...options }), page = await context.newPage(), said = [];
    page.setDefaultTimeout(240000);
    page.on('pageerror', (e) => said.push(String(e.stack ?? e))), page.on('response', (r) => r.status() >= 400 && said.push(`${r.status()} ${r.url()}`));
    page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels|GPU stall/.test(m.text()))) && said.push(m.text()));
    const p = {
      page,
      get: (f, a) => page.evaluate(f, a),
      async open(hash) {
        // (another hash of the same page would not load it again)
        await page.goto('about:blank'), await page.goto(url + hash);
        await page.waitForFunction(() => window.flexenv?.view && !window.flexenv.progress, null, { timeout: 240000 });
        await page.evaluate(() => void (window.flexenv.adapts = false));
      },
      // (all there, and drawn: two frames more, or the picture would still be of what was there before)
      async whole() {
        await page.waitForFunction(() => window.flexenv.view.ready && !window.flexenv.progress);
        await page.waitForFunction((c) => window.flexenv.count > c + 1, await page.evaluate(() => window.flexenv.count));
      },
      // (a page that draws all the time leaves no room for a picture of it)
      shot: async (file) => (await page.evaluate(() => void (window.flexenv.rests = true)), await sleep(300), await page.screenshot({ path: path.join(out, `${file}.png`), timeout: 120000 }), await page.evaluate(() => void (window.flexenv.rests = false))),
      /** Lets so many seconds of the page's own go by, each step as long as at thirty frames a second: here a real one would be a slide show. */
      walk: (seconds, wants, way) => page.evaluate(([s, w, a]) => {
        const f = window.flexenv, still = { ahead: 0, side: 0, up: 0, run: false, jump: false, turn: [0, 0], pan: [0, 0], zoom: 0 }, about = { land: f.view.land, now: f.view.now }, from = [...f.walker.at];
        for (let i = 0; i < s * 30; i++) f.walker.step(about, 1 / 30, { ...still, ...w }, a ?? f.way, f.tilt);
        return { from, to: [...f.walker.at], floor: f.walker.floor(about, f.walker.at[0], f.walker.at[2], f.walker.at[1]), swims: f.walker.swims };
      }, [seconds, wants, way]),
    };
    try {
      await does({ ...p, context });
    } catch (e) {
      check(name, false, String(e.message ?? e).split('\n')[0]), await page.screenshot({ path: path.join(out, `${name}-failed.png`) }).catch(() => {});
    }
    check('nothing on the console', !said.length, said.slice(0, 5).join(' | ')), await context.close();
  }

  await part('walk', {}, async ({ page, get, open, whole, shot, walk }) => {
    await open('#place:river,world:medieval,seed:4,size:512,quality:phone,state:(day:150,hour:10,weather:fair)'), await whole(), await shot('walk');
    const before = await get(() => [...window.flexenv.walker.at]);
    await page.focus('#view'), await page.keyboard.down('w'), await page.waitForFunction((b) => Math.hypot(window.flexenv.walker.at[0] - b[0], window.flexenv.walker.at[2] - b[2]) > 1, before, { timeout: 240000 }), await page.keyboard.up('w');
    check('W goes ahead', true);
    const r = await walk(5, { ahead: 1 });
    check('five seconds on, on the ground', Math.abs(r.to[1] - r.floor) < 0.05 && Math.hypot(r.to[0] - r.from[0], r.to[2] - r.from[2]) > 4, `${Math.hypot(r.to[0] - r.from[0], r.to[2] - r.from[2]).toFixed(1)} m, ${(r.to[1] - r.floor).toFixed(3)} m over the floor`);
    for (const look of ['toon', 'ink', 'lowpoly', 'painted', 'real']) {
      await get((l) => window.flexenv.look(l), look), await whole(), await sleep(600), await shot(`look-${look}`);
      check(`look ${look}`, (await get(() => [window.flexenv.view.look.id, location.hash.length > 0, [...document.querySelectorAll('.looks [aria-checked=true]')].length].join())) === `${look},true,1`);
    }
    await page.click('#tab-sky'), await get(() => (window.flexenv.moment({ hour: 22.5 }), window.flexenv.moment({ weather: 'rain' }))), await page.waitForFunction(() => window.flexenv.view.state.weather.hard > 0.3, null, { timeout: 240000 }), await shot('night');
    check('night comes, and the panel with it', await get(() => document.documentElement.dataset.night === 'true'));
    await sleep(1200);
    const hash = await get(() => decodeURIComponent(location.hash));
    check('the address follows', /look:real/.test(hash) && /hour:22.5/.test(hash) && /weather:rain/.test(hash) && /eye:!\(/.test(hash), hash);
  });

  await part('build', {}, async ({ page, get, open, whole, shot }) => {
    await open('#place:river,world:medieval,seed:4,size:512,quality:phone,state:(day:150,hour:10,weather:fair),go:fly,eye:!(100,20,22,-90,-32)'), await whole();
    const works = () => get(() => window.flexenv.works.map((w) => w.kind).join()), press = async (tool, x = 380, y = 200) => (await page.click(`.tools [role=radio]:has-text("${tool}")`), await page.mouse.move(x, y), await page.mouse.move(x + 2, y), await sleep(400), await page.mouse.click(x + 2, y), await sleep(700));
    await page.click('#tab-build'), await press('Yard'), check('a yard is laid', (await works()) === 'level,lay,clear', await works()), await whole(), await shot('yard');
    await press('Pit', 470, 230), check('a pit is dug', /pit/.test(await works())), await whole(), await shot('pit');
    await page.click('button:has-text("Undo")'), await sleep(300), check('and undone', (await works()) === 'level,lay,clear');
    await press('Road', 340, 120), await page.mouse.move(490, 300), await sleep(400), await shot('road-first'), await page.mouse.click(490, 300);
    await page.waitForFunction(() => window.flexenv.works.some((w) => w.kind === 'way'), null, { timeout: 240000 }).catch(() => {});
    check('a road is found', /way/.test(await works()), await get(() => document.getElementById('toast').textContent)), await whole(), await shot('road');
    const tree = await get(() => {
      const f = window.flexenv;
      // (what stands is known once it was asked for, which a page does a little in each frame)
      f.hold('fell'), f.ahead(60000), (f.tilt = -0.15);
      for (let turn = 0; turn < 12; turn++, f.way += Math.PI / 6) {
        f.show(f.move(0, null));
        for (let y = 330; y > 20; y -= 10) for (let x = 330; x < 640; x += 10) if (((f.input.at = [x, y]), f.find())?.thing?.layer === 'trees') return [x, y, f.find().thing.id];
      }
      return [0, 0, 'none seen all round'];
    });
    await page.mouse.move(tree[0], tree[1]), await page.mouse.click(tree[0], tree[1]), await sleep(1500);
    check('a tree is felled', (await get(() => window.flexenv.kept.gone?.length)) === 1, `${tree[2]}; ${await works()}`), await whole(), await shot('felled');
    const address = await get(() => window.flexenv.address());
    await open(address), check('and all of it is in the address', (await get(() => window.flexenv.works.length > 3 && window.flexenv.land.model.gone.length === 1)), `${address.length} characters`);
  });

  // (all fourteen take a while, so they are seen only when asked for by name: where the land's rules have changed, somebody's view of it may have gone behind a hill)
  if (only.includes('gallery')) await part('gallery', {}, async ({ page, get, open, whole, shot }) => {
    await open('#place:meadow,size:128,quality:low'), await get(() => (document.body.classList.add('bare'), void (window.flexenv.patience = 200000)));
    for (const id of await get(() => [...document.querySelectorAll('.card .pic')].map((e) => e.id.slice(5)))) {
      await get((i) => document.getElementById(`card-${i}`).closest('button').click(), id), await sleep(500), await page.waitForFunction(() => !window.flexenv.progress);
      check(id, !(await get(() => window.flexenv.wrong.length))), await whole(), await shot(`gallery-${id}`);
    }
  });

  await part('water', {}, async ({ get, open, walk }) => {
    await open('#place:reef,size:256,seed:2,quality:phone');
    await get(() => {
      const f = window.flexenv;
      for (let r = 0; r < 120; r += 6) for (let k = 0; k < 8; k++) if (f.walker.put({ land: f.land, now: f.view.now }, Math.cos(k) * r, Math.sin(k) * r), f.walker.at[1] < -1.2 && !f.walker.on) return;
    });
    const r = await walk(3, { ahead: 0 });
    check('one swims', r.swims && Math.abs(r.to[1] + 1.45) < 0.9, `feet at ${r.to[1].toFixed(2)} m`);
  });

  await part('phone', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, async ({ page, get, open, whole, shot }) => {
    await open('#place:meadow,world:medieval,seed:2,look:toon,use:!f,quality:phone'), await whole(), await shot('phone');
    check('the page is no wider than the screen', await get(() => document.documentElement.scrollWidth <= innerWidth));
    await page.tap('#tab-look'), await sleep(400), await shot('phone-look');
    check('its leaf opens', await get(() => !document.getElementById('panel').classList.contains('shut')));
    await page.tap('#tab-look'), check('and shuts', await get(() => document.getElementById('panel').classList.contains('shut')));
    const before = await get(() => [...window.flexenv.walker.at]);
    await get(() => {
      const v = document.getElementById('view'), at = (type, y) => v.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', clientX: 90, clientY: y, bubbles: true }));
      at('pointerdown', 480), at('pointermove', 450), at('pointermove', 420);
    });
    await page.waitForFunction((b) => Math.hypot(window.flexenv.walker.at[0] - b[0], window.flexenv.walker.at[2] - b[2]) > 0.7, before, { timeout: 240000 }).then(() => check('the left thumb walks', true), () => check('the left thumb walks', false));
    await shot('phone-walk');
  });

  await part('panel', { viewport: { width: 900, height: 640 } }, async ({ page, context, get, open, whole, shot }) => {
    await open('#place:meadow,world:medieval,seed:2,use:!f,quality:phone'), await whole();
    await page.click('#tab-show');
    const file = async (button) => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click(`.files button:has-text("${button}")`)]), at = await d.path();
      return [d.suggestedFilename(), fs.statSync(at).size, fs.readFileSync(at)];
    };
    const [name, size, bytes] = await file('Model');
    check('the model is saved', JSON.parse(bytes.toString()).place === 'meadow', `${name}, ${(size / 1000).toFixed(1)} kB`);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']), await page.click('.files button:has-text("Copy the request")'), await sleep(300);
    const code = await get(() => navigator.clipboard.readText());
    check('the request is copied as code', /^plan\(\{ place: 'meadow'/.test(code), code);
    await get(() => document.getElementById('view').focus()), await page.keyboard.press('m'), await page.waitForSelector('.paper canvas', { timeout: 240000 }), await sleep(400), await shot('map');
    await page.click('.map-styles [role=radio]:last-child'), await page.waitForSelector('.sheet[aria-busy=false]'), await sleep(400), await shot('map-air');
    await page.click('.paper canvas', { position: { x: 200, y: 150 } }), check('the map takes one there', !(await get(() => document.getElementById('map').open)));
    await page.click('#tab-place');
    const seed = await get(() => window.flexenv.land.model.seed);
    await page.click('[aria-label="Another seed, by chance"]'), await page.waitForFunction((s) => window.flexenv.land.model.seed !== s && !window.flexenv.progress, seed, { timeout: 240000 }), check('the dice make another place', true, await get(() => document.querySelector('#panel .sub').textContent));
    await page.goBack(), await page.waitForFunction((s) => window.flexenv.land.model.seed === s && !window.flexenv.progress, seed, { timeout: 240000 }), check('and one can go back', true);
    await get(() => void (location.hash = '#place:atlantis')), await page.waitForSelector('.wrong ul', { timeout: 30000 }), check('what cannot be made is told', true, await get(() => document.querySelector('.wrong').textContent)), await shot('wrong');
  });

  await browser.close(), server.close();
  if (failed.length) console.log(`${failed.length} failed`), process.exit(1);
  console.log('all well');
})().catch((e) => (console.error(e), process.exit(1)));
