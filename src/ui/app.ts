import { Scene, QUALITY } from '../render/scene.ts';
import { Adapt } from '../render/adapt.ts';
import type { WorldSetup, Difficulty } from '../sim/world.ts';
import { World } from '../sim/world.ts';
import { SPECIES, SPECIES_IDS } from '../sim/species.ts';
import type { SpeciesId } from '../sim/species.ts';
import { BIOMES, BIOME_NAMES } from '../sim/map.ts';
import type { Biome } from '../sim/map.ts';
import { NestView } from '../render/nest.ts';
import { el, fmtTime, setText } from './dom.ts';
import { icon } from './icons.ts';
import { Game } from './game.ts';
import { PERKS, perkById } from '../sim/perks.ts';
import type { GameHost, GameOpts } from './game.ts';
import { LEVELS } from './levels.ts';
import { TUTORIAL } from './tutorial.ts';
import { CODEX, SOURCES } from './codex.ts';
import { store } from './store.ts';
import { loadWorld, saveWorld } from '../sim/save.ts';
import { sound } from '../audio/audio.ts';
import type { GameEvent } from '../sim/world.ts';
import { PITCH } from './texts.ts';
import { report } from './report.ts';
import { STAGES, advance, newRun, runSetup } from './expedition.ts';
import type { Run } from './expedition.ts';

export type QualityKey = 'alta' | 'media' | 'baja';
export const pickQuality = (): QualityKey => (store.settings.quality !== 'auto' ? store.settings.quality : window.innerWidth < 820 || window.innerHeight < 500 ? 'media' : 'alta');
interface Quick { species: SpeciesId; rival: SpeciesId; diff: Difficulty; biome: Biome; seed: number; foes: number }
/** Traduce lo elegido en pantalla a una partida. Las rivales extra dependen solo de la semilla. */
export function quickSetup(q: Quick, watch = false): WorldSetup {
  const colonies: WorldSetup['colonies'] = [watch ? { species: q.species, difficulty: q.diff } : { species: q.species, human: true }, { species: q.rival, difficulty: q.diff }];
  const rest = SPECIES_IDS.filter((s) => s !== q.species && s !== q.rival);
  for (let k = 1; k < q.foes; k++) colonies.push({ species: rest.splice((q.seed * 31 + k * 17) % rest.length, 1)[0], difficulty: q.diff });
  return { seed: q.seed, biome: q.biome, colonies };
}

export class App implements GameHost {
  scene: Scene;
  nest: NestView;
  root: HTMLElement;
  game: Game | null = null;
  demo: World | null = null;
  private demoAcc = 0;
  private star = 0;
  private last = 0;
  readonly sound = sound;
  readonly adapt = new Adapt();
  fps = 60;
  cpu = 0;
  private screen: HTMLElement | null = null;
  private saveIn = 30;
  private quick: Quick = { species: 'atta', rival: 'solenopsis', diff: 1, biome: 'selva', seed: 7, foes: 1 };

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.root = root;
    this.scene = new Scene(canvas, QUALITY[pickQuality()]);
    this.nest = new NestView(this.scene);
    sound.volumes(store.settings.music, store.settings.fx);
    for (const k of ['pointerdown', 'keydown'] as const) window.addEventListener(k, () => sound.unlock(), { capture: true });
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) sound.ui('toque'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autosave(); });
    window.addEventListener('pagehide', () => this.autosave());
    this.title();
    requestAnimationFrame((t) => this.loop(t));
  }

  private loop(t: number): void {
    const dt = Math.min(0.25, (t - this.last) / 1000 || 0.016);
    this.last = t;
    this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.05;
    const t0 = performance.now();
    if (this.game) this.game.frame(dt);
    else if (this.demo) this.demoFrame(dt);
    const js = performance.now() - t0;
    this.cpu += (js - this.cpu) * 0.05;
    if (store.settings.quality === 'auto' && this.adapt.frame(dt, js / 1000)) {
      this.scene.dyn = this.adapt.scale;
      // Si ni con menos resolución llega, también se simplifican las sombras.
      if (this.adapt.scale < 0.7 && this.scene.q.shadow > 1024) this.scene.setQuality({ ...this.scene.q, shadow: 1024 });
    }
    const g = this.game, w = g?.w ?? this.demo;
    if (w) sound.update({ place: !g ? 'portada' : g.view === 'nido' ? 'nido' : 'fuera', rain: w.rain, night: w.night, danger: g && !g.paused ? g.danger : 0, speed: g?.speed ?? 1 });
    if (g && !g.paused && (this.saveIn -= dt) <= 0) this.autosave();
    requestAnimationFrame((n) => this.loop(n));
  }

  // ---------- Portada ----------
  /** La portada es el propio juego: una colonia cortando hojas, vista de cerca. */
  private startDemo(): void {
    if (!this.demo) {
      this.demo = new World({ seed: 21, biome: 'selva', colonies: [{ species: 'atta', difficulty: 2 }, { species: 'atta', difficulty: 0 }], calm: true, spiders: 0, fog: false });
      for (let i = 0; i < 20 * 50; i++) this.demo.step();
      this.demo.events.length = 0;
    }
    this.scene.setWorld(this.demo);
    this.demoCam(0, true);
  }
  private demoCam(dt: number, jump: boolean): void {
    const w = this.demo!, c = this.scene.cam, p = w.colonies[0].nests[0];
    // Busca la hoja cargada con más compañía alrededor y se queda con ella hasta que llega al nido.
    const loaded = (i: number): boolean => !!w.alive[i] && w.col[i] === 0 && w.st[i] === 2 && w.loadKind[i] === 2 && w.load[i] > 0 && Math.hypot(w.x[i] - p.x, w.y[i] - p.y) > 5;
    if (jump || !loaded(this.star)) {
      let best = -1;
      for (let i = 0; i < w.hi; i++) if (loaded(i)) {
        let s = Math.hypot(w.x[i] - p.x, w.y[i] - p.y) * 0.12;
        for (let q = 0; q < w.hi; q++) if (w.alive[q] && w.outside(q)) { const d = Math.hypot(w.x[q] - w.x[i], w.y[q] - w.y[i]); if (d < 5) s += w.load[q] > 0 ? 1.4 - d * 0.2 : 0.6 - d * 0.1; }
        if (s > best) { best = s; this.star = i; }
      }
    }
    const on = loaded(this.star), bx = on ? w.x[this.star] : p.x, by = on ? w.y[this.star] : p.y;
    const m = window.innerWidth < 820;
    this.scene.resize();
    c.min = 4; c.tz = m ? 66 : 92;
    const ox = m ? 0 : -c.w * 0.2 / c.tz, oy = m ? c.h * 0.22 / c.tz : 0;
    if (jump) { c.tx = bx + ox; c.ty = by + oy; c.update(0); c.jump(); } else { const k = 1 - Math.exp(-dt * 0.9); c.tx += (bx + ox - c.tx) * k; c.ty += (by + oy - c.ty) * k; }
  }
  private demoFrame(dt: number): void {
    const w = this.demo!;
    this.demoAcc += Math.min(dt, 0.1);
    while (this.demoAcc >= 0.05) { w.step(); this.demoAcc -= 0.05; }
    this.scene.simDt = Math.min(dt, 0.1);
    this.demoCam(dt, false);
    this.scene.consume(w.events); w.events.length = 0;
    this.scene.render(w, this.demoAcc / 0.05, dt, { colony: 0, pheromones: 0, brush: null });
  }

  show(e: HTMLElement | null): void { this.screen?.remove(); this.screen = e; if (e) this.root.append(e); }

  title(): void {
    this.game?.destroy(); this.game = null;
    this.startDemo();
    this.show(el('main.screen.title', {},
      el('h1', { html: 'Hoja<span>rasca</span>' }),
      el('p', {}, 'Bajo las hojas caídas hay una guerra. Tú no mandas a las hormigas: les dejas el rastro.'),
      el('nav', {}, ...this.menu())));
  }
  private menu(): HTMLElement[] {
    const slot = store.load(), first = !store.progress.tutorial && !slot;
    const b = (ic: string, t: string, f: () => void, go = false): HTMLElement => el(`button.btn${go ? '.go' : ''}` as 'button', { onclick: f, html: `${icon(ic)}<span>${t}</span>` });
    return [
      ...(slot ? [b('play', `Continuar <small>${slot.label}</small>`, () => this.resume(), true)] : []),
      ...(first ? [b('brote', 'Aprender jugando', () => this.tutorial(), true)] : []),
      b('mapa', 'Campaña', () => this.campaign()),
      b('emigrar', 'Expedición', () => this.expedition()),
      b('hoja', 'Partida rápida', () => this.setup()),
      el('div.duo', {}, b('ojo', 'Observar', () => this.setup(true)), ...(first ? [] : [b('brote', 'Tutorial', () => this.tutorial())]), b('libro', 'Enciclopedia', () => this.codex()), b('ajustes', 'Ajustes', () => this.settings())),
    ];
  }
  private page(title: string, ...kids: Node[]): void {
    this.show(el('main.screen.page', {}, el('div.wrap', {}, el('div.head', {}, el('button.panel.sq', { 'aria-label': 'Volver', title: 'Volver', onclick: () => this.title(), html: icon('volver') }), el('h1', {}, title)), ...kids)));
  }

  // ---------- Guardado ----------
  autosave(): void {
    this.saveIn = 30;
    const g = this.game;
    if (!g || g.ended || g.watch || g.opts.mode === 'tutorial' || g.w.time < 5) return;
    const m = g.opts.mode === 'campana' || g.opts.mode === 'expedicion' ? g.opts.mode : 'rapida';
    store.save({ when: Date.now(), mode: m, level: g.opts.level ?? -1, me: g.me, label: `${m === 'campana' ? `Capítulo ${g.opts.level! + 1}` : m === 'expedicion' ? `Expedición, mapa ${g.opts.level! + 1}` : g.c.sp.name}, ${fmtTime(g.w.time)}`, data: saveWorld(g.w) });
  }
  resume(): void {
    const slot = store.load();
    if (!slot) { this.title(); return; }
    try {
      const world = loadWorld(slot.data), chapter = slot.mode === 'campana' ? LEVELS[slot.level] : undefined;
      this.start(world.setup, { mode: slot.mode, level: slot.level, chapter, world });
      this.game!.setPause(true); this.game!.toast('Partida en pausa: reanuda cuando quieras', '', 4);
    } catch {
      // Un guardado de otra versión no se puede continuar: se descarta y se avisa.
      store.drop(); this.title();
      const m = this.modal(el('h2', {}, 'No se pudo continuar'), el('p', {}, 'La partida guardada es de otra versión del juego y se ha descartado.'), el('button.btn.go', { onclick: () => m.remove() }, 'Entendido'));
    }
  }

  // ---------- Campaña ----------
  campaign(): void {
    const done = store.progress.done, open = LEVELS.findIndex((_, i) => done[i] === undefined), last = open < 0 ? LEVELS.length : open;
    this.page('Campaña', el('p.lead', {}, 'Cinco capítulos, uno por especie. Cada uno se gana con lo que esa hormiga hace mejor.'), el('ol.chapters', {}, ...LEVELS.map((l, i) => {
      const cv = el('canvas', { width: 260, height: 200 }), id = l.species as SpeciesId, lock = i > last;
      this.scene.portrait(cv, id, 0, { heading: 0.7, fill: 0.8, tilt: 0.75 });
      return el(`li.panel.chapter${lock ? '.lock' : ''}` as 'li', {}, cv, el('div', {}, el('h2', {}, `${i + 1}. ${l.name}`), el('p.latin', {}, `${SPECIES[id].name}, ${BIOME_NAMES[l.setup.biome].toLowerCase()}`), el('p', {}, l.story),
        el('ul', {}, ...l.goals.map((g) => el('li', {}, g.unit === 'tiempo' ? `${g.text} ${Math.round(g.need / 60)} minutos` : `${g.text}: ${g.need}`)), l.limit ? el('li', {}, `Tiempo: ${Math.round(l.limit / 60)} minutos`) : null)),
      el('div.act', {}, done[i] !== undefined ? el('span.best', { html: `${icon('victoria', 20)}${fmtTime(done[i])}`, title: 'Mejor tiempo' }) : null,
        el(`button.btn${i === last ? '.go' : ''}` as 'button', { disabled: lock, onclick: () => this.chapter(i), html: lock ? `${icon('candado', 19)}Bloqueado` : done[i] !== undefined ? 'Repetir' : 'Jugar' })));
    })));
  }
  chapter(i: number): void {
    const l = LEVELS[i];
    this.start(l.setup, { mode: 'campana', level: i, chapter: l });
    const g = this.game!; g.setPause(true);
    const m = this.modal(el('p.latin', {}, `Capítulo ${i + 1}`), el('h2', {}, l.name), el('p', {}, l.story), el('p.note', {}, l.tip), el('button.btn.go', { onclick: () => { m.remove(); g.setPause(false); } }, 'Empezar'));
  }

  // ---------- Expedición ----------
  /** Cinco mapas seguidos: el camino, lo que se lleva puesto y con qué especie empezar. */
  expedition(): void {
    const run = store.run(), best = store.progress.trek ?? 0;
    const path = (r: Run | null): HTMLElement => el('ol.trek', {}, ...STAGES.map((s, i) => { const st = !r || i > r.stage ? '' : i < r.stage ? '.ok' : '.on'; return el(`li${st}` as 'li', {}, el('b', {}, `${i + 1}. ${s.name}`), el('span', {}, r && r.times[i] !== undefined ? `Superado en ${fmtTime(r.times[i])}` : s.text), el('small', {}, `${BIOME_NAMES[s.biome]} · ${['Fácil', 'Normal', 'Difícil'][s.diff]}${s.foes > 1 ? ' · dos rivales' : ''} · ${s.picks === 1 ? '1 adaptación' : `${s.picks} adaptaciones`}`)); }));
    const lead = el('p.lead', {}, 'Cinco mapas seguidos con la misma colonia. Lo que elijas se queda contigo hasta el final. Si caes, puedes repetir un mapa una sola vez.');
    if (run) {
      const cv = el('canvas', { width: 300, height: 240 }), slot = store.load(), going = slot?.mode === 'expedicion';
      this.scene.portrait(cv, run.species, 0, { heading: 0.7, fill: 0.8, tilt: 0.75 });
      const quit = el('button.btn', { onclick: () => { if (quit.dataset.sure) { store.keepRun(null); if (going) store.drop(); this.expedition(); } else { quit.dataset.sure = '1'; quit.textContent = 'Toca otra vez para abandonar'; } } }, 'Abandonar la expedición');
      this.page('Expedición', lead, el('div.trip', {}, el('section.panel.opts', {}, cv, el('h2', {}, SPECIES[run.species].name), this.worn(run), el('p.note', {}, run.spare ? 'Te queda una repetición.' : 'Ya has gastado la repetición.'),
        el('button.btn.go', { onclick: () => (going ? this.resume() : this.leg(run)) }, going ? 'Continuar la partida' : `Empezar el mapa ${run.stage + 1}`), quit), path(run)));
      return;
    }
    let pick: SpeciesId = this.quick.species;
    const line = el('p.note', {}, PITCH[pick].line), picks: HTMLElement = el('div.picks', {}, ...SPECIES_IDS.map((id) => {
      const c = el('canvas', { width: 230, height: 200 }); this.scene.portrait(c, id, 0, { heading: 0.75, fill: 0.76, tilt: 0.7 });
      return el('button.pick', { 'data-id': id, 'aria-pressed': id === pick, onclick: () => { pick = id; setText(line, PITCH[id].line); for (const b of picks.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === id)); } }, c, SPECIES[id].name);
    }));
    this.page('Expedición', lead, el('div.trip', {}, el('section.panel.opts', {}, el('span.lab', {}, 'Tu colonia'), picks, line, best ? el('p.note', {}, `Tu mejor expedición: ${best} de ${STAGES.length} mapas.`) : null,
      el('button.btn.go', { onclick: () => { const r = newRun(pick, 1 + Math.floor(Math.random() * 99999)); store.keepRun(r); this.leg(r); } }, 'Partir')), path(null)));
  }
  /** Adaptaciones que lleva puestas la expedición. */
  private worn(r: Run): HTMLElement { return r.perks.length ? el('ul.worn', {}, ...r.perks.map((id) => perkById(r.species, id)!).map((p) => el('li', { title: p.does, 'data-style': p.style }, el('span.medal', { html: icon(p.icon, 17) }), p.name))) : el('p.note', {}, 'Aún sin adaptaciones.'); }
  private leg(r: Run): void {
    const s = STAGES[r.stage];
    this.start(runSetup(r), { mode: 'expedicion', level: r.stage });
    const g = this.game!; g.setPause(true);
    const m = this.modal(el('p.latin', {}, `Mapa ${r.stage + 1} de ${STAGES.length}`), el('h2', {}, s.name), el('p', {}, s.text), this.worn(r), el('p.note', {}, s.picks === 1 ? 'Aquí podrás elegir una adaptación más.' : `Aquí podrás elegir ${s.picks} adaptaciones.`), el('button.btn.go', { onclick: () => { m.remove(); g.setPause(false); } }, 'Empezar'));
  }
  tutorial(): void { this.start(TUTORIAL, { mode: 'tutorial' }); }

  // ---------- Ajustes ----------
  settings(back?: () => void): void {
    const S = store.settings;
    const slider = (id: string, label: string, get: () => number, set: (v: number) => void): HTMLElement => {
      const out = el('b', {}, `${Math.round(get() * 100)}`), i = el('input', { type: 'range', id, min: 0, max: 100, value: Math.round(get() * 100), oninput: () => { set(+i.value / 100); out.textContent = i.value; sound.volumes(S.music, S.fx); store.keep(); }, onchange: () => sound.ui('aviso') });
      return el('div', {}, el('label.split', { for: id }, el('span', {}, label), out), i);
    };
    const q = el('div.seg', {}, ...(['auto', 'alta', 'media', 'baja'] as const).map((k) => el('button', { 'aria-pressed': S.quality === k, onclick: () => { S.quality = k; store.keep(); this.adapt.reset(); this.scene.dyn = 1; this.scene.setQuality(QUALITY[pickQuality()]); for (const b of q.children) b.setAttribute('aria-pressed', String(b.textContent!.toLowerCase() === k)); } }, k[0].toUpperCase() + k.slice(1))));
    const wipe = el('button.btn', { onclick: () => { if (wipe.dataset.sure) { store.wipe(); wipe.textContent = 'Progreso borrado'; wipe.disabled = true; } else { wipe.dataset.sure = '1'; wipe.textContent = 'Toca otra vez para borrar'; } } }, 'Borrar progreso y partida');
    const body = [slider('v-musica', 'Música', () => S.music, (v) => { S.music = v; }), slider('v-efectos', 'Efectos y ambiente', () => S.fx, (v) => { S.fx = v; }), el('div', {}, el('span.lab', {}, 'Calidad gráfica'), q, el('p.note', {}, 'En automático, la resolución baja sola si el equipo no llega a 60 imágenes por segundo.'))];
    if (back) { const m = this.modal(el('h2', {}, 'Ajustes'), ...body, el('button.btn.go', { onclick: () => { m.remove(); back(); } }, 'Volver')); return; }
    this.page('Ajustes', el('div.halves', {}, el('section.panel.opts', {}, ...body, el('div', {}, el('span.lab', {}, 'Datos en este navegador'), wipe)),
      el('section.panel.opts', {}, el('h2', {}, 'Controles'), el('table.keys', { html: [['Mover la vista', 'Arrastrar, WASD o flechas'], ['Acercar', 'Rueda o pellizco'], ['Mover, Comida, Ataque, Peligro, Explorar, Borrar', '1 a 6'], ['Reunir guerreras', 'Ataque y tocar el suelo'], ['Asaltar, retirarse', 'E y R'], ['Habilidad de la especie', 'Q'], ['Ver el nido', 'N'], ['Pausa', 'Espacio'], ['Velocidad', '+ y -'], ['Mover la vista mientras pintas', 'Botón derecho o dos dedos'], ['Menú', 'Esc']].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('') }))));
  }

  // ---------- Enciclopedia ----------
  codex(key = 'atta'): void {
    const body = el('div'), tabs = el('div.tabs', { role: 'tablist' });
    const open = (k: string): void => {
      const e = CODEX.find((q) => q.key === k)!, sp = e.key === 'comun' ? null : SPECIES[e.key], perks = PERKS.filter((p) => p.sp === e.key), refs = [...new Set([...e.real.flatMap((f) => f.s), ...perks.map((p) => p.src)])];
      const cite = (r: string): HTMLElement => el('sup', {}, el('a', { href: SOURCES[r].url, target: '_blank', rel: 'noopener', 'aria-label': `Fuente ${refs.indexOf(r) + 1}` }, String(refs.indexOf(r) + 1)));
      for (const t of tabs.children) t.setAttribute('aria-selected', String((t as HTMLElement).dataset.k === k));
      const art = el('div.art');
      if (sp) for (const [i, c] of sp.castes.entries()) { const cv = el('canvas', { width: i ? 300 : 560, height: i ? 240 : 440 }); this.scene.portrait(cv, sp.id, i, { heading: 0.6 + i * 0.3, fill: 0.8, tilt: 0.8 }); art.append(el(`figure${i ? '' : '.big'}` as 'figure', {}, cv, el('figcaption', {}, c.name))); }
      body.replaceChildren(...(sp ? [art] : []), el('div.entry', {}, el('h2', {}, sp ? sp.name : 'En común'), sp ? el('p.latin', {}, sp.latin) : null, el('p.lead', {}, e.intro),
        el('section.real', {}, el('h3', {}, 'En la naturaleza'), el('ul', {}, ...e.real.map((f) => el('li', {}, f.t, ...f.s.map(cite))))),
        perks.length ? el('section.perks', {}, el('h3', {}, 'Adaptaciones que ofrece la partida'), el('p.note', {}, 'Primero, el hecho real en el que se basa. Debajo, lo que hace en el juego, que es una simplificación.'), el('ul', {}, ...perks.map((p) => el('li', { 'data-style': p.style }, el('span.medal', { html: icon(p.icon, 22) }), el('div', {}, el('b', {}, p.name), el('span', {}, p.bio, cite(p.src)), el('small', {}, p.does)))))) : null,
        el('section.sim', {}, el('h3', {}, 'Simplificado en el juego'), el('ul', {}, ...e.game.map((t) => el('li', {}, t)))),
        el('section.refs', {}, el('h3', {}, 'Fuentes'), el('ol', {}, ...refs.map((r) => el('li', {}, el('a', { href: SOURCES[r].url, target: '_blank', rel: 'noopener' }, SOURCES[r].cite)))))));
    };
    tabs.append(...CODEX.map((e) => el('button', { role: 'tab', 'data-k': e.key, onclick: () => open(e.key) }, e.key === 'comun' ? 'En común' : SPECIES[e.key].name)));
    this.page('Enciclopedia', tabs, el('div.codex', {}, body));
    open(key);
  }

  // ---------- Partida rápida ----------
  /** Preparación de partida. En modo observar, la primera colonia también la lleva la IA. */
  setup(watch = false): void {
    const q = this.quick;
    const big = el('canvas', { width: 620, height: 590 }), info = el('div');
    const paint = (): void => {
      const s = SPECIES[q.species], p = PITCH[q.species];
      this.scene.portrait(big, q.species, 0, { heading: 0.65, fill: 0.72, tilt: 0.85 });
      info.replaceChildren(el('h2', {}, s.name), el('p.latin', { style: 'margin:0' }, s.latin), el('p', {}, p.line), el('ul', {}, ...p.points.map((t) => el('li', {}, t))));
      for (const b of picks.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === q.species));
    };
    const picks = el('div.picks', {}, ...SPECIES_IDS.map((id) => {
      const c = el('canvas', { width: 230, height: 200 });
      this.scene.portrait(c, id, 0, { heading: 0.75, fill: 0.76, tilt: 0.7 });
      return el('button.pick', { 'data-id': id, onclick: () => { q.species = id; paint(); } }, c, SPECIES[id].name);
    }));
    const seg = <T>(items: [T, string][], get: () => T, set: (v: T) => void): HTMLElement => {
      const d: HTMLElement = el('div.seg', {}, ...items.map(([v, t]) => el('button', { 'aria-pressed': get() === v, onclick: (e: Event) => { set(v); for (const b of d.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, t)));
      return d;
    };
    const rivalNote = el('span', {}, PITCH[q.rival].line);
    const rivals: HTMLElement = el('div.picks.small', {}, ...SPECIES_IDS.map((id) => {
      const c = el('canvas', { width: 130, height: 100 });
      this.scene.portrait(c, id, 0, { heading: 2.4, fill: 0.76, tilt: 0.7, tint: 1 });
      return el('button.pick', { 'data-id': id, 'aria-pressed': id === q.rival, 'aria-label': `Rival: ${SPECIES[id].name}`, onclick: (e: Event) => { q.rival = id; rivalNote.textContent = PITCH[id].line; for (const b of rivals.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, c, SPECIES[id].name);
    }));
    const seed = el('input', { type: 'number', min: 1, max: 999999, value: q.seed, id: 'semilla', oninput: () => { q.seed = Math.max(1, Math.floor(+seed.value) || 1); } });
    this.show(el('main.screen.page', {}, el('div.wrap', {},
      el('div.head', {}, el('button.panel.sq', { 'aria-label': 'Volver', title: 'Volver', onclick: () => this.title(), html: icon('volver') }), el('h1', {}, watch ? 'Observar' : 'Partida rápida')),
      el('div.setup', {},
        el('section', {}, picks, el('div.panel.spec', {}, big, info)),
        el('section.panel.opts', {},
          el('div', {}, el('span.lab', {}, 'Rival'), rivals, el('p.note', {}, rivalNote)),
          el('div', {}, el('span.lab', {}, 'Dificultad'), seg<Difficulty>([[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], () => q.diff, (v) => { q.diff = v; }), el('p.note', {}, watch ? 'Vale para todas las colonias.' : 'Cambia lo que la comida le rinde a la rival (70, 95 o 125 %) y lo a menudo que decide.')),
          el('div', {}, el('span.lab', {}, 'Colonias rivales'), seg<number>([[1, 'Una'], [2, 'Dos'], [3, 'Tres']], () => q.foes, (v) => { q.foes = v; }), el('p.note', {}, 'La segunda y la tercera salen de la semilla. También pelean entre ellas.')),
          el('div', {}, el('span.lab', {}, 'Terreno'), seg<Biome>(BIOMES.map((b) => [b, BIOME_NAMES[b]]), () => q.biome, (v) => { q.biome = v; })),
          el('div', {}, el('label', { for: 'semilla' }, 'Semilla del mapa'), el('div.inline', {}, seed, el('button.btn', { 'aria-label': 'Semilla al azar', html: icon('dado'), onclick: () => { q.seed = 1 + Math.floor(Math.random() * 99999); seed.value = String(q.seed); } })), el('p.note', {}, 'La misma semilla da siempre el mismo mapa.')),
          el('button.btn.go', { onclick: () => this.start(quickSetup(q, watch), { mode: watch ? 'observar' : 'rapida' }) }, watch ? 'Observar' : 'Fundar la colonia'))))));
    paint();
  }

  start(s: WorldSetup, opts: GameOpts = { mode: s.colonies.some((c) => c.human) ? 'rapida' : 'observar' }): void {
    this.show(null);
    document.querySelector('.modal')?.remove();
    this.game?.destroy();
    this.saveIn = 30;
    this.game = new Game(this, s, opts);
  }
  /** Vuelve a empezar la misma partida, con el mismo modo. */
  private again(g: Game): void { const { world: _w, ...o } = g.opts; void _w; this.start(g.w.setup, o); }

  // ---------- GameHost ----------
  onEvents(ev: GameEvent[], g: Game): void {
    const c = this.scene.cam;
    sound.events(ev, { x: c.x, y: c.y, half: c.w / 2 / c.zoom }, g.watch ? -1 : g.me);
  }
  private modal(...kids: (Node | null)[]): HTMLElement {
    const m = el('div.modal', { role: 'dialog', 'aria-modal': true }, el('div.panel.box', {}, ...kids));
    this.root.append(m);
    m.querySelector('button')?.focus({ preventScroll: true });
    return m;
  }
  onMenu(): void {
    const g = this.game;
    if (!g || g.ended || document.querySelector('.modal')) return;
    const was = g.paused; g.setPause(true); this.autosave();
    const tut = g.opts.mode === 'tutorial', trek = g.opts.mode === 'expedicion', keep = !tut && !g.watch;
    const open = (): void => {
      const m = this.modal(el('h2', {}, 'En pausa'), el('p', {}, keep ? `Llevas ${fmtTime(g.w.time)}. La partida se guarda sola en este navegador.` : `Llevas ${fmtTime(g.w.time)}.`),
        el('button.btn.go', { onclick: () => { m.remove(); if (!was) g.setPause(false); } }, 'Seguir'),
        el('button.btn', { onclick: () => { m.remove(); this.settings(open); } }, 'Ajustes'),
        ...(trek ? [] : [el('button.btn', { onclick: () => { m.remove(); this.again(g); } }, 'Reiniciar')]),
        el('button.btn', { onclick: () => { m.remove(); if (tut) { store.progress.tutorial = true; store.keep(); } this.title(); } }, tut ? 'Salir del tutorial' : keep ? 'Guardar y salir' : 'Salir a la portada'));
    };
    open();
  }
  onEnd(win: boolean): void {
    const g = this.game!, w = g.w, { mode, level = 0, chapter } = g.opts;
    g.adapt?.close();
    if (mode !== 'observar') sound.ui(win ? 'logro' : 'derrota');
    if (mode !== 'observar' && mode !== 'tutorial') store.drop();
    if (mode === 'tutorial' && win) store.progress.tutorial = true;
    if (chapter && win) store.progress.done[level] = Math.min(store.progress.done[level] ?? 1e9, Math.round(w.time));
    // La expedición se anota antes de enseñar nada: cerrar la página no devuelve el mapa perdido.
    const run = mode === 'expedicion' ? store.run() : null;
    let over = false, again = false;
    if (run) {
      if (win) over = advance(run, g.c.perks, w.time); else if (run.spare > 0) { run.spare--; again = true; } else over = true;
      store.progress.trek = Math.max(store.progress.trek ?? 0, run.stage);
      store.keepRun(over ? null : run);
    }
    store.keep();
    let title = 'Tu reina ha caído', text = 'Sin reina no hay huevos, y sin huevos no hay colonia.';
    if (mode === 'observar') { title = w.winner >= 0 ? `Gana ${w.colonies[w.winner].sp.name}` : 'No queda ninguna'; text = 'La última reina en pie se queda con el territorio.'; }
    else if (mode === 'tutorial' && win) { title = 'Ya sabes lo necesario'; text = 'Rastros, crías y un poco de paciencia. La campaña empieza con esta misma especie.'; }
    else if (chapter) { if (win) { title = chapter.name; text = chapter.done; } else if (g.c.alive) { title = 'Se acabó el tiempo'; text = 'La colonia sigue en pie, pero no llegó al objetivo.'; } }
    else if (run) {
      if (win) { title = over ? 'Expedición completa' : `Mapa ${run.stage} superado`; text = over ? `Cinco mapas en ${fmtTime(run.times.reduce((a, b) => a + b, 0))} y ${run.perks.length} adaptaciones.` : `${STAGES.length - run.stage === 1 ? 'Queda un mapa' : `Quedan ${STAGES.length - run.stage} mapas`}. Lo elegido va contigo.`; } else text = again ? 'Puedes repetir este mapa una vez, con lo que traías al llegar.' : `La expedición termina en el mapa ${run.stage + 1} de ${STAGES.length}.`;
    } else if (win) { title = 'La selva es tuya'; text = w.drowned ? 'El agua entró en el nido rival antes que en el tuyo.' : 'Sin reina, la colonia rival se dispersa bajo las hojas.'; }
    const next = chapter && win && level + 1 < LEVELS.length;
    setTimeout(() => {
      if (this.game !== g) return;
      const btn = (t: string, f: () => void, go = false): HTMLElement => el(`button.btn${go ? '.go' : ''}` as 'button', { onclick: () => { document.querySelector('.modal')?.remove(); f(); } }, t);
      const short = chapter && !win && g.c.alive ? { why: `Te faltó: ${chapter.goals.filter((q) => q.get(w, g.me) < q.need).map((q) => `${q.text.toLowerCase()}, ${q.get(w, g.me)} de ${q.need}`).join('; ')}.`, tip: chapter.tip } : undefined;
      if (run) {
        const m = this.modal(el('h2', {}, title), el('p', {}, text), report(w, g.me, win, false), win ? this.worn(run) : null,
          over ? btn('Otra expedición', () => this.expedition(), true) : btn(again ? 'Repetir el mapa' : `Ir al mapa ${run.stage + 1}`, () => this.leg(run), true), btn('Salir a la portada', () => this.title()));
        m.firstElementChild!.classList.add('wide'); return;
      }
      const m = this.modal(el('h2', {}, title), el('p', {}, text), mode === 'tutorial' ? null : report(w, g.me, win, g.watch, short),
        ...(next ? [btn('Siguiente capítulo', () => this.chapter(level + 1), true)] : mode === 'tutorial' && win ? [btn('Ir a la campaña', () => this.campaign(), true)] : []),
        btn(chapter && !win ? 'Intentarlo de nuevo' : 'Jugar otra vez', () => this.again(g), !next && !(mode === 'tutorial' && win)),
        btn('Salir a la portada', () => this.title()));
      m.firstElementChild!.classList.add('wide');
    }, 1600);
  }
}
