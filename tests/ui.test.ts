import { PERKS } from '../src/sim/perks.ts';
import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import { SPECIES_IDS } from '../src/sim/species.ts';
import { LEVELS, judge } from '../src/ui/levels.ts';
import { CODEX, SOURCES } from '../src/ui/codex.ts';
import { quickSetup } from '../src/ui/app.ts';

const quick = { species: 'atta', rival: 'eciton', diff: 1, biome: 'selva', seed: 7, foes: 3 } as const;

describe('modos de juego', () => {
  it('hay cinco capítulos, uno por especie, y ninguno empieza decidido', () => {
    expect(LEVELS.map((l) => l.species).sort()).toEqual([...SPECIES_IDS].sort());
    for (const l of LEVELS) {
      const w = new World(l.setup), me = w.colonies.findIndex((c) => c.human);
      expect(w.colonies[me].species, l.name).toBe(l.species);
      expect(judge(l, w, me), l.name).toBe('sigue');
    }
  });
  it('un capítulo se gana al cumplir todos los objetivos y se pierde sin reina o sin tiempo', () => {
    const w = new World(LEVELS[0].setup), g = (n: number) => ({ text: '', need: 5, get: () => n });
    expect(judge({ goals: [g(5), g(4)] }, w, 0)).toBe('sigue');
    expect(judge({ goals: [g(5), g(6)] }, w, 0)).toBe('gana');
    for (let i = 0; i < 101 * 20; i++) w.step();
    expect(judge({ goals: [g(0)], limit: 100 }, w, 0)).toBe('pierde');
    expect(judge({ goals: [g(5)], limit: 100 }, w, 0)).toBe('gana');
    w.colonies[0].alive = false;
    expect(judge({ goals: [g(5)] }, w, 0)).toBe('pierde');
  });
  it('la partida rápida no repite especies y depende solo de la semilla', () => {
    for (const species of SPECIES_IDS) for (let seed = 1; seed < 40; seed++) {
      const rival = SPECIES_IDS.find((s) => s !== species)!, a = quickSetup({ ...quick, species, rival, seed });
      expect(new Set(a.colonies.map((c) => c.species)).size).toBe(4);
      expect(a).toEqual(quickSetup({ ...quick, species, rival, seed }));
    }
    expect(quickSetup(quick).colonies.filter((c) => c.human)).toHaveLength(1);
    expect(quickSetup(quick, true).colonies.some((c) => c.human)).toBe(false);
  });
});

describe('enciclopedia', () => {
  it('cada dato real lleva una fuente que existe y no sobra ninguna', () => {
    const used = new Set<string>();
    for (const e of CODEX) {
      expect(e.game.length, e.key).toBeGreaterThan(0);
      for (const f of e.real) { expect(f.s.length, f.t).toBeGreaterThan(0); for (const s of f.s) { expect(SOURCES[s], s).toBeDefined(); used.add(s); } }
    }
    for (const p of PERKS) used.add(p.src);
    expect([...used].sort()).toEqual(Object.keys(SOURCES).sort());
    expect(CODEX.map((e) => e.key)).toEqual(expect.arrayContaining([...SPECIES_IDS, 'comun']));
  });
});
