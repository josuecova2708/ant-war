// Torneo todos contra todos en paralelo:
//   node --experimental-strip-types tools/tournament.ts [semillas] [dificultad] [limite] [semillaBase]
// Con AJUSTE=n repite n rondas y mueve el coste de cría de cada especie hacia el 50% de victorias.
// COSTES=1,1,1,1,1 multiplica los costes actuales (orden de SPECIES_IDS).
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { match } from './match.ts';
import { SPECIES, SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { BIOMES } from '../src/sim/map.ts';
import type { Difficulty } from '../src/sim/world.ts';

interface Job { a: SpeciesId; b: SpeciesId; seed: number; diff: Difficulty; limit: number; k: number[] }
type Result = ReturnType<typeof match>;
if (!isMainThread) {
  const base = SPECIES_IDS.map((s) => SPECIES[s].castes.map((c) => c.cost));
  parentPort!.on('message', (j: Job) => {
    SPECIES_IDS.forEach((s, i) => SPECIES[s].castes.forEach((c, q) => { c.cost = base[i][q] * j.k[i]; }));
    parentPort!.postMessage({ j, r: match(j.seed, BIOMES[j.seed % 3], [{ species: j.a, difficulty: j.diff }, { species: j.b, difficulty: j.diff }], j.limit) });
  });
} else {
  const seeds = +(process.argv[2] ?? 6), diff = +(process.argv[3] ?? 1) as Difficulty, limit = +(process.argv[4] ?? 1500), base = +(process.argv[5] ?? 100);
  const n = Math.max(1, Math.min(8, cpus().length - 3));
  const pool = Array.from({ length: n }, () => new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] }));
  const play = (jobs: Job[]): Promise<{ j: Job; r: Result }[]> => new Promise((ok, bad) => {
    const out: { j: Job; r: Result }[] = [], total = jobs.length;
    for (const w of pool) {
      w.removeAllListeners('message'); w.removeAllListeners('error');
      w.on('error', bad);
      w.on('message', (m: { j: Job; r: Result }) => { out.push(m); const j = jobs.pop(); if (j) w.postMessage(j); else if (out.length === total) ok(out); });
      const j = jobs.pop(); if (j) w.postMessage(j);
    }
  });
  const round = async (k: number[], from: number): Promise<number[]> => {
    const jobs: Job[] = [], t0 = Date.now();
    // Cada semilla se juega con ambos lados cambiados.
    for (const a of SPECIES_IDS) for (const b of SPECIES_IDS) if (a !== b) for (let s = 0; s < seeds; s++) jobs.push({ a, b, seed: from + s, diff, limit, k });
    const res = await play(jobs), cell: Record<string, number> = {};
    for (const { j, r } of res) { const key = r.winner === 0 ? j.a + j.b : j.b + j.a; cell[key] = (cell[key] ?? 0) + 1; }
    const total = res.length, decided = res.filter((q) => q.r.decided).length, mins = res.reduce((s, q) => s + q.r.time, 0) / total / 60;
    const rate = SPECIES_IDS.map((a) => SPECIES_IDS.reduce((s, b) => s + (a === b ? 0 : cell[a + b] ?? 0), 0) / (seeds * 8));
    console.log(`${total} partidas, dificultad ${diff}, ${n} hilos, ${((Date.now() - t0) / 1000).toFixed(0)} s. Con reina muerta: ${decided} (${((100 * decided) / total).toFixed(0)}%), media ${mins.toFixed(1)} min. Lado A: ${((100 * res.filter((q) => q.r.winner === 0).length) / total).toFixed(0)}%`);
    console.log(['', ...SPECIES_IDS.map((s) => s.slice(0, 6)), 'TOTAL'].map((s) => s.padStart(11)).join(''));
    SPECIES_IDS.forEach((a, i) => console.log([a, ...SPECIES_IDS.map((b) => (a === b ? '-' : `${Math.round((100 * (cell[a + b] ?? 0)) / (seeds * 2))}%`)), `${(100 * rate[i]).toFixed(1)}%`].map((s) => s.padStart(11)).join('')));
    return rate;
  };
  let k = (process.env.COSTES ?? '1,1,1,1,1').split(',').map(Number);
  const turns = +(process.env.AJUSTE ?? 0);
  if (!turns) await round(k, base);
  for (let t = 0; t < turns; t++) {
    const rate = await round(k, base + t * seeds);
    k = k.map((v, i) => v * Math.exp((0.55 / Math.sqrt(1 + t * 0.6)) * (rate[i] - 0.5)));
    console.log(`Ronda ${t + 1}: COSTES=${k.map((v) => v.toFixed(3)).join(',')}`);
  }
  process.exit(0);
}
