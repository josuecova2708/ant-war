import { HITOS, perkById, picksOf } from '../sim/perks.ts';
import type { Perk } from '../sim/perks.ts';
import { sound } from '../audio/audio.ts';
import type { Game } from './game.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';

/** Elección de adaptaciones: al llegar a un hito la partida se detiene y ofrece tres cartas. */
export class AdaptPanel {
  /** Hay cartas en pantalla: la partida espera. */
  open = false;
  private g: Game;
  private box: HTMLElement | null = null;
  private done = -1;
  private shown = -1;
  private list = el('div.traits', { 'aria-label': 'Adaptaciones' });
  private bar = el('i');
  private meter = el('div.bar.xp', { style: '--c:#7fdcc4' }, this.bar);
  private keys = (e: KeyboardEvent): void => { const k = +e.key; if (k >= 1 && k <= 3) { const b = this.box?.querySelectorAll<HTMLButtonElement>('.card')[k - 1]; if (b) { e.preventDefault(); b.click(); } } };

  constructor(g: Game) { this.g = g; }
  /** Fila del panel de la colonia: lo que ya se tiene y lo que falta para lo siguiente. */
  row(): HTMLElement { return el('div.evolve', {}, this.list, this.meter); }
  refresh(): void {
    const g = this.g, c = g.c, n = c.level;
    if (g.w.setup.plain) { this.list.parentElement!.hidden = true; return; }
    const from = n ? HITOS[n - 1] : 0, left = n < picksOf(g.w, c);
    this.bar.style.transform = `scaleX(${left ? Math.max(0, Math.min(1, (c.xp - from) / (HITOS[n] - from))) : 1})`;
    this.meter.title = left ? 'Lo que falta para la próxima adaptación: crece con el tiempo, la comida, la exploración y el combate' : 'Todas las adaptaciones elegidas';
    if (this.shown !== c.perks.length) {
      this.shown = c.perks.length;
      this.list.replaceChildren(...c.perks.map((id) => perkById(c.species, id)!).map((p) => el('button', { title: `${p.name}. ${p.does}`, 'aria-label': `${p.name}. ${p.does}`, html: icon(p.icon, 17), onclick: () => g.toast(`${p.name}. ${p.does}`, '', 5) })));
    }
    if (!c.offer) this.done = -1;
    if (c.offer && c.alive && !this.open && !g.ended && !g.busy && this.done !== c.level && g.mayChoose()) this.show(c.offer.map((id) => perkById(c.species, id)!));
  }
  private show(three: Perk[]): void {
    this.open = true;
    const at = performance.now(), card = (p: Perk, i: number): HTMLElement => el('button.card', { 'data-style': p.style, onclick: () => { if (performance.now() - at > 350) this.pick(p); } },
      el('span.medal', { html: icon(p.icon, 34) }), el('span.kind', {}, p.style ? 'Guerra' : 'Crecer'), el('strong', {}, p.name), el('span.does', {}, p.does), el('em', {}, p.bio), el('kbd', {}, String(i + 1)));
    this.box = el('div.modal.adapt', { role: 'dialog', 'aria-modal': true, 'aria-label': 'Elige una adaptación' },
      el('div.deck', {}, el('h2', {}, 'Tu colonia cambia'), el('p', {}, 'Elige una adaptación. Dura hasta el final de la partida.'), el('div.cards', {}, ...three.map(card))));
    this.g.host.root.append(this.box); window.addEventListener('keydown', this.keys); sound.ui('logro');
  }
  private pick(p: Perk): void {
    this.done = this.g.c.level; this.close();
    this.g.send({ t: 'adapt', col: this.g.me, id: p.id });
    this.g.toast(p.name, 'good'); sound.ui('aviso');
  }
  close(): void { this.box?.remove(); this.box = null; this.open = false; window.removeEventListener('keydown', this.keys); }
}
