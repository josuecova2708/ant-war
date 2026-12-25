// La IA juega cada capítulo en el lugar del jugador: sirve para comprobar que es posible ganarlo y perderlo.
import { World } from '../src/sim/world.ts';
import { LEVELS, judge } from '../src/ui/levels.ts';
import type { Difficulty } from '../src/sim/world.ts';

const only = process.argv[2] ? [+process.argv[2] - 1] : LEVELS.map((_, i) => i);
for (const i of only) for (const d of [-1, 0, 1, 2]) {
  const l = LEVELS[i], w = new World({ ...l.setup, colonies: l.setup.colonies.map((c) => (c.human ? { ...c, human: d < 0, difficulty: Math.max(0, d) as Difficulty } : c)) });
  let v = judge(l, w, 0);
  while (v === 'sigue' && w.time < 1500) { w.step(); w.events.length = 0; v = judge(l, w, 0); }
  console.log(`${i + 1}. ${l.name.padEnd(22)} ${d < 0 ? 'sin jugar' : `IA ${d}     `}: ${v.padEnd(6)} ${w.time.toFixed(0).padStart(5)} s  ${l.goals.map((g) => `${g.text} ${g.get(w, 0)}/${g.need}`).join(' · ')}  vivas=${w.colonies.map((c) => (c.alive ? w.popOf(c) : 'x')).join('/')}`);
}
