import { Build, hex, mix3 } from './gl.ts';
import type { GL, Mesh, V3 } from './gl.ts';
import { hash2, valueNoise } from '../sim/math.ts';

const R = (i: number, k: number): number => hash2(i, k, 991);

export interface PropMeshes {
  rock: Mesh[]; log: Mesh; shrub: Mesh[]; flower: Mesh; grass: Mesh[]; fern: Mesh; herb: Mesh; dead: Mesh[]; mush: Mesh; pebble: Mesh; twig: Mesh;
  /** Versiones ligeras para verlas de lejos. */
  fernLo: Mesh; herbLo: Mesh; mushLo: Mesh; grassLo: Mesh[];
  fruit: Mesh[]; mound: Mesh; leafnest: Mesh; seed: Mesh; crumb: Mesh; cut: Mesh; drop: Mesh;
  egg: Mesh; larva: Mesh; pupa: Mesh; fungus: Mesh; quad: Mesh;
}

export function buildProps(gl: GL): PropMeshes {
  const rock = [0, 1, 2].map((s) => {
    const b = new Build(); b.gloss = 0.12;
    b.grid(16, 22, (u, v) => {
      const th = Math.PI * u, a = v * Math.PI * 2, x = -Math.cos(th), r = Math.sin(th);
      const p: V3 = [x, Math.cos(a) * r, Math.sin(a) * r];
      const k = 0.72 + 0.5 * valueNoise(p[0] * 1.6 + 9 * s + 5, p[1] * 1.6 + p[2] * 1.3 + 5, 7 + s) + 0.12 * valueNoise(p[0] * 5 + 20, p[1] * 5 + p[2] * 4 + 20, 9);
      return [p[0] * k * (1.05 + s * 0.1), p[1] * k * 0.9, Math.max(-0.2, p[2] * k * 0.72)];
    }, (_u, _v, p) => {
      const m = Math.min(1, Math.max(0, (p[2] - 0.32) * 2.6 + valueNoise(p[0] * 4 + 8, p[1] * 4 + 8, 3) - 0.5));
      return mix3(mix3(hex('#5d5a55'), hex('#8c857a'), valueNoise(p[0] * 6 + 30, p[1] * 6 + 30, 5)), hex('#5f7d35'), m);
    });
    return b.mesh(gl, 32);
  });

  const lb = new Build(); lb.gloss = 0.08;
  lb.grid(22, 16, (u, v) => {
    const x = u * 2 - 1, a = v * Math.PI * 2, r = 0.95 * (1 + 0.13 * Math.sin(a * 6 + x * 3) * 0.6 + 0.16 * (valueNoise(x * 9 + 20, a * 2 + 10, 4) - 0.5));
    return [x * 1.02, (Math.cos(a) * r + 0.35 * Math.sin(x * 2.2)) * 0.16, Math.max(-0.4, Math.sin(a) * r * 0.95 + 0.25)];
  }, (_u, v, p) => {
    const a = v * Math.PI * 2, m = Math.max(0, Math.sin(a) - 0.25 + (valueNoise(p[0] * 9 + 40, a * 3, 8) - 0.5) * 1.6);
    return mix3(mix3(hex('#46301f'), hex('#765338'), valueNoise(p[0] * 30 + 50, a * 5 + 10, 6)), hex('#66863a'), Math.min(1, m));
  });
  for (const s of [-1, 1]) lb.blob([s * 1.02, 0.35 * Math.sin(s * 2.2) * 0.16, 0.25], [0.012, 0.145, 0.88], (_t, a) => mix3(hex('#b98a56'), hex('#8a5f38'), 0.5 + 0.5 * Math.sin(a * 2)), 4, 16);

  const shrub = [0, 1].map((s) => {
    const b = new Build(); b.gloss = 0.35;
    const green = [hex('#6f9c38'), hex('#8fb544'), hex('#57853a')];
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + s, L = 0.9 + R(k, s) * 1.1, h = 1 + R(k, s + 4) * 1.6;
      const tip: V3 = [Math.cos(a) * L, Math.sin(a) * L, h];
      b.bone = 0;
      b.tube([[Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.2], [Math.cos(a) * L * 0.35, Math.sin(a) * L * 0.35, h * 0.62], tip], [0.11, 0.065, 0.03], hex('#5b4a2c'), 6, [0, 0.3, 0.6]);
      for (let j = 0; j < 7; j++) {
        // Cada hoja tiene su propio índice para desaparecer al ser cortada.
        b.bone = 1 + k * 7 + j;
        const f = 0.32 + (j / 6) * 0.68, q: V3 = [tip[0] * f, tip[1] * f, h * (0.35 + 0.65 * f)], aa = a + (j % 2 ? 1 : -1) * (0.75 - f * 0.3) + (R(k * 9 + j, s) - 0.5) * 0.7;
        const c = mix3(green[(k + j) % 3], hex('#b9cf5c'), R(j, k + s * 5) * 0.35);
        b.leaf(q, j === 6 ? a : aa, 0.35 + R(j, k) * 0.35, 0.95 + R(j, k + 9) * 0.55, 0.3 + R(j, k + 3) * 0.1, c, hex('#cfe08a'), { droop: 0.75, fold: 0.3, nu: 6, nv: 4, w0: 0.6, w1: 1.2 });
      }
    }
    return b.mesh(gl, 24);
  });

  const fb = new Build(); fb.gloss = 0.4;
  fb.tube([[0, 0, -0.1], [0.08, 0.03, 0.9], [0.02, 0, 1.7]], [0.075, 0.055, 0.04], hex('#5c7d34'), 6, [0, 0.4, 0.8]);
  for (let k = 0; k < 5; k++) fb.leaf([0, 0, 0.1 + k * 0.12], k * 2.4, 0.55, 1.15, 0.2, hex('#5f8f3c'), hex('#a9c85c'), { droop: 0.9, w0: 0.1 });
  for (let k = 0; k < 6; k++) fb.leaf([0.02, 0, 1.68], k * 1.047, 0.5, 0.62, 0.17, mix3(hex('#d8486a'), hex('#f08a5a'), k % 2 ? 0.45 : 0), hex('#ffd9a0'), { droop: 0.55, fold: 0.5, w0: 0.8, w1: 1.1 });
  fb.gloss = 0.9; fb.blob([0.02, 0, 1.78], [0.15, 0.15, 0.13], hex('#f0c23b'), 8, 10);

  const blades = (nu: number, nv: number): Mesh[] => [0, 1].map((s) => {
    const b = new Build(); b.gloss = 0.25;
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + R(k, s) * 0.7; b.leaf([Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], a, 1.05 + R(k, s + 2) * 0.35, 0.65 + R(k, s + 7) * 0.65, 0.032, mix3(hex('#557a30'), hex('#9dbb4c'), R(k, s + 5)), hex('#b9d268'), { droop: 1, fold: 0.6, nu, nv, shape: (t) => 1 - t * 0.93 }); }
    return b.mesh(gl, 512);
  });

  const grass = blades(4, 2), grassLo = blades(2, 1);

  const fe = new Build(); fe.gloss = 0.3;
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + R(k, 1) * 0.4, L = 1.25 + R(k, 2) * 0.5;
    const at = (t: number): V3 => [Math.cos(a) * L * t, Math.sin(a) * L * t, Math.sin(t * 2.3) * 0.62];
    fe.tube([at(0), at(0.35), at(0.7), at(1)], [0.02, 0.016, 0.01, 0.003], hex('#4d6a2a'), 3, [0, 0.35, 0.7, 1]);
    for (let j = 1; j < 11; j++) for (const s of [-1, 1]) { const t = j / 11, w = Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)); fe.leaf(at(t), a + s * 1.15, 0.05, 0.36 * w, 0.055, mix3(hex('#4f7a30'), hex('#86ad45'), t), hex('#a4c55a'), { droop: 0.4, nu: 2, nv: 2, w0: t, w1: t }); }
  }
  const fl = new Build(); fl.gloss = 0.3;
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + R(k, 1) * 0.4, L = 1.25 + R(k, 2) * 0.5;
    const at = (t: number): V3 => [Math.cos(a) * L * t, Math.sin(a) * L * t, Math.sin(t * 2.3) * 0.62];
    for (let j = 0; j < 6; j++) for (const s of [-1, 1]) { const t = (j + 0.8) / 6.4, w = Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)); fl.leaf(at(t), a + s * 1.15, 0.05, 0.38 * w, 0.095, mix3(hex('#4b7230'), hex('#7da243'), t), hex('#a4c55a'), { droop: 0.4, nu: 1, nv: 2, w0: t, w1: t, shape: (q) => 1 - q * 0.9 }); }
  }
  const hl = new Build(); hl.gloss = 0.35;
  for (let k = 0; k < 7; k++) hl.leaf([0, 0, 0.03], k * 0.9, 0.32 + (k % 3) * 0.2, 0.55 + R(k, 6) * 0.35, 0.17, mix3(hex('#4f8038'), hex('#7ba643'), R(k, 8)), hex('#b4d070'), { droop: 0.7, fold: 0.35, nu: 3, nv: 2 });
  const ml = new Build(); ml.gloss = 0.35;
  for (const [x, y, k] of [[0, 0, 1], [0.32, 0.16, 0.62], [-0.18, 0.3, 0.48]]) ml.grid(3, 8, (u, v) => { const a = v * 6.2832, r = Math.sin(u * 1.62) * 0.27 * k; return [x + Math.cos(a) * r, y + Math.sin(a) * r, (0.52 + Math.cos(u * 1.62) * 0.2) * k]; }, (u) => mix3(hex('#d07a36'), hex('#a8482a'), u));
  const he = new Build(); he.gloss = 0.35;
  for (let k = 0; k < 7; k++) he.leaf([0, 0, 0.03], k * 0.9, 0.32 + (k % 3) * 0.2, 0.55 + R(k, 6) * 0.35, 0.17, mix3(hex('#4f8038'), hex('#7ba643'), R(k, 8)), hex('#b4d070'), { droop: 0.7, fold: 0.35, nu: 5, nv: 4 });

  const dead = [hex('#8a5a30'), hex('#6d4a30'), hex('#a8743c')].map((c, s) => {
    const b = new Build(); b.gloss = 0.12;
    b.leaf([-0.6, 0, 0.05], 0, 0.22 + s * 0.09, 1.25, 0.34, c, hex('#c79a5c'), { droop: 0.55 + s * 0.2, fold: 0.38, nu: 9, nv: 6, w0: 0.02, w1: 0.05 });
    b.tube([[-0.6, 0, 0.05], [-0.8, 0.05, 0.02]], [0.018, 0.012], hex('#5b3d25'), 4);
    return b.mesh(gl, 256);
  });

  const mu = new Build(); mu.gloss = 0.35;
  for (const [x, y, k] of [[0, 0, 1], [0.32, 0.16, 0.62], [-0.18, 0.3, 0.48]]) {
    mu.bone = 0;
    mu.tube([[x, y, -0.05], [x + 0.03, y, 0.3 * k], [x, y, 0.55 * k]], [0.07 * k, 0.05 * k, 0.045 * k], hex('#e6dcc0'), 8);
    mu.grid(8, 16, (u, v) => { const a = v * 6.2832, r = Math.sin(u * 1.62) * 0.27 * k; return [x + Math.cos(a) * r, y + Math.sin(a) * r, (0.52 + Math.cos(u * 1.62) * 0.2) * k]; }, (u, v) => (u < 0.85 && Math.sin(v * 31 + u * 14) * Math.sin(u * 22) > 0.72 ? hex('#f3e3c0') : mix3(hex('#d07a36'), hex('#a8482a'), u)));
  }
  const pe = new Build(); pe.gloss = 0.3; pe.blob([0, 0, 0.05], [0.16, 0.12, 0.1], hex('#8b8274'), 6, 8, (t, a) => 1 + 0.15 * Math.sin(a * 2 + t * 3));
  const tw = new Build(); tw.gloss = 0.1;
  tw.tube([[-1, 0, 0.05], [-0.3, 0.09, 0.09], [0.4, -0.03, 0.08], [1, 0.1, 0.05]], [0.05, 0.045, 0.036, 0.018], hex('#6e4f35'), 6);
  tw.tube([[0.1, 0.02, 0.08], [0.4, 0.3, 0.13], [0.55, 0.52, 0.1]], [0.03, 0.022, 0.008], hex('#6e4f35'), 5);

  const f0 = new Build(); f0.gloss = 0.9;
  for (let k = 0; k < 40; k++) { const t = k / 40, z = 1 - 2 * (k + 0.5) / 40, r = Math.sqrt(1 - z * z), a = k * 2.39996; f0.blob([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.62 + z * 0.55], [0.21, 0.21, 0.2], mix3(hex('#6a2350'), hex('#b13a62'), R(k, 3) * (0.6 + t * 0.4)), 5, 7); }
  const f1 = new Build(); f1.gloss = 0.55;
  f1.blob([0, 0, 0.6], [0.95, 0.72, 0.66], (t, a) => mix3(mix3(hex('#e08a2c'), hex('#c24a28'), 0.5 + 0.5 * Math.sin(a + t)), hex('#f2c14a'), Math.max(0, t) * 0.6), 16, 20, (t) => 1 - 0.2 * t);
  f1.gloss = 0.9; f1.grid(5, 14, (u, v) => { const a = v * 6.2832, r = 0.4 * Math.sin(u * 1.6); return [0.55 + Math.cos(a) * r * 0.55, 0.1 + Math.sin(a) * r, 1.12 + Math.cos(u * 1.6) * 0.06 - r * r * 0.65]; }, (u) => mix3(hex('#ffe1a0'), hex('#f0a050'), u));
  f1.tube([[-0.9, 0, 0.6], [-1.15, 0.1, 0.8]], [0.05, 0.03], hex('#5b4a2c'), 5);
  const f2 = new Build(); f2.gloss = 0.35;
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 0.24 * Math.sqrt(k); f2.blob([Math.cos(a) * r, Math.sin(a) * r, 0.16 + R(k, 1) * 0.16], [0.25, 0.16, 0.14], (t) => mix3(hex('#d9b56a'), hex('#8c5a2c'), Math.max(0, -t)), 7, 8, (t) => 1 - 0.35 * t); }

  const mo = new Build(); mo.gloss = 0.05;
  mo.grid(18, 40, (u, v) => {
    const a = v * 6.2832, r = 0.22 + u * 1.9, n = valueNoise(Math.cos(a) * r * 3 + 20, Math.sin(a) * r * 3 + 20, 12), n2 = valueNoise(Math.cos(a) * r * 9 + 40, Math.sin(a) * r * 9 + 40, 13);
    const z = u < 0.28 ? -0.5 + (u / 0.28) * 1.25 : 0.75 * (1 - (u - 0.28) / 0.72) ** 1.5;
    return [Math.cos(a) * r, Math.sin(a) * r, z + (n - 0.5) * 0.2 + (n2 - 0.5) * 0.1 - (u > 0.97 ? 0.25 : 0)];
  }, (u, v) => mix3([0.05, 0.03, 0.02], mix3(hex('#4f3522'), hex('#94693f'), valueNoise(u * 40 + 7, v * 70, 14)), Math.min(1, Math.max(0, (u - 0.1) * 6))), () => 0, true, undefined, true);
  mo.grid(2, 18, (u, v) => [Math.cos(v * 6.2832) * 0.5 * u, Math.sin(v * 6.2832) * 0.5 * u, 0.16 + u * 0.12], (u) => [0.03 + u * 0.05, 0.02 + u * 0.03, 0.015 + u * 0.02], () => 0, true, undefined, true);
  // Pelotitas de tierra que las obreras sacan de la excavación.
  for (let k = 0; k < 190; k++) {
    const a = k * 2.39996, t = R(k, 21), r = 0.55 + Math.pow(t, 0.8) * 1.75, u = (r - 0.22) / 1.9, z = u < 0.28 ? 0.55 : u < 1 ? 0.75 * Math.pow(1 - (u - 0.28) / 0.72, 1.5) : 0, s = 0.05 + R(k, 22) * 0.075;
    mo.blob([Math.cos(a) * r, Math.sin(a) * r, z + s * 0.35], [s * 1.15, s, s * 0.85], mix3(hex('#6b472c'), hex('#b98a58'), R(k, 23)), 4, 6);
  }

  const ln = new Build(); ln.gloss = 0.4;
  // Hojas vivas curvadas y unidas por costuras de seda.
  ln.grid(14, 48, (u, v) => {
    const t = u * Math.PI, a = v * 6.28318, seam = Math.abs(((v * 6 + u * 0.7) % 1) - 0.5) * 2, k = (1 - 0.09 * seam ** 6) * (1 + 0.05 * Math.sin(a * 2 + u * 5));
    return [Math.cos(t) * 1.02, Math.sin(t) * Math.cos(a) * 0.68 * k, Math.sin(t) * Math.sin(a) * 0.62 * k];
  }, (u, v) => {
    const f = (v * 6 + u * 0.7) % 1, seam = Math.abs(f - 0.5) * 2, vein = Math.abs(f - 0.5) < 0.05 || (Math.abs(((u * 12 + Math.abs(f - 0.5) * 5) % 1) - 0.5) > 0.43) ? 0.35 : 0, leaf = mix3(mix3(hex('#4f7f2c'), hex('#93b84a'), R(Math.floor(v * 6 + u * 0.7), 3)), hex('#d3e29a'), vein);
    return mix3(leaf, hex('#f3efdf'), Math.max(0, Math.min(1, (seam - 0.7 + 0.12 * Math.sin(u * 60)) / 0.16)));
  });
  for (let k = 0; k < 16; k++) {
    const a = k * 2.4, z = -0.35 + ((k * 0.37) % 1) * 0.85, r = Math.sqrt(1 - z * z);
    ln.leaf([Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.52, z * 0.6], a + 1.9, 0.15, 1.05, 0.34, mix3(hex('#6d9a3a'), hex('#a3bf52'), R(k, 4)), hex('#e8ead0'), { droop: 0.8, fold: -0.25, nu: 6, nv: 4, w0: 0.1, w1: 0.2 });
  }
  const se = new Build(); se.gloss = 0.5; se.blob([0, 0, 0], [0.2, 0.15, 0.14], hex('#ffffff'), 6, 8);
  const cr = new Build(); cr.gloss = 0.5; cr.blob([0, 0, 0], [0.22, 0.17, 0.15], hex('#ffffff'), 5, 7, (t, a) => 1 + 0.25 * Math.sin(a * 3 + t * 5));
  // Fragmento de hoja con el borde semicircular que deja la mandíbula.
  const cu = new Build(); cu.gloss = 0.4;
  cu.grid(6, 5, (u, v) => { const s = v * 2 - 1, w = 0.36 * Math.sqrt(Math.max(0, 1 - (u * 1.02 - 0.05) ** 2 * 0.95)); return [s * w + 0.05 * u, 0.03 * Math.sin(s * 3) + 0.05 * u, u * 0.62]; }, (u, v) => mix3(mix3(hex('#7fae3e'), hex('#a9cf55'), u), hex('#d9ea9a'), Math.abs(v - 0.5) < 0.12 ? 0.7 : 0), () => 0.02, false);
  const dr = new Build(); dr.gloss = 1; dr.blob([0, 0, 0], [0.13, 0.13, 0.12], hex('#ffffff'), 7, 9);

  const eg = new Build(); eg.gloss = 0.7; eg.blob([0, 0, 0.09], [0.15, 0.09, 0.09], hex('#f4ecd8'), 7, 9);
  const la = new Build(); la.gloss = 0.55;
  la.grid(18, 12, (u, v) => { const a = v * 6.2832, t = u * 2 - 1, r = 0.17 * Math.sqrt(Math.max(0, 1 - t ** 4)) * (0.72 + 0.28 * Math.cos(u * 2.4 - 1.6)) * (1 + 0.09 * Math.cos(u * 62)); const an = (u - 0.5) * 2.3; return [Math.sin(an) * 0.33 + Math.sin(an) * Math.cos(a) * r, Math.cos(an) * 0.33 - 0.25 + Math.cos(an) * Math.cos(a) * r, 0.16 + Math.sin(a) * r]; }, (u) => mix3(hex('#f3e6cb'), hex('#d9b98f'), u > 0.93 ? 0.9 : 0.15 + 0.12 * Math.cos(u * 62)), () => 0);
  const pu = new Build(); pu.gloss = 0.35;
  pu.blob([0, 0, 0.13], [0.33, 0.13, 0.13], (t) => mix3(hex('#efe3c4'), hex('#cfae7c'), 0.5 + 0.35 * Math.sin(t * 24)), 14, 12);
  const fu = new Build(); fu.gloss = 0.12;
  for (let k = 0; k < 26; k++) {
    const a = k * 2.39996, r = 0.17 * Math.sqrt(k), z = 0.42 * (1 - (r / 1) ** 2);
    fu.blob([Math.cos(a) * r, Math.sin(a) * r, z * 0.6 + R(k, 2) * 0.1], [0.23, 0.22, 0.24], (t, an) => mix3(mix3(hex('#f1ecdf'), hex('#5f5a45'), Math.min(1, Math.max(0, 0.42 - Math.sin(an) * 0.62 + 0.2 * Math.sin(an * 5 + t * 9)))), hex('#8ea35a'), R(k, 5) > 0.72 ? 0.35 : 0), 7, 9, (t, an) => 1 + 0.2 * Math.sin(an * 4 + k) * Math.cos(t * 6));
  }
  const qu = new Build(); qu.grid(1, 1, (u, v) => [u * 2 - 1, v * 2 - 1, 0], () => [1, 1, 1], () => 0, false);

  return {
    rock, log: lb.mesh(gl, 16), shrub, flower: fb.mesh(gl, 24), grass, grassLo, fern: fe.mesh(gl, 128), herb: he.mesh(gl, 256), fernLo: fl.mesh(gl, 256), herbLo: hl.mesh(gl, 256), mushLo: ml.mesh(gl, 64), dead, mush: mu.mesh(gl, 64), pebble: pe.mesh(gl, 256), twig: tw.mesh(gl, 64),
    fruit: [f0, f1, f2].map((b) => b.mesh(gl, 16)), mound: mo.mesh(gl, 16), leafnest: ln.mesh(gl, 16), seed: se.mesh(gl, 128), crumb: cr.mesh(gl, 256), cut: cu.mesh(gl, 256), drop: dr.mesh(gl, 128),
    egg: eg.mesh(gl, 64), larva: la.mesh(gl, 64), pupa: pu.mesh(gl, 64), fungus: fu.mesh(gl, 64), quad: qu.mesh(gl, 1024),
  };
}
