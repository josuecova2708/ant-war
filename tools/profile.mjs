// Desglose de un fotograma con 1000 hormigas: qué funciones ocupan el procesador y cuánto cuesta cada pasada en la GPU.
// Uso: node tools/profile.mjs [zoom]   (0 = mapa entero)
import { chromium } from 'playwright';
const zoom = +(process.argv[2] ?? 19), base = process.env.URL_BASE ?? 'http://localhost:5199/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.env.ARGS ?? '').split(' ').filter(Boolean)] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(`${base}?debug`); await p.waitForFunction(() => window.hj);
await p.evaluate((zoom) => {
  const h = window.hj, col = (species, scale) => ({ species, difficulty: 1, scale });
  h.start({ seed: 7, biome: 'selva', spiders: 2, colonies: [col('atta', 6), col('solenopsis', 7), col('eciton', 6), col('oecophylla', 7)] });
  const w = h.game.w, cam = h.scene.cam; for (let i = 0; i < 400; i++) w.step();
  cam.tz = zoom || cam.min; const q = w.colonies[0].nests[0]; if (zoom) { cam.tx = q.x; cam.ty = q.y; } cam.update(0); cam.jump();
}, zoom);
await p.waitForTimeout(1500);
const c = await p.context().newCDPSession(p);
await c.send('Profiler.enable'); await c.send('Profiler.start');
await p.waitForTimeout(4000);
const { profile } = await c.send('Profiler.stop');
const self = new Map(), by = new Map(profile.nodes.map((n) => [n.id, n]));
profile.samples.forEach((s, i) => { const n = by.get(s).callFrame, k = `${n.functionName || '(anon)'} ${n.url.split('/').pop().split('?')[0]}:${n.lineNumber}`; self.set(k, (self.get(k) ?? 0) + profile.timeDeltas[i] / 1000); });
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${(v / 40).toFixed(1).padStart(5)} %  ${k}`).join('\n'));
// GPU: se repite el fotograma y se fuerza a terminar leyendo un píxel, apagando una parte cada vez.
console.log(await p.evaluate(async () => {
  const h = window.hj, s = h.scene, g = h.game, gl = s.gl; g.setPause(true);
  const px = new Uint8Array(4), fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const time = (n = 25) => { fin(); const t = performance.now(); for (let i = 0; i < n; i++) { g.draw(1, 0.016); fin(); } return +((performance.now() - t) / n).toFixed(1); };
  const out = { total: time() }, de = gl.drawElements.bind(gl), dei = gl.drawElementsInstanced.bind(gl), da = gl.drawArrays.bind(gl), dai = gl.drawArraysInstanced.bind(gl);
  gl.drawElementsInstanced = () => {}; out['sin objetos'] = time(); gl.drawElementsInstanced = dei;
  gl.drawElements = () => {}; out['sin terreno'] = time(); gl.drawElements = de;
  gl.drawArrays = () => {}; out['sin agua'] = time(); gl.drawArrays = da;
  gl.drawArraysInstanced = () => {}; out['sin partículas'] = time(); gl.drawArraysInstanced = dai;
  const q = s.q; s.q = { ...q, shadow: 0 }; out['sin sombras'] = time(); s.q = q;
  gl.drawElements = gl.drawElementsInstanced = gl.drawArrays = gl.drawArraysInstanced = () => {}; out['nada (solo JS)'] = time(); gl.drawElements = de; gl.drawElementsInstanced = dei; gl.drawArrays = da; gl.drawArraysInstanced = dai;
  out.calls = s.stats.calls; out.tris = Math.round(s.stats.tris);
  return out;
}));
await b.close();
