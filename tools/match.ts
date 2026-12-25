import { World } from '../src/sim/world.ts';
import type { ColonySetup } from '../src/sim/world.ts';
import type { Biome } from '../src/sim/map.ts';

export interface Result { winner: number; time: number; decided: boolean; pops: number[]; ms: number; ticks: number }
export function match(seed: number, biome: Biome, colonies: ColonySetup[], limit = 1200, trace = 0): Result {
  const w = new World({ seed, biome, colonies }), t0 = performance.now();
  while (!w.over && w.time < limit) {
    w.step(); w.events.length = 0;
    if (trace && w.tick % (trace * 20) === 0) console.log(`${w.time.toFixed(0)}s`, w.colonies.map((c) => `${c.species} pob=${c.pop.join('/')} cria=${c.brood.length} dentro=${c.inside} com=${c.food.toFixed(0)} +${c.income.toFixed(2)} hoja=${c.leaves.toFixed(0)} hongo=${c.fungus.toFixed(0)} reina=${c.queenHp.toFixed(0)} inv=${c.invaders} k=${c.kills} nidos=${c.nests.length} ${c.brain.attacking ? 'ATACA' : ''}`).join(' | '));
  }
  const s = w.colonies.map((c) => w.score(c));
  return { winner: w.over ? w.winner : s.indexOf(Math.max(...s)), time: w.time, decided: w.over, pops: w.colonies.map((c) => w.popOf(c)), ms: performance.now() - t0, ticks: w.tick };
}
if (process.argv[1]?.endsWith('match.ts')) {
  const [, , a = 'atta', b = 'atta', seed = '1', biome = 'selva', diff = '1'] = process.argv;
  const d = +diff as 0 | 1 | 2;
  const r = match(+seed, biome as Biome, [{ species: a as 'atta', difficulty: d }, { species: b as 'atta', difficulty: d }], 1200, 60);
  console.log(r, `${(r.ms / r.ticks).toFixed(3)} ms/paso`);
}
