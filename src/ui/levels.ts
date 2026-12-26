import type { World, WorldSetup } from '../sim/world.ts';

/** Objetivo medible: se cumple cuando get() alcanza need. */
export interface Goal { text: string; need: number; get(w: World, me: number): number; unit?: 'tiempo' }
export interface Level { name: string; species: string; story: string; tip: string; setup: WorldSetup; goals: Goal[]; limit?: number; done: string }

const pop: Goal['get'] = (w, me) => w.popOf(w.colonies[me]);
/** Cuentan aunque luego se pierdan. */
const taken: Goal['get'] = (w, me) => w.log.filter((q) => q.k === 'lugar' && q.col === me).length;

/** Cinco capítulos, uno por especie; cada uno gira en torno a lo que esa especie hace distinto. */
export const LEVELS: Level[] = [
  {
    name: 'Un jardín bajo tierra', species: 'atta',
    story: 'La reina trajo un trozo de hongo en la boca. De ese trozo tiene que salir comida para todas.',
    tip: 'Lleva el rastro de comida hasta un arbusto y cría jardineras para el hongo. Con unas pocas soldados y la marca de Ataque puedes quedarte un tronco con termitas.',
    setup: { season: false, seed: 7, biome: 'selva', hour: 0.3, spiders: 0, storms: 0.6, colonies: [{ species: 'atta', human: true }, { species: 'solenopsis', difficulty: 0, scale: 0.4 }] },
    goals: [{ text: 'Hormigas en la colonia', need: 90, get: pop }, { text: 'Jardines de hongo', need: 2, get: (w, me) => w.colonies[me].gardens }, { text: 'Lugares tomados', need: 1, get: taken }],
    limit: 720, done: 'El hongo ya no cabe en una sola cámara.',
  },
  {
    name: 'La otra orilla', species: 'solenopsis',
    story: 'Las lluvias partieron el territorio. La fruta quedó en una isla y nadie más sabe cruzar.',
    tip: 'Usa la balsa viva y toca la isla. Mientras flota, las que esperan en la orilla preparan el siguiente viaje.',
    setup: { season: false, seed: 4, biome: 'ribera', hour: 0.3, spiders: 0, storms: 2, colonies: [{ species: 'solenopsis', human: true }, { species: 'atta', difficulty: 0, scale: 0.7 }] },
    goals: [{ text: 'Viajes en balsa', need: 6, get: (w, me) => w.colonies[me].trips }, { text: 'Comida reunida', need: 1000, get: (w, me) => Math.floor(w.colonies[me].gathered) }],
    limit: 780, done: 'La isla ya es parte del territorio.',
  },
  {
    name: 'Nidos de seda', species: 'oecophylla',
    story: 'Una columna de legionarias baja por la ladera. Un solo nido no aguantará; varios, quizá sí.',
    tip: 'Tejer un nido cuesta 45 de comida. Cerca de cualquiera de ellos tus obreras golpean más y aguantan más.',
    setup: { season: false, seed: 16, biome: 'selva', hour: 0.3, spiders: 1, colonies: [{ species: 'oecophylla', human: true, scale: 1.2 }, { species: 'eciton', difficulty: 0 }] },
    goals: [{ text: 'Nidos de hojas en pie', need: 4, get: (w, me) => w.colonies[me].nests.filter((n) => n.build >= 1).length }, { text: 'Resiste', need: 480, unit: 'tiempo', get: (w) => Math.floor(w.time) }],
    done: 'La columna sigue de largo. Los arbustos son tuyos.',
  },
  {
    name: 'La columna', species: 'eciton',
    story: 'Quedarse quieta es pasar hambre. La colonia entera camina, y el suelo se vacía a su paso.',
    tip: 'Emigra hacia donde haya presas, caza y vuelve a moverte cuando termine la fase sedentaria.',
    setup: { season: false, seed: 9, biome: 'claro', hour: 0.28, spiders: 1, prey: 16, colonies: [{ species: 'eciton', human: true }, { species: 'paraponera', difficulty: 0 }] },
    goals: [{ text: 'Presas cazadas', need: 30, get: (w, me) => w.colonies[me].hunted }, { text: 'Mudanzas del vivac', need: 4, get: (w, me) => w.colonies[me].moves }],
    limit: 720, done: 'Detrás queda un claro en silencio.',
  },
  {
    name: 'Pocas contra muchas', species: 'paraponera',
    story: 'Dos colonias quieren el mismo árbol. Son cientos. Las tuyas caben en una rama.',
    tip: 'De noche tus obreras son más rápidas. Reúnelas con la marca de Ataque, asalta con ponzoña y retíralas si la columna se deshace: reponer una cuesta mucho.',
    setup: { season: false, seed: 23, biome: 'selva', hour: 0.55, spiders: 1, colonies: [{ species: 'paraponera', human: true, scale: 2.4 }, { species: 'solenopsis', difficulty: 0 }, { species: 'atta', difficulty: 0 }] },
    goals: [{ text: 'Reinas rivales caídas', need: 2, get: (w, me) => w.colonies.filter((c) => c.id !== me && !c.alive).length }],
    done: 'Al amanecer solo quedan huellas grandes.',
  },
];

export type Verdict = 'sigue' | 'gana' | 'pierde';
export function judge(l: Pick<Level, 'goals' | 'limit'>, w: World, me: number): Verdict {
  if (!w.colonies[me].alive) return 'pierde';
  if (l.goals.every((g) => g.get(w, me) >= g.need)) return 'gana';
  if (l.limit && w.time >= l.limit) return 'pierde';
  return w.over && w.winner !== me ? 'pierde' : 'sigue';
}
