import type { Colony, World } from './world.ts';
import { len } from './math.ts';
import type { SpeciesId } from './species.ts';

/**
 * IA de colonia. Usa las mismas órdenes que el jugador (mezcla de castas, pintura con reserva limitada y habilidad)
 * y solo conoce las fuentes que sus hormigas ya encontraron. La dificultad cambia ritmo y criterio, no las reglas.
 */
export interface Brain {
  next: number;
  attacking: boolean;
  target: number;
  sinceAttack: number;
  /** Distancias al destino de la mudanza en curso. */
  route: Float32Array | null;
}
export const newBrain = (): Brain => ({ next: 60, attacking: false, target: -1, sinceAttack: 0, route: null });

interface Level { every: number; trails: number; edge: number; patience: number; first: number; ability: number }
const LEVELS: Level[] = [
  { every: 9, trails: 1, edge: 2.3, patience: 900, first: 330, ability: 0.35 },
  { every: 4.5, trails: 2, edge: 1.6, patience: 620, first: 200, ability: 0.75 },
  { every: 2, trails: 3, edge: 1.3, patience: 480, first: 130, ability: 1 },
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
    s += w.colonies[c.id].pop[i] * part * Math.sqrt((k.hp * k.dmg) / k.cd);
  });
  return s * (1 + c.sp.mobMax * 0.7);
}

export function think(w: World, c: Colony): void {
  const b = c.brain;
  if (w.tick < b.next) return;
  const L = LEVELS[c.difficulty];
  b.next = w.tick + Math.round(L.every * 20 * w.rng.range(0.85, 1.15));
  const t = w.time, me = c.nests[0];

  // Objetivo militar: la rival más cercana a pie.
  let foe: Colony | null = null, fd = 1e9;
  for (const o of w.colonies) if (o !== c && o.alive) {
    const d = Math.min(...o.nests.map((p) => c.home[w.cell(p.x, p.y)]));
    if (d < fd) { fd = d; foe = o; }
  }
  const mine = army(w, c);
  if (foe && fd < 1e8) {
    const def = army(w, foe) * 1.15 + 26, edge = L.edge * Math.max(0.55, 1 - Math.max(0, t - L.first) / (L.patience * 2.2));
    if (!b.attacking && t > L.first && mine > def * edge && c.food > 15 && !c.emig) { b.attacking = true; b.target = foe.id; }
    if (b.attacking && (mine < def * edge * 0.5 || c.invaders > 6)) b.attacking = false;
  } else b.attacking = false;

  const wantWar = b.attacking || t > L.first * 0.8 || c.alarm > 0;
  let mix = MIXES[c.species][wantWar ? 'war' : 'grow'];
  // Para pagar una obra la colonia deja de poner huevos un rato.
  const save = !b.attacking && c.cd <= 0 && c.brood.length > 3 && c.difficulty > 0 && c.food < c.sp.ability.cost + 8
    && ((c.species === 'atta' && c.gardens < 6 && c.fungus > c.gardens * 45 * 0.85) || (c.species === 'oecophylla' && c.nests.length < 5 && w.popOf(c) > 25 + c.nests.length * 22));
  if (save) mix = mix.map(() => 0);
  if (mix.some((v, i) => v !== c.mix[i])) w.commands.push({ t: 'mix', col: c.id, mix: mix.slice() });

  if (b.attacking && foe) {
    const p = foe.nests.reduce((a, q) => (c.home[w.cell(q.x, q.y)] < c.home[w.cell(a.x, a.y)] ? q : a));
    if (c.paint > 40) route(w, c, p.x, p.y, 1, 9);
  }

  // Rastros hacia las mejores fuentes conocidas.
  if (!b.attacking || c.paint > 75) {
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
    for (const p of w.prey) if (p.kind === 'arana' && p.moving === 2 && c.paint > 60 && c.home[w.cell(p.x, p.y)] < 420) {
      w.commands.push({ t: 'paint', col: c.id, ch: 2, x0: p.x - 1.5, y0: p.y, x1: p.x + 1.5, y1: p.y });
    }
  }
  if (c.cd <= 0 && w.rng.chance(L.ability)) useAbility(w, c, foe, me);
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
      if (c.fungus > c.gardens * 45 * 0.8 && c.food > 64) go(me.x, me.y);
      break;
    case 'ponzona': {
      let f = 0;
      for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && (w.st[i] === 4 || w.st[i] === 7)) f++;
      if (f > 5 || c.invaders > 2) go(me.x, me.y);
      break;
    }
    case 'tejer': {
      if (c.food < 50) break;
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
      for (const s of w.sources) if (s.max > 0 && s.amount > 50 && c.sp.diet[s.kind] > 0 && c.home[w.cell(s.x, s.y)] >= 1e9 && len(s.x - me.x, s.y - me.y) < 70) { go(s.x + 0.2, s.y + 0.2); return; }
      if (foe && c.brain.attacking && c.home[w.cell(foe.nests[0].x, foe.nests[0].y)] >= 1e9) go(foe.nests[0].x + 3, foe.nests[0].y);
      break;
    }
  }
}

function value(w: World, c: Colony, x: number, y: number, foe: Colony | null): number {
  let v = 0;
  for (const s of w.sources) if (s.max > 0) { const d = len(s.x - x, s.y - y); if (d < 32) v += (s.amount * c.sp.diet[s.kind] * (1 - d / 32)) / 3; }
  for (const p of w.prey) { const d = len(p.x - x, p.y - y); if (d < 32) v += p.kind === 'arana' ? -8 : 14 * (1 - d / 32); }
  if (foe && c.brain.attacking) v += Math.max(0, 60 - len(foe.nests[0].x - x, foe.nests[0].y - y)) * 0.8;
  return v;
}
