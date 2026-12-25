// Capturas del README. Uso: npx vite --port 5199 & node tools/docs.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
mkdirSync('docs', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const run = (n) => `for(let i=0;i<${n};i++)hj.game.w.step();`;
const cam = (z, dx = 0, dy = 0, c = 0) => `{const k=hj.scene.cam,q=hj.game.w.colonies[${c}].nests[0];k.tz=${z}||k.min;k.tx=${z}?q.x+${dx}:72;k.ty=${z}?q.y+${dy}:72;k.update(0);k.jump()}`;
const quick = (a, r, o = {}) => `hj.start(${JSON.stringify({ seed: 7, biome: 'selva', spiders: 1, colonies: [{ species: a, human: true, scale: 3, food: 150 }, { species: r, difficulty: 1, scale: 3 }], ...o })});`;
const fight = 'const w=hj.game.w,a=w.colonies[0].nests[0];let k=0;for(let i=0;i<w.hi&&k<46;i++)if(w.alive[i]&&w.outside(i)){const m=w.col[i];w.x[i]=a.x+9+(k%8)*.9+(m?1.6:0);w.y[i]=a.y+3+(k>>3)*.9;k++}';
const shots = [
  ['portada', false, ''],
  ['juego', false, quick('atta', 'solenopsis') + run(700) + cam(21, 4, 1)],
  ['combate', false, quick('paraponera', 'atta', { hour: 0.36 }) + run(200) + fight + run(30) + cam(58, 12, 6)],
  ['nido', false, quick('atta', 'eciton', { colonies: [{ species: 'atta', human: true, scale: 5, food: 180 }, { species: 'eciton', difficulty: 1 }] }) + run(500) + "hj.game.setView('nido')"],
  ['noche', false, quick('eciton', 'oecophylla', { hour: 0.9, storms: 0 }) + run(300) + cam(24, 3, 0)],
  ['mapa', false, "hj.start({seed:7,biome:'selva',colonies:['atta','solenopsis','eciton','oecophylla'].map(s=>({species:s,difficulty:1,scale:4}))});" + run(700) + cam(0)],
  ['enciclopedia', false, "hj.codex('oecophylla')"],
  ['movil-juego', true, quick('solenopsis', 'atta', { seed: 4, biome: 'ribera' }) + run(500) + cam(15, 2, 2)],
  ['movil-campana', true, 'hj.campaign()'],
];
for (const [name, mobile, js] of shots) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 860 } }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(name, String(e)));
  await p.goto(`${process.env.URL_BASE ?? 'http://localhost:5199/'}?debug`); await p.waitForFunction(() => window.hj);
  await p.evaluate(js); await p.waitForTimeout(1600);
  await p.screenshot({ path: `docs/${name}.jpg`, type: 'jpeg', quality: 82 });
  await c.close();
}
await b.close();
