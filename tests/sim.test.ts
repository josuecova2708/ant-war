import { describe, expect, it } from 'vitest';
import { World, ST, CH } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { generateMap, BIOMES } from '../src/sim/map.ts';
import { Rng, datan2, dcos, dsin } from '../src/sim/math.ts';

const duel = (seed = 5, extra: Partial<WorldSetup> = {}): WorldSetup => ({ seed, biome: 'selva', colonies: [{ species: 'atta' }, { species: 'atta' }], ...extra });
const run = (w: World, s: number): World => { for (let i = 0; i < s * 20; i++) { w.step(); w.events.length = 0; } return w; };

describe('matemática determinista', () => {
  it('aproxima seno, coseno y arcotangente', () => {
    for (let a = -12; a < 12; a += 0.037) {
      expect(dsin(a)).toBeCloseTo(Math.sin(a), 5);
      expect(dcos(a)).toBeCloseTo(Math.cos(a), 5);
      expect(Math.abs(datan2(Math.sin(a), Math.cos(a)) - Math.atan2(Math.sin(a), Math.cos(a)))).toBeLessThan(1e-3);
    }
  });
  it('el generador es repetible y uniforme', () => {
    const a = new Rng(9), b = new Rng(9);
    let m = 0;
    for (let i = 0; i < 5000; i++) { const v = a.next(); expect(v).toBe(b.next()); m += v; }
    expect(m / 5000).toBeCloseTo(0.5, 1);
  });
});

describe('determinismo', () => {
  it('misma semilla y órdenes dan el mismo estado', () => {
    const go = (): number => {
      const w = new World(duel(11));
      for (let i = 0; i < 1500; i++) {
        if (i === 200) w.commands.push({ t: 'paint', col: 0, ch: CH.FOOD, x0: 40, y0: 90, x1: 60, y1: 80 });
        if (i === 300) w.commands.push({ t: 'mix', col: 0, mix: [4, 4, 1] });
        w.step();
      }
      return w.checksum();
    };
    expect(go()).toBe(go());
  });
  it('semillas distintas divergen', () => {
    expect(run(new World(duel(1)), 10).checksum()).not.toBe(run(new World(duel(2)), 10).checksum());
  });
});

describe('mapas', () => {
  it('siempre conectan los nidos y ofrecen comida cercana', () => {
    for (let seed = 1; seed <= 12; seed++) for (const biome of BIOMES) {
      const w = new World({ seed, biome, colonies: [{ species: 'atta' }, { species: 'atta' }] });
      const [a, b] = w.colonies;
      expect(a.home[w.cell(b.nests[0].x, b.nests[0].y)], `${biome} ${seed}`).toBeLessThan(1e9);
      const near = w.sources.filter((s) => Math.hypot(s.x - a.nests[0].x, s.y - a.nests[0].y) < 32).length;
      expect(near, `${biome} ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('con cuatro colonias todas quedan conectadas y con comida', () => {
    for (let seed = 1; seed <= 6; seed++) for (const biome of BIOMES) {
      const w = new World({ seed, biome, colonies: [0, 1, 2, 3].map(() => ({ species: 'atta' as const })) });
      for (const c of w.colonies) {
        expect(w.colonies[0].home[w.cell(c.nests[0].x, c.nests[0].y)], `${biome} ${seed} ${c.id}`).toBeLessThan(1e9);
        expect(w.sources.filter((s) => Math.hypot(s.x - c.nests[0].x, s.y - c.nests[0].y) < 32).length, `${biome} ${seed} ${c.id}`).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it('la tormenta hace crecer el agua y luego baja', () => {
    const w = new World({ seed: 4, biome: 'ribera', storms: 6, colonies: [{ species: 'solenopsis', ai: false }, { species: 'atta', ai: false }] });
    let top = 0, back = false;
    for (let i = 0; i < 20 * 260; i++) { w.step(); top = Math.max(top, w.water); if (top > w.map.baseWater + 0.3 && w.water < top - 0.2) back = true; }
    expect(top).toBeGreaterThan(w.map.baseWater + 0.3);
    expect(back).toBe(true);
  });
  it('son iguales para la misma semilla', () => {
    expect(generateMap(8, 'ribera', 2).height).toEqual(generateMap(8, 'ribera', 2).height);
  });
});

describe('feromonas', () => {
  it('la pintura gasta reserva y se evapora', () => {
    const w = new World(duel(3, { colonies: [{ species: 'atta', human: true }, { species: 'atta', ai: false }], calm: true }));
    const c = w.colonies[0], n = c.nests[0], x = 72, y = 72;
    w.commands.push({ t: 'paint', col: 0, ch: CH.DANGER, x0: x, y0: y, x1: x + 8, y1: y });
    w.step();
    expect(c.paint).toBeLessThan(100);
    const v0 = c.ph[CH.DANGER][w.cell(x + 4, y)];
    expect(v0).toBeGreaterThan(5);
    run(w, 40);
    const v1 = c.ph[CH.DANGER][w.cell(x + 4, y)];
    expect(v1).toBeLessThan(v0 * 0.8);
    expect(n).toBeDefined();
  });
  it('quien vuelve cargada refuerza el rastro', () => {
    const w = run(new World(duel(7, { calm: true })), 60);
    let total = 0;
    for (const v of w.colonies[0].ph[CH.FOOD]) total += v;
    expect(total).toBeGreaterThan(50);
    expect(w.colonies[0].gathered).toBeGreaterThan(10);
  });
});

describe('colonia', () => {
  it('crece y mantiene cuentas coherentes', () => {
    const w = run(new World(duel(4)), 150);
    for (const c of w.colonies) {
      const real = c.sp.castes.map((_, k) => { let s = 0; for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === c.id && w.caste[i] === k) s++; return s; });
      expect(c.pop).toEqual(real);
      expect(w.popOf(c)).toBeGreaterThan(40);
      expect(c.food).toBeGreaterThanOrEqual(0);
    }
  });
  it('sin reina la colonia cae y termina la partida', () => {
    const w = new World(duel(6, { colonies: [{ species: 'atta', scale: 4 }, { species: 'atta', scale: 0.1, ai: false }] }));
    run(w, 1);
    const foe = w.colonies[1];
    let sent = 0;
    for (let i = 0; i < w.hi && sent < 60; i++) if (w.alive[i] && w.col[i] === 0) { w.st[i] = ST.INVADE; w.tgt[i] = 1; w.tgen[i] = 0; w.timer[i] = 0; sent++; }
    run(w, 60);
    expect(foe.alive).toBe(false);
    expect(w.over).toBe(true);
    expect(w.winner).toBe(0);
  });
  it('pausar la puesta detiene los huevos', () => {
    const w = new World(duel(8, { colonies: [{ species: 'atta', human: true }, { species: 'atta', ai: false }] }));
    w.commands.push({ t: 'mix', col: 0, mix: [0, 0, 0] });
    run(w, 90);
    expect(w.colonies[0].brood.length).toBe(0);
  });
  it('la mezcla pedida dirige qué castas nacen', () => {
    const mk = (mix: number[]): World => { const w = new World(duel(9, { calm: true, colonies: [{ species: 'atta', human: true, food: 200 }, { species: 'atta', ai: false }] })); w.commands.push({ t: 'mix', col: 0, mix }); return run(w, 120); };
    expect(mk([1, 8, 0]).colonies[0].pop[1]).toBeGreaterThan(mk([8, 0, 1]).colonies[0].pop[1] + 3);
  });
  it('las defensoras del nido pueden rechazar una invasión pequeña', () => {
    const w = new World(duel(6, { colonies: [{ species: 'atta', scale: 1 }, { species: 'atta', scale: 3, ai: false }] }));
    run(w, 1);
    let sent = 0;
    for (let i = 0; i < w.hi && sent < 5; i++) if (w.alive[i] && w.col[i] === 0) { w.st[i] = ST.INVADE; w.tgt[i] = 1; w.tgen[i] = 0; w.timer[i] = 0; sent++; }
    run(w, 40);
    expect(w.colonies[1].alive).toBe(true);
    expect(w.colonies[1].kills).toBeGreaterThanOrEqual(4);
  });
});
