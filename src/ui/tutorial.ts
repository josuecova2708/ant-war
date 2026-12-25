import type { Game } from './game.ts';
import type { WorldSetup } from '../sim/world.ts';
import type { Place } from '../sim/wild.ts';
import { heightAt } from '../sim/map.ts';
import { el, setText } from './dom.ts';

interface Step { key: string; text: string; note?: string; target?: string; mark?: (g: Game) => [number, number]; label?: string; done(g: Game, s: Guide): boolean }

export const TUTORIAL: WorldSetup = { seed: 7, biome: 'selva', calm: true, wild: true, season: false, spiders: 0, prey: 5, colonies: [{ species: 'atta', human: true, scale: 1.7, food: 120 }, { species: 'solenopsis', ai: false, scale: 0.1, food: 20 }] };

const ph = (g: Game, ch: number, x: number, y: number): number => { const w = g.w, a = g.c.ph[ch]; let m = 0; for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) m = Math.max(m, a[w.cell(x + ox, y + oy)]); return m; };
const fruit = (g: Game): [number, number] => { const n = g.c.nests[0], s = g.w.sources.filter((q) => q.kind === 'fruta' && q.max > 0).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0]; return s ? [s.x, s.y] : [n.x + 15, n.y]; };
const foe = (g: Game): [number, number] => { const n = g.w.colonies[1 - g.me].nests[0]; return [n.x, n.y]; };
/** Punto pisable a un tercio del camino que queda hasta la rival. */
const camp = (g: Game): [number, number] => { const a = g.c.nests[0], [x, y] = foe(g); for (const k of [0.7, 0.66, 0.74, 0.62, 0.78, 0.55, 0.45, 0.35]) { const X = a.x + (x - a.x) * k, Y = a.y + (y - a.y) * k; if (g.w.pass(X, Y) && g.c.home[g.w.cell(X, Y)] < 1e8) return [X, Y]; } return [a.x + 8, a.y]; };
/** El lugar neutral más cercano. */
const place = (g: Game): Place | undefined => { const n = g.c.nests[0]; return g.w.places.slice().sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0]; };
const spot = (g: Game): [number, number] => { const n = g.c.nests[0]; return [n.x + 9, n.y + 9]; };

/** Se aprende jugando: cada paso espera a que la acción ocurra de verdad en la partida. */
const STEPS: Step[] = [
  { key: 'mirar', text: 'Este es tu nido. Arrastra el suelo para mirar alrededor y acércate con la rueda o pellizcando.', done: (_g, s) => s.moved > 5 && s.zoomed > 0.12 },
  { key: 'comida', text: 'Las hormigas no obedecen órdenes: siguen rastros. Elige Comida y pinta un camino desde el nido hasta la fruta.', target: '[data-tool=comida]', mark: fruit, label: 'Fruta', done: (g) => { const [x, y] = fruit(g), n = g.c.nests[0]; return ph(g, 0, x, y) > 1.5 && ph(g, 0, (x + n.x) / 2, (y + n.y) / 2) > 0.8; } },
  { key: 'esperar', text: 'Quien vuelve cargada refuerza el rastro; si nadie pasa, se borra solo. La etiqueta dice cuántas lo siguen y qué traen. Espera a que entre comida.', note: 'Puedes acelerar con x2 y x4.', target: '[data-speed="4"]', done: (g, s) => g.c.gathered - s.base > 12 },
  { key: 'soldados', text: 'Tú decides qué nace. Sube Soldados a 3 o más: hacen falta para pelear.', target: '.castes, .top .only-m', done: (g) => g.c.mix[1] >= 3 },
  { key: 'nido', text: 'Mira el nido por dentro.', target: '.top [data-nest]', done: (g) => g.view === 'nido' },
  { key: 'volver', text: 'Aquí están la reina, la cría y el hongo que alimenta a todas. Si la reina muere, se acaba la partida. Vuelve arriba.', target: '.top [data-nest]', done: (g) => g.view === 'fuera' },
  { key: 'elegir', text: 'La colonia ha alcanzado un hito. Elige una adaptación: cambia tu forma de jugar hasta el final.', done: (g) => g.c.perks.length > 0 },
  { key: 'peligro', text: 'Hay sitios que conviene evitar. Elige Peligro y pinta sobre la marca: tus obreras darán un rodeo.', target: '[data-tool=peligro]', mark: spot, label: 'Aquí', done: (g) => ph(g, 2, ...spot(g)) > 1.5 },
  { key: 'explorar', text: 'Solo ves lo que tus hormigas han visto. Elige Explorar y toca la marca: unas pocas irán a mirar.', note: 'Espera a que encuentren el nido rival.', target: '[data-tool=explorar]', mark: foe, label: 'Sin explorar', done: (g) => g.c.intel[1 - g.me].nest },
  { key: 'lugar', text: 'Hay sitios que dan comida a quien los domina. Elige Ataque y toca la marca: las guerreras irán allí y el lugar será tuyo.', note: 'Se gana reuniendo más que las demás dentro del círculo.', target: '[data-tool=ataque]', mark: (g) => { const p = place(g); return p ? [p.x, p.y] : camp(g); }, label: 'Lugar', done: (g) => !place(g) || g.w.places.some((p) => p.owner === g.me) },
  { key: 'reunir', text: 'La rival acaba de fundar su colonia. De una en una morirían en su puerta: toca la nueva marca para reunirlas cerca.', target: '[data-tool=ataque]', mark: camp, label: 'Reunión', done: (g) => { const [x, y] = camp(g); return g.c.flags.some((f) => Math.hypot(f.x - x, f.y - y) < 10); } },
  { key: 'asaltar', text: 'Salen en cuadrillas y esperan allí. Cuando estén casi todas, pulsa Asaltar.', note: 'Puedes acelerar con x2 y x4.', target: '.btn.war', done: (g) => !!g.c.strike || g.w.over },
  { key: 'reina', text: 'Van juntas y al mismo paso. Si la columna se deshace, retírala, reúne más y vuelve hasta que caiga su reina.', mark: foe, label: 'Colonia rival', done: (g) => g.w.over },
];

export class Guide {
  i = 0;
  moved = 0;
  zoomed = 0;
  base = 0;
  private box: HTMLElement;
  private text = el('p');
  private note = el('small');
  private dots = el('div.dots');
  private pin = el('div.pin', {}, el('i'), el('span'));
  private cam: { x: number; y: number; z: number } | null = null;
  private hold = 0;

  constructor(root: HTMLElement, onSkip: () => void) {
    this.dots.append(...STEPS.map(() => el('i')));
    this.box = el('section.panel.guide', { 'aria-live': 'polite', 'aria-label': 'Tutorial' }, this.text, this.note, el('footer', {}, this.dots, el('button', { onclick: onSkip }, 'Salir del tutorial')));
    root.append(this.pin, this.box);
    this.paint();
  }
  key(): string { return STEPS[this.i].key; }
  where(g: Game): [number, number] | undefined { return STEPS[this.i].mark?.(g); }
  private paint(): void {
    const s = STEPS[this.i];
    setText(this.text, s.text); setText(this.note, s.note ?? ''); this.note.hidden = !s.note;
    [...this.dots.children].forEach((d, k) => { d.className = k < this.i ? 'ok' : k === this.i ? 'on' : ''; });
    this.box.classList.remove('new'); void this.box.offsetWidth; this.box.classList.add('new');
  }
  update(g: Game, dt: number, onStep: () => void): void {
    const s = STEPS[this.i], c = g.host.scene.cam;
    if (!this.cam) this.cam = { x: c.tx, y: c.ty, z: c.tz };
    this.moved = Math.max(this.moved, Math.hypot(c.tx - this.cam.x, c.ty - this.cam.y)); this.zoomed = Math.max(this.zoomed, Math.abs(Math.log(c.tz / this.cam.z)));
    for (const e of g.hud.querySelectorAll('.glow')) if (!s.target || !e.matches(s.target)) e.classList.remove('glow');
    if (s.target) for (const e of g.hud.querySelectorAll(s.target)) e.classList.add('glow');
    const m = g.view === 'fuera' ? s.mark?.(g) : undefined;
    this.pin.hidden = !m;
    if (m) {
      // Fuera de cuadro, la marca se queda en el borde y apunta hacia el lugar.
      const [x, y] = c.toScreen(m[0], m[1], heightAt(g.w.map, m[0], m[1]) + 0.5), W = innerWidth, px = Math.max(46, Math.min(W - 46, x)), py = Math.max(150, Math.min(this.box.offsetTop - 62, y)), off = Math.hypot(px - x, py - y) > 4;
      this.pin.style.transform = `translate(${px}px, ${py}px)`; this.pin.classList.toggle('off', off);
      (this.pin.firstElementChild as HTMLElement).style.transform = off ? `rotate(${Math.atan2(y - py, x - px)}rad)` : '';
      setText(this.pin.lastElementChild!, s.label ?? '');
    }
    if (!s.done(g, this)) { this.hold = 0; return; }
    this.hold += dt;
    if (this.hold < 0.35 || this.i === STEPS.length - 1) return;
    this.hold = 0; this.i++; this.base = g.c.gathered; this.paint(); onStep();
  }
}
