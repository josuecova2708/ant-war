/** Ayudantes mínimos de WebGL2. */
export type GL = WebGL2RenderingContext;

export class Program {
  gl: GL;
  p: WebGLProgram;
  private parts: WebGLShader[] = [];
  private loc = new Map<string, WebGLUniformLocation | null>();
  constructor(gl: GL, vs: string, fs: string, attribs: string[]) {
    this.gl = gl;
    this.p = gl.createProgram()!;
    const add = (type: number, src: string): void => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp sampler2DShadow;\nprecision highp sampler2DArray;\n${src}`);
      gl.compileShader(s);
      gl.attachShader(this.p, s);
      this.parts.push(s);
    };
    add(gl.VERTEX_SHADER, vs);
    add(gl.FRAGMENT_SHADER, fs);
    attribs.forEach((a, i) => gl.bindAttribLocation(this.p, i, a));
    gl.linkProgram(this.p);
  }
  /** El estado se consulta al primer uso: así el navegador compila todos los programas en paralelo. */
  private check(): void {
    const gl = this.gl;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error(`Shader: ${this.parts.map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(this.p)}`);
    this.parts.length = 0;
  }
  u(n: string): WebGLUniformLocation | null {
    let l = this.loc.get(n);
    if (l === undefined) { l = this.gl.getUniformLocation(this.p, n); this.loc.set(n, l); }
    return l;
  }
  use(): this { if (this.parts.length) this.check(); this.gl.useProgram(this.p); return this; }
  f(n: string, ...v: number[]): this {
    const l = this.u(n), g = this.gl;
    if (v.length === 1) g.uniform1f(l, v[0]); else if (v.length === 2) g.uniform2f(l, v[0], v[1]); else if (v.length === 3) g.uniform3f(l, v[0], v[1], v[2]); else g.uniform4f(l, v[0], v[1], v[2], v[3]);
    return this;
  }
  i(n: string, v: number): this { this.gl.uniform1i(this.u(n), v); return this; }
  m(n: string, v: Float32Array): this { this.gl.uniformMatrix4fv(this.u(n), false, v); return this; }
  v3(n: string, v: Float32Array): this { this.gl.uniform3fv(this.u(n), v); return this; }
}

/** Vértice: posición 3, normal 3, color 4, hueso 1, peso 1. */
export const VSTRIDE = 12;
/** Instancia: tres vec4. */
export const ISTRIDE = 12;

export class Mesh {
  gl: GL;
  vao: WebGLVertexArrayObject;
  count: number;
  inst: Float32Array;
  n = 0;
  private ib: WebGLBuffer;
  private cap: number;
  constructor(gl: GL, v: Float32Array, idx: Uint16Array | Uint32Array, cap = 64) {
    this.gl = gl;
    this.count = idx.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    const F = 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VSTRIDE * F, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VSTRIDE * F, 3 * F);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, VSTRIDE * F, 6 * F);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, VSTRIDE * F, 10 * F);
    const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx instanceof Uint32Array ? idx : new Uint32Array(idx), gl.STATIC_DRAW);
    this.ib = gl.createBuffer()!;
    this.cap = cap;
    this.inst = new Float32Array(cap * ISTRIDE);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
    gl.bufferData(gl.ARRAY_BUFFER, this.inst.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(4 + k);
      gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, ISTRIDE * F, k * 4 * F);
      gl.vertexAttribDivisor(4 + k, 1);
    }
    gl.bindVertexArray(null);
  }
  clear(): void { this.n = 0; }
  push(a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number): void {
    if (this.n >= this.cap) {
      this.cap *= 2;
      const o = this.inst; this.inst = new Float32Array(this.cap * ISTRIDE); this.inst.set(o);
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.ib);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, this.inst.byteLength, this.gl.DYNAMIC_DRAW);
    }
    const t = this.inst; let q = this.n++ * ISTRIDE;
    t[q++] = a; t[q++] = b; t[q++] = c; t[q++] = d; t[q++] = e; t[q++] = f; t[q++] = g; t[q++] = h; t[q++] = i; t[q++] = j; t[q++] = k; t[q] = l;
  }
  upload(): void {
    if (!this.n) return;
    const g = this.gl;
    g.bindBuffer(g.ARRAY_BUFFER, this.ib);
    g.bufferSubData(g.ARRAY_BUFFER, 0, this.inst, 0, this.n * ISTRIDE);
  }
  draw(): void {
    if (!this.n) return;
    const g = this.gl;
    g.bindVertexArray(this.vao);
    g.drawElementsInstanced(g.TRIANGLES, this.count, g.UNSIGNED_INT, 0, this.n);
  }
}

export type V3 = [number, number, number];
export const hex = (s: string): V3 => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as V3;
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Constructor de mallas suaves a partir de elipsoides, tubos y láminas. */
export class Build {
  v: number[] = [];
  i: number[] = [];
  bone = 0;
  gloss = 0.4;
  get nv(): number { return this.v.length / VSTRIDE; }
  vert(p: V3, n: V3, c: V3, w = 0, gloss = this.gloss): number {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, c[0], c[1], c[2], gloss, this.bone, w);
    return this.nv - 1;
  }
  /** Rejilla (u,v) cerrada en v; las normales se calculan por diferencias. */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3, col: (u: number, v: number, p: V3) => V3, w: (u: number, v: number) => number = () => 0, wrap = true, gloss?: (u: number, v: number) => number, up = false): void {
    const base = this.nv, P: V3[] = [], C: V3[] = [];
    const rows = nu + 1, cols = nv + 1;
    for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) { const p = f(a / nu, b / nv); P.push(p); C.push(col(a / nu, b / nv, p)); }
    const cx = [0, 0, 0];
    for (const p of P) { cx[0] += p[0] / P.length; cx[1] += p[1] / P.length; cx[2] += p[2] / P.length; }
    for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) {
      const A = P[Math.min(a + 1, nu) * cols + b], B = P[Math.max(a - 1, 0) * cols + b];
      const bn = wrap ? (b + 1) % nv : Math.min(b + 1, nv), bp = wrap ? (b - 1 + nv) % nv : Math.max(b - 1, 0);
      const D = P[a * cols + bn], E = P[a * cols + bp];
      const u: V3 = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], q: V3 = [D[0] - E[0], D[1] - E[1], D[2] - E[2]];
      let n: V3 = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]];
      const p = P[a * cols + b];
      if (Math.hypot(n[0], n[1], n[2]) < 1e-9) n = [A[0] - B[0], A[1] - B[1], A[2] - B[2]];
      if (wrap && !up) {
        // Hacia fuera del eje local.
        let mx = 0, my = 0, mz = 0;
        for (let k = 0; k < nv; k++) { const s = P[a * cols + k]; mx += s[0] / nv; my += s[1] / nv; mz += s[2] / nv; }
        let ox = p[0] - mx, oy = p[1] - my, oz = p[2] - mz;
        if (Math.hypot(ox, oy, oz) < 1e-7) { ox = p[0] - cx[0]; oy = p[1] - cx[1]; oz = p[2] - cx[2]; n = [ox, oy, oz]; }
        if (n[0] * ox + n[1] * oy + n[2] * oz < 0) n = [-n[0], -n[1], -n[2]];
      } else if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
      this.vert(p, n, C[a * cols + b], w(a / nu, b / nv), gloss ? gloss(a / nu, b / nv) : this.gloss);
    }
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const q = base + a * cols + b;
      this.i.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1);
    }
  }
  /** Elipsoide a lo largo de x. shape(t,a) escala el radio: t de -1 (atrás) a 1 (delante). */
  blob(c: V3, r: V3, col: V3 | ((t: number, a: number) => V3), nu = 10, nv = 10, shape: (t: number, a: number) => number = () => 1, tilt = 0): void {
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    this.grid(nu, nv, (u, v) => {
      const th = Math.PI * u, a = v * Math.PI * 2, t = -Math.cos(th), s = Math.sin(th) * shape(t, a);
      const x = t * r[0], y = Math.cos(a) * s * r[1], z = Math.sin(a) * s * r[2];
      return [c[0] + x * ct - z * st, c[1] + y, c[2] + x * st + z * ct];
    }, (u, v) => (typeof col === 'function' ? col(-Math.cos(Math.PI * u), v * Math.PI * 2) : col));
  }
  /** Tubo por una lista de puntos con radio y peso por punto. */
  tube(pts: V3[], rad: number[], col: V3 | ((t: number) => V3), nv = 5, wt: number[] = pts.map(() => 0), flat = 1): void {
    const m = pts.length - 1;
    const at = (t: number): [V3, number, number, V3] => {
      const k = Math.min(m - 1, Math.floor(t * m)), f = t * m - k, a = pts[k], b = pts[k + 1];
      return [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], rad[k] + (rad[k + 1] - rad[k]) * f, wt[k] + (wt[k + 1] - wt[k]) * f, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]];
    };
    this.grid(m, nv, (u, v) => {
      const k = Math.round(u * m), p = pts[k], a = pts[Math.max(0, k - 1)], b = pts[Math.min(m, k + 1)];
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
      d[0] /= l; d[1] /= l; d[2] /= l;
      const up: V3 = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
      let s: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const sl = Math.hypot(...s) || 1; s = [s[0] / sl, s[1] / sl, s[2] / sl];
      const q: V3 = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
      const an = v * Math.PI * 2, r = rad[k], ca = Math.cos(an) * r, sa = Math.sin(an) * r * flat;
      return [p[0] + s[0] * ca + q[0] * sa, p[1] + s[1] * ca + q[1] * sa, p[2] + s[2] * ca + q[2] * sa];
    }, (u) => (typeof col === 'function' ? col(u) : col), (u) => at(u)[2]);
  }
  /** Lámina de hoja: base en p, dirección a, inclinación e, con pliegue central y caída. */
  leaf(p: V3, a: number, e: number, L: number, W: number, col: V3, vein: V3, o: { droop?: number; fold?: number; nu?: number; nv?: number; shape?: (t: number) => number; w0?: number; w1?: number; holes?: number } = {}): void {
    const droop = o.droop ?? 0.5, fold = o.fold ?? 0.35, nu = o.nu ?? 6, nv = o.nv ?? 4;
    const shape = o.shape ?? ((t: number) => Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.015)), 0.75) * (1 - t * 0.35));
    const ca = Math.cos(a), sa = Math.sin(a);
    this.grid(nu, nv, (t, v) => {
      const s = v * 2 - 1, ang = e - droop * t * 1.6, r = L * t;
      const fx = r * Math.cos(e - droop * t * 0.8), z = r * Math.sin(ang * 0.5 + e * 0.5) + Math.abs(s) * fold * W * shape(t);
      const y = s * W * shape(t);
      return [p[0] + fx * ca - y * sa, p[1] + fx * sa + y * ca, p[2] + z];
    }, (t, v) => {
      const s = Math.abs(v * 2 - 1), rib = s < 0.1 ? 1 : 0;
      const k = 0.82 + 0.25 * t - 0.12 * s;
      return mix3([col[0] * k, col[1] * k, col[2] * k], vein, rib * 0.7);
    }, (t) => (o.w0 ?? 0) + ((o.w1 ?? 1) - (o.w0 ?? 0)) * t, false);
  }
  mesh(gl: GL, cap = 64): Mesh { return new Mesh(gl, new Float32Array(this.v), new Uint32Array(this.i), cap); }
}

export function tex2D(gl: GL, unit: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  return t;
}
