import { ST } from './world.ts';
import type { Colony, World } from './world.ts';
import { clamp, datan2, len } from './math.ts';
import { tell } from './story.ts';

/**
 * Reunión y asalto. El jugador y la IA dejan marcas de reclutamiento; las guerreras acuden solas y salen juntas al dar la orden.
 * Nadie elige qué hormiga va: depende de su casta y de su temple.
 */
export interface Flag { x: number; y: number; /** Ya reunidas. */ n: number; /** De camino o reunidas. */ called: number }
export interface Strike {
  foe: number; x: number; y: number; t: number; sent: number; left: number;
  /** Lado del nido desde el que sale cada columna, y cuántas han entrado. */
  gx: number[]; gy: number[]; gn: number[]; pincer: boolean; back: boolean;
}
export interface Threat { foe: number; x: number; y: number; n: number; /** Segundos hasta el nido, o -1 si aún se está reuniendo. */ eta: number; t: number }

/** Orden que sigue cada hormiga. 1 y 2: acudir a esa marca. 3 y 4: asaltar desde ella. 5: explorar. */
export const raiding = (o: number): boolean => o === 3 || o === 4;
export const ORD = { FREE: 0, FLAG: 1, STRIKE: 3, SCOUT: 5 } as const;
/** Parte de las forrajeras que acude además de las soldado. */
export const LEVY: Record<string, number> = { atta: 0.12, eciton: 0.55, solenopsis: 0.35, paraponera: 0.4, oecophylla: 0.35 };
/** Mínimo para salir: menos no es un grupo. */
export const MIN_STRIKE = 4;

export const newStrike = (foe: number, x: number, y: number): Strike => ({ foe, x, y, t: 0, sent: 0, left: 0, gx: [0, 0], gy: [0, 0], gn: [0, 0], pincer: false, back: false });

export function setFlag(w: World, c: Colony, k: number, x: number, y: number): void {
  if (!w.pass(x, y)) return;
  const i = Math.min(k, c.flags.length, 1), f = c.flags[i];
  if (f) { f.x = x; f.y = y; f.n = 0; } else c.flags.push({ x, y, n: 0, called: 0 });
  w.warField(c, i);
}
export function dropFlag(w: World, c: Colony, k: number): void {
  if (!c.flags[k]) return;
  c.flags.splice(k, 1);
  // Quien iba a la marca retirada vuelve a su vida; la otra conserva a las suyas aunque cambie de número.
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id) {
    const o = w.ord[i];
    if (o === ORD.FLAG + k) w.release(i);
    else if (o === ORD.FLAG + 1 && k === 0) w.ord[i] = ORD.FLAG;
  }
  c.flags.forEach((_, q) => w.warField(c, q));
}
/** Motivo por el que no se puede asaltar, o cadena vacía. */
export function strikeBlock(w: World, c: Colony, foe: number): string {
  const o = w.colonies[foe];
  if (!o?.alive) return 'No hay a quién asaltar';
  if (!c.intel[foe].nest) return 'Aún no habéis encontrado su nido';
  if (c.strike) return 'Ya hay un asalto en marcha';
  if (!c.flags.length) return 'Marca antes un punto de reunión';
  if (c.flags.reduce((s, f) => s + f.n, 0) < MIN_STRIKE) return 'Todavía hay muy pocas reunidas';
  return '';
}
export function launch(w: World, c: Colony, foe: number): void {
  if (strikeBlock(w, c, foe)) return;
  const p = w.colonies[foe].nests[0], s = c.strike = newStrike(foe, p.x, p.y);
  c.flags.forEach((f, k) => { s.gx[k] = f.x - p.x; s.gy[k] = f.y - p.y; });
  w.warField(c, 2);
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id) {
    const k = w.ord[i] - ORD.FLAG, f = c.flags[k];
    if (!f || w.st[i] === ST.INSIDE || len(w.x[i] - f.x, w.y[i] - f.y) > gatherR(f) + 3) continue;
    w.ord[i] = ORD.STRIKE + k; w.st[i] = ST.MARCH; w.timer[i] = 0; s.sent++;
  }
  s.left = s.sent;
  w.note('launch', p.x, p.y, c.id);
  tell(w, 'sale', c.id, foe, s.sent);
}
/** Las que quedan sueltan la presa y vuelven a su marca, o al nido si ya no hay marca. */
export function retreat(w: World, c: Colony): void {
  const s = c.strike;
  if (!s) return;
  const p = w.colonies[s.foe].nests[0];
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && raiding(w.ord[i])) {
    if (w.st[i] === ST.INVADE) w.eject(i, p.x, p.y);
    const k = Math.min(w.ord[i] - ORD.STRIKE, c.flags.length - 1);
    if (k < 0) { w.release(i); if (w.st[i] !== ST.INSIDE) { w.st[i] = ST.FLEE; w.timer[i] = 6; } continue; }
    // Durante unos segundos solo corren: no se paran a pelear con quien las persigue.
    w.ord[i] = ORD.FLAG + k; w.st[i] = ST.MARCH; w.timer[i] = 7;
  }
  c.strike = null;
  w.note('retreat', p.x, p.y, c.id);
  tell(w, 'retirada', c.id, s.foe);
}
export const gatherR = (f: Flag): number => 2 + 0.32 * Math.sqrt(f.called + 4);

/** Dos veces por segundo: recuento, seguimiento del blanco y aviso de columnas que vienen. */
export function stepWar(w: World, c: Colony, dt: number): void {
  for (const f of c.flags) { f.n = 0; f.called = 0; }
  const s = c.strike;
  let left = 0, ready = 0, away = 0;
  if (c.flags.length || s) for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && w.ord[i]) {
    const o = w.ord[i];
    if (o === ORD.SCOUT) continue;
    if (o >= ORD.STRIKE) { left++; continue; }
    const f = c.flags[o - ORD.FLAG];
    if (!f) { w.release(i); continue; }
    f.called++;
    if (w.st[i] === ST.INSIDE) { if (w.hp[i] > c.sp.castes[w.caste[i]].hp * 0.5) ready++; } else away++;
    if (len(w.x[i] - f.x, w.y[i] - f.y) < gatherR(f) + 1.5) f.n++;
  }
  // Las reclutadas salen en cuadrillas: de una en una caían por el camino. Si la marca está en la puerta no hace falta esperar.
  c.muster += dt; c.door = Math.max(0, c.door - dt);
  if (ready && c.door <= 0) {
    const me = c.nests[0], near = c.flags.every((f) => len(f.x - me.x, f.y - me.y) < 14);
    if (near || ready >= Math.max(5, away * 0.35) || c.muster > 14) { c.door = 2.5; c.muster = 0; }
  }
  if (s) {
    s.t += dt; s.left = left;
    const p = w.colonies[s.foe].nests[0];
    if (!w.colonies[s.foe].alive || left === 0) endStrike(w, c);
    else if (len(p.x - s.x, p.y - s.y) > 1.5) { s.x = p.x; s.y = p.y; w.warField(c, 2); }
  }
  c.threat = lookout(w, c, c.threat);
}
function endStrike(w: World, c: Colony): void {
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && raiding(w.ord[i])) {
    const k = Math.min(w.ord[i] - ORD.STRIKE, c.flags.length - 1);
    if (k < 0) w.release(i); else { w.ord[i] = ORD.FLAG + k; if (w.st[i] === ST.INVADE) w.st[i] = ST.MARCH; }
  }
  c.strike = null;
}

/** Una columna reunida huele de lejos: se avisa al juntarse cerca, no cuando ya está en la puerta. */
const SMELL = 58;
function lookout(w: World, c: Colony, old: Threat | null): Threat | null {
  const me = c.nests[0];
  let best: Threat | null = null;
  for (const o of w.colonies) if (o !== c && o.alive) {
    const s = o.strike;
    if (s && s.foe === c.id) {
      // Se mide la que va más adelantada de la columna.
      let d = 1e9, n = 0, bx = 0, by = 0;
      for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === o.id && raiding(w.ord[i])) { n++; const q = len(w.x[i] - me.x, w.y[i] - me.y); if (q < d) { d = q; bx = w.x[i]; by = w.y[i]; } }
      if (n && (!best || best.eta < 0)) best = { foe: o.id, x: bx, y: by, n, eta: Math.round(d / marchSpeed(o)), t: w.time };
    }
    if (best) continue;
    for (const f of o.flags) if (f.n >= 3 && len(f.x - me.x, f.y - me.y) < SMELL + c.mods.sight * 4 && len(f.x - me.x, f.y - me.y) < len(f.x - o.nests[0].x, f.y - o.nests[0].y)) best = { foe: o.id, x: f.x, y: f.y, n: f.n, eta: -1, t: w.time };
  }
  if (best && (!old || (old.eta < 0 && best.eta >= 0))) w.note('warn', best.x, best.y, c.id);
  if (best && old) best.t = old.t;
  return best;
}
/** La columna va al paso de la más lenta: llegan todas a la vez. */
export function marchSpeed(c: Colony): number {
  let v = 99;
  c.sp.castes.forEach((k, i) => { if (k.role === 'guard' || (k.role === 'forage' && i === 0)) v = Math.min(v, k.speed); });
  return v * c.mods.march;
}
/**
 * Dos columnas que salen de lados separados dividen a las defensoras, si las dos consiguen entrar.
 * Cuenta el lado de las marcas, que es lo que se ve y se decide: en la boca del nido todas las rutas ya se han juntado.
 */
export function breach(w: World, c: Colony, i: number): void {
  const s = c.strike;
  if (!s || !raiding(w.ord[i])) return;
  s.gn[w.ord[i] - ORD.STRIKE]++;
  if (!s.pincer && c.mods.fan && s.sent >= 12 && s.gn[0] + s.gn[1] >= 5) { s.pincer = true; w.note('pincer', s.x, s.y, c.id); }
  if (s.pincer || s.gn[0] < 3 || s.gn[1] < 3) return;
  const a = datan2(s.gy[0], s.gx[0]), b = datan2(s.gy[1], s.gx[1]);
  let q = Math.abs(a - b);
  if (q > 3.14159) q = 6.28318 - q;
  if (q > 1.1) { s.pincer = true; w.note('pincer', s.x, s.y, c.id); }
}
/** Probabilidad de que una asaltante llegue hasta la reina: crece si dentro quedan pocas defensoras o están divididas. */
export const reachQueen = (def: number, inv: number, pincer: boolean): number => clamp(Math.max(pincer ? 0.38 : 0.2, 1 - def / (1.2 * inv + 0.01)), 0, 1);
