import { SPECIES_IDS } from '../sim/species.ts';
import type { SpeciesId } from '../sim/species.ts';
import type { Biome } from '../sim/map.ts';
import type { ColonySetup, Difficulty, WorldSetup } from '../sim/world.ts';

/** Expedición: cinco mapas seguidos. Lo elegido se conserva y cada mapa añade menos cartas y más problemas. */
export interface Run { seed: number; species: SpeciesId; stage: number; perks: string[]; /** Repeticiones que quedan. */ spare: number; times: number[] }
interface Stage { name: string; biome: Biome; diff: Difficulty; foes: number; picks: number; /** Tamaño inicial de cada rival. */ scale: number; food: number; spiders: number; text: string }

export const STAGES: Stage[] = [
  { name: 'La fundación', biome: 'selva', diff: 0, foes: 1, picks: 3, scale: 1, food: 0, spiders: 1, text: 'Una rival tranquila. Es el mapa que más adaptaciones da: tres.' },
  { name: 'Tierra abierta', biome: 'claro', diff: 1, foes: 1, picks: 2, scale: 1, food: 0, spiders: 1, text: 'Poco sitio donde esconderse y mucha presa suelta.' },
  { name: 'La orilla', biome: 'ribera', diff: 1, foes: 1, picks: 1, scale: 1.4, food: 40, spiders: 2, text: 'La rival llegó antes y ya tiene más obreras.' },
  { name: 'La gran lluvia', biome: 'ribera', diff: 2, foes: 1, picks: 1, scale: 1, food: 0, spiders: 2, text: 'Una rival difícil, con el agua cerca de todas partes.' },
  { name: 'Dos frentes', biome: 'selva', diff: 1, foes: 2, picks: 1, scale: 1.1, food: 0, spiders: 2, text: 'Dos colonias a la vez. También pelean entre ellas: aprovéchalo.' },
];
export const newRun = (species: SpeciesId, seed: number): Run => ({ seed, species, stage: 0, perks: [], spare: 1, times: [] });

/** El mapa y las rivales salen de la semilla de la expedición: la misma semilla da el mismo viaje. */
export function runSetup(r: Run): WorldSetup {
  const s = STAGES[r.stage], order = SPECIES_IDS.filter((q) => q !== r.species);
  let h = (r.seed * 2654435761) >>> 0;
  for (let i = order.length - 1; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const j = (h >>> 8) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const foes: ColonySetup[] = [];
  for (let k = 0; k < s.foes; k++) foes.push({ species: order[(r.stage + k) % order.length], difficulty: s.diff, scale: s.scale, ...(s.food ? { food: s.food + 60 } : {}) });
  return { seed: 1 + ((r.seed * 7 + r.stage * 101) % 99991), biome: s.biome, spiders: s.spiders, colonies: [{ species: r.species, human: true, perks: r.perks.slice(), picks: s.picks }, ...foes] };
}
/** Pasa al mapa siguiente con lo elegido hasta ahora. Devuelve si la expedición ha terminado. */
export function advance(r: Run, perks: string[], time: number): boolean { r.perks = perks.slice(); r.times.push(Math.round(time)); r.stage++; return r.stage >= STAGES.length; }
