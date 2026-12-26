import { Rng, clamp, datan2, dcos, dsin, len, smooth, wrapAngle, PI } from './math.ts';
import { generateMap, heightAt, newSource } from './map.ts';
import type { Biome, MapData, Source } from './map.ts';
import { FOOD_KINDS, SPECIES } from './species.ts';
import type { Species, SpeciesId } from './species.ts';
import { think, newBrain } from './ai.ts';
import type { Brain } from './ai.ts';
import { LEVY, ORD, breach, dropFlag, gatherR, launch, marchSpeed, raiding, reachQueen, retreat, setFlag, stepWar } from './war.ts';
import type { Flag, Strike, Threat } from './war.ts';
import { SCOUTS, fogSide, newIntel, stepLore } from './lore.ts';
import type { Intel, Scout } from './lore.ts';
import { NO_MODS, adapt, modsOf, offer } from './perks.ts';
import type { Mods } from './perks.ts';
import { plantPlaces, stepWild } from './wild.ts';
import type { Omen, OmenKind, Place } from './wild.ts';
import { tell, tellBreach, tellInside } from './story.ts';
import type { Beat } from './story.ts';

export const HZ = 20;
export const DT = 1 / HZ;
export const MAX_ANTS = 2600;
export const DAY = 260;

export const ST = { INSIDE: 0, SEARCH: 1, RETURN: 2, HARVEST: 3, FIGHT: 4, FLEE: 5, PATROL: 6, INVADE: 7, RAFT: 8, LOST: 9, MARCH: 10 } as const;
export const CH = { FOOD: 0, ATTACK: 1, DANGER: 2 } as const;
export type Difficulty = 0 | 1 | 2;

export interface Brood { c: number; p: number }
export interface Nest { x: number; y: number; hp: number; maxHp: number; prop: number; build: number }
export interface Raft { x: number; y: number; lx: number; ly: number; tx: number; ty: number; phase: number; t: number; life: number; n: number }
export interface Colony {
  id: number; species: SpeciesId; sp: Species; human: boolean; alive: boolean;
  difficulty: Difficulty; brain: Brain;
  food: number; mix: number[]; brood: Brood[]; layT: number; queenHp: number;
  nests: Nest[];
  ph: Float32Array[]; home: Float32Array; fx: Float32Array; fy: Float32Array; homeDirty: boolean;
  paint: number; pop: number[]; inside: number; invaders: number; alarm: number;
  leaves: number; fungus: number; gardens: number;
  venom: number; cd: number; emig: { x: number; y: number; t: number } | null; statary: number;
  raft: Raft | null;
  kills: number; lost: number; gathered: number; hatched: number; income: number; hist: number[];
  starve: number;
  /** Segundos que ha pasado sin comida. */
  hungry: number;
  /** Hazañas que cuentan para la campaña. */
  hunted: number; moves: number; trips: number;
  flags: Flag[]; strike: Strike | null; threat: Threat | null;
  /** Cuadrillas: segundos desde la última salida, y tiempo que la boca sigue abierta para las reclutadas. */
  muster: number; door: number;
  /** Nidos con los que se calculó el olor colonial: durante una mudanza van un poco por detrás. */
  seeds: [number, number][];
  fog: Float32Array; intel: Intel[]; scout: Scout | null;
  /** Experiencia, hitos alcanzados, adaptaciones elegidas y las tres que esperan respuesta. */
  xp: number; level: number; perks: string[]; offer: string[] | null; mods: Mods; spare: boolean; cry: number;
  /** Bajas que le ha causado cada colonia. */
  harm: number[];
  /** Paso extra que da tener el árbol de néctar. */
  sweet: number;
}

export type PreyKind = 'oruga' | 'escarabajo' | 'saltamontes' | 'arana';
export interface Prey { id: number; kind: PreyKind; x: number; y: number; h: number; hp: number; t: number; cd: number; jump: number; stun: number; moving: number; /** Segundo en que se marcha, si vino con una invasión. */ gone?: number }
export const PREY: Record<PreyKind, { hp: number; dmg: number; cd: number; speed: number; meat: number; size: number }> = {
  oruga: { hp: 55, dmg: 0, cd: 1, speed: 0.7, meat: 26, size: 3 },
  escarabajo: { hp: 120, dmg: 4, cd: 0.8, speed: 1.4, meat: 40, size: 2.8 },
  saltamontes: { hp: 42, dmg: 0, cd: 1, speed: 1, meat: 26, size: 3 },
  arana: { hp: 210, dmg: 11, cd: 1, speed: 4.3, meat: 55, size: 3.2 },
};

export type Command =
  | { t: 'paint'; col: number; ch: number; x0: number; y0: number; x1: number; y1: number }
  | { t: 'erase'; col: number; x: number; y: number }
  | { t: 'mix'; col: number; mix: number[] }
  | { t: 'ability'; col: number; x: number; y: number }
  | { t: 'rally'; col: number; k: number; x: number; y: number }
  | { t: 'unrally'; col: number; k: number }
  | { t: 'assault'; col: number; foe: number }
  | { t: 'retreat'; col: number }
  | { t: 'scout'; col: number; x: number; y: number }
  | { t: 'adapt'; col: number; id: string };

export type EventKind = 'bite' | 'death' | 'hatch' | 'store' | 'leaf' | 'alarm' | 'queen' | 'raft' | 'nest' | 'preydeath' | 'invade' | 'ability' | 'thunder' | 'sting' | 'hop' | 'launch' | 'retreat' | 'warn' | 'pincer' | 'found' | 'offer' | 'adapt' | 'heir' | 'omen' | 'event' | 'take' | 'bring' | 'flee';
export interface GameEvent { k: EventKind; x: number; y: number; h: number; col: number; caste: number; sp: number }

export interface ColonySetup { species: SpeciesId; human?: boolean; difficulty?: Difficulty; food?: number; scale?: number; ai?: boolean; /** Adaptaciones con las que empieza y cuántas puede elegir: expedición. */ perks?: string[]; picks?: number }
export interface WorldSetup {
  seed: number; biome: Biome; colonies: ColonySetup[];
  /** Sin lluvia ni noche: tutorial y pruebas. */
  calm?: boolean;
  spiders?: number;
  prey?: number;
  /** 0..1, hora inicial. */
  hour?: number;
  storms?: number;
  /** Con niebla: cada colonia solo conoce lo que han visto sus hormigas. */
  fog?: boolean;
  /** Sin adaptaciones: partidas de formatos anteriores. */
  plain?: boolean;
  /** Sin lugares neutrales ni eventos. */
  wild?: boolean;
  /** Sin gran crecida al final: la campaña tiene sus propios límites. */
  season?: boolean;
}

export const PAINT_MAX = 100;
const PAINT_REGEN = 2.6, PAINT_COST = 0.62;
/** Lo que rinde la comida a una colonia rival en fácil, normal y difícil. A la del jugador siempre le rinde 1. */
export const HARVEST = [0.7, 0.95, 1.25];
const HCELL = 4;
const INF = 1e9;

export class World {
  setup: WorldSetup;
  map: MapData;
  rng: Rng;
  tick = 0;
  colonies: Colony[] = [];
  prey: Prey[] = [];
  preyId = 1;
  events: GameEvent[] = [];
  commands: Command[] = [];
  winner = -1;
  over = false;

  // Hormigas: estructura de arreglos.
  hi = 0;
  alive = new Uint8Array(MAX_ANTS);
  x = new Float32Array(MAX_ANTS);
  y = new Float32Array(MAX_ANTS);
  h = new Float32Array(MAX_ANTS);
  st = new Uint8Array(MAX_ANTS);
  col = new Uint8Array(MAX_ANTS);
  caste = new Uint8Array(MAX_ANTS);
  hp = new Float32Array(MAX_ANTS);
  load = new Float32Array(MAX_ANTS);
  loadKind = new Uint8Array(MAX_ANTS);
  timer = new Float32Array(MAX_ANTS);
  cd = new Float32Array(MAX_ANTS);
  stun = new Float32Array(MAX_ANTS);
  energy = new Float32Array(MAX_ANTS);
  tk = new Uint8Array(MAX_ANTS);
  tgt = new Int32Array(MAX_ANTS);
  tgen = new Uint32Array(MAX_ANTS);
  gen = new Uint32Array(MAX_ANTS);
  nest = new Uint8Array(MAX_ANTS);
  mx = new Float32Array(MAX_ANTS);
  my = new Float32Array(MAX_ANTS);
  mem = new Uint8Array(MAX_ANTS);
  side = new Int8Array(MAX_ANTS);
  ally = new Uint8Array(MAX_ANTS);
  /** Orden de grupo que sigue: ver ORD en war.ts. */
  ord = new Uint8Array(MAX_ANTS);
  /** Daño de veneno que aún le queda por sufrir. */
  dot = new Float32Array(MAX_ANTS);
  /** Posición previa al último paso, para interpolar al dibujar. */
  ox = new Float32Array(MAX_ANTS);
  oy = new Float32Array(MAX_ANTS);

  sources: Source[];
  srcCell: Int16Array;
  wet: Uint8Array;
  water: number;
  wetAt = -1;
  rain = 0;
  rainLeft = 0;
  nextRain = 0;
  storm = false;
  fruitT = 40;
  preyT = 5;
  places: Place[] = [];
  placeId = 0;
  omen: Omen | null = null;
  nextOmen = 0;
  bag: OmenKind[] = [];
  /** La última reina cayó por la crecida final y no por un asalto. */
  drowned = false;
  /** Crónica para el resumen final. */
  log: Beat[] = [];

  private hStart: Int32Array;
  private hItems = new Int32Array(MAX_ANTS);
  private hN: number;
  private insideOf: number[][] = [];
  private invadersOf: number[][] = [];

  constructor(setup: WorldSetup) {
    this.setup = setup;
    this.map = generateMap(setup.seed, setup.biome, setup.colonies.length);
    this.sources = this.map.sources;
    this.rng = new Rng(setup.seed ^ 0x5bd1e995);
    const n = this.map.n;
    this.srcCell = new Int16Array(n * n);
    this.wet = new Uint8Array(n * n);
    this.water = this.map.baseWater;
    this.hN = Math.ceil(n / HCELL);
    this.hStart = new Int32Array(this.hN * this.hN + 1);
    this.shut = new Uint8Array(this.map.n ** 2);
    this.updateWet();
    this.indexSources();
    setup.colonies.forEach((c, i) => this.addColony(c, i));
    this.nextRain = this.rng.range(80, 150);
    if (this.wild) plantPlaces(this);
    const spiders = setup.spiders ?? 1;
    for (let i = 0; i < spiders; i++) this.spawnPrey('arana');
    for (let i = 0; i < this.preyGoal(); i++) this.spawnPrey();
  }

  /** Sin niebla todo está a la vista. */
  get open(): boolean { return this.setup.fog === false; }
  get wild(): boolean { return this.setup.wild ?? !(this.setup.calm || this.setup.plain); }
  get season(): boolean { return this.wild && this.setup.season !== false; }
  get time(): number { return this.tick * DT; }
  /** Hora del día 0..1: 0.25 amanece, 0.5 mediodía, 0.75 anochece. */
  get hour(): number { return this.setup.calm ? 0.42 : ((this.setup.hour ?? 0.32) + this.time / DAY) % 1; }
  get night(): number { const h = this.hour; return 1 - smooth(0.2, 0.3, h) + smooth(0.72, 0.82, h); }
  preyGoal(): number { return this.setup.prey ?? (this.map.biome === 'claro' ? 13 : 11); }

  emitTake(x: number, y: number, by: number, from: number): void { this.emit('take', x, y, from, by); }
  private emit(k: EventKind, x: number, y: number, h = 0, col = 0, caste = 0, sp = 0): void {
    if (this.events.length < 400) this.events.push({ k, x, y, h, col, caste, sp });
  }

  // ---------- Creación ----------
  private addColony(c: ColonySetup, id: number): void {
    const sp = SPECIES[c.species], n = this.map.n, p = this.map.nests[id];
    const mk = (): Float32Array => new Float32Array(n * n);
    const col: Colony = {
      id, species: c.species, sp, human: !!c.human, alive: true, difficulty: c.difficulty ?? 1, brain: newBrain(),
      food: c.food ?? sp.startFood, mix: sp.startMix.map((v) => Math.max(1, Math.round((v / sp.startMix[0]) * 8))), brood: [], layT: 0, queenHp: sp.queenHp,
      nests: [{ x: p.x, y: p.y, hp: 200, maxHp: 200, prop: -1, build: 1 }],
      ph: [mk(), mk(), mk()], home: mk(), fx: mk(), fy: mk(), homeDirty: true,
      paint: PAINT_MAX, pop: sp.castes.map(() => 0), inside: 0, invaders: 0, alarm: 0,
      leaves: 0, fungus: c.species === 'atta' ? 26 : 0, gardens: 1,
      venom: 0, cd: 0, emig: null, statary: 0, raft: null,
      kills: 0, lost: 0, gathered: 0, hatched: 0, income: 0, hist: [], starve: 0, hungry: 0, hunted: 0, moves: 0, trips: 0, flags: [], strike: null, threat: null, muster: 0, door: 0, seeds: [],
      fog: new Float32Array(fogSide(n) ** 2), intel: this.setup.colonies.map(newIntel), scout: null,
      xp: 0, level: 0, perks: c.perks?.slice() ?? [], offer: null, mods: c.perks?.length ? modsOf(c.species, c.perks) : { ...NO_MODS }, spare: false, cry: 0, harm: this.setup.colonies.map(() => 0), sweet: 1,
    };
    this.colonies.push(col);
    this.computeHome(col);
    sp.startMix.forEach((k, ci) => {
      const q = Math.max(1, Math.round(k * (c.scale ?? 1)));
      for (let j = 0; j < q; j++) this.addAnt(col, ci, this.rng.range(0, 6));
    });
    for (let j = 0; j < 8; j++) col.brood.push({ c: 0, p: this.rng.range(0, 0.9) });
  }

  addAnt(c: Colony, caste: number, wait: number): number {
    let i = 0;
    while (i < this.hi && this.alive[i]) i++;
    if (i >= MAX_ANTS) return -1;
    if (i === this.hi) this.hi++;
    const k = this.caste[i] = caste, ni = c.nests.length > 1 && this.rng.chance(0.6) ? this.rng.int(c.nests.length) : 0;
    this.alive[i] = 1; this.gen[i]++;
    this.nest[i] = c.nests[ni].build >= 1 ? ni : 0;
    const p = c.nests[this.nest[i]];
    this.x[i] = this.ox[i] = p.x; this.y[i] = this.oy[i] = p.y;
    this.h[i] = this.rng.range(-PI, PI);
    this.st[i] = ST.INSIDE; this.col[i] = c.id; this.hp[i] = this.hpOf(c, k);
    this.load[i] = 0; this.timer[i] = wait; this.cd[i] = 0; this.stun[i] = 0; this.energy[i] = 60;
    this.tk[i] = 0; this.mem[i] = 0; this.side[i] = this.rng.sign(); this.ally[i] = 0; this.ord[i] = 0; this.dot[i] = 0;
    c.pop[k]++;
    return i;
  }

  private spawnPrey(kind?: PreyKind): void {
    const r = this.rng.next();
    const k = kind ?? (r < 0.42 ? 'oruga' : r < 0.72 ? 'saltamontes' : 'escarabajo');
    for (let t = 0; t < 40; t++) {
      const x = this.rng.range(8, this.map.n - 8), y = this.rng.range(8, this.map.n - 8);
      if (!this.pass(x, y) || heightAt(this.map, x, y) < this.map.floodWater) continue;
      let ok = true;
      for (const c of this.colonies) if (len(c.nests[0].x - x, c.nests[0].y - y) < (k === 'arana' ? 34 : 15)) ok = false;
      if (!ok) continue;
      this.prey.push({ id: this.preyId++, kind: k, x, y, h: this.rng.range(-PI, PI), hp: PREY[k].hp, t: 0, cd: 0, jump: 0, stun: 0, moving: 0 });
      return;
    }
  }

  /** Araña de una invasión: aparece a media distancia del nido y se va cuando termina el evento. */
  prowl(c: Colony, gone: number): void {
    const p = c.nests[0];
    for (let t = 0; t < 30; t++) {
      const a = this.rng.range(-PI, PI), r = this.rng.range(20, 30), x = p.x + dcos(a) * r, y = p.y + dsin(a) * r;
      if (!this.pass(x, y) || c.home[this.cell(x, y)] >= INF) continue;
      this.prey.push({ id: this.preyId++, kind: 'arana', x, y, h: a, hp: PREY.arana.hp, t: 0, cd: 0, jump: 0, stun: 0, moving: 0, gone });
      return;
    }
  }
  /** La crecida final alcanza a la reina. */
  drown(c: Colony): void { this.fall(c, null, 1); if (this.over) this.drowned = true; }

  // ---------- Terreno ----------
  cell(x: number, y: number): number {
    const n = this.map.n;
    return clamp(y | 0, 0, n - 1) * n + clamp(x | 0, 0, n - 1);
  }
  pass(x: number, y: number): boolean {
    const n = this.map.n;
    if (x < 1.5 || y < 1.5 || x > n - 1.5 || y > n - 1.5) return false;
    const c = (y | 0) * n + (x | 0);
    return !(this.map.block[c] | this.wet[c]);
  }
  updateWet(): void {
    if (Math.abs(this.water - this.wetAt) < 0.04) return;
    this.wetAt = this.water;
    const h = this.map.height;
    for (let i = 0; i < h.length; i++) this.wet[i] = h[i] < this.water ? 1 : 0;
    for (const c of this.colonies) { c.homeDirty = true; for (let k = 0; k < 4; k++) if (k === 3 ? c.scout : k === 2 ? c.strike : c.flags?.[k]) this.warField(c, k); }
  }
  /** Caminos hacia las dos marcas, el blanco del asalto y el punto que se explora. No se guardan: salen de las órdenes. */
  private war: Float32Array[][] = [];
  warField(c: Colony, k: number): void {
    const f = (this.war[c.id] ??= [])[k] ??= new Float32Array(this.map.n ** 2), q = k === 3 ? c.scout! : k === 2 ? c.strike! : c.flags[k];
    f.fill(INF);
    this.dial(f, [[this.cell(q.x, q.y), 0]], this.map.block, this.wet);
  }
  /** Rumbo cuesta abajo en un campo de distancias, o NaN si no hay camino. */
  private downhill(f: Float32Array, x: number, y: number): number {
    const n = this.map.n, i = this.cell(x, y), v = f[i];
    if (v >= INF) return NaN;
    let gx = 0, gy = 0;
    for (let k = 0; k < 8; k++) { const o = f[i + NY[k] * n + NX[k]]; if (o < v) { const w = (v - o) / NC[k]; gx += NX[k] * w * NW[k]; gy += NY[k] * w * NW[k]; } }
    return gx === 0 && gy === 0 ? NaN : datan2(gy, gx);
  }
  note(k: EventKind, x: number, y: number, col: number): void { this.emit(k, x, y, 0, col); }
  /** La hormiga deja la orden de grupo y vuelve a decidir por su cuenta. */
  release(i: number): void {
    this.ord[i] = 0;
    if (this.st[i] === ST.MARCH || this.st[i] === ST.INVADE) { this.st[i] = ST.RETURN; this.load[i] = 0; this.energy[i] = 30; }
  }
  /** Saca a una asaltante por la boca del nido. */
  eject(i: number, px: number, py: number): void {
    const a = this.rng.range(-PI, PI);
    for (let q = 0; q < 8; q++) { const X = px + dcos(a + q * 0.8) * 2, Y = py + dsin(a + q * 0.8) * 2; if (this.pass(X, Y)) { this.x[i] = this.ox[i] = X; this.y[i] = this.oy[i] = Y; return; } }
  }
  indexSources(): void {
    const n = this.map.n;
    this.srcCell.fill(-1);
    this.sources.forEach((s, si) => {
      if (s.max <= 0) return;
      const r = Math.ceil(s.r);
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
        const X = (s.x | 0) + ox, Y = (s.y | 0) + oy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const d = len(X + 0.5 - s.x, Y + 0.5 - s.y);
        if (d > s.r) continue;
        const j = Y * n + X, o = this.srcCell[j];
        if (o >= 0 && len(X + 0.5 - this.sources[o].x, Y + 0.5 - this.sources[o].y) < d) continue;
        this.srcCell[j] = si;
      }
    });
  }

  /** Campo de olor colonial: distancia a pie al nido más cercano (algoritmo de Dial). */
  computeHome(c: Colony, from = c.nests.filter((p) => p.build >= 1).map((p): [number, number] => [p.x, p.y])): void {
    c.homeDirty = false; c.seeds = from;
    const n = this.map.n, d = c.home, block = this.map.block, wet = this.wet;
    d.fill(INF);
    this.dial(d, from.map(([x, y]): [number, number] => [this.cell(x, y), 0]), block, wet);
    const r = c.raft;
    if (r && r.phase > 0) {
      const a = d[this.cell(r.lx, r.ly)], tc = this.cell(r.tx, r.ty);
      if (a < INF && d[tc] >= INF) this.dial(d, [[tc, a + 200]], block, wet);
    }
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const i = y * n + x, v = d[i];
      if (v >= INF) { c.fx[i] = c.fy[i] = 0; continue; }
      let gx = 0, gy = 0;
      for (let k = 0; k < 8; k++) {
        const o = d[i + NY[k] * n + NX[k]];
        if (o < v) { const w = (v - o) / NC[k]; gx += NX[k] * w * NW[k]; gy += NY[k] * w * NW[k]; }
      }
      const l = len(gx, gy) || 1;
      c.fx[i] = gx / l; c.fy[i] = gy / l;
    }
  }
  private readonly buckets: number[][] = Array.from({ length: 16 }, () => []);
  private shut = new Uint8Array(0);
  private dial(d: Float32Array, seeds: [number, number][], block: Uint8Array, wet: Uint8Array): void {
    const n = this.map.n, B = this.buckets, shut = this.shut, off = NX.map((x, k) => NY[k] * n + x);
    // Un solo mapa de celdas cerradas, con el borde incluido, evita comprobar límites en cada vecina.
    for (let i = 0; i < shut.length; i++) shut[i] = block[i] | wet[i];
    for (let i = 0; i < n; i++) shut[i] = shut[n * (n - 1) + i] = shut[i * n] = shut[i * n + n - 1] = 1;
    let left = 0, cur = 0;
    for (const [i, v] of seeds) { d[i] = v; B[v & 15].push(i); left++; cur = v; }
    while (left > 0) {
      const b = B[cur & 15];
      while (b.length) {
        const i = b.pop()!; left--;
        if (d[i] !== cur) continue;
        for (let k = 0; k < 8; k++) {
          const j = i + off[k];
          if (shut[j]) continue;
          const nd = cur + NC[k];
          if (nd < d[j]) { d[j] = nd; B[nd & 15].push(j); left++; }
        }
      }
      cur++;
    }
  }

  // ---------- Paso ----------
  step(): void {
    this.tick++;
    this.ox.set(this.x); this.oy.set(this.y);
    if (this.commands.length) { for (const c of this.commands) this.apply(c); this.commands.length = 0; }
    if (this.tick % 5 === 0) this.stepWeather();
    this.hash();
    this.census();
    for (const c of this.colonies) {
      if (!c.alive) continue;
      if ((this.tick + c.id * 3) % 10 === 0) this.stepColony(c, 0.5);
      if (c.homeDirty && (this.tick + c.id) % 10 === 0) this.computeHome(c);
      if (c.raft) this.stepRaft(c, c.raft);
      if (c.emig) this.stepEmigration(c);
      if (!c.human && this.setup.colonies[c.id].ai !== false) think(this, c);
    }
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) this.stepAnt(i);
    this.stepPrey();
    // Una colonia por paso: así ningún paso carga con todas.
    for (const c of this.colonies) if (this.tick % 5 === c.id) this.evaporate(c);
    if (this.tick % 20 === 0) this.stepSources();
    if (this.wild && this.tick % 10 === 4) stepWild(this, 0.5);
    if (this.tick % 100 === 0) for (const c of this.colonies) c.hist.push(this.popOf(c));
    if (this.events.length >= 400) this.events.splice(0, 200);
  }

  hpOf(c: Colony, k: number): number { return c.sp.castes[k].hp * (c.sp.castes[k].role === 'guard' ? c.mods.guardHp : 1); }
  costOf(c: Colony, k: number): number { return c.sp.castes[k].cost * (c.sp.castes[k].role === 'guard' ? c.mods.guardCost : k === 0 ? c.mods.cheap : 1); }
  abilityCost(c: Colony): number { return c.sp.ability.cost * (c.sp.ability.key === 'tejer' ? c.mods.nestCheap : 1); }
  maxPop(c: Colony): number { return c.sp.maxPop + c.mods.pop; }
  private levy(c: Colony): number { return c.mods.levy >= 0 ? c.mods.levy : LEVY[c.species]; }
  gardenCap(c: Colony): number { return c.gardens * (c.mods.larder ? 68 : 45); }
  popOf(c: Colony): number { let s = 0; for (const v of c.pop) s += v; return s; }

  private stepWeather(): void {
    const dt = 0.25;
    if (this.setup.calm) return;
    const st = this.setup.storms ?? 1;
    if (this.rainLeft > 0) {
      this.rainLeft -= dt;
      this.rain = Math.min(1, this.rain + dt / 5);
      if (this.storm && this.rng.chance(0.014)) this.emit('thunder', 0, 0);
      if (this.rainLeft <= 0) this.nextRain = this.rng.range(110, 220) / st;
    } else {
      this.rain = Math.max(0, this.rain - dt / 6);
      this.nextRain -= dt;
      if (this.nextRain <= 0 && st > 0) {
        this.storm = this.rng.chance(this.map.biome === 'claro' ? 0.3 : 0.6);
        this.rainLeft = this.rng.range(28, 48);
      }
    }
    const ev = this.omen?.on ? this.omen.kind : '', deep = ev === 'crecida' || ev === 'final';
    if (deep) { this.rain = Math.min(1, this.rain + dt / 5); this.nextRain = Math.max(this.nextRain, 40); }
    const goal = deep ? this.map.floodWater + 0.3 : ev === 'sequia' ? this.map.baseWater - 0.7 : this.storm && this.rainLeft > 0 ? this.map.floodWater : this.map.baseWater;
    const rate = goal > this.water ? (deep ? 0.07 : 0.035) : 0.02;
    this.water += clamp(goal - this.water, -rate * dt, rate * dt);
    this.updateWet();
  }

  private stepSources(): void {
    let dirty = false;
    for (let i = this.sources.length - 1; i >= 0; i--) {
      const s = this.sources[i];
      if (s.regen > 0 && !(this.omen?.on && this.omen.kind === 'sequia')) s.amount = Math.min(s.max, s.amount + s.regen * (1 + this.rain * 0.4));
      else if (s.kind === 'carne') s.amount -= 0.05;
      if (s.regen === 0 && s.amount < 0.2 && s.max > 0) { s.max = 0; s.amount = 0; dirty = true; }
    }
    this.fruitT -= 1;
    let fruits = 0;
    for (const s of this.sources) if (s.kind === 'fruta' && s.max > 0) fruits++;
    if (this.fruitT <= 0) {
      this.fruitT = this.rng.range(24, 44);
      if (fruits < 9) for (let t = 0; t < 30; t++) {
        const n = this.map.n, x = this.rng.range(8, n - 8), y = this.rng.range(8, n - 8);
        if (!this.pass(x, y) || !this.pass(n - x, n - y) || heightAt(this.map, x, y) < this.map.floodWater || this.srcCell[this.cell(x, y)] >= 0) continue;
        let near = false;
        for (const c of this.colonies) for (const p of c.nests) if (len(p.x - x, p.y - y) < 12 || len(p.x - n + x, p.y - n + y) < 12) near = true;
        if (near) continue;
        const v = this.rng.int(3);
        this.putSource(newSource('fruta', x, y, 80, 0, -1, v));
        this.putSource(newSource('fruta', n - x, n - y, 80, 0, -1, v));
        dirty = true;
        break;
      }
    }
    if (dirty) this.indexSources();
    this.preyT -= 1;
    if (this.preyT <= 0) {
      this.preyT = 5;
      let k = 0;
      for (const p of this.prey) if (p.kind !== 'arana') k++;
      if (k < this.preyGoal()) this.spawnPrey();
    }
  }
  /** Reutiliza huecos agotados para que la lista no crezca sin límite. */
  private putSource(s: Source): void {
    for (let i = 0; i < this.sources.length; i++) if (this.sources[i].max === 0) { this.sources[i] = s; return; }
    this.sources.push(s);
  }

  private evaporate(c: Colony): void {
    const which = Math.floor(this.tick / 5) % 2, n = this.map.n, wash = 1 - this.rain * 0.011;
    const rate = [(1 - 0.0065 * (1 - c.mods.trailKeep)) * wash, 0.989 * wash, 0.9955 * wash];
    for (let k = 0; k < 3; k++) {
      const a = c.ph[k], r = rate[k];
      if (which === 0) { for (let i = 0; i < a.length; i++) if (a[i] !== 0) { const v = a[i] * r; a[i] = v < 0.02 ? 0 : v; } } else {
        const w = 0.012;
        for (let i = n; i < a.length - n; i++) {
          const v = a[i];
          if (v > 0.5) { const m = v * w; a[i] = (v - 4 * m) * r; a[i - 1] += m; a[i + 1] += m; a[i - n] += m; a[i + n] += m; } else if (v !== 0) a[i] = v < 0.02 ? 0 : v * r;
        }
      }
    }
  }

  // ---------- Órdenes ----------
  private apply(c: Command): void {
    const co = this.colonies[c.col];
    if (!co || !co.alive) return;
    if (c.t === 'mix') co.mix = c.mix.map((v) => clamp(v, 0, 10));
    else if (c.t === 'erase') {
      for (const a of co.ph) this.brush(c.x, c.y, 3.2, (i) => { a[i] *= 0.15; });
    } else if (c.t === 'paint') {
      const d = len(c.x1 - c.x0, c.y1 - c.y0), a = co.ph[c.ch], steps = Math.max(1, Math.ceil(d / 0.8));
      for (let s = 1; s <= steps; s++) {
        const cost = (d / steps) * PAINT_COST + (d < 0.1 ? 0.5 : 0);
        if (co.paint < cost) break;
        co.paint -= cost;
        const x = c.x0 + ((c.x1 - c.x0) * s) / steps, y = c.y0 + ((c.y1 - c.y0) * s) / steps;
        const top = c.ch === CH.DANGER ? 40 : 34;
        this.brush(x, y, c.ch === CH.DANGER ? 2.6 : 1.7, (i, q) => { a[i] = Math.max(a[i], Math.min(top, a[i] + top * q)); });
      }
    } else if (c.t === 'ability') this.ability(co, c.x, c.y);
    else if (c.t === 'rally') setFlag(this, co, c.k, c.x, c.y);
    else if (c.t === 'unrally') dropFlag(this, co, c.k);
    else if (c.t === 'assault') launch(this, co, c.foe);
    else if (c.t === 'retreat') retreat(this, co);
    else if (c.t === 'adapt') adapt(this, co, c.id);
    else if (this.pass(c.x, c.y)) { co.scout = { x: c.x, y: c.y, t: 0, n: 0, sent: 0 }; this.warField(co, 3); }
  }
  private brush(x: number, y: number, r: number, f: (i: number, q: number) => void): void {
    const n = this.map.n, k = Math.ceil(r);
    for (let oy = -k; oy <= k; oy++) for (let ox = -k; ox <= k; ox++) {
      const X = (x | 0) + ox, Y = (y | 0) + oy;
      if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
      const d = len(X + 0.5 - x, Y + 0.5 - y);
      if (d <= r) f(Y * n + X, 1 - (d / r) * 0.6);
    }
  }

  /** Motivo por el que la habilidad no se puede usar, o cadena vacía. Lo usan la IA y la interfaz. */
  abilityBlock(c: Colony, x: number, y: number): string {
    const a = c.sp.ability;
    if (c.cd > 0) return `Lista en ${Math.ceil(c.cd)} s`;
    const price = this.abilityCost(c);
    if (c.food < price) return `Faltan ${Math.ceil(price - c.food)} de comida`;
    if (a.key === 'jardin' && c.gardens >= 6) return 'Ya hay seis jardines';
    if (a.key === 'emigrar') {
      if (c.emig) return 'El vivac ya está en marcha';
      if (c.statary > 0) return `Fase sedentaria: ${Math.ceil(c.statary)} s`;
      if (!this.pass(x, y) || heightAt(this.map, x, y) < this.map.floodWater + 0.1 || c.home[this.cell(x, y)] >= INF) return 'Ese suelo no sirve para el vivac';
      if (len(c.nests[0].x - x, c.nests[0].y - y) < 8) return 'Demasiado cerca del vivac actual';
      for (const o of this.colonies) if (o !== c && o.alive) for (const p of o.nests) if (len(p.x - x, p.y - y) < 14) return 'Demasiado cerca de otra colonia';
    }
    if (a.key === 'balsa') {
      if (c.raft) return 'Ya hay una balsa en uso';
      if (!this.planRaft(c, x, y)) return 'No hay agua que cruzar hacia ese punto';
    }
    if (a.key === 'tejer') {
      if (c.nests.length >= 6) return 'Ya hay seis nidos';
      const p = this.shrubNear(x, y);
      if (p < 0) return 'Toca un arbusto';
      const q = this.map.props[p];
      if (c.home[this.cell(q.x + 1.6, q.y + 1.6)] > 420) return 'Ese arbusto queda demasiado lejos';
      for (const o of this.colonies) for (const m of o.nests) if (m.prop === p) return 'Ese arbusto ya tiene nido';
    }
    return '';
  }
  shrubNear(x: number, y: number): number {
    let best = -1, bd = 4.5;
    this.map.props.forEach((p, i) => { const d = len(p.x - x, p.y - y); if (p.kind === 'arbusto' && d < bd) { bd = d; best = i; } });
    return best;
  }
  private planRaft(c: Colony, x: number, y: number): Raft | null {
    if (!this.pass(x, y)) {
      // Si se señala el agua o el borde, vale la primera orilla más allá.
      const q = c.nests[0], l = len(x - q.x, y - q.y) || 1, vx = (x - q.x) / l, vy = (y - q.y) / l;
      let s = 0;
      while (s < 26 && !this.pass(x, y)) { x += vx * 0.5; y += vy * 0.5; s += 0.5; }
      if (!this.pass(x, y)) return null;
      x += this.pass(x + vx, y + vy) ? vx : 0; y += this.pass(x, y + vy) ? vy : 0;
      if (!this.pass(x, y)) return null;
    }
    // Desde el destino se retrocede en línea recta hacia el nido: orilla lejana, agua, orilla propia.
    const p = c.nests[0], d = len(p.x - x, p.y - y), ux = (p.x - x) / d, uy = (p.y - y) / d;
    let k = 0, tx = x, ty = y;
    while (k < d && !this.wet[this.cell(x + ux * k, y + uy * k)]) { tx = x + ux * k; ty = y + uy * k; k += 0.5; }
    const k0 = k;
    while (k < d) {
      const X = x + ux * k, Y = y + uy * k;
      if (!this.wet[this.cell(X, Y)] && this.pass(X, Y) && c.home[this.cell(X, Y)] < INF) {
        if (k - k0 < 2) return null;
        return { x: X, y: Y, lx: X, ly: Y, tx, ty, phase: 0, t: 0, life: 170, n: 0 };
      }
      k += 0.5;
    }
    return null;
  }

  private ability(c: Colony, x: number, y: number): void {
    if (this.abilityBlock(c, x, y)) return;
    const a = c.sp.ability;
    c.food -= this.abilityCost(c); c.cd = a.cooldown * (c.mods.nomad || c.mods.raft ? 0.5 : 1);
    if (a.key === 'jardin') c.gardens++;
    else if (a.key === 'ponzona') c.venom = 15;
    else if (a.key === 'emigrar') {
      c.emig = { x, y, t: 0 };
    } else if (a.key === 'balsa') {
      c.raft = this.planRaft(c, x, y);
      const r = c.raft!;
      this.layPath(c, r.lx, r.ly, CH.FOOD, 60, c.home, c.fx, c.fy);
    } else if (a.key === 'tejer') {
      const p = this.shrubNear(x, y), q = this.map.props[p];
      let bx = q.x + 1.7, by = q.y, bd = INF;
      for (let k = 0; k < 8; k++) {
        const X = q.x + NX[k] * 1.6 * (NC[k] > 10 ? 0.75 : 1), Y = q.y + NY[k] * 1.6 * (NC[k] > 10 ? 0.75 : 1), v = c.home[this.cell(X, Y)];
        if (this.pass(X, Y) && v < bd) { bd = v; bx = X; by = Y; }
      }
      c.nests.push({ x: bx, y: by, hp: 90, maxHp: 90, prop: p, build: 0 });
    }
    this.emit('ability', c.nests[0].x, c.nests[0].y, 0, c.id);
  }
  /** Deja rastro desde un punto hasta el nido bajando por el olor colonial. */
  layPath(c: Colony, x: number, y: number, ch: number, v: number, home: Float32Array, fx: Float32Array, fy: Float32Array): void {
    const a = c.ph[ch];
    for (let k = 0; k < 260; k++) {
      const i = this.cell(x, y);
      if (home[i] >= INF || home[i] < 8) break;
      a[i] = Math.max(a[i], v);
      x += fx[i] * 0.8; y += fy[i] * 0.8;
    }
  }

  // ---------- Colonia ----------
  private census(): void {
    const m = this.colonies.length;
    for (let c = 0; c < m; c++) { (this.insideOf[c] ??= []).length = 0; (this.invadersOf[c] ??= []).length = 0; }
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) {
      if (this.st[i] === ST.INSIDE) this.insideOf[this.col[i]].push(i);
      else if (this.st[i] === ST.INVADE) this.invadersOf[this.tgt[i]].push(i);
    }
    for (let c = 0; c < m; c++) { const o = this.colonies[c]; o.inside = this.insideOf[c].length; o.invaders = this.invadersOf[c].length; if (o.invaders && this.tick % 10 === 0) tellInside(this, o); }
  }
  roleCount(c: Colony, role: string): number {
    let s = 0;
    c.sp.castes.forEach((k, i) => { if (k.role === role) s += c.pop[i]; });
    return s;
  }
  foodCap(c: Colony): number { return 220 + c.nests.length * 80 + (c.gardens - 1) * 40; }
  broodCap(c: Colony): number { return Math.min(90, 14 + this.popOf(c) * 0.3); }

  private stepColony(c: Colony, dt: number): void {
    const sp = c.sp, pop = this.popOf(c);
    c.paint = Math.min(PAINT_MAX, c.paint + PAINT_REGEN * dt);
    if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
    if (c.venom > 0) c.venom = Math.max(0, c.venom - dt);
    if (c.statary > 0) c.statary = Math.max(0, c.statary - dt);
    c.alarm = c.invaders > 0 ? 6 : Math.max(0, c.alarm - dt);
    stepWar(this, c, dt);
    stepLore(this, c, dt);
    c.cry = Math.max(0, c.cry - dt);
    c.xp += 0.2 * dt;
    if (!this.setup.plain) offer(this, c);
    const M = c.mods;
    if (M.tox && c.invaders) for (const i of [...this.invadersOf[c.id]]) if (this.alive[i]) { this.hp[i] -= M.tox * dt; if (this.hp[i] <= 0) { c.kills++; this.kill(i); } }
    if (M.honey) this.store(c, M.honey * dt * c.nests.filter((p) => p.build >= 1).length);
    c.income *= 0.985;
    // Los jardines convierten hojas en hongo y el hongo en comida.
    if (c.species === 'atta') {
      const tend = clamp((this.roleCount(c, 'garden') + c.inside * 0.2) / (3 + c.fungus * 0.07), 0.25, 1);
      const cap = this.gardenCap(c), eat = Math.min(c.leaves, (0.5 + c.fungus * 0.03) * dt * tend);
      c.leaves -= eat;
      c.fungus = clamp(c.fungus + eat * 0.6 * M.compost - c.fungus * 0.0045 * dt, 3, cap);
      const made = c.fungus * 0.034 * dt * tend * (M.larder ? 1.5 : 1);
      this.store(c, made);
    }
    c.food -= pop * sp.upkeep * dt;
    // Reina.
    const calmQueen = !c.emig || M.nomad > 0, boost = c.species === 'eciton' ? (c.statary > 0 ? 1.35 : 0.85) : 1;
    c.layT -= dt * boost;
    if (c.layT <= 0 && calmQueen && c.food > 10 && c.brood.length < this.broodCap(c) && pop + c.brood.length < this.maxPop(c)) {
      const w = this.pickCaste(c);
      if (w >= 0) { c.brood.push({ c: w, p: 0 }); c.layT = sp.layTime; }
    }
    // Cría: la larva come, el huevo y la pupa solo necesitan cuidado.
    let nurses = 0;
    for (const i of this.insideOf[c.id]) nurses += sp.castes[this.caste[i]].role === 'garden' ? 2 : 1;
    const care = clamp(nurses / (1 + c.brood.length * 0.3), 0.45, 1);
    for (let i = c.brood.length - 1; i >= 0; i--) {
      const b = c.brood[i], k = sp.castes[b.c], larva = b.p >= 0.25 && b.p < 0.75;
      let dp = (dt / k.time) * care * M.brood;
      if (larva) {
        const need = this.costOf(c, b.c) * dp * 2;
        const ration = clamp(c.food / 25, 0.06, 1);
        dp *= ration;
        c.food = Math.max(0, c.food - need * ration);
      }
      b.p += dp;
      if (b.p >= 1) {
        c.brood.splice(i, 1);
        const a = this.addAnt(c, b.c, this.rng.range(1, 4));
        if (a >= 0) { c.hatched++; this.emit('hatch', this.x[a], this.y[a], 0, c.id, b.c); }
      }
    }
    if (c.food <= 0) {
      c.food = 0; c.starve += dt; c.hungry += dt;
      if (c.starve > 5 && pop > 6) {
        c.starve = 0;
        const t = this.rng.int(this.hi);
        for (let k = 0; k < this.hi; k++) { const i = (t + k) % this.hi; if (this.alive[i] && this.col[i] === c.id && this.st[i] !== ST.INVADE) { this.kill(i); break; } }
      }
    } else c.starve = 0;
    for (const p of c.nests) {
      if (p.build < 1) {
        p.build = Math.min(1, p.build + dt / (14 * (M.nestCheap < 1 ? 0.5 : 1)));
        if (p.build >= 1) { c.homeDirty = true; this.emit('nest', p.x, p.y, 0, c.id); }
      } else if (!c.invaders) p.hp = Math.min(p.maxHp, p.hp + dt);
    }
    if (pop === 0 && !c.brood.length && c.food <= 10) {
      // Sin obreras, sin cría y sin reservas para poner otro huevo, la colonia se extingue sola.
      c.queenHp -= (sp.queenHp / 100) * dt;
      if (c.queenHp <= 0) { this.fall(c, null, 2); return; }
    } else if (!c.invaders && !(this.omen?.on && this.omen.kind === 'final')) c.queenHp = Math.min(sp.queenHp, c.queenHp + dt * 0.5);
  }
  store(c: Colony, v: number): void {
    if (!c.human) v *= HARVEST[c.difficulty];
    const cap = this.foodCap(c);
    if (c.food < cap) c.food = Math.min(cap, c.food + v);
    c.gathered += v; c.income += v * 0.03; c.xp += v * 0.3;
  }
  /** La reina pone la casta más atrasada respecto a la proporción pedida. */
  private pickCaste(c: Colony): number {
    let sum = 0, tot = 0;
    const have = c.pop.slice();
    for (const b of c.brood) have[b.c]++;
    for (const m of c.mix) sum += m;
    if (sum <= 0) return -1;
    for (const h of have) tot += h;
    let best = -1, bv = -INF;
    c.mix.forEach((m, i) => { if (m > 0) { const v = m / sum - have[i] / (tot + 1); if (v > bv) { bv = v; best = i; } } });
    return best;
  }

  private stepEmigration(c: Colony): void {
    const e = c.emig!, p = c.nests[0];
    e.t += DT;
    if (this.tick % 20 !== 0 && e.t > DT * 1.5) { this.glide(c); return; }
    const f = this.emigField(c);
    if (f[this.cell(p.x, p.y)] >= INF || e.t > 120) this.endEmigration(c);
    else this.glide(c);
    c.homeDirty = true;
  }
  /** Camino propio hacia el destino, recalculado cada segundo. */
  emigField(c: Colony): Float32Array {
    const f = c.brain.route ?? (c.brain.route = new Float32Array(this.map.n ** 2));
    f.fill(INF);
    this.dial(f, [[this.cell(c.emig!.x, c.emig!.y), 0]], this.map.block, this.wet);
    return f;
  }
  private glide(c: Colony): void {
    const e = c.emig, p = c.nests[0], n = this.map.n, d = c.brain.route;
    if (!e || !d) return;
    const i = this.cell(p.x, p.y), v = d[i];
    if (v < 12 || len(p.x - e.x, p.y - e.y) < 0.8) { this.endEmigration(c); return; }
    let gx = 0, gy = 0;
    for (let k = 0; k < 8; k++) { const o = d[i + NY[k] * n + NX[k]]; if (o < v) { const w = (v - o) / NC[k]; gx += NX[k] * w * NW[k]; gy += NY[k] * w * NW[k]; } }
    const l = len(gx, gy) || 1, s = 2.3 * DT, X = p.x + (gx / l) * s, Y = p.y + (gy / l) * s;
    if (this.pass(X, Y)) { p.x = X; p.y = Y; } else { p.x = (i % n) + 0.5; p.y = ((i / n) | 0) + 0.5; }
  }
  private endEmigration(c: Colony): void {
    c.emig = null; c.moves++; c.statary = c.mods.nomad ? 12 : 45; c.homeDirty = true;
    this.emit('nest', c.nests[0].x, c.nests[0].y, 0, c.id);
  }

  private stepRaft(c: Colony, r: Raft): void {
    r.t += DT; r.life -= DT;
    let n = 0;
    for (let i = 0; i < this.hi; i++) if (this.alive[i] && this.st[i] === ST.RAFT && this.col[i] === c.id) {
      // Disposición en espiral: cada obrera tiene su lugar en el disco.
      const a = n * 2.399963 + r.t * 0.12, d = 0.42 * Math.sqrt(n + 0.3);
      const X = r.x + dcos(a) * d, Y = r.y + dsin(a) * d;
      this.x[i] += clamp(X - this.x[i], -0.3, 0.3); this.y[i] += clamp(Y - this.y[i], -0.3, 0.3);
      this.h[i] = a + 1.2;
      n++;
    }
    r.n = n;
    const out = r.phase === 1, gx = out ? r.tx : r.lx, gy = out ? r.ty : r.ly;
    if (r.phase === 1 || r.phase === 3) {
      const d = len(gx - r.x, gy - r.y), s = 2.6 * DT;
      if (d <= s) {
        r.x = gx; r.y = gy; r.phase = out ? 2 : 0; r.t = 0;
        for (let i = 0; i < this.hi; i++) if (this.alive[i] && this.st[i] === ST.RAFT && this.col[i] === c.id) {
          this.st[i] = this.load[i] > 0 ? ST.RETURN : ST.SEARCH; this.energy[i] = 60; this.timer[i] = 4;
          this.x[i] = gx + this.rng.range(-0.3, 0.3); this.y[i] = gy + this.rng.range(-0.3, 0.3);
          if (!this.pass(this.x[i], this.y[i])) { this.x[i] = gx; this.y[i] = gy; }
        }
        c.homeDirty = true;
        if (out) { c.trips++; this.emit('raft', gx, gy, 0, c.id); }
      } else { r.x += ((gx - r.x) / d) * s; r.y += ((gy - r.y) / d) * s; }
    } else if (r.life < 0 && r.phase === 0) {
      for (let i = 0; i < this.hi; i++) if (this.alive[i] && this.st[i] === ST.RAFT && this.col[i] === c.id) this.st[i] = ST.SEARCH;
      c.raft = null; c.homeDirty = true;
    } else if (n >= 22 || (r.t > 10 && n >= 6) || (r.phase === 2 && r.life < 12 && r.t > 5)) {
      r.phase = r.phase === 0 ? 1 : 3; r.t = 0;
      this.emit('raft', r.x, r.y, 0, c.id);
    }
  }

  // ---------- Vecindario ----------
  private hash(): void {
    const s = this.hStart, H = this.hN;
    s.fill(0);
    for (let i = 0; i < this.hi; i++) if (this.outside(i)) s[((this.y[i] / HCELL) | 0) * H + ((this.x[i] / HCELL) | 0) + 1]++;
    for (let i = 1; i < s.length; i++) s[i] += s[i - 1];
    const at = this.hAt.length === s.length ? this.hAt : (this.hAt = new Int32Array(s.length));
    at.set(s);
    for (let i = 0; i < this.hi; i++) if (this.outside(i)) this.hItems[at[((this.y[i] / HCELL) | 0) * H + ((this.x[i] / HCELL) | 0)]++] = i;
  }
  private hAt = new Int32Array(0);
  outside(i: number): boolean { return this.alive[i] === 1 && this.st[i] !== ST.INSIDE && this.st[i] !== ST.INVADE; }

  private nEnemy = -1;
  private pAlly = 0;
  private pFoe = 0;
  private scan(i: number, r: number): void {
    const x = this.x[i], y = this.y[i], c = this.col[i], H = this.hN;
    const x0 = Math.max(0, ((x - r) / HCELL) | 0), x1 = Math.min(H - 1, ((x + r) / HCELL) | 0);
    const y0 = Math.max(0, ((y - r) / HCELL) | 0), y1 = Math.min(H - 1, ((y + r) / HCELL) | 0);
    let best = -1, bd = r * r, pa = 0, pf = 0, al = 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const k = cy * H + cx;
      for (let q = this.hStart[k]; q < this.hStart[k + 1]; q++) {
        const j = this.hItems[q];
        if (j === i || !this.alive[j]) continue;
        const dx = this.x[j] - x, dy = this.y[j] - y, d = dx * dx + dy * dy;
        if (d > r * r) continue;
        const oc = this.col[j], k2 = this.colonies[oc].sp.castes[this.caste[j]], w = k2.dmg * this.hp[j];
        if (oc === c) { pa += w; al++; } else if (this.st[j] !== ST.LOST) { pf += w; if (d < bd) { bd = d; best = j; } }
      }
    }
    this.nEnemy = best; this.pAlly = pa; this.pFoe = pf; this.ally[i] = Math.min(255, al);
  }

  // ---------- Hormiga ----------
  private stepAnt(i: number): void {
    const c = this.colonies[this.col[i]], sp = c.sp, k = sp.castes[this.caste[i]], rng = this.rng;
    if (this.cd[i] > 0) this.cd[i] -= DT;
    if (this.dot[i] > 0) { const q = Math.min(this.dot[i], 2.4 * DT); this.dot[i] -= q; this.hp[i] -= q; if (this.hp[i] <= 0) { this.kill(i); return; } }
    if (this.stun[i] > 0) { this.stun[i] -= DT; return; }
    let st = this.st[i];
    if (st === ST.INSIDE) { this.stepInside(i, c); return; }
    if (st === ST.INVADE) { this.stepInvade(i, c); return; }
    if (st === ST.RAFT) return;
    if (st === ST.LOST) { this.hp[i] -= k.hp * 0.06 * DT; if (this.hp[i] <= 0) this.kill(i); else this.wander(i, k.speed * 0.4, 1); return; }
    const x = this.x[i], y = this.y[i], cell = this.cell(x, y), n = this.map.n;
    if (this.wet[cell]) {
      // Sorprendida por la crecida. Las hormigas de fuego flotan; el resto se agota.
      if (!c.mods.float) this.hp[i] -= (c.species !== 'solenopsis' ? 1.6 : 0.15) * DT;
      if (this.hp[i] <= 0) { this.kill(i); return; }
      const p = c.nests[0];
      let gx = p.x - x, gy = p.y - y, bh = this.map.height[cell];
      for (let q = 0; q < 8; q++) { const j = this.cell(x + NX[q] * 3, y + NY[q] * 3); if (this.map.height[j] > bh + 0.05) { bh = this.map.height[j]; gx = NX[q]; gy = NY[q]; } }
      this.turn(i, datan2(gy, gx), 3);
      const s = k.speed * (c.mods.float ? 0.8 : 0.4) * DT, X = x + dcos(this.h[i]) * s, Y = y + dsin(this.h[i]) * s;
      if (X > 1.5 && Y > 1.5 && X < n - 1.5 && Y < n - 1.5) { this.x[i] = X; this.y[i] = Y; }
      return;
    }
    const M = c.mods, nightMul = 1 + ((sp.night - 1) * (1 - M.night) + M.dark - 1) * this.night;
    let speed = k.speed * nightMul * (1 - this.rain * 0.15) * c.sweet;
    if (this.load[i] > 0) speed *= 0.86 * M.loadSpeed; else if (M.memory && this.mem[i]) speed *= 1.4;
    const food = c.ph[0], att = c.ph[1], dang = c.ph[2];
    if (food[cell] > 2) speed *= M.trailSpeed;
    const guard = k.role === 'guard', hd = c.home[cell];
    const nerve = ((this.gen[i] * 7919 + i * 104729) % 100) / 100;

    // Percepción cercana, escalonada para repartir el costo.
    if ((this.tick + i) % 4 === 0 && st !== ST.FIGHT) {
      this.scan(i, sp.sense);
      const e = this.nEnemy;
      // Una exploradora esquiva a las rivales y sigue: solo huye si casi la tocan.
      const sly = e >= 0 && this.ord[i] === ORD.SCOUT && len(this.x[e] - x, this.y[e] - y) > 1.7;
      if (sly) { /* sigue su camino */ } else if (e >= 0) {
        const near = hd < 130, mine = this.pAlly + k.dmg * this.hp[i];
        const rank = this.ord[i] === ORD.SCOUT ? 0 : this.ord[i];
        if (st === ST.MARCH && this.timer[i] > 0) return this.march(i, c);
        // El veneno en el aire ahuyenta a las obreras: solo aguantan las soldado y las que van en columna.
        const cowed = !near && !guard && !rank && this.colonies[this.col[e]].mods.aura > 0;
        const brave = !cowed && (near || rank > 0 || att[cell] > 4 || (guard ? mine * 1.7 > this.pFoe : nerve < sp.courage && mine * 1.05 > this.pFoe));
        if (brave && !(this.load[i] > 0 && !near)) { st = this.st[i] = ST.FIGHT; this.tk[i] = 1; this.tgt[i] = e; this.tgen[i] = this.gen[e]; } else if (st !== ST.FLEE) { st = this.st[i] = ST.FLEE; this.timer[i] = 2.2; if (this.ord[i] !== ORD.SCOUT) this.emit('flee', x, y, brave ? 1 : cowed ? 2 : guard || nerve < sp.courage ? 3 : 4, c.id); }
        if (att[cell] < 7) att[cell] += 1.6;
      } else if (this.prey.length && !raiding(this.ord[i])) {
        let b: Prey | null = null, bd = sp.sense + 1;
        for (const p of this.prey) { const d = len(p.x - x, p.y - y); if (d < bd) { bd = d; b = p; } }
        if (b) {
          const spider = b.kind === 'arana', hunt = sp.diet.carne > 0 && !(this.load[i] > 0);
          const power = (this.pAlly + k.dmg * this.hp[i]) * M.prey;
          const dare = guard || hunt ? power * (spider ? 0.5 : 2.4) * (guard ? 1.5 : 1) * (1 + sp.courage) > b.hp * (PREY[b.kind].dmg + 1) || hd < 100 : false;
          if (dare && dang[cell] < 6 && this.ord[i] !== ORD.SCOUT) {
            st = this.st[i] = ST.FIGHT; this.tk[i] = 2; this.tgt[i] = b.id;
            if (hunt && food[cell] < 12) food[cell] += 2.4;
          } else if (spider && st !== ST.FLEE && bd < sp.sense) {
            st = this.st[i] = ST.FLEE; this.timer[i] = 2; this.emit('flee', x, y, 0, c.id); if (dang[cell] < 8) dang[cell] += 2.5;
          }
        }
      }
      // Entrada de un nido rival: solo con orden de ataque y compañía.
      const raid = raiding(this.ord[i]) ? c.strike!.foe : -1;
      if (st !== ST.FLEE && (raid >= 0 || (this.ord[i] === 0 && (guard || nerve < sp.courage + 0.1) && !(this.load[i] > 0) && att[cell] > 1.2))) {
        for (const o of this.colonies) if (o !== c && o.alive && (raid < 0 || raid === o.id)) for (const p of o.nests) {
          const d = len(p.x - x, p.y - y);
          if (d < 2 && p.build >= 1) { breach(this, c, i); if (p === o.nests[0]) tellBreach(this, o, c); this.st[i] = ST.INVADE; this.tgt[i] = o.id; this.tgen[i] = o.nests.indexOf(p); this.timer[i] = 0; if (o.invaders === 0) this.emit('invade', p.x, p.y, 0, o.id); return; }
          if (d < 6 && this.nEnemy < 0) { this.turn(i, datan2(p.y - y, p.x - x), 6); this.st[i] = raid >= 0 ? ST.MARCH : ST.PATROL; this.timer[i] = 0; this.move(i, speed); return; }
        }
      }
    }

    if (st === ST.FIGHT) { this.stepFight(i, c, speed); return; }

    if (st === ST.MARCH) { this.march(i, c); return; }
    if (st === ST.HARVEST) {
      this.timer[i] -= DT;
      const s = this.sources[this.tgt[i]];
      if (!s || s.max <= 0 || s.amount < 0.1) { this.st[i] = ST.SEARCH; this.mem[i] = 0; return; }
      this.turn(i, datan2(s.y - y, s.x - x), 8);
      if (this.timer[i] <= 0) {
        const q = Math.min(k.carry * M.carry, s.amount);
        s.amount -= q; this.load[i] = q; this.loadKind[i] = FOOD_KINDS.indexOf(s.kind);
        this.mx[i] = s.x; this.my[i] = s.y; this.mem[i] = s.amount > 2 ? 1 : 0;
        this.st[i] = ST.RETURN;
        if (s.kind === 'follaje') this.emit('leaf', x, y, 0, c.id);
      }
      return;
    }

    if (st === ST.FLEE) {
      this.timer[i] -= DT;
      if (this.timer[i] <= 0 && this.ord[i] === ORD.SCOUT) { this.ord[i] = 0; this.st[i] = ST.RETURN; } else if (this.timer[i] <= 0) this.st[i] = this.load[i] > 0 ? ST.RETURN : guard ? ST.PATROL : ST.SEARCH;
      if (hd < 14) { this.enter(i, c, 3); return; }
      if (hd < INF) this.turn(i, datan2(c.fy[cell], c.fx[cell]) + rng.range(-0.4, 0.4), 9);
      this.move(i, speed * 1.15);
      return;
    }

    if (st === ST.RETURN) {
      if (hd < 14 || this.atNest(c, x, y)) { this.enter(i, c, this.load[i] > 0 ? 0.5 : rng.range(3, 7)); return; }
      const r = c.raft;
      if (r && r.phase === 2 && hd >= 180 && len(r.x - x, r.y - y) < 1.7) { this.st[i] = ST.RAFT; return; }
      if (hd < INF) this.turn(i, datan2(c.fy[cell], c.fx[cell]) + rng.range(-0.35, 0.35), 7);
      else this.turn(i, this.h[i] + rng.range(-0.5, 0.5), 5);
      if (this.load[i] > 0 && (this.tick + i) % 5 === 0 && food[cell] < 40) {
        // Una fuente abundante y valiosa recibe más marcas.
        const q = sp.diet[FOOD_KINDS[this.loadKind[i]]];
        food[cell] += this.mem[i] ? 1.5 * (0.6 + 0.5 * q) * Math.sqrt(sp.castes[this.caste[i]].size + 0.3) : 0.2;
      }
      this.move(i, speed);
      return;
    }

    // SEARCH y PATROL
    if (c.flags.length && (this.tick + i) % 20 === 0 && !this.ord[i] && (guard || nerve < this.levy(c))) {
      // Cerca de la marca acude directa; desde lejos pasa antes por el nido y sale en cuadrilla.
      if (c.flags.some((f) => len(f.x - x, f.y - y) < 14)) { if (this.enlist(i, c, guard, nerve)) { this.st[i] = ST.MARCH; this.timer[i] = 0; return; } } else if (hd < INF && this.load[i] <= 0) { this.st[i] = ST.RETURN; return; }
    }
    const brave = guard || nerve < sp.courage;
    this.energy[i] -= DT;
    if (this.energy[i] <= 0 && hd < INF && att[cell] < 2) { this.st[i] = ST.RETURN; this.load[i] = 0; return; }
    if (c.alarm > 0 && hd < 160 && hd < INF && (guard || nerve < 0.75)) {
      if (hd < 14) { this.enter(i, c, 1); return; }
      this.turn(i, datan2(c.fy[cell], c.fx[cell]), 9); this.move(i, speed * 1.1); return;
    }
    const raft = c.raft;
    if (raft && raft.phase === 0 && raft.life > 25) {
      const d = len(raft.lx - x, raft.ly - y);
      if (d < 1.5) { if (raft.n < 26) { this.st[i] = ST.RAFT; return; } } else if (d < 24 && nerve < 0.8) { this.turn(i, datan2(raft.ly - y, raft.lx - x), 7); this.move(i, speed); return; }
    }
    if (!guard) {
      const si = this.srcCell[cell];
      if (si >= 0) {
        const s = this.sources[si];
        if (sp.diet[s.kind] > 0 && s.amount > 0.6 && !(s.kind === 'follaje' && this.rain > 0.55) && dang[cell] < 5) {
          s.seen |= 1 << c.id;
          const d = len(s.x - x, s.y - y);
          if (d < (s.prop >= 0 ? 1.9 : 1.5) + k.size * 0.2) { this.st[i] = ST.HARVEST; this.tgt[i] = si; this.timer[i] = s.kind === 'follaje' ? 1.7 : 1.1; return; }
          this.turn(i, datan2(s.y - y, s.x - x), 8); this.move(i, speed); return;
        }
      }
      if (this.mem[i]) {
        const d = len(this.mx[i] - x, this.my[i] - y);
        if (d < 2.2) this.mem[i] = 0;
        else if (food[cell] < 1 || M.memory) this.turn(i, datan2(this.my[i] - y, this.mx[i] - x) + rng.range(-0.5, 0.5), 3);
      }
    }
    if ((this.tick + i) % 2 === 0) {
      const scout = nerve > 0.9 && !guard;
      const hx = this.h[i], L = 2.3;
      let best = -INF, ba = hx, sig = 0;
      for (let q = -2; q <= 2; q++) {
        const a = hx + q * 0.55, X = x + dcos(a) * L, Y = y + dsin(a) * L, j = this.cell(X, Y);
        let v = -Math.abs(q) * 0.05 + rng.next() * 0.12;
        if (!this.pass(X, Y)) v -= 2;
        const out = c.home[j] >= hd ? 1 : 0.3, f = food[j], t = att[j], g = dang[j];
        const sf = guard ? 0 : ((sp.trail * f) / (f + 7)) * (scout ? 0.15 : 1), sa = brave ? (1.5 * t) / (t + 5) : 0;
        v += (sf + sa) * out - (3 * g) / (g + 5);
        sig = Math.max(sig, sf + sa);
        if (v > best) { best = v; ba = a; }
      }
      if (sig < 0.08) {
        ba += rng.range(-0.55, 0.55);
        // Las guardianas rondan cerca del nido; las exploradoras se alejan.
        if (hd < INF) {
          if (guard && hd > 170) ba = datan2(c.fy[cell], c.fx[cell]) + rng.range(-0.8, 0.8);
          else if (!guard && this.energy[i] > 44 && !this.mem[i] && rng.chance(0.2)) ba = datan2(-c.fy[cell], -c.fx[cell]) + rng.range(-1.2, 1.2);
        }
      } else if (st === ST.SEARCH && sig > 0.3) this.energy[i] += DT;
      this.turn(i, ba, sig < 0.08 ? 5 : 9);
    }
    this.move(i, guard && att[cell] < 0.5 ? speed * 0.75 : speed);
  }

  /** Camino a la marca, espera en ella y marcha de asalto. */
  private march(i: number, c: Colony): void {
    const o = this.ord[i], x = this.x[i], y = this.y[i], rng = this.rng, k = c.sp.castes[this.caste[i]];
    const wet = (1 + ((c.sp.night - 1) * (1 - c.mods.night) + c.mods.dark - 1) * this.night) * (1 - this.rain * 0.15);
    if (this.timer[i] > 0) this.timer[i] -= DT;
    if (o === 0) { this.release(i); return; }
    if (o === ORD.SCOUT) {
      // Llegada al sitio: se abre en abanico y busca por su cuenta. Lo que vea lo sabrá la colonia.
      const e = c.scout, a = e ? this.downhill(this.war[c.id][3], x, y) : NaN;
      if (!e || a !== a || len(e.x - x, e.y - y) < 4) { this.ord[i] = 0; this.st[i] = ST.SEARCH; this.energy[i] = 34; this.mem[i] = 0; return; }
      this.turn(i, a + rng.range(-0.7, 0.7), 7); this.move(i, k.speed * 1.12 * wet);
      return;
    }
    const go = o >= ORD.STRIKE, f = go ? null : c.flags[o - ORD.FLAG];
    if (go ? !c.strike : !f) { this.release(i); return; }
    if (f && len(f.x - x, f.y - y) < gatherR(f)) {
      // En la marca se tocan las antenas y giran despacio, atentas.
      const full = this.hpOf(c, this.caste[i]);
      if (c.mods.camp && this.hp[i] < full) this.hp[i] = Math.min(full, this.hp[i] + full * 0.04 * DT);
      if ((this.tick + i) % 14 === 0) this.turn(i, this.h[i] + rng.range(-1.6, 1.6), 22);
      if ((this.tick + i) % 40 < 9) this.move(i, k.speed * 0.3);
      return;
    }
    const a = this.downhill(this.war[c.id][go ? 2 : o - ORD.FLAG], x, y);
    if (a === a) this.turn(i, a + rng.range(-0.35, 0.35), 8);
    else if (f) this.turn(i, datan2(f.y - y, f.x - x), 5);
    else { this.release(i); return; }
    this.move(i, (this.timer[i] > 0 ? k.speed * 1.15 : marchSpeed(c)) * wet);
  }
  /** Quien puede pelear acude a la marca con menos gente. */
  private enlist(i: number, c: Colony, guard: boolean, nerve: number): boolean {
    if (!c.flags.length || this.ord[i] || !(guard || nerve < this.levy(c))) return false;
    const k = c.flags.length > 1 && c.flags[1].called < c.flags[0].called ? 1 : 0;
    this.ord[i] = ORD.FLAG + k; c.flags[k].called++;
    return true;
  }
  private atNest(c: Colony, x: number, y: number): boolean {
    for (const p of c.nests) if (p.build >= 1 && len(p.x - x, p.y - y) < 1.3) return true;
    return false;
  }

  private enter(i: number, c: Colony, wait: number): void {
    let b = 0, bd = INF;
    c.nests.forEach((p, q) => { const d = len(p.x - this.x[i], p.y - this.y[i]); if (p.build >= 1 && d < bd) { bd = d; b = q; } });
    this.nest[i] = b;
    if (this.load[i] > 0) {
      const kind = FOOD_KINDS[this.loadKind[i]], v = this.load[i] * c.sp.diet[kind] * (kind === 'carne' ? c.mods.meat : kind === 'nectar' ? c.mods.nectar : 1);
      if (kind === 'follaje') { c.leaves = Math.min(60 * c.gardens, c.leaves + v); c.gathered += v * 0.5; c.xp += v * 0.12; } else this.store(c, v);
      this.load[i] = 0;
      this.emit('store', c.nests[b].x, c.nests[b].y, 0, c.id);
      // De dónde venía y cuánto rinde, para contar lo que trae cada rastro.
      this.emit('bring', this.mx[i], this.my[i], v, c.id, this.loadKind[i]);
    }
    this.st[i] = ST.INSIDE; this.timer[i] = wait; this.x[i] = c.nests[b].x; this.y[i] = c.nests[b].y;
  }

  private stepInside(i: number, c: Colony): void {
    const k = c.sp.castes[this.caste[i]], p = c.nests[Math.min(this.nest[i], c.nests.length - 1)];
    this.x[i] = p.x; this.y[i] = p.y;
    const full = this.hpOf(c, this.caste[i]);
    if (this.hp[i] < full && c.food > 0) this.hp[i] = Math.min(full, this.hp[i] + full * 0.03 * DT);
    if (c.invaders > 0) {
      const inv = this.invadersOf[c.id];
      if (this.cd[i] <= 0 && inv.length) {
        const j = inv[this.rng.int(inv.length)];
        this.cd[i] = k.cd * this.rng.range(0.85, 1.2);
        // Divididas entre dos entradas, cada defensora llega tarde a la mitad de los golpes.
        const s = this.colonies[this.col[j]].strike;
        if (this.alive[j]) this.hurt(i, j, s?.pincer && s.foe === c.id ? 0.85 : 1.4 * c.mods.nestDef);
      }
      return;
    }
    this.timer[i] -= DT;
    if (this.timer[i] > 0) return;
    this.timer[i] = this.rng.range(0.6, 1.4);
    if (this.hp[i] < k.hp * 0.5 || k.role === 'garden') return;
    const call = this.ord[i] > 0 && this.ord[i] !== ORD.SCOUT || this.enlist(i, c, k.role === 'guard', ((this.gen[i] * 7919 + i * 104729) % 100) / 100);
    const e = c.scout;
    if (e && !call && k.role === 'forage' && e.sent < SCOUTS && c.inside > 2) {
      e.sent++; this.ord[i] = ORD.SCOUT; this.st[i] = ST.MARCH; this.timer[i] = 0;
    } else if (call) {
      if (c.door <= 0) { this.timer[i] = 0.3; return; }
      const f = c.flags[this.ord[i] - ORD.FLAG];
      if (f && c.mods.barracks) c.nests.forEach((q, m) => { if (q.build >= 1 && len(q.x - f.x, q.y - f.y) < len(c.nests[this.nest[i]].x - f.x, c.nests[this.nest[i]].y - f.y)) this.nest[i] = m; });
      this.st[i] = ST.MARCH; this.timer[i] = 0; } else if (k.role === 'forage') {
      const need = Math.max(1, c.brood.length * 0.16 - this.roleCount(c, 'garden') * 0.5);
      if (c.inside <= need || (c.emig && this.rng.chance(0.8))) return;
      if (this.rain > 0.6 && c.species === 'atta' && this.rng.chance(0.75)) return;
      this.st[i] = ST.SEARCH; this.energy[i] = this.rng.range(48, 75);
    } else {
      const at = c.ph[1][this.cell(p.x, p.y)] > 0.5;
      if (!at && this.rng.chance(0.75)) return;
      this.st[i] = ST.PATROL; this.energy[i] = at ? 90 : this.rng.range(25, 45);
    }
    c.inside--;
    this.tk[i] = 0;
    // Quien recuerda una fuente sale orientada hacia ella.
    this.h[i] = this.mem[i] ? datan2(this.my[i] - p.y, this.mx[i] - p.x) : this.rng.range(-PI, PI);
    for (let q = 0; q < 8; q++) {
      const a = this.h[i] + q * 0.8, X = p.x + dcos(a) * 1.9, Y = p.y + dsin(a) * 1.9;
      if (this.pass(X, Y)) { this.h[i] = wrapAngle(a); this.x[i] = X; this.y[i] = Y; this.ox[i] = X; this.oy[i] = Y; return; }
    }
  }

  private stepInvade(i: number, c: Colony): void {
    const o = this.colonies[this.tgt[i]], k = c.sp.castes[this.caste[i]], p = o.nests[Math.min(this.tgen[i], o.nests.length - 1)];
    this.x[i] = p.x; this.y[i] = p.y; this.timer[i] += DT;
    if (!o.alive) { this.eject(i, p.x, p.y); if (this.ord[i]) { this.st[i] = ST.MARCH; return; } this.st[i] = k.role === 'guard' ? ST.PATROL : ST.SEARCH; this.energy[i] = 40; return; }
    if (this.timer[i] < 1.2 || this.cd[i] > 0) return;
    this.cd[i] = k.cd * this.rng.range(0.85, 1.2);
    const def = this.insideOf[o.id];
    if (def.length && !this.rng.chance(reachQueen(def.length, o.invaders, !!c.strike?.pincer && c.strike.foe === o.id))) {
      const j = def[this.rng.int(def.length)];
      if (this.alive[j] && this.st[j] === ST.INSIDE) { this.hurt(i, j, 1); return; }
    }
    const main = this.tgen[i] === 0;
    if (main) {
      o.queenHp -= this.damage(i, c);
      if (o.queenHp <= 0) this.fall(o, c);
    } else {
      p.hp -= this.damage(i, c);
      if (p.hp <= 0) {
        const q = o.nests.indexOf(p);
        o.nests.splice(q, 1); o.homeDirty = true;
        for (let j = 0; j < this.hi; j++) if (this.alive[j]) {
          if (this.col[j] === o.id && this.nest[j] >= q) this.nest[j] = this.nest[j] === q ? 0 : this.nest[j] - 1;
          if (this.st[j] === ST.INVADE && this.tgt[j] === o.id && this.tgen[j] >= q) { if (this.tgen[j] === q) { this.st[j] = ST.PATROL; this.energy[j] = 40; } else this.tgen[j]--; }
        }
        this.emit('nest', p.x, p.y, 1, o.id);
      }
    }
    // La cría robada alimenta a la vencedora.
    if (o.alive && o.brood.length && this.rng.chance(0.18) && c.sp.diet.carne > 0) {
      const b = o.brood.pop()!;
      this.load[i] = Math.min(k.carry || 1, 1 + b.p * 2); this.loadKind[i] = 3; this.mem[i] = 0; this.st[i] = ST.RETURN; this.energy[i] = 60; this.ord[i] = 0;
    }
  }

  private fall(o: Colony, by: Colony | null, why = 0): void {
    if (o.mods.queen2 && !o.spare) {
      // Otra reina ocupa su lugar y las asaltantes salen despedidas en la confusión.
      o.spare = true; o.queenHp = o.sp.queenHp * 0.5;
      for (const i of this.invadersOf[o.id]) if (this.alive[i] && this.st[i] === ST.INVADE) { this.eject(i, o.nests[0].x, o.nests[0].y); this.st[i] = this.ord[i] ? ST.MARCH : ST.RETURN; this.stun[i] = 2.5; }
      this.emit('heir', o.nests[0].x, o.nests[0].y, 0, o.id);
      return;
    }
    o.alive = false; o.queenHp = 0; o.raft = null; o.emig = null; o.flags.length = 0; o.strike = null; o.threat = null;
    const p = o.nests[0];
    this.emit('queen', p.x, p.y, 0, o.id);
    tell(this, 'reina', o.id, by?.id ?? -1, why);
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) {
      if (this.col[i] === o.id) { this.st[i] = ST.LOST; this.ord[i] = 0; this.load[i] = 0; this.x[i] = clamp(this.x[i] + this.rng.range(-1, 1), 2, this.map.n - 2); }
    }
    for (const a of o.ph) a.fill(0);
    if (by) this.store(by, 40);
    const left = this.colonies.filter((c) => c.alive);
    if (left.length <= 1) { this.over = true; this.winner = left[0]?.id ?? -1; }
  }

  private damage(i: number, c: Colony): number {
    const sp = c.sp, k = sp.castes[this.caste[i]];
    const M = c.mods, cell = this.cell(this.x[i], this.y[i]), hd = c.home[cell];
    let d = k.dmg * (1 + Math.min(sp.mobMax + M.mob * 8, this.ally[i] * (sp.mob + M.mob)));
    if (c.species === 'oecophylla' && hd < Math.max(150, M.homeR)) d *= 1.25;
    if (hd < M.homeR) d *= M.homeDmg;
    if (M.turf > 1 && c.ph[0][cell] > 1.2) d *= M.turf;
    if (M.raid > 1 && raiding(this.ord[i])) d *= M.raid;
    if (M.dark > 1) d *= 1 + (M.dark - 1) * this.night;
    return d * this.rng.range(0.8, 1.2);
  }
  private hurt(i: number, j: number, mul: number): void {
    const a = this.colonies[this.col[i]], b = this.colonies[this.col[j]];
    let d = this.damage(i, a) * mul;
    if (b.species === 'oecophylla' && b.home[this.cell(this.x[j], this.y[j])] < Math.max(150, b.mods.homeR)) d *= 0.8;
    if (this.load[j] > 0) d *= b.mods.loadArmor;
    if (b.mods.aura) d *= 0.75;
    const M = a.mods;
    if (M.grudge > 1 && a.harm[b.id] > 4) d *= M.grudge;
    // Por la espalda se golpea mejor: rodear a la rival compensa.
    if (this.outside(j) && this.outside(i) && dcos(datan2(this.y[i] - this.y[j], this.x[i] - this.x[j]) - this.h[j]) < -0.2) d *= 1.35;
    this.hp[j] -= d;
    const sting = a.species === 'paraponera' && (a.venom > 0 || this.rng.chance(Math.max(0.12, M.stun)));
    if (sting) this.stun[j] = Math.max(this.stun[j], a.venom > 0 ? 1.8 : 0.8);
    if (this.outside(j)) this.emit(sting ? 'sting' : 'bite', this.x[j], this.y[j], this.h[i], this.col[i], this.caste[i]);
    if (M.pin && this.rng.chance(M.pin)) this.stun[j] = Math.max(this.stun[j], 0.5);
    if (M.dot) this.dot[j] = Math.min(8, this.dot[j] + M.dot);
    if (this.outside(j)) {
      if (M.splash && a.sp.castes[this.caste[i]].role === 'guard') this.around(this.x[j], this.y[j], 1.5, (q) => { if (q !== j && this.col[q] === b.id) { this.hp[q] -= d * M.splash; if (this.hp[q] <= 0) this.slay(a, b, q); } });
      if (b.mods.call && b.cry <= 0) {
        b.cry = 1.5;
        this.around(this.x[j], this.y[j], b.mods.call, (q) => { if (this.col[q] === b.id && this.load[q] <= 0 && (this.st[q] === ST.SEARCH || this.st[q] === ST.PATROL || (this.st[q] === ST.FLEE && this.ord[q] === 0))) { this.st[q] = ST.FIGHT; this.tk[q] = 1; this.tgt[q] = i; this.tgen[q] = this.gen[i]; } });
      }
    }
    if (this.hp[j] <= 0 && this.alive[j]) this.slay(a, b, j);
  }
  private slay(a: Colony, b: Colony, j: number): void {
    a.kills++; b.harm[a.id]++; a.xp += b.sp.castes[this.caste[j]].cost * 0.9;
    this.kill(j);
  }
  /** Recorre las hormigas de fuera que están a menos de r. */
  private around(x: number, y: number, r: number, f: (j: number) => void): void {
    const H = this.hN, x0 = Math.max(0, ((x - r) / HCELL) | 0), x1 = Math.min(H - 1, ((x + r) / HCELL) | 0), y0 = Math.max(0, ((y - r) / HCELL) | 0), y1 = Math.min(H - 1, ((y + r) / HCELL) | 0);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (let q = this.hStart[cy * H + cx]; q < this.hStart[cy * H + cx + 1]; q++) {
      const j = this.hItems[q];
      if (this.alive[j] && this.outside(j) && len(this.x[j] - x, this.y[j] - y) < r) f(j);
    }
  }

  kill(i: number): void {
    const c = this.colonies[this.col[i]];
    if (this.outside(i)) this.emit('death', this.x[i], this.y[i], this.h[i], this.col[i], this.caste[i]);
    this.alive[i] = 0; this.gen[i]++;
    c.pop[this.caste[i]]--; c.lost++;
    while (this.hi > 0 && !this.alive[this.hi - 1]) this.hi--;
  }

  private stepFight(i: number, c: Colony, speed: number): void {
    const k = c.sp.castes[this.caste[i]], x = this.x[i], y = this.y[i];
    let tx: number, ty: number, reach = k.size * 0.45;
    let prey: Prey | undefined;
    const j = this.tgt[i];
    if (this.tk[i] === 1) {
      if (!this.alive[j] || this.gen[j] !== this.tgen[i] || !this.outside(j)) { this.calm(i, c); return; }
      tx = this.x[j]; ty = this.y[j]; reach += this.colonies[this.col[j]].sp.castes[this.caste[j]].size * 0.45;
    } else {
      prey = this.prey.find((p) => p.id === j);
      if (!prey) { this.calm(i, c); return; }
      tx = prey.x; ty = prey.y; reach += PREY[prey.kind].size * 0.42;
    }
    if (c.mods.reach && !prey && k.role === 'guard') reach += c.mods.reach;
    const d = len(tx - x, ty - y);
    if (d > c.sp.sense * 2.4 + c.mods.call) { this.calm(i, c); return; }
    this.turn(i, datan2(ty - y, tx - x), 12);
    const cell = this.cell(x, y);
    if ((this.tick + i) % 10 === 0) {
      this.scan(i, c.sp.sense);
      const a = c.ph[this.tk[i] === 1 ? 1 : 0];
      if (a[cell] < 8 && (this.tk[i] === 1 || c.sp.diet.carne > 0)) a[cell] += 1.4;
    }
    if (d > reach) { this.move(i, speed * 1.1); return; }
    if (this.cd[i] > 0) return;
    this.cd[i] = k.cd * this.rng.range(0.85, 1.2);
    if (prey) {
      prey.hp -= this.damage(i, c) * c.mods.prey;
      if (c.venom > 0) prey.stun = 1.5;
      this.emit(c.species === 'paraponera' ? 'sting' : 'bite', tx - (tx - x) * 0.4, ty - (ty - y) * 0.4, this.h[i], c.id, this.caste[i]);
      if (prey.hp <= 0) this.killPrey(prey, c);
    } else this.hurt(i, j, 1);
  }
  private calm(i: number, c: Colony): void {
    this.tk[i] = 0;
    this.st[i] = this.ord[i] ? ST.MARCH : this.load[i] > 0 ? ST.RETURN : c.sp.castes[this.caste[i]].role === 'guard' ? ST.PATROL : ST.SEARCH;
    this.energy[i] = Math.max(this.energy[i], 14);
  }

  private turn(i: number, a: number, rate: number): void {
    const d = wrapAngle(a - this.h[i]), m = rate * DT;
    this.h[i] = wrapAngle(this.h[i] + clamp(d, -m, m));
  }
  private wander(i: number, speed: number, k: number): void { this.turn(i, this.h[i] + this.rng.range(-1, 1) * k, 5); this.move(i, speed); }
  private move(i: number, speed: number): void {
    const s = speed * DT, x = this.x[i], y = this.y[i], h = this.h[i];
    let X = x + dcos(h) * s, Y = y + dsin(h) * s;
    if (this.pass(X, Y)) { this.x[i] = X; this.y[i] = Y; return; }
    const stuck = !this.pass(x, y);
    for (let k = 1; k <= 5; k++) {
      const a = h + this.side[i] * k * 0.55;
      X = x + dcos(a) * s; Y = y + dsin(a) * s;
      if (this.pass(X, Y) || stuck) { this.x[i] = clamp(X, 2, this.map.n - 2); this.y[i] = clamp(Y, 2, this.map.n - 2); this.h[i] = wrapAngle(a); return; }
    }
    this.h[i] = wrapAngle(h + PI * 0.8); this.side[i] = -this.side[i];
  }

  // ---------- Presas ----------
  private killPrey(p: Prey, c: Colony): void {
    this.prey.splice(this.prey.indexOf(p), 1);
    c.hunted++; c.xp += 4;
    this.emit('preydeath', p.x, p.y, p.h, c.id, 0, Object.keys(PREY).indexOf(p.kind));
    this.putSource({ ...newSource('carne', p.x, p.y, PREY[p.kind].meat, 0, -1, Object.keys(PREY).indexOf(p.kind)), seen: 1 << c.id });
    this.indexSources();
  }
  private stepPrey(): void {
    const rng = this.rng;
    if (this.tick % 20 === 0) for (let i = this.prey.length - 1; i >= 0; i--) if (this.time > (this.prey[i].gone ?? 1e9)) this.prey.splice(i, 1);
    for (const p of this.prey) {
      const d = PREY[p.kind];
      p.t -= DT; if (p.cd > 0) p.cd -= DT;
      if (p.stun > 0) { p.stun -= DT; p.moving = 0; continue; }
      let foe = -1, bd = p.kind === 'arana' ? 7 : 3.4, crowd = 0;
      if ((this.tick + p.id) % 3 === 0) {
        const H = this.hN, r = bd;
        for (let cy = Math.max(0, ((p.y - r) / HCELL) | 0); cy <= Math.min(H - 1, ((p.y + r) / HCELL) | 0); cy++)
          for (let cx = Math.max(0, ((p.x - r) / HCELL) | 0); cx <= Math.min(H - 1, ((p.x + r) / HCELL) | 0); cx++) {
            const q = cy * H + cx;
            for (let a = this.hStart[q]; a < this.hStart[q + 1]; a++) {
              const j = this.hItems[a];
              if (!this.alive[j]) continue;
              const e = len(this.x[j] - p.x, this.y[j] - p.y);
              if (e < 3) crowd++;
              if (e < bd) { bd = e; foe = j; }
            }
          }
        if (foe >= 0) {
          const a = datan2(this.y[foe] - p.y, this.x[foe] - p.x);
          if (p.kind === 'arana') { p.h = crowd > 9 && p.hp < d.hp * 0.45 ? a + PI : a; p.moving = 2; p.t = 0.6; } else if (d.dmg > 0) { p.h = wrapAngle(p.h + clamp(wrapAngle(a - p.h), -0.3, 0.3)); p.moving = 0; p.t = 0.6; } else if (p.kind === 'saltamontes' && p.jump <= 0 && p.cd <= 0) { p.h = a + PI + rng.range(-0.7, 0.7); p.jump = 0.5; p.cd = 4.5; this.emit('hop', p.x, p.y, 0); } else { p.h = a + PI + rng.range(-0.5, 0.5); p.moving = 1; p.t = 1; }
          if (d.dmg > 0 && p.cd <= 0 && bd < d.size * 0.42 + 0.9) {
            p.cd = d.cd; this.hp[foe] -= d.dmg * rng.range(0.8, 1.2);
            this.emit('bite', this.x[foe], this.y[foe], p.h, this.col[foe], this.caste[foe]);
            if (this.hp[foe] <= 0) this.kill(foe);
          }
        }
      }
      if (p.t <= 0) { p.t = rng.range(1, 4.5); p.moving = rng.chance(0.55) ? 1 : 0; p.h = wrapAngle(p.h + rng.range(-1, 1)); }
      let s = p.jump > 0 ? 11 : p.moving === 2 ? d.speed : p.moving === 1 ? d.speed * (p.kind === 'arana' ? 0.35 : 1) : 0;
      if (this.night > 0.5 && p.kind !== 'arana') s *= p.jump > 0 ? 1 : 0.6;
      if (p.jump > 0) p.jump -= DT;
      if (s > 0) {
        const X = p.x + dcos(p.h) * s * DT, Y = p.y + dsin(p.h) * s * DT;
        const nestNear = p.kind === 'arana' && this.colonies.some((c) => c.nests.some((q) => len(q.x - X, q.y - Y) < 13));
        if (this.pass(X, Y) && !nestNear) { p.x = X; p.y = Y; } else { p.h = wrapAngle(p.h + 2.2 + rng.next()); p.jump = 0; if (!this.pass(p.x, p.y)) { const m = this.map.n / 2, l = len(m - p.x, m - p.y) || 1; p.x += ((m - p.x) / l) * 0.05; p.y += ((m - p.y) / l) * 0.05; } }
      }
    }
  }

  /** Huella del estado completo, para comprobar el determinismo. */
  checksum(): number {
    let h = 2166136261 ^ this.tick;
    const add = (v: number): void => { h = Math.imul(h ^ (Math.fround(v * 1000) | 0), 16777619); };
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) { add(this.x[i]); add(this.y[i]); add(this.h[i]); add(this.st[i]); add(this.hp[i]); }
    for (const c of this.colonies) { add(c.food); add(c.queenHp); add(c.brood.length); for (const a of c.ph) for (let i = 0; i < a.length; i += 37) add(a[i]); }
    for (const p of this.prey) { add(p.x); add(p.y); }
    return h >>> 0;
  }
  /** Fuerza relativa para desempatar partidas largas. */
  score(c: Colony): number {
    if (!c.alive) return 0;
    let s = c.food * 0.05 + (c.queenHp / c.sp.queenHp) * 20;
    c.sp.castes.forEach((k, i) => { s += c.pop[i] * k.cost; });
    for (const p of this.places) if (p.owner === c.id) s += 25;
    return s;
  }
}

const NX = [1, -1, 0, 0, 1, 1, -1, -1], NY = [0, 0, 1, -1, 1, -1, 1, -1], NC = [10, 10, 10, 10, 14, 14, 14, 14];
const NW = [1, 1, 1, 1, 0.7071, 0.7071, 0.7071, 0.7071];
