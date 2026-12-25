// Capturas en Chrome real. Uso: node tools/shot.mjs guion.mjs   (el guion exporta [{ name, mobile, run(page) }])
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { default: jobs } = await import(pathToFileURL(resolve(process.argv[2])));
const base = process.env.URL_BASE ?? 'http://localhost:5199/';
mkdirSync('.shots', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let bad = 0;
// De tres en tres: cada página ocupa la GPU y más a la vez falsean los tiempos.
const queue = [...jobs];
async function shoot(j) {
  const c = await b.newContext(j.mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: j.size ?? { width: 1440, height: 860 } });
  const p = await c.newPage(), errs = [];
  p.setDefaultTimeout(8000);
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push(String(e)));
  try {
    await p.goto(`${base}?debug`); await Promise.race([p.waitForFunction(() => window.hj, null, { timeout: 15000 }), new Promise((_, no) => p.on('pageerror', no))]);
    await j.run(p, (n) => p.screenshot({ path: `.shots/${n ?? j.name}.png` }));
  } catch (e) { errs.push(`GUION: ${e.message}`); }
  console.log(`${j.name}: ${errs.length ? `${errs.length} errores\n  ${[...new Set(errs)].slice(0, 6).join('\n  ')}` : 'sin errores'}`);
  bad += errs.length;
  await c.close();
}
await Promise.all([0, 1, 2].map(async () => { for (let j = queue.shift(); j; j = queue.shift()) await shoot(j); }));
await b.close();
process.exit(bad ? 1 : 0);
