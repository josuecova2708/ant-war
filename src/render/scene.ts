import { ATTRS, ANT_FS, ANT_VS, DEPTH_FS, FOG_FS, FOG_VS, GROUND_FS, GROUND_VS, NEST_FS, PART_FS, PART_VS, PROP_FS, PROP_VS, RAIN_FS, RAIN_VS, WATER_FS, WATER_VS } from './shaders.ts';
import { Mesh, Program, VSTRIDE, hex, mix3 } from './gl.ts';
import type { GL, V3 } from './gl.ts';
import { MORPHS, antModel, preyMesh } from './antmesh.ts';
import type { AntModel } from './antmesh.ts';
import { buildProps } from './props.ts';
import type { PropMeshes } from './props.ts';
import { groundTiles } from './textures.ts';
import { PREY, ST } from '../sim/world.ts';
import type { GameEvent, World } from '../sim/world.ts';
import { SPECIES } from '../sim/species.ts';
import type { SpeciesId } from '../sim/species.ts';
import { heightAt } from '../sim/map.ts';
import { fogSide, known, visible as inSight } from '../sim/lore.ts';
import { Rng, clamp, fbm, lerp, smooth, valueNoise, wrapAngle } from '../sim/math.ts';

export const COLONY_COLORS = ['#f0a93b', '#e0506e', '#59a7e8', '#b98be8'];
export const TINTS: V3[] = COLONY_COLORS.map(hex);
const TILT = 0.6;

export class Camera {
  x = 72; y = 72; zoom = 16;
  tx = 72; ty = 72; tz = 16;
  tilt = TILT;
  w = 1; h = 1;
  min = 5; max = 150;
  bounds = [0, 0, 144, 144];
  update(dt: number): void {
    this.tz = clamp(this.tz, this.min, this.max);
    const [x0, y0, x1, y1] = this.bounds, hw = this.w / 2 / this.tz, hh = this.h / 2 / this.tz / Math.cos(this.tilt), pad = 3;
    this.tx = x1 - x0 + pad * 2 < hw * 2 ? (x0 + x1) / 2 : clamp(this.tx, x0 - pad + hw, x1 + pad - hw);
    this.ty = y1 - y0 + pad * 2 < hh * 2 ? (y0 + y1) / 2 : clamp(this.ty, y0 - pad + hh, y1 + pad - hh);
    const k = 1 - Math.exp(-dt * 11);
    this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.zoom *= Math.pow(this.tz / this.zoom, k);
  }
  jump(): void { this.x = this.tx; this.y = this.ty; this.zoom = this.tz; }
  /** Zoom manteniendo fijo el punto bajo el cursor (coordenadas CSS). */
  zoomAt(f: number, sx: number, sy: number): void {
    const z = clamp(this.tz * f, this.min, this.max), c = Math.cos(this.tilt);
    this.tx += (sx - this.w / 2) * (1 / this.tz - 1 / z);
    this.ty += ((sy - this.h / 2) / c) * (1 / this.tz - 1 / z);
    this.tz = z;
  }
  matrix(): Float32Array { return viewMatrix(this.x, this.y, this.zoom, this.w, this.h, this.tilt); }
  toScreen(x: number, y: number, z: number): [number, number] {
    return [(x - this.x) * this.zoom + this.w / 2, ((y - this.y) * Math.cos(this.tilt) - z * Math.sin(this.tilt)) * this.zoom + this.h / 2];
  }
  toWorld(sx: number, sy: number, height: (x: number, y: number) => number): [number, number] {
    const x = (sx - this.w / 2) / this.zoom + this.x, v = (sy - this.h / 2) / this.zoom;
    let y = this.y + v / Math.cos(this.tilt);
    for (let k = 0; k < 6; k++) y = this.y + (v + height(x, y) * Math.sin(this.tilt)) / Math.cos(this.tilt);
    return [x, y];
  }
}

export function viewMatrix(cx: number, cy: number, zoom: number, w: number, h: number, tilt: number): Float32Array {
  const sx = (2 * zoom) / w, sy = (2 * zoom) / h, c = Math.cos(tilt), s = Math.sin(tilt), d = 1 / 260;
  return new Float32Array([sx, 0, 0, 0, 0, -c * sy, -s * d, 0, 0, s * sy, -c * d, 0, -cx * sx, cy * c * sy, cy * s * d, 1]);
}

export interface Light { dir: V3; sun: V3; sky: V3; gnd: V3; night: number }
export function skyAt(h: number, rain: number): Light {
  const day = smooth(0.21, 0.31, h) * (1 - smooth(0.7, 0.8, h));
  const noon = clamp(1 - Math.abs(h - 0.5) / 0.23, 0, 1);
  let sun: V3 = mix3([2.35, 1.22, 0.5], [1.62, 1.48, 1.2], Math.pow(noon, 0.7)), sky: V3 = mix3([0.3, 0.31, 0.46], [0.36, 0.44, 0.45], noon), gnd: V3 = [0.2, 0.15, 0.1];
  sun = mix3([0.42, 0.62, 0.98], sun, day); sky = mix3([0.12, 0.2, 0.36], sky, day); gnd = mix3([0.05, 0.08, 0.12], gnd, day);
  sun = mix3(sun, [sun[0] * 0.42, sun[1] * 0.5, sun[2] * 0.62], rain * 0.85); sky = mix3(sky, mix3(sky, [0.27, 0.34, 0.38], 0.6 * day), rain);
  const a = lerp(-2.7, -0.45, clamp((h - 0.22) / 0.56, 0, 1)), el = lerp(0.52, 1.12, Math.sin(clamp((h - 0.22) / 0.56, 0, 1) * Math.PI));
  const da: V3 = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)], na: V3 = [0.42, -0.48, 0.77];
  const d = mix3(na, da, smooth(0.4, 0.6, day)), l = Math.hypot(...d);
  return { dir: [d[0] / l, d[1] / l, d[2] / l], sun, sky, gnd, night: 1 - day };
}

/** Mancha orgánica 0..1: ruido girado y deformado, sin los bordes rectos del ruido de valor. */
function patch(x: number, y: number, f: number, seed: number): number {
  const u = x * 0.8 - y * 0.6 + 200, v = x * 0.6 + y * 0.8 + 200;
  const a = (valueNoise(u * 0.09, v * 0.09, seed + 21) - 0.5) * 15 + (valueNoise(u * 0.31, v * 0.31, seed + 22) - 0.5) * 5, b = (valueNoise(u * 0.09, v * 0.09, seed + 23) - 0.5) * 15 + (valueNoise(u * 0.31, v * 0.31, seed + 24) - 0.5) * 5;
  return fbm((u + a) * f, (v + b) * f, seed, 3);
}

interface Corpse { x: number; y: number; h: number; col: number; caste: number; t: number; seed: number }
interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; s: number; ds: number; k: number; r: number; vr: number; a: number; life: number; t: number; c: V3; add: boolean }
interface Decor { m: Mesh; x: number; y: number; z: number; r: number; sx: number; sz: number; sway: number; tint: V3; min: number }

export interface Quality { scale: number; shadow: number; decor: number; tile: number }
export const QUALITY: Record<'alta' | 'media' | 'baja', Quality> = {
  alta: { scale: 2, shadow: 2048, decor: 1, tile: 1024 },
  media: { scale: 1.5, shadow: 1024, decor: 0.6, tile: 1024 },
  baja: { scale: 1, shadow: 0, decor: 0.3, tile: 512 },
};

export interface ViewOpts { colony: number; watch?: boolean; pheromones: number; fog?: boolean; brush: { x: number; y: number; r: number; c: V3 } | null }
export interface FrameStats { ants: number; tris: number; calls: number }

const id4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class Scene {
  gl: GL;
  canvas: HTMLCanvasElement;
  q: Quality;
  cam = new Camera();
  time = 0;
  stats: FrameStats = { ants: 0, tris: 0, calls: 0 };
  /** Escala dinámica de resolución, la ajusta el bucle principal según el tiempo por cuadro. */
  dyn = 1;
  props: PropMeshes;
  models = new Map<string, AntModel>();
  pAnt: Program; pProp: Program; pPart: Program; pNest: Program;
  private pGround: Program; private pWater: Program; private pRain: Program; private pFog: Program; sAnt: Program; sProp: Program;
  private prey: Record<string, { mesh: Mesh; pivots: Float32Array }> = {};
  tiles: WebGLTexture; private slope: WebGLTexture;
  private ground: { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] } | null = null;
  /** Tramos del índice del suelo: [inicio, cantidad, x0, y0, x1, y1] por losa, primero los detallados y luego los ligeros. */
  private slabs: [number, number, number, number, number, number][][] = [[], []];
  private heightTex: WebGLTexture; private phTex: WebGLTexture; private fogTex: WebGLTexture; private fogA = new Float32Array(0); private fogB = new Uint8Array(0); private phData = new Uint8Array(0);
  shTex: WebGLTexture | null = null; shFbo: WebGLFramebuffer | null = null;
  dummySh: WebGLTexture;
  private emptyVao: WebGLVertexArrayObject; private quadVao: WebGLVertexArrayObject;
  /** Adornos repartidos en casillas de 12 unidades: solo se miran las que caen en pantalla. */
  private decor = new Map<number, Decor[]>();
  private world: World | null = null;
  private corpses: Corpse[] = [];
  private parts: Particle[] = [];
  private phase = new Float32Array(4096);
  private rh = new Float32Array(4096);
  private mv = new Float32Array(4096);
  private lastGen = new Uint32Array(4096);
  private preyPh = new Map<number, number>();
  private frame = 0;
  flash = 0;
  light: Light = skyAt(0.45, 0);

  constructor(canvas: HTMLCanvasElement, q: Quality) {
    this.canvas = canvas; this.q = q;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.pAnt = new Program(gl, ANT_VS, ANT_FS, ATTRS); this.sAnt = new Program(gl, ANT_VS, DEPTH_FS, ATTRS);
    this.pProp = new Program(gl, PROP_VS, PROP_FS, ATTRS); this.sProp = new Program(gl, PROP_VS, DEPTH_FS, ATTRS);
    this.pGround = new Program(gl, GROUND_VS, GROUND_FS, ATTRS); this.pWater = new Program(gl, WATER_VS, WATER_FS, ['a_pos']);
    this.pPart = new Program(gl, PART_VS, PART_FS, ATTRS); this.pRain = new Program(gl, RAIN_VS, RAIN_FS, []); this.pFog = new Program(gl, FOG_VS, FOG_FS, ['a_pos']);
    this.pNest = new Program(gl, GROUND_VS, NEST_FS, ATTRS);
    this.props = buildProps(gl);
    for (const k of Object.keys(PREY)) this.prey[k] = preyMesh(gl, k);
    const gt = groundTiles(gl, q.tile); this.tiles = gt.color; this.slope = gt.slope;
    this.heightTex = gl.createTexture()!; this.phTex = gl.createTexture()!; this.fogTex = gl.createTexture()!;
    this.dummySh = this.depthTex(1);
    this.emptyVao = gl.createVertexArray()!;
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.12, -0.12, 0, 1.12, -0.12, 0, -0.12, 1.12, 0, 1.12, 1.12, 0]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.setShadow(q.shadow);
  }

  private depthTex(s: number): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, s, s);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  private setShadow(s: number): void {
    const gl = this.gl;
    if (this.shTex) { gl.deleteTexture(this.shTex); gl.deleteFramebuffer(this.shFbo); this.shTex = null; }
    if (!s) return;
    this.shTex = this.depthTex(s);
    this.shFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  setQuality(q: Quality): void {
    if (q.shadow !== this.q.shadow) this.setShadow(q.shadow);
    const redo = q.decor !== this.q.decor;
    this.q = q;
    if (redo && this.world) this.scatter(this.world);
  }
  private quick: Partial<Record<SpeciesId, AntModel[]>> = {};
  model(sp: SpeciesId, caste: number): AntModel {
    const row = this.quick[sp] ??= [], hit = row[caste + 1];
    if (hit) return hit;
    const k = `${sp}${caste}`;
    let m = this.models.get(k);
    if (!m) { m = antModel(this.gl, caste < 0 ? MORPHS[sp].queen : MORPHS[sp].castes[caste]); this.models.set(k, m); }
    row[caste + 1] = m;
    return m;
  }

  resize(): void {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, this.q.scale) * this.dyn;
    const w = c.clientWidth || 1, h = c.clientHeight || 1, W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.cam.w = w; this.cam.h = h;
  }

  // ---------- Mundo ----------
  setWorld(w: World): void {
    this.world = w;
    const gl = this.gl, m = w.map, n = m.n;
    this.cam.bounds = [0, 0, n, n];
    this.corpses = []; this.parts = []; this.preyPh.clear(); this.lastGen.fill(0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, n, n, 0, gl.RED, gl.FLOAT, m.height);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.phData = new Uint8Array(n * n * 4);
    gl.bindTexture(gl.TEXTURE_2D, this.phTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.phData);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fs = fogSide(n);
    this.fogA = new Float32Array(fs * fs).fill(1); this.fogB = new Uint8Array(fs * fs).fill(255);
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, fs, fs, 0, gl.RED, gl.UNSIGNED_BYTE, this.fogB); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    // Malla de terreno con margen exterior.
    const pad = 54, N = n + pad * 2, v = new Float32Array((N + 1) * (N + 1) * VSTRIDE);
    const H = (x: number, y: number): number => { const e = Math.max(0, -x, -y, x - n, y - n); return heightAt(m, x, y) + e * 0.1; };
    let q = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = i - pad, y = j - pad, h = H(x, y), nx = H(x - 1, y) - H(x + 1, y), ny = H(x, y - 1) - H(x, y + 1), l = Math.hypot(nx, ny, 2);
      let near = 0;
      for (const p of m.nests) near = Math.max(near, 1 - smooth(1.5, 9, Math.hypot(p.x - x, p.y - y)));
      const mossy = patch(x, y, 0.055, m.seed + 5);
      const shore = 1 - smooth(m.baseWater + 0.1, m.baseWater + 0.75, h);
      const dry = m.biome === 'claro' ? 0.62 : m.biome === 'ribera' ? 0.2 : 0;
      const mo = clamp((mossy - 0.44) * 4.2 * (m.biome === 'claro' ? 0.55 : 1), 0, 1) * (1 - near) * (1 - shore);
      const sa = clamp(Math.max(shore * 0.95, near * 0.6, dry * smooth(0.3, 0.6, patch(x, y, 0.05, m.seed + 9))), 0, 1);
      v.set([x, y, h, nx / l, ny / l, 2 / l, mo, sa, clamp((heightAt(m, x - 2, y) + heightAt(m, x + 2, y) + heightAt(m, x, y - 2) + heightAt(m, x, y + 2)) / 4 - h, 0, 1), valueNoise(x * 0.21 + 60, y * 0.21 + 60, 31) * 0.6 + valueNoise(x * 0.63 + 90, y * 0.63 + 90, 32) * 0.4, 0, 0], q);
      q += VSTRIDE;
    }
    // Losas de 28 celdas: solo se dibujan las visibles, y de lejos el margen exterior va con celdas grandes.
    const S = 28, idx = new Uint32Array(N * N * 6 * 2);
    let o = 0;
    this.slabs = [false, true].map((far) => {
      const out: [number, number, number, number, number, number][] = [];
      for (let J = 0; J < N; J += S) for (let I = 0; I < N; I += S) {
        const from = o, rim = I + S <= pad || J + S <= pad || I >= pad + n || J >= pad + n, st = far && rim ? 4 : 1;
        for (let j = J; j < J + S; j += st) for (let i = I; i < I + S; i += st) { const a = j * (N + 1) + i, d = a + (N + 1) * st; idx[o++] = a; idx[o++] = a + st; idx[o++] = d; idx[o++] = a + st; idx[o++] = d + st; idx[o++] = d; }
        out.push([from, o - from, I - pad, J - pad, I - pad + S, J - pad + S]);
      }
      return out;
    });
    if (this.ground) { gl.deleteVertexArray(this.ground.vao); for (const b of this.ground.bufs) gl.deleteBuffer(b); }
    this.ground = this.staticMesh(v, idx);
    this.scatter(w);
  }
  staticMesh(v: Float32Array, idx: Uint32Array): { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] } {
    const gl = this.gl, vao = gl.createVertexArray()!, vb = gl.createBuffer()!, eb = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    [[3, 0], [3, 3], [4, 6], [2, 10]].forEach(([s, f], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, VSTRIDE * 4, f * 4); });
    gl.bindVertexArray(null);
    return { vao, n: idx.length, bufs: [vb, eb] };
  }

  /** Adorno puramente visual, sembrado con la misma semilla del mapa. */
  private scatter(w: World): void {
    const m = w.map, rng = new Rng(m.seed + 4242), P = this.props, d: Decor[] = [], n = m.n, k = this.q.decor;
    const dry = m.biome === 'claro';
    const put = (mesh: Mesh, count: number, s0: number, s1: number, sway: number, ok: (x: number, y: number, h: number, mo: number) => boolean, min: number, tint: (() => V3) | undefined = undefined, over = 9): void => {
      tint ??= () => { const t = rng.range(0.82, 1.18); return [t * rng.range(0.94, 1.08), t, t * 0.95]; };
      for (let i = 0; i < count * k; i++) {
        const x = rng.range(-over, n + over), y = rng.range(-over, n + over), h = heightAt(m, x, y) + Math.max(0, -x, -y, x - n, y - n) * 0.1;
        const mo = patch(x, y, 0.055, m.seed + 5), a = rng.range(0, 6.28), s = rng.range(s0, s1), tn = tint();
        if (!ok(x, y, h, mo)) continue;
        if (m.nests.some((p, q) => q < w.colonies.length && Math.hypot(p.x - x, p.y - y) < 7) || m.props.some((p) => Math.hypot(p.x - x, p.y - y) < (p.kind === 'tronco' ? 1.2 : p.r * 0.95))) continue;
        d.push({ m: mesh, x, y, z: h - 0.03, r: a, sx: s, sz: s * rng.range(0.85, 1.15), sway, tint: tn, min });
      }
    };
    const land = m.baseWater + 0.35, edge = (x: number, y: number): number => Math.min(x, y, n - x, n - y);
    const straw: V3 = [1.35, 1.12, 0.75];
    const g = (): V3 => { const t = rng.range(0.8, 1.2); return dry && rng.chance(0.65) ? [straw[0] * t, straw[1] * t, straw[2] * t] : [t, t, t * 0.95]; };
    put(P.grass[0], dry ? 1500 : 1100, 0.7, 1.5, 1, (_x, _y, h, mo) => h > land && mo > 0.46, 7, g);
    put(P.grass[1], dry ? 1300 : 900, 0.6, 1.4, 1, (_x, _y, h, mo) => h > land && mo > 0.4 && mo < 0.62, 7, g);
    put(P.grass[1], 500, 0.9, 1.7, 1, (_x, _y, h) => h > m.baseWater + 0.05 && h < m.baseWater + 0.7, 6);
    put(P.herb, 760, 0.6, 1.35, 1, (_x, _y, h, mo) => h > land && mo > 0.36, 7);
    put(P.fern, dry ? 40 : 170, 0.8, 1.8, 1, (x, y, h, mo) => h > land + 0.4 && mo > 0.45 && (edge(x, y) < 22 || rng.chance(0.4)), 0);
    put(P.fern, 620, 1.7, 3.8, 1, (x, y) => edge(x, y) < 2, 0, () => { const t = rng.range(0.4, 0.75); return [t * 0.9, t, t]; }, 32);
    put(P.herb, 420, 2, 4, 1, (x, y) => edge(x, y) < 1, 0, () => { const t = rng.range(0.35, 0.7); return [t, t, t]; }, 32);
    for (const q of P.dead) put(q, dry ? 170 : 330, 0.6, 1.5, 0.12, (_x, _y, h, mo) => h > land && mo < 0.62, 9);
    put(P.mush, dry ? 20 : 120, 0.6, 1.4, 0, (_x, _y, h, mo) => h > land + 0.3 && mo > 0.42 && mo < 0.6, 6);
    put(P.pebble, 900, 0.5, 2.2, 0, (_x, _y, h, mo) => h > m.baseWater - 0.5 && (h < m.baseWater + 0.7 || mo < 0.42 || dry), 11, () => { const t = rng.range(0.7, 1.15); return [t, t * 0.97, t * 0.92]; });
    put(P.twig, 170, 0.7, 1.9, 0, (_x, _y, h, mo) => h > land && mo < 0.55, 7);
    this.decor.clear();
    for (const q of d) { const k = Math.floor((q.x + 60) / 12) * 64 + Math.floor((q.y + 60) / 12), l = this.decor.get(k); if (l) l.push(q); else this.decor.set(k, [q]); }
  }

  // ---------- Efectos ----------
  spark(o: Partial<Particle> & { x: number; y: number; z: number; c: V3 }): void {
    if (this.parts.length > 900) return;
    this.parts.push({ vx: 0, vy: 0, vz: 0, g: 0, s: 0.1, ds: 0, k: 0, r: 0, vr: 0, a: 1, life: 1, t: 0, add: false, ...o });
  }
  consume(events: GameEvent[]): void {
    const w = this.world; if (!w) return;
    const R = Math.random;
    for (const e of events) {
      const z = heightAt(w.map, e.x, e.y);
      if (e.k === 'thunder') { this.flash = 1; continue; }
      if (e.k === 'death') { this.corpses.push({ x: e.x, y: e.y, h: e.h, col: e.col, caste: e.caste, t: 0, seed: R() }); if (this.corpses.length > 260) this.corpses.shift(); }
      if (e.k === 'preydeath') for (let i = 0; i < 16; i++) this.spark({ x: e.x, y: e.y, z: z + 0.4, vx: (R() - 0.5) * 5, vy: (R() - 0.5) * 5, vz: 1 + R() * 3, g: 9, s: 0.09 + R() * 0.09, k: 1, c: [0.72, 0.8, 0.4], life: 0.7 });
      const far = this.cam.zoom < 11 && R() < 0.6;
      if (far || !this.visible(e.x, e.y, 4)) continue;
      if (e.k === 'bite') for (let i = 0; i < 3; i++) this.spark({ x: e.x, y: e.y, z: z + 0.25, vx: (R() - 0.5) * 4, vy: (R() - 0.5) * 4, vz: 1 + R() * 2, g: 9, s: 0.035 + R() * 0.04, k: 1, c: [0.95, 0.8, 0.45], life: 0.35 });
      if (e.k === 'sting') for (let i = 0; i < 6; i++) this.spark({ x: e.x, y: e.y, z: z + 0.35, vx: (R() - 0.5) * 3, vy: (R() - 0.5) * 3, vz: 0.6 + R() * 2, g: 2, s: 0.07, ds: 0.1, c: [0.75, 0.55, 1], life: 0.6, a: 0.8, add: true });
      if (e.k === 'leaf') for (let i = 0; i < 2; i++) this.spark({ x: e.x, y: e.y, z: z + 0.8, vx: (R() - 0.5) * 1.4, vy: (R() - 0.5) * 1.4, vz: 0.3, g: 1.5, s: 0.09, k: 3, r: R() * 6, vr: 3, c: [0.62, 0.8, 0.3], life: 1.1 });
      if (e.k === 'store') this.spark({ x: e.x + (R() - 0.5), y: e.y + (R() - 0.5), z: z + 0.6, vz: 0.9, s: 0.07, ds: 0.03, c: [1, 0.78, 0.35], life: 0.9, a: 0.7, add: true });
      if (e.k === 'nest' || e.k === 'queen' || e.k === 'ability' || e.k === 'adapt' || e.k === 'heir' || e.k === 'take') { const c = TINTS[e.col]; for (let i = 0; i < 26; i++) { const a = R() * 6.28, s = 2 + R() * 3; this.spark({ x: e.x, y: e.y, z: z + 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: R() * 2.5, g: 3, s: 0.12, c, life: 1.1, add: true }); } this.spark({ x: e.x, y: e.y, z: z + 0.2, s: 0.5, ds: 6, k: 2, c, life: 1, add: true }); }
      if (e.k === 'raft') for (let i = 0; i < 10; i++) this.spark({ x: e.x, y: e.y, z: z + 0.1, vx: (R() - 0.5) * 3, vy: (R() - 0.5) * 3, vz: 1.5 * R(), g: 6, s: 0.08, k: 1, c: [0.75, 0.9, 0.9], life: 0.7 });
    }
  }
  private visible(x: number, y: number, r: number): boolean {
    const c = this.cam, hw = c.w / 2 / c.zoom + r, hh = c.h / 2 / c.zoom / Math.cos(c.tilt) + r;
    return Math.abs(x - c.x) < hw && y - c.y < hh + 5 && c.y - y < hh;
  }

  private ambient(w: World, dt: number): void {
    const c = this.cam, R = Math.random, hw = c.w / 2 / c.zoom, hh = c.h / 2 / c.zoom;
    const rate = c.zoom > 9 ? 1 : 0.4;
    if (w.rain < 0.3 && R() < dt * 9 * rate) {
      const x = c.x + (R() - 0.5) * hw * 2, y = c.y + (R() - 0.5) * hh * 2.4, z = 1 + heightAt(w.map, x, y) + R() * 2.5;
      if (this.light.night > 0.5) this.spark({ x, y, z, vx: (R() - 0.5) * 0.8, vy: (R() - 0.5) * 0.8, vz: 0.1, s: 0.3, c: [0.75, 1, 0.35], life: 3 + R() * 2, a: 0.95, add: true });
      else this.spark({ x, y, z, vx: 0.25 + R() * 0.3, vy: 0.1, vz: 0.12, s: 0.035 + R() * 0.03, c: [1, 0.92, 0.65], life: 4 + R() * 3, a: 0.6, add: true });
    }
    // Ponzoña activa: gotas violetas en la punta del aguijón.
    for (const o of w.colonies) if (o.venom > 0) for (let i = 0; i < w.hi; i++) if (w.alive[i] && w.col[i] === o.id && w.st[i] !== 0 && w.st[i] !== 7 && R() < dt * 7 && this.visible(w.x[i], w.y[i], 2)) {
      const b = o.sp.castes[w.caste[i]].size * 0.52;
      this.spark({ x: w.x[i] - Math.cos(w.h[i]) * b, y: w.y[i] - Math.sin(w.h[i]) * b, z: heightAt(w.map, w.x[i], w.y[i]) + 0.55, vx: (R() - 0.5) * 0.5, vy: (R() - 0.5) * 0.5, vz: 0.5, s: 0.13, ds: -0.05, c: [0.72, 0.45, 1], life: 0.7, a: 0.9, add: true });
    }
    if (w.rain > 0.2 && c.zoom > 8) for (let i = 0; i < w.rain * 130 * dt * rate; i++) {
      const x = c.x + (R() - 0.5) * hw * 2, y = c.y + (R() - 0.5) * hh * 2.4, z = Math.max(heightAt(w.map, x, y), w.water);
      this.spark({ x, y, z: z + 0.05, s: 0.05, ds: 0.9, k: 2, c: [0.75, 0.86, 0.92], life: 0.3, a: 0.5 });
    }
  }

  // ---------- Cuadro ----------
  render(w: World, alpha: number, dt: number, o: ViewOpts): void {
    const gl = this.gl, cam = this.cam;
    this.frame++; this.time += dt;
    this.resize();
    cam.update(dt);
    this.light = skyAt(w.hour, w.rain);
    const L = this.light;
    this.flash = Math.max(0, this.flash - dt * 2.4);
    const fl = this.flash * this.flash * 1.6;
    if (fl > 0) { L.sun = [L.sun[0] + fl, L.sun[1] + fl, L.sun[2] + fl * 1.15]; }
    this.ambient(w, dt);
    const kin = w.colonies.filter((c) => c.species === w.colonies[o.colony].species).length > 1;
    this.rivalTint = (col): number => (col === o.colony && !o.watch ? 0 : kin ? 5 : 2);
    this.focus = o.colony; this.hideFlags = !!o.watch;
    const veil = !w.open && !o.watch && !!o.fog, seer = w.colonies[o.colony];
    this.sees = veil ? (x, y) => inSight(w, seer, x, y) : () => true; this.knows = veil ? (x, y) => known(w, seer, x, y) : () => true;
    const lists = this.collect(w, alpha, dt);
    for (const m of lists.antMeshes) m.m.upload();
    for (const m of lists.propMeshes) m.upload();

    // Sombras.
    const SH = this.q.shadow;
    let shMat: Float32Array = id4;
    // De lejos la sombra de una hormiga o de una brizna mide menos de un píxel: no se dibuja.
    if (SH && this.shFbo) {
      shMat = this.shadowMatrix(L.dir, SH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFbo);
      gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      const P = this.props, small = new Set<Mesh>([...P.grass, ...P.grassLo, ...P.dead, P.herbLo, P.herb, P.pebble, P.twig, P.mushLo, P.drop, P.seed, P.crumb]);
      this.drawObjects(this.sProp, this.sAnt, cam.zoom < 12 ? { antMeshes: [], propMeshes: lists.propMeshes.filter((q) => !small.has(q)) } : lists, shMat);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.064, 0.084, 0.064, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const vp = cam.matrix();
    this.bindTex(0, SH ? this.shTex! : this.dummySh);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tiles);
    this.bindTex(2, this.heightTex); this.bindTex(3, this.phTex);
    if (o.pheromones > 0 && this.frame % 4 === 1) this.updatePh(w, o.colony);

    const px = cam.zoom * (this.canvas.width / cam.w);
    this.stats.calls = 0; this.stats.tris = 0;
    // Primero los objetos: el suelo es lo más caro por píxel y así no se calcula donde queda tapado.
    this.common(this.pProp, vp, shMat, w.rain, SH).f('u_wind', 1 + w.rain * 1.6);
    this.common(this.pAnt, vp, shMat, w.rain, SH).f('u_near', smooth(34, 75, cam.zoom));
    this.drawObjects(this.pProp, this.pAnt, lists, vp);

    // Terreno.
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.slope);
    const G = this.common(this.pGround, vp, shMat, w.rain, SH);
    const b = o.brush;
    G.i('u_tile', 1).i('u_slope', 4).i('u_ph', 3).f('u_n', w.map.n).f('u_water', w.water).f('u_phOn', o.pheromones).f('u_px', px)
      .f('u_brush', b?.x ?? 0, b?.y ?? 0, b?.r ?? 0, b ? 1 : 0).f('u_brushCol', ...(b?.c ?? [0, 0, 0]) as V3)
      .f('u_soil', ...(w.map.biome === 'claro' ? [1.16, 1.02, 0.84] : w.map.biome === 'ribera' ? [0.98, 1, 0.95] : [1, 0.98, 0.94]) as V3);
    gl.bindVertexArray(this.ground!.vao);
    const hw = cam.w / 2 / cam.zoom + 1, hh = cam.h / 2 / cam.zoom / Math.cos(cam.tilt) + 1;
    let from = 0, count = 0;
    const flush = (): void => { if (count) { gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4); this.stats.calls++; this.stats.tris += count / 3; } count = 0; };
    for (const [a, k, x0, y0, x1, y1] of this.slabs[cam.zoom < 12 ? 1 : 0]) {
      // El relieve desplaza la imagen unas unidades hacia arriba: margen extra por abajo.
      if (x1 < cam.x - hw || x0 > cam.x + hw || y1 < cam.y - hh - 3 || y0 > cam.y + hh + 6) continue;
      if (count && from + count !== a) flush();
      if (!count) from = a;
      count += k;
    }
    flush();

    // Agua.
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    this.common(this.pWater, vp, shMat, w.rain, SH).i('u_height', 2).f('u_n', w.map.n).f('u_water', w.water).f('u_px', px);
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.stats.calls++;
    this.drawParticles(vp, dt);
    if (veil) this.drawFog(w, o.colony, vp, dt, o.brush);
    if (w.rain > 0.02) {
      const hh = cam.h / cam.zoom / Math.cos(cam.tilt);
      gl.disable(gl.DEPTH_TEST);
      this.pRain.use().m('u_vp', vp).f('u_area', cam.x, cam.y + hh * 0.2, (cam.w / cam.zoom) * 1.15, hh * 1.7).f('u_time', this.time).f('u_px', px).f('u_k', w.rain * 0.42).f('u_col', 0.72 + fl, 0.82 + fl, 0.88 + fl);
      gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 6 * Math.round(420 * w.rain));
      this.stats.calls++;
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  bindTex(u: number, t: WebGLTexture): void { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); }
  common(p: Program, vp: Float32Array, sh: Float32Array, rain: number, shadow: number, tilt = this.cam.tilt, L = this.light): Program {
    return p.use().m('u_vp', vp).f('u_time', this.time).f('u_rain', rain).f('u_sunDir', ...L.dir).f('u_sunCol', ...L.sun).f('u_sky', ...L.sky).f('u_gnd', ...L.gnd)
      .f('u_viewDir', 0, Math.sin(tilt), Math.cos(tilt)).m('u_shMat', sh).i('u_shadow', 0).f('u_shK', shadow ? 0.92 : 0).f('u_night', L.night);
  }
  shadowMatrix(L: V3, S: number, c = this.cam): Float32Array {
    const ex = c.w / 2 / c.zoom + 3, ey = c.h / 2 / c.zoom / Math.cos(c.tilt) + 4, r = Math.hypot(ex, ey);
    const up: V3 = [0, 1, 0];
    let X: V3 = [up[1] * L[2] - up[2] * L[1], up[2] * L[0] - up[0] * L[2], up[0] * L[1] - up[1] * L[0]];
    const xl = Math.hypot(...X); X = [X[0] / xl, X[1] / xl, X[2] / xl];
    const Y: V3 = [L[1] * X[2] - L[2] * X[1], L[2] * X[0] - L[0] * X[2], L[0] * X[1] - L[1] * X[0]];
    const p: V3 = [c.x, c.y + 1, 2.5], t = (2 * r) / S;
    const ox = Math.round((p[0] * X[0] + p[1] * X[1] + p[2] * X[2]) / t) * t, oy = Math.round((p[0] * Y[0] + p[1] * Y[1] + p[2] * Y[2]) / t) * t, oz = p[0] * L[0] + p[1] * L[1] + p[2] * L[2];
    const s = 1 / r, d = 1 / (r + 16);
    return new Float32Array([X[0] * s, Y[0] * s, -L[0] * d, 0, X[1] * s, Y[1] * s, -L[1] * d, 0, X[2] * s, Y[2] * s, -L[2] * d, 0, -ox * s, -oy * s, oz * d, 1]);
  }
  private updatePh(w: World, ci: number): void {
    const c = w.colonies[ci], a = this.phData, [f, t, d] = c.ph, gl = this.gl;
    for (let i = 0, j = 0; i < f.length; i++, j += 4) {
      a[j] = f[i] > 0.15 ? Math.min(255, Math.sqrt(f[i]) * 42) : 0; a[j + 1] = t[i] > 0.15 ? Math.min(255, Math.sqrt(t[i]) * 42) : 0; a[j + 2] = d[i] > 0.15 ? Math.min(255, Math.sqrt(d[i]) * 40) : 0;
    }
    this.bindTex(3, this.phTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w.map.n, w.map.n, gl.RGBA, gl.UNSIGNED_BYTE, a);
  }

  /** Lo desconocido queda en penumbra y lo que ya no se ve, algo apagado. El cambio es gradual. */
  private drawFog(w: World, ci: number, vp: Float32Array, dt: number, b: ViewOpts['brush']): void {
    const gl = this.gl, c = w.colonies[ci], n = fogSide(w.map.n), A = this.fogA, now = w.time + 1, k = this.simDt === 0 && this.frame > 4 ? 0.02 : Math.min(1, dt * 2.6);
    if (this.frame % 2 === 0) {
      for (let i = 0; i < A.length; i++) { const t = c.fog[i], g = t === 0 ? 1 : now - t < 2.5 ? 0 : 0.3; A[i] += (g - A[i]) * Math.min(1, k * 2); this.fogB[i] = A[i] * 255; }
      this.bindTex(4, this.fogTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.UNSIGNED_BYTE, this.fogB); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    } else this.bindTex(4, this.fogTex);
    gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.common(this.pFog, vp, id4, w.rain, 0).i('u_fog', 4).f('u_n', w.map.n).f('u_brush', b?.x ?? 0, b?.y ?? 0, b?.r ?? 0, b ? 1 : 0).f('u_brushCol', ...(b?.c ?? [0, 0, 0]) as V3);
    gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
    this.stats.calls++;
  }
  /** ¿Lo ve la colonia que se juega? Al observar y sin niebla, siempre. */
  private sees: (x: number, y: number) => boolean = () => true;
  private knows: (x: number, y: number) => boolean = () => true;

  drawObjects(pp: Program, pa: Program, l: { antMeshes: AntBatch[]; propMeshes: Mesh[] }, vp: Float32Array): void {
    pp.use().m('u_vp', vp).f('u_time', this.time);
    if (pp === this.sProp) pp.f('u_wind', 1);
    for (const m of l.propMeshes) if (m.n) { m.draw(); this.stats.calls++; this.stats.tris += (m.count / 3) * m.n; }
    pa.use().m('u_vp', vp).f('u_time', this.time);
    for (const b of l.antMeshes) if (b.m.n) {
      pa.v3('u_piv[0]', b.piv).f('u_wave', b.wave ? 1 : 0).f('u_sting', b.sting ? 1 : 0);
      b.m.draw(); this.stats.calls++; this.stats.tris += (b.m.count / 3) * b.m.n;
    }
  }

  /** Tamaño en píxeles desde el que una hormiga usa la malla fina. Sube si hay muchas en pantalla. */
  private fine = 46;
  private focus = 0;
  private hideFlags = false;
  private rivalTint: (col: number) => number = () => 0;
  private lane = new Float32Array(4096);
  private collect(w: World, alpha: number, dt: number): { antMeshes: AntBatch[]; propMeshes: Mesh[] } {
    const P = this.props, cam = this.cam, z = cam.zoom, m = w.map;
    const pm: Mesh[] = [...P.rock, P.log, ...P.shrub, P.flower, ...P.grass, P.fern, P.herb, P.fernLo, P.herbLo, P.mushLo, ...P.grassLo, ...P.dead, P.mush, P.pebble, P.twig, ...P.fruit, P.mound, P.leafnest, P.seed, P.crumb, P.cut, P.drop];
    for (const q of pm) q.clear();
    const lite = new Map<Mesh, Mesh>([[P.fern, P.fernLo], [P.herb, P.herbLo], [P.mush, P.mushLo], [P.grass[0], P.grassLo[0]], [P.grass[1], P.grassLo[1]]]);
    const hx = cam.w / 2 / z + 2.5, hy = cam.h / 2 / z / Math.cos(cam.tilt) + 2.5, cell = (v: number): number => Math.floor((v + 60) / 12);
    for (let I = cell(cam.x - hx); I <= cell(cam.x + hx); I++) for (let J = cell(cam.y - hy); J <= cell(cam.y + hy + 5); J++) for (const d of this.decor.get(I * 64 + J) ?? []) if (z > d.min && this.visible(d.x, d.y, 2.5)) (z * d.sx < 28 ? lite.get(d.m) ?? d.m : d.m).push(d.x, d.y, d.z, d.r, d.sx, d.sz, d.sway, 1, d.tint[0], d.tint[1], d.tint[2], 0);
    m.props.forEach((p) => {
      if (!this.visible(p.x, p.y, 8)) return;
      const h = heightAt(m, p.x, p.y), t = 0.88 + p.v * 0.24;
      if (p.kind === 'roca') P.rock[Math.floor(p.v * 3)].push(p.x, p.y, h - 0.12, p.rot, p.r, p.r * 1.05, 0, 1, t, t, t, 0);
      else if (p.kind === 'tronco') P.log.push(p.x, p.y, h - 0.15, p.rot, p.r, 1.05, 0, 1, t, t, t, 0);
    });
    for (const s of w.sources) {
      if (s.max <= 0 || !this.visible(s.x, s.y, 5) || (s.prop < 0 && !this.knows(s.x, s.y))) continue;
      const h = heightAt(m, s.x, s.y), f = s.amount / s.max;
      if (s.kind === 'follaje') { const p = m.props[s.prop]; P.shrub[p.v > 0.5 ? 1 : 0].push(s.x, s.y, h, p.rot, 1.15, 1.1, 0.8, 0.12 + 0.88 * f, 0.95 + p.v * 0.12, 1, 0.92, 0); } else if (s.kind === 'nectar') {
        const p = m.props[s.prop]; P.flower.push(s.x, s.y, h, p.rot, 1.1, 1.15, 1, 1, 1, 1, 1, 0.04);
        for (let k = 0; k < Math.ceil(f * 4); k++) P.drop.push(s.x + Math.cos(k * 1.6 + p.rot) * 0.32, s.y + Math.sin(k * 1.6 + p.rot) * 0.32, h + 1.95, 0, 0.8, 0.9, 1, 1, 1.05, 0.72, 0.2, 0.1);
      } else if (s.kind === 'fruta') { const k = 0.45 + 0.8 * Math.sqrt(f) * Math.min(1.35, Math.sqrt(s.max / 90)); P.fruit[s.v % 3].push(s.x, s.y, h - 0.05, s.x * 3.1, k, k, 0, 1, 1, 1, 1, 0); }
    }
    this.drawPlaces(w);
    const batches = new Map<Mesh, AntBatch>();
    const get = (mesh: Mesh, piv: Float32Array, wave = false, sting = false): Mesh => { if (!batches.has(mesh)) { mesh.clear(); batches.set(mesh, { m: mesh, piv, wave, sting }); } return mesh; };

    // Nidos.
    for (const c of w.colonies) c.nests.forEach((p, ni) => {
      if (!this.visible(p.x, p.y, 6) || (c.id !== this.focus && !(c.species === 'eciton' ? this.sees(p.x, p.y) : this.knows(p.x, p.y)))) return;
      const h = heightAt(m, p.x, p.y);
      if (c.species === 'oecophylla') {
        const q = p.prop >= 0 ? m.props[p.prop] : null, x = q?.x ?? p.x, y = q?.y ?? p.y - 0.4, g = 0.35 + 0.65 * p.build;
        if (!q) P.shrub[1].push(x, y, h, 0.6, 1.15, 1.05, 0.5, 1, 1, 1, 0.92, 0);
        const N = ni === 0 ? 3 : 2;
        if (c.alive || ni) for (let k = 0; k < N; k++) P.leafnest.push(x + Math.cos(k * 2.3) * 0.85 * (ni === 0 ? 1.1 : 0.8), y + Math.sin(k * 2.3) * 0.7, h + 1.6 + k * 0.42, k * 1.9 + ni, g * (1.05 - k * 0.12), g * (1.05 - k * 0.12), 0.3, 1, 1, 1, 0.95, 0.03);
      } else if (c.species === 'eciton') {
        // Vivac: una cúpula hecha con las propias obreras.
        if (!c.alive) return;
        const mdl = this.model('eciton', 0), mesh = get(z * 0.95 > 40 ? mdl.hi : z > 13 ? mdl.mid : mdl.far, mdl.pivots), N = Math.round(clamp(20 + c.inside + c.brood.length, 26, 90)), t = TINTS[c.id];
        for (let k = 0; k < N; k++) {
          const u = k / N, r = Math.sqrt(u) * 1.75, a = k * 2.39996 + Math.sin(this.time * 0.3 + k) * 0.12, moving = c.emig ? 0.7 : 0.12;
          mesh.push(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, h + 1.05 * Math.sqrt(Math.max(0, 1 - u)) - 0.05, a * 3.7 + Math.sin(this.time * 0.8 + k * 1.7) * 0.3, this.time * 6 * moving + k, moving, 0, ((k * 0.317) % 1) * 0.99 + this.rivalTint(c.id), t[0], t[1], t[2], 1);
        }
      } else {
        const s = { atta: 1.45, solenopsis: 1.2, paraponera: 1.05 }[c.species], t: V3 = c.species === 'paraponera' ? [0.75, 0.7, 0.62] : c.species === 'solenopsis' ? [1.12, 0.92, 0.75] : [1, 0.95, 0.88];
        P.mound.push(p.x, p.y, h - 0.12, c.id * 2.1 + 0.7, s, s * (c.species === 'solenopsis' ? 1.5 : 1.05), 0, 1, t[0], t[1], t[2], 0);
        if (c.species === 'paraponera') P.log.push(p.x - 1.6, p.y - 2.3, h - 0.3, 0.5, 2.4, 1.1, 0, 1, 1, 1, 1, 0);
      }
    });

    // Hormigas.
    let shown = 0;
    // De lejos se garantiza un tamaño mínimo en pantalla para que la colonia siga siendo legible.
    const grow = (s: number): number => Math.max(1, (6.5 + s * 3.2) / (s * z));
    for (let i = 0; i < w.hi; i++) {
      if (!w.outside(i)) continue;
      let x = w.ox[i] + (w.x[i] - w.ox[i]) * alpha, y = w.oy[i] + (w.y[i] - w.oy[i]) * alpha;
      const c = w.colonies[w.col[i]], k = c.sp.castes[w.caste[i]];
      if (this.lastGen[i] !== w.gen[i]) { this.lastGen[i] = w.gen[i]; this.rh[i] = w.h[i]; this.mv[i] = 0; this.phase[i] = i; }
      const dx = w.x[i] - w.ox[i], dy = w.y[i] - w.oy[i], sp = Math.hypot(dx, dy) * 20;
      this.mv[i] += (clamp(sp / (k.speed * 0.6), 0, 1) - this.mv[i]) * Math.min(1, dt * 9);
      this.rh[i] += wrapAngle(w.h[i] - this.rh[i]) * Math.min(1, dt * 12);
      if (!this.visible(x, y, 2) || (w.col[i] !== this.focus && !this.sees(x, y))) continue;
      // Carriles: solo visual, evita que las filas se dibujen unas encima de otras.
      const busy = w.st[i] === ST.FIGHT || w.st[i] === ST.HARVEST || w.st[i] === ST.RAFT, ln = busy ? 0 : (((i * 0.618) % 1) * 0.75 + 0.12) * (w.st[i] === ST.RETURN ? 1 : -1) * k.size * 0.95;
      this.lane[i] += (ln - this.lane[i]) * Math.min(1, dt * 3);
      x -= Math.sin(this.rh[i]) * this.lane[i]; y += Math.cos(this.rh[i]) * this.lane[i];
      // La fase avanza con la distancia: 0.68 cuerpos por ciclo completo.
      const paused = dt === 0 ? 0 : 1;
      this.phase[i] += (sp * this.simDt * paused / (0.68 * k.size)) * 6.2832;
      const st = w.st[i], mdl = this.model(c.species, w.caste[i]), boost = grow(k.size), px = k.size * z * boost;
      const lod = px > this.fine ? mdl.hi : px > 13 ? mdl.mid : mdl.far;
      const act = st === ST.RAFT ? 5 : st === ST.FIGHT && sp < 1 ? 2 : st === ST.HARVEST ? 3 : w.load[i] > 0 ? 1 : 0;
      const g = Math.max(heightAt(m, x, y), w.water - 0.12), t = TINTS[c.id], s = k.size * boost;
      get(lod, mdl.pivots, false, c.species === 'paraponera').push(x, y, g, this.rh[i], this.phase[i], st === ST.HARVEST || st === ST.RAFT ? 0 : this.mv[i], act, ((i * 0.618) % 1) * 0.99 + this.rivalTint(w.col[i]), t[0], t[1], t[2], s);
      shown++;
      if (w.load[i] > 0 && z > 6) {
        const h = this.rh[i], cx = Math.cos(h), cy = Math.sin(h), kind = w.loadKind[i], f = Math.min(1.25, 0.75 + w.load[i] * 0.2);
        const bob = 0.012 * Math.abs(Math.sin(this.phase[i])) * s;
        if (kind === 2) {
          const hx = x + cx * s * 0.36, hy = y + cy * s * 0.36;
          P.cut.push(hx, hy, g + s * 0.24 + bob, h + 0.35 * Math.sin(i), s * 1.25 * f, s * 1.25 * f, 0.5, 1, 1, 1 + ((i * 0.37) % 0.2), 0.95, 0.02);
          // Jardineras mínimas que viajan sobre el fragmento.
          if (i % 4 === 0 && z > 20) { const mn = this.model('atta', 2); get(z > 80 ? mn.hi : mn.mid, mn.pivots).push(hx + cx * 0.05 * s, hy + cy * 0.05 * s, g + s * (0.24 + 0.72 * f) + bob, h + 2.4, i, 0, 0, 0.3, t[0], t[1], t[2], 0.42); }
        } else {
          const mesh = kind === 1 ? P.drop : P.crumb, col: V3 = kind === 0 ? [0.85, 0.4, 0.42] : kind === 1 ? [1.05, 0.72, 0.2] : [0.8, 0.82, 0.5];
          mesh.push(x + cx * s * 0.56, y + cy * s * 0.56, g + s * 0.24 + bob, h, s * 0.95 * f, s * 0.95 * f, 0, 1, col[0], col[1], col[2], 0.05);
        }
      }
    }
    this.fine += (46 + clamp((shown - 50) * 0.5, 0, 44) - this.fine) * 0.05;
    // Balsa: malla tupida de obreras enlazadas bajo las que van en la superficie.
    for (const c of w.colonies) if (c.raft && c.raft.n > 0) {
      const r = c.raft, mdl = this.model(c.species, 0), sz = c.sp.castes[0].size, mesh = get(z * sz > 40 ? mdl.hi : z * sz > 13 ? mdl.mid : mdl.far, mdl.pivots), t = TINTS[c.id], N = Math.round(r.n * 3.2), rr = 0.42 * Math.sqrt(r.n + 1) + 0.25, H = Math.max(w.water, heightAt(m, r.x, r.y));
      for (let k = 0; k < N; k++) {
        const e = rr * Math.sqrt((k + 0.5) / N), a = k * 2.39996 + r.t * 0.12;
        mesh.push(r.x + Math.cos(a) * e, r.y + Math.sin(a) * e, H + 0.02 + 0.12 * (1 - k / N) + 0.03 * Math.sin(this.time * 2 + a), a * 2.7 + 0.2 * Math.sin(this.time + k), k, 0.06, 0, ((k * 0.317) % 1) * 0.99 + this.rivalTint(c.id), t[0] * 0.8, t[1] * 0.8, t[2] * 0.8, sz);
      }
    }
    // Balsas vacías esperando: se marca el punto de embarque con ondas.
    for (const c of w.colonies) if (c.raft && c.raft.phase === 0 && this.frame % 40 === 0) this.spark({ x: c.raft.lx, y: c.raft.ly, z: heightAt(m, c.raft.lx, c.raft.ly) + 0.1, s: 0.4, ds: 1.6, k: 2, c: [0.6, 0.9, 0.95], life: 1, a: 0.7, add: true });

    // Marca de reunión: ondas del color de ataque que se abren en el suelo.
    const sc = w.colonies[this.focus].scout;
    if (!this.hideFlags && sc && this.frame % 44 === 0) this.spark({ x: sc.x, y: sc.y, z: heightAt(m, sc.x, sc.y) + 0.1, s: 0.4, ds: 1.7, k: 2, c: [0.45, 0.9, 0.8], life: 1.6, a: 0.7, add: true });
    if (!this.hideFlags && this.frame % 36 === 0) for (const f of w.colonies[this.focus].flags) this.spark({ x: f.x, y: f.y, z: heightAt(m, f.x, f.y) + 0.1, s: 0.5, ds: 1.9, k: 2, c: [1, 0.42, 0.28], life: 1.5, a: 0.75, add: true });

    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const q = this.corpses[i];
      q.t += dt;
      if (q.t > 16) { this.corpses.splice(i, 1); continue; }
      if (!this.visible(q.x, q.y, 2) || !this.knows(q.x, q.y)) continue;
      const c = w.colonies[q.col], k = c.sp.castes[q.caste], mdl = this.model(c.species, q.caste), t = TINTS[q.col], pr = q.t < 1.1 ? (q.t / 1.1) * 0.84 : 0.84 + Math.max(0, (q.t - 13) / 3) * 0.155;
      const px = k.size * z, boost = grow(k.size);
      get(px > 46 ? mdl.hi : px > 13 ? mdl.mid : mdl.far, mdl.pivots).push(q.x, q.y, heightAt(m, q.x, q.y), q.h, 0, 0, 4 + Math.min(0.995, pr), q.seed * 0.99 + this.rivalTint(q.col), t[0] * 0.6, t[1] * 0.6, t[2] * 0.6, k.size * boost);
    }
    // Presas y restos.
    for (const p of w.prey) {
      const M = this.prey[p.kind], d = PREY[p.kind], sp = p.jump > 0 ? 0 : p.moving === 2 ? d.speed : p.moving ? d.speed : 0;
      const ph = (this.preyPh.get(p.id) ?? 0) + (sp * this.simDt) / (d.size * (p.kind === 'oruga' ? 0.14 : 0.55)) * 6.28; this.preyPh.set(p.id, ph);
      if (!this.visible(p.x, p.y, 3) || !this.sees(p.x, p.y)) continue;
      const hop = p.jump > 0 ? Math.sin((1 - p.jump / 0.5) * Math.PI) * 2.4 : 0;
      get(M.mesh, M.pivots, p.kind === 'oruga').push(p.x, p.y, heightAt(m, p.x, p.y) + hop, p.h, ph, sp > 0 ? 1 : 0, p.cd > 0.4 && d.dmg > 0 ? 2 : 0, (p.id * 0.37) % 1, 1, 1, 1, d.size);
    }
    for (const p of w.places) if (this.visible(p.x, p.y, 6) && (p.from > 0 || this.knows(p.x, p.y))) {
      const h = heightAt(m, p.x, p.y);
      if (p.kind === 'cadaver') { const B = this.prey.escarabajo, f = w.time < p.from ? 1 : 0.5 + 0.5 * Math.sqrt(Math.max(0, p.left) / 210); get(B.mesh, B.pivots).push(p.x, p.y, h - 0.3, p.x * 5, 0, 0, 4.8, 0.5, 0.95, 0.9, 0.8, 6.2 * f); }
      if (p.kind === 'vuelo' && w.time >= p.from) for (let k = 0; k < 16; k++) {
        // Reinas aladas: bajan en espiral y se quedan en el suelo.
        const q = this.model('eciton', -1), t = this.time * 0.35 + k * 0.61, u = t % 1, a = k * 2.4 + t * 2, r = 1.5 + (k % 5) * 1.3 + u, z0 = Math.max(0, 1 - u * 1.4) * 4.5;
        get(z > 20 ? q.mid : q.far, q.pivots).push(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, h + z0, a + 1.6, this.time * 20 + k, z0 > 0 ? 1 : 0.1, 0, (k * 0.317) % 1, 0.9, 0.85, 0.7, 1.15);
        // Alas: dos láminas claras que baten al caer y quedan plegadas en el suelo.
        const hd = a + 1.6, flap = z0 > 0 ? 0.55 + 0.35 * Math.sin(this.time * 38 + k) : 0.25;
        for (const sd of [-1, 1]) P.cut.push(p.x + Math.cos(a) * r - Math.cos(hd) * 0.12 - Math.sin(hd) * sd * flap * 0.35, p.y + Math.sin(a) * r - Math.sin(hd) * 0.12 + Math.cos(hd) * sd * flap * 0.35, h + z0 + 0.3, hd + Math.PI + sd * flap, 0.95, 0.35, 0, 1, 2.1, 1.75, 3.4, 0.12);
        if (z0 > 0.2 && this.frame % 6 === k % 6) this.spark({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, z: h + z0 + 0.3, s: 0.2, ds: -0.1, c: [0.95, 0.95, 0.8], life: 0.7, a: 0.6, add: true });
      }
    }
    const kinds = Object.keys(PREY);
    for (const s of w.sources) if (s.kind === 'carne' && s.max > 0 && this.visible(s.x, s.y, 3) && this.knows(s.x, s.y)) {
      const M = this.prey[kinds[s.v]], f = s.amount / s.max;
      get(M.mesh, M.pivots).push(s.x, s.y, heightAt(m, s.x, s.y) - 0.1 * (1 - f), s.x * 5, 0, 0, 4.8, 0.5, 1, 1, 1, PREY[kinds[s.v] as keyof typeof PREY].size * (0.45 + 0.55 * Math.sqrt(f)));
    }
    this.stats.ants = shown;
    return { antMeshes: [...batches.values()], propMeshes: pm };
  }
  /** Lugares neutrales. El borde de piedritas lleva el color de quien lo tiene y se va llenando con el de quien lo toma. */
  private drawPlaces(w: World): void {
    const P = this.props, m = w.map;
    for (const p of w.places) {
      if (!this.visible(p.x, p.y, p.r + 1) || !(p.from > 0 || this.knows(p.x, p.y))) continue;
      const h = heightAt(m, p.x, p.y), N = Math.round(p.r * 4.6), own: V3 = p.owner < 0 ? [0.85, 0.82, 0.7] : TINTS[p.owner], next = p.by >= 0 ? TINTS[p.by] : own;
      for (let k = 0; k < N; k++) {
        const a = (k / N) * 6.2832 + p.id, x = p.x + Math.cos(a) * p.r, y = p.y + Math.sin(a) * p.r, c = k / N < p.hold ? next : own, s = 1.05 + ((k * 7) % 5) * 0.14;
        if (w.pass(x, y)) P.crumb.push(x, y, heightAt(m, x, y) + 0.02, a * 3, s, s, 0, 1, c[0], c[1], c[2], 0.16);
      }
      if (p.kind === 'termitas') {
        P.log.push(p.x, p.y, h - 0.2, p.id * 1.3, 3, 1.25, 0, 1, 1.12, 0.98, 0.82, 0);
        for (let k = 0; k < 18; k++) { const a = k * 2.4 + Math.sin(this.time * 0.5 + k * 3) * 0.7, r = 1.1 + (k % 6) * 0.5, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; P.seed.push(x, y, heightAt(m, x, y) + 0.05, a + 1.5, 0.9, 0.9, 0, 1, 1.5, 1.42, 1.15, 0.08); }
      } else if (p.kind === 'nectar') {
        P.shrub[0].push(p.x, p.y, h, p.id, 1.75, 1.7, 0.6, 1, 0.92, 1.05, 0.85, 0);
        for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.4, r = 1.5 + (k % 3) * 0.7, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, g = heightAt(m, x, y); P.flower.push(x, y, g, a, 1.05, 1.1 + (k % 2) * 0.35, 1, 1, 1.05, 1, 0.9, 0.06); P.drop.push(x, y, g + 1.95 * (1 + (k % 2) * 0.3), 0, 1.2, 1.3, 1, 1, 1.05, 0.72, 0.2, 0.16); }
      }
    }
  }
  /** Segundos simulados en este cuadro; anima la marcha también a x2 y x4. */
  simDt = 0;

  private drawParticles(vp: Float32Array, dt: number): void {
    const gl = this.gl, q = this.props.quad;
    for (const add of [false, true]) {
      q.clear();
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        if (p.add !== add) continue;
        p.t += dt;
        if (p.t > p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; p.s += p.ds * dt;
        const f = p.t / p.life, a = p.a * Math.min(1, f * 8) * (1 - f * f);
        q.push(p.x, p.y, p.z, 0, p.s, p.k, p.r, a, p.c[0], p.c[1], p.c[2], 0);
      }
      if (!q.n) continue;
      q.upload();
      gl.blendFunc(gl.SRC_ALPHA, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      this.pPart.use().m('u_vp', vp).f('u_time', this.time).f('u_right', 1, 0, 0).f('u_up', 0, -Math.cos(this.cam.tilt), Math.sin(this.cam.tilt));
      q.draw(); this.stats.calls++;
    }
  }

  // ---------- Retratos ----------
  private pf: { fbo: WebGLFramebuffer; out: WebGLFramebuffer; w: number; h: number } | null = null;
  /** Dibuja una hormiga sobre fondo transparente en un lienzo 2D. caste -1 = reina. */
  portrait(target: HTMLCanvasElement, sp: SpeciesId, caste: number, o: { heading?: number; act?: number; time?: number; fill?: number; tilt?: number; tint?: number; move?: number; cx?: number } = {}): void {
    const gl = this.gl, W = target.width, H = target.height;
    if (!this.pf || this.pf.w !== W || this.pf.h !== H) {
      const mk = (ms: boolean): WebGLFramebuffer => {
        const f = gl.createFramebuffer()!, c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), S = ms ? 4 : 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
        gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
        return f;
      };
      this.pf = { fbo: mk(true), out: mk(false), w: W, h: H };
    }
    const f = this.pf, tilt = o.tilt ?? 0.95, k = SPECIES[sp].castes, mdl = this.model(sp, caste);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const zoom = Math.min(W, H * 1.25) * (o.fill ?? 0.82), vp = viewMatrix(o.cx ?? 0.02, -0.1 * Math.tan(tilt), zoom, W, H, tilt), t0 = this.time;
    this.time = o.time ?? 0.6;
    const L: Light = { dir: [-0.45, 0.35, 0.82], sun: [1.25, 1.1, 0.88], sky: [0.34, 0.42, 0.42], gnd: [0.22, 0.17, 0.11], night: 0 };
    this.bindTex(0, this.dummySh);
    const p = this.common(this.pAnt, vp, id4, 0, 0, tilt, L).f('u_near', 1).v3('u_piv[0]', mdl.pivots).f('u_wave', 0).f('u_sting', 0);
    const saved = mdl.hi.n; mdl.hi.clear();
    const c = TINTS[o.tint ?? 0];
    mdl.hi.push(0, 0, 0, o.heading ?? 0.55, (o.time ?? 0.6) * 7, o.move ?? 0.35, o.act ?? 0, 0.2, c[0], c[1], c[2], 1);
    mdl.hi.upload(); p.use(); mdl.hi.draw(); mdl.hi.n = saved;
    void k;
    this.time = t0;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.out);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.out);
    const buf = new Uint8ClampedArray(W * H * 4), im = new ImageData(W, H);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(buf.buffer));
    for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    // El borde suavizado llega premultiplicado por el fondo negro.
    for (let i = 0; i < im.data.length; i += 4) { const a = im.data[i + 3]; if (a > 0 && a < 255) for (let q = 0; q < 3; q++) im.data[i + q] = Math.min(255, (im.data[i + q] * 255) / a); }
    target.getContext('2d')!.putImageData(im, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
export interface AntBatch { m: Mesh; piv: Float32Array; wave: boolean; sting: boolean }
