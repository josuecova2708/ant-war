import type { World } from '../sim/world.ts';
import { strikeBlock } from '../sim/war.ts';
import { heightAt } from '../sim/map.ts';
import { COLONY_COLORS } from '../render/scene.ts';
import { sound } from '../audio/audio.ts';
import type { Game } from './game.ts';
import { el, setText } from './dom.ts';
import { icon } from './icons.ts';

/** Reunión y asalto en pantalla: marcas sobre el terreno, recuento, botones y aviso de columnas rivales. */
export class WarPanel {
  private g: Game;
  private box: HTMLElement;
  private count = el('b');
  private note = el('span');
  private go: HTMLButtonElement;
  private back: HTMLButtonElement;
  private alert: HTMLButtonElement;
  private alertText = el('span');
  private pin = el('div.pin.foe', {}, el('i'), el('span'));
  private tags: HTMLElement[] = [];
  private eye = el('div.tag.flag.eye', { hidden: true });

  constructor(g: Game) {
    this.g = g;
    this.go = el('button.btn.war', { onclick: () => this.launch(), title: 'Lanzar el asalto (E)', html: `${icon('ataque', 20)}<span>Asaltar</span>` });
    this.back = el('button.btn', { onclick: () => this.retreat(), title: 'Volver a la marca (R)', html: `${icon('retirada', 20)}<span></span>` });
    this.box = el('section.panel.column', { 'aria-label': 'Columna de asalto', hidden: true }, el('div.sum', {}, this.count, this.note), this.go, this.back);
    this.alert = el('button.panel.alert', { hidden: true, 'aria-live': 'assertive', onclick: () => this.look(), title: 'Ver la columna' }, el('span', { html: icon('alerta', 24) }), this.alertText);
    this.pin.hidden = true;
    this.tags = [0, 1].map(() => el('div.tag.flag', { hidden: true }));
    g.hud.prepend(...this.tags, this.eye, this.pin); g.hud.append(this.box, this.alert);
  }
  /** Colonia a la que iría el asalto: la más cercana a la primera marca. */
  foe(): number {
    const w = this.g.w, f = this.g.c.flags[0] ?? this.g.c.nests[0];
    let best = -1, bd = 1e9;
    for (const o of w.colonies) if (o.id !== this.g.me && o.alive && this.g.c.intel[o.id].nest) { const d = Math.hypot(o.nests[0].x - f.x, o.nests[0].y - f.y); if (d < bd) { bd = d; best = o.id; } }
    return best;
  }
  /** Un toque con la herramienta de ataque: pone, mueve o quita una marca. */
  tap(x: number, y: number): void {
    const g = this.g, F = g.c.flags, col = g.me, d = F.map((f) => Math.hypot(f.x - x, f.y - y)), near = d.length > 1 && d[1] < d[0] ? 1 : 0;
    if (F.length && d[near] < 3) { g.send({ t: 'unrally', col, k: near }); sound.ui('toque'); return; }
    if (!g.w.pass(x, y) || g.c.home[g.w.cell(x, y)] >= 1e9) { g.toast('Ahí no pueden llegar', 'bad'); return; }
    const k = F.length === 0 ? 0 : F.length === 1 && d[0] > 12 ? 1 : near;
    g.send({ t: 'rally', col, k, x, y }); sound.ui('aviso');
    if (F.length === 0) g.toastOnce('marca1', 'Punto de reunión: salen en cuadrillas y esperan allí', '', 90);
    if (k === 1 && F.length === 1) g.toastOnce('marca2', 'Dos marcas: ataca por dos lados y dividirás a las defensoras', '', 90);
  }
  launch(): void {
    const g = this.g, foe = this.foe(), why = foe < 0 ? 'Aún no habéis encontrado su nido' : strikeBlock(g.w, g.c, foe);
    if (why) { g.toast(why, 'bad'); return; }
    g.send({ t: 'assault', col: g.me, foe }); sound.ui('logro');
  }
  retreat(): void {
    const g = this.g, col = g.me;
    if (g.c.strike) g.send({ t: 'retreat', col }); else for (let k = g.c.flags.length - 1; k >= 0; k--) g.send({ t: 'unrally', col, k });
  }
  private look(): void { const t = this.g.c.threat, c = this.g.host.scene.cam; if (t) { if (this.g.view === 'nido') this.g.setView('fuera'); c.tx = t.x; c.ty = t.y; } }

  /** Recuento y avisos, con el resto del HUD. */
  refresh(): void {
    const g = this.g, c = g.c, s = c.strike, on = c.alive && (c.flags.length > 0 || !!s);
    this.box.hidden = !on;
    if (on) {
      const n = c.flags.reduce((a, f) => a + f.n, 0), all = c.flags.reduce((a, f) => a + f.called, 0);
      setText(this.count, s ? `${s.left} de ${s.sent}` : `${n} de ${all}`);
      setText(this.note, s ? (s.pincer ? 'en asalto, por dos lados' : 'en asalto') : c.flags.length > 1 ? 'reunidas en dos puntos' : 'reunidas');
      this.go.hidden = !!s; this.go.setAttribute('aria-disabled', String(n < 4));
      setText(this.back.querySelector('span')!, s ? 'Retirada' : 'Disolver');
    }
    const t = c.threat;
    this.alert.hidden = !t;
    if (t) setText(this.alertText, t.eta >= 0 ? `${t.n} de ${g.w.colonies[t.foe].sp.name} vienen hacia tu nido: ${t.eta} s` : `${g.w.colonies[t.foe].sp.name} reúne una columna cerca: ${t.n}`);
  }
  /** Posición de las marcas y de la columna rival, en cada cuadro. */
  place(): void {
    const g = this.g, w: World = g.w, cam = g.host.scene.cam, out = g.view === 'fuera';
    this.tags.forEach((e, i) => {
      const f = g.c.flags[i];
      e.hidden = !f || !out;
      if (!f) return;
      const [x, y] = cam.toScreen(f.x, f.y, heightAt(w.map, f.x, f.y) + 0.4);
      e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      const t = `${f.n}/${f.called}`;
      if (e.dataset.t !== t) { e.dataset.t = t; e.innerHTML = `${icon('reunion', 15)}<b>${f.n}</b><span>/${f.called}</span>`; }
    });
    const e = g.c.scout;
    this.eye.hidden = !e || !out;
    if (e) {
      const [x, y] = cam.toScreen(e.x, e.y, heightAt(w.map, e.x, e.y) + 0.4), t = `${e.n}`;
      this.eye.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
      if (this.eye.dataset.t !== t) { this.eye.dataset.t = t; this.eye.innerHTML = `${icon('explorar', 15)}<b>${e.n}</b><span>en camino</span>`; }
    }
    const t = g.c.threat;
    this.pin.hidden = !t || !out;
    if (!t || !out) return;
    const [x, y] = cam.toScreen(t.x, t.y, heightAt(w.map, t.x, t.y) + 0.5), px = Math.max(40, Math.min(innerWidth - 40, x)), py = Math.max(130, Math.min(innerHeight - 190, y)), off = Math.hypot(px - x, py - y) > 4;
    this.pin.style.transform = `translate(${px}px, ${py}px)`; this.pin.classList.toggle('off', off);
    this.pin.style.setProperty('--amber', COLONY_COLORS[t.foe]);
    (this.pin.firstElementChild as HTMLElement).style.transform = off ? `rotate(${Math.atan2(y - py, x - px)}rad)` : '';
    setText(this.pin.lastElementChild!, String(t.n));
  }
}
