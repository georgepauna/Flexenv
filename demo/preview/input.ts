// Keys, mouse and fingers, made into what a body wants: which way to go, how far the eye has turned, where a click fell. It
// knows nothing of the land. Everything gathered since the last frame is taken with `take`.
export interface Wants {
  /** -1 to 1: ahead, to the right, up. */
  ahead: number;
  side: number;
  up: number;
  run: boolean;
  /** Pressed since last asked: to jump, or to climb. */
  jump: boolean;
  /** Pixels turned, and moved sideways (two fingers, or the right button); and how much nearer to come, as a power of two. */
  turn: [number, number];
  pan: [number, number];
  zoom: number;
}
export interface Clicked {
  x: number;
  y: number;
  touch: boolean;
}
const GOES: Record<string, [keyof Pick<Wants, 'ahead' | 'side' | 'up'>, number]> = {
  KeyW: ['ahead', 1], ArrowUp: ['ahead', 1], KeyS: ['ahead', -1], ArrowDown: ['ahead', -1], KeyD: ['side', 1], ArrowRight: ['side', 1], KeyA: ['side', -1], ArrowLeft: ['side', -1], KeyE: ['up', 1], Space: ['up', 1], KeyQ: ['up', -1], KeyC: ['up', -1],
};
/** Pixels a finger may slip and still have tapped; pixels from the middle of the stick to its edge. */
const SLIP = 7, STICK = 56;

export class Input {
  /** Whether a finger on the left of the view is a stick to walk by; else fingers turn and move the view. */
  stick = true;
  onClick: (c: Clicked) => void = () => {};
  onKey: (code: string, e: KeyboardEvent) => void = () => {};
  /** Where the pointer is, in pixels of the view; null when it is off it. */
  at: [number, number] | null = null;
  private down = new Set<string>();
  private fingers = new Map<number, { x: number; y: number; from: [number, number]; does: 'turn' | 'pan' | 'stick'; moved: boolean }>();
  private got = { turn: [0, 0] as [number, number], pan: [0, 0] as [number, number], zoom: 0, jump: false };
  private lean: [number, number] = [0, 0];
  private held = { up: 0, run: false };

  private view: HTMLElement;
  private knob: HTMLElement;
  constructor(view: HTMLElement, knob: HTMLElement) {
    (this.view = view), (this.knob = knob);
    addEventListener('keydown', (e) => {
      const to = e.target as HTMLElement, types = to.matches?.('input:not([type=range]):not([type=checkbox]):not([type=radio]), select, textarea'), steers = GOES[e.code];
      if (e.ctrlKey || e.metaKey || e.altKey || types || to.closest?.('dialog')) return;
      // (a slider or a row of choices that has the keyboard keeps its arrows, and a button its space bar)
      if ((e.code.startsWith('Arrow') && to.closest?.('input, [role=tablist], [role=radiogroup]')) || (e.code === 'Space' && to.closest?.('button, input, summary, a'))) return;
      if (steers) {
        if (e.code === 'Space' && !e.repeat) this.got.jump = true;
        this.down.add(e.code), e.preventDefault();
      } else if (e.code.startsWith('Shift')) this.down.add('Shift');
      if (!e.repeat) this.onKey(e.code, e);
    });
    addEventListener('keyup', (e) => void this.down.delete(e.code.startsWith('Shift') ? 'Shift' : e.code));
    addEventListener('blur', () => this.down.clear());
    view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('pointerdown', (e) => this.press(e));
    view.addEventListener('pointermove', (e) => this.move(e));
    for (const t of ['pointerup', 'pointercancel'] as const) view.addEventListener(t, (e) => this.lift(e, t === 'pointerup'));
    view.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && !this.fingers.size && (this.at = null));
    view.addEventListener('wheel', (e) => (e.preventDefault(), (this.got.zoom -= (e.deltaMode ? e.deltaY * 30 : e.deltaY) / (e.ctrlKey ? 60 : 400))), { passive: false });
  }
  get locked(): boolean {
    return document.pointerLockElement === this.view;
  }
  lock(): void {
    // (refused where the page is in a frame that forbids it, or just after one was left: a drag turns the eye all the same)
    try {
      void Promise.resolve(this.view.requestPointerLock() as unknown as Promise<void>).catch(() => {});
    } catch {}
  }
  /** Buttons on the screen that stand for keys. */
  hold(up: number, run?: boolean): void {
    if (up > 0 && this.held.up <= 0) this.got.jump = true;
    (this.held.up = up), run !== undefined && (this.held.run = run);
  }
  private press(e: PointerEvent): void {
    this.view.focus({ preventScroll: true });
    const { offsetX: x, offsetY: y } = e, touch = e.pointerType !== 'mouse', { clientWidth: w } = this.view;
    this.at = [x, y];
    try {
      this.view.setPointerCapture(e.pointerId);
    } catch {}
    const free = ![...this.fingers.values()].some((f) => f.does === 'stick'), does = touch ? (this.stick && x < w * 0.42 && free ? 'stick' : 'turn') : e.button === 0 && !e.shiftKey ? 'turn' : 'pan';
    this.fingers.set(e.pointerId, { x, y, from: [x, y], does, moved: false });
    if (does === 'stick') Object.assign(this.knob.style, { left: `${x}px`, top: `${y}px` });
  }
  private move(e: PointerEvent): void {
    const { offsetX: x, offsetY: y } = e, f = this.fingers.get(e.pointerId);
    this.at = [x, y];
    if (this.locked) return void ((this.got.turn[0] += e.movementX), (this.got.turn[1] += e.movementY));
    if (!f) return;
    const dx = x - f.x, dy = y - f.y;
    if (!f.moved && Math.hypot(x - f.from[0], y - f.from[1]) < SLIP) return;
    f.moved = true;
    if (f.does === 'stick') {
      const sx = x - f.from[0], sy = y - f.from[1], l = Math.hypot(sx, sy), k = Math.min(1, l / STICK) / (l || 1);
      this.lean = [sx * k, sy * k], this.knob.classList.add('on'), this.knob.style.setProperty('--x', `${this.lean[0] * STICK}px`), this.knob.style.setProperty('--y', `${this.lean[1] * STICK}px`);
    } else {
      const others = [...this.fingers.entries()].filter(([id, o]) => id !== e.pointerId && o.does !== 'stick');
      if (e.pointerType !== 'mouse' && others.length) {
        const o = others[0][1], was = Math.hypot(f.x - o.x, f.y - o.y), is = Math.hypot(x - o.x, y - o.y);
        o.moved = true;
        if (was > 1 && is > 1) this.got.zoom += Math.log2(is / was);
        (this.got.pan[0] += dx / 2), (this.got.pan[1] += dy / 2);
      } else {
        const to = f.does === 'pan' ? this.got.pan : this.got.turn;
        (to[0] += dx), (to[1] += dy);
      }
    }
    (f.x = x), (f.y = y);
  }
  private lift(e: PointerEvent, done: boolean): void {
    const f = this.fingers.get(e.pointerId);
    this.fingers.delete(e.pointerId);
    if (f?.does === 'stick') (this.lean = [0, 0]), this.knob.classList.remove('on');
    if (e.pointerType !== 'mouse') this.at = null;
    if (done && f && !f.moved && (e.pointerType !== 'mouse' || e.button === 0)) this.onClick({ x: e.offsetX, y: e.offsetY, touch: e.pointerType !== 'mouse' });
  }
  take(): Wants {
    const w: Wants = { ahead: -this.lean[1], side: this.lean[0], up: this.held.up, run: this.down.has('Shift') || this.held.run || Math.hypot(...this.lean) > 0.97, ...this.got };
    for (const k of this.down) if (GOES[k]) w[GOES[k][0]] += GOES[k][1];
    for (const k of ['ahead', 'side', 'up'] as const) w[k] = Math.max(-1, Math.min(1, w[k]));
    return (this.got = { turn: [0, 0], pan: [0, 0], zoom: 0, jump: false }), w;
  }
}
