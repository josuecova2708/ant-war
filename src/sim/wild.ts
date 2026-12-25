import { heightAt } from './map.ts';
import { Rng, clamp, len } from './math.ts';
import { HARVEST, ST } from './world.ts';
import type { Colony, World } from './world.ts';
import { PLACE_ORDER, tell } from './story.ts';

/**
 * Lo que pasa en la selva sin que nadie lo ordene: lugares que se disputan, eventos anunciados y el final de la temporada.
 * Todo se avisa antes y siempre hay algo que hacer al respecto con las órdenes de siempre.
 */
export type PlaceKind = 'termitas' | 'nectar' | 'cadaver' | 'vuelo';
export interface Place {
  id: number; kind: PlaceKind; x: number; y: number; r: number;
  /** Colonia que lo tiene, la que lo está tomando y cuánto le falta (0 a 1). */
  owner: number; by: number; hold: number;
  /** Peso de cada colonia dentro del círculo. */
  n: number[];
  /** Comida que le queda, o -1 si no se agota. */
  left: number;
  /** Desde cuándo rinde y hasta cuándo dura. */
  from: number; until: number;
}
export type OmenKind = 'vuelo' | 'aranas' | 'sequia' | 'crecida' | 'cadaver' | 'final';
export interface Omen { kind: OmenKind; /** Segundo en que empieza y en que acaba. */ at: number; until: number; x: number; y: number; on: boolean }

/** Segundos de aviso antes de cada evento. */
export const NOTICE = 28;
/** Aviso y comienzo de la gran crecida que cierra la temporada. */
export const SEASON = { warn: 600, start: 690 };
const LASTS: Record<OmenKind, number> = { vuelo: 42, aranas: 55, sequia: 50, crecida: 36, cadaver: 30, final: 9999 };
/** Comida por segundo que da cada lugar a quien lo tiene. En el vuelo se reparte entre las presentes. */
export const YIELD: Record<PlaceKind, number> = { termitas: 0.75, nectar: 0.4, cadaver: 2.6, vuelo: 3.4 };
/** Peso mínimo para tomar un lugar: una soldado cuenta doble. */
export const FOOTHOLD = 4;
/** Con el árbol de néctar toda la colonia corre algo más. */
export const SWEET = 1.12;

const newPlace = (w: World, kind: PlaceKind, x: number, y: number, r: number): Place => ({ id: ++w.placeId, kind, x, y, r, owner: -1, by: -1, hold: 0, n: w.colonies.map(() => 0), left: -1, from: 0, until: 1e9 });

/** Punto abierto a distancia parecida de todas las colonias. Si `mid`, cerca del centro. */
function spot(w: World, rng: Rng, mid: boolean, away: { x: number; y: number }[]): { x: number; y: number } | null {
  const n = w.map.n;
  let best: { x: number; y: number } | null = null, bv = 1e9;
  for (let t = 0; t < 260; t++) {
    const x = rng.range(14, n - 14), y = rng.range(14, n - 14);
    if (!w.pass(x, y) || heightAt(w.map, x, y) < w.map.floodWater + 0.15) continue;
    if (![[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([a, b]) => w.pass(x + a, y + b))) continue;
    if (w.map.props.some((p) => len(p.x - x, p.y - y) < p.r + 3) || away.some((p) => len(p.x - x, p.y - y) < 26)) continue;
    const d = w.colonies.filter((c) => c.alive).map((c) => c.home[w.cell(x, y)] / 10);
    if (d.some((v) => v > 400 || v < 26)) continue;
    const lo = Math.min(...d), hi = Math.max(...d), c = len(x - n / 2, y - n / 2);
    const v = (hi - lo) * 1.5 + lo * 0.25 + (mid ? c * 1.2 : c < 24 ? 60 : 0);
    if (v < bv) { bv = v; best = { x, y }; }
  }
  return best;
}
export function plantPlaces(w: World): void {
  const rng = new Rng(w.setup.seed ^ 0x3c6ef372), at: { x: number; y: number }[] = [], n = w.map.n;
  const both = (kind: PlaceKind, p: { x: number; y: number }): void => { for (const [x, y] of [[p.x, p.y], [n - p.x, n - p.y]]) if (w.pass(x, y)) { at.push({ x, y }); w.places.push(newPlace(w, kind, x, y, 6.5)); } };
  const mid = spot(w, rng, true, at);
  if (mid) {
    // Un solo árbol si queda a mitad de camino; si no, dos simétricos para no regalarlo.
    const d = w.colonies.map((c) => c.home[w.cell(mid.x, mid.y)] / 10);
    if (Math.max(...d) - Math.min(...d) < 12) { at.push(mid); w.places.push(newPlace(w, 'nectar', mid.x, mid.y, 6.5)); } else both('nectar', mid);
  }
  const side = spot(w, rng, false, at);
  if (side) both('termitas', side);
  w.nextOmen = 120;
}

/** Dos veces por segundo. */
export function stepWild(w: World, dt: number): void {
  presence(w);
  for (const c of w.colonies) c.sweet = 1;
  for (let i = w.places.length - 1; i >= 0; i--) {
    const p = w.places[i];
    if (w.time > p.until || p.left === 0) { w.places.splice(i, 1); continue; }
    if (w.time < p.from) continue;
    if (p.kind === 'vuelo') share(w, p, dt); else hold(w, p, dt);
  }
  schedule(w);
  if (w.omen?.on) act(w, w.omen, dt);
}
/** Lo que cuenta una hormiga para tomar un lugar. Las de hormiga bala, enormes y pocas, valen por tres. */
const heft = (c: Colony, k: number): number => (c.sp.castes[k].role === 'guard' ? 2 : 1) * (c.species === 'paraponera' ? 3 : 1);
function presence(w: World): void {
  for (const p of w.places) p.n.fill(0);
  if (w.places.length) for (let i = 0; i < w.hi; i++) if (w.outside(i) && w.st[i] !== ST.LOST) for (const p of w.places) {
    if (len(w.x[i] - p.x, w.y[i] - p.y) < p.r) p.n[w.col[i]] += heft(w.colonies[w.col[i]], w.caste[i]);
  }
}
function pay(w: World, c: Colony, v: number): void {
  if (!c.human) v *= HARVEST[c.difficulty];
  c.food = Math.min(Math.max(c.food, w.foodCap(c)), c.food + v); c.gathered += v; c.income += v * 0.03; c.xp += v * 0.3;
}
function share(w: World, p: Place, dt: number): void {
  const all = p.n.reduce((a, b) => a + b, 0);
  if (all) w.colonies.forEach((c, i) => { if (c.alive && p.n[i]) pay(w, c, YIELD.vuelo * dt * (p.n[i] / Math.max(all, 5))); });
}
function hold(w: World, p: Place, dt: number): void {
  // Manda quien tiene mayoría clara; si están igualadas, no cambia nada.
  let top = 0;
  p.n.forEach((v, i) => { if (v > p.n[top]) top = i; });
  const rest = p.n.reduce((a, b, i) => a + (i === top ? 0 : b), 0);
  if (p.n[top] >= FOOTHOLD && p.n[top] > rest * 1.5 && top !== p.owner) {
    const v = (dt / 7) * clamp(p.n[top] / 8, 0.7, 1.8);
    if (p.by !== top) { p.hold -= v * 2; if (p.hold <= 0) { p.hold = 0; p.by = top; } } else p.hold += v;
    if (p.hold >= 1) {
      const was = p.owner;
      p.owner = top; p.hold = 0; p.by = -1; w.colonies[top].xp += 8;
      w.emitTake(p.x, p.y, top, was);
      tell(w, 'lugar', top, was, PLACE_ORDER.indexOf(p.kind), 0, 0, String(p.id));
    }
  } else if (p.hold > 0) p.hold = Math.max(0, p.hold - dt / 12);
  const c = w.colonies[p.owner];
  if (!c) return;
  if (!c.alive) { p.owner = -1; return; }
  if (p.kind === 'nectar') c.sweet = SWEET;
  // En la sequía los lugares siguen dando, y valen el doble.
  let v = YIELD[p.kind] * dt * (w.omen?.on && w.omen.kind === 'sequia' ? 2 : 1);
  if (p.left >= 0) { v = Math.min(v, p.left); p.left -= v; if (p.left < 0.01) p.left = 0; }
  pay(w, c, v);
}
function schedule(w: World): void {
  // En el tutorial y la portada no hay sobresaltos.
  if (w.setup.calm) return;
  const o = w.omen, t = w.time;
  if (o) {
    if (!o.on && t >= o.at) { o.on = true; begin(w, o); w.note('event', o.x, o.y, -1); }
    if (o.on && t >= o.until) { w.omen = null; w.nextOmen = t + w.rng.range(38, 52); }
    return;
  }
  if (w.season && t >= SEASON.warn) { announce(w, 'final', SEASON.start); return; }
  if (t < w.nextOmen || (w.season && t > SEASON.warn - 95)) return;
  if (!w.bag.length) {
    w.bag = ['vuelo', 'aranas', 'sequia', 'crecida', 'cadaver'];
    for (let i = w.bag.length - 1; i > 0; i--) { const j = w.rng.int(i + 1); [w.bag[i], w.bag[j]] = [w.bag[j], w.bag[i]]; }
  }
  announce(w, w.bag.pop()!, t + NOTICE);
}
function announce(w: World, kind: OmenKind, at: number): void {
  const o: Omen = { kind, at, until: at + LASTS[kind], x: -1, y: -1, on: false };
  if (kind === 'vuelo' || kind === 'cadaver') {
    const p = spot(w, w.rng, false, w.places);
    if (!p) { w.nextOmen = w.time + 5; return; }
    o.x = p.x; o.y = p.y;
    const q = newPlace(w, kind, p.x, p.y, kind === 'vuelo' ? 9 : 6.5);
    q.from = at; q.until = kind === 'vuelo' ? o.until : at + 150; q.left = kind === 'cadaver' ? 210 : -1;
    w.places.push(q);
  }
  w.omen = o;
  w.note('omen', o.x, o.y, -1);
}
function begin(w: World, o: Omen): void {
  if (o.kind === 'aranas') for (const c of w.colonies) if (c.alive) for (let k = 0; k < 2; k++) w.prowl(c, o.until);
}
function act(w: World, o: Omen, dt: number): void {
  if (o.kind === 'sequia') for (const s of w.sources) if (s.regen > 0) s.amount = Math.max(0, s.amount - s.max * 0.012 * dt);
  if (o.kind !== 'final' || w.time < o.at + 12) return;
  // El agua entra en los nidos. La colonia más fuerte achica mejor: cae antes la más débil.
  const live = w.colonies.filter((c) => c.alive), top = Math.max(...live.map((c) => w.score(c)), 1);
  for (const c of live) {
    if (w.over) return;
    c.queenHp -= (c.sp.queenHp / (55 + 95 * (w.score(c) / top))) * dt;
    if (c.queenHp <= 0) w.drown(c);
  }
}
