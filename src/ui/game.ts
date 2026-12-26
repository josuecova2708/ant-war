import { World, CH, DT, PAINT_MAX, ST } from '../sim/world.ts';
import type { Command, GameEvent, WorldSetup } from '../sim/world.ts';
import { heightAt } from '../sim/map.ts';
import { known, visible } from '../sim/lore.ts';
import { clamp } from '../sim/math.ts';
import { COLONY_COLORS } from '../render/scene.ts';
import type { Scene } from '../render/scene.ts';
import { ROOM_NAMES } from '../render/nest.ts';
import type { NestView } from '../render/nest.ts';
import { hex } from '../render/gl.ts';
import { el, fmtTime, setText } from './dom.ts';
import { icon } from './icons.ts';
import { judge } from './levels.ts';
import type { Level } from './levels.ts';
import { Guide } from './tutorial.ts';
import { WarPanel } from './warpanel.ts';
import { AdaptPanel } from './adapt.ts';
import { WildPanel } from './wildpanel.ts';
import { TrailPanel } from './trails.ts';
import { HITOS } from '../sim/perks.ts';
import { sound } from '../audio/audio.ts';

export type Tool = 'mano' | 'comida' | 'ataque' | 'peligro' | 'explorar' | 'borrar' | 'habilidad';
const CHANNEL: Partial<Record<Tool, number>> = { comida: CH.FOOD, ataque: CH.ATTACK, peligro: CH.DANGER };
const TOOL_COLOR: Record<Tool, string> = { mano: '#f1ead8', comida: '#c8e04a', ataque: '#ff6a4c', peligro: '#b08aff', explorar: '#7fdcc4', borrar: '#f1ead8', habilidad: '#f0a93b' };

export interface GameHost {
  scene: Scene;
  nest: NestView;
  root: HTMLElement;
  onMenu(): void;
  onEnd(win: boolean): void;
  onEvents(ev: GameEvent[], g: Game): void;
}

export type Mode = 'rapida' | 'campana' | 'tutorial' | 'observar' | 'expedicion';
export interface GameOpts { mode: Mode; level?: number; chapter?: Level; world?: World }

/** Sesión de partida: avanza la simulación, dibuja, recibe entrada y mantiene el HUD. */
export class Game {
  w: World;
  host: GameHost;
  me: number;
  speed = 1;
  paused = false;
  tool: Tool = 'mano';
  ended = false;
  watch: boolean;
  hud: HTMLElement;
  view: 'fuera' | 'nido' = 'fuera';
  private roomTags: { e: HTMLElement; i: number }[] = [];
  private acc = 0;
  private sky: { rain: boolean; night: boolean; flood: boolean } | null = null;
  /** Los rastros se apagan un poco cuando no se está pintando, para dejar ver el terreno. */
  private phGlow = 0.6;
  private brush: { x: number; y: number } | null = null;
  private refs: Record<string, HTMLElement> = {};
  private tags: { e: HTMLElement; bar: HTMLElement | null; col: number; nest: number }[] = [];
  private mini!: HTMLCanvasElement;
  private miniBase: HTMLCanvasElement | null = null;
  private hudT = 0;
  private lastAlert: Record<string, number> = {};
  private queen: number[] = [];
  private keys = new Set<string>();
  private off: (() => void)[] = [];

  readonly opts: GameOpts;
  /** 0..1, cuánta pelea hay cerca de la colonia: mueve la música. */
  danger = 0;
  private guide: Guide | null = null;
  war: WarPanel | null = null;
  adapt: AdaptPanel | null = null;
  wild!: WildPanel;
  trails!: TrailPanel;
  /** Hay un dedo o el ratón trabajando sobre el mapa: no se interrumpe con cartas. */
  busy = false;
  private goals: { bar: HTMLElement; num: HTMLElement; e: HTMLElement; ok: boolean }[] = [];

  constructor(host: GameHost, setup: WorldSetup, opts: GameOpts = { mode: 'rapida' }) {
    this.host = host; this.opts = opts;
    this.w = opts.world ?? new World(setup);
    const h = this.w.colonies.findIndex((c) => c.human);
    this.watch = h < 0;
    this.me = Math.max(0, h);
    host.scene.setWorld(this.w);
    const cam = host.scene.cam, p = this.w.colonies[this.me].nests[0];
    host.scene.resize();
    cam.tx = p.x; cam.ty = p.y;
    cam.tz = this.watch ? 9 : window.innerWidth < 820 ? 13 : 19;
    if (this.watch) { cam.tx = 72; cam.ty = 72; }
    cam.min = Math.max(4, Math.min(cam.w / 160, cam.h / 135));
    cam.update(0); cam.jump();
    this.hud = el('div.hud');
    host.root.append(this.hud);
    this.buildHud();
    this.bind();
    // En el tutorial la rival no crece: siempre hay tiempo para volver a intentarlo.
    if (opts.mode === 'tutorial') for (const c of this.w.colonies) if (!c.human) { c.mix = c.mix.map(() => 0); c.brood.length = 0; }
    if (opts.mode === 'tutorial') this.guide = new Guide(this.hud, () => host.onMenu());
  }
  get cam() { return this.view === 'nido' ? this.host.nest.cam : this.host.scene.cam; }
  get c() { return this.w.colonies[this.me]; }

  destroy(): void { this.adapt?.close(); for (const f of this.off) f(); this.hud.remove(); }

  send(c: Command): void { this.w.commands.push(c); }

  // ---------- Bucle ----------
  frame(dt: number): void {
    const s = this.host.scene, w = this.w;
    this.phGlow += ((this.tool in CHANNEL || this.tool === 'borrar' ? 1 : 0.55) - this.phGlow) * Math.min(1, dt * 6);
    let sim = 0;
    if (!this.paused && !this.ended && !this.adapt?.open) {
      this.acc += Math.min(dt, 0.1) * this.speed;
      const t0 = performance.now();
      while (this.acc >= DT) {
        w.step(); this.acc -= DT; sim += DT;
        // En equipos lentos se prefiere bajar la velocidad de la partida antes que congelar la imagen.
        if (performance.now() - t0 > 14) { this.acc = Math.min(this.acc, DT); break; }
      }
      s.simDt = Math.min(dt, 0.1) * this.speed;
    } else s.simDt = 0;
    void sim;
    const cam = this.cam, k = (this.keys.has('shift') ? 1.8 : 1) * dt * 620 / cam.tz;
    if (this.keys.has('a') || this.keys.has('arrowleft')) cam.tx -= k;
    if (this.keys.has('d') || this.keys.has('arrowright')) cam.tx += k;
    if (this.keys.has('w') || this.keys.has('arrowup')) cam.ty -= k;
    if (this.keys.has('s') || this.keys.has('arrowdown')) cam.ty += k;
    if (w.events.length) {
      const ev = w.events.filter((e) => this.watch || e.col === this.me || e.k === 'thunder' || e.k === 'queen' || e.k === 'omen' || e.k === 'event' || (e.k === 'take' && e.h === this.me) || visible(w, this.c, e.x, e.y)); w.events.length = 0;
      s.consume(ev); this.alerts(ev); this.wild.events(ev); this.trails.events(ev); this.host.onEvents(ev, this);
    }
    this.draw(this.acc / DT, dt);
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.15; this.updateHud(); }
    this.updateTags(); this.war?.place(); this.wild.place(); this.trails.place();
    this.guide?.update(this, dt, () => sound.ui('aviso'));
    const ch = this.opts.chapter;
    if (ch && !this.ended) { const v = judge(ch, w, this.me); if (v !== 'sigue') { this.ended = true; this.host.onEnd(v === 'gana'); } } else if (!this.ended && ((w.over) || (!this.watch && !this.c.alive))) { this.ended = true; this.host.onEnd(!this.watch && w.winner === this.me); }
  }
  setView(v: 'fuera' | 'nido'): void {
    this.view = v;
    if (v === 'nido') { this.host.nest.open(this.w, this.me); this.setTool('mano'); }
    this.hud.classList.toggle('in-nest', v === 'nido');
    const b = this.refs.nestBtn, t = v === 'nido' ? 'Volver a la superficie' : 'Ver el nido por dentro';
    b.setAttribute('aria-pressed', String(v === 'nido')); b.title = t; b.setAttribute('aria-label', t); b.innerHTML = icon(v === 'nido' ? 'superficie' : 'nido');
    for (const q of [...this.tags, ...this.roomTags]) q.e.remove();
    this.tags = [];
    this.roomTags = v === 'nido' ? this.host.nest.rooms.map((r, i) => ({ e: this.hud.insertBefore(el('div.tag.room', {}, ROOM_NAMES[r.room]), this.hud.firstChild), i })) : [];
  }
  protected draw(alpha: number, dt: number): void {
    if (this.view === 'nido') { this.host.nest.render(this.w, dt); return; }
    const b = this.brush, r = this.tool === 'peligro' ? 2.6 : this.tool === 'borrar' ? 3.2 : this.tool === 'habilidad' || this.tool === 'explorar' ? 3 : 1.7;
    this.host.scene.render(this.w, this.paused || this.ended ? 1 : alpha, dt, {
      colony: this.me, watch: this.watch, pheromones: this.phGlow, fog: true,
      brush: b && this.tool !== 'mano' ? { x: b.x, y: b.y, r, c: hex(TOOL_COLOR[this.tool]) } : null,
    });
  }

  // ---------- Entrada ----------
  private bind(): void {
    const cv = this.host.scene.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let mode: 'pan' | 'paint' | 'pinch' | '' = '', last = { x: 0, y: 0 }, wl = { x: 0, y: 0 }, dist = 0, moved = 0;
    const at = (x: number, y: number): [number, number] => this.cam.toWorld(x, y, (a, b) => (this.view === 'nido' ? 0 : heightAt(this.w.map, a, b)));
    const on = <T extends Event>(t: EventTarget, k: string, f: (e: T) => void, o?: AddEventListenerOptions): void => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    on<PointerEvent>(cv, 'pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.busy = true;
      moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; mode = 'pinch'; dist = Math.hypot(a.x - b.x, a.y - b.y); last = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
      last = { x: e.clientX, y: e.clientY };
      const [x, y] = at(e.clientX, e.clientY);
      this.brush = { x, y };
      if (this.tool === 'mano' || this.watch || e.button > 0) mode = 'pan';
      else if (this.tool === 'habilidad') { mode = ''; this.useAbility(x, y); } else if (this.tool === 'explorar') { mode = ''; this.sendScouts(x, y); } else { mode = 'paint'; wl = { x, y }; if (this.tool !== 'ataque') this.stroke(x, y, x, y); }
    });
    on<PointerEvent>(cv, 'pointermove', (e) => {
      const p = pts.get(e.pointerId), cam = this.cam;
      const [x, y] = at(e.clientX, e.clientY);
      if (e.pointerType === 'mouse' || p) this.brush = { x, y };
      if (!p) return;
      moved += Math.hypot(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
      if (mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        cam.zoomAt(d / Math.max(1, dist), c.x, c.y); dist = d;
        cam.tx -= (c.x - last.x) / cam.tz; cam.ty -= (c.y - last.y) / cam.tz / Math.cos(cam.tilt); last = c;
        cam.update(0); cam.jump();
      } else if (mode === 'pan') {
        cam.tx -= (e.clientX - last.x) / cam.tz; cam.ty -= (e.clientY - last.y) / cam.tz / Math.cos(cam.tilt);
        last = { x: e.clientX, y: e.clientY };
        cam.update(0); cam.x = cam.tx; cam.y = cam.ty;
      } else if (mode === 'paint' && Math.hypot(x - wl.x, y - wl.y) > 0.8 && (this.tool !== 'ataque' || moved > 9)) { this.stroke(wl.x, wl.y, x, y); wl = { x, y }; }
    });
    const up = (e: PointerEvent): void => {
      if (mode === 'pan' && moved < 6 && pts.size === 1 && e.type === 'pointerup') this.tap(...at(e.clientX, e.clientY));
      if (mode === 'paint' && this.tool === 'ataque' && moved <= 9 && pts.size === 1 && e.type === 'pointerup') this.war?.tap(...at(e.clientX, e.clientY));
      pts.delete(e.pointerId); this.busy = pts.size > 0;
      mode = pts.size ? mode === 'pinch' ? '' : mode : '';
      if (e.pointerType !== 'mouse') this.brush = null;
    };
    on<PointerEvent>(cv, 'pointerup', up); on<PointerEvent>(cv, 'pointercancel', up);
    on<PointerEvent>(cv, 'pointerleave', () => { if (!pts.size) this.brush = null; });
    on<WheelEvent>(cv, 'wheel', (e) => { e.preventDefault(); this.cam.zoomAt(Math.exp(-clamp(e.deltaY, -240, 240) * 0.0016), e.clientX, e.clientY); }, { passive: false });
    on<Event>(cv, 'contextmenu', (e) => e.preventDefault());
    on<KeyboardEvent>(window, 'keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || document.querySelector('.modal')) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === ' ') { e.preventDefault(); if (!e.repeat) this.setPause(!this.paused); }
      const tools: Tool[] = ['mano', 'comida', 'ataque', 'peligro', 'explorar', 'borrar'];
      if (!this.watch && k >= '1' && k <= '6') this.setTool(tools[+k - 1]);
      if (!this.watch && k === 'q') this.pressAbility();
      if (!this.watch && k === 'e') this.war?.launch();
      if (!this.watch && k === 'r') this.war?.retreat();
      if (k === '+') this.setSpeed(this.speed === 1 ? 2 : 4);
      if (k === '-') this.setSpeed(this.speed === 4 ? 2 : 1);
      if (k === 'n') this.setView(this.view === 'nido' ? 'fuera' : 'nido');
      if (k === 'escape') this.host.onMenu();
    });
    on<KeyboardEvent>(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    on<Event>(window, 'blur', () => this.keys.clear());
  }
  private sendScouts(x: number, y: number): void {
    if (!this.w.pass(x, y) || this.c.home[this.w.cell(x, y)] >= 1e9) { this.toast('Ahí no pueden llegar', 'bad'); return; }
    this.send({ t: 'scout', col: this.me, x, y }); sound.ui('aviso');
    this.toastOnce('explora', 'Unas pocas saldrán hacia allí y buscarán por su cuenta', '', 90);
  }
  private stroke(x0: number, y0: number, x1: number, y1: number): void {
    if (this.tool === 'borrar') { this.send({ t: 'erase', col: this.me, x: x1, y: y1 }); return; }
    const ch = CHANNEL[this.tool];
    if (ch === undefined) return;
    sound.ui('pinta'); this.trails.painted();
    if (this.c.paint < 1) this.toastOnce('paint', 'Reserva de feromona agotada: se recarga sola', '', 3);
    this.send({ t: 'paint', col: this.me, ch, x0, y0, x1, y1 });
  }
  /** Toque simple con la mano: acerca la vista a un nido propio o informa de lo que hay debajo. */
  private tap(x: number, y: number): void {
    const w = this.w;
    if (this.view === 'nido') return;
    if (this.wild.info(x, y)) return;
    if (!known(w, this.c, x, y)) { this.toast('Nadie ha llegado hasta ahí. Usa Explorar.'); return; }
    for (const s of w.sources) if (s.max > 0 && Math.hypot(s.x - x, s.y - y) < 2.2) {
      const n = { fruta: 'Fruta caída', nectar: 'Néctar', follaje: 'Follaje', carne: 'Presa abatida' }[s.kind], d = this.c.sp.diet[s.kind];
      this.toast(`${n}: quedan ${Math.ceil(s.amount)}. ${d === 0 ? 'Tu especie no la aprovecha.' : `Rinde x${d} a tu colonia.`}`);
      return;
    }
    for (const p of w.prey) if (Math.hypot(p.x - x, p.y - y) < 2.4 && visible(w, this.c, p.x, p.y)) { this.toast({ oruga: 'Oruga: lenta y sin defensas', escarabajo: 'Escarabajo: blindado, muerde', saltamontes: 'Saltamontes: huye a saltos', arana: 'Araña: caza hormigas, evítala o ataca en grupo' }[p.kind]); return; }
    if (!this.watch) this.trails.info(x, y);
  }
  setTool(t: Tool): void {
    this.tool = t;
    for (const b of this.hud.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
    const hint = this.refs.hint;
    if (hint) { hint.hidden = t !== 'habilidad' && t !== 'ataque' && t !== 'explorar'; setText(hint, t === 'explorar' ? 'Toca un lugar y unas pocas irán a ver qué hay.' : t === 'ataque' ? 'Toca el suelo para reunir a las guerreras. Arrastra para pintar un rastro.' : this.c.sp.ability.help); }
  }
  pressAbility(): void {
    const a = this.c.sp.ability;
    if (a.target) { this.setTool(this.tool === 'habilidad' ? 'mano' : 'habilidad'); return; }
    this.useAbility(this.c.nests[0].x, this.c.nests[0].y);
  }
  private useAbility(x: number, y: number): void {
    const why = this.w.abilityBlock(this.c, x, y);
    if (why) { this.toast(why, 'bad'); return; }
    this.send({ t: 'ability', col: this.me, x, y });
    const k = this.c.sp.ability.key;
    if (this.paused) this.toast('Se ejecutará al reanudar');
    else if (k === 'jardin') this.toast('Jardín nuevo: cabe más hongo', 'good');
    else if (k === 'ponzona') this.toast('Ponzoña lista: 15 s de aguijones', 'good');
    if (this.c.sp.ability.target) this.setTool('mano');
  }
  /** En el tutorial las primeras cartas esperan a su paso. */
  mayChoose(): boolean {
    if (!this.guide || this.c.perks.length) return true;
    if (this.guide.key() !== 'elegir') return false;
    this.c.xp = Math.max(this.c.xp, HITOS[0]);
    return true;
  }
  setSpeed(s: number): void { this.speed = s; this.setPause(false); }
  setPause(p: boolean): void {
    this.paused = p;
    for (const b of this.hud.querySelectorAll<HTMLElement>('[data-speed]')) b.setAttribute('aria-pressed', String(p ? b.dataset.speed === '0' : +b.dataset.speed! === this.speed));
  }

  // ---------- HUD ----------
  toast(t: string, k = '', secs = 3.2): void {
    if (k === 'bad') sound.ui('mal');
    const box = this.refs.toasts, e = el(`div.panel.toast${k ? `.${k}` : ''}` as 'div', { role: 'status' }, t);
    for (const o of [...box.children]) if (o.textContent === t) o.remove();
    box.append(e);
    while (box.children.length > 3) box.firstChild!.remove();
    setTimeout(() => e.remove(), secs * 1000);
  }
  toastOnce(key: string, t: string, k: string, every: number): void {
    const n = performance.now() / 1000;
    if (n - (this.lastAlert[key] ?? -99) < every) return;
    this.lastAlert[key] = n; this.toast(t, k);
  }
  private alerts(ev: GameEvent[]): void {
    const w0 = this.w, names = this.w.colonies.map((c, i) => (i === this.me && !this.watch ? 'tu colonia' : c.sp.name));
    for (const e of ev) {
      if (e.k === 'found' && e.col === this.me && !this.watch) { const o = w0.colonies.find((q) => q.id !== this.me && Math.hypot(q.nests[0].x - e.x, q.nests[0].y - e.y) < 2); this.toast(`Encontraron el nido de ${o?.sp.name ?? 'una rival'}`, 'good', 4); sound.ui('aviso'); }
      if (e.k === 'invade') { if (e.col === this.me && !this.watch) this.toastOnce('inv', '¡Invaden tu nido!', 'bad', 12); else this.toastOnce(`inv${e.col}`, `Asalto al nido de ${names[e.col]}`, 'good', 20); }
      if (e.col === this.me && !this.watch) {
        if (e.k === 'warn') sound.ui('mal');
        if (e.k === 'pincer') this.toast('Entran por dos lados: defensoras divididas', 'good');
        if (e.k === 'heir') this.toast('Otra reina ocupa el lugar de la caída. No quedan más.', 'bad', 6);
        if (e.k === 'launch') this.toast('Sale la columna', 'good');
        if (e.k === 'retreat') this.toast('Retirada: vuelven a la marca');
      }
      if (e.k === 'queen') this.toast(e.col === this.me && !this.watch ? 'Tu reina ha muerto' : `Cayó la reina de ${names[e.col]}`, e.col === this.me ? 'bad' : 'good', 5);
      if (e.k === 'nest' && e.col === this.me && !this.watch) this.toast(e.h ? 'Perdiste un nido de hojas' : this.c.species === 'eciton' ? 'El vivac está asentado' : 'Nido de hojas terminado', e.h ? 'bad' : 'good');
    }
  }
  /** Avisa de los cambios de cielo y de lo que significan para la especie que se juega. */
  private climate(): void {
    const w = this.w, c = this.c, sky = this.sky, sp = c.sp;
    const rain = w.rain > 0.3, night = w.night > 0.5, flood = w.water > w.map.baseWater + 0.25;
    if (sky && !this.watch) {
      if (rain && !sky.rain) this.toastOnce('lluvia', c.species === 'atta' ? 'Llueve: los rastros se borran antes y se cortan menos hojas' : 'Llueve: los rastros se borran antes', '', 60);
      if (flood && !sky.flood) this.toastOnce('crecida', c.species === 'solenopsis' ? 'Crecida: el agua sube, pero tus obreras flotan' : 'Crecida: aleja a las tuyas de la orilla', c.species === 'solenopsis' ? '' : 'bad', 60);
      if (night !== sky.night) this.toastOnce('hora', night ? (sp.night > 1 ? 'Anochece: tus obreras se activan' : sp.night < 0.8 ? 'Anochece: tus obreras avanzan muy despacio' : 'Anochece') : sp.night < 0.8 ? 'Amanece: tus obreras recuperan el paso' : 'Amanece', '', 20);
    }
    this.sky = { rain, night, flood };
    if (!this.watch && c.alive && c.food <= 0.5 && this.w.time > 30) this.toastOnce('hambre', 'Sin comida: las larvas dejan de crecer', 'bad', 45);
  }

  private buildHud(): void {
    const c = this.c, r = this.refs, w = this.w, H = this.hud;
    H.style.setProperty('--col', COLONY_COLORS[this.me]);
    const sq = (name: string, label: string, f: () => void, cls = ''): HTMLButtonElement => el(`button.panel.sq${cls}` as 'button', { onclick: f, 'aria-label': label, title: label, html: icon(name) });
    const sp = (v: number, html: string, label: string): HTMLButtonElement => el('button', { 'data-speed': v, 'aria-label': label, title: label, 'aria-pressed': v === 1, html, onclick: () => (v === 0 ? this.setPause(!this.paused) : this.setSpeed(v)) });
    r.toasts = el('div.toasts');
    H.append(
      el('div.panel.sky', {}, (r.clock = el('div.row', { style: 'min-height:0' })), (r.rivals = el('div.rivals'))),
      el('div.top', {},
        ...(this.watch ? [] : [sq('hormiga', 'Castas', () => r.castes.classList.toggle('open'), '.only-m')]),
        el('div.panel.speed', { role: 'group', 'aria-label': 'Velocidad' }, sp(0, icon('pausa', 18), 'Pausa'), sp(1, 'x1', 'Velocidad normal'), sp(2, 'x2', 'Velocidad doble'), sp(4, 'x4', 'Velocidad cuádruple')),
        (r.nestBtn = sq('nido', 'Ver el nido por dentro', () => this.setView(this.view === 'nido' ? 'fuera' : 'nido'))),
        sq('menu', 'Menú', () => this.host.onMenu())),
      r.toasts,
    );
    this.mini = el('canvas', { width: 158, height: 158, 'aria-label': 'Minimapa' });
    const go = (e: PointerEvent): void => { if (!e.buttons) return; if (this.view === 'nido') this.setView('fuera'); const b = this.mini.getBoundingClientRect(), n = w.map.n, cam = this.host.scene.cam; cam.tx = ((e.clientX - b.left) / b.width) * n; cam.ty = ((e.clientY - b.top) / b.height) * n; };
    this.mini.addEventListener('pointerdown', go); this.mini.addEventListener('pointermove', go);
    H.append(el('div.panel.mini', {}, this.mini));

    if (this.watch) r.board = H.appendChild(el('div.panel.colony.board', {}));
    else {
      const row = (ic: string, label: string, key: string): HTMLElement => el('div.row', { title: label }, el('span', { html: icon(ic, 19), style: 'color:inherit' }), (r[key] = el('b')), el('span', {}, (r[`${key}L`] = el('span', {}, label))), (r[`${key}E`] = el('span.end')));
      const bar = (key: string, col: string): HTMLElement => el('div.bar', { style: `--c:${col}` }, (r[key] = el('i')));
      H.append(el('section.panel.colony', { 'aria-label': 'Tu colonia' },
        el('header', {}, el('h2', {}, c.sp.name), el('em', {}, c.sp.latin)),
        row('hormiga', 'hormigas', 'pop'), row('comida', 'comida', 'food'), bar('foodBar', 'var(--food)'),
        ...(c.species === 'atta' ? [row('hongo', 'hongo', 'fungus'), bar('fungusBar', '#ece4cf')] : []),
        row('larva', 'crías', 'brood'), row('reina', 'reina', 'queen'), bar('queenBar', 'var(--amber)'), (this.adapt = new AdaptPanel(this)).row()));
      r.castes = el('section.panel.castes', { 'aria-label': 'Castas' }, el('h3', {}, 'Qué criar', (r.mixNote = el('span'))));
      c.sp.castes.forEach((k, i) => {
        const cv = el('canvas', { width: 138, height: 114 });
        this.host.scene.portrait(cv, c.species, i, { fill: 0.86, tilt: 0.8, tint: this.me });
        const out = el('output', {}, String(c.mix[i])), set = (d: number): void => { const m = c.mix.slice(); m[i] = clamp(m[i] + d, 0, 10); c.mix = m; out.textContent = String(m[i]); this.send({ t: 'mix', col: this.me, mix: m }); this.updateHud(); };
        r.castes.append(el('div.caste', {}, cv, el('div', {}, el('b', {}, k.plural), (r[`caste${i}`] = el('small'))),
          el('div.step', {}, el('button', { 'aria-label': `Menos ${k.plural}`, onclick: () => set(-1), html: icon('menos', 16) }), out, el('button', { 'aria-label': `Más ${k.plural}`, onclick: () => set(1), html: icon('mas', 16) }))));
      });
      H.append(r.castes);
      const tool = (t: Tool, name: string, label: string, n: number): HTMLElement => el('button.tool', { 'data-tool': t, 'aria-pressed': t === 'mano', style: `--k:${TOOL_COLOR[t]}`, onclick: () => this.setTool(t), title: `${label} (${n})`, html: `${icon(name)}<span>${label}</span><kbd>${n}</kbd>` });
      const a = c.sp.ability;
      H.append(el('div.panel.tools', { role: 'toolbar', 'aria-label': 'Herramientas' },
        el('div.reserve', { title: 'Reserva de feromona' }, el('div.bar', { style: '--c:var(--ink)' }, (r.paint = el('i')))),
        tool('mano', 'mano', 'Mover', 1), tool('comida', 'comida', 'Comida', 2), tool('ataque', 'ataque', 'Ataque', 3), tool('peligro', 'peligro', 'Peligro', 4), tool('explorar', 'explorar', 'Explorar', 5), tool('borrar', 'borrar', 'Borrar', 6),
        (r.ability = el('button.tool.ability', { 'data-tool': a.target ? 'habilidad' : '', 'aria-pressed': false, title: `${a.help} (Q)`, onclick: () => this.pressAbility(), html: `${icon(a.key)}<span>${a.name}</span><small></small><div class="cd"></div>` }))));
      r.hint = H.appendChild(el('div.panel.hint', { hidden: true }));
      this.war = new WarPanel(this);
    }
    this.wild = new WildPanel(this); this.trails = new TrailPanel(this);
    if (this.opts.chapter) this.buildGoals(this.opts.chapter);
    r.nestBtn.dataset.nest = '';
    this.updateHud();
  }

  /** Panel de objetivos del capítulo: texto, avance y tiempo límite. */
  private buildGoals(l: Level): void {
    const box = el('section.panel.goals', { 'aria-label': 'Objetivos' }, el('header', {}, el('h2', {}, l.name), (this.refs.limit = el('b'))));
    this.goals = l.goals.map((g) => {
      const num = el('b'), bar = el('i'), e = el('div.goal', {}, el('div.row', {}, el('span', {}, g.text), el('span.end', {}, num)), el('div.bar', {}, bar));
      box.append(e); return { bar, num, e, ok: false };
    });
    box.append(el('p', {}, l.tip));
    box.addEventListener('click', () => box.classList.toggle('open'));
    this.hud.append(box);
  }
  private updateGoals(l: Level): void {
    l.goals.forEach((g, i) => {
      const v = Math.min(g.need, g.get(this.w, this.me)), r = this.goals[i], t = g.unit === 'tiempo';
      setText(r.num, t ? `${fmtTime(v)} / ${fmtTime(g.need)}` : `${v} / ${g.need}`); r.bar.style.transform = `scaleX(${v / g.need})`;
      const ok = v >= g.need; r.e.classList.toggle('ok', ok); if (ok && !r.ok) sound.ui('aviso'); r.ok = ok;
    });
    if (l.limit) { const left = Math.max(0, l.limit - this.w.time); setText(this.refs.limit, fmtTime(left)); this.refs.limit.classList.toggle('low', left < 60); this.refs.limit.title = 'Tiempo restante'; }
  }

  private updateHud(): void {
    this.climate(); this.war?.refresh(); this.adapt?.refresh(); this.wild.refresh();
    if (this.opts.chapter) this.updateGoals(this.opts.chapter);
    let hot = 0;
    for (let i = 0; i < this.w.hi; i++) if (this.w.alive[i] && this.w.st[i] === ST.FIGHT && this.w.tk[i] === 1 && (this.watch || this.w.col[i] === this.me)) hot++;
    this.danger += (Math.min(1, this.c.invaders > 0 ? 1 : hot / 14) - this.danger) * 0.12;
    const w = this.w, r = this.refs, h = w.hour, c = this.c;
    const hh = Math.floor(h * 24), ic = w.rain > 0.3 ? 'lluvia' : w.night > 0.5 ? 'luna' : 'sol';
    if (r.clock.dataset.k !== `${ic}${hh}`) { r.clock.dataset.k = `${ic}${hh}`; r.clock.innerHTML = `${icon(ic, 20)}<b>${String(hh).padStart(2, '0')}:00</b>`; }
    r.clock.title = `Tiempo de partida ${fmtTime(w.time)}`;
    const others = w.colonies.filter((_, i) => this.watch || i !== this.me);
    if (r.rivals.children.length !== others.length) r.rivals.replaceChildren(...others.map((o) => el('div.rival', { style: `--c:${COLONY_COLORS[o.id]}`, title: `${o.sp.name}: hormigas` }, el('i'), el('b'))));
    others.forEach((o, i) => { const e = r.rivals.children[i]; e.classList.toggle('dead', !o.alive); 
      // Solo lo que se ha visto: el recuento envejece hasta que alguien vuelve a mirar.
      const k = c.intel[o.id], old = w.time - k.t, blind = !this.watch && !w.open;
      setText(e.querySelector('b')!, !o.alive ? '0' : !blind ? String(w.popOf(o)) : k.t < 0 ? '?' : old < 2 ? String(k.pop) : `~${k.pop}`);
      (e as HTMLElement).title = !blind ? `${o.sp.name}: hormigas` : k.t < 0 ? 'Rival sin localizar' : `${o.sp.name}: ${k.pop} vistas hace ${fmtTime(Math.max(0, old))}${k.nest ? '' : ', nido sin localizar'}`;
      e.classList.toggle('old', blind && (k.t < 0 || old > 30)); });
    this.drawMini();
    if (this.watch) {
      const rows = w.colonies.map((o) => `<div style="--c:${COLONY_COLORS[o.id]};margin-bottom:8px;opacity:${o.alive ? 1 : 0.45}"><div class="row"><i style="width:12px;height:12px;border-radius:6px 1px 6px 1px;background:var(--c)"></i><b>${o.sp.name}</b><span class="end">${o.alive ? `${w.popOf(o)} hormigas` : 'caída'}</span></div><div class="row"><span>Comida ${Math.floor(o.food)}</span><span class="end">Crías ${o.brood.length} · Bajas ${o.lost}</span></div><div class="bar"><i style="transform:scaleX(${clamp(o.queenHp / o.sp.queenHp, 0, 1)})"></i></div></div>`).join('');
      r.board.innerHTML = `<h2 style="margin-bottom:8px">Observación</h2>${rows}<div class="row"><span>La barra es la vida de cada reina.</span></div>`;
      return;
    }
    const pop = w.popOf(c), bar = (e: HTMLElement, v: number): void => { e.style.transform = `scaleX(${clamp(v, 0, 1)})`; };
    setText(r.pop, String(pop)); setText(r.popE, `máx. ${w.maxPop(c)}`);
    setText(r.food, String(Math.floor(c.food))); setText(r.foodE, `+${(c.income).toFixed(1)}/s`); bar(r.foodBar, c.food / w.foodCap(c));
    let e = 0, l = 0; for (const b of c.brood) if (b.p < 0.25) e++; else if (b.p < 0.75) l++;
    setText(r.brood, String(c.brood.length)); setText(r.broodE, `${e} huevos · ${l} larvas`);
    const q = c.queenHp / c.sp.queenHp;
    setText(r.queen, `${Math.ceil(q * 100)}%`); setText(r.queenE, c.invaders ? `${c.invaders} intrusas` : c.emig ? 'en marcha' : c.statary > 0 ? 'poniendo más' : ''); bar(r.queenBar, q);
    if (r.fungus) { setText(r.fungus, String(Math.floor(c.fungus))); setText(r.fungusE, `${Math.floor(c.leaves)} hojas · x${c.gardens}`); bar(r.fungusBar, c.fungus / w.gardenCap(c)); }
    const sum = c.mix.reduce((a, b) => a + b, 0);
    c.sp.castes.forEach((_, i) => setText(r[`caste${i}`], `${c.pop[i]} · cuesta ${w.costOf(c, i).toLocaleString('es', { maximumFractionDigits: 1 })}`));
    setText(r.mixNote, sum ? '' : 'Puesta en pausa');
    bar(r.paint, c.paint / PAINT_MAX);
    const a = c.sp.ability, sm = r.ability.querySelector('small')!, cd = r.ability.querySelector<HTMLElement>('.cd')!;
    setText(sm, c.venom > 0 ? `activa ${Math.ceil(c.venom)} s` : c.raft ? 'en uso' : c.cd > 0 ? `${Math.ceil(c.cd)} s` : a.cost ? `${Math.round(w.abilityCost(c))} comida` : 'lista');
    cd.style.transform = `scaleY(${clamp(c.cd / a.cooldown, 0, 1)})`;
    r.ability.style.opacity = c.cd <= 0 && c.food < w.abilityCost(c) ? '.6' : '1';
  }
  private updateTags(): void {
    if (this.view === 'nido') {
      const { cam, rooms } = this.host.nest, small = cam.w < 700;
      for (const t of this.roomTags) {
        const q = rooms[t.i], [x, y] = cam.toScreen(q.x, q.y - q.ry - 0.5, 0), vis = q.open >= 1 && !!ROOM_NAMES[q.room] && !(small && y < 190);
        t.e.style.display = vis ? '' : 'none';
        if (vis) t.e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-70%)`;
      }
      return;
    }
    const w = this.w, cam = this.host.scene.cam;
    let n = 0;
    for (const c of w.colonies) if (c.alive) n += c.nests.length;
    if (this.tags.length !== n) {
      for (const t of this.tags) t.e.remove();
      this.tags = [];
      for (const c of w.colonies) if (c.alive) c.nests.forEach((_, i) => {
        const bar = el('i'), mine = c.id === this.me && !this.watch;
        const e = el('div.tag', { style: `--c:${COLONY_COLORS[c.id]}` }, i === 0 ? (mine ? 'Tu reina' : c.sp.name) : 'Nido', i === 0 ? el('div.bar', {}, bar) : null);
        this.hud.prepend(e); this.tags.push({ e, bar: i === 0 ? bar : null, col: c.id, nest: i });
      });
    }
    for (const t of this.tags) {
      const c = w.colonies[t.col], p = c.nests[t.nest];
      if (!p) continue;
      const [x, y] = cam.toScreen(p.x, p.y, heightAt(w.map, p.x, p.y) + (c.species === 'oecophylla' ? 3.4 : 1.6));
      const vis = x > -60 && y > -20 && x < cam.w + 60 && y < cam.h + 40 && this.showTags && (this.watch || c.id === this.me || (c.species === 'eciton' ? visible(w, this.c, p.x, p.y) : known(w, this.c, p.x, p.y) && (t.nest > 0 || w.open || this.c.intel[c.id].nest)));
      t.e.style.display = vis ? '' : 'none';
      if (vis) t.e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      if (t.bar) { const q = c.queenHp / c.sp.queenHp; t.bar.style.transform = `scaleX(${q})`; t.bar.parentElement!.style.display = q < 0.995 ? '' : 'none'; }
    }
    void this.queen;
  }
  showTags = true;

  private fogMap: HTMLCanvasElement | null = null;
  private miniFog(g: CanvasRenderingContext2D, S: number): void {
    const F = this.c.fog, n = Math.round(Math.sqrt(F.length)), b = this.fogMap ??= el('canvas', { width: n, height: n }), q = b.getContext('2d')!, im = q.createImageData(n, n), now = this.w.time + 1;
    for (let i = 0; i < F.length; i++) { im.data[i * 4] = 12; im.data[i * 4 + 1] = 20; im.data[i * 4 + 2] = 17; im.data[i * 4 + 3] = F[i] === 0 ? 232 : now - F[i] < 3 ? 0 : 80; }
    q.putImageData(im, 0, 0); g.drawImage(b, 0, 0, S, S);
  }
  private drawMini(): void {
    const g = this.mini.getContext('2d')!, w = this.w, n = w.map.n, S = 158, k = S / n;
    if (!this.miniBase || this.miniBase.dataset.w !== w.wetAt.toFixed(1)) {
      const b = this.miniBase ?? el('canvas', { width: n, height: n }); b.dataset.w = w.wetAt.toFixed(1); this.miniBase = b;
      const bg = b.getContext('2d')!, im = bg.createImageData(n, n);
      for (let i = 0; i < n * n; i++) { const h = w.map.height[i], s = clamp((h - 1) / 5, 0, 1), wet = w.wet[i], bl = w.map.block[i]; im.data.set(wet ? [38, 92, 96, 255] : bl ? [120, 112, 98, 255] : [58 + 50 * s, 66 + 42 * s, 36 + 22 * s, 255], i * 4); }
      bg.putImageData(im, 0, 0);
    }
    g.imageSmoothingEnabled = true; g.drawImage(this.miniBase, 0, 0, S, S);
    if (!this.watch && !w.open) this.miniFog(g, S);
    const [f, a, d] = this.c.ph;
    for (let y = 1; y < n; y += 2) for (let x = 1; x < n; x += 2) { const i = y * n + x; const c = a[i] > 2 ? '#ff6a4c' : d[i] > 2 ? '#b08aff' : f[i] > 2 ? '#c8e04a' : ''; if (c) { g.fillStyle = c; g.globalAlpha = 0.65; g.fillRect(x * k - 1, y * k - 1, 2.4, 2.4); } }
    g.globalAlpha = 1;
    for (const s of w.sources) if (s.max > 0 && this.c.sp.diet[s.kind] > 0 && (this.watch || w.open || (s.seen >> this.me) & 1)) { g.fillStyle = '#f1ead8'; g.beginPath(); g.arc(s.x * k, s.y * k, 1.7, 0, 7); g.fill(); }
    for (let i = 0; i < w.hi; i++) if (w.outside(i) && (this.watch || w.col[i] === this.me || visible(w, this.c, w.x[i], w.y[i]))) { g.fillStyle = COLONY_COLORS[w.col[i]]; g.fillRect(w.x[i] * k - 0.7, w.y[i] * k - 0.7, 1.6, 1.6); }
    const all = this.watch || w.open;
    this.wild.mini(g, k);
    for (const c of w.colonies) if (c.alive && (all || c.id === this.me || this.c.intel[c.id].nest)) for (const q of c.nests) { const k0 = this.c.intel[c.id], p = all || c.id === this.me || q !== c.nests[0] ? q : k0; if (!all && c.id !== this.me && q !== c.nests[0] && !known(w, this.c, q.x, q.y)) continue; g.fillStyle = COLONY_COLORS[c.id]; g.strokeStyle = '#0c1410'; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x * k, p.y * k, 4.4, 0, 7); g.fill(); g.stroke(); }
    const cam = this.host.scene.cam, hw = cam.w / 2 / cam.zoom, hh = cam.h / 2 / cam.zoom / Math.cos(cam.tilt);
    g.strokeStyle = '#f1ead8'; g.lineWidth = 1.2; g.strokeRect((cam.x - hw) * k, (cam.y - hh) * k, hw * 2 * k, hh * 2 * k);
  }
}
