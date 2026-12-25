import { describe, expect, it } from 'vitest';
import { World, ST } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { SPECIES, SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { generateMap } from '../src/sim/map.ts';

const solo = (species: SpeciesId, o: Partial<WorldSetup> = {}): WorldSetup => ({ seed: 7, biome: 'selva', calm: true, colonies: [{ species, human: true, scale: 2.5, food: 200 }, { species: 'atta', ai: false }], ...o });
const run = (w: World, s: number): World => { for (let i = 0; i < s * 20; i++) w.step(); return w; };

describe('especies', () => {
  it('una reina sin obreras, cría ni comida muere y la partida termina', () => {
    const w = new World(solo('atta', { colonies: [{ species: 'atta', human: true }, { species: 'solenopsis', ai: false }] })), o = w.colonies[1];
    for (let i = 0; i < w.hi; i++) if (w.col[i] === 1) { w.alive[i] = 0; o.pop[w.caste[i]]--; }
    o.brood.length = 0; o.food = 9;
    run(w, 120);
    expect(o.alive).toBe(false);
    expect(w.over).toBe(true);
    expect(w.winner).toBe(0);
  });
  it.each(SPECIES_IDS)('%s arranca, come y cría en cada bioma', (s) => {
    for (const biome of ['selva', 'ribera', 'claro'] as const) {
      const w = run(new World(solo(s, { biome, seed: 12, colonies: [{ species: s, human: true }, { species: 'atta', ai: false }] })), 100), c = w.colonies[0];
      expect(c.alive, `${s} en ${biome}`).toBe(true);
      expect(c.gathered, `${s} en ${biome}`).toBeGreaterThan(10);
      expect(c.hatched, `${s} en ${biome}`).toBeGreaterThan(0);
    }
  });
  it('la cortadora convierte hojas en hongo y no come carne', () => {
    expect(SPECIES.atta.diet.carne).toBe(0);
    const w = new World(solo('atta')), c = w.colonies[0], was = c.fungus;
    c.leaves = 40;
    run(w, 30);
    expect(c.leaves).toBeLessThan(40);
    expect(c.fungus).toBeGreaterThan(was);
    c.food = 200; w.commands.push({ t: 'ability', col: 0, x: 0, y: 0 }); w.step();
    expect(c.gardens).toBe(2);
  });
  it('la legionaria muda el vivac con la reina', () => {
    const w = run(new World(solo('eciton')), 5), c = w.colonies[0], n = { ...c.nests[0] };
    let to: [number, number] | null = null;
    for (let a = 0; a < 6.28 && !to; a += 0.3) { const x = n.x + Math.cos(a) * 18, y = n.y + Math.sin(a) * 18; if (!w.abilityBlock(c, x, y)) to = [x, y]; }
    expect(to).not.toBeNull();
    w.commands.push({ t: 'ability', col: 0, x: to![0], y: to![1] });
    run(w, 40);
    expect(Math.hypot(c.nests[0].x - n.x, c.nests[0].y - n.y)).toBeGreaterThan(8);
    expect(c.alive).toBe(true);
  });
  it('la hormiga de fuego cruza el agua en balsa, las demás no pueden', () => {
    const w = run(new World(solo('solenopsis', { biome: 'ribera', seed: 4 })), 15), c = w.colonies[0], mid = generateMap(4, 'ribera', 2).n / 2;
    expect(w.abilityBlock(c, mid, mid)).toBe('');
    w.commands.push({ t: 'ability', col: 0, x: mid, y: mid });
    let crossed = 0;
    for (let i = 0; i < 20 * 90 && !crossed; i++) { w.step(); if (c.raft?.phase === 2) crossed = c.raft.n; }
    expect(crossed).toBeGreaterThanOrEqual(6);
  });
  it('señalar el agua lleva la balsa a la orilla siguiente', () => {
    const w = run(new World(solo('solenopsis', { biome: 'ribera', seed: 4 })), 1), c = w.colonies[0], n = c.nests[0], mid = 72;
    let wet = 0, ok = 0;
    for (let k = 0.2; k < 1; k += 0.005) { const x = n.x + (mid - n.x) * k, y = n.y + (mid - n.y) * k; if (w.wet[w.cell(x, y)]) { wet++; if (!w.abilityBlock(c, x, y)) ok++; } }
    expect(wet).toBeGreaterThan(3);
    expect(ok / wet).toBeGreaterThan(0.8);
  });
  it('la hormiga bala vale por muchas y su ponzoña dura un rato', () => {
    const w = new World({ seed: 3, biome: 'claro', calm: true, prey: 0, spiders: 0, colonies: [{ species: 'paraponera', human: true, food: 200 }, { species: 'solenopsis', ai: false }] }), c = w.colonies[0];
    w.commands.push({ t: 'ability', col: 0, x: 0, y: 0 }); w.step();
    expect(c.venom).toBeGreaterThan(14);
    run(w, 16);
    expect(c.venom).toBe(0);
    const p = SPECIES.paraponera.castes[0], s = SPECIES.solenopsis.castes[0];
    expect((p.hp * p.dmg) / p.cd).toBeGreaterThan(12 * ((s.hp * s.dmg) / s.cd));
  });
  it('la tejedora suma nidos en arbustos y sus obreras los usan', () => {
    const w = run(new World(solo('oecophylla')), 5), c = w.colonies[0];
    const q = w.map.props.filter((p) => p.kind === 'arbusto' && !w.abilityBlock(c, p.x, p.y)).sort((a, b) => Math.hypot(a.x - c.nests[0].x, a.y - c.nests[0].y) - Math.hypot(b.x - c.nests[0].x, b.y - c.nests[0].y))[0];
    expect(q).toBeDefined();
    w.commands.push({ t: 'ability', col: 0, x: q.x, y: q.y });
    run(w, 60);
    expect(c.nests.length).toBe(2);
    expect(c.nests[1].build).toBe(1);
  });
  it.each(SPECIES_IDS)('%s: ninguna hormiga sale del mapa ni toma valores inválidos', (s) => {
    {
      const w = run(new World({ seed: 21, biome: 'ribera', storms: 3, colonies: [{ species: s }, { species: 'eciton' }] }), 120);
      for (let i = 0; i < w.hi; i++) if (w.alive[i]) {
        expect(Number.isFinite(w.x[i]) && Number.isFinite(w.hp[i])).toBe(true);
        expect(w.x[i] >= 0 && w.x[i] <= w.map.n && w.y[i] >= 0 && w.y[i] <= w.map.n).toBe(true);
        expect(w.st[i]).toBeLessThanOrEqual(ST.MARCH);
      }
    }
  });
});
