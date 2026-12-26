import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { HITOS, NO_MODS, PERKS, modsOf, perkById } from '../src/sim/perks.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import type { SpeciesId } from '../src/sim/species.ts';
import { loadWorld, saveWorld } from '../src/sim/save.ts';
import { SOURCES } from '../src/ui/codex.ts';

const setup = (s: SpeciesId, seed = 3): WorldSetup => ({ seed, biome: 'selva', calm: true, colonies: [{ species: s, ai: false }, { species: s, ai: false }] });
const run = (w: World, s: number): void => { for (let i = 0; i < s * 20 && !w.over; i++) w.step(); };

describe('adaptaciones', () => {
  it('hay al menos ocho por especie, con los dos estilos y con una fuente citada', () => {
    for (const s of SPECIES_IDS) {
      const l = PERKS.filter((p) => p.sp === s);
      expect(l.length).toBeGreaterThanOrEqual(8);
      expect(new Set(l.map((p) => p.id)).size).toBe(l.length);
      for (const k of [0, 1]) expect(l.filter((p) => p.style === k).length).toBeGreaterThanOrEqual(3);
      for (const p of l) { expect(SOURCES[p.src], p.id).toBeDefined(); expect(modsOf(s, [p.id])).not.toEqual(NO_MODS); }
    }
  });
  it('al llegar al hito ofrece tres distintas, con los dos estilos, y solo vale una de ellas', () => {
    for (const s of SPECIES_IDS) for (let seed = 1; seed < 6; seed++) {
      const w = new World(setup(s, seed)), c = w.colonies[0];
      c.xp = HITOS[0]; run(w, 1);
      expect(new Set(c.offer).size).toBe(3);
      expect(new Set(c.offer!.map((id) => perkById(s, id)!.style)).size).toBe(2);
      const no = PERKS.find((p) => p.sp === s && !c.offer!.includes(p.id))!, yes = c.offer![1];
      w.commands.push({ t: 'adapt', col: 0, id: no.id }); w.step();
      expect(c.perks).toEqual([]);
      w.commands.push({ t: 'adapt', col: 0, id: yes }); w.step();
      expect(c.perks).toEqual([yes]); expect(c.offer).toBeNull();
    }
  });
  it('sin elegir no se acumulan ofertas ni se pierden', () => {
    const w = new World(setup('atta')), c = w.colonies[0];
    c.xp = 9999; run(w, 2);
    expect(c.level).toBe(1);
    for (let k = 0; k < HITOS.length; k++) { w.commands.push({ t: 'adapt', col: 0, id: c.offer![0] }); run(w, 1); }
    expect(c.perks.length).toBe(HITOS.length); expect(c.offer).toBeNull();
  });
  it('guardar con una oferta pendiente y adaptaciones da la misma partida', () => {
    const w = new World({ seed: 11, biome: 'selva', colonies: [{ species: 'solenopsis' }, { species: 'oecophylla' }] });
    run(w, 200); w.colonies[0].xp = 5000; w.colonies[1].xp = 5000; run(w, 1);
    const v = loadWorld(saveWorld(w));
    run(w, 60); run(v, 60);
    expect(v.colonies.map((c) => [c.perks, c.food, c.xp, c.mods])).toEqual(w.colonies.map((c) => [c.perks, c.food, c.xp, c.mods]));
    expect(v.hp.slice(0, v.hi)).toEqual(w.hp.slice(0, w.hi));
  });
  it('con dos reinas la primera caída no acaba la partida', () => {
    const w = new World(setup('solenopsis')), c = w.colonies[0];
    c.perks = ['poliginia']; c.mods = modsOf('solenopsis', c.perks);
    const kill = (): void => { c.pop.fill(0); c.brood.length = 0; c.food = 0; for (let i = 0; i < w.hi; i++) if (w.col[i] === 0) w.alive[i] = 0; c.queenHp = 0.1; run(w, 1); };
    kill(); expect(c.alive).toBe(true); expect(c.queenHp).toBeGreaterThan(10);
    kill(); expect(c.alive).toBe(false);
  });
});
