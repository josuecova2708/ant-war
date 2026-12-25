// Comprueba que la dificultad escala: node --experimental-strip-types tools/levels.ts [semillas]
// Enfrenta a cada especie contra sí misma con niveles contiguos, cambiando de lado.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { match } from './match.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { BIOMES } from '../src/sim/map.ts';
import type { Difficulty } from '../src/sim/world.ts';

interface Job { s: SpeciesId; seed: number; lo: Difficulty; hi: Difficulty; flip: boolean }
if (!isMainThread) {
  parentPort!.on('message', (j: Job) => {
    const [a, b] = j.flip ? [j.hi, j.lo] : [j.lo, j.hi];
    const r = match(j.seed, BIOMES[j.seed % 3], [{ species: j.s, difficulty: a }, { species: j.s, difficulty: b }], 900);
    parentPort!.postMessage({ j, win: (r.winner === 0) === j.flip, decided: r.decided });
  });
} else {
  const seeds = +(process.argv[2] ?? 3), jobs: Job[] = [];
  for (const s of SPECIES_IDS) for (let k = 0; k < seeds; k++) for (const [lo, hi] of [[0, 1], [1, 2]] as [Difficulty, Difficulty][]) for (const flip of [false, true]) jobs.push({ s, seed: 700 + k, lo, hi, flip });
  const total = jobs.length, n = Math.max(1, Math.min(8, cpus().length - 3)), win: Record<string, number[]> = {}, t0 = Date.now();
  let done = 0;
  for (let i = 0; i < n; i++) {
    const w = new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] });
    const next = (): void => { const j = jobs.pop(); if (j) w.postMessage(j); };
    w.on('error', (e) => { console.error(e); process.exit(1); });
    w.on('message', ({ j, win: ok }: { j: Job; win: boolean }) => {
      for (const key of [`${j.lo}<${j.hi} total`, `${j.lo}<${j.hi} ${j.s}`]) { win[key] ??= [0, 0]; win[key][0] += ok ? 1 : 0; win[key][1]++; }
      if (++done < total) { next(); return; }
      console.log(`${total} partidas, ${((Date.now() - t0) / 1000).toFixed(0)} s. Victorias del nivel más alto:`);
      for (const k of Object.keys(win).sort()) console.log(`  ${k.padEnd(18)} ${win[k][0]}/${win[k][1]}  ${((100 * win[k][0]) / win[k][1]).toFixed(0)}%`);
      process.exit(0);
    });
    next();
  }
}
