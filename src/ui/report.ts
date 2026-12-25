import type { World } from '../sim/world.ts';
import { SAMPLE, causeOf, held, turningPoint } from '../sim/story.ts';
import type { Cause, Turn } from '../sim/story.ts';
import { perkById } from '../sim/perks.ts';
import { COLONY_COLORS } from '../render/scene.ts';
import { el, fmtTime, setText } from './dom.ts';

const PLACE = ['el tronco con termitas', 'el árbol de néctar', 'el cadáver', 'el vuelo nupcial'];
const n1 = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** Media de lugares con un decimal: «2,1 lugares». */
const spotsText = (v: number): string => (v < 0.05 ? 'ninguno' : v.toLocaleString('es', { maximumFractionDigits: 1 }));
const SVG = 'http://www.w3.org/2000/svg';
const S = (tag: string, a: Record<string, string | number>, text = ''): SVGElement => { const e = document.createElementNS(SVG, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text) e.textContent = text; return e; };

/** Qué pasó en el momento decisivo, con las cifras de esa partida. */
export function turnText(w: World, me: number, t: Turn): string {
  const q = t.beat, sp = (i: number): string => w.colonies[i]?.sp.name ?? 'otra colonia';
  const change = `En 40 segundos tu colonia pasó de ${t.before[me]} a ${t.after[me]} hormigas${w.colonies.length === 2 ? `, y la rival, de ${t.before[1 - me]} a ${t.after[1 - me]}` : ''}.`;
  if (!q) return change;
  if (q.k === 'entran') return q.col === me ? `Entraron en tu nido ${n1(q.a, 'asaltante', 'asaltantes')} de ${sp(q.by)}. Dentro había ${n1(q.b, 'de las tuyas', 'de las tuyas')}.` : `${q.by === me ? 'Tu columna entró' : `${sp(q.by)} entró`} en el nido de ${sp(q.col)}: ${n1(q.a, 'asaltante', 'asaltantes')} contra ${q.b} dentro.`;
  if (q.k === 'reina') return q.a === 1 ? `La gran crecida se llevó a la reina de ${q.col === me ? 'tu colonia' : sp(q.col)}.` : `Cayó ${q.col === me ? 'tu reina' : `la reina de ${sp(q.col)}`}.`;
  if (q.k === 'sale') return `${q.col === me ? 'Salió tu columna' : `Salió una columna de ${sp(q.col)}`} con ${n1(q.a, 'guerrera', 'guerreras')}. ${change}`;
  if (q.k === 'lugar') return `${q.col === me ? 'Tomaste' : `${sp(q.col)} tomó`} ${PLACE[q.a] ?? 'un lugar'}. ${change}`;
  if (q.k === 'cambia') return `${q.col === me ? 'Elegiste' : `${sp(q.col)} eligió`} ${perkById(w.colonies[q.col].species, q.id ?? '')?.name ?? 'una adaptación'}. ${change}`;
  return change;
}
/** Causa de la derrota y qué probar la próxima vez. */
export function causeText(w: World, c: Cause): { why: string; tip: string } {
  const foe = w.colonies[c.foe].sp.name, v = c.v;
  switch (c.k) {
    case 'crecida': return { why: `El agua entra antes en la colonia más débil, y era la tuya: ${v[0]} hormigas contra ${v[1]}. Lugares en su poder, de media: ${foe}, ${spotsText(v[3])}; tú, ${spotsText(v[2])}.`, tip: 'Para aguantar la gran crecida cuentan las hormigas, la vida de la reina, la comida y cada lugar tomado. Cuando salga el aviso, toma el lugar que tengas más cerca.' };
    case 'extincion': return { why: `Te quedaste sin obreras, sin crías y sin comida para poner más huevos. Pasaste ${fmtTime(v[0])} con la despensa vacía.`, tip: 'Con la comida a cero, baja lo que crías a obreras baratas y pinta un rastro a la fuente más cercana.' };
    case 'hambre': return { why: `Pasaste ${fmtTime(v[0])} sin comida. Mientras dura, las larvas casi no crecen: llegaste al final con ${v[1]} hormigas y ${foe} con ${v[2]}.`, tip: 'Mantén dos rastros de comida a la vez y cría soldados solo cuando sobre. Un lugar tomado da comida sin rastro.' };
    case 'fuera': return { why: `Cuando entraron ${n1(v[2], 'asaltante', 'asaltantes')}, ${n1(v[0], 'guerrera tuya estaba', 'guerreras tuyas estaban')} lejos del nido y dentro había ${v[1]}.`, tip: 'Cuando avisen de una columna, mueve la marca de Ataque a tu puerta o toca Retirada: las guerreras vuelven antes de que lleguen.' };
    case 'pocas': return { why: `Entraron ${n1(v[0], 'asaltante', 'asaltantes')} y dentro había ${v[1]} para defender a la reina.`, tip: 'Sube la casta de guerra antes del minuto 6 y deja una marca de Ataque junto al nido: cerca de casa ninguna huye.' };
    case 'lugares': return { why: `${foe} tuvo de media ${spotsText(v[0])} ${v[0] >= 1.05 ? 'lugares' : 'lugar'} en su poder y tú ${spotsText(v[1])}. Con esa comida llegó a ${v[3]} hormigas y tú a ${v[2]}.`, tip: 'Pon la marca de Ataque en el lugar más cercano hacia el minuto 2. Con unas pocas guerreras basta mientras nadie lo dispute.' };
    case 'menos': return { why: `${foe} tenía ${v[1]} hormigas y tú ${v[0]}. Reuniste ${v[2]} de comida y ella ${v[3]}.`, tip: 'Explora pronto para encontrar fuentes ricas y pinta el rastro completo, del nido a la fuente. Más comida es más cría.' };
  }
}

/** Curva de población de cada colonia, con los hechos marcados y lectura al pasar el dedo o el ratón. */
export function chart(w: World, me: number, turn: Turn | null): HTMLElement {
  // En pantallas estrechas el dibujo es más pequeño para que la letra no encoja.
  const small = window.innerWidth < 700, W = small ? 345 : 560, H = small ? 170 : 190, L = 32, R = small ? 104 : 112, T = 22, B = 24, cols = w.colonies, n = Math.max(...cols.map((c) => c.hist.length));
  const last = (n: number) => n * SAMPLE, end = Math.max(60, last(n)), top = Math.max(20, ...cols.flatMap((c) => c.hist)), step = top > 160 ? 100 : top > 60 ? 50 : 20, max = Math.ceil(top / step) * step;
  const X = (t: number): number => L + (t / end) * (W - L - R), Y = (v: number): number => T + (1 - v / max) * (H - T - B);
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Hormigas de cada colonia durante ${fmtTime(w.time)}` });
  for (let v = 0; v <= max; v += step) { svg.append(S('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }), S('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, String(v))); }
  const every = end > 540 ? 180 : end > 240 ? 120 : 60;
  for (let t = 0; t <= end; t += every) svg.append(S('text', { x: X(t), y: H - 7, 'text-anchor': 'middle' }, fmtTime(t)));
  if (turn) {
    const x = X(Math.min(end, turn.t));
    svg.append(S('line', { x1: x, x2: x, y1: T - 6, y2: H - B, class: 'turn' }), S('text', { x: Math.max(L + 48, Math.min(W - R - 40, x)), y: 11, 'text-anchor': 'middle', class: 'mark' }, `Decisivo ${fmtTime(turn.t)}`));
  }
  const name = (i: number): string => (i === me ? 'Tú' : cols[i].sp.name), ends: { i: number; y: number; at: number }[] = [];
  cols.forEach((c, i) => {
    // Una colonia caída deja de dibujarse en el momento en que cae.
    const dead = w.log.find((q) => q.k === 'reina' && q.col === i), k = dead ? Math.min(c.hist.length, Math.floor(dead.t / SAMPLE)) : c.hist.length;
    if (k < 2) return;
    const x = X(k * SAMPLE), y = Y(c.hist[k - 1]);
    svg.append(S('path', { d: `M${c.hist.slice(0, k).map((v, q) => `${X((q + 1) * SAMPLE).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')}`, stroke: COLONY_COLORS[i], class: 'line' }));
    // Cada colonia termina en una figura distinta: el color no es la única pista.
    const f = { fill: COLONY_COLORS[i], class: 'end' };
    svg.append(i === 0 ? S('circle', { cx: x, cy: y, r: 4.5, ...f }) : i === 1 ? S('rect', { x: x - 4, y: y - 4, width: 8, height: 8, ...f }) : i === 2 ? S('path', { d: `M${x} ${y - 5.5}l5 9h-10z`, ...f }) : S('path', { d: `M${x} ${y - 5.5}l5.5 5.5l-5.5 5.5l-5.5 -5.5z`, ...f }));
    ends.push({ i, y, at: x });
  });
  ends.sort((a, b) => a.y - b.y);
  let floor = -99;
  for (const e of ends) { const y = Math.min(H - B + 4, Math.max(e.y + 4, floor + 14)); floor = y; if (y - e.y > 9 || W - R - e.at > 12) svg.append(S('path', { d: `M${e.at + 7} ${e.y}L${W - R + 5} ${y - 4}`, class: 'lead' })); svg.append(S('text', { x: W - R + 9, y, class: 'name' }, name(e.i))); }
  const hair = S('line', { y1: T, y2: H - B, x1: -9, x2: -9, class: 'hair' }), tip = el('div.tip', { hidden: true }), when = el('b'), rows = cols.map((_, i) => { const v = el('b'); return { v, e: el('div', { style: `--c:${COLONY_COLORS[i]}` }, el('i'), v, el('span', {}, name(i))) }; });
  tip.append(when, ...rows.map((r) => r.e)); svg.append(hair);
  const box = el('figure.chart', { tabindex: 0, 'aria-label': 'Gráfica de hormigas. Usa las flechas para recorrerla.' }, svg as unknown as HTMLElement, tip);
  let at = n - 1;
  const show = (i: number): void => {
    at = Math.max(0, Math.min(n - 1, i));
    const x = X((at + 1) * SAMPLE); hair.setAttribute('x1', String(x)); hair.setAttribute('x2', String(x));
    tip.hidden = false; tip.style.left = `${(x / W) * 100}%`; tip.classList.toggle('flip', x > W * 0.55); setText(when, fmtTime((at + 1) * SAMPLE));
    rows.forEach((r, c) => { const d = w.log.find((q) => q.k === 'reina' && q.col === c); setText(r.v, d && d.t <= (at + 1) * SAMPLE ? 'caída' : String(cols[c].hist[at] ?? 0)); });
  };
  const hide = (): void => { tip.hidden = true; hair.setAttribute('x1', '-9'); hair.setAttribute('x2', '-9'); };
  const move = (e: PointerEvent): void => { const b = svg.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; show(Math.round((((x - L) / (W - L - R)) * end) / SAMPLE) - 1); };
  box.addEventListener('pointermove', move); box.addEventListener('pointerdown', move); box.addEventListener('pointerleave', hide); box.addEventListener('blur', hide);
  box.addEventListener('focus', () => show(at));
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -4 : 4)); } });
  return box;
}

/** Resumen final: gráfica, momento decisivo y, si se ha perdido, una causa con su consejo. */
export function report(w: World, me: number, win: boolean, watch: boolean, late?: { why: string; tip: string }): HTMLElement {
  const turn = turningPoint(w, watch ? Math.max(0, w.winner) : me, win || watch), cause = win || watch ? null : causeOf(w, me), t = late ?? (cause && causeText(w, cause)), spots = held(w);
  const part = (k: string, h: string, p: string): HTMLElement => el(`div.part.${k}` as 'div', {}, el('h3', {}, h), el('p', {}, p));
  const rows = ([['Nacidas', (i) => w.colonies[i].hatched], ['Bajas causadas', (i) => w.colonies[i].kills], ['Bajas sufridas', (i) => w.colonies[i].lost], ['Comida reunida', (i) => Math.round(w.colonies[i].gathered)], ['Lugares, de media', (i) => spotsText(spots[i])]] as [string, (i: number) => number | string][]);
  return el('div.report', {}, chart(w, watch ? -1 : me, turn),
    turn && !watch ? part('turn', `Momento decisivo, ${fmtTime(turn.t)}`, turnText(w, me, turn)) : null,
    t ? part('why', 'Por qué perdiste', t.why) : null, t ? part('tip', 'Prueba esto', t.tip) : null,
    el('details', {}, el('summary', {}, 'Ver las cifras'), el('table.stats', {}, el('tr', {}, el('th', {}, fmtTime(w.time)), ...w.colonies.map((c, i) => el('th', {}, i === me && !watch ? 'Tú' : c.sp.name))), ...rows.map(([h, f]) => el('tr', {}, el('td', {}, h), ...w.colonies.map((_, i) => el('td', {}, String(f(i)))))))));
}
