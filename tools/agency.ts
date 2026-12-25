// ¿Cuánto influye quien juega? Partidas espejo entre un bot con órdenes de jugador y la IA.
//   node --experimental-strip-types tools/agency.ts [partidas por bot] [dificultad] [límite s] [primera semilla] [bots separados por coma]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { World } from '../src/sim/world.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { BIOMES } from '../src/sim/map.ts';
import type { Difficulty } from '../src/sim/world.ts';
import { BOT_IDS, newMem, playBot } from './bots.ts';
import type { BotId } from './bots.ts';

interface Job { bot: BotId; s: SpeciesId; seed: number; diff: Difficulty; limit: number; trace?: boolean }
interface Res { win: boolean; alive: boolean; queen: boolean; time: number; food: number; calm: number; /** Tramo más largo sin combate, evento ni decisión. */ gap: number; picks: number[]; took: number; drowned: boolean; /** Segundos entre el primer aviso y la primera intrusa. */ lead: number[]; raids: number }

/** Sucesos que ocupan a quien juega, además de las bajas. */
const LIVE = new Set<string>(['launch', 'retreat', 'warn', 'found', 'offer', 'take']), SKY = new Set<string>(['omen', 'event']);

function play(j: Job): Res {
  const w = new World({ seed: j.seed, biome: BIOMES[j.seed % 3], colonies: [{ species: j.s, human: true }, { species: j.s, difficulty: j.diff }] });
  const c = w.colonies[0], o = w.colonies[1], m = newMem();
  // Tramo más largo sin bajas entre las dos colonias. No cuentan arañas, hambre ni agua.
  let last = 0, calm = 0, casualties = 0, warned = -1, raids = 0;
  const lead: number[] = [];
  let seen: unknown = null, busy = 0, gap = 0;
  const picks: number[] = [];
  let took = 0;
  // Cuentan las bajas, los avisos, los asaltos, los hallazgos, las adaptaciones y los eventos. Pintar rastros no cuenta.
  const mark = (): void => { gap = Math.max(gap, w.time - busy); busy = w.time; };
  while (!w.over && w.time < j.limit) {
    playBot(j.bot, w, c, m);
    w.step();
    if (j.trace && (w.tick % 400 === 0 || w.events.some((e) => ['launch', 'retreat', 'warn', 'pincer', 'invade', 'queen', 'offer', 'take', 'omen', 'event'].includes(e.k)))) console.log(w.time.toFixed(0).padStart(4), w.colonies.map((q) => `[${q.pop.join('/')} cría ${q.brood.length} com ${q.food.toFixed(0)} +${q.income.toFixed(1)} reina ${q.queenHp.toFixed(0)} marcas ${q.flags.map((f) => `${f.n}/${f.called}`).join(' ')}${q.strike ? ` ASALTO ${q.strike.left}/${q.strike.sent}${q.strike.pincer ? ' pinza' : ''}` : ''} inv ${q.invaders}]`).join(' '), w.events.filter((e) => !['bite', 'death', 'hatch', 'store', 'leaf', 'sting', 'hop', 'preydeath', 'alarm'].includes(e.k)).map((e) => `${e.k}${e.col}`).join(' '));
    if (c.threat && warned < 0) warned = w.time;
    // Un aviso por asalto: cuenta la primera intrusa de cada columna.
    if (o.strike && o.strike !== seen && c.invaders > 0) { seen = o.strike; lead.push(warned < 0 ? 0 : w.time - warned); }
    for (const e of w.events) {
      if (e.k === 'launch' && e.col === 0) raids++;
      if (e.k === 'offer' && e.col === 0) picks.push(w.time);
      if (SKY.has(e.k) || (LIVE.has(e.k) && (e.col === 0 || (e.k === 'take' && e.h === 0)))) mark();
      if (e.k === 'take' && e.col === 0) took++;
    }
    w.events.length = 0;
    if (!c.threat && !c.invaders) warned = -1;
    const n = c.kills + o.kills;
    if (n !== casualties) { casualties = n; mark(); calm = Math.max(calm, w.time - last); last = w.time; }
  }
  calm = Math.max(calm, w.time - last); mark();
  const win = w.over ? w.winner === 0 : w.score(c) > w.score(o);
  return { win, alive: c.alive, queen: !o.alive && !w.drowned, time: w.time, food: c.gathered, calm, gap, picks, took, drowned: w.drowned, lead, raids };
}

if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage({ j, r: play(j) }));
else if (process.env.TRAZA) {
  // TRAZA=competente,atta,300 cuenta una partida por dentro.
  const [bot, s, seed] = process.env.TRAZA.split(',');
  console.log(play({ bot: bot as BotId, s: s as SpeciesId, seed: +seed, diff: 1, limit: 900, trace: true }));
} else {
  const per = +(process.argv[2] ?? 20), diff = +(process.argv[3] ?? 1) as Difficulty, limit = +(process.argv[4] ?? 900), base = +(process.argv[5] ?? 300);
  const bots = (process.argv[6]?.split(',') ?? BOT_IDS) as BotId[], jobs: Job[] = [];
  for (const bot of bots) for (let k = 0; k < per; k++) jobs.push({ bot, s: SPECIES_IDS[k % 5], seed: base + Math.floor(k / 5), diff, limit });
  const total = jobs.length, out: { j: Job; r: Res }[] = [], t0 = Date.now();
  const med = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };
  const report = (): void => {
    console.log(`${total} partidas espejo contra IA ${diff}, límite ${limit} s, semillas desde ${base}, ${((Date.now() - t0) / 1000).toFixed(0)} s de cálculo`);
    console.table(Object.fromEntries(bots.map((b) => {
      const g = out.filter((q) => q.j.bot === b).map((q) => q.r), n = (f: (r: Res) => boolean): string => { const k = g.filter(f).length; return `${k}/${g.length} (${Math.round((100 * k) / g.length)}%)`; };
      return [b, { victorias: n((r) => r.win), 'matando a la reina': n((r) => r.win && r.queen), 'por la crecida': n((r) => r.win && r.drowned), 'viva al final': n((r) => r.alive), 'acaban antes del límite': n((r) => r.time < limit), 'min (mediana)': +(med(g.map((r) => r.time)) / 60).toFixed(1), 'comida (media)': Math.round(g.reduce((s, r) => s + r.food, 0) / g.length), 'tramo sin bajas s': Math.round(med(g.map((r) => r.calm))), 'tramo vacío s': Math.round(med(g.map((r) => r.gap))), elecciones: +(g.reduce((s, r) => s + r.picks.length, 0) / g.length).toFixed(1), 'lugares tomados': +(g.reduce((s, r) => s + r.took, 0) / g.length).toFixed(1), 'asaltos propios': +(g.reduce((s, r) => s + r.raids, 0) / g.length).toFixed(1), 'aviso previo s': Math.round(med(g.flatMap((r) => r.lead))) }];
    })));
    console.log('Victorias por especie:');
    console.table(Object.fromEntries(bots.map((b) => [b, Object.fromEntries(SPECIES_IDS.map((s) => { const g = out.filter((q) => q.j.bot === b && q.j.s === s); return [s, `${g.filter((q) => q.r.win).length}/${g.length}`]; }))])));
  };
  for (let i = 0; i < Math.max(1, Math.min(9, cpus().length - 3)); i++) {
    const w = new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] });
    const next = (): void => { const j = jobs.shift(); if (j) w.postMessage(j); };
    w.on('error', (e) => { console.error(e); process.exit(1); });
    w.on('message', (m: { j: Job; r: Res }) => { out.push(m); if (out.length === total) { report(); process.exit(0); } next(); });
    next();
  }
}
