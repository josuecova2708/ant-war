// Capturas del README. Uso: npx vite --port 5199 & node tools/docs.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
mkdirSync('docs', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const run = (n) => `for(let i=0;i<${n};i++)hj.game.w.step();`;
const cam = (z, dx = 0, dy = 0, c = 0) => `{const k=hj.scene.cam,q=hj.game.w.colonies[${c}].nests[0];k.tz=${z}||k.min;k.tx=${z}?q.x+${dx}:72;k.ty=${z}?q.y+${dy}:72;k.update(0);k.jump()}`;
const quick = (a, r, o = {}) => `hj.start(${JSON.stringify({ seed: 7, biome: 'selva', spiders: 1, colonies: [{ species: a, human: true, scale: 3, food: 150 }, { species: r, difficulty: 1, scale: 3 }], ...o })});`;
const fight = 'const w=hj.game.w,a=w.colonies[0].nests[0];let k=0;for(let i=0;i<w.hi&&k<46;i++)if(w.alive[i]&&w.outside(i)){const m=w.col[i];w.x[i]=a.x+9+(k%8)*.9+(m?1.6:0);w.y[i]=a.y+3+(k>>3)*.9;k++}';
// Partida sin órdenes hasta que cae la reina: la derrota del resumen es real.
const lose = "const g=hj.game,w=g.w;for(let i=0;i<24000&&!w.over&&g.c.alive;i++){w.step();if(g.c.offer)w.commands.push({t:'adapt',col:0,id:g.c.offer[0]});w.events.length=0}";
const paint = "{const g=hj.game,w=g.w,c=g.c,n=c.nests[0],s=w.sources.filter(q=>q.max>0&&q.amount>8&&c.sp.diet[q.kind]>0).sort((a,b)=>Math.hypot(a.x-n.x,a.y-n.y)-Math.hypot(b.x-n.x,b.y-n.y)).slice(0,3);g.setTool('comida');for(let k=0;k<6;k++){for(const q of s)for(let i=0;i<20;i++)w.commands.push({t:'paint',col:0,ch:0,x0:n.x+(q.x-n.x)*i/20,y0:n.y+(q.y-n.y)*i/20,x1:n.x+(q.x-n.x)*(i+1)/20,y1:n.y+(q.y-n.y)*(i+1)/20});for(let i=0;i<160;i++){w.step();g.trails.events(w.events);w.events.length=0}}}";
const post = "{const g=hj.game,w=g.w,n=g.c.nests[0];g.setTool('ataque');const p=w.places.filter(q=>q.kind==='termitas').sort((a,b)=>Math.hypot(a.x-n.x,a.y-n.y)-Math.hypot(b.x-n.x,b.y-n.y))[0];w.commands.push({t:'rally',col:0,k:0,x:p.x+2,y:p.y+3});for(let i=0;i<1100;i++)w.step();const k=hj.scene.cam;k.tx=p.x;k.ty=p.y;k.tz=innerWidth<800?17:30;k.update(0);k.jump()}";
const trek = "localStorage.setItem('hojarasca.expedicion',JSON.stringify({seed:5,species:'oecophylla',stage:2,perks:['melaza','formico','cadenas','cuarteles','rencor'],spare:1,times:[512,634]}));hj.expedition()";
const shots = [
  ['cartas', false, quick('oecophylla', 'solenopsis') + run(300) + cam(24) + 'hj.game.c.xp=96;' + run(12)],
  ['rastros', false, quick('atta', 'solenopsis') + paint + cam(24, 2, 0)],
  ['lugar', false, quick('solenopsis', 'atta') + 'hj.game.c.level=9;' + post],
  ['resumen', false, quick('atta', 'oecophylla', { colonies: [{ species: 'atta', human: true }, { species: 'oecophylla', difficulty: 1 }] }) + lose, 3000],
  ['expedicion', false, trek],
  ['movil-lugar', true, quick('solenopsis', 'atta') + 'hj.game.c.level=9;' + post],
  ['movil-resumen', true, quick('eciton', 'atta', { colonies: [{ species: 'eciton', human: true }, { species: 'atta', difficulty: 1 }] }) + lose, 3000],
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
const only = process.argv[2]?.split(',');
for (const [name, mobile, js, wait] of shots) {
  if (only && !only.includes(name)) continue;
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 860 } }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(name, String(e)));
  await p.goto(`${process.env.URL_BASE ?? 'http://localhost:5199/'}?debug`); await p.waitForFunction(() => window.hj);
  await p.evaluate(js); await p.waitForTimeout(wait ?? 1600);
  await p.screenshot({ path: `docs/${name}.jpg`, type: 'jpeg', quality: 82 });
  await c.close();
}
await b.close();
