// Experimento: las mismas guerreras contra el mismo nido, llegando en goteo o en grupos. Mide qué parte del combate premia ir juntas.
import { World, ST } from '../src/sim/world.ts';
import { SPECIES, SPECIES_IDS } from '../src/sim/species.ts';
for (const s of SPECIES_IDS) for (const N of [1, 2]) {
  const row: string[] = [];
  for (const wave of [1, 4, 99]) {
    let hurt = 0, kills = 0, lost = 0, fell = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World({ seed, biome: 'selva', calm: true, spiders: 0, prey: 0, colonies: [{ species: s, ai: false }, { species: s, ai: false, scale: 1.6 }] }), a = w.colonies[0], b = w.colonies[1], p = b.nests[0];
      for (let i = 0; i < 20 * 20; i++) w.step();
      const g = SPECIES[s].castes.findIndex((k) => k.role === 'guard'), army = Math.round((s === 'paraponera' ? 8 : s === 'solenopsis' ? 26 : 16) * N);
      let sent = 0; const k0 = a.kills, l0 = a.lost, q0 = b.queenHp; let low = q0;
      for (let t = 0; t < 20 * 90 && !w.over; t++) {
        // Un grupo cada 2 s por hormiga: el caudal medio es el mismo en todos los casos.
        if (t % (40 * wave) === 0) for (let k = 0; k < wave && sent < army; k++, sent++) { const i = w.addAnt(a, g, 0); w.x[i] = p.x + 1; w.y[i] = p.y; w.st[i] = ST.INVADE; w.tgt[i] = b.id; w.tgen[i] = 0; w.timer[i] = 0; }
        w.step(); w.events.length = 0; low = Math.min(low, b.queenHp);
      }
      hurt += 1 - low / q0; kills += a.kills - k0; lost += a.lost - l0; fell += w.over ? 1 : 0;
    }
    row.push(`${wave === 99 ? 'todas' : `de ${wave}`}: daño a la reina ${(hurt / 6 * 100).toFixed(0)}%, bajas ${(kills / 6).toFixed(0)} por ${(lost / 6).toFixed(0)}, caída ${fell}/6`);
  }
  console.log(s.padEnd(11), `x${N}`, row.join(' | '));
}
