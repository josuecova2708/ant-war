import { describe, expect, it } from 'vitest';
import { ST, World } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { ORD, strikeBlock } from '../src/sim/war.ts';
import { stage } from '../src/sim/ai.ts';
import { loadWorld, saveWorld } from '../src/sim/save.ts';

const base: WorldSetup = { seed: 5, biome: 'selva', calm: true, fog: false, spiders: 0, prey: 0, colonies: [{ species: 'atta', ai: false, scale: 3 }, { species: 'atta', ai: false }] };
const run = (w: World, s: number): void => { for (let i = 0; i < s * 20; i++) w.step(); };
const muster = (two = false, foeScale = 1, seed = 5): World => {
  const w = new World({ ...base, seed, colonies: [base.colonies[0], { ...base.colonies[1], scale: foeScale }] }), [a, b] = w.colonies;
  a.mix = [2, 8, 1]; run(w, 5);
  const p = stage(w, a, b, two ? -0.9 : 0)!, q = two ? stage(w, a, b, 0.9) : null;
  w.commands.push({ t: 'rally', col: 0, k: 0, x: p.x, y: p.y });
  if (q) w.commands.push({ t: 'rally', col: 0, k: 1, x: q.x, y: q.y });
  run(w, 70);
  return w;
};

describe('reunión y asalto', () => {
  it('las guerreras se juntan en la marca y salen a la vez', () => {
    const w = muster(), [a] = w.colonies, n = a.flags[0].n;
    expect(n).toBeGreaterThan(8);
    w.commands.push({ t: 'assault', col: 0, foe: 1 }); w.step();
    expect(a.strike!.sent).toBeGreaterThanOrEqual(n);
    // La primera y la última llegan casi juntas.
    const at: number[] = [];
    for (let i = 0; i < 400 && at.length < n * 0.6; i++) { w.step(); for (const e of w.events) if (e.k === 'invade') at.push(w.time); let q = 0; for (let k = 0; k < w.hi; k++) if (w.alive[k] && w.st[k] === ST.INVADE) q++; while (at.length < q) at.push(w.time); w.events.length = 0; }
    expect(at.at(-1)! - at[0]).toBeLessThan(6);
  });
  it('no se puede asaltar un nido que nadie ha visto', () => {
    const w = new World({ ...base, fog: true });
    expect(strikeBlock(w, w.colonies[0], 1)).toMatch(/encontrado/);
  });
  it('sin gente suficiente no hay asalto', () => {
    const w = new World(base), [a] = w.colonies;
    w.commands.push({ t: 'rally', col: 0, k: 0, x: a.nests[0].x + 20, y: a.nests[0].y }, { t: 'assault', col: 0, foe: 1 }); w.step();
    expect(a.strike).toBeNull();
  });
  it('la retirada saca a las vivas del nido rival y las devuelve a la marca', () => {
    const w = muster(false, 0.5), [a, b] = w.colonies;
    w.commands.push({ t: 'assault', col: 0, foe: 1 });
    for (let i = 0; i < 600 && b.invaders < 3; i++) w.step();
    expect(b.invaders).toBeGreaterThanOrEqual(3);
    w.commands.push({ t: 'retreat', col: 0 }); w.step(); w.step();
    expect(b.invaders).toBe(0); expect(a.strike).toBeNull();
    run(w, 14);
    expect(a.flags[0].n).toBeGreaterThan(4);
  });
  it('entrar por dos lados cuenta como pinza y hace más daño', () => {
    // Varias semillas: con una sola pasaba por suerte. Hacen falta tres dentro por cada lado.
    let both = 0;
    for (const seed of [5, 6, 7, 8, 9]) {
      const w = muster(true, 0.4, seed), [a, b] = w.colonies;
      expect(a.flags.length).toBe(2);
      w.commands.push({ t: 'assault', col: 0, foe: 1 });
      let pincer = false, gn = [0, 0];
      for (let i = 0; i < 900 && b.alive; i++) { w.step(); if (a.strike) { pincer ||= a.strike.pincer; gn = a.strike.gn; } }
      const ok = gn[0] >= 3 && gn[1] >= 3;
      expect(pincer).toBe(ok); if (ok) both++;
    }
    expect(both).toBeGreaterThanOrEqual(2);
  });
  it('desde un solo lado no hay pinza', () => {
    const w = muster(false, 0.4), [a, b] = w.colonies;
    w.commands.push({ t: 'assault', col: 0, foe: 1 });
    for (let i = 0; i < 900 && b.alive; i++) { w.step(); expect(!!a.strike?.pincer).toBe(false); }
  });
  it('avisa de la columna antes de que llegue', () => {
    const w = muster(), [, b] = w.colonies;
    expect(b.threat).not.toBeNull();
    w.commands.push({ t: 'assault', col: 0, foe: 1 }); run(w, 1);
    expect(b.threat!.eta).toBeGreaterThan(2);
  });
  it('quitar la marca libera a todas', () => {
    const w = muster(); w.commands.push({ t: 'unrally', col: 0, k: 0 }); w.step();
    for (let i = 0; i < w.hi; i++) if (w.alive[i]) expect(w.ord[i]).toBe(ORD.FREE);
  });
  it('un asalto en marcha se guarda y sigue idéntico', () => {
    const a = muster(true); a.commands.push({ t: 'assault', col: 0, foe: 1 }); run(a, 3);
    const b = loadWorld(JSON.parse(JSON.stringify(saveWorld(a))));
    for (let i = 0; i < 300; i++) { a.step(); b.step(); }
    expect(b.checksum()).toBe(a.checksum());
  });
  it('una partida guardada con el formato 1 se sigue pudiendo jugar', () => {
    const a = new World({ seed: 3, biome: 'selva', colonies: [{ species: 'atta', human: true }, { species: 'eciton' }] }); run(a, 30);
    const d = JSON.parse(JSON.stringify(saveWorld(a)));
    d.v = 1; delete d.ants.ord; delete d.ants.dot;
    for (const c of d.colonies) { for (const k of ['flags', 'strike', 'threat', 'muster', 'door', 'fog', 'intel', 'scout', 'seeds', 'xp', 'level', 'perks', 'offer', 'spare', 'cry', 'harm']) delete c[k]; delete c.brain.since; delete c.brain.rest; delete c.brain.look; delete c.brain.looks; delete c.brain.style; }
    const b = loadWorld(d); run(b, 200);
    expect(b.time).toBeGreaterThan(200);
    expect(b.colonies.every((c) => Number.isFinite(c.food))).toBe(true);
  });
});
