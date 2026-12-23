// Small makers of the panel's parts, each with a name for whoever cannot see it.
type Child = Node | string | null | undefined | false;
type Props<T> = Partial<Omit<T, 'style' | 'children' | 'dataset'>> & { style?: string; aria?: Record<string, string>; role?: string; html?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag), { aria, style, role, html, ...rest } = props;
  Object.assign(el, rest), style && (el.style.cssText = style), role && el.setAttribute('role', role), html !== undefined && (el.innerHTML = html);
  for (const [k, v] of Object.entries(aria ?? {})) el.setAttribute(`aria-${k}`, v);
  el.append(...kids.filter((k): k is Node | string => !!k));
  return el;
}
export interface Row {
  el: HTMLElement;
  set(v: number, pinned?: boolean): void;
}
export interface SlideOptions {
  label: string;
  from: number;
  to: number;
  by: number;
  /** What a number reads as. */
  says: (v: number) => string;
  /** While it is dragged, and when it is let go. */
  live?: (v: number) => void;
  done?: (v: number) => void;
  title?: string;
  /** Something to press at its end: to play it, to let go of it. */
  end?: HTMLElement;
}
let numbers = 0;
/** A slider with its name and what it stands at. */
export function slide(o: SlideOptions): Row {
  const id = `slide${numbers++}`, out = h('output', { htmlFor: id as never }), range = h('input', { type: 'range', id, min: String(o.from), max: String(o.to), step: String(o.by), title: o.title ?? '' }), show = (): void => {
    const v = Number(range.value);
    (out.textContent = o.says(v)), range.setAttribute('aria-valuetext', o.says(v)), range.style.setProperty('--is', `${((v - o.from) / (o.to - o.from || 1)) * 100}%`);
  };
  let held = false;
  range.addEventListener('input', () => ((held = true), show(), o.live?.(Number(range.value))));
  range.addEventListener('change', () => ((held = false), show(), o.done?.(Number(range.value))));
  const el = h('div', { className: 'slide' }, h('div', {}, h('label', { htmlFor: id, title: o.title ?? '' }, o.label), out), h('div', {}, range, o.end ?? null));
  return { el, set(v, pinned) {
    // (never moved from under a finger)
    if (!held) (range.value = String(v)), show();
    if (pinned !== undefined) el.classList.toggle('pinned', pinned);
  } };
}
export interface Picked<T extends string> {
  el: HTMLElement;
  set(v: T | null): void;
}
/** One of a few, all in sight: arrows go from one to the next as in any group of choices. */
export function choose<T extends string>(label: string, of: readonly { id: T; label: string; html?: string; title?: string }[], pick: (v: T) => void, className = 'seg'): Picked<T> {
  const all = of.map((o) => h('button', { type: 'button', role: 'radio', aria: { checked: 'false' }, title: o.title ?? '', tabIndex: -1, onclick: () => pick(o.id) }, o.html ? h('span', { html: o.html, className: 'pic', aria: { hidden: 'true' } }) : null, h('span', {}, o.label)));
  const el = h('div', { className, role: 'radiogroup', aria: { label } }, ...all);
  el.addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0, at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (by && at >= 0) e.preventDefault(), all[(at + by + all.length) % all.length].focus(), all[(at + by + all.length) % all.length].click();
  });
  all[0].tabIndex = 0;
  return { el, set(v) {
    all.forEach((b, i) => ((b.ariaChecked = String(of[i].id === v)), (b.tabIndex = of[i].id === v || (v === null && !i) ? 0 : -1)));
  } };
}
export function list(label: string, pick: (v: string) => void, title = ''): { el: HTMLElement; select: HTMLSelectElement; fill(groups: { label?: string; of: [value: string, label: string][] }[], is: string): void } {
  const id = `slide${numbers++}`, select = h('select', { id, title, onchange: () => pick(select.value) });
  let was = '';
  return { el: h('div', { className: 'field' }, h('label', { htmlFor: id }, label), select), select, fill(groups, is) {
    const key = JSON.stringify(groups);
    // (made again only where it is another list, or an open one would shut)
    if (key !== was) (was = key), select.replaceChildren(...groups.flatMap((g) => {
      const of = g.of.map(([value, text]) => h('option', { value }, text));
      return g.label ? [Object.assign(h('optgroup', {}, ...of), { label: g.label })] : of;
    }));
    select.value = is;
  } };
}
export const tick = (label: string, is: boolean, set: (on: boolean) => void, title = ''): HTMLLabelElement => {
  const box = h('input', { type: 'checkbox', checked: is, onchange: () => set(box.checked) });
  return h('label', { className: 'tick', title }, box, h('span', {}, label));
};
const svg = (d: string, more = ''): string => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
export const ICONS = {
  dice: svg('M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', '<g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.4"/><circle cx="15.5" cy="8.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="8.5" cy="15.5" r="1.4"/><circle cx="15.5" cy="15.5" r="1.4"/></g>'),
  play: svg('M8 5l11 7-11 7z'), stop: svg('M8 5v14M16 5v14'), free: svg('M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5'), undo: svg('M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6'),
  walk: svg('M12 4.5v0M12 9v5l3 6M12 14l-3 6M8 12l4-3 4 3', '<circle cx="12" cy="4.6" r="1.8"/>'), fly: svg('M3 13l18-8-6 16-3.5-6.5z'), orbit: svg('M3 12c0-2.2 4-4 9-4s9 1.8 9 4-4 4-9 4', '<circle cx="12" cy="12" r="2.2"/><path d="M9 13l3 3-3 3"/>'),
  map: svg('M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'), pictures: svg('M4 5h16v14H4zM4 16l5-5 4 4 3-2 4 3', '<circle cx="15.5" cy="9" r="1.4"/>'), help: svg('M9 9.2A3 3 0 1 1 12.6 12c-.5.2-.6.7-.6 1.5M12 17v0'), share: svg('M12 15V4M8 7.5L12 4l4 3.5M6 11H5v9h14v-9h-1'), hide: svg('M6 9l6 6 6-6'), shut: svg('M6 6l12 12M18 6L6 18'), up: svg('M6 15l6-6 6 6'),
  jump: svg('M12 19V6M6.5 11L12 5.5 17.5 11'), dive: svg('M12 5v13M6.5 13l5.5 5.5L17.5 13'),
};
/** A tree on a hill as each look would have it. */
export const LOOK_PICTURES: Record<string, string> = {
  real: '<svg viewBox="0 0 48 32"><path d="M0 27q14-5 30-3t18-1v9H0z" fill="#66793f"/><path d="M23 26c.4-4 .3-7 .8-11l1.4 0c0 4 .4 7 .8 11z" fill="#5a4635"/><path d="M24 3c3-1 5 1 6 2 3 0 4 3 3 5 2 2 1 5-1 6-1 2-4 2-5 1-2 2-5 1-6 0-3 0-4-2-4-4-2-1-2-4 0-5 0-3 3-5 7-5z" fill="#47632f"/><path d="M22 5c2-1 5 0 5 2s-3 1-4 2-5 0-5-1 2-2 4-3zM29 9c2 0 3 2 2 3s-4 0-4-1 1-2 2-2z" fill="#6d8a45"/></svg>',
  natural: '<svg viewBox="0 0 48 32"><path d="M0 27q14-5 30-3t18-1v9H0z" fill="#7f9a4a"/><path d="M23 26l.7-10h1.600l.9 10z" fill="#6a4f38"/><path d="M24 3c4-1 8 2 8 5 3 2 2 7-1 8-3 2-10 2-13 0-3-1-3-6 0-8 0-3 2-5 6-5z" fill="#568038"/><path d="M22 5c3-1 6 0 6 2s-5 4-8 3-1-4 2-5z" fill="#7da552"/></svg>',
  painted: '<svg viewBox="0 0 48 32"><path d="M0 27q14-6 30-3t18-1v9H0z" fill="#8fae52"/><path d="M4 28q8-3 14-1M28 27q8-1 14-1" stroke="#b9cf74" stroke-width="2" fill="none"/><path d="M22.5 26l1-10h2.400l.8 10z" fill="#7a5a68"/><path d="M16 14q-3-8 6-11 8-2 10 4 4 5-1 9-8 4-15-2z" fill="#4e7a56"/><path d="M19 8q4-5 8-3M20 12q5-4 10-2" stroke="#a9c96a" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
  ink: '<svg viewBox="0 0 48 32"><path d="M0 27q14-5 30-3t18-1v9H0z" fill="#a9bd6c"/><path d="M0 27q14-5 30-3t18-1M22.6 25.500l1-9.500h2.200l1 9.5" stroke="#15130f" stroke-width="1.6" fill="none"/><path d="M24 3c4-1 8 2 8 5 3 2 2 7-1 8-3 2-10 2-13 0-3-1-3-6 0-8 0-3 2-5 6-5z" fill="#6f9a48" stroke="#15130f" stroke-width="1.8"/><path d="M27 15l4-6M24 15.500l6-9M21 16l3-5" stroke="#15130f" stroke-width=".9"/></svg>',
  toon: '<svg viewBox="0 0 48 32"><path d="M0 26q24-7 48 0v6H0z" fill="#8ed14b"/><path d="M21.5 27v-9h5v9z" fill="#a8683c"/><circle cx="24" cy="11" r="8.6" fill="#3fae49"/><path d="M17 8a8.6 8.6 0 0 1 14-2q-6-1-9 3t-5-1z" fill="#83dc5a"/></svg>',
  lowpoly: '<svg viewBox="0 0 48 32"><path d="M0 27l16-4 18 2 14-3v10H0z" fill="#8fbf5a"/><path d="M16 23l18 2-10 7H8z" fill="#a8d46e"/><path d="M22.5 26l1-8h2l1 8z" fill="#8a5a3c"/><path d="M24 2l8 7-2 8H18l-2-8z" fill="#4f9a55"/><path d="M24 2l-8 7 6 2z" fill="#86cf70"/><path d="M24 2l8 7-10 2zM22 11l-6-2 2 8z" fill="#68b560"/></svg>',
};
