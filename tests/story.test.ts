import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { causeOf, held, tell, turningPoint } from '../src/sim/story.ts';
import { causeText, turnText } from '../src/ui/report.ts';
import { loadWorld, saveWorld } from '../src/sim/save.ts';
import { STAGES, advance, newRun, runSetup } from '../src/ui/expedition.ts';
import { HITOS } from '../src/sim/perks.ts';

const two: WorldSetup = { seed: 7, biome: 'selva', colonies: [{ species: 'atta', human: true }, { species: 'solenopsis', difficulty: 2 }] };
const step = (w: World, s: number): void => { for (let i = 0; i < s * 20 && !w.over; i++) { w.step(); w.events.length = 0; } };

describe('crónica y resumen', () => {
  it('una derrota real deja momento decisivo, causa y consejo con cifras', () => {
    const w = new World(two);
    step(w, 1200);
    expect(w.over).toBe(true); expect(w.winner).toBe(1);
    const t = turningPoint(w, 0, false)!, c = causeOf(w, 0)!;
    expect(t.t).toBeGreaterThan(60); expect(t.t).toBeLessThanOrEqual(w.time + 5);
    expect(turnText(w, 0, t)).toMatch(/\d/);
    const x = causeText(w, c);
    expect(x.why).toMatch(/\d/); expect(x.tip.length).toBeGreaterThan(20);
    expect(`${x.why}${x.tip}`).not.toMatch(/undefined|NaN/);
  });
  it('quien gana no recibe una causa de derrota', () => { const w = new World(two); step(w, 1200); expect(causeOf(w, 1)).toBeNull(); });
  it('distingue morir por hambre, por la crecida y con las guerreras fuera', () => {
    const lose = (f: (w: World) => void): string => { const w = new World(two); step(w, 100); f(w); w.colonies[0].alive = false; return causeOf(w, 0)!.k; };
    expect(lose((w) => tell(w, 'reina', 0, -1, 1))).toBe('crecida');
    expect(lose((w) => tell(w, 'reina', 0, -1, 2))).toBe('extincion');
    expect(lose((w) => { w.colonies[0].hungry = 90; tell(w, 'reina', 0, 1, 0); })).toBe('hambre');
    expect(lose((w) => { tell(w, 'entran', 0, 1, 30, 4, 12); tell(w, 'reina', 0, 1, 0); })).toBe('fuera');
  });
  it('reparte el tiempo de cada lugar entre quienes lo tuvieron', () => {
    const w = new World(two); step(w, 100); w.log.length = 0;
    const id = String(w.places[0].id);
    tell(w, 'lugar', 0, -1, 0, 0, 0, id).t = 0; tell(w, 'lugar', 1, 0, 0, 0, 0, id).t = 50;
    const h = held(w); expect(h[0]).toBeCloseTo(0.5, 1); expect(h[1]).toBeCloseTo(0.5, 1);
  });
  it('la crónica se guarda, y una partida sin ella se abre igual', () => {
    const w = new World(two); step(w, 420);
    const d = JSON.parse(JSON.stringify(saveWorld(w)));
    expect(w.log.length).toBeGreaterThan(0);
    expect(loadWorld(structuredClone(d)).log).toEqual(w.log);
    delete d.log; delete d.colonies[0].hungry;
    const old = loadWorld(d); expect(old.log).toEqual([]); expect(old.colonies[0].hungry).toBe(0); step(old, 20);
  });
});

describe('expedición', () => {
  it('conserva lo elegido y limita las cartas de cada mapa', () => {
    const r = newRun('eciton', 5);
    for (let k = 0; k < STAGES.length; k++) {
      const w = new World(runSetup(r)), c = w.colonies[0];
      expect(c.perks).toEqual(r.perks);
      let got = 0;
      for (let i = 0; i < 8; i++) { c.xp = HITOS.at(-1)! + 1; for (let q = 0; q < 40; q++) w.step(); if (c.offer) { expect(c.offer.every((id) => !c.perks.includes(id))).toBe(true); w.commands.push({ t: 'adapt', col: 0, id: c.offer[0] }); got++; w.step(); } }
      expect(got).toBe(STAGES[k].picks);
      expect(advance(r, c.perks, 100)).toBe(k === STAGES.length - 1);
    }
    expect(new Set(r.perks).size).toBe(8);
  }, 20000);
  it('la misma semilla da el mismo viaje, sin la propia especie como rival', () => {
    for (let s = 1; s < 30; s++) { const a = newRun('atta', s), b = newRun('atta', s); a.stage = b.stage = s % 5; expect(runSetup(a)).toEqual(runSetup(b)); expect(runSetup(a).colonies.slice(1).every((c) => c.species !== 'atta')).toBe(true); }
  });
});
