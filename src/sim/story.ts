import { ST } from './world.ts';
import type { Colony, World } from './world.ts';
import { len } from './math.ts';
import { raiding } from './war.ts';

/**
 * Crónica de la partida: los pocos hechos que la explican. Se escribe durante la simulación y no la cambia.
 * a, b y n dependen del hecho; ver cada tipo.
 */
export type BeatKind =
  /** Sale una columna: a, cuántas; by, contra quién. */
  | 'sale'
  /** Entran en el nido de col: a, máximo de asaltantes; b, defensoras dentro; n, guerreras de la casa lejos de ella. */
  | 'entran'
  /** Muere la reina de col: a, 0 asalto, 1 crecida, 2 hambre. */
  | 'reina'
  /** Un lugar pasa a col: a, tipo; by, a quién se lo quita. */
  | 'lugar'
  /** Adaptación elegida. */
  | 'cambia'
  | 'retirada';
export interface Beat { t: number; k: BeatKind; col: number; by: number; a: number; b: number; n: number; id?: string }

export const PLACE_ORDER = ['termitas', 'nectar', 'cadaver', 'vuelo'] as const;
const LIMIT = 400;

export function tell(w: World, k: BeatKind, col: number, by = -1, a = 0, b = 0, n = 0, id?: string): Beat {
  const q: Beat = { t: w.time, k, col, by, a, b, n };
  if (id) q.id = id;
  if (w.log.length < LIMIT) w.log.push(q);
  return q;
}
const lastBreach = (w: World, o: Colony): Beat | undefined => { for (let i = w.log.length - 1; i >= 0; i--) if (w.log[i].k === 'entran' && w.log[i].col === o.id) return w.log[i]; return undefined; };

/** Primera asaltante que cruza la puerta: se cuenta quién venía, quién defendía y quién estaba fuera. */
export function tellBreach(w: World, o: Colony, by: Colony): void {
  const old = lastBreach(w, o);
  if (old && w.time - old.t < 25) return;
  let come = 0, home = 0, away = 0;
  const p = o.nests[0];
  for (let i = 0; i < w.hi; i++) if (w.alive[i]) {
    if (w.col[i] === by.id) { if (raiding(w.ord[i]) || (w.outside(i) && len(w.x[i] - p.x, w.y[i] - p.y) < 14)) come++; } else if (w.col[i] === o.id) {
      if (w.st[i] === ST.INSIDE) home++; else if (o.sp.castes[w.caste[i]].role === 'guard' && len(w.x[i] - p.x, w.y[i] - p.y) > 16) away++;
    }
  }
  tell(w, 'entran', o.id, by.id, come, home, away);
}
/** Mientras dura el asalto se guarda el mayor número de intrusas. */
export function tellInside(w: World, o: Colony): void { const q = lastBreach(w, o); if (q && o.invaders > q.a) q.a = o.invaders; }

// ---------- Lectura al terminar ----------
export interface Turn { t: number; from: number; to: number; before: number[]; after: number[]; beat: Beat | null }
/** Cada cuántos segundos hay una muestra en hist. */
export const SAMPLE = 5;

/** Parte de la fuerza total que tiene una colonia frente a su mayor rival, 0..1. */
export const share = (w: World, me: number, i: number): number => {
  const at = (c: Colony): number => c.hist[Math.min(i, c.hist.length - 1)] ?? 0, a = at(w.colonies[me]);
  let top = 0;
  for (const c of w.colonies) if (c.id !== me) top = Math.max(top, at(c));
  return a + top > 0 ? a / (a + top) : 0.5;
};

/** El tramo de 40 segundos en el que más cambió la relación de fuerzas a favor de quien acabó ganando. */
export function turningPoint(w: World, me: number, win: boolean): Turn | null {
  const n = w.colonies[me].hist.length, L = 8, sg = win ? 1 : -1;
  if (n < L + 2) return null;
  // Un mismo vaivén pesa más con colonias grandes: al principio, tres bajas mueven mucho la proporción.
  const size = (i: number): number => w.colonies.reduce((s, c) => s + (c.hist[Math.min(i, c.hist.length - 1)] ?? 0), 0);
  let best = 0, at = -1, peak = 1;
  for (let i = 0; i < n; i++) peak = Math.max(peak, size(i));
  for (let i = Math.min(12, n - L - 1); i + L < n; i++) { const d = (share(w, me, i + L) - share(w, me, i)) * sg * (size(i) / peak); if (d > best) { best = d; at = i; } }
  const end = w.log.filter((q) => q.k === 'reina' && (win ? q.col !== me : q.col === me)).pop();
  if (at < 0 && !end) return null;
  // Sin un vuelco claro, lo que decidió la partida fue su final.
  if (best < 0.06 && end) at = -1;
  const from = at < 0 ? end!.t - 40 : (at + 1) * SAMPLE, to = from + L * SAMPLE;
  const RANK: Partial<Record<Beat['k'], number>> = { entran: 5, reina: 4, sale: 3, lugar: 2, cambia: 1 };
  let beat: Beat | null = null, bv = 0;
  for (const q of w.log) if (q.t >= from - 12 && q.t <= to + 3) {
    const mine = win ? (q.k === 'entran' || q.k === 'reina' ? q.by === me || q.col !== me : q.col === me) : q.k === 'entran' || q.k === 'reina' ? q.col === me : q.col !== me || q.k === 'sale';
    const v = mine ? RANK[q.k] ?? 0 : 0;
    if (v > bv) { bv = v; beat = q; }
  }
  const pick = (i: number): number[] => w.colonies.map((c) => c.hist[Math.max(0, Math.min(i, c.hist.length - 1))] ?? 0), i0 = Math.max(0, Math.round(from / SAMPLE) - 1);
  return { t: beat ? beat.t : (from + to) / 2, from, to, before: pick(i0), after: pick(i0 + L), beat };
}

/** Cuántos lugares tuvo cada colonia de media durante la partida. */
export function held(w: World): number[] {
  const out = w.colonies.map(() => 0), own = new Map<string, { c: number; t: number }>();
  for (const q of w.log) if (q.k === 'lugar') {
    const id = q.id ?? '', p = own.get(id);
    if (p) out[p.c] += q.t - p.t;
    own.set(id, { c: q.col, t: q.t });
  }
  for (const [id, p] of own) {
    // Un cadáver deja de contar cuando se acaba; el resto, cuando termina la partida.
    if (w.places.some((q) => String(q.id) === id)) out[p.c] += w.time - p.t;
  }
  return out.map((v) => v / Math.max(1, w.time));
}

export type CauseKind = 'crecida' | 'hambre' | 'extincion' | 'fuera' | 'pocas' | 'lugares' | 'menos';
export interface Cause { k: CauseKind; /** Cifras que la prueban, en el orden que pide el texto. */ v: number[]; foe: number }

/** Una sola causa, la primera que las cifras sostienen. */
export function causeOf(w: World, me: number): Cause | null {
  const c = w.colonies[me];
  if (c.alive) return null;
  const end = w.log.filter((q) => q.k === 'reina' && q.col === me).pop(), door = w.log.filter((q) => q.k === 'entran' && q.col === me).sort((a, b) => b.a - a.a)[0] as Beat | undefined;
  const rivals = w.colonies.filter((o) => o.id !== me), foe = end && end.by >= 0 ? w.colonies[end.by] : rivals.reduce((a, b) => (w.score(b) > w.score(a) ? b : a));
  // La fuerza que había justo antes del final, no la del recuento de después.
  const when = Math.max(0, Math.floor((door ? door.t : w.time) / SAMPLE) - 3), size = (o: Colony): number => o.hist[Math.min(when, o.hist.length - 1)] ?? 0;
  const mine = size(c), theirs = size(foe), had = held(w);
  if (end?.a === 1) return { k: 'crecida', v: [mine, theirs, had[me], had[foe.id]], foe: foe.id };
  if (end?.a === 2) return { k: 'extincion', v: [Math.round(c.hungry)], foe: foe.id };
  if (c.hungry >= 75 && c.hungry > w.time * 0.15) return { k: 'hambre', v: [Math.round(c.hungry), mine, theirs], foe: foe.id };
  if (door && door.n >= 5 && door.n > door.b * 0.5 && door.b < door.a) return { k: 'fuera', v: [door.n, door.b, door.a], foe: foe.id };
  if (mine < theirs * 0.8 && had[foe.id] > had[me] + 0.4) return { k: 'lugares', v: [had[foe.id], had[me], mine, theirs], foe: foe.id };
  if (mine < theirs * 0.8 || !door) return { k: 'menos', v: [mine, theirs, Math.round(c.gathered), Math.round(foe.gathered)], foe: foe.id };
  return { k: 'pocas', v: [door.a, door.b], foe: foe.id };
}
