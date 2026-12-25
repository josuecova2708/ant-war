// Coste de un paso de simulación con unas 1000 hormigas, sin dibujar nada. Uso: node --experimental-strip-types tools/simbench.ts
import { World } from '../src/sim/world.ts';
const c = (species: 'atta' | 'solenopsis' | 'eciton' | 'oecophylla', scale: number) => ({ species, difficulty: 1 as const, scale });
const w = new World({ seed: 7, biome: 'selva', spiders: 2, colonies: [c('atta', 6), c('solenopsis', 7), c('eciton', 6), c('oecophylla', 7)] });
for (let i = 0; i < 400; i++) w.step();
const T: number[] = [];
for (let i = 0; i < 2400; i++) { const t = performance.now(); w.step(); T.push(performance.now() - t); w.events.length = 0; }
T.sort((a, b) => a - b);
console.log(`hormigas ${w.colonies.reduce((s, q) => s + w.popOf(q), 0)}, media ${(T.reduce((a, b) => a + b) / T.length).toFixed(2)} ms, mediana ${T[1200].toFixed(2)}, p99 ${T[2376].toFixed(2)}, peor ${T[2399].toFixed(1)}`);
