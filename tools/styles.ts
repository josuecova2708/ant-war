// ¿Hay dos estilos viables por especie? Partidas espejo de la IA normal: crecer contra guerra, con los lados cambiados.
// También cuenta con qué frecuencia gana quien lleva cada adaptación.
// Con SOLAS=1 mide cada adaptación por separado: una colonia la lleva desde el principio y su espejo no lleva ninguna.
//   node --experimental-strip-types tools/styles.ts [semillas] [primera semilla] [especies separadas por coma]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { World } from '../src/sim/world.ts';
import { BIOMES } from '../src/sim/map.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { PERKS, modsOf } from '../src/sim/perks.ts';

interface Job { s: SpeciesId; seed: number; first: number; perk?: string }
interface Res { win: number; perks: string[][]; time: number }
function play(j: Job): Res {
  const w = new World({ seed: j.seed, biome: BIOMES[j.seed % 3], plain: !!j.perk, colonies: [{ species: j.s }, { species: j.s }] });
  w.colonies[0].brain.style = j.first; w.colonies[1].brain.style = 1 - j.first;
  if (j.perk) { const c = w.colonies[j.first]; c.perks = [j.perk]; c.mods = modsOf(j.s, c.perks); }
  while (!w.over && w.time < 1200) { w.step(); w.events.length = 0; }
  return { win: w.over ? w.winner : w.score(w.colonies[0]) > w.score(w.colonies[1]) ? 0 : 1, perks: w.colonies.map((c) => c.perks), time: w.time };
}
if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage({ j, r: play(j) }));
else {
  const n = +(process.argv[2] ?? 20), base = +(process.argv[3] ?? 500), jobs: Job[] = [], out: { j: Job; r: Res }[] = [];
  const ids = (process.argv[4]?.split(',') ?? SPECIES_IDS) as SpeciesId[], solo = !!process.env.SOLAS;
  if (solo) { for (const p of PERKS) if (ids.includes(p.sp)) for (let k = 0; k < n; k++) jobs.push({ s: p.sp, seed: base + (k >> 1), first: k % 2, perk: p.id }); }
  else for (const s of ids) for (let k = 0; k < n; k++) for (const first of [0, 1]) jobs.push({ s, seed: base + k, first });
  const total = jobs.length;
  const report = (): void => {
    for (const s of ids) {
      if (solo) { console.log(`${s}: ${PERKS.filter((p) => p.sp === s).map((p) => `${p.style ? 'G' : 'C'} ${p.id} ${out.filter((q) => q.j.perk === p.id && q.j.s === s && q.r.win === q.j.first).length}/${n}`).join(' | ')}`); continue; }
      const g = out.filter((q) => q.j.s === s), war = g.filter((q) => (q.r.win === 0 ? q.j.first : 1 - q.j.first) === 1).length;
      const rate = PERKS.filter((p) => p.sp === s).map((p) => { let a = 0, b = 0; for (const { r } of g) r.perks.forEach((l, i) => { if (l.includes(p.id)) { b++; if (r.win === i) a++; } }); return `${p.style ? 'G' : 'C'} ${p.id} ${Math.round((100 * a) / Math.max(1, b))}% (${b})`; });
      console.log(`${s}: guerra gana ${war}/${g.length}; elecciones por colonia ${(g.reduce((t, q) => t + q.r.perks[0].length + q.r.perks[1].length, 0) / g.length / 2).toFixed(1)}; ${(g.reduce((t, q) => t + q.r.time, 0) / g.length / 60).toFixed(1)} min\n   ${rate.join(' | ')}`);
    }
  };
  for (let i = 0; i < Math.max(1, Math.min(8, cpus().length - 3)); i++) {
    const w = new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] });
    const next = (): void => { const j = jobs.shift(); if (j) w.postMessage(j); };
    w.on('error', (e) => { console.error(e); process.exit(1); });
    w.on('message', (m: { j: Job; r: Res }) => { out.push(m); if (out.length === total) { report(); process.exit(0); } next(); });
    next();
  }
}
