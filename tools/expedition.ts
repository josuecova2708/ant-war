// El bot competente juega expediciones completas: hasta dónde llega y cuánto tarda.
//   node --experimental-strip-types tools/expedition.ts [expediciones por especie] [semilla base]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { World } from '../src/sim/world.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { STAGES, advance, newRun, runSetup } from '../src/ui/expedition.ts';
import { newMem, playBot } from './bots.ts';

interface Job { s: SpeciesId; seed: number }
interface Res { j: Job; stage: number; tries: boolean[][]; mins: number; perks: number }
function travel(j: Job): Res {
  const r = newRun(j.s, j.seed), tries: boolean[][] = STAGES.map(() => []);
  let mins = 0;
  while (r.stage < STAGES.length) {
    const w = new World(runSetup(r)), c = w.colonies[0], m = newMem();
    // Al repetir un mapa el bot haría lo mismo: empieza a decidir un poco después para que no sea la misma partida.
    m.next += (1 - r.spare) * 37;
    while (!w.over && c.alive && w.time < 1500) { playBot('competente', w, c, m); w.step(); w.events.length = 0; }
    const win = c.alive && w.winner === 0;
    mins += w.time / 60; tries[r.stage].push(win);
    if (win) advance(r, c.perks, w.time); else if (r.spare > 0) r.spare--; else break;
  }
  return { j, stage: r.stage, tries, mins, perks: r.perks.length };
}
if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(travel(j)));
else {
  const per = +(process.argv[2] ?? 6), base = +(process.argv[3] ?? 40), jobs: Job[] = [], out: Res[] = [], t0 = Date.now();
  for (const s of SPECIES_IDS) for (let k = 0; k < per; k++) jobs.push({ s, seed: base + k });
  const total = jobs.length, n = Math.max(1, Math.min(8, cpus().length - 3));
  await new Promise<void>((ok, bad) => {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] });
      const next = (): void => { const j = jobs.pop(); if (j) w.postMessage(j); else void w.terminate(); };
      w.on('error', bad); w.on('message', (r: Res) => { out.push(r); if (out.length === total) ok(); next(); }); next();
    }
  });
  console.log(`${total} expediciones del bot competente, ${((Date.now() - t0) / 1000).toFixed(0)} s de cálculo`);
  STAGES.forEach((s, i) => { const all = out.flatMap((r) => r.tries[i]), won = all.filter(Boolean).length; console.log(`${i + 1}. ${s.name.padEnd(18)} victorias ${String(won).padStart(3)}/${String(all.length).padEnd(3)} ${all.length ? Math.round((100 * won) / all.length) : 0}%`); });
  console.log(`Completas: ${out.filter((r) => r.stage === STAGES.length).length}/${total}. Mapas superados de media: ${(out.reduce((s, r) => s + r.stage, 0) / total).toFixed(1)}. Minutos por expedición: ${(out.reduce((s, r) => s + r.mins, 0) / total).toFixed(0)}`);
  for (const s of SPECIES_IDS) console.log(`  ${s.padEnd(11)} ${out.filter((r) => r.j.s === s).map((r) => r.stage).join(' ')}`);
}
