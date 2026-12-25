// Perfil de arranque: qué parte del inicio tarda más.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const c = await p.context().newCDPSession(p);
await c.send('Profiler.enable'); await c.send('Profiler.start');
const t = Date.now();
await p.goto(`${process.env.URL_BASE ?? 'http://localhost:5199/'}?debug`);
await p.waitForFunction(() => window.hj, null, { timeout: 40000 });
console.log('listo en', Date.now() - t, 'ms');
const { profile } = await c.send('Profiler.stop');
const self = new Map(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n) => [n.id, n]));
profile.samples.forEach((s, i) => { const n = by.get(s).callFrame, k = `${n.functionName || '(anon)'} ${n.url.split('/').pop()}:${n.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i] / 1000); });
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0)} ms  ${k}`).join('\n'));
console.log(await p.evaluate(() => { const g = window.hj.scene.gl, e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
await b.close();
