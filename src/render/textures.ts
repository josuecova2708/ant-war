import { Rng, valueNoise } from '../sim/math.ts';
import type { GL } from './gl.ts';

/** Tres suelos pintados por código y repetibles: hojarasca, musgo y arena. Alfa = altura para el relieve. */
export function groundTiles(gl: GL, S: number): { color: WebGLTexture; slope: WebGLTexture } {
  const make = (fmt: number): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(S) + 1, fmt, S, S, 3);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const color = make(gl.RGBA8), slope = make(gl.RG8), e = S >> 8, M = S - 1;
  [litter, moss, sand].forEach((paint, layer) => {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    paint(g, S, new Rng(77 + layer));
    const im = g.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.min(255, (d[i] * 0.35 + d[i + 1] * 0.5 + d[i + 2] * 0.15) * 1.5);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, color);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer));
    // Pendiente ya calculada: ahorra seis lecturas de textura por píxel.
    const q = new Uint8Array(S * S * 2);
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 2) {
      const a = d[(y * S + x) * 4 + 3];
      q[i] = Math.max(0, Math.min(255, 128 + a - d[(y * S + ((x + e) & M)) * 4 + 3])); q[i + 1] = Math.max(0, Math.min(255, 128 + a - d[(((y + e) & M) * S + x) * 4 + 3]));
    }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, slope);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, S, S, 1, gl.RG, gl.UNSIGNED_BYTE, q);
  });
  for (const t of [color, slope]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  return { color, slope };
}

type G2 = CanvasRenderingContext2D;
const rgb = (r: number, g: number, b: number, a = 1): string => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Repite el dibujo en los bordes para que el mosaico no tenga costura. */
function wrap(g: G2, S: number, x: number, y: number, r: number, f: () => void): void {
  const xs = x < r ? [0, S] : x > S - r ? [0, -S] : [0], ys = y < r ? [0, S] : y > S - r ? [0, -S] : [0];
  for (const ox of xs) for (const oy of ys) { g.save(); g.translate(x + ox, y + oy); f(); g.restore(); }
}
function base(g: G2, S: number, rng: Rng, a: number[], b: number[], grain: number): void {
  // El ruido se calcula a un cuarto de resolución y se amplía; el grano fino va aparte.
  const Q = S >> 2, lo = new Float32Array(Q * Q);
  const im = g.createImageData(S, S), d = im.data;
  // Ruido periódico: se mezclan cuatro copias desplazadas.
  const per = (x: number, y: number, f: number, s: number): number => {
    const u = x / Q, v = y / Q, n = (p: number, q: number): number => valueNoise((p + 2) * f, (q + 2) * f, s);
    return n(u, v) * (1 - u) * (1 - v) + n(u - 1, v) * u * (1 - v) + n(u, v - 1) * (1 - u) * v + n(u - 1, v - 1) * u * v;
  };
  for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) lo[y * Q + x] = per(x, y, 9, 3) * 0.6 + per(x, y, 34, 5) * 0.4;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / 4, fy = y / 4, X = fx | 0, Y = fy | 0, X1 = (X + 1) % Q, Y1 = (Y + 1) % Q, tx = fx - X, ty = fy - Y;
    const n = (lo[Y * Q + X] * (1 - tx) + lo[Y * Q + X1] * tx) * (1 - ty) + (lo[Y1 * Q + X] * (1 - tx) + lo[Y1 * Q + X1] * tx) * ty, k = 1 + (rng.next() - 0.5) * grain, i = (y * S + x) * 4;
    for (let c = 0; c < 3; c++) d[i + c] = (a[c] + (b[c] - a[c]) * n) * k;
    d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}
function deadLeaf(g: G2, L: number, W: number, col: number[], rng: Rng): void {
  g.shadowColor = 'rgba(10,6,3,.75)'; g.shadowBlur = L * 0.12; g.shadowOffsetX = L * 0.03; g.shadowOffsetY = L * 0.05;
  const gr = g.createLinearGradient(0, -W, 0, W);
  gr.addColorStop(0, rgb(col[0] * 1.2, col[1] * 1.2, col[2] * 1.15)); gr.addColorStop(0.49, rgb(col[0], col[1], col[2])); gr.addColorStop(0.51, rgb(col[0] * 0.82, col[1] * 0.82, col[2] * 0.82)); gr.addColorStop(1, rgb(col[0] * 0.66, col[1] * 0.66, col[2] * 0.66));
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(-L, 0); g.bezierCurveTo(-L * 0.5, -W * 1.3, L * 0.4, -W, L, 0); g.bezierCurveTo(L * 0.4, W, -L * 0.5, W * 1.3, -L, 0); g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = rgb(col[0] * 1.45, col[1] * 1.4, col[2] * 1.25, 0.6); g.lineWidth = Math.max(0.7, L * 0.025);
  g.beginPath(); g.moveTo(-L * 1.1, 0); g.lineTo(L * 0.95, 0); g.stroke();
  g.lineWidth *= 0.5;
  for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(k * L * 0.25, 0); g.quadraticCurveTo(k * L * 0.25 + L * 0.1, s * W * 0.4, k * L * 0.25 + L * 0.24, s * W * 0.72); g.stroke(); }
  if (rng.chance(0.4)) { g.fillStyle = rgb(col[0] * 0.4, col[1] * 0.4, col[2] * 0.4, 0.55); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(rng.range(-L * 0.6, L * 0.6), rng.range(-W * 0.4, W * 0.4), rng.range(0.4, 1) * W * 0.16, 0, 7); g.fill(); } }
}
function litter(g: G2, S: number, rng: Rng): void {
  base(g, S, rng, [47, 32, 22], [84, 59, 40], 0.42);
  const u = S / 1024, pal = [[104, 68, 38], [83, 55, 35], [128, 88, 48], [70, 50, 34], [116, 72, 36], [92, 74, 44]];
  for (let k = 0; k < 900; k++) { const x = rng.next() * S, y = rng.next() * S, r = rng.range(1.5, 5.5) * u, t = rng.range(0.6, 1.3); g.fillStyle = rgb(70 * t, 50 * t, 36 * t); wrap(g, S, x, y, 8 * u, () => { g.beginPath(); g.ellipse(0, 0, r, r * 0.75, k, 0, 7); g.fill(); }); }
  for (let k = 0; k < 520; k++) {
    const x = rng.next() * S, y = rng.next() * S, L = rng.range(12, 36) * u * (0.7 + 0.6 * (k / 520)), W = L * rng.range(0.3, 0.5), a = rng.range(0, 6.3), c = pal[rng.int(6)], t = rng.range(0.55, 0.98) * (0.7 + 0.3 * (k / 520));
    wrap(g, S, x, y, L * 1.3, () => { g.rotate(a); deadLeaf(g, L, W, c.map((v) => v * t), new Rng(k)); });
  }
  for (let k = 0; k < 90; k++) {
    const x = rng.next() * S, y = rng.next() * S, L = rng.range(18, 60) * u, a = rng.range(0, 6.3), b = rng.range(-10, 10) * u, t = rng.range(0.7, 1.3);
    wrap(g, S, x, y, L * 1.2, () => { g.rotate(a); g.shadowColor = 'rgba(8,5,3,.8)'; g.shadowBlur = 3 * u; g.shadowOffsetY = 2 * u; g.strokeStyle = rgb(108 * t, 80 * t, 54 * t); g.lineWidth = rng.range(1.4, 4) * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, b, L, 0); g.stroke(); });
  }
}
function moss(g: G2, S: number, rng: Rng): void {
  base(g, S, rng, [38, 48, 24], [66, 82, 36], 0.5);
  const u = S / 1024;
  for (let k = 0; k < 2600; k++) {
    const x = rng.next() * S, y = rng.next() * S, r = rng.range(5, 13) * u, f = k / 2600, t = 0.55 + 0.55 * f + rng.range(-0.12, 0.12), yel = rng.range(0, 1);
    wrap(g, S, x, y, r * 1.5, () => {
      for (let j = 0; j < 7; j++) { const a = j * 0.9 + k; g.strokeStyle = rgb((74 + 42 * yel) * t, (102 + 26 * yel) * t, 42 * t); g.lineWidth = 1.7 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - 1, Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
      g.fillStyle = rgb((120 + 40 * yel) * t, (146 + 24 * yel) * t, 62 * t); g.beginPath(); g.arc(0, 0, r * 0.18, 0, 7); g.fill();
    });
  }
  for (let k = 0; k < 40; k++) { const x = rng.next() * S, y = rng.next() * S, L = rng.range(10, 22) * u, a = rng.range(0, 6.3); wrap(g, S, x, y, L * 1.3, () => { g.rotate(a); deadLeaf(g, L, L * 0.4, [98, 72, 40], new Rng(k)); }); }
}
function sand(g: G2, S: number, rng: Rng): void {
  base(g, S, rng, [104, 82, 56], [142, 114, 78], 0.34);
  const u = S / 1024;
  for (let k = 0; k < 2600; k++) {
    const x = rng.next() * S, y = rng.next() * S, r = (k < 2350 ? rng.range(1.2, 4) : rng.range(5, 12)) * u, t = rng.range(0.7, 1.28), h = rng.range(0, 1);
    wrap(g, S, x, y, r * 1.6, () => {
      g.rotate(k); g.shadowColor = 'rgba(30,18,10,.8)'; g.shadowBlur = r * 0.5; g.shadowOffsetX = r * 0.2; g.shadowOffsetY = r * 0.3;
      const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r * 1.1), c = [128 + 22 * h, 110 + 6 * h, 90 - 16 * h];
      gr.addColorStop(0, rgb(c[0] * t * 1.2, c[1] * t * 1.2, c[2] * t * 1.2)); gr.addColorStop(1, rgb(c[0] * t * 0.75, c[1] * t * 0.75, c[2] * t * 0.75));
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r, r * 0.76, 0, 0, 7); g.fill();
    });
  }
}
