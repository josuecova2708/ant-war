import { ST } from './world.ts';
import type { Colony, World } from './world.ts';
import { ORD } from './war.ts';
import { len } from './math.ts';

/**
 * Lo que sabe cada colonia. Solo cuenta lo que han visto sus hormigas: terreno pisado, fuentes, presas y rivales.
 * La IA usa exactamente la misma información que la pantalla del jugador.
 */
export const FOG = 3;
export interface Intel { /** Nido encontrado y dónde se vio por última vez. */ nest: boolean; x: number; y: number; /** Hormigas vistas en el último recuento. */ pop: number; /** Defensoras dentro cuando se vio el nido. */ def: number; /** Segundo del último recuento, o -1. */ t: number }
export interface Scout { x: number; y: number; t: number; /** Exploradoras de camino. */ n: number; sent: number }
export const newIntel = (): Intel => ({ nest: false, x: 0, y: 0, pop: 0, def: 0, t: -1 });
export const fogSide = (n: number): number => Math.ceil(n / FOG);

const at = (w: World, x: number, y: number): number => { const s = fogSide(w.map.n); return Math.min(s - 1, Math.max(0, (y / FOG) | 0)) * s + Math.min(s - 1, Math.max(0, (x / FOG) | 0)); };
/** Se conoce el terreno. */
export const known = (w: World, c: Colony, x: number, y: number): boolean => w.open || c.fog[at(w, x, y)] > 0;
/** Alguna hormiga propia lo tiene a la vista ahora mismo. */
export const visible = (w: World, c: Colony, x: number, y: number): boolean => w.open || w.time + 1 - c.fog[at(w, x, y)] < 1.4;

/** El valor guardado es el segundo de la última visita más uno; 0 es desconocido. */
function reveal(w: World, c: Colony, x: number, y: number, r: number): void {
  const s = fogSide(w.map.n), v = w.time + 1, x0 = Math.max(0, ((x - r) / FOG) | 0), x1 = Math.min(s - 1, ((x + r) / FOG) | 0), y0 = Math.max(0, ((y - r) / FOG) | 0), y1 = Math.min(s - 1, ((y + r) / FOG) | 0);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (len((i + 0.5) * FOG - x, (j + 0.5) * FOG - y) < r + 0.6) { if (c.fog[j * s + i] === 0) c.xp += 0.025; c.fog[j * s + i] = v; }
}

/** Dos veces por segundo: lo que ven las que están fuera, y el recuento de rivales a la vista. */
export function stepLore(w: World, c: Colony, dt: number): void {
  if (!w.open) {
    const r = c.sp.sense + 2.4 + c.mods.sight;
    for (const p of c.nests) reveal(w, c, p.x, p.y, 13);
    for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && (w.outside(i) || w.st[i] === ST.INVADE)) reveal(w, c, w.x[i], w.y[i], w.ord[i] === ORD.SCOUT ? r + 2.5 : r);
  }
  for (const s of w.sources) if (s.max > 0 && !((s.seen >> c.id) & 1) && visible(w, c, s.x, s.y)) s.seen |= 1 << c.id;
  for (const o of w.colonies) if (o !== c) {
    const k = c.intel[o.id], p = o.nests[0];
    if (!o.alive) { if (k.nest && k.pop) k.pop = 0; continue; }
    // Un nido se nota a unos pasos: tierra removida, tránsito y olor.
    if (visible(w, c, p.x, p.y) || visible(w, c, p.x + 7, p.y) || visible(w, c, p.x - 7, p.y) || visible(w, c, p.x, p.y + 7) || visible(w, c, p.x, p.y - 7)) {
      if (!k.nest) w.note('found', p.x, p.y, c.id);
      k.nest = true; k.x = p.x; k.y = p.y; k.pop = w.popOf(o); k.def = o.inside; k.t = w.time;
      continue;
    }
    let n = 0;
    for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === o.id && w.outside(i) && visible(w, c, w.x[i], w.y[i])) n++;
    if (n > k.pop) { k.pop = n; k.t = w.time; }
  }
  const e = c.scout;
  if (!e) return;
  e.t += dt; e.n = 0;
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && w.ord[i] === ORD.SCOUT) e.n++;
  if (e.t > 75 || (e.sent >= SCOUTS && e.n === 0)) c.scout = null;
}
/** Cuántas exploradoras responden a una llamada. */
export const SCOUTS = 5;
