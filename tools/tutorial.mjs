// Juega el tutorial con ratón o dedos reales. Se usa como guion de tools/shot.mjs: node tools/shot.mjs tools/tutorial.mjs
/* global hj */
const play = (mobile) => async (p, shot) => {
  const tag = mobile ? '-m' : '', step = () => p.evaluate(() => hj.game?.guide?.i ?? -1);
  const at = (x, y) => p.evaluate(([x, y]) => { const g = hj.game, c = g.host.scene.cam; return c.toScreen(x, y, 2.5 + g.w.map.height[g.w.cell(x, y)] * 0.4); }, [x, y]);
  const look = (x, y, z) => p.evaluate(([x, y, z]) => { const c = hj.scene.cam; c.tx = x; c.ty = y; if (z) c.tz = z; c.update(0); c.jump(); }, [x, y, z]);
  const tap = async (x, y) => { if (mobile) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
  const drag = async (a, b) => { await p.mouse.move(...a); await p.mouse.down(); for (let k = 1; k <= 16; k++) { await p.mouse.move(a[0] + (b[0] - a[0]) * k / 16, a[1] + (b[1] - a[1]) * k / 16); await p.waitForTimeout(12); } await p.mouse.up(); };
  const run = (s) => p.evaluate((n) => { for (let i = 0; i < n && !hj.game.w.over; i++) hj.game.w.step(); }, s * 20);
  const mark = () => p.evaluate(() => { const g = hj.game, k = g.guide.where(g); return k; });
  await p.evaluate(() => hj.tutorial()); await p.waitForTimeout(700);
  const seen = [];
  for (let t = 0; t < 100; t++) {
    const i = await step(), key = await p.evaluate(() => hj.game?.guide?.key() ?? '');
    if (seen.at(-1) !== key) { seen.push(key); await shot(`tut-${String(i).padStart(2, '0')}${tag}`); }
    if (await p.evaluate(() => hj.game.w.over)) break;
    const n = await p.evaluate(() => hj.game.c.nests[0]), W = p.viewportSize();
    if (key === 'mirar') { await drag([W.width * 0.5, W.height * 0.5], [W.width * 0.5 - 130, W.height * 0.5 - 90]); await p.evaluate(() => { hj.scene.cam.tz *= 1.3; }); }
    else if (key === 'comida' || key === 'peligro' || key === 'explorar') {
      const m = await mark(); if (key === 'comida') await look((m[0] + n.x) / 2, (m[1] + n.y) / 2, mobile ? 11 : 16); else await look(m[0], m[1]);
      await p.click(`[data-tool=${key}]`);
      if (key === 'explorar') await tap(...await at(m[0], m[1])); else await drag(key === 'comida' ? await at(n.x, n.y) : await at(m[0] - 1.5, m[1]), await at(key === 'comida' ? m[0] : m[0] + 1.5, m[1]));
      if (key !== 'peligro') await run(4);
    } else if (key === 'soldados') { if (mobile && await p.locator('.castes.open').count() === 0) await p.click('.top .only-m'); await p.click('[aria-label="Más Soldados"]'); }
    else if (key === 'nido' || key === 'volver') { if (mobile && await p.locator('.castes.open').count()) await p.click('.top .only-m'); await p.click('.top [data-nest]'); }
    else if (key === 'reunir' || (key === 'lugar' && !await p.evaluate(() => hj.game.c.flags.length))) { const m = await mark(); await look(m[0], m[1]); await p.click('[data-tool=ataque]'); await tap(...await at(m[0], m[1])); }
    else if (key === 'elegir') { await p.waitForTimeout(400); if (await p.locator('.card').count()) await p.locator('.card').first().click(); }
    else if (key === 'asaltar') { await run(6); if (await p.evaluate(() => hj.game.c.flags.reduce((a, f) => a + (f.n >= f.called * 0.65 && f.n >= 8 ? 1 : 0), 0))) await p.click('.btn.war'); }
    else if (key === 'reina') { await run(5); if (await p.locator('.btn.war:visible').count() && await p.evaluate(() => hj.game.c.flags.some((f) => f.n > 9))) await p.click('.btn.war'); }
    else await run(5);
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(2000); await shot(`tut-fin${tag}`);
  const end = await p.evaluate(() => ({ over: hj.game.w.over, win: hj.game.w.winner === hj.game.me, t: Math.round(hj.game.w.time), txt: document.querySelector('.modal')?.innerText.split('\n')[0] }));
  console.log(mobile ? 'móvil' : 'escritorio', seen.join(' > '), JSON.stringify(end));
  if (!end.win) throw new Error('el tutorial no se completó');
};
export default [{ name: 'tutorial', run: play(false) }, { name: 'tutorial-m', mobile: true, run: play(true) }];
