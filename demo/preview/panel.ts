// Everything round the picture: the panel with its five leaves, the ways of going about, the strip of places, the map, the
// readings. It holds no state of its own but which leaf is open: it is filled from the app each time that has changed.
import { daylight, LOOKS, PLACES, stateOf, WEATHERS, worldOf, WORLDS, type PlaceDef, type Request } from '../../src';
import { QUALITIES } from '../../src/three';
import { nameOfThing, type App } from './app';
import { cardOf, GALLERY, type Shown } from './gallery';
import type { Kept, Mode } from './kept';
import { draw as drawMap, type MapStyle } from './map';
import { metres, NAMES } from './over';
import { slideOf } from './params';
import { TOOLS } from './tools';
import { choose, h, ICONS, list, LOOK_PICTURES, slide, tick, type Row } from './ui';

/** The commit a built page was built from. */
declare const __VERSION__: string | undefined;

const SIZES = [128, 256, 512, 1024, 2048, 4096, 8192, 16384], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const WEATHER_NAMES: Record<string, string> = { clear: 'Clear', fair: 'Fair', cloudy: 'Cloudy', overcast: 'Overcast', drizzle: 'Drizzle', rain: 'Rain', downpour: 'Downpour', storm: 'Thunderstorm', gale: 'Gale', hail: 'Hail', flurries: 'Snow flurries', snow: 'Snow', blizzard: 'Blizzard', mist: 'Mist', fog: 'Fog', haze: 'Haze', dust: 'Dust', sandstorm: 'Sandstorm', smog: 'Smog', ashfall: 'Falling ash', embers: 'Embers', spores: 'Spores' };
const said = (s: string): string => s[0].toUpperCase() + s.slice(1), dateOf = (day: number): string => {
  let d = Math.floor(((day % 365) + 365) % 365), m = 0;
  while (d >= LENGTHS[m]) d -= LENGTHS[m++];
  return `${d + 1} ${MONTHS[m]}`;
}, clockOf = (hour: number): string => `${String(Math.floor(hour) % 24).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
const digits = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '').replace(/\.0$/, ''));
/** What the pins of the map tell apart; where two would lie on one another the first in this order is kept. */
const PINS = { height: 'Heights', water: 'Water', open: 'Clearings and crossings' }, PIN_OF: Partial<Record<keyof typeof NAMES, keyof typeof PINS>> = { summit: 'height', fall: 'water', lake: 'water', pass: 'height', crossing: 'open', view: 'height', headland: 'height', clearing: 'open', cove: 'water', beach: 'water', ford: 'water', mouth: 'water', meeting: 'water', spring: 'water' };
const save = (data: string, name: string, type: string): void => {
  const url = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: url, download: name });
  document.body.append(a), a.click(), a.remove(), setTimeout(() => URL.revokeObjectURL(url), 60000);
};
const THUMBS = 'flexenv.seen.', thumbOf = (id: string): string | null => {
  try {
    return localStorage.getItem(THUMBS + id);
  } catch {
    return null;
  }
};

export class Panel {
  private fills: Partial<Record<'place' | 'making' | 'look' | 'moment' | 'mode' | 'tool' | 'works' | 'show', (() => void)[]>> = {};
  private toast = document.getElementById('toast')!;
  private quiet = 0;
  private app: App;
  constructor(app: App) {
    this.app = app;
    const ui = document.getElementById('ui')!;
    app.onChange = (what) => this.fills[what]?.forEach((f) => f());
    app.onSay = (text) => this.say(text);
    app.onSeen = () => this.picture();
    ui.append(this.panel(), this.bar(), this.reading(), this.strip());
    app.input.onKey = (code, e) => this.key(code, e);
    // (what lies behind a sheet that takes the whole screen need not be drawn over and over)
    for (const id of ['map', 'help']) document.getElementById(id)!.addEventListener('close', () => (app.rests = false));
    this.loader();
  }
  private on(what: keyof Panel['fills'] & string, f: () => void): void {
    (this.fills[what] ??= []).push(f);
  }
  say(text: string): void {
    (this.toast.textContent = text), this.toast.classList.add('on'), clearTimeout(this.quiet), (this.quiet = window.setTimeout(() => this.toast.classList.remove('on'), 4200));
  }
  /** What is there, or was asked for since. */
  private get asked(): Kept {
    return this.app.wanted ?? this.app.kept;
  }
  /** Asks for the place there is, with some of the request changed. `fresh`: it is other ground, and what was built stays behind. */
  private ask(change: Partial<Request>, fresh = false): void {
    const { quality, tide, gone, request } = this.asked, { works, ...rest } = request;
    this.app.soon({ quality, tide, go: this.app.mode, ...(fresh ? {} : { gone }), request: JSON.parse(JSON.stringify({ ...rest, ...(fresh ? {} : { works }), ...change })) as Request }, { stay: !fresh });
  }
  /** Asks for another kind of place: nothing said of the last one holds for it but its seed, its look and the hour. */
  private other(world: string | undefined, place: string | undefined): void {
    const { seed, look, state } = this.asked.request;
    void this.app.make({ quality: this.app.kept.quality, go: this.app.mode, request: JSON.parse(JSON.stringify({ place, world, seed, look, ...(state?.hour === undefined ? {} : { state: { hour: state.hour, day: state.day } }) })) as Request });
  }

  // ---- the panel
  private panel(): HTMLElement {
    const { app } = this, title = h('h1', {}), sub = h('p', { className: 'sub' }), leaves: [string, string, HTMLElement][] = [['place', 'Place', this.place()], ['look', 'Look', this.looks()], ['sky', 'Sky', this.sky()], ['build', 'Build', this.build()], ['show', 'Show', this.show()]];
    const tabs = leaves.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: `tab-${id}`, aria: { controls: `leaf-${id}`, selected: 'false' } }, label)), bodies = leaves.map(([id, , body]) => h('section', { id: `leaf-${id}`, role: 'tabpanel', aria: { labelledby: `tab-${id}` } }, body));
    const wrong = h('div', { className: 'wrong', role: 'alert' });
    const el = h('aside', { id: 'panel', aria: { label: 'The place and how it is shown' } });
    const open = (i: number, toggles = false): void => {
      // (on a small screen the leaf that is open is shut by its own name)
      const shut = toggles && tabs[i].ariaSelected === 'true' && !el.classList.contains('shut');
      el.classList.toggle('shut', shut), tabs.forEach((t, k) => ((t.ariaSelected = String(k === i)), (t.tabIndex = k === i ? 0 : -1))), bodies.forEach((b, k) => (b.hidden = k !== i));
      if (leaves[i][0] !== 'build') app.hold(null);
    };
    tabs.forEach((t, i) => t.addEventListener('click', () => open(i, matchMedia('(max-width: 640px)').matches)));
    const tablist = h('div', { role: 'tablist', className: 'tabs', aria: { label: 'What to set' } }, ...tabs);
    tablist.addEventListener('keydown', (e) => {
      const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, i = tabs.indexOf(document.activeElement as HTMLButtonElement);
      if (by && i >= 0) e.preventDefault(), open((i + by + tabs.length) % tabs.length), tabs[(i + by + tabs.length) % tabs.length].focus();
    });
    const hide = h('button', { type: 'button', className: 'icon hide', html: ICONS.hide, title: 'Hide the panel (H)', aria: { label: 'Hide the panel' }, onclick: () => this.hide() });
    el.append(h('header', {}, h('div', {}, title, sub), hide), wrong, tablist, ...bodies), open(0);
    if (matchMedia('(max-width: 640px)').matches) el.classList.add('shut');
    this.on('place', () => {
      const m = app.land?.model, p = PLACES.find((x) => x.id === m?.place), w = m?.world ? worldOf(m.world) : undefined, known = GALLERY.find((g) => this.isShown(g));
      (title.textContent = known?.title ?? p?.label ?? 'Flexenv'), (sub.textContent = m ? `${known ? `${p!.label}, ` : ''}${w ? `${w.label}, ` : ''}${metres(Math.max(...m.size))}, seed ${m.seed}` : 'Places made by rule');
      document.title = m ? `${title.textContent} · Flexenv` : 'Flexenv';
    });
    for (const when of ['place', 'making'] as const) this.on(when, () => {
      wrong.replaceChildren(...(app.wrong.length ? [h('strong', {}, 'That cannot be made'), h('ul', {}, ...app.wrong.map((x) => h('li', {}, x)))] : []));
    });
    return el;
  }
  hide(): void {
    const on = document.body.classList.toggle('bare');
    if (on) this.say('Press H to have the panel back.');
  }
  /** Whether what is there is one of the strip's, and at its time of the year: a glade in October is another one in May. */
  private isShown(g: Shown): boolean {
    const { place, world, seed } = this.app.kept.request, off = Math.abs((this.app.view?.state.day ?? 0) - g.request.state!.day!) % 365;
    return g.request.place === place && g.request.world === world && g.request.seed === seed && Math.min(off, 365 - off) < 40;
  }
  private place(): HTMLElement {
    const { app } = this, params = h('div', { className: 'rows' }), says = h('p', { className: 'says' });
    const world = list('World', (v) => {
      const w = worldOf(v), { place } = this.asked.request;
      this.other(v || undefined, w && !w.places.some(([id]) => id === place) ? undefined : (place ?? app.land?.model.place));
    }, 'When, where and what kind of story: its weather, its rock, what grows and how people keep the land');
    const place = list('Kind of place', (v) => this.other(this.asked.request.world, v));
    const size = list('Size', (v) => this.ask({ size: Number(v) }, true)), seed = h('input', { type: 'number', id: 'seed', min: '0', max: '999999', step: '1', inputMode: 'numeric', onchange: () => this.ask({ seed: Math.abs(Math.round(Number(seed.value))) || 0 }, true) });
    const dice = h('button', { type: 'button', className: 'icon', html: ICONS.dice, title: 'Another of the same kind', aria: { label: 'Another seed, by chance' }, onclick: () => this.ask({ seed: Math.floor(Math.random() * 10000) }, true) });
    this.on('place', () => {
      const m = app.land?.model;
      if (!m) return;
      const p = PLACES.find((x) => x.id === m.place)!, w = m.world ? worldOf(m.world) : undefined, home = new Set(w?.places.map(([id]) => id)), of = (all: PlaceDef[]): [string, string][] => all.map((x) => [x.id, x.label]), long = Math.max(...m.size);
      world.fill([{ of: [['', 'None: the place as it is']] }, { of: WORLDS.map((x) => [x.id, x.label]) }], m.world ?? '');
      place.fill(w ? [{ label: `At home there`, of: of(PLACES.filter((x) => home.has(x.id))) }, { label: 'Elsewhere', of: of(PLACES.filter((x) => !home.has(x.id))) }] : [{ of: of(PLACES) }], m.place);
      size.fill([{ of: SIZES.filter((s) => s >= p.size.least && s <= p.size.most).map((s) => [String(s), metres(s) + (s === p.size.usual ? ', as usual' : '')]) }], String(long)), (seed.value = String(m.seed)), (says.textContent = w && !app.kept.request.place ? w.says : p.says);
      this.params(params, p);
    });
    return h('div', { className: 'rows' }, h('button', { type: 'button', className: 'wide', onclick: () => this.strip(true) }, 'Places worth going to'), world.el, place.el, says, h('div', { className: 'pair' }, h('div', { className: 'field' }, h('label', { htmlFor: 'seed' }, 'Seed'), h('div', { className: 'with' }, seed, dice)), size.el), params, this.climate());
  }
  /** What this kind of place can be told, each as the seed chose it until somebody says otherwise. */
  private params(into: HTMLElement, p: PlaceDef): void {
    const { app } = this, given = app.kept.request.params ?? {}, chose = app.report?.chose ?? {}, set = (name: string, v: number | string | boolean | undefined): void => {
      const { [name]: _, ...rest } = this.asked.request.params ?? {}, next = v === undefined ? rest : { ...rest, [name]: v };
      this.ask({ params: Object.keys(next).length ? next : undefined });
    };
    // (who moves a slider by the keys is not to be put off it when the place has come)
    const held = [...into.querySelectorAll('input, select')].indexOf(document.activeElement!);
    into.replaceChildren(...Object.entries(p.params).map(([name, d]) => {
      const label = said(name), pinned = given[name] !== undefined, free = h('button', { type: 'button', className: 'free', html: ICONS.free, title: 'As the seed has it', aria: { label: `${label}: as the seed has it` }, disabled: !pinned, onclick: () => set(name, undefined) });
      if (d.range) {
        const [from, to, by] = slideOf(d, name, p, app.land!.model.size), v = Number(chose[name]), row = slide({ label, from: Math.min(from, v), to: Math.max(to, v), by, says: (x) => digits(x) + (d.unit ? ` ${d.unit}` : ''), done: (x) => set(name, x), title: d.says, end: free });
        return row.set(v, pinned), row.el;
      }
      if (d.of) {
        const l = list(label, (v) => set(name, v || undefined), d.says);
        return l.fill([{ of: d.of.map((o) => [o, said(o)]) }], String(chose[name])), l.el;
      }
      return tick(label, chose[name] === true, (on) => set(name, on), d.says);
    }));
    if (held >= 0) into.querySelectorAll<HTMLElement>('input, select')[held]?.focus();
  }
  /** The weather over the years, which decides what grows. */
  private climate(): HTMLElement {
    const { app } = this, set = (k: 'warmth' | 'rain', v: number): void => this.ask({ climate: { ...this.asked.request.climate, [k]: v } });
    const warm = slide({ label: 'Warmth', from: -25, to: 32, by: 0.5, says: (v) => `${v.toFixed(1)} °C`, done: (v) => set('warmth', v), title: 'The mean of the year at the height of the sea' }), rain = slide({ label: 'Rain', from: 0, to: 1, by: 0.01, says: (v) => (v < 0.12 ? 'Desert' : v < 0.35 ? 'Dry' : v < 0.65 ? 'Fields and woods' : v < 0.85 ? 'Wet' : 'Rain forest'), done: (v) => set('rain', v) });
    this.on('place', () => {
      const c = app.land?.model.climate, own = app.kept.request.climate;
      if (c) warm.set(c.warmth, own?.warmth !== undefined), rain.set(c.rain, own?.rain !== undefined);
    });
    return h('details', {}, h('summary', {}, 'Climate'), h('div', { className: 'rows' }, warm.el, rain.el));
  }
  private looks(): HTMLElement {
    const { app } = this, says = h('p', { className: 'says' }), look = choose('Look', LOOKS.map((l, i) => ({ id: l.id, label: l.label, html: LOOK_PICTURES[l.id], title: `${l.says} (${i + 1})` })), (v) => app.look(v), 'looks'), quality = choose('Quality', QUALITIES.map((q) => ({ id: q.id, label: said(q.id) })), (v) => app.setQuality(v));
    const fill = (): void => (look.set(app.view?.look.id ?? null), quality.set(app.quality), void (says.textContent = app.view?.look.says ?? ''));
    this.on('look', fill), this.on('place', fill);
    return h('div', { className: 'rows' }, look.el, says, h('h2', {}, 'How much is asked of the machine'), quality.el, h('p', { className: 'says' }, 'How far and how finely. The look stays what it is.'));
  }
  private sky(): HTMLElement {
    const { app } = this, player = (what: 'hours' | 'days', label: string): HTMLButtonElement => h('button', { type: 'button', className: 'icon small', html: ICONS.play, title: label, aria: { label, pressed: 'false' }, onclick: () => app.play(app.plays === what ? 'no' : what) }), playHour = player('hours', 'Let the hours go by'), playDay = player('days', 'Let the days go by');
    const hour = slide({ label: 'Hour', from: 0, to: 23.99, by: 0.05, says: clockOf, live: (v) => app.moment({ hour: v }), end: playHour }), day = slide({ label: 'Day', from: 0, to: 364, by: 1, says: dateOf, live: (v) => app.moment({ day: v }), end: playDay }), tide = slide({ label: 'Tide', from: -3, to: 4, by: 0.1, says: (v) => (Math.abs(v) < 0.05 ? (app.land?.model.waters.sea ? 'Mean' : 'None') : `${v > 0 ? '+' : ''}${v.toFixed(1)} m`), live: (v) => app.moment({ tide: v }) });
    const weather = list('Weather', (v) => (v ? app.moment({ weather: v }) : app.wander(true)));
    let painted = '';
    const fill = (): void => {
      const v = app.view;
      if (!v) return;
      const { model } = v.land, s = v.state, sea = model.waters.sea;
      hour.set(s.hour), day.set(Math.floor(s.day % 365)), tide.set(app.kept.tide ?? 0), (tide.el.querySelector('label')!.textContent = sea ? 'Tide' : 'Flood'), (tide.el.hidden = !sea && !v.land.rivers.length);
      weather.fill([{ of: [['', 'As it comes'], ...Object.keys(WEATHERS).map((id): [string, string] => [id, WEATHER_NAMES[id] ?? said(id)])] }], app.wanders ? '' : (app.kept.request.state?.weather ?? model.state.weather));
      for (const [b, what] of [[playHour, 'hours'], [playDay, 'days']] as const) if (b.ariaPressed !== String(app.plays === what)) (b.ariaPressed = String(app.plays === what)), (b.innerHTML = app.plays === what ? ICONS.stop : ICONS.play);
      // the slider's track is the day it slides through, from one midnight to the next
      const key = `${model.seed}${model.place}${model.world}${Math.floor(s.day / 6)}`;
      if (key !== painted) (painted = key), hour.el.style.setProperty('--day', `linear-gradient(90deg, ${Array.from({ length: 25 }, (_, i) => {
        const l = daylight(model, stateOf(model, { day: s.day, hour: Math.min(23.99, i), weather: 'clear' })), c = l.horizon.map((x, k) => x * 0.65 + l.zenith[k] * 0.35).map((x) => Math.min(1, x * l.expose * 0.9)), e = (x: number): number => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));
        return `rgb(${c.map(e).join(' ')}) ${((i / 24) * 100).toFixed(1)}%`;
      }).join(', ')})`);
      document.documentElement.dataset.night = String(v.now.light.night);
    };
    this.on('moment', fill), this.on('place', fill);
    return h('div', { className: 'rows' }, hour.el, day.el, weather.el, tide.el, h('p', { className: 'says' }, 'The land is the same at every hour. Snow, ice, leaves and puddles come of the day and the weather.'));
  }
  private build(): HTMLElement {
    const { app } = this, says = h('p', { className: 'says' }), rows = h('div', { className: 'rows' }), tools = choose('Tool', TOOLS.map((t) => ({ id: t.id, label: t.label, title: t.says })), (id) => app.hold(app.tool?.id === id ? null : id), 'seg tools'), undo = h('button', { type: 'button', onclick: () => app.undo() }, 'Undo'), all = h('button', { type: 'button', onclick: () => app.clearAll() }, 'Clear all');
    let of = '';
    const fill = (): void => {
      const t = app.tool;
      tools.set(t?.id ?? null), (says.textContent = !t ? 'Choose a tool, then press on the land.' : t.id === 'road' && app.waits ? 'Now press where it goes to.' : t.says), document.body.classList.toggle('builds', !!t);
      if ((t?.id ?? '') !== of) {
        of = t?.id ?? '';
        rows.replaceChildren(...(t?.choices ?? []).map((c) => {
          const l = list(c.label, (v) => (app.words[t!.id][c.id] = v));
          return l.fill([{ of: c.of }], app.words[t!.id][c.id]), l.el;
        }), ...(t?.sliders ?? []).map((s): HTMLElement => {
          const r: Row = slide({ label: s.label, from: s.from, to: s.to, by: s.by, says: (v) => `${v.toFixed(s.by < 1 ? 1 : 0)} ${s.unit}`, live: (v) => (app.values[t!.id][s.id] = v) });
          return r.set(app.values[t!.id][s.id]), r.el;
        }));
      }
      (undo.disabled = !app.canUndo), (all.disabled = !app.works.length && !app.kept.gone?.length);
    };
    this.on('tool', fill), this.on('works', fill), this.on('place', fill), fill();
    return h('div', { className: 'rows' }, tools.el, says, rows, h('div', { className: 'pair' }, undo, all));
  }
  private show(): HTMLElement {
    const { app } = this, set = (k: keyof App['shows']) => (on: boolean): void => {
      app.overlay(k, on), document.body.classList.toggle(`no-${k}`, !on);
    };
    document.body.classList.add('no-stats');
    const files = h('div', { className: 'files' }, h('button', { type: 'button', title: 'What to write in a game to have this place', onclick: () => void this.copy() }, 'Copy the request'), h('button', { type: 'button', title: 'A few kilobytes: all that is needed to make the same place again', onclick: () => this.keepModel() }, 'Save the model'));
    return h('div', { className: 'rows' }, tick('Names of places', false, set('marks'), 'Summits, falls, fords, beaches, views: what the game data gives'), tick('What stops a body', false, set('solids'), 'Colliders and ledges round you, as a game is told of them'), tick('What is under the pointer', true, set('under')), tick('Frames and draws', false, set('stats')), h('h2', {}, 'Take it with you'), h('button', { type: 'button', className: 'wide', onclick: () => void this.share() }, 'Copy a link to what you see'), files);
  }
  /** The request as it would be written in a game. */
  private async copy(): Promise<void> {
    const code = `plan(${JSON.stringify(this.app.kept.request, null, 1).replace(/\n\s*/g, ' ').replace(/"([a-z]\w*)":/gi, '$1:').replace(/'/g, '\\u0027').replace(/"/g, "'")})`;
    try {
      // (a request has no word for what was felled: only the model knows of it)
      await navigator.clipboard.writeText(code), this.say(this.app.kept.gone?.length ? 'Copied, but what you felled will stand again: only the model and the link keep that.' : `Copied: ${code.length > 90 ? `${code.slice(0, 90)}…` : code}`);
    } catch {
      this.say(code);
    }
  }
  private keepModel(): void {
    const { model } = this.app.land!;
    save(JSON.stringify(model), `${[model.place, model.world, model.seed].filter((x) => x !== undefined).join('-')}.json`, 'application/json'), this.say('The model is saved: `shape(model)` makes this land of it.');
  }
  private async share(): Promise<void> {
    const url = location.href.split('#')[0] + this.app.address();
    history.replaceState(null, '', url);
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.share) await navigator.share({ title: document.title, url });
      else await navigator.clipboard.writeText(url), this.say('The link is copied. It holds the request, what you built and where you stand.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.say('The address of this page is the link: copy it from there.');
    }
  }

  // ---- the ways of going about
  private bar(): HTMLElement {
    const { app } = this, modes = choose<Mode>('How to go about', [{ id: 'walk', label: 'Walk', html: ICONS.walk, title: 'On foot (F to fly)' }, { id: 'fly', label: 'Fly', html: ICONS.fly, title: 'Through the air (F to walk)' }, { id: 'orbit', label: 'Orbit', html: ICONS.orbit, title: 'Round a point, as one turns a model (O)' }], (m) => app.go(m), 'seg modes');
    const button = (label: string, icon: string, title: string, does: () => void, cls = ''): HTMLButtonElement => h('button', { type: 'button', className: `icon ${cls}`, html: icon, title, aria: { label }, onclick: does });
    const hold = (label: string, icon: string, up: number): HTMLButtonElement => {
      const b = h('button', { type: 'button', className: 'icon thumb', html: icon, aria: { label } });
      b.addEventListener('pointerdown', (e) => (e.preventDefault(), app.input.hold(up), b.setPointerCapture(e.pointerId)));
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, () => app.input.hold(0));
      return b;
    };
    const fill = (): void => (modes.set(app.mode), void (document.body.dataset.mode = app.mode));
    this.on('mode', fill), this.on('place', fill);
    return h('div', { id: 'bar' }, modes.el, button('Map', ICONS.map, 'The map (M)', () => void this.map()), button('Places worth going to', ICONS.pictures, 'Places worth going to (G)', () => this.strip(true)), button('Keys', ICONS.help, 'What each key does (?)', () => this.help(), 'help'), h('div', { className: 'thumbs' }, hold('Up, or jump', ICONS.jump, 1), hold('Down, or dive', ICONS.dive, -1)));
  }
  private reading(): HTMLElement {
    const { app } = this, under = h('div', { id: 'under' }), stats = h('div', { id: 'stats' });
    let last = 0;
    this.on('show', () => {
      const u = app.under, v = app.view;
      if (performance.now() - last < 100 || !v) return;
      last = performance.now();
      under.replaceChildren(...(u ? [h('strong', {}, u.thing ? nameOfThing(u.thing) : u.of ? (u.of.startsWith('yours') ? 'What you built' : 'A field’s edge') : u.water ? `${said(u.water.kind)}, ${u.water.deep.toFixed(1)} m deep` : u.surface), h('span', {}, u.thing ? `${u.thing.id}, on ${u.surface.toLowerCase()}` : `${u.at[1].toFixed(1)} m over the sea, slope ${Math.round(u.slope)}°, grip ${u.grip.toFixed(1)}`), h('span', {}, `${u.at[0].toFixed(0)}, ${u.at[2].toFixed(0)} · ${metres(u.far)} away`)] : []));
      const s = v.stats, t = app.stats;
      if (app.shows.stats) stats.replaceChildren(...[`${Math.round(t.fps)} frames/s`, `${t.ms.toFixed(1)} ms of ours`, `${s.calls} draws`, `${(s.triangles / 1e6).toFixed(2)} M triangles`, `${s.waiting} waiting`].map((x) => h('span', {}, x)));
    });
    return h('div', { id: 'reading', aria: { hidden: 'true' } }, under, stats);
  }

  // ---- places worth going to
  private cards: HTMLElement | null = null;
  strip(): HTMLElement;
  strip(open: boolean): void;
  strip(open?: boolean): HTMLElement | void {
    if (open !== undefined) return this.cards!.hidden ? ((this.cards!.hidden = false), this.cards!.querySelector<HTMLElement>('.card')?.focus({ preventScroll: true })) : void (this.cards!.hidden = true);
    const row = h('div', { className: 'cards' }, ...GALLERY.map((g) => h('button', { type: 'button', className: 'card', onclick: () => ((this.cards!.hidden = true), this.visit(g)) }, h('span', { className: 'pic', id: `card-${g.id}`, html: this.face(g) }), h('strong', {}, g.title), h('small', {}, g.says))));
    this.cards = h('section', { id: 'strip', hidden: true, aria: { label: 'Places worth going to' } }, h('button', { type: 'button', className: 'icon shut', html: ICONS.shut, aria: { label: 'Shut' }, onclick: () => (this.cards!.hidden = true) }), row);
    // (a wheel goes up and down, and the strip from side to side)
    row.addEventListener('wheel', (e) => (Math.abs(e.deltaY) > Math.abs(e.deltaX) && ((row.scrollLeft += e.deltaY), e.preventDefault())), { passive: false });
    return this.cards;
  }
  private face(g: Shown): string {
    const t = thumbOf(g.id);
    return t ? `<img alt="" src="${t}">` : cardOf(g);
  }
  visit(g: Shown): void {
    const { id: _, title: __, says: ___, card: ____, ...kept } = structuredClone(g);
    void this.app.make({ go: 'walk', ...kept, quality: this.app.kept.quality });
  }
  /** What a place looked like when it was first seen whole is its card from then on. */
  private picture(): void {
    const g = GALLERY.find((x) => this.isShown(x));
    if (!g || g.request.look !== this.app.view!.look.id || thumbOf(g.id)) return;
    const from = this.app.renderer.domElement, c = h('canvas', { width: 240, height: 144 }), k = Math.max(240 / from.width, 144 / from.height), w = 240 / k, y = 144 / k;
    c.getContext('2d')!.drawImage(from, (from.width - w) / 2, (from.height - y) / 2, w, y, 0, 0, 240, 144);
    try {
      localStorage.setItem(THUMBS + g.id, c.toDataURL('image/jpeg', 0.8)), (document.getElementById(`card-${g.id}`)!.innerHTML = this.face(g));
    } catch {}
  }

  // ---- the map
  private style: MapStyle = 'paper';
  async map(): Promise<void> {
    const { app } = this, dialog = document.getElementById('map') as HTMLDialogElement, land = app.land;
    if (dialog.open) return dialog.close();
    if (!land) return;
    document.exitPointerLock?.();
    const sheet = h('div', { className: 'sheet', aria: { busy: 'true' } }, h('p', {}, 'Drawing the map…')), styles = choose<MapStyle>('How it is drawn', [{ id: 'paper', label: 'On paper' }, { id: 'air', label: 'From the air' }], (s) => ((this.style = s), void draw()), 'seg map-styles');
    dialog.replaceChildren(h('header', {}, h('h2', {}, 'Map'), styles.el, h('button', { type: 'button', className: 'icon', html: ICONS.shut, aria: { label: 'Shut the map' }, onclick: () => dialog.close() })), sheet), dialog.showModal(), (app.rests = true);
    const draw = async (): Promise<void> => {
      const { style } = this, [sx, sz] = land.model.size, at = (x: number, z: number): string => `left:${((x / sx + 0.5) * 100).toFixed(2)}%;top:${((z / sz + 0.5) * 100).toFixed(2)}%`, p = app.camera.position;
      styles.set(style), sheet.setAttribute('aria-busy', 'true');
      const canvas = h('canvas', { role: 'img', aria: { label: 'The place from above, north at the top' } });
      try {
        drawMap(canvas, land, style, await app.chart(style, 1100));
      } catch (e) {
        return void sheet.replaceChildren(h('p', {}, (e as Error).message));
      }
      if (style !== this.style || !dialog.open) return;
      const order = Object.keys(PIN_OF), near = Math.max(sx, sz) * 0.035, shown = (app.game?.marks ?? []).filter((k) => PIN_OF[k.kind]).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).filter((k, i, all) => !all.slice(0, i).some((o) => Math.hypot(o.at[0] - k.at[0], o.at[2] - k.at[2]) < near));
      const pins = shown.map((k) => h('button', { type: 'button', className: `pin ${PIN_OF[k.kind]}`, style: at(k.at[0], k.at[2]), title: NAMES[k.kind], aria: { label: `${NAMES[k.kind]}: go there` }, onclick: () => (dialog.close(), app.visit(k.at, k.facing)) }));
      // (one can fly out past the edge of the map, and stands on its rim then)
      const you = h('span', { className: 'you', style: `${at(Math.max(-sx / 2, Math.min(sx / 2, p.x)), Math.max(-sz / 2, Math.min(sz / 2, p.z)))};--way:${app.way}rad`, title: 'You' }), scale = [10, 20, 50, 100, 200, 500, 1000, 2000].find((m) => m / sx > 0.12) ?? 5000;
      canvas.addEventListener('click', (e) => {
        // (a dialog that is shut has no width)
        const to: [number, number] = [(e.offsetX / canvas.clientWidth - 0.5) * sx, (e.offsetY / canvas.clientHeight - 0.5) * sz];
        dialog.close(), app.visitPlan(to);
      });
      sheet.replaceChildren(h('div', { className: `paper ${style}`, style: `aspect-ratio:${sx}/${sz};--ratio:${sx / sz}` }, canvas, h('span', { className: 'scale', style: `width:${((scale / sx) * 100).toFixed(2)}%`, aria: { hidden: 'true' } }, metres(scale)), h('span', { className: 'north', aria: { hidden: 'true' } }, 'N'), ...pins, you), h('p', { className: 'key' }, ...(Object.keys(PINS) as (keyof typeof PINS)[]).filter((k) => shown.some((m) => PIN_OF[m.kind] === k)).map((k) => h('span', {}, h('i', { className: `pin ${k}` }), PINS[k])), h('span', {}, 'Press anywhere to go there'))), sheet.setAttribute('aria-busy', 'false');
    };
    await draw();
  }
  help(): void {
    const d = document.getElementById('help') as HTMLDialogElement;
    if (d.open) return d.close();
    const rows: [string, string][] = [['W A S D, arrows', 'Go'], ['Drag', 'Look round'], ['Click, on foot', 'Look round with the mouse alone; Esc or another click lets go of it'], ['Shift', 'Faster'], ['Space', 'Jump, get up onto what is before you, swim up'], ['E, Q', 'Up and down in the air; C dives'], ['Wheel', 'How fast to fly; how near, in orbit'], ['Right button', 'Slide the land, in orbit'], ['F, O', 'Walk or fly; orbit'], ['1 to 6', 'Looks'], ['T', 'Let the hours go by'], ['M, G', 'Map; places worth going to'], ['N', 'Names of places'], ['Z', 'Undo what was built'], ['H', 'Hide all this']];
    d.replaceChildren(h('header', {}, h('h2', {}, 'Going about'), h('button', { type: 'button', className: 'icon', html: ICONS.shut, aria: { label: 'Shut' }, onclick: () => d.close() })), h('dl', {}, ...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])), h('p', { className: 'says' }, 'On a touch screen: the left thumb walks, the right one looks round; two fingers bring the land nearer in orbit.'), h('p', { className: 'says' }, `Flexenv ${typeof __VERSION__ === 'undefined' ? '' : __VERSION__}. In the console, \`flexenv\` has the view, the land and the game data.`)), d.showModal(), (this.app.rests = true);
  }
  private key(code: string, e: KeyboardEvent): void {
    const { app } = this;
    if (code.startsWith('Digit') && LOOKS[Number(code.slice(5)) - 1]) return app.look(LOOKS[Number(code.slice(5)) - 1].id);
    if (e.key === '?') return this.help();
    const does: Record<string, () => void> = {
      KeyF: () => app.go(app.mode === 'walk' ? 'fly' : 'walk'), KeyO: () => app.go('orbit'), KeyT: () => app.play(app.plays === 'hours' ? 'no' : 'hours'), KeyM: () => void this.map(), KeyG: () => this.strip(true), KeyH: () => this.hide(), KeyZ: () => app.undo(),
      KeyN: () => document.querySelector<HTMLInputElement>('#leaf-show .tick input')!.click(), Escape: () => (this.cards!.hidden ? app.hold(null) : (this.cards!.hidden = true)),
    };
    does[code]?.();
  }
  /** The line that says how far a place is; and, before there is any, the page's face. */
  private loader(): void {
    const { app } = this, el = document.getElementById('making')!, what = el.querySelector('span')!, line = el.querySelector('i')!;
    for (const when of ['place', 'making'] as const) this.on(when, () => {
      const p = app.progress;
      el.classList.toggle('on', !!p), document.body.classList.toggle('first', !app.view && !app.wrong.length), document.body.setAttribute('aria-busy', String(!!p));
      if (p) (what.textContent = said(p.what)), (line.style.transform = `scaleX(${p.share.toFixed(3)})`);
    });
  }
}
