import { describe, expect, it } from 'vitest';
import { ST, World } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { FOOTHOLD, NOTICE, SEASON } from '../src/sim/wild.ts';
import { BIOMES } from '../src/sim/map.ts';
import { loadWorld, saveWorld } from '../src/sim/save.ts';

const idle = (seed: number, extra: Partial<WorldSetup> = {}): WorldSetup => ({ seed, biome: BIOMES[seed % 3], colonies: [{ species: 'atta', ai: false }, { species: 'atta', ai: false }], ...extra });
const run = (w: World, s: number): void => { for (let i = 0; i < s * 20 && !w.over; i++) w.step(); };
/** Lleva hormigas de una colonia a un punto y las deja quietas allí. */
const put = (w: World, col: number, n: number, x: number, y: number): void => { let k = 0; for (let i = 0; i < w.hi && k < n; i++) if (w.alive[i] && w.col[i] === col && w.caste[i] === 0) { w.st[i] = ST.SEARCH; w.x[i] = x + (k % 5) * 0.4; w.y[i] = y + Math.floor(k / 5) * 0.4; w.stun[i] = 0.2; w.energy[i] = 60; k++; } };

describe('lugares y eventos', () => {
  it('los lugares quedan a una distancia parecida de las dos colonias', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const w = new World(idle(seed)), d = w.colonies.map((c) => w.places.map((p) => c.home[w.cell(p.x, p.y)] / 10));
      expect(w.places.length, `semilla ${seed}`).toBeGreaterThanOrEqual(2);
      const best = d.map((q) => Math.min(...q));
      expect(Math.abs(best[0] - best[1]), `semilla ${seed}`).toBeLessThan(14);
      for (const q of d) for (const v of q) expect(v).toBeLessThan(400);
    }
  });
  it('lo toma quien tiene mayoría, da comida y con fuerzas iguales no cambia', () => {
    const w = new World(idle(3, { fog: false, prey: 0, spiders: 0 })), p = w.places[0], [a, b] = w.colonies;
    for (let i = 0; i < 20 * 20; i++) { put(w, 0, 10, p.x, p.y); w.step(); }
    expect(p.owner).toBe(0);
    const before = a.gathered; run(w, 10); expect(a.gathered).toBeGreaterThan(before + 2);
    p.owner = -1; p.hold = 0; p.n = [FOOTHOLD * 2, FOOTHOLD * 2];
    for (let i = 0; i < 20 * 10; i++) { put(w, 0, 8, p.x - 2, p.y); put(w, 1, 8, p.x + 2, p.y); for (let k = 0; k < w.hi; k++) if (w.alive[k] && w.outside(k)) w.hp[k] = 99; w.step(); }
    expect(p.owner).toBe(-1); expect(b.alive).toBe(true);
  });
  it('cada evento se anuncia con tiempo y la gran crecida cierra la partida antes de 15 minutos aunque nadie ataque', () => {
    const w = new World(idle(2)); let told = -1, n = 0;
    for (let i = 0; i < 20 * 900 && !w.over; i++) {
      w.step();
      for (const e of w.events) { if (e.k === 'omen') told = w.time; if (e.k === 'event') { n++; expect(w.time - told).toBeGreaterThanOrEqual(NOTICE - 0.5); } }
      w.events.length = 0;
    }
    expect(n).toBeGreaterThanOrEqual(4);
    expect(w.over).toBe(true); expect(w.drowned).toBe(true); expect(w.winner).toBeGreaterThanOrEqual(0);
    expect(w.time).toBeGreaterThan(SEASON.start);
  });
  it('guardar en mitad de un evento da la misma partida', () => {
    const w = new World({ seed: 21, biome: 'ribera', colonies: [{ species: 'eciton' }, { species: 'paraponera' }] });
    while (!w.omen?.on) w.step();
    run(w, 5);
    const v = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))));
    run(w, 70); run(v, 70);
    expect(JSON.parse(JSON.stringify([v.places, v.omen, v.nextOmen, v.water]))).toEqual(JSON.parse(JSON.stringify([w.places, w.omen, w.nextOmen, w.water])));
    expect(v.x.slice(0, v.hi)).toEqual(w.x.slice(0, w.hi));
  });
  it('en calma o sin selva viva no hay nada de esto', () => {
    for (const extra of [{ calm: true }, { wild: false }, { plain: true }]) { const w = new World(idle(4, extra)); run(w, 200); expect(w.places).toEqual([]); expect(w.omen).toBeNull(); }
  });
});
