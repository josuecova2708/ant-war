import type { Scene, AntBatch } from './scene.ts';
import { Camera, TINTS } from './scene.ts';
import type { Mesh, V3 } from './gl.ts';
import { VSTRIDE } from './gl.ts';
import type { Colony, World } from '../sim/world.ts';
import { ST } from '../sim/world.ts';
import { Rng, clamp, wrapAngle } from '../sim/math.ts';

export const NW = 54, NH = 38;
export type Room = 'entrada' | 'guardia' | 'reina' | 'cria' | 'despensa' | 'huerto' | 'descanso' | 'basurero';
export const ROOM_NAMES: Record<Room, string> = { entrada: '', guardia: 'Puesto de guardia', reina: 'Cámara real', cria: 'Guardería', despensa: 'Despensa', huerto: 'Huerto de hongo', descanso: 'Descanso', basurero: 'Basurero' };

interface Chamber { room: Room; x: number; y: number; rx: number; ry: number; parent: number; path: [number, number][]; w: number; open: number; need: number }
interface Walker { id: number; gen: number; at: number; goal: number; route: { pts: [number, number][]; k: number } | null; x: number; y: number; h: number; ph: number; t: number; act: number; mv: number; caste: number; col: number; load: number; leaving: boolean; foe: boolean; seen: number; px: number; py: number }

/** Plano base. need: población (o jardines) que abre la cámara. */
const PLAN: [Room, Room, number, number, number, number, number, number][] = [
  // tipo, tipo sin hongo, x, y, rx, ry, madre, población mínima
  ['entrada', 'entrada', 27, 0.4, 1.3, 1.6, -1, 0],
  ['guardia', 'guardia', 27, 6.2, 3.3, 1.9, 0, 0],
  ['descanso', 'descanso', 27.5, 14.6, 4.2, 2.4, 1, 0],
  ['reina', 'reina', 27, 25, 5.9, 3.7, 2, 0],
  ['cria', 'cria', 14, 20, 5, 3.1, 2, 0],
  ['despensa', 'despensa', 40.5, 9.6, 4.6, 2.7, 1, 0],
  ['huerto', 'despensa', 12.5, 10.2, 5.4, 3.5, 1, 0],
  ['cria', 'cria', 40.5, 19.6, 4.9, 2.9, 5, 70],
  ['huerto', 'descanso', 42, 29.4, 5.4, 3.5, 7, 2],
  ['huerto', 'cria', 10.5, 30.2, 5.4, 3.5, 4, 3],
  ['huerto', 'despensa', 27.5, 33.6, 5, 2.9, 3, 4],
  ['huerto', 'descanso', 48.8, 14.8, 3.9, 3, 5, 5],
  ['huerto', 'cria', 4.8, 18, 3.6, 3.2, 6, 6],
  ['basurero', 'despensa', 48.6, 23.8, 3.5, 2.4, 7, 60],
];

const room0w = (r: Chamber[], k: Walker): number => Math.max(0.3, r[Math.max(0, k.goal)].w - 0.35);

export class NestView {
  s: Scene;
  cam = new Camera();
  rooms: Chamber[] = [];
  private col = -1;
  private world: World | null = null;
  private sdf: WebGLTexture;
  private sig = '';
  private ground: { vao: WebGLVertexArrayObject; n: number };
  private walkers = new Map<number, Walker>();
  private dead: { x: number; y: number; h: number; col: number; caste: number; t: number }[] = [];
  private rng = new Rng(99);
  private lastFood = 0;
  private carriers: Walker[] = [];
  /** Obreras de cámara: representan a las que nunca salen y dan escala a la colonia. */
  private house: Walker[] = [];
  /** Hormigas enlazadas que forman la masa del vivac. */
  private mass: { x: number; y: number; h: number; z: number; big: boolean }[] = [];
  private leaves: { x: number; y: number; h: number; s: number; t: number }[] = [];
  private plants: { x: number; y: number; r: number; s: number; m: number }[] = [];
  private readonly W = 216;
  private readonly H = 152;

  constructor(s: Scene) {
    this.s = s;
    const gl = s.gl;
    this.sdf = gl.createTexture()!;
    const v = new Float32Array(4 * VSTRIDE), q = [[-30, -20], [NW + 30, -20], [-30, NH + 20], [NW + 30, NH + 20]];
    q.forEach(([x, y], i) => v.set([x, y, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], i * VSTRIDE));
    this.ground = s.staticMesh(v, new Uint32Array([0, 1, 2, 1, 3, 2]));
    this.cam.tilt = 0.14; this.cam.bounds = [0, -4, NW, NH + 1]; this.cam.max = 130;
  }

  open(w: World, col: number): void {
    if (this.world !== w || this.col !== col) {
      this.world = w; this.col = col; this.sig = ''; this.walkers.clear(); this.carriers = []; this.dead = []; this.house = [];
      this.build(w.colonies[col]);
      this.lastFood = w.colonies[col].gathered;
    }
    this.s.resize();
    const c = this.cam; c.w = this.s.cam.w; c.h = this.s.cam.h;
    c.min = Math.min(c.w / (NW + 2), c.h / (NH + 6)) * 0.98;
    c.tz = Math.max(c.min, c.w < 700 ? c.h / (NH + 5) : c.min); c.tx = NW / 2; c.ty = NH / 2 - 1;
    c.update(0); c.jump();
  }
  private build(c: Colony): void {
    const rng = new Rng(c.id * 77 + this.world!.setup.seed), flip = rng.chance(0.5), fungus = c.species === 'atta';
    const slim = c.species === 'solenopsis' ? 0.9 : 1, wide = { atta: 0.95, eciton: 1.5, solenopsis: 0.62, paraponera: 1.25, oecophylla: 0.62 }[c.species];
    this.rooms = PLAN.map(([a, b, x, y, rx, ry, parent, need], i) => {
      const jx = i < 2 ? 0 : rng.range(-1.1, 1.1), jy = i < 2 ? 0 : rng.range(-0.8, 0.8);
      return { room: fungus ? a : b, x: (flip ? NW - x : x) + jx, y: y + jy, rx: rx * slim * rng.range(0.94, 1.08), ry: ry * slim * rng.range(0.94, 1.08), parent, path: [], w: wide, open: need === 0 ? 1 : 0, need: fungus ? need : i < 8 ? (need / 230) * c.sp.maxPop : (0.2 + need * (need > 20 ? 0.008 : 0.09)) * c.sp.maxPop };
    });
    this.rooms.forEach((r, i) => {
      if (i === 0) return;
      const p = this.rooms[r.parent], mx = (p.x + r.x) / 2, my = (p.y + r.y) / 2, dx = r.x - p.x, dy = r.y - p.y, b = i === 1 ? 0 : rng.range(-0.2, 0.2);
      r.path = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12, u = 1 - t, qx = mx - dy * b + (Math.abs(dx) > 6 ? 0 : 1.2), qy = my + dx * b * 0.6; r.path.push([u * u * p.x + 2 * u * t * qx + t * t * r.x, u * u * p.y + 2 * u * t * qy + t * t * r.y]); }
    });
    this.plants = Array.from({ length: 26 }, () => ({ x: rng.range(-12, NW + 12), y: rng.range(-1.6, -0.1), r: rng.range(0, 6), s: rng.range(1, 2.1), m: rng.int(3) })).filter((p) => Math.abs(p.x - NW / 2) > 3);
    this.cam.jump();
  }
  /** Abre cámaras con el crecimiento y recalcula el campo de distancia mientras se excavan. */
  private grow(c: Colony, pop: number, dt: number): void {
    let sig = '';
    const wants = this.rooms.map((r) => (r.room === 'huerto' && r.need > 1 && r.need < 7 ? c.gardens >= r.need : pop >= r.need));
    // Una cámara nunca queda suelta: si se abre, también se abre la que lleva a ella.
    for (let i = this.rooms.length - 1; i > 0; i--) if (wants[i]) for (let p = this.rooms[i].parent; p >= 0; p = this.rooms[p].parent) wants[p] = true;
    for (const [i, r] of this.rooms.entries()) {
      const want = wants[i] && (r.parent < 0 || this.rooms[r.parent].open >= 1);
      if (want && r.open < 1) r.open = Math.min(1, r.open + dt * 0.35);
      sig += r.open.toFixed(2);
    }
    if (sig === this.sig) return;
    this.sig = sig;
    const { W, H } = this, d = new Float32Array(W * H * 2), px = NW / W, act = this.rooms.filter((r) => r.open > 0.01);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5) * px, y = (j + 0.5) * (NH / H);
      let m = 9, mc = 9;
      const add = (v: number): void => { const k = 0.7, h = clamp(0.5 + (0.5 * (m - v)) / k, 0, 1); m = m * (1 - h) + v * h - k * h * (1 - h); };
      for (const r of act) {
        const ox = (x - r.x) / r.rx, oy = (y - r.y) / r.ry, l = Math.hypot(ox, oy);
        // Primero avanza el túnel y luego se ensancha la cámara.
        const room = (l - (r.need ? r.open * 2 - 1 : 1)) * Math.min(r.rx, r.ry) * (l > 2 ? 1.2 : 1);
        add(room); if (r.room !== 'entrada') mc = Math.min(mc, room);
        const P = r.path, n = P.length * Math.min(1, r.open * 2);
        if (Math.abs(x - r.x) > 22) continue;
        for (let k = 1; k < n; k++) {
          const [ax, ay] = P[k - 1], [bx, by] = P[k], vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1);
          const e = Math.hypot(x - ax - vx * t, y - ay - vy * t) - r.w;
          if (e < m + 0.7) add(e);
        }
      }
      d[(j * W + i) * 2] = m; d[(j * W + i) * 2 + 1] = mc;
    }
    this.dress(c, d);
    const gl = this.s.gl;
    this.s.bindTex(4, this.sdf);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, W, H, 0, gl.RG, gl.FLOAT, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  /** Recalcula lo que cuelga de la forma del nido: la masa de hormigas del vivac o las hojas cosidas. */
  private dress(c: Colony, d: Float32Array): void {
    const at = (x: number, y: number, k = 0): number => d[(Math.min(this.H - 1, Math.max(0, ((y / NH) * this.H) | 0)) * this.W + Math.min(this.W - 1, Math.max(0, ((x / NW) * this.W) | 0))) * 2 + k];
    this.mass = []; this.leaves = [];
    if (c.species === 'eciton') for (let i = 0; i < 2600; i++) {
      // Sucesión de baja discrepancia: densidad pareja sin rejilla visible.
      const x = ((i * 0.7548777) % 1) * NW, y = ((i * 0.5698403) % 1) * (NH + 1), e = Math.hypot((x - NW / 2) / (NW * 0.51), (y - NH * 0.42) / (NH * 0.62)), v = at(x, y);
      if (e > 1 + 0.05 * Math.sin(x * 1.3) || v < 0.15 || (v > 4 && i % 2)) continue;
      this.mass.push({ x, y, h: 1.57 + Math.sin(i * 7.7) * 0.8 + (i % 2) * 3.14, z: 0.1 + ((i * 0.37) % 1) * 0.7, big: i % 17 === 0 });
    }
    if (c.species === 'oecophylla') for (const r of this.rooms) if (r.open >= 1 && r.room !== 'entrada') {
      const n = Math.round((r.rx + r.ry) * 1.55);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r.x, x = r.x + Math.cos(a) * (r.rx + 1.15), y = r.y + Math.sin(a) * (r.ry + 1.05);
        if (at(x, y, 1) > 0.3 && at(x, y) > 0.1) this.leaves.push({ x, y, h: a + 1.57 + Math.sin(i * 5.1) * 0.25, s: 2.3 + ((i * 0.618) % 1) * 0.7, t: (i * 0.377) % 1 });
      }
    }
  }
  private route(a: number, b: number): [number, number][] {
    const up = (i: number): number[] => { const r = [i]; while (this.rooms[i].parent >= 0) { i = this.rooms[i].parent; r.push(i); } return r; };
    const A = up(a), B = up(b), out: [number, number][] = [];
    const meet = A.find((i) => B.includes(i))!;
    for (const i of A) { if (i === meet) break; out.push(...this.rooms[i].path.slice().reverse()); }
    for (const i of B.slice(0, B.indexOf(meet)).reverse()) out.push(...this.rooms[i].path);
    return out;
  }
  private pickRoom(c: Colony, w: Walker): number {
    const role = c.sp.castes[w.caste].role, R = this.rng, open = this.rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.open >= 1 && r.room !== 'entrada');
    const want: Room[] = role === 'garden' ? (c.species === 'atta' ? ['huerto', 'huerto', 'huerto', 'cria'] : ['cria', 'cria', 'reina']) : role === 'guard' ? ['guardia', 'reina', 'descanso', 'guardia'] : ['cria', 'despensa', 'descanso', 'reina', 'cria'];
    const k = want[R.int(want.length)], o = open.filter(({ r }) => r.room === k);
    return (o.length ? o[R.int(o.length)] : open[R.int(open.length)]).i;
  }
  private newWalker(id: number, gen: number, caste: number, col: number): Walker {
    const e = this.rooms[0];
    return { id, gen, at: 0, goal: -1, route: null, x: e.x, y: e.y, h: 1.57, ph: id, t: 0, act: 0, mv: 0, caste, col, load: 0, leaving: false, foe: false, seen: 0, px: e.x, py: e.y };
  }

  private update(w: World, c: Colony, dt: number): void {
    const R = this.rng, W = this.walkers;
    for (const k of W.values()) k.seen = 0;
    const first = W.size === 0;
    for (let i = 0; i < w.hi; i++) {
      if (!w.alive[i]) continue;
      const mine = w.st[i] === ST.INSIDE && w.col[i] === c.id, foe = w.st[i] === ST.INVADE && w.tgt[i] === c.id;
      if (!mine && !foe) continue;
      let k = W.get(i);
      if (!k || k.gen !== w.gen[i]) {
        k = this.newWalker(i, w.gen[i], w.caste[i], w.col[i]); k.foe = foe; W.set(i, k);
        // Al abrir la vista las residentes ya están en sus puestos.
        if (first && mine) { const r = this.pickRoom(c, k), q = this.rooms[r]; k.at = r; const a = R.range(0, 6.28), d = Math.sqrt(R.next()) * 0.75; k.x = q.x + Math.cos(a) * d * q.rx; k.y = q.y + Math.sin(a) * d * q.ry; k.t = R.range(0, 5); k.h = a; }
      }
      k.seen = 1; k.leaving = false; k.foe = foe;
    }
    const fightAt: [number, number][] = [];
    for (const k of W.values()) if (k.foe && k.seen) fightAt.push([k.x, k.y]);
    for (const [id, k] of W) {
      if (!k.seen) {
        const died = !w.alive[id] || w.gen[id] !== k.gen;
        if (died) { this.dead.push({ x: k.x, y: k.y, h: k.h, col: k.col, caste: k.caste, t: 0 }); W.delete(id); continue; }
        if (!k.leaving) { k.leaving = true; k.route = { pts: this.route(k.at, 0), k: 0 }; k.at = 0; k.goal = 0; }
        if (!k.route) { W.delete(id); continue; }
      }
      this.walk(k, w, c, dt, fightAt);
    }
    // Porteadoras: representan las cargas que entran de verdad en la colonia.
    const got = c.gathered - this.lastFood;
    if (got > 1.5) {
      this.lastFood = c.gathered;
      if (this.carriers.length < 14) {
        const k = this.newWalker(-1, 0, c.sp.castes.findIndex((q) => q.role === 'forage'), c.id), leaf = c.species === 'atta' && R.chance(0.75);
        const o = this.rooms.map((r, i) => ({ r, i })).filter(({ r }) => r.open >= 1 && r.room === (leaf ? 'huerto' : 'despensa'));
        k.load = leaf ? 3 : 1; k.goal = o[R.int(o.length)].i; k.route = { pts: this.route(0, k.goal), k: 0 }; k.id = R.int(1000); this.carriers.push(k);
      }
    }
    const stay = c.alive ? Math.round(clamp(w.popOf(c) * 0.24, 4, 46)) : 0, indoor = c.sp.castes.findIndex((q) => q.role === 'garden');
    while (this.house.length < stay) {
      const n = this.house.length, k = this.newWalker(3000 + n, 0, indoor >= 0 && n % 3 ? indoor : 0, c.id), r = this.pickRoom(c, k), q = this.rooms[r], a = R.range(0, 6.28), e = Math.sqrt(R.next()) * 0.75;
      k.at = r; k.x = q.x + Math.cos(a) * e * q.rx; k.y = q.y + Math.sin(a) * e * q.ry; k.t = R.range(0, 5); k.h = a; this.house.push(k);
    }
    if (this.house.length > stay) this.house.length = stay;
    for (const k of this.house) this.walk(k, w, c, dt, fightAt);
    for (let i = this.carriers.length - 1; i >= 0; i--) {
      const k = this.carriers[i];
      this.walk(k, w, c, dt, []);
      if (!k.route) { if (k.load) { k.load = 0; k.goal = 0; k.route = { pts: this.route(k.at, 0), k: 0 }; } else this.carriers.splice(i, 1); }
    }
  }
  private walk(k: Walker, w: World, c: Colony, dt: number, foes: [number, number][]): void {
    const R = this.rng, sp = w.colonies[k.col].sp.castes[k.caste], speed = (k.leaving ? 1.5 : 0.75) * sp.speed, step = speed * dt * (0.75 + ((k.id * 0.377) % 1) * 0.5);
    let tx = k.x, ty = k.y, go = false;
    if (k.route) {
      const p = k.route.pts;
      while (k.route.k < p.length && Math.hypot(p[k.route.k][0] - k.x, p[k.route.k][1] - k.y) < 0.7) k.route.k++;
      if (k.route.k >= p.length) { k.route = null; if (!k.leaving && k.goal >= 0) k.at = k.goal; k.t = R.range(3, 9); k.goal = -1; } else {
        const o = Math.sin(k.id * 1.7) * room0w(this.rooms, k), q = p[k.route.k], b = p[Math.max(0, k.route.k - 1)], l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
        tx = q[0] - ((q[1] - b[1]) / l) * o; ty = q[1] + ((q[0] - b[0]) / l) * o; go = true;
      }
    }
    const room = this.rooms[k.at];
    k.act = 0;
    if (k.foe && !k.route) {
      if (k.at !== 3) { k.goal = 3; k.route = { pts: this.route(k.at, 3), k: 0 }; } else {
        // Rodean a la reina, cada una en su propio lugar del cerco.
        const Q = this.rooms[3], a = k.id * 2.39996, d = 1.5 + ((k.id * 0.618) % 1) * 1.7, X = Q.x + Math.cos(a) * d * 1.25, Y = Q.y + Math.sin(a) * d * 0.85;
        if (Math.hypot(X - k.x, Y - k.y) > 0.35) { tx = X; ty = Y; go = true; } else { k.act = 2; k.h += wrapAngle(Math.atan2(Q.y - k.y, Q.x - k.x) - k.h) * Math.min(1, dt * 5); }
      }
    } else if (!k.route && foes.length && !k.leaving) {
      // Con intrusas dentro, las defensoras cercanas acuden al choque.
      let bd = 13, b: [number, number] | null = null;
      for (const f of foes) { const d = Math.hypot(f[0] - k.x, f[1] - k.y); if (d < bd) { bd = d; b = f; } }
      if (b && bd < 1.4) { k.act = 2; k.h = Math.atan2(b[1] - k.y, b[0] - k.x); } else if (b && this.inside(b[0], b[1], room)) { tx = b[0]; ty = b[1]; go = true; } else if (R.chance(dt * 0.8)) { k.goal = 3; k.route = { pts: this.route(k.at, 3), k: 0 }; }
    } else if (!k.route) {
      k.t -= dt;
      if (k.t <= 0) {
        if (R.chance(0.35) || k.at === 0) { k.goal = this.pickRoom(c, k); if (k.goal !== k.at) k.route = { pts: this.route(k.at, k.goal), k: 0 }; else k.goal = -1; }
        k.t = R.range(1.5, 6); k.mv = 0;
        const a = R.range(0, 6.28), d = Math.sqrt(R.next()) * 0.72; k.load = 0;
        k.px = room.x + Math.cos(a) * d * room.rx; k.py = room.y + Math.sin(a) * d * room.ry;
      }
      if (this.inside(k.px, k.py, room) && Math.hypot(k.px - k.x, k.py - k.y) > 0.3) { tx = k.px; ty = k.py; go = true; } else if (['cria', 'huerto', 'reina', 'despensa'].includes(room.room)) k.act = 3;
    }
    if (go) {
      const a = Math.atan2(ty - k.y, tx - k.x);
      k.h = wrapAngle(k.h + clamp(wrapAngle(a - k.h), -dt * 7, dt * 7));
      const m = step * (Math.abs(wrapAngle(a - k.h)) > 1.2 ? 0.25 : 1);
      k.x += Math.cos(k.h) * m; k.y += Math.sin(k.h) * m; k.ph += (m / (0.68 * sp.size)) * 6.28;
    }
    k.mv += ((go ? 1 : 0) - k.mv) * Math.min(1, dt * 8);
  }
  private inside(x: number, y: number, r: Chamber): boolean { return Math.hypot((x - r.x) / r.rx, (y - r.y) / r.ry) < 1.1; }

  render(w: World, dt: number): void {
    const s = this.s, gl = s.gl, c = w.colonies[this.col], P = s.props, cam = this.cam, pop = w.popOf(c), z = (cam.w = s.canvas.clientWidth, cam.h = s.canvas.clientHeight, cam.zoom);
    s.time += dt; s.resize();
    cam.update(dt);
    this.grow(c, pop, dt);
    this.update(w, c, s.simDt);
    const pm: Mesh[] = [P.egg, P.larva, P.pupa, P.fungus, P.seed, P.crumb, P.cut, P.drop, P.fern, P.herb, P.grass[0], P.pebble, P.twig, P.dead[0], P.dead[1]];
    for (const m of pm) m.clear();
    const batches = new Map<Mesh, AntBatch>();
    const ant = (sp: Colony['species'], caste: number, x: number, y: number, zz: number, h: number, ph: number, mv: number, act: number, seed: number, tint: V3, size: number): void => {
      const m = s.model(sp, caste), px = size * z, q = px > 42 ? m.hi : px > 12 ? m.mid : m.far;
      if (!batches.has(q)) { q.clear(); batches.set(q, { m: q, piv: m.pivots, wave: false, sting: sp === 'paraponera' }); }
      q.push(x, y, zz, h, ph, mv, act, seed, tint[0], tint[1], tint[2], size);
    };
    const T = TINTS[c.id];
    if (c.species !== 'oecophylla' && c.species !== 'eciton') for (const p of this.plants) (p.m === 0 ? P.fern : p.m === 1 ? P.herb : P.grass[0]).push(p.x, p.y, 0.3, p.r, p.s, p.s, 1, 1, 0.75, 0.8, 0.75, 0);

    // Contenido de cada cámara.
    const eggs = c.brood.filter((b) => b.p < 0.25), larvae = c.brood.filter((b) => b.p >= 0.25 && b.p < 0.75), pupae = c.brood.filter((b) => b.p >= 0.75);
    const nurs = this.rooms.filter((r) => r.room === 'cria' && r.open >= 1), pantry = this.rooms.filter((r) => r.room === 'despensa' && r.open >= 1), beds = this.rooms.filter((r) => r.room === 'huerto' && r.open > 0.5);
    const place = (r: Chamber, k: number, n: number, f = 0.74): [number, number] => { const a = k * 2.39996 + r.x, d = Math.sqrt((k + 0.5) / n) * f; return [r.x + Math.cos(a) * d * r.rx, r.y + Math.sin(a) * d * r.ry]; };
    const Q = this.rooms[3];
    eggs.forEach((_, i) => { const a = i * 2.4, d = 0.16 * Math.sqrt(i); P.egg.push(Q.x - Q.rx * 0.62 + Math.cos(a) * d * 1.5, Q.y + 0.9 + Math.sin(a) * d, 0.02 + 0.09 * ((i * 0.37) % 1), a * 3, 1.25, 1.2, 0, 1, 1, 1, 1, 0.1); });
    if (nurs.length) {
      const per = Math.max(10, Math.ceil(larvae.length / nurs.length));
      larvae.forEach((b, i) => { const r = nurs[i % nurs.length], [x, y] = place(r, (i / nurs.length) | 0, per), k = (0.5 + b.p) * 1.35 * Math.sqrt(c.sp.castes[b.c].size); P.larva.push(x, y, 0.02, i * 1.9 + 0.08 * Math.sin(s.time * 1.6 + i), k, k * (1 + 0.05 * Math.sin(s.time * 2.3 + i * 1.7)), 0, 1, 1, 1, 1, 0.07); });
      pupae.forEach((b, i) => { const r = nurs[(i + 1) % nurs.length], [x, y] = place(r, per - 1 - ((i / nurs.length) | 0) % per, per, 0.92), k = 1.7 * Math.sqrt(c.sp.castes[b.c].size); P.pupa.push(x, y, 0.02, i * 2.3, k, k, 0, 1, 1, 0.97, 0.9, 0.06); });
    }
    const pile = Math.min(150, Math.round(c.food * 0.6));
    const cols: V3[] = c.species === 'atta' ? [[0.93, 0.9, 0.78], [0.85, 0.86, 0.66]] : c.species === 'eciton' ? [[0.62, 0.7, 0.36], [0.5, 0.36, 0.24]] : [[0.88, 0.62, 0.3], [0.7, 0.32, 0.36], [0.72, 0.76, 0.42]];
    for (let i = 0; i < pile; i++) { const r = pantry[i % pantry.length], k = (i / pantry.length) | 0, [x, y] = place(r, k, 46, 0.8), t = cols[i % cols.length], q = 1.15 + ((i * 0.618) % 1) * 0.6; (i % 3 ? P.seed : P.crumb).push(x, y, 0.1 + Math.max(0, 0.45 - k * 0.012), i * 2.1, q, q, 0, 1, t[0], t[1], t[2], 0.03); }
    if (c.species === 'atta') beds.forEach((r, g) => {
      const f = clamp(c.fungus / 45 - g, 0, 1), n = Math.round(4 + f * 11);
      for (let i = 0; i < n; i++) { const [x, y] = place(r, i, 15, 0.78), k = (0.55 + f * 0.75) * (0.85 + ((i * 0.618) % 1) * 0.4) * r.open; P.fungus.push(x, y, -0.05, i * 1.3, k, k * 1.05, 0, 1, 1, 1, 1, 0.05); }
      const lv = Math.min(16, Math.round(c.leaves / 3));
      for (let i = 0; i < lv; i++) { const [x, y] = place(r, i, 16, 0.98); P.cut.push(x, y, 0.55, i * 2.2, 0.7, 0.28, 0, 1, 0.9, 1, 0.85, 0.02); }
    });
    for (const r of this.rooms) if (r.room === 'basurero' && r.open >= 1) for (let i = 0; i < 40; i++) { const [x, y] = place(r, i, 40, 0.85); P.crumb.push(x, y, 0.05 + Math.max(0, 0.4 - i * 0.012), i, 1.5, 1.1, 0, 1, 0.36, 0.28, 0.18, 0); }
    for (const l of this.leaves) P.dead[l.t > 0.5 ? 1 : 0].push(l.x, l.y, 0.25 + l.t * 0.2, l.h, l.s, l.s, 0, 1, 0.75 + l.t * 0.35, 1.75 + l.t * 0.5, 0.75, 0.05);
    // Paredes vivas del vivac.
    for (const [i, a] of this.mass.entries()) ant('eciton', a.big ? 1 : 0, a.x, a.y, a.z - 0.5, a.h + 0.06 * Math.sin(s.time * 0.9 + i), i, 0.04, 0, (i * 0.317) % 1, [0.42, 0.3, 0.2], a.big ? 1.5 : 1.25);
    if (c.species === 'eciton') for (const r of this.rooms) if (r.open >= 1 && r.room !== 'entrada') {
      const n = Math.round((r.rx + r.ry) * 6.5);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r.x, j = 1.02 + ((i * 0.618) % 1) * 0.24; ant('eciton', i % 13 === 0 ? 1 : 0, r.x + Math.cos(a) * r.rx * j, r.y + Math.sin(a) * r.ry * j, 0.35 + ((i * 0.37) % 1) * 0.35, a + 1.57 + Math.sin(i * 7.7) * 0.9 + 0.05 * Math.sin(s.time + i), i, 0.05, 0, (i * 0.317) % 1, T, i % 13 === 0 ? 1.3 : 1.05); }
    }

    if (c.alive) {
      const qs = { atta: 3.5, eciton: 3.3, solenopsis: 2.7, paraponera: 3, oecophylla: 3 }[c.species], b = Math.sin(s.time * 0.5) * 0.1;
      ant(c.species, -1, Q.x + 0.3, Q.y - 0.2, 0.02, (Q.x > NW / 2 ? 0.25 : 0.2) + b, s.time * 0.8, 0.06, c.invaders > 0 && c.queenHp < c.sp.queenHp * 0.98 ? 2 : 0, 0.4, T, qs);
    }
    for (const k of [...this.walkers.values(), ...this.house, ...this.carriers]) {
      const o = w.colonies[k.col], q = o.sp.castes[k.caste];
      ant(o.species, k.caste, k.x, k.y, 0.02, k.h, k.ph, k.mv, k.load ? 1 : k.act, ((k.id * 0.618) % 1) * 0.99 + (k.foe ? 5 : 0), TINTS[k.col], q.size * 1.05);
      if (k.load === 3) P.cut.push(k.x + Math.cos(k.h) * 0.4, k.y + Math.sin(k.h) * 0.4, 0.28, k.h, 1.25, 1.25, 0.3, 1, 1, 1, 0.95, 0.04);
      else if (k.load) P.crumb.push(k.x + Math.cos(k.h) * q.size * 0.55, k.y + Math.sin(k.h) * q.size * 0.55, 0.25, k.h, q.size, q.size, 0, 1, 0.8, 0.5, 0.35, 0.04);
    }
    for (let i = this.dead.length - 1; i >= 0; i--) {
      const d = this.dead[i]; d.t += dt;
      if (d.t > 9) { this.dead.splice(i, 1); continue; }
      const o = w.colonies[d.col]; ant(o.species, d.caste, d.x, d.y, 0.02, d.h, 0, 0, 4 + Math.min(0.995, d.t < 1.1 ? (d.t / 1.1) * 0.84 : 0.84 + Math.max(0, (d.t - 7) / 2) * 0.155), 0.3, TINTS[d.col].map((v) => v * 0.6) as V3, o.sp.castes[d.caste].size);
    }

    // Lámpara cálida fija: se ve el corte como en un formicario.
    const save = s.light;
    const D: V3 = [-0.46, -0.55, 0.7];
    s.light = { dir: D, sun: [1.5, 1.17, 0.8], sky: [0.27, 0.24, 0.2], gnd: [0.12, 0.08, 0.05], night: 0 };
    const list = { antMeshes: [...batches.values()], propMeshes: pm };
    for (const b of list.antMeshes) b.m.upload();
    for (const m of pm) m.upload();
    const S = s.q.shadow;
    let sh: Float32Array = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    if (S && s.shFbo) {
      sh = s.shadowMatrix(D, S, cam);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.shFbo); gl.viewport(0, 0, S, S); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      s.drawObjects(s.sProp, s.sAnt, list, sh);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, s.canvas.width, s.canvas.height); gl.clearColor(0.03, 0.03, 0.02, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    s.bindTex(0, S ? s.shTex! : s.dummySh); s.bindTex(4, this.sdf);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.tiles);
    const vp = cam.matrix(), tint: V3 = c.species === 'solenopsis' ? [1.15, 0.86, 0.68] : c.species === 'paraponera' ? [0.86, 0.84, 0.76] : c.species === 'eciton' ? [0.72, 0.6, 0.46] : [1, 1, 1];
    s.common(s.pNest, vp, sh, 0, S, cam.tilt).i('u_sdf', 4).i('u_tile', 1).f('u_size', NW, NH).f('u_px', z).f('u_kind', { atta: 0, solenopsis: 0, oecophylla: 1, eciton: 2, paraponera: 3 }[c.species]).f('u_soil', ...tint);
    gl.bindVertexArray(this.ground.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
    s.common(s.pProp, vp, sh, 0, S, cam.tilt).f('u_wind', 0.5);
    s.common(s.pAnt, vp, sh, 0, S, cam.tilt).f('u_near', clamp((z - 30) / 30, 0, 1));
    s.drawObjects(s.pProp, s.pAnt, list, vp);
    gl.bindVertexArray(null);
    s.light = save;
  }
}
