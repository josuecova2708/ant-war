import { Build, hex, mix3 } from './gl.ts';
import type { GL, Mesh, V3 } from './gl.ts';
import type { SpeciesId } from '../sim/species.ts';

/**
 * Hormigas en espacio propio: x adelante, y al costado, z arriba, largo total cercano a 1.
 * Huesos: 0 cuerpo, 1 cabeza, 2 y 3 mandíbulas, 4 y 5 antenas, 6 gáster, 7 pintura de colonia, 8 a 15 patas.
 */
export const BONES = 16;

interface Morph {
  head: V3; headK: 'heart' | 'round' | 'square' | 'long';
  mes: V3; nodes: 1 | 2; gas: V3; gasLift: number;
  leg: number; thick: number; ant: number;
  mand: number; mandK: 'dentada' | 'hoz' | 'gruesa' | 'fina';
  spines?: number; sting?: number; hair?: number;
  cHead: string; cMes: string; cGas: string; cLeg: string; gloss: number; stripe?: string;
}

const M = (o: Partial<Morph> & Pick<Morph, 'cHead' | 'cMes' | 'cGas' | 'cLeg'>): Morph => ({
  head: [0.13, 0.12, 0.09], headK: 'round', mes: [0.17, 0.075, 0.08], nodes: 1, gas: [0.19, 0.13, 0.115], gasLift: 0,
  leg: 0.5, thick: 0.014, ant: 0.38, mand: 0.1, mandK: 'dentada', gloss: 0.5, ...o,
});

const ATTA = { cHead: '#a3472a', cMes: '#93402a', cGas: '#7c3524', cLeg: '#a5512f', gloss: 0.22, headK: 'heart' as const, nodes: 2 as const, spines: 1, leg: 0.6, hair: 1 };
const ECI = { cHead: '#4d2f1c', cMes: '#8a4c22', cGas: '#a8622a', cLeg: '#7a4622', gloss: 0.55, nodes: 2 as const, mes: [0.19, 0.06, 0.07] as V3, gas: [0.2, 0.095, 0.09] as V3, leg: 0.56, headK: 'long' as const };
const SOL = { cHead: '#b9502a', cMes: '#c0562c', cGas: '#4a1f16', cLeg: '#c46a3a', gloss: 0.85, nodes: 2 as const, leg: 0.42, thick: 0.015, ant: 0.32, mes: [0.15, 0.068, 0.075] as V3, gas: [0.2, 0.14, 0.125] as V3, hair: 1 };
const PAR = { cHead: '#3a2019', cMes: '#331b16', cGas: '#40221a', cLeg: '#3d211a', gloss: 0.42, nodes: 1 as const, mes: [0.18, 0.082, 0.09] as V3, gas: [0.235, 0.115, 0.115] as V3, leg: 0.52, thick: 0.021, ant: 0.42, mand: 0.13, mandK: 'gruesa' as const, sting: 1, hair: 1 };
const OEC = { cHead: '#d07a2c', cMes: '#cf7a2e', cGas: '#c98a35', cLeg: '#d58d3e', gloss: 0.62, nodes: 1 as const, mes: [0.18, 0.052, 0.065] as V3, gas: [0.15, 0.1, 0.1] as V3, gasLift: 0.5, leg: 0.72, thick: 0.011, ant: 0.56, stripe: '#9db24a' };

export const MORPHS: Record<SpeciesId, { castes: Morph[]; queen: Morph }> = {
  atta: {
    castes: [M({ ...ATTA, head: [0.13, 0.145, 0.1] }), M({ ...ATTA, head: [0.185, 0.23, 0.15], mand: 0.15, mandK: 'gruesa', gas: [0.15, 0.105, 0.1], leg: 0.52, thick: 0.017, cHead: '#b0502c' }), M({ ...ATTA, head: [0.13, 0.125, 0.1], leg: 0.48, gas: [0.18, 0.13, 0.12], cHead: '#b8683f', cMes: '#ad6240', cGas: '#a35b3b' })],
    queen: M({ ...ATTA, head: [0.12, 0.13, 0.1], mes: [0.2, 0.125, 0.13], gas: [0.27, 0.2, 0.19], leg: 0.46, thick: 0.018 }),
  },
  eciton: {
    castes: [M(ECI), M({ ...ECI, head: [0.17, 0.155, 0.125], cHead: '#d9b277', mand: 0.36, mandK: 'hoz', headK: 'round', leg: 0.6 }), M({ ...ECI, leg: 0.68, head: [0.14, 0.11, 0.09], cGas: '#8a4f25' })],
    queen: M({ ...ECI, mes: [0.16, 0.08, 0.09], gas: [0.36, 0.175, 0.165], leg: 0.42, cGas: '#8c4a24' }),
  },
  solenopsis: {
    castes: [M(SOL), M({ ...SOL, head: [0.155, 0.155, 0.12], headK: 'square', mand: 0.11, mandK: 'gruesa' })],
    queen: M({ ...SOL, mes: [0.19, 0.115, 0.125], gas: [0.27, 0.185, 0.175], leg: 0.38 }),
  },
  paraponera: {
    castes: [M(PAR), M({ ...PAR, head: [0.15, 0.145, 0.11], mand: 0.16, cHead: '#4a261b' })],
    queen: M({ ...PAR, mes: [0.2, 0.1, 0.11], gas: [0.27, 0.145, 0.14], leg: 0.5 }),
  },
  oecophylla: {
    castes: [M(OEC), M({ ...OEC, head: [0.145, 0.14, 0.1], mand: 0.13, cHead: '#c2632a' }), M({ ...OEC, leg: 0.55, ant: 0.42, cHead: '#dca04f', cMes: '#dda251', cGas: '#d8b063' })],
    queen: M({ ...OEC, mes: [0.19, 0.115, 0.125], gas: [0.29, 0.19, 0.18], gasLift: 0.05, leg: 0.52, thick: 0.016, cHead: '#7d8a45', cMes: '#8a934a', cGas: '#93a052', cLeg: '#b98a4a', stripe: '#6f8038' }),
  },
};

export interface AntModel { hi: Mesh; mid: Mesh; far: Mesh; pivots: Float32Array }

function body(b: Build, m: Morph, lod: number): Float32Array {
  const piv = new Float32Array(BONES * 3), set = (i: number, p: V3): void => { piv.set(p, i * 3); };
  const q = lod === 0 ? 16 : lod === 1 ? 8 : 5;
  const cH = hex(m.cHead), cM = hex(m.cMes), cG = hex(m.cGas), cL = hex(m.cLeg);
  const dark = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
  const Z = 0.17;
  const mesX = 0.03, hx = mesX + m.mes[0] + m.head[0] * 0.82, petX = mesX - m.mes[0] - 0.035;
  const gx = petX - (m.nodes === 2 ? 0.1 : 0.05) - m.gas[0] * 0.86;

  b.gloss = m.gloss; b.bone = 0;
  // Mesosoma: dos lóbulos con sutura.
  b.blob([mesX, 0, Z], m.mes, (t) => mix3(dark(cM, 0.8), cM, 0.5 + 0.5 * Math.abs(Math.sin(t * 4))), q, q, (t) => 0.8 + 0.3 * Math.max(0, t) - 0.18 * Math.exp(-((t + 0.1) ** 2) * 30));
  if (lod < 2) {
    b.blob([petX, 0, Z - 0.01], [0.032, 0.034, 0.052], dark(cM, 0.92), q >> 1, q >> 1);
    if (m.nodes === 2) b.blob([petX - 0.06, 0, Z - 0.01], [0.034, 0.042, 0.048], dark(cM, 0.85), q >> 1, q >> 1);
  }
  if (m.spines && lod < 2) for (const s of [-1, 1]) for (const [x, h] of [[0.12, 0.06], [0.02, 0.05], [-0.12, 0.075]]) {
    b.tube([[mesX + x, s * m.mes[1] * 0.45, Z + m.mes[2] * 0.65], [mesX + x - 0.02, s * (m.mes[1] * 0.6 + h * 0.4), Z + m.mes[2] * 0.7 + h]], [0.014, 0.001], dark(cM, 0.7), 4);
  }
  // Punto de pintura sobre el dorso, como marcan las investigadoras a sus hormigas.
  b.bone = 7;
  b.blob([mesX + m.mes[0] * 0.3, 0, Z + m.mes[2] * (lod === 2 ? 0.75 : 0.93)], lod === 2 ? [m.mes[0] * 0.9, m.mes[1] * 1.1, 0.05] : [0.055, m.mes[1] * 0.62, 0.018], [1, 1, 1], lod === 0 ? 8 : 4, lod === 0 ? 8 : 5);

  // Gáster con bandas.
  b.bone = 6; set(6, [petX - 0.03, 0, Z]);
  const lift = m.gasLift, gz = Z + 0.005 + Math.sin(lift) * m.gas[0] * 0.8;
  const st = m.stripe ? hex(m.stripe) : null;
  b.blob([gx + (1 - Math.cos(lift)) * m.gas[0], 0, gz], m.gas, (t, a) => {
    const band = 0.5 + 0.5 * Math.cos((t + 1) * 8.5);
    let c = mix3(dark(cG, 0.66), cG, Math.min(1, band * 1.4));
    if (st) c = mix3(c, st, 0.55 * Math.max(0, Math.sin(a)) + 0.15);
    return c;
  }, q + 2, q, (t) => 1 - 0.13 * Math.max(0, -t) + (t > 0.55 ? -(t - 0.55) * 0.35 : 0), -lift);
  if (m.sting && lod < 2) b.tube([[gx - m.gas[0] * 0.95, 0, Z - 0.01], [gx - m.gas[0] - 0.07, 0, Z - 0.035]], [0.014, 0.002], [0.75, 0.5, 0.25], 4);

  // Cabeza.
  b.bone = 1; set(1, [mesX + m.mes[0], 0, Z]);
  const H = m.head;
  b.blob([hx, 0, Z - 0.012], H, (t, a) => mix3(cH, dark(cH, 0.72), 0.25 + 0.4 * Math.max(0, t) - 0.2 * Math.sin(a)), q, q + (lod ? 0 : 2), (t, a) => {
    if (m.headK === 'heart') { const back = Math.max(0, -t); return 0.95 + back * 0.55 - Math.pow(Math.max(0, -Math.cos(2 * a)), 1) * back * 0.25 - Math.max(0, t) * 0.16; }
    if (m.headK === 'square') return 1 + 0.3 * Math.abs(t) * (t < 0.7 ? 1 : 0.6);
    if (m.headK === 'long') return 0.98 - 0.1 * t;
    return 1 - 0.12 * t;
  });
  if (m.headK === 'heart' && lod < 2) for (const s of [-1, 1]) b.blob([hx - H[0] * 0.52, s * H[1] * 0.5, Z + 0.005], [H[0] * 0.5, H[1] * 0.48, H[2] * 0.85], cH, q >> 1, q >> 1);
  if (lod < 2) {
    const g = b.gloss; b.gloss = 1;
    const eye = m.mandK === 'hoz' || m.headK === 'long' ? 0.35 : 1;
    for (const s of [-1, 1]) b.blob([hx + H[0] * 0.12, s * H[1] * 0.87, Z + H[2] * 0.28], [0.026 * eye + 0.006, 0.014, 0.022 * eye + 0.006], [0.05, 0.035, 0.03], 6, 6);
    b.gloss = g;
  }
  if (m.spines && lod === 0) for (const s of [-1, 1]) b.tube([[hx - H[0] * 0.72, s * H[1] * 0.62, Z + H[2] * 0.3], [hx - H[0] * 1.05, s * H[1] * 0.82, Z + H[2] * 0.62]], [0.013, 0.001], dark(cH, 0.7), 4);

  // Mandíbulas.
  const mx = hx + H[0] * 0.86, cm = mix3(dark(cH, 0.55), [0.16, 0.07, 0.04], 0.5);
  for (const [bi, s] of [[2, 1], [3, -1]] as const) {
    b.bone = bi; const py = s * H[1] * 0.42;
    set(bi, [mx, py, Z - 0.03]);
    if (lod === 2) { if (m.mandK === 'hoz') b.tube([[mx, py, Z], [mx + m.mand * 0.6, py * 1.6, Z], [mx + m.mand, py * 0.3, Z]], [0.02, 0.016, 0.004], cH, 3); continue; }
    const L = m.mand, z = Z - 0.035;
    if (m.mandK === 'hoz') b.tube([[mx - 0.02, py, z], [mx + L * 0.35, py + s * 0.055, z - 0.01], [mx + L * 0.75, py + s * 0.035, z - 0.02], [mx + L, py - s * 0.03, z - 0.03], [mx + L * 1.05, py - s * 0.08, z - 0.03]], [0.026, 0.021, 0.016, 0.01, 0.002], (t) => mix3(cH, [0.32, 0.13, 0.05], t), lod ? 4 : 6);
    else {
      const w = m.mandK === 'gruesa' ? 0.036 : m.mandK === 'fina' ? 0.018 : 0.027;
      b.tube([[mx - 0.02, py, z], [mx + L * 0.4, py + s * 0.024, z], [mx + L * 0.8, py - s * 0.006, z], [mx + L, py - s * H[1] * 0.36, z]], [w, w * 0.95, w * 0.75, 0.003], cm, lod ? 4 : 6, undefined, 0.55);
      if (lod === 0) for (let k = 0; k < 4; k++) { const f = 0.45 + k * 0.14; b.tube([[mx + L * f, py - s * 0.004, z], [mx + L * (f + 0.03), py - s * (0.03 + w * 0.6), z]], [0.009, 0.001], dark(cm, 0.7), 3); }
    }
  }
  // Antenas acodadas: escapo y funículo.
  for (const [bi, s] of [[4, 1], [5, -1]] as const) {
    b.bone = bi;
    const p: V3 = [hx + H[0] * 0.55, s * H[1] * 0.38, Z + H[2] * 0.35];
    set(bi, p);
    if (lod === 2) continue;
    const A = m.ant, e: V3 = [p[0] + A * 0.2, p[1] + s * A * 0.4, p[2] + A * 0.2], t1: V3 = [e[0] + A * 0.32, e[1] + s * A * 0.06, e[2] - A * 0.12], t2: V3 = [e[0] + A * 0.56, e[1] - s * A * 0.03, e[2] - A * 0.3];
    const r = 0.0105 * (0.7 + m.thick * 20);
    b.tube([p, e], [r, r * 0.95], cL, lod ? 3 : 5, [0, 0.4]);
    if (lod === 0) b.blob(e, [r * 1.25, r * 1.25, r * 1.25], cL, 4, 5);
    b.tube(lod ? [e, t2] : [e, t1, t2], lod ? [r, r * 1.1] : [r * 0.85, r * 1.05, r * 1.3], mix3(cL, cH, 0.4), lod ? 3 : 5, lod ? [0.4, 1] : [0.4, 0.7, 1]);
  }
  // Seis patas: coxa, fémur, tibia, tarso.
  const spread = [0.72, 0.02, -0.78];
  for (let k = 0; k < 6; k++) {
    const s = k % 2 ? -1 : 1, row = k >> 1, a = spread[row];
    b.bone = 8 + k;
    const p: V3 = [mesX + [0.1, 0, -0.1][row] * (m.mes[0] / 0.17), s * m.mes[1] * 0.62, Z - 0.035];
    set(8 + k, p);
    const L = m.leg * [0.88, 0.94, 1.12][row], dx = Math.sin(a), dy = Math.cos(a) * s;
    const knee: V3 = [p[0] + dx * L * 0.42, p[1] + dy * L * 0.42, Z + L * 0.2];
    const ank: V3 = [p[0] + dx * L * 0.78, p[1] + dy * L * 0.78, 0.035];
    const toe: V3 = [p[0] + dx * L * 0.98 + 0.012, p[1] + dy * L * 0.98, 0.006];
    const r = m.thick, d = dark(cL, 0.82);
    if (lod === 2) { b.tube([p, knee, toe], [r * 1.9, r * 1.6, r * 0.9], d, 3, [0, 0.45, 1]); continue; }
    if (lod === 0) b.blob([p[0] + dx * 0.02, p[1] + dy * 0.02, p[2]], [r * 2, r * 1.8, r * 1.8], dark(cM, 0.85), 5, 6);
    b.tube(lod ? [p, knee] : [p, [p[0] + dx * L * 0.2, p[1] + dy * L * 0.2, Z + L * 0.075], knee], lod ? [r * 1.2, r] : [r, r * 1.5, r * 0.95], cL, lod ? 3 : 6, lod ? [0, 0.45] : [0, 0.22, 0.45]);
    if (lod === 0) b.blob(knee, [r * 1.15, r * 1.15, r * 1.15], d, 4, 5);
    b.tube(lod ? [knee, toe] : [knee, [(knee[0] + ank[0]) / 2, (knee[1] + ank[1]) / 2, (knee[2] + ank[2]) / 2 + 0.006], ank, toe], lod ? [r, r * 0.5] : [r * 0.9, r * 1.05, r * 0.7, r * 0.42], (t) => mix3(cL, d, t), lod ? 3 : 5, lod ? [0.45, 1] : [0.45, 0.65, 0.85, 1]);
    if (lod === 0) for (const f of [-1, 1]) b.tube([toe, [toe[0] + dx * 0.018 - f * dy * 0.012, toe[1] + dy * 0.018 + f * dx * 0.012, 0]], [r * 0.35, 0.001], d, 3, [1, 1]);
  }
  // Pelos finos, solo de cerca.
  if (m.hair && lod === 0) {
    for (let k = 0; k < 34; k++) {
      const t = ((k * 0.618) % 1) * 1.7 - 0.85, a = 0.5 + ((k * 0.381) % 1) * 2.1, sr = Math.sqrt(1 - t * t);
      b.bone = 6;
      const n: V3 = [t * 0.4, Math.cos(a) * sr, Math.sin(a) * sr];
      const o: V3 = [gx + t * m.gas[0], n[1] * m.gas[1] * 0.97, gz + n[2] * m.gas[2] * 0.97];
      b.tube([o, [o[0] + n[0] * 0.03 - 0.018, o[1] + n[1] * 0.034, o[2] + n[2] * 0.034]], [0.0022, 0.0004], [0.85, 0.62, 0.4], 3);
    }
  }
  return piv;
}

export function antModel(gl: GL, m: Morph): AntModel {
  const mk = (lod: number, cap: number): [Mesh, Float32Array] => { const b = new Build(), p = body(b, m, lod); return [b.mesh(gl, cap), p]; };
  const [hi, pivots] = mk(0, 64), [mid] = mk(1, 512), [far] = mk(2, 512);
  return { hi, mid, far, pivots };
}

// ---------- Presas ----------
export function preyMesh(gl: GL, kind: string): { mesh: Mesh; pivots: Float32Array } {
  const b = new Build(), piv = new Float32Array(BONES * 3);
  const leg = (k: number, p: V3, knee: V3, toe: V3, r: number, c: V3): void => {
    b.bone = 8 + k; piv.set(p, (8 + k) * 3);
    b.tube([p, knee, toe], [r * 1.3, r, r * 0.35], c, 5, [0, 0.45, 1]);
  };
  if (kind === 'oruga') {
    const g = hex('#8fb544'), y = hex('#e5cf57'), dk = hex('#39491f');
    b.gloss = 0.45;
    for (let s = 0; s < 11; s++) {
      const x = -0.46 + s * 0.092, r = 0.082 - Math.abs(s - 5) * 0.004;
      b.bone = 0;
      b.blob([x, 0, r + 0.01], [0.062, r, r], (t, a) => (Math.abs(Math.sin(a) - 0.15) < 0.2 ? y : Math.abs(t) > 0.75 ? dk : g), 7, 12);
      for (const q of [-1, 1]) if (s !== 0) b.blob([x, q * r * 0.7, 0.02], [0.02, 0.016, 0.025], dk, 4, 5);
      for (const q of [-1, 0, 1]) b.tube([[x, q * 0.05, r * 1.85], [x - 0.02, q * 0.1, r * 2.5]], [0.005, 0.0008], [0.95, 0.9, 0.7], 3);
    }
    b.blob([0.53, 0, 0.085], [0.06, 0.075, 0.07], hex('#c3702d'), 8, 10);
  } else if (kind === 'escarabajo') {
    const e = hex('#1f5a4c'), v = hex('#2f8a63'), k = hex('#1c1a22');
    b.gloss = 1;
    b.blob([-0.1, 0, 0.17], [0.36, 0.245, 0.2], (t, a) => (Math.abs(Math.cos(a)) < 0.06 && Math.sin(a) > 0 ? k : mix3(e, v, 0.5 + 0.5 * Math.sin(t * 20))), 18, 22, (t) => 1 + 0.12 * t);
    b.blob([0.28, 0, 0.16], [0.13, 0.2, 0.15], mix3(e, k, 0.35), 9, 14);
    b.blob([0.42, 0, 0.13], [0.08, 0.1, 0.08], k, 8, 10);
    b.tube([[0.46, 0, 0.17], [0.56, 0, 0.24], [0.6, 0, 0.34]], [0.03, 0.02, 0.003], k, 6);
    for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1, r = i >> 1, x = [0.22, 0.03, -0.2][r], a = [0.7, 0.05, -0.7][r]; leg(i, [x, s * 0.15, 0.1], [x + Math.sin(a) * 0.2, s * (0.15 + Math.cos(a) * 0.17), 0.18], [x + Math.sin(a) * 0.4, s * (0.15 + Math.cos(a) * 0.32), 0.005], 0.02, k); }
  } else if (kind === 'saltamontes') {
    const g = hex('#7fa03a'), d = hex('#4d6a26'), t = hex('#c99a4e');
    b.gloss = 0.5;
    b.blob([-0.1, 0, 0.17], [0.38, 0.075, 0.085], (u) => mix3(g, d, 0.5 + 0.5 * Math.sin(u * 22)), 16, 12, (u) => 1 + 0.25 * u);
    b.blob([0.23, 0, 0.19], [0.12, 0.085, 0.1], d, 9, 12);
    b.blob([0.37, 0, 0.2], [0.065, 0.065, 0.095], g, 8, 10);
    for (const s of [-1, 1]) {
      b.gloss = 1; b.blob([0.39, s * 0.055, 0.25], [0.028, 0.02, 0.034], [0.2, 0.08, 0.05], 6, 6); b.gloss = 0.4;
      b.tube([[0.41, s * 0.03, 0.27], [0.58, s * 0.12, 0.36], [0.72, s * 0.2, 0.32]], [0.007, 0.005, 0.002], t, 4);
      b.leaf([0.18, s * 0.055, 0.25], Math.PI - s * 0.06, 0.02, 0.72, 0.05, t, d, { droop: 0.08, fold: 0, nu: 6, nv: 2 });
      const i = s > 0 ? 0 : 1;
      leg(i, [0.24, s * 0.06, 0.13], [0.34, s * 0.17, 0.2], [0.42, s * 0.25, 0.005], 0.013, g);
      leg(2 + i, [0.12, s * 0.06, 0.13], [0.12, s * 0.2, 0.2], [0.1, s * 0.3, 0.005], 0.013, g);
      leg(4 + i, [0.02, s * 0.07, 0.16], [-0.32, s * 0.16, 0.4], [-0.5, s * 0.22, 0.005], 0.024, mix3(g, t, 0.4));
    }
  } else {
    const c = hex('#6b5138'), d = hex('#33261c'), l = hex('#b99667');
    b.gloss = 0.18;
    b.blob([-0.2, 0, 0.2], [0.24, 0.185, 0.17], (t, a) => (Math.sin(a) > 0.4 && Math.sin(t * 9 + Math.abs(Math.cos(a)) * 5) > 0.3 ? l : c), 14, 18);
    b.blob([0.12, 0, 0.17], [0.16, 0.13, 0.1], (_t, a) => (Math.abs(Math.cos(a)) < 0.25 ? l : d), 10, 14);
    b.gloss = 1;
    for (const [y, z, r] of [[0.03, 0.245, 0.022], [-0.03, 0.245, 0.022], [0.075, 0.23, 0.014], [-0.075, 0.23, 0.014]]) b.blob([0.24, y, z - 0.01], [r, r, r], [0.04, 0.03, 0.05], 6, 6);
    b.gloss = 0.4;
    for (const s of [-1, 1]) b.tube([[0.25, s * 0.04, 0.16], [0.33, s * 0.05, 0.12], [0.35, s * 0.03, 0.03]], [0.034, 0.028, 0.004], d, 6);
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? -1 : 1, r = i >> 1, a = [0.95, 0.35, -0.3, -0.95][r], L = [0.62, 0.56, 0.56, 0.68][r], p: V3 = [0.12 + Math.sin(a) * 0.08, s * 0.09, 0.15];
      leg(i, p, [p[0] + Math.sin(a) * L * 0.45, p[1] + s * Math.cos(a) * L * 0.45, 0.36], [p[0] + Math.sin(a) * L, p[1] + s * Math.cos(a) * L, 0.005], 0.021, i % 4 < 2 ? c : mix3(c, d, 0.4));
    }
  }
  return { mesh: b.mesh(gl, 24), pivots: piv };
}
