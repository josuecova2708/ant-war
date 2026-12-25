import type { SaveData } from '../sim/save.ts';

/** Datos locales del jugador. Si el navegador no permite guardar, el juego sigue sin memoria. */
export interface Settings { music: number; fx: number; quality: 'auto' | 'alta' | 'media' | 'baja' }
export interface Slot { when: number; mode: 'rapida' | 'campana'; level: number; me: number; label: string; data: SaveData }
export interface Progress { done: Record<number, number>; tutorial: boolean }

const KEY = 'hojarasca.';
function read<T>(k: string, d: T): T {
  try { const t = localStorage.getItem(KEY + k); return t ? { ...d, ...JSON.parse(t) } : d; } catch { return d; }
}
function write(k: string, v: unknown): boolean {
  try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; }
}
export const store = {
  settings: read<Settings>('ajustes', { music: 0.55, fx: 0.7, quality: 'auto' }),
  progress: read<Progress>('campana', { done: {}, tutorial: false }),
  keep(): void { write('ajustes', this.settings); write('campana', this.progress); },
  save(s: Slot): boolean { return write('partida', s); },
  load(): Slot | null { const s = read<Partial<Slot>>('partida', {}); return s.data ? (s as Slot) : null; },
  drop(): void { try { localStorage.removeItem(`${KEY}partida`); } catch { /* sin almacenamiento no hay nada que borrar */ } },
  wipe(): void { this.drop(); this.progress = { done: {}, tutorial: false }; this.keep(); },
};
