import type { Colony, World } from './world.ts';
import { dcos, dsin, datan2, len } from './math.ts';
import { strikeBlock } from './war.ts';
import { known, visible } from './lore.ts';
import { perkById } from './perks.ts';
import type { Place } from './wild.ts';
import type { SpeciesId } from './species.ts';

/**
 * IA de colonia. Usa las mismas órdenes que el jugador (mezcla de castas, pintura con reserva limitada y habilidad)
 * y solo conoce lo que han visto sus hormigas: fuentes, presas, rivales y dónde están. La dificultad cambia ritmo y criterio, no las reglas.
 */
export interface Brain {
  next: number;
  attacking: boolean;
  target: number;
  sinceAttack: number;
  /** Desde cuándo se está reuniendo la columna; 0 si no hay ninguna. */
  since: number;
  /** Segundo a partir del cual puede volver a atacar. */
  rest: number;
  /** Próxima salida de exploradoras y cuántas van. */
  look: number; looks: number;
  /** Estilo al que tiende: 0 crecer, 1 guerra, -1 sin decidir. */
  style: number;
  /** Lugar al que ha mandado gente, desde cuándo, y cuándo puede volver a intentarlo. */
  post: number; postT: number; postAt: number;
  /** Distancias al destino de la mudanza en curso. */
  route: Float32Array | null;
}
export const newBrain = (): Brain => ({ next: 60, attacking: false, target: -1, sinceAttack: 0, since: 0, rest: 0, look: 40, looks: 0, style: -1, post: 0, postT: 0, postAt: 45, route: null });

interface Level { every: number; trails: number; edge: number; first: number; ability: number; /** Probabilidad de atacar por dos lados. */ pincer: number; /** Segundos entre asaltos. */ rest: number; /** Segundos entre salidas de exploradoras. */ scout: number; /** Segundos entre salidas a tomar un lugar. */ errand: number }
const LEVELS: Level[] = [
  { every: 9, trails: 1, edge: 1.7, first: 500, ability: 0.35, pincer: 0, rest: 110, scout: 60, errand: 90 },
  { every: 4.5, trails: 2, edge: 1.15, first: 430, ability: 0.75, pincer: 0.4, rest: 70, scout: 32, errand: 40 },
  { every: 2, trails: 3, edge: 0.95, first: 320, ability: 1, pincer: 0.8, rest: 45, scout: 20, errand: 18 },
];

/** Mezclas en paz y en guerra, en el orden de castas de cada especie. */
export const MIXES: Record<SpeciesId, { grow: number[]; war: number[] }> = {
  atta: { grow: [8, 1, 3], war: [7, 3, 2] },
  eciton: { grow: [8, 1, 2], war: [8, 3, 1] },
  solenopsis: { grow: [9, 1], war: [8, 3] },
  paraponera: { grow: [5, 2], war: [4, 4] },
  oecophylla: { grow: [8, 1, 2], war: [8, 3, 1] },
};

export function army(w: World, c: Colony): number {
  let s = 0;
  c.sp.castes.forEach((k, i) => {
    const part = k.role === 'guard' ? 1 : k.role === 'forage' ? 0.75 * c.sp.courage : 0;
    // Raíz de vida por daño: aproxima el valor en combate de grupos (ley lineal con números).
    s += w.colonies[c.id].pop[i] * part * Math.sqrt((w.hpOf(c, i) * k.dmg) / k.cd);
  });
  return s * (1 + c.sp.mobMax * 0.7);
}

export function think(w: World, c: Colony): void {
  const b = c.brain;
  if (w.tick < b.next) return;
  const L = LEVELS[c.difficulty];
  b.next = w.tick + Math.round(L.every * 20 * w.rng.range(0.85, 1.15));
  const t = w.time, me = c.nests[0];

  // Objetivo militar: la rival más cercana a pie entre las que ya encontró.
  let foe: Colony | null = null, fd = 1e9;
  for (const o of w.colonies) if (o !== c && o.alive && c.intel[o.id].nest) {
    const d = c.home[w.cell(c.intel[o.id].x, c.intel[o.id].y)];
    if (d < fd) { fd = d; foe = o; }
  }
  if (c.offer) choose(w, c);
  campaign(w, c, foe, fd, L);
  explore(w, c, L);

  const wantWar = b.attacking || t > L.first * 0.6 || c.alarm > 0 || !!c.threat;
  let mix = MIXES[c.species][wantWar ? 'war' : 'grow'];
  // Para pagar una obra la colonia deja de poner huevos un rato.
  const save = !b.attacking && c.cd <= 0 && c.brood.length > 3 && c.difficulty > 0 && c.food < w.abilityCost(c) + 8
    && ((c.species === 'atta' && c.gardens < 6 && c.fungus > w.gardenCap(c) * 0.85) || (c.species === 'oecophylla' && c.nests.length < 5 && w.popOf(c) > 25 + c.nests.length * 22));
  if (save) mix = mix.map(() => 0);
  if (mix.some((v, i) => v !== c.mix[i])) w.commands.push({ t: 'mix', col: c.id, mix: mix.slice() });

  // Rastros hacia las mejores fuentes conocidas.
  {
    const list = w.sources
      .map((s) => ({ s, d: c.home[w.cell(s.x + (s.prop >= 0 ? 1.4 : 0), s.y)] / 10 }))
      .filter(({ s, d }) => s.max > 0 && s.amount > 8 && c.sp.diet[s.kind] > 0 && (s.seen >> c.id) & 1 && d < 95)
      .map(({ s, d }) => ({ s, v: (Math.min(s.amount, 70) * c.sp.diet[s.kind]) / (d + 14) }))
      .sort((p, q) => q.v - p.v || p.s.x - q.s.x)
      .slice(0, L.trails);
    for (const { s } of list) if (c.paint > 22) route(w, c, s.x + (s.prop >= 0 ? 1.4 : 0), s.y, 0, 4);
  }

  if (c.difficulty > 0) {
    // Marca de peligro alrededor de una araña que esté cazando a las suyas.
    for (const p of w.prey) if (p.kind === 'arana' && p.moving === 2 && visible(w, c, p.x, p.y) && c.paint > 60 && c.home[w.cell(p.x, p.y)] < 420) {
      w.commands.push({ t: 'paint', col: c.id, ch: 2, x0: p.x - 1.5, y0: p.y, x1: p.x + 1.5, y1: p.y });
    }
  }
  if (c.cd <= 0 && w.rng.chance(L.ability)) useAbility(w, c, foe, me);
}

/** Elige sobre todo dentro de su estilo; la fácil elige al azar. */
function choose(w: World, c: Colony): void {
  const b = c.brain, list = c.offer!.map((id) => perkById(c.species, id)!);
  if (b.style < 0) b.style = w.rng.int(2);
  const fit = list.filter((p) => p.style === b.style), pick = c.difficulty > 0 && fit.length && w.rng.chance(0.85) ? fit : list;
  w.commands.push({ t: 'adapt', col: c.id, id: pick[w.rng.int(pick.length)].id });
}
/** Fuerza que se le calcula a una rival con lo último que se vio de ella. */
export function guess(w: World, c: Colony, o: Colony): number {
  return army(w, o) * Math.min(1.5, c.intel[o.id].pop / Math.max(1, w.popOf(o)));
}
/** Exploradoras hacia lo desconocido: primero donde es probable que esté la rival, luego al azar. */
export function explore(w: World, c: Colony, L: { scout: number }): void {
  const b = c.brain;
  if (c.scout || w.open || w.time < b.look || w.popOf(c) < 12) return;
  const blind = w.colonies.some((o) => o !== c && o.alive && !c.intel[o.id].nest), n = w.map.n, me = c.nests[0];
  b.look = w.time + L.scout * (blind ? 1 : 3);
  for (let t = 0; t < 24; t++) {
    const far = blind && t < 6 && b.looks < 2, x = far ? n - me.x + w.rng.range(-9, 9) : w.rng.range(10, n - 10), y = far ? n - me.y + w.rng.range(-9, 9) : w.rng.range(10, n - 10);
    if (!w.pass(x, y) || c.home[w.cell(x, y)] >= 1e8 || (known(w, c, x, y) && !(!blind && t > 12))) continue;
    b.looks++; w.commands.push({ t: 'scout', col: c.id, x, y });
    return;
  }
}
/** Valor en combate de las que ya esperan en las marcas. */
export function gathered(w: World, c: Colony): number {
  let s = 0;
  for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && (w.ord[i] === 1 || w.ord[i] === 2)) {
    const f = c.flags[w.ord[i] - 1], k = c.sp.castes[w.caste[i]];
    if (f && len(w.x[i] - f.x, w.y[i] - f.y) < 7) s += Math.sqrt((w.hpOf(c, w.caste[i]) * k.dmg) / k.cd);
  }
  return s * (1 + c.sp.mobMax * 0.7);
}
/** Punto de reunión fuera del alcance del nido rival, girado `turn` radianes respecto a la línea entre las dos colonias. */
export function stage(w: World, c: Colony, foe: Colony, turn: number, r = 30): { x: number; y: number } | null {
  const k = c.intel[foe.id], p = k.nest ? k : foe.nests[0], me = c.nests[0], a0 = datan2(me.y - p.y, me.x - p.x) + turn;
  for (let q = 0; q < 14; q++) {
    const a = a0 + (q % 2 ? 1 : -1) * ((q + 1) >> 1) * 0.16, d = r + (q % 3) * 2.5, x = p.x + dcos(a) * d, y = p.y + dsin(a) * d;
    if (w.pass(x, y) && w.pass(x + 1.5, y) && w.pass(x, y + 1.5) && c.home[w.cell(x, y)] < 1e8) return { x, y };
  }
  return null;
}
/**
 * Guerra: reunir lejos de la rival, salir todas a la vez y volver si sale mal. Antes las tropas llegaban de una en una por el rastro
 * y morían en la puerta; esperar no ayudaba porque esperaban dentro del alcance de las defensoras.
 */
function campaign(w: World, c: Colony, foe: Colony | null, fd: number, L0: Level): void {
  // Cada adaptación de guerra la hace fiarse más de sus fuerzas; quien crece espera a ser más grande.
  const fierce = c.perks.reduce((s, id) => s + (perkById(c.species, id)?.style ?? 0), 0), L = { ...L0, edge: L0.edge * (1 - 0.07 * fierce), first: L0.first * (c.brain.style === 1 ? 0.9 : 1) };
  const b = c.brain, t = w.time, me = c.nests[0], go = (k: Parameters<World['commands']['push']>[0]): void => { w.commands.push(k); };
  const clear = (): void => { for (let k = c.flags.length - 1; k >= 0; k--) go({ t: 'unrally', col: c.id, k }); b.since = 0; };
  if (c.strike) {
    const s = c.strike, o = w.colonies[s.foe];
    // Se retira si la columna se deshace sin haber herido a la reina.
    if (c.difficulty > 0 && s.left < s.sent * 0.35 && o.queenHp > o.sp.queenHp * 0.35) { go({ t: 'retreat', col: c.id }); b.rest = t + L.rest; clear(); b.attacking = false; }
    return;
  }
  if (b.attacking && !b.since) { b.attacking = false; b.rest = t + L.rest; clear(); }
  // Defensa: las guerreras vuelven a la puerta cuando viene una columna.
  const home = c.flags.length === 1 && len(c.flags[0].x - me.x, c.flags[0].y - me.y) < 8;
  if (c.threat && c.difficulty > 0 && (c.threat.eta >= 0 || !b.since)) {
    if (!home) { clear(); go({ t: 'rally', col: c.id, k: 0, x: me.x + 3, y: me.y + 1 }); b.attacking = false; b.post = 0; b.rest = Math.max(b.rest, t + 12); }
    return;
  }
  if (home && !b.since) clear();
  if (b.post) { if (errand(w, c, L)) return; clear(); }
  if (!foe || fd >= 1e8 || c.emig) { if (!b.since && !c.emig) errand(w, c, L); if (b.since) { clear(); b.attacking = false; } return; }
  const def = guess(w, c, foe) + 26;
  if (!b.since) {
    if (t < L.first || t < b.rest || c.food < 12 || army(w, c) < def * L.edge * 0.75) { errand(w, c, L); return; }
    const two = w.rng.chance(L.pincer), p = stage(w, c, foe, two ? -0.85 : 0), q = two ? stage(w, c, foe, 0.85) : null;
    if (!p) return;
    clear(); go({ t: 'rally', col: c.id, k: 0, x: p.x, y: p.y });
    if (q) go({ t: 'rally', col: c.id, k: 1, x: q.x, y: q.y });
    b.since = t; b.attacking = true; b.target = foe.id;
    return;
  }
  const got = gathered(w, c), n = c.flags.reduce((s, f) => s + f.n, 0), all = c.flags.reduce((s, f) => s + f.called, 0), wait = t - b.since;
  if (strikeBlock(w, c, foe.id)) { if (wait > 70) { clear(); b.attacking = false; b.rest = t + L.rest; } return; }
  if (got > def * L.edge && (n >= all * 0.8 || wait > 45)) { go({ t: 'assault', col: c.id, foe: foe.id }); b.since = 0; return; }
  // Si no llega la fuerza prevista, sale con lo que hay o se deja para luego.
  if (wait > 75) { if (got > def * L.edge * 0.65) go({ t: 'assault', col: c.id, foe: foe.id }); else { clear(); b.attacking = false; b.rest = t + L.rest * 0.6; } b.since = 0; }
}

/** Lugares neutrales que merece la pena tomar ahora, del más cercano al más lejano. El vuelo y el cadáver tienen prioridad. */
export function wanted(w: World, c: Colony): Place[] {
  const far = (p: Place): number => c.home[w.cell(p.x, p.y)] / 10 - (p.kind === 'vuelo' || p.kind === 'cadaver' ? 60 : 0);
  return w.places.filter((p) => p.owner !== c.id && w.time > p.from - 16 && p.until - w.time > 12 && (p.from > 0 || known(w, c, p.x, p.y)) && far(p) < 130).sort((a, b) => far(a) - far(b));
}
/** Manda a la columna a tomar un lugar y la recoge cuando ya es suyo. Devuelve si hay una salida en curso. */
function errand(w: World, c: Colony, L: Level): boolean {
  const b = c.brain, t = w.time;
  if (b.post) {
    const p = w.places.find((q) => q.id === b.post);
    if (p && p.owner !== c.id && t - b.postT < 48) return true;
    b.post = 0; b.postAt = t + L.errand;
    for (let k = c.flags.length - 1; k >= 0; k--) w.commands.push({ t: 'unrally', col: c.id, k });
    return false;
  }
  if (t < b.postAt || w.popOf(c) < 14) return false;
  const p = wanted(w, c)[0];
  if (!p) return false;
  b.post = p.id; b.postT = t;
  for (let k = c.flags.length - 1; k >= 0; k--) w.commands.push({ t: 'unrally', col: c.id, k });
  w.commands.push({ t: 'rally', col: c.id, k: 0, x: p.x, y: p.y });
  return true;
}

/** Pinta un camino desde un punto hasta el nido, pagando la misma reserva que el jugador. */
export function route(w: World, c: Colony, x: number, y: number, ch: number, min: number): void {
  let i = w.cell(x, y);
  if (c.home[i] >= 1e9) {
    let best = 1e9;
    for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) { const j = w.cell(x + ox, y + oy); if (c.home[j] < best) { best = c.home[j]; i = j; } }
    if (best >= 1e9) return;
    x = (i % w.map.n) + 0.5; y = ((i / w.map.n) | 0) + 0.5;
  }
  const a = c.ph[ch], pts: [number, number][] = [[x, y]];
  let weak = 0;
  for (let k = 0; k < 220; k++) {
    const j = w.cell(x, y);
    if (c.home[j] < 14) break;
    if (a[j] < min) weak++;
    x += c.fx[j] * 0.8; y += c.fy[j] * 0.8;
    if (k % 6 === 5) pts.push([x, y]);
  }
  pts.push([x, y]);
  if (weak < pts.length * 1.5) return;
  // Del nido hacia fuera: si la reserva se agota, queda el tramo útil. Mientras haya huecos no se repasa lo que aún huele,
  // porque si no la pintura se gasta cerca de casa y el rastro nunca llega a un destino lejano.
  const gaps = pts.some(([px, py]) => a[w.cell(px, py)] < min), need = gaps ? min : min * 2;
  for (let k = pts.length - 1; k > 0; k--) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k - 1];
    if (a[w.cell(x1, y1)] < need) w.commands.push({ t: 'paint', col: c.id, ch, x0, y0, x1, y1 });
  }
}

export function useAbility(w: World, c: Colony, foe: Colony | null, me: { x: number; y: number }): void {
  const go = (x: number, y: number): void => { if (!w.abilityBlock(c, x, y)) w.commands.push({ t: 'ability', col: c.id, x, y }); };
  switch (c.sp.ability.key) {
    case 'jardin':
      if (c.fungus > w.gardenCap(c) * 0.8 && c.food > 64) go(me.x, me.y);
      break;
    case 'ponzona': {
      let f = 0;
      for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && (w.st[i] === 4 || w.st[i] === 7)) f++;
      if (f > 5 || c.invaders > 2) go(me.x, me.y);
      break;
    }
    case 'tejer': {
      if (c.food < w.abilityCost(c) + 5) break;
      let best = -1, bv = 1e9;
      w.map.props.forEach((p, i) => {
        if (p.kind !== 'arbusto') return;
        const d = c.home[w.cell(p.x + 1.6, p.y + 1.6)];
        if (d < bv && !c.nests.some((q) => q.prop === i)) { bv = d; best = i; }
      });
      if (best >= 0) go(w.map.props[best].x, w.map.props[best].y);
      break;
    }
    case 'emigrar': {
      if (c.food < 25 && w.time < 60) break;
      // El vivac sigue a la caza y, con ventaja, se acerca a la rival.
      let bx = 0, by = 0, bv = -1e9;
      const here = value(w, c, me.x, me.y, foe);
      for (let k = 0; k < 14; k++) {
        const x = w.rng.range(12, w.map.n - 12), y = w.rng.range(12, w.map.n - 12);
        if (c.home[w.cell(x, y)] > 480) continue;
        const v = value(w, c, x, y, foe);
        if (v > bv) { bv = v; bx = x; by = y; }
      }
      if (bv > here + 14) go(bx, by);
      break;
    }
    case 'balsa': {
      for (const s of w.sources) if (s.max > 0 && s.amount > 50 && c.sp.diet[s.kind] > 0 && c.home[w.cell(s.x, s.y)] >= 1e9 && len(s.x - me.x, s.y - me.y) < 70 && ashore(w, c, s.x, s.y)) { go(s.x + 0.2, s.y + 0.2); return; }
      if (foe && c.brain.attacking && c.home[w.cell(foe.nests[0].x, foe.nests[0].y)] >= 1e9) go(foe.nests[0].x + 3, foe.nests[0].y);
      break;
    }
  }
}

/** Hay terreno explorado cerca de ese punto: desde la orilla se huele la otra. */
function ashore(w: World, c: Colony, x: number, y: number): boolean {
  for (let k = 0; k < 16; k++) if (known(w, c, x + dcos(k * 0.785) * (k > 7 ? 16 : 8), y + dsin(k * 0.785) * (k > 7 ? 16 : 8))) return true;
  return false;
}
function value(w: World, c: Colony, x: number, y: number, foe: Colony | null): number {
  let v = 0;
  for (const s of w.sources) if (s.max > 0 && (s.seen >> c.id) & 1) { const d = len(s.x - x, s.y - y); if (d < 32) v += (s.amount * c.sp.diet[s.kind] * (1 - d / 32)) / 3; }
  for (const p of w.prey) if (known(w, c, p.x, p.y)) { const d = len(p.x - x, p.y - y); if (d < 32) v += p.kind === 'arana' ? -8 : 14 * (1 - d / 32); }
  if (foe && c.brain.attacking) v += Math.max(0, 60 - len(foe.nests[0].x - x, foe.nests[0].y - y)) * 0.8;
  return v;
}
