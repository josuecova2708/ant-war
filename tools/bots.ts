// Jugadores de prueba. Solo emiten las órdenes que tiene una persona (w.commands) y solo miran lo que la pantalla enseña.
// Sus reglas se fijaron antes de equilibrar. Cuando el juego gana una orden nueva se les enseña a usarla, pero no se retocan para mejorar un número.
import type { Colony, World } from '../src/sim/world.ts';
import { MIXES, army, gathered, route, stage, useAbility, wanted } from '../src/sim/ai.ts';
import { len } from '../src/sim/math.ts';
import { known } from '../src/sim/lore.ts';
import { perkById } from '../src/sim/perks.ts';

export type BotId = 'pasivo' | 'recolector' | 'agresivo' | 'agresivo200' | 'competente';
export const BOT_IDS: BotId[] = ['pasivo', 'recolector', 'agresivo', 'agresivo200', 'competente'];
/** Lo que el bot recuerda entre decisiones. */
export interface Mem { next: number; push: boolean; since: number; rest: number; look: number; looks: number; /** Lugar que está tomando y desde cuándo. */ post: number; postT: number }
export const newMem = (): Mem => ({ next: 40, push: false, since: 0, rest: 0, look: 0, looks: 0, post: 0, postT: 0 });

const mix = (w: World, c: Colony, m: number[]): void => { if (m.some((v, i) => v !== c.mix[i])) w.commands.push({ t: 'mix', col: c.id, mix: m.slice() }); };
const rival = (w: World, c: Colony): Colony | undefined => w.colonies.find((o) => o !== c && o.alive);

/** Rastros de comida hacia las mejores fuentes descubiertas. */
function feed(w: World, c: Colony, trails: number, reserve: number): void {
  const list = w.sources
    .filter((s) => s.max > 0 && s.amount > 8 && c.sp.diet[s.kind] > 0 && (s.seen >> c.id) & 1)
    .map((s) => ({ x: s.x + (s.prop >= 0 ? 1.4 : 0), y: s.y, a: Math.min(s.amount, 70) * c.sp.diet[s.kind] }))
    .map((q) => ({ ...q, d: c.home[w.cell(q.x, q.y)] / 10 })).filter((q) => q.d < 95)
    .sort((a, b) => b.a / (b.d + 14) - a.a / (a.d + 14)).slice(0, trails);
  for (const q of list) if (c.paint > reserve) route(w, c, q.x, q.y, 0, 4);
}
function charge(w: World, c: Colony, o: Colony): void { const p = o.nests[0]; if (c.paint > 15) route(w, c, p.x, p.y, 1, 9); }

export function playBot(id: BotId, w: World, c: Colony, m: Mem): void {
  if (id === 'pasivo' || w.tick < m.next || !c.alive) return;
  // Una persona atenta da una tanda de órdenes cada cinco segundos.
  m.next = w.tick + 100;
  const o = rival(w, c);
  if (id === 'recolector') { feed(w, c, 2, 20); return; }
  if (id === 'agresivo' || id === 'agresivo200') {
    if (w.time < (id === 'agresivo' ? 0 : 200)) { feed(w, c, 2, 20); return; }
    mix(w, c, MIXES[c.species].war);
    if (o) charge(w, c, o);
    return;
  }
  competent(w, c, m, o);
}

/**
 * Competente: explora hasta dar con la rival, crece, usa la habilidad de su especie, reúne a las guerreras a los dos lados del nido rival, sale cuando están casi todas y
 * tiene ventaja, se retira si la columna se deshace y vuelve a la puerta si le avisan de un ataque.
 */
function competent(w: World, c: Colony, m: Mem, o: Colony | undefined): void {
  const me = c.nests[0], go = (k: World['commands'][number]): void => { w.commands.push(k); };
  const clear = (): void => { for (let k = c.flags.length - 1; k >= 0; k--) go({ t: 'unrally', col: c.id, k }); };
  mix(w, c, MIXES[c.species][w.time > 120 ? 'war' : 'grow']);
  feed(w, c, 2, 20);
  if (c.cd <= 0) useAbility(w, c, o ?? null, me);
  if (!o) return;
  // Adaptaciones: las dos primeras para crecer y las demás para la guerra, si hay de ese tipo.
  if (c.offer) { const want = c.perks.length < 2 ? 0 : 1; go({ t: 'adapt', col: c.id, id: c.offer.find((id) => perkById(c.species, id)!.style === want) ?? c.offer[0] }); }
  // Explora: primero hacia el lado contrario del mapa y luego hacia zonas sin ver.
  if (!c.scout && w.time > 25 && w.time > m.look) {
    m.look = w.time + (c.intel[o.id].nest ? 90 : 25);
    const n = w.map.n;
    for (let t = 0; t < 20; t++) {
      const first = !c.intel[o.id].nest && t < 5, a = m.looks * 2.4 + t, x = first ? n - me.x + Math.cos(a) * 6 : n / 2 + Math.cos(a) * (15 + t * 2.5), y = first ? n - me.y + Math.sin(a) * 6 : n / 2 + Math.sin(a) * (15 + t * 2.5);
      if (w.pass(x, y) && c.home[w.cell(x, y)] < 1e8 && !known(w, c, x, y)) { go({ t: 'scout', col: c.id, x, y }); m.looks++; break; }
    }
  }
  if (c.strike) {
    if (c.strike.left < c.strike.sent * 0.35 && o.queenHp > o.sp.queenHp * 0.4) { go({ t: 'retreat', col: c.id }); m.rest = w.time + 40; }
    return;
  }
  const home = c.flags.length === 1 && len(c.flags[0].x - me.x, c.flags[0].y - me.y) < 8;
  // Con la columna casi lista, un aviso lejano no la deshace: solo se vuelve si ya vienen.
  if (c.threat && (c.threat.eta >= 0 || !m.push)) { if (!home) { clear(); go({ t: 'rally', col: c.id, k: 0, x: me.x + 3, y: me.y + 1 }); } m.push = false; m.post = 0; return; }
  // La fuerza de dentro se estima por la población que muestra el marcador.
  const mine = army(w, c), theirs = army(w, c) * (c.intel[o.id].pop / Math.max(1, w.popOf(c))) + 26;
  if (!m.push) {
    if (home) clear();
    // Lugares y eventos: mientras no toca atacar, manda la marca al sitio más cercano que no es suyo y la recoge al tomarlo.
    if (m.post) {
      const p = w.places.find((q) => q.id === m.post);
      if (p && p.owner !== c.id && w.time - m.postT < 50) return;
      clear(); m.post = 0; return;
    }
    const ready = w.time >= 140 && w.time >= m.rest && mine >= theirs * 0.85 && c.intel[o.id].nest, goal = ready || w.time < 40 ? undefined : wanted(w, c)[0];
    if (goal) { clear(); go({ t: 'rally', col: c.id, k: 0, x: goal.x, y: goal.y }); m.post = goal.id; m.postT = w.time; return; }
    if (w.time < 140 || w.time < m.rest || mine < theirs * 0.85 || !c.intel[o.id].nest) return;
    const p = stage(w, c, o, -0.85), q = stage(w, c, o, 0.85);
    if (!p) return;
    clear(); go({ t: 'rally', col: c.id, k: 0, x: p.x, y: p.y });
    if (q) go({ t: 'rally', col: c.id, k: 1, x: q.x, y: q.y });
    m.push = true; m.since = w.time;
    return;
  }
  const n = c.flags.reduce((s, f) => s + f.n, 0), all = c.flags.reduce((s, f) => s + f.called, 0), wait = w.time - m.since;
  if (n >= all * 0.85 && gathered(w, c) > theirs) { go({ t: 'assault', col: c.id, foe: o.id }); m.since = w.time; } else if (wait > 100) { clear(); m.push = false; m.rest = w.time + 30; }
}
