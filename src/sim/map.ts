import { Rng, clamp, fbm, len, smooth, dcos, dsin, PI, TAU } from './math.ts';
import type { FoodKind } from './species.ts';

export type Biome = 'selva' | 'ribera' | 'claro';
export const BIOMES: Biome[] = ['selva', 'ribera', 'claro'];
export const BIOME_NAMES: Record<Biome, string> = { selva: 'Selva umbría', ribera: 'Ribera', claro: 'Claro seco' };

export type PropKind = 'roca' | 'tronco' | 'arbusto' | 'flor';
export interface Prop { kind: PropKind; x: number; y: number; r: number; rot: number; v: number }

export interface Source {
  kind: FoodKind;
  x: number; y: number;
  amount: number; max: number;
  /** Unidades por segundo que se regeneran. */
  regen: number;
  /** Radio al que se percibe. */
  r: number;
  /** Mapa de bits de colonias que la descubrieron. */
  seen: number;
  prop: number;
  /** Variante visual. */
  v: number;
}

export interface MapData {
  seed: number;
  biome: Biome;
  n: number;
  height: Float32Array;
  /** 1 = obstáculo sólido. */
  block: Uint8Array;
  baseWater: number;
  floodWater: number;
  nests: { x: number; y: number }[];
  props: Prop[];
  sources: Source[];
}

export const MAP_N = 144;

export function heightAt(m: { n: number; height: Float32Array }, x: number, y: number): number {
  const n = m.n;
  const gx = clamp(x - 0.5, 0, n - 1.001), gy = clamp(y - 0.5, 0, n - 1.001);
  const xi = gx | 0, yi = gy | 0, fx = gx - xi, fy = gy - yi, i = yi * n + xi, h = m.height;
  return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fy) + (h[i + n] * (1 - fx) + h[i + n + 1] * fx) * fy;
}

/** Genera un mapa con simetría de medio giro: el azar decide el terreno, no quién sale favorecido. */
export function generateMap(seed: number, biome: Biome, players: number): MapData {
  const n = MAP_N, rng = new Rng(seed * 7 + 13);
  const height = new Float32Array(n * n), block = new Uint8Array(n * n);
  const baseWater = 1.2, floodWater = biome === 'claro' ? 1.75 : 2.1;
  const c = n / 2;
  const a0 = rng.range(-0.25, 0.25) + PI * 0.75;
  const nests: { x: number; y: number }[] = [];
  const R = n * 0.355;
  const order = [0, 2, 1, 3];
  for (let i = 0; i < Math.max(2, players); i++) {
    const a = a0 + (order[i] * TAU) / 4;
    nests.push({ x: c + dcos(a) * R * 1.05, y: c + dsin(a) * R });
  }
  const ax = dcos(a0), ay = dsin(a0);
  const wob = rng.range(0, TAU), wobA = rng.range(6, 10);
  const lowBias = biome === 'claro' ? 0.75 : biome === 'ribera' ? 0.35 : 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = 0.036;
    const h1 = fbm(x * s, y * s, seed, 4), h2 = fbm((n - 1 - x) * s, (n - 1 - y) * s, seed, 4);
    const w = (h1 + h2) * 0.5;
    let h = 2.55 + lowBias + (w - 0.5) * (biome === 'claro' ? 7 : 10.5);
    if (biome === 'ribera') {
      const dx = x + 0.5 - c, dy = y + 0.5 - c;
      const along = -dx * ay + dy * ax, across = dx * ax + dy * ay;
      const mid = dsin(along * 0.05 + wob) * wobA * (along >= 0 ? 1 : 1);
      const mid2 = -dsin(-along * 0.05 + wob) * wobA;
      const d = Math.abs(across - (mid + mid2) * 0.5);
      const wide = 9.5;
      const bed = 0.1 + smooth(wide * 0.45, wide * 1.5, d) * 3.4;
      const fordD = Math.min(Math.abs(Math.abs(along) - 33), 99);
      // El vado se ensancha hacia las orillas: las pozas terminan redondeadas.
      const bank = Math.min(1.4, d / wide), ford = 1 - smooth(2.2, 9, fordD - bank * bank * 5 + (h1 - 0.5) * 9 + (h2 - 0.5) * 9);
      const isle = 1 - smooth(4.2, 8, len(along, across - (mid + mid2) * 0.5));
      h = Math.min(Math.max(h, 2.3), Math.max(bed, ford * 1.62, isle * 2.7) + (w - 0.5) * 0.4);
    }
    for (const p of nests) {
      const d = len(x + 0.5 - p.x, y + 0.5 - p.y);
      const k = 1 - smooth(6, 17, d);
      if (k > 0) h = h * (1 - k) + (3.9 + (1 - smooth(0, 3.4, d)) * 0.7) * k;
    }
    const e = Math.min(x, y, n - 1 - x, n - 1 - y);
    h += (1 - smooth(0, 7, e)) * 2.2;
    height[y * n + x] = clamp(h, 0, 7.5);
  }
  const m: MapData = { seed, biome, n, height, block, baseWater, floodWater, nests, props: [], sources: [] };
  connect(m);
  placeProps(m, rng);
  return m;
}

/** Garantiza que se pueda caminar entre todos los nidos con el agua en su nivel normal. */
function connect(m: MapData): void {
  const { n, height, nests, baseWater } = m;
  for (let i = 1; i < nests.length; i++) {
    const seen = flood(m, nests[0].x, nests[0].y);
    const t = nests[i];
    if (seen[(t.y | 0) * n + (t.x | 0)]) continue;
    const s = nests[0], d = len(t.x - s.x, t.y - s.y);
    for (let k = 0; k <= d; k += 0.5) {
      const bx = s.x + ((t.x - s.x) * k) / d + dsin(k * 0.12) * 5 * dsin((PI * k) / d), by = s.y + ((t.y - s.y) * k) / d;
      for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
        const x = (bx + ox) | 0, y = (by + oy) | 0;
        if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
        const lift = baseWater + 0.42 * (1 - len(ox, oy) / 5);
        const j = y * n + x;
        if (height[j] < lift) height[j] = lift;
      }
    }
  }
}

function flood(m: MapData, sx: number, sy: number): Uint8Array {
  const { n, height, block, baseWater } = m;
  const seen = new Uint8Array(n * n), q = [(sy | 0) * n + (sx | 0)];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop()!, x = i % n, y = (i / n) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy, j = Y * n + X;
      if (X < 1 || Y < 1 || X >= n - 1 || Y >= n - 1 || seen[j] || block[j] || height[j] < baseWater) continue;
      seen[j] = 1; q.push(j);
    }
  }
  return seen;
}

export function newSource(kind: FoodKind, x: number, y: number, max: number, regen: number, prop = -1, v = 0): Source {
  return { kind, x, y, amount: max, max, regen, r: kind === 'fruta' ? 4.5 : 3.6, seen: 0, prop, v };
}

function placeProps(m: MapData, rng: Rng): void {
  const { n, props, sources, nests, biome } = m;
  const free = (x: number, y: number, r: number, minH: number): boolean => {
    if (x < 6 || y < 6 || x > n - 6 || y > n - 6) return false;
    if (heightAt(m, x, y) < minH) return false;
    for (const p of nests) if (len(p.x - x, p.y - y) < 10 + r) return false;
    for (const p of props) if (len(p.x - x, p.y - y) < p.r + r + 2.2) return false;
    for (const s of sources) if (len(s.x - x, s.y - y) < 6 + r) return false;
    return true;
  };
  /** Coloca una pareja simétrica; el punto puede pedirse cerca de un nido. */
  const pair = (r: number, minH: number, near: number, put: (x: number, y: number, k: number) => void, far = 999): boolean => {
    for (let t = 0; t < 60; t++) {
      let x: number, y: number;
      if (near > 0) {
        const p = nests[0], a = rng.range(0, TAU), d = rng.range(near, near + 9);
        x = p.x + dcos(a) * d; y = p.y + dsin(a) * d;
      } else { x = rng.range(8, n - 8); y = rng.range(8, n - 8); }
      if (len(x - n / 2, y - n / 2) > far) continue;
      if (free(x, y, r, minH) && free(n - x, n - y, r, minH) && len(x - n / 2, y - n / 2) > r + 3) {
        put(x, y, 0); put(n - x, n - y, 1);
        return true;
      }
    }
    return false;
  };
  const dry = m.floodWater + 0.12;
  const shrub = (x: number, y: number): void => {
    props.push({ kind: 'arbusto', x, y, r: 1, rot: rng.range(0, TAU), v: rng.next() });
    sources.push(newSource('follaje', x, y, 130, 0.42, props.length - 1));
    stamp(m, x, y, 0.8);
  };
  const flower = (x: number, y: number): void => {
    props.push({ kind: 'flor', x, y, r: 0.5, rot: rng.range(0, TAU), v: rng.next() });
    sources.push(newSource('nectar', x, y, 34, 0.3, props.length - 1));
  };
  const fruit = (x: number, y: number): void => { sources.push(newSource('fruta', x, y, 85 + rng.int(40), 0, -1, rng.int(3))); };

  pair(1.5, dry, 13, shrub);
  pair(1.5, dry, 21, shrub);
  pair(1, dry, 15, flower);
  pair(1.5, dry, 17, fruit);
  if (nests.length > 2) {
    const keep = nests.slice();
    for (const k of [2, 3]) if (keep[k]) for (const [f, d] of [[shrub, 13], [flower, 16], [fruit, 17]] as const) {
      for (let t = 0; t < 80; t++) {
        const a = rng.range(0, TAU), r = d + rng.range(0, 9), x = keep[k].x + dcos(a) * r, y = keep[k].y + dsin(a) * r;
        if (free(x, y, 1.3, dry)) { f(x, y); break; }
      }
    }
  }
  const counts = biome === 'claro' ? { roca: 7, tronco: 1, arbusto: 3, flor: 4, fruta: 4 }
    : biome === 'ribera' ? { roca: 5, tronco: 2, arbusto: 4, flor: 3, fruta: 3 }
      : { roca: 4, tronco: 3, arbusto: 5, flor: 3, fruta: 3 };
  for (let i = 0; i < counts.tronco; i++) pair(5, dry, 0, (x, y) => {
    const rot = rng.range(0, PI), L = rng.range(4.5, 7);
    props.push({ kind: 'tronco', x, y, r: L, rot, v: rng.next() });
    for (let k = -L; k <= L; k += 0.5) stamp(m, x + dcos(rot) * k, y + dsin(rot) * k, 0.95);
  });
  for (let i = 0; i < counts.roca; i++) pair(2.4, 0.9, 0, (x, y) => {
    const r = rng.range(1.2, 2.8);
    props.push({ kind: 'roca', x, y, r, rot: rng.range(0, TAU), v: rng.next() });
    stamp(m, x, y, r * 0.92);
  });
  for (let i = 0; i < counts.arbusto; i++) pair(1.5, dry, 0, shrub);
  for (let i = 0; i < counts.flor; i++) pair(1, dry, 0, flower);
  for (let i = 0; i < counts.fruta; i++) pair(1.5, dry, 0, fruit);
  if (biome === 'ribera') sources.push(newSource('fruta', n / 2 + 0.5, n / 2 + 0.5, 260, 0.5, -1, 1));
}

export function stamp(m: MapData, x: number, y: number, r: number): void {
  const k = Math.ceil(r);
  for (let oy = -k; oy <= k; oy++) for (let ox = -k; ox <= k; ox++) {
    const X = (x + ox) | 0, Y = (y + oy) | 0;
    if (X < 0 || Y < 0 || X >= m.n || Y >= m.n) continue;
    if (len(X + 0.5 - x, Y + 0.5 - y) <= r) m.block[Y * m.n + X] = 1;
  }
}
