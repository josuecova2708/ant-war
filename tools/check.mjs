// Ejecuta lint, tipos, tests y build a la vez y falla si algo falla.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
// Vitest carga módulos por duplicado si la unidad llega en minúscula (c: y C:).
const cwd = realpathSync.native(process.cwd()).replace(/^[a-z]:/, (d) => d.toUpperCase());
const all = { lint: 'npx eslint .', tipos: 'npx tsc --noEmit', tests: 'npx vitest run', build: 'npx vite build' };
const pick = process.argv.slice(2);
const jobs = pick.length ? Object.fromEntries(Object.entries(all).filter(([k]) => pick.includes(k))) : all;
const run = ([name, cmd]) => new Promise((res) => {
  const t = Date.now(); let out = '';
  const p = spawn(cmd, { shell: true, cwd });
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => { console.log(`${code ? 'FALLA' : 'ok   '} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); res({ name, code, out }); });
});
const r = await Promise.all(Object.entries(jobs).map(run));
for (const x of r) if (x.code || x.name === 'tests') console.log(`\n--- ${x.name} ---\n${x.out.slice(-6000)}`);
process.exit(r.some((x) => x.code) ? 1 : 0);
