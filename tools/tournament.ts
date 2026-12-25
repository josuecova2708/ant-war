// Torneo todos contra todos en paralelo: node --experimental-strip-types tools/tournament.ts [semillas] [dificultad] [limite]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { match } from './match.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { BIOMES } from '../src/sim/map.ts';
import type { Difficulty } from '../src/sim/world.ts';

interface Job { a: SpeciesId; b: SpeciesId; seed: number }
if (!isMainThread) {
  const { diff, limit } = workerData as { diff: Difficulty; limit: number };
  parentPort!.on('message', (j: Job) => {
    const r = match(j.seed, BIOMES[j.seed % 3], [{ species: j.a, difficulty: diff }, { species: j.b, difficulty: diff }], limit);
    parentPort!.postMessage({ j, r });
  });
} else {
  const seeds = +(process.argv[2] ?? 6), diff = +(process.argv[3] ?? 1) as Difficulty, limit = +(process.argv[4] ?? 1500), base = +(process.argv[5] ?? 100);
  const jobs: Job[] = [];
  // Cada semilla se juega con ambos lados cambiados.
  for (const a of SPECIES_IDS) for (const b of SPECIES_IDS) if (a !== b) for (let s = 0; s < seeds; s++) jobs.push({ a, b, seed: base + s });
  const total = jobs.length, t0 = Date.now();
  const wins: Record<string, number> = {}, games: Record<string, number> = {}, cell: Record<string, number> = {};
  let done = 0, decided = 0, time = 0, sideA = 0;
  const n = Math.max(1, Math.min(8, cpus().length - 3));
  const finish = (): void => {
    console.log(`${total} partidas, dificultad ${diff}, ${n} hilos, ${((Date.now() - t0) / 1000).toFixed(0)} s. Con reina muerta: ${decided} (${((100 * decided) / total).toFixed(0)}%), media ${(time / total / 60).toFixed(1)} min. Lado A: ${((100 * sideA) / total).toFixed(0)}%`);
    console.log(['', ...SPECIES_IDS.map((s) => s.slice(0, 6)), 'TOTAL'].map((s) => s.padStart(11)).join(''));
    for (const a of SPECIES_IDS) console.log([a, ...SPECIES_IDS.map((b) => (a === b ? '-' : `${Math.round((100 * (cell[a + b] ?? 0)) / (seeds * 2))}%`)), `${((100 * (wins[a] ?? 0)) / games[a]).toFixed(1)}%`].map((s) => s.padStart(11)).join(''));
    process.exit(0);
  };
  for (let k = 0; k < n; k++) {
    const w = new Worker(new URL(import.meta.url), { workerData: { diff, limit }, execArgv: ['--experimental-strip-types', '--no-warnings'] });
    const next = (): void => { const j = jobs.pop(); if (j) w.postMessage(j); };
    w.on('error', (e) => { console.error(e); process.exit(1); });
    w.on('message', ({ j, r }: { j: Job; r: ReturnType<typeof match> }) => {
      const win = r.winner === 0 ? j.a : j.b, lose = r.winner === 0 ? j.b : j.a;
      games[j.a] = (games[j.a] ?? 0) + 1; games[j.b] = (games[j.b] ?? 0) + 1;
      if (r.winner === 0) sideA++;
      wins[win] = (wins[win] ?? 0) + 1; cell[win + lose] = (cell[win + lose] ?? 0) + 1;
      if (r.decided) decided++;
      time += r.time;
      if (++done === total) finish(); else next();
    });
    next();
  }
}
