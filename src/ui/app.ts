import { Scene, QUALITY } from '../render/scene.ts';
import type { WorldSetup, Difficulty } from '../sim/world.ts';
import { World } from '../sim/world.ts';
import { SPECIES, SPECIES_IDS } from '../sim/species.ts';
import type { SpeciesId } from '../sim/species.ts';
import { BIOMES, BIOME_NAMES } from '../sim/map.ts';
import type { Biome } from '../sim/map.ts';
import { NestView } from '../render/nest.ts';
import { el, fmtTime } from './dom.ts';
import { icon } from './icons.ts';
import { Game } from './game.ts';
import type { GameHost } from './game.ts';
import { PITCH } from './texts.ts';

interface Quick { species: SpeciesId; rival: SpeciesId; diff: Difficulty; biome: Biome; seed: number; foes: number }
/** Traduce lo elegido en pantalla a una partida. Las rivales extra dependen solo de la semilla. */
export function quickSetup(q: Quick): WorldSetup {
  const colonies: WorldSetup['colonies'] = [{ species: q.species, human: true }, { species: q.rival, difficulty: q.diff }];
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
  private last = 0;
  fps = 60;
  cpu = 0;
  private screen: HTMLElement | null = null;
  private quick: Quick = { species: 'atta', rival: 'solenopsis', diff: 1, biome: 'selva', seed: 7, foes: 1 };

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.root = root;
    this.scene = new Scene(canvas, QUALITY[window.innerWidth < 820 ? 'media' : 'alta']);
    this.nest = new NestView(this.scene);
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
    this.cpu += (performance.now() - t0 - this.cpu) * 0.05;
    requestAnimationFrame((n) => this.loop(n));
  }

  // ---------- Portada ----------
  /** La portada es el propio juego: una colonia cortando hojas, vista de cerca. */
  private startDemo(): void {
    if (!this.demo) {
      this.demo = new World({ seed: 21, biome: 'selva', colonies: [{ species: 'atta', difficulty: 2 }, { species: 'atta', difficulty: 0 }], calm: true, spiders: 0 });
      for (let i = 0; i < 20 * 50; i++) this.demo.step();
      this.demo.events.length = 0;
    }
    this.scene.setWorld(this.demo);
    this.demoCam(0, true);
  }
  private demoCam(dt: number, jump: boolean): void {
    const w = this.demo!, c = this.scene.cam, p = w.colonies[0].nests[0];
    // Sigue la hoja cargada más cercana al encuadre.
    let bx = p.x, by = p.y, bd = 1e9;
    for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === 0 && w.st[i] === 2 && w.loadKind[i] === 2 && w.load[i] > 0) { const far = Math.hypot(w.x[i] - p.x, w.y[i] - p.y); if (far < 7) continue; const d = Math.hypot(w.x[i] - c.tx, w.y[i] - c.ty) - far * 0.5; if (d < bd) { bd = d; bx = w.x[i]; by = w.y[i]; } }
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
      el('nav', {},
        el('button.btn.go', { onclick: () => this.setup(), html: `${icon('hoja')}Partida rápida` }))));
  }

  // ---------- Partida rápida ----------
  setup(): void {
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
      el('div.head', {}, el('button.panel.sq', { 'aria-label': 'Volver', onclick: () => this.title(), html: icon('volver') }), el('h1', {}, 'Partida rápida')),
      el('div.setup', {},
        el('section', {}, picks, el('div.panel.spec', {}, big, info)),
        el('section.panel.opts', {},
          el('div', {}, el('span.lab', {}, 'Rival'), rivals, el('p.note', {}, rivalNote)),
          el('div', {}, el('span.lab', {}, 'Dificultad'), seg<Difficulty>([[0, 'Fácil'], [1, 'Normal'], [2, 'Difícil']], () => q.diff, (v) => { q.diff = v; })),
          el('div', {}, el('span.lab', {}, 'Colonias rivales'), seg<number>([[1, 'Una'], [2, 'Dos'], [3, 'Tres']], () => q.foes, (v) => { q.foes = v; }), el('p.note', {}, 'La segunda y la tercera salen de la semilla. También pelean entre ellas.')),
          el('div', {}, el('span.lab', {}, 'Terreno'), seg<Biome>(BIOMES.map((b) => [b, BIOME_NAMES[b]]), () => q.biome, (v) => { q.biome = v; })),
          el('div', {}, el('label', { for: 'semilla' }, 'Semilla del mapa'), el('div.inline', {}, seed, el('button.btn', { 'aria-label': 'Semilla al azar', html: icon('dado'), onclick: () => { q.seed = 1 + Math.floor(Math.random() * 99999); seed.value = String(q.seed); } })), el('p.note', {}, 'La misma semilla da siempre el mismo mapa.')),
          el('button.btn.go', { onclick: () => this.start(quickSetup(q)) }, 'Fundar la colonia'))))));
    paint();
  }

  start(s: WorldSetup, world?: World): void {
    this.show(null);
    this.game?.destroy();
    this.game = new Game(this, s, world);
  }

  // ---------- GameHost ----------
  onEvents(): void { /* el sonido se conecta en la fase 5 */ }
  private modal(...kids: Node[]): HTMLElement {
    const m = el('div.modal', { role: 'dialog', 'aria-modal': true }, el('div.panel.box', {}, ...kids));
    this.root.append(m);
    m.querySelector('button')?.focus();
    return m;
  }
  onMenu(): void {
    const g = this.game;
    if (!g || g.ended || document.querySelector('.modal')) return;
    const was = g.paused; g.setPause(true);
    const m = this.modal(el('h2', {}, 'En pausa'), el('p', {}, `Llevas ${fmtTime(g.w.time)} de partida.`),
      el('button.btn.go', { onclick: () => { m.remove(); if (!was) g.setPause(false); } }, 'Seguir'),
      el('button.btn', { onclick: () => { m.remove(); this.start(g.w.setup); } }, 'Reiniciar'),
      el('button.btn', { onclick: () => { m.remove(); this.title(); } }, 'Salir a la portada'));
  }
  onEnd(win: boolean): void {
    const g = this.game!, w = g.w;
    setTimeout(() => {
      if (this.game !== g) return;
      const m = this.modal(el('h2', {}, g.watch ? `Gana ${w.colonies[Math.max(0, w.winner)].sp.name}` : win ? 'La selva es tuya' : 'Tu reina ha caído'),
        el('p', {}, win ? 'Sin reina, la colonia rival se dispersa bajo las hojas.' : g.watch ? 'La última reina en pie se queda con el territorio.' : 'Sin reina no hay huevos, y sin huevos no hay colonia.'),
        this.stats(w),
        el('button.btn.go', { onclick: () => { m.remove(); this.start(w.setup); } }, 'Jugar otra vez'),
        el('button.btn', { onclick: () => { m.remove(); this.title(); } }, 'Salir a la portada'));
    }, 1600);
  }
  stats(w: World): HTMLElement {
    return el('table.stats', { html: `<tr><th>${fmtTime(w.time)}</th>${w.colonies.map((c) => `<th>${c.human ? 'Tú' : c.sp.name}</th>`).join('')}</tr>` + ([['Nacidas', 'hatched'], ['Bajas causadas', 'kills'], ['Bajas sufridas', 'lost'], ['Comida reunida', 'gathered']] as const).map(([t, k]) => `<tr><td>${t}</td>${w.colonies.map((c) => `<td>${Math.round(c[k])}</td>`).join('')}</tr>`).join('') });
  }
}
