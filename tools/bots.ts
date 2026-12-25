// Jugadores de prueba. Solo emiten las órdenes que tiene una persona (w.commands) y solo miran lo que la pantalla enseña.
// Sus reglas se fijaron antes de equilibrar. Cuando el juego gana una orden nueva se les enseña a usarla, pero no se retocan para mejorar un número.
import type { Colony, World } from '../src/sim/world.ts';
import { MIXES, route, useAbility } from '../src/sim/ai.ts';

export type BotId = 'pasivo' | 'recolector' | 'agresivo' | 'agresivo200' | 'competente';
export const BOT_IDS: BotId[] = ['pasivo', 'recolector', 'agresivo', 'agresivo200', 'competente'];
/** Lo que el bot recuerda entre decisiones. */
export interface Mem { next: number; push: boolean }
export const newMem = (): Mem => ({ next: 40, push: false });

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
  // Competente: crece, usa la habilidad de su especie y ataca solo con ventaja visible.
  const mine = w.popOf(c), theirs = o ? w.popOf(o) : 0;
  if (o && !m.push && w.time > 150 && mine > theirs * 1.2 + 6) m.push = true;
  if (m.push && mine < theirs * 0.8) m.push = false;
  mix(w, c, MIXES[c.species][w.time > 120 ? 'war' : 'grow']);
  if (m.push && o) charge(w, c, o);
  feed(w, c, 2, m.push ? 70 : 20);
  if (c.cd <= 0) useAbility(w, c, o ?? null, c.nests[0]);
}
