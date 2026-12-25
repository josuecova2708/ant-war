import { describe, expect, it } from 'vitest';
import { Adapt } from '../src/render/adapt.ts';

/** Equipo simulado: tiempo de fotograma según la escala, nunca por debajo de 60 por segundo. */
const play = (a: Adapt, secs: number, ms: (s: number) => number, cpu = 0.003): void => { for (let t = 0; t < secs;) { const dt = Math.max(16.7, ms(a.scale)) / 1000; a.frame(dt, cpu); t += dt; } };

describe('resolución adaptable', () => {
  it('no toca nada si el equipo llega a 60', () => { const a = new Adapt(); play(a, 60, () => 9); expect(a.scale).toBe(1); });
  it('baja hasta que el equipo llega y se queda ahí', () => {
    const a = new Adapt(); play(a, 60, (s) => 26 * s * s);
    expect(26 * a.scale ** 2).toBeLessThan(18.5);
    expect(a.scale).toBeGreaterThan(0.6);
  });
  it('no pierde nitidez si bajar no sirve', () => { const a = new Adapt(); play(a, 20, () => 33); expect(a.scale).toBeGreaterThan(0.94); });
  it('no culpa a la imagen si el freno es el procesador', () => { const a = new Adapt(); play(a, 20, () => 40, 0.036); expect(a.scale).toBe(1); });
});
