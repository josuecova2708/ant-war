// Rendimiento en Chrome real con la versión compilada. Uso: npm run build && npx vite preview --port 5299 & node tools/bench.mjs
// Escritorio sin límite de fotogramas, para ver el margen real; móvil emulado con el límite normal de 60.
// ESCALA=0.25 mide con unas 250 hormigas; TOPE=1 deja el límite de 60 también en escritorio.
// Cada caso se mide tres veces, intercalado con los demás, y se da la mediana.
import { chromium } from 'playwright';
import os from 'node:os';
const base = process.env.URL_BASE ?? 'http://localhost:5299/';
const flags = ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', ...(process.env.ARGS ?? '').split(' ').filter(Boolean)];
const free = await chromium.launch({ channel: 'chrome', headless: true, args: [...flags, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const capped = await chromium.launch({ channel: 'chrome', headless: true, args: flags });
const desk = { viewport: { width: 1920, height: 1080 } }, mob = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const rows = new Map(), only = process.env.SOLO;
let head = '';
for (let rep = 0; rep < 3; rep++) for (const [name, ctx, slow] of [['escritorio 1920x1080', desk, 1], ['móvil emulado 390x844 x3', mob, 1], ['móvil emulado 390x844 x3, CPU frenada', mob, 2]]) for (const [cam, zoom] of [['mapa entero', 0], ['vista de juego', ctx === mob ? 13 : 19], ['de cerca', 60]]) {
  if ((only && !name.includes(only)) || (ctx === mob && zoom === 60)) continue;
  const c = await (ctx === mob || process.env.TOPE ? capped : free).newContext(ctx), p = await c.newPage();
  await p.goto(`${base}?debug`); await p.waitForFunction(() => window.hj);
  const info = await p.evaluate(([zoom, k]) => {
    const h = window.hj, col = (species, scale) => ({ species, difficulty: 1, scale });
    h.start({ seed: 7, biome: 'selva', spiders: 2, colonies: [col('atta', 6 * k), col('solenopsis', 7 * k), col('eciton', 6 * k), col('oecophylla', 7 * k)] });
    const w = h.game.w, cam = h.scene.cam;
    // Las hormigas de más se retiran para medir siempre con 1000 al empezar.
    for (let i = 0; i < 20 * 20; i++) w.step();
    cam.tz = zoom || cam.min; const q = w.colonies[0].nests[0]; if (zoom) { cam.tx = q.x; cam.ty = q.y; } cam.update(0); cam.jump();
    const e = h.scene.gl.getExtension('WEBGL_debug_renderer_info');
    return { gpu: h.scene.gl.getParameter(e.UNMASKED_RENDERER_WEBGL), ua: navigator.userAgent.match(/Chrome\/[\d.]+/)[0] };
  }, [zoom, +(process.env.ESCALA ?? 1)]);
  // El freno de Chrome no es exacto: se mide cuántas veces más lento va un cálculo puro.
  const work = () => { const o = []; for (let r = 0; r < 9; r++) { const t = performance.now(); let s = 0; for (let i = 0; i < 1e6; i++) s = (s * 31 + i) % 1000003; o.push(performance.now() - t + s * 0); } return o.sort((a, b) => a - b)[4]; };
  const base0 = await p.evaluate(work);
  if (slow > 1) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  await p.waitForTimeout(4000);
  const r = await p.evaluate(async () => {
    const h = window.hj, w = h.game.w, T = [], step = [], os_ = w.step.bind(w); w.step = () => { const t = performance.now(); os_(); step.push(performance.now() - t); };
    const al = () => w.colonies.reduce((s, q) => s + w.popOf(q), 0), a0 = al();
    let last = performance.now(); const end = last + 4000;
    while (last < end) { await new Promise(requestAnimationFrame); const n = performance.now(); T.push(n - last); last = n; }
    T.sort((a, b) => a - b); const avg = T.reduce((a, b) => a + b, 0) / T.length;
    return { hormigas: a0, fps: Math.round(1000 / avg), 'peor 1 %': Math.round(1000 / T[Math.floor(T.length * 0.99)]), 'paso sim ms': +(step.reduce((a, b) => a + b, 0) / step.length).toFixed(2), 'JS ms': +h.cpu.toFixed(1), llamadas: h.scene.stats.calls, 'miles de triángulos': Math.round(h.scene.stats.tris / 1000), px: `${h.scene.canvas.width}x${h.scene.canvas.height}` };
  });
  if (slow > 1) r['CPU más lenta'] = `x${((await p.evaluate(work)) / base0).toFixed(1)}`;
  const key = `${name}, ${cam}`;
  rows.set(key, [...(rows.get(key) ?? []), r]);
  head ||= `${os.cpus()[0].model}, ${os.cpus().length} hilos, ${(os.totalmem() / 2 ** 30).toFixed(1)} GB, ${os.type()} ${os.release()}\n${info.ua}, ${info.gpu}`;
  await c.close();
}
console.log(head);
console.table(Object.fromEntries([...rows].map(([k, v]) => [k, { ...v.sort((a, b) => a.fps - b.fps)[1], 'fps de las tres': v.map((q) => q.fps).join(' / ') }])));
await free.close(); await capped.close();
