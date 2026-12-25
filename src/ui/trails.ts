import { CH, ST } from '../sim/world.ts';
import type { GameEvent } from '../sim/world.ts';
import { heightAt } from '../sim/map.ts';
import { FOOD_KINDS } from '../sim/species.ts';
import { raiding } from '../sim/war.ts';
import type { Game } from './game.ts';
import { el, setText } from './dom.ts';
import { icon } from './icons.ts';

const FOOD = { fruta: 'fruta', nectar: 'néctar', follaje: 'hojas', carne: 'carne' } as const;
/** Motivos de huida, en el orden en que los numera la simulación. */
const FLEE = ['araña cerca', 'van cargadas', 'veneno en el aire', 'son menos', 'solas no pelean'];
const HELP = [
  'Huyen de una araña. Pinta Peligro para dar un rodeo o reúne guerreras y cázala entre muchas.',
  'Huyen porque van cargadas: con comida encima no pelean lejos de casa. Pon guerreras en ese camino.',
  'Huyen del veneno de la rival. Las guerreras reunidas en una marca sí aguantan.',
  'Huyen porque allí son menos. Reúne guerreras con Ataque antes de volver.',
  'Huyen porque las obreras no pelean solas lejos del nido. Las guerreras, sí.',
];
interface Trail { ch: number; cells: number[]; at: number; n: number; food: number; kind: number }
interface Scare { x: number; y: number; why: number; n: number; t: number; e: HTMLElement | null }

/** Lo que consigue cada rastro y por qué huyen las que huyen: etiquetas pequeñas junto a lo que pasa. */
export class TrailPanel {
  private g: Game;
  private list: Trail[] = [];
  private tags: { e: HTMLElement; at: number }[] = [];
  private next = 0;
  private until = 0;
  private hauls: { t: number; x: number; y: number; v: number; kind: number }[] = [];
  private scares: Scare[] = [];
  private told = new Set<number>();

  constructor(g: Game) { this.g = g; }
  /** Tras pintar, las etiquetas se quedan un rato para ver el resultado aunque se suelte la herramienta. */
  painted(): void { this.until = this.g.w.time + 30; }
  events(ev: GameEvent[]): void {
    const t = this.g.w.time, me = this.g.me;
    for (const e of ev) if (e.col === me) {
      if (e.k === 'bring') this.hauls.push({ t, x: e.x, y: e.y, v: e.h, kind: e.caste });
      if (e.k === 'flee') {
        let s = this.scares.find((q) => q.why === e.h && Math.hypot(q.x - e.x, q.y - e.y) < 7);
        if (!s) this.scares.push((s = { x: e.x, y: e.y, why: e.h, n: 0, t, e: null }));
        s.n++; s.t = t; s.x += (e.x - s.x) * 0.2; s.y += (e.y - s.y) * 0.2;
        if (s.n === 4 && !this.told.has(s.why) && this.g.opts.mode !== 'tutorial') { this.told.add(s.why); this.g.toast(HELP[s.why], '', 6); }
      }
    }
  }
  private scan(): void {
    const g = this.g, w = g.w, c = g.c, n = w.map.n, t = w.time;
    this.hauls = this.hauls.filter((h) => t - h.t < 40);
    this.list = [];
    for (const ch of [CH.FOOD, CH.ATTACK]) {
      const a = c.ph[ch], id = new Int16Array(n * n), first = this.list.length;
      for (let s = 0; s < a.length; s++) {
        // Junto al nido todos los rastros se juntan: se cuentan a partir de seis pasos.
        if (id[s] || a[s] < 1 || c.home[s] < 60 || c.home[s] >= 1e9) continue;
        const cells = [s], k = this.list.length + 1; id[s] = k;
        for (let q = 0; q < cells.length; q++) for (const d of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) { const j = cells[q] + d; if (j >= 0 && j < a.length && !id[j] && a[j] >= 1 && c.home[j] >= 60 && c.home[j] < 1e9) { id[j] = k; cells.push(j); } }
        let far = 0, near = 1e9; for (const j of cells) { far = Math.max(far, c.home[j]); near = Math.min(near, c.home[j]); }
        const goal = near + (far - near) * 0.6; let at = s, bd = 1e9;
        for (const j of cells) { const d = Math.abs(c.home[j] - goal); if (d < bd) { bd = d; at = j; } }
        // Un retazo suelto no es un rastro: se queda con su número pero no se muestra.
        this.list.push({ ch, cells: far - near > 40 ? cells : [], at, n: 0, food: 0, kind: -1 });
      }
      for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === g.me && w.outside(i)) {
        const q = this.list[id[w.cell(w.x[i], w.y[i])] - 1];
        if (q && (ch === CH.FOOD ? w.st[i] !== ST.FIGHT && !w.ord[i] : c.sp.castes[w.caste[i]].role === 'guard' || raiding(w.ord[i]))) q.n++;
      }
      if (ch !== CH.FOOD) continue;
      const sum = new Map<Trail, number[]>();
      for (const h of this.hauls) {
        let k = 0;
        for (let r = 0; r <= 3 && !k; r++) for (let q = 0; q < 8 && !k; q++) k = id[w.cell(h.x + Math.cos(q * 0.785) * r, h.y + Math.sin(q * 0.785) * r)];
        const q = this.list[k - 1];
        if (k <= first || !q) continue;
        q.food += h.v * 1.5;
        const v = sum.get(q) ?? [0, 0, 0, 0]; v[h.kind] += h.v; sum.set(q, v); q.kind = v.indexOf(Math.max(...v));
      }
    }
    this.list = this.list.filter((q) => q.cells.length).sort((a, b) => b.n - a.n);
  }
  private text(q: Trail): string {
    if (q.ch === CH.ATTACK) return `${q.n} al ataque`;
    return `${q.n} ${q.food >= 1 ? `· ${FOOD[FOOD_KINDS[q.kind]]} +${Math.round(q.food)}/min` : q.n ? '· aún sin comida' : '· nadie lo sigue'}`;
  }
  /** Al tocar un rastro con la mano se explica con palabras. */
  info(x: number, y: number): boolean {
    const w = this.g.w, near = (q: Trail): boolean => q.cells.some((j) => Math.hypot((j % w.map.n) + 0.5 - x, Math.floor(j / w.map.n) + 0.5 - y) < 1.6);
    this.scan();
    const q = this.list.find(near);
    if (!q) { if (this.g.c.ph[CH.DANGER][w.cell(x, y)] > 1.5) { this.g.toast('Zona de peligro: las obreras dan un rodeo. Se borra sola.'); return true; } return false; }
    const who = q.n === 1 ? '1 hormiga sigue' : `${q.n} hormigas siguen`;
    this.g.toast(q.ch === CH.ATTACK ? `Rastro de ataque: ${who} este camino para pelear.` : q.food >= 1 ? `${who} este rastro. Trae ${Math.round(q.food)} de ${FOOD[FOOD_KINDS[q.kind]]} por minuto.` : `${who} este rastro. ${q.n ? 'Aún no ha llegado comida por él.' : 'Llévalo hasta el nido y hasta la fuente.'}`, '', 5);
    return true;
  }
  place(): void {
    const g = this.g, w = g.w, cam = g.host.scene.cam, out = g.view === 'fuera' && g.showTags, on = out && !g.watch && (g.tool === 'comida' || g.tool === 'ataque' || g.tool === 'borrar' || w.time < this.until);
    if (on && w.time >= this.next) { this.next = w.time + 0.7; this.scan(); }
    if (!on) this.next = 0;
    const show = on ? this.list.filter((q) => (q.ch === CH.ATTACK ? g.tool === 'ataque' : g.tool !== 'ataque')).slice(0, cam.w < 700 ? 3 : 4) : [];
    // Cada etiqueta sigue donde estaba mientras su rastro siga pasando por ahí: así no salta.
    const free = show.slice(), kept: { e: HTMLElement; at: number; q: Trail }[] = [];
    for (const t of this.tags) { const k = free.findIndex((q) => q.cells.includes(t.at)); if (k >= 0) kept.push({ ...t, q: free.splice(k, 1)[0] }); else t.e.remove(); }
    for (const q of free) { const e = el('div.tag.trail', { html: `${icon(q.ch === CH.ATTACK ? 'ataque' : 'hormiga', 15)}<span></span>` }); e.style.setProperty('--c', q.ch === CH.ATTACK ? '#ff6a4c' : '#c8e04a'); g.hud.prepend(e); kept.push({ e, at: q.at, q }); }
    this.tags = kept;
    const put = (e: HTMLElement, x: number, y: number): void => { const [a, b] = cam.toScreen(x, y, heightAt(w.map, x, y) + 0.6), vis = out && a > -80 && b > -20 && a < cam.w + 80 && b < cam.h + 40; e.style.display = vis ? '' : 'none'; if (vis) e.style.transform = `translate(${Math.round(a)}px,${Math.round(b)}px) translate(-50%,-100%)`; };
    for (const t of kept) { setText(t.e.lastElementChild!, this.text(t.q)); put(t.e, (t.at % w.map.n) + 0.5, Math.floor(t.at / w.map.n) + 0.5); }
    this.scares = this.scares.filter((s) => { if (w.time - s.t < 3.5) return true; s.e?.remove(); return false; });
    const big = this.scares.filter((s) => s.n >= 3).sort((a, b) => b.n - a.n);
    big.forEach((s, i) => {
      if (i > 2) { s.e?.remove(); s.e = null; return; }
      if (!s.e) { s.e = el('div.tag.flee', {}, `Huyen: ${FLEE[s.why]}`); g.hud.prepend(s.e); }
      put(s.e, s.x, s.y);
    });
  }
}
