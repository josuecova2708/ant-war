import { expect, it } from 'vitest';
import { World } from '../src/sim/world.ts';
import type { WorldSetup } from '../src/sim/world.ts';
import { loadWorld, saveWorld } from '../src/sim/save.ts';

const cases: [string, WorldSetup, number][] = [
  ['duelo con lluvia', { seed: 4, biome: 'ribera', storms: 5, colonies: [{ species: 'solenopsis' }, { species: 'atta' }] }, 140],
  ['cuatro especies', { seed: 11, biome: 'selva', colonies: [{ species: 'eciton' }, { species: 'oecophylla' }, { species: 'paraponera' }, { species: 'atta', human: true }] }, 75.3],
  ['recién fundada', { seed: 2, biome: 'claro', colonies: [{ species: 'atta', human: true }, { species: 'eciton' }] }, 0.05],
];
it.each(cases)('guardar y cargar no altera la partida: %s', (_n, setup, secs) => {
  const a = new World(setup);
  for (let i = 0; i < secs * 20; i++) a.step();
  const text = JSON.stringify(saveWorld(a)), b = loadWorld(JSON.parse(text));
  expect(text.length).toBeLessThan(2_500_000);
  expect(b.checksum()).toBe(a.checksum());
  for (let i = 0; i < 20 * 40; i++) { a.step(); b.step(); if (i % 100 === 0) expect(b.checksum(), `paso ${i}`).toBe(a.checksum()); }
  expect(b.checksum()).toBe(a.checksum());
});
it('rechaza guardados de otra versión', () => {
  const d = saveWorld(new World(cases[2][1]));
  expect(() => loadWorld({ ...d, v: 0 })).toThrow();
});
