import { known } from '../sim/lore.ts';
import { heightAt } from '../sim/map.ts';
import type { GameEvent } from '../sim/world.ts';
import type { Omen, OmenKind, Place, PlaceKind } from '../sim/wild.ts';
import { COLONY_COLORS } from '../render/scene.ts';
import { sound } from '../audio/audio.ts';
import type { Game } from './game.ts';
import { el, fmtTime, setText } from './dom.ts';
import { icon } from './icons.ts';

const PLACES: Record<PlaceKind, { name: string; icon: string; gives: string }> = {
  termitas: { name: 'Tronco con termitas', icon: 'tronco', gives: 'Da comida sin parar a quien lo tenga.' },
  nectar: { name: 'Árbol de néctar', icon: 'jardin', gives: 'Da comida, y toda la colonia corre un 12 % más.' },
  cadaver: { name: 'Cadáver grande', icon: 'comida', gives: 'Mucha comida y muy deprisa, hasta que se acaba.' },
  vuelo: { name: 'Vuelo nupcial', icon: 'alas', gives: 'La comida se reparte entre las que estén dentro.' },
};
const OMENS: Record<OmenKind, { name: string; icon: string; tip: string }> = {
  vuelo: { name: 'Vuelo nupcial', icon: 'alas', tip: 'Van a caer reinas aladas dentro del círculo. Cuantas más de las tuyas estén allí, más comida.' },
  aranas: { name: 'Arañas', icon: 'arana', tip: 'Vienen arañas a cazar cerca de tu nido. Reúne guerreras en la puerta o pinta Peligro en su camino.' },
  sequia: { name: 'Sequía', icon: 'sol', tip: 'Flores y arbustos dejarán de dar y el agua bajará. Los lugares que tengas darán el doble.' },
  crecida: { name: 'Crecida', icon: 'lluvia', tip: 'El agua va a subir. Saca a las tuyas de las zonas bajas.' },
  cadaver: { name: 'Cadáver grande', icon: 'comida', tip: 'Un animal grande está a punto de morir. Quien reúna mayoría dentro del círculo se queda con la comida.' },
  final: { name: 'Gran crecida', icon: 'lluvia', tip: 'Termina la temporada. El agua entrará en los nidos y la colonia más débil caerá primero.' },
};

/** Lugares que se disputan y eventos anunciados: etiquetas sobre el terreno y un aviso con cuenta atrás. */
export class WildPanel {
  private g: Game;
  private tags = new Map<number, HTMLElement>();
  private chip: HTMLButtonElement;
  private name = el('b');
  private left = el('span');
  private ic = el('span');
  private kind = '';

  constructor(g: Game) {
    this.g = g;
    this.chip = el('button.panel.omen', { hidden: true, onclick: () => this.look() }, this.ic, el('span.txt', {}, this.name, this.left));
    g.hud.append(this.chip);
  }
  /** Se conoce el lugar: por haberlo visto o porque se ha anunciado. */
  private seen(p: Place): boolean { return this.g.watch || p.from > 0 || known(this.g.w, this.g.c, p.x, p.y); }
  private look(): void {
    const o = this.g.w.omen, c = this.g.host.scene.cam;
    if (!o) return;
    this.g.toast(OMENS[o.kind].tip, '', 7);
    if (o.x >= 0) { if (this.g.view === 'nido') this.g.setView('fuera'); c.tx = o.x; c.ty = o.y; }
  }
  info(x: number, y: number): boolean {
    const p = this.g.w.places.find((q) => this.seen(q) && Math.hypot(q.x - x, q.y - y) < 3.4);
    if (!p) return false;
    const who = p.kind === 'vuelo' ? '' : p.owner < 0 ? ' Nadie lo tiene: reúne allí a tus guerreras.' : p.owner === this.g.me ? ' Es tuyo.' : ` Lo tiene ${this.g.w.colonies[p.owner].sp.name}: hace falta mayoría.`;
    this.g.toast(`${PLACES[p.kind].name}. ${PLACES[p.kind].gives}${who}`, '', 5);
    return true;
  }
  events(ev: GameEvent[]): void {
    const g = this.g, w = g.w;
    for (const e of ev) {
      if (e.k === 'omen' && w.omen) { sound.ui('aviso'); g.toast(OMENS[w.omen.kind].tip, '', 8); }
      if (e.k === 'event' && w.omen?.kind === 'final') { sound.ui('mal'); g.toast('El agua empieza a subir. Solo quedará una colonia.', 'bad', 7); }
      if (e.k === 'take') {
        const p = w.places.find((q) => q.x === e.x && q.y === e.y);
        if (!p) continue;
        const n = PLACES[p.kind].name;
        if (g.watch) continue;
        if (e.col === g.me) { sound.ui('aviso'); g.toast(`${n}: es tuyo. ${PLACES[p.kind].gives}`, 'good', 4.5); } else if (e.h === g.me) g.toast(`Os han quitado: ${n}`, 'bad', 4.5);
      }
    }
  }
  refresh(): void {
    const g = this.g, w = g.w, o = w.omen;
    this.chip.hidden = !o;
    if (o) {
      const d = OMENS[o.kind];
      if (this.kind !== o.kind) { this.kind = o.kind; this.ic.innerHTML = icon(d.icon, 24); setText(this.name, d.name); this.chip.title = d.tip; this.chip.classList.toggle('last', o.kind === 'final'); }
      this.chip.classList.toggle('on', o.on);
      setText(this.left, this.status(o));
    } else this.kind = '';
  }
  private status(o: Omen): string {
    const w = this.g.w;
    if (!o.on) return `en ${fmtTime(Math.max(0, Math.ceil(o.at - w.time)))}`;
    if (o.kind !== 'final') return `quedan ${fmtTime(Math.max(0, Math.ceil(o.until - w.time)))}`;
    if (this.g.watch) return 'cae la más débil';
    const me = w.score(this.g.c), top = Math.max(...w.colonies.map((c) => (c.id === this.g.me ? 0 : w.score(c))));
    return me >= top ? 'aguantas más' : 'aguantas menos';
  }
  /** Sitúa las etiquetas en cada cuadro. */
  place(): void {
    const g = this.g, w = g.w, cam = g.host.scene.cam, out = g.view === 'fuera' && g.showTags;
    for (const [id, e] of this.tags) if (!w.places.some((p) => p.id === id)) { e.remove(); this.tags.delete(id); }
    for (const p of w.places) {
      let e = this.tags.get(p.id);
      if (!e) { e = el('div.tag.place', { html: `${icon(PLACES[p.kind].icon, 16)}<span></span><div class="bar"><i></i></div>` }); this.tags.set(p.id, e); g.hud.prepend(e); }
      const [x, y] = cam.toScreen(p.x, p.y, heightAt(w.map, p.x, p.y) + 2.4), vis = out && this.seen(p) && x > -80 && y > -20 && x < cam.w + 80 && y < cam.h + 40;
      e.style.display = vis ? '' : 'none';
      if (!vis) continue;
      e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      const who = p.hold > 0.02 ? p.by : -1, mine = p.n[g.me] ?? 0;
      e.style.setProperty('--c', p.owner < 0 ? '#c9c4ae' : COLONY_COLORS[p.owner]);
      setText(e.children[1], p.kind === 'vuelo' ? (w.time < p.from ? 'Aquí caerán' : `${mine} dentro`) : w.time < p.from ? PLACES[p.kind].name : p.left >= 0 ? `${Math.ceil(p.left)} de comida` : p.owner < 0 ? 'Libre' : p.owner === g.me && !g.watch ? 'Tuyo' : w.colonies[p.owner].sp.name);
      const b = e.lastElementChild as HTMLElement;
      b.style.display = who >= 0 ? '' : 'none';
      if (who >= 0) { b.style.setProperty('--c', COLONY_COLORS[who]); (b.firstElementChild as HTMLElement).style.transform = `scaleX(${p.hold})`; }
    }
  }
  mini(q: CanvasRenderingContext2D, k: number): void {
    for (const p of this.g.w.places) if (this.seen(p)) {
      const x = p.x * k, y = p.y * k, r = 4.2;
      q.fillStyle = p.owner < 0 ? '#c9c4ae' : COLONY_COLORS[p.owner]; q.strokeStyle = '#0c1410'; q.lineWidth = 1.3;
      q.beginPath(); q.moveTo(x, y - r); q.lineTo(x + r, y); q.lineTo(x, y + r); q.lineTo(x - r, y); q.closePath(); q.fill(); q.stroke();
    }
  }
}
