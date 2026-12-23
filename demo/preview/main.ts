import { App } from './app';
import { GALLERY } from './gallery';
import { keptFrom } from './kept';
import { Panel } from './panel';

const el = (id: string): HTMLElement => document.getElementById(id)!;
function begin(): void {
  let app: App;
  try {
    app = new App(el('view') as HTMLCanvasElement, el('knob'), el('marks'));
  } catch {
    return void ((el('making').querySelector('span')!.textContent = 'This page draws with WebGL 2, and this browser has none to give.'), el('making').classList.add('on'));
  }
  const panel = new Panel(app), open = async (past: 'push' | 'replace' | 'none'): Promise<void> => {
    let why = '';
    try {
      const kept = keptFrom(location.hash);
      if (!kept) return panel.visit(GALLERY[0]);
      if ((await app.make(kept, { past })) || app.view) return;
      why = `That place cannot be made: ${app.wrong.join('; ')}.`;
    } catch (e) {
      why = `That address cannot be read: ${(e as Error).message}.`;
    }
    // (somebody's broken link: say so, and show something all the same)
    if (!app.view) panel.visit(GALLERY[0]);
    panel.say(why);
  };
  for (const t of ['popstate', 'hashchange'] as const) addEventListener(t, () => app.wrote(location.hash) || void open('none'));
  // For whoever opens the console: the view, the land and all the rest.
  (window as unknown as { flexenv: App }).flexenv = app;
  document.addEventListener('pointerlockchange', () => document.body.classList.toggle('locked', app.input.locked));
  void open('replace');
}
begin();
