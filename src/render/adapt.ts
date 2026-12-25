/**
 * Resolución adaptable. Mide ventanas de un segundo y baja la escala cuando el equipo no llega a 60 imágenes por segundo.
 * Si bajar no ayuda (el freno es la simulación o el navegador va limitado a 30), devuelve la nitidez y deja de intentarlo.
 */
export class Adapt {
  scale = 1;
  private t = 0;
  private n = 0;
  private busy = 0;
  private slow = 0;
  private good = 0;
  private before = 0;
  private ceil = 1;
  private rest = 0;

  reset(): void { this.scale = this.ceil = 1; this.t = this.n = this.busy = this.slow = this.good = this.before = this.rest = 0; }
  /** dt: segundos entre fotogramas; cpu: segundos de JavaScript en este fotograma. Devuelve true si cambió la escala. */
  frame(dt: number, cpu: number): boolean {
    if (dt > 0.2) return false;
    this.t += dt; this.n++; this.busy += cpu;
    if (this.t < 1) return false;
    const ms = (this.t / this.n) * 1000, js = (this.busy / this.n) * 1000, was = this.scale;
    this.t = this.n = this.busy = 0;
    if (this.rest > 0) { this.rest--; this.before = 0; return false; }
    if (this.before) {
      // Primera ventana tras bajar: ¿sirvió de algo?
      const helped = ms < this.before * 0.95;
      this.before = 0;
      if (!helped) { this.scale = Math.min(this.ceil, this.scale / 0.85); this.rest = 30; return this.scale !== was; }
    }
    if (ms > 18.5 && js < ms * 0.7) {
      this.good = 0;
      if (++this.slow >= 2 && this.scale > 0.56) { this.slow = 0; this.ceil = Math.max(0.6, this.scale * 0.95); this.before = ms; this.scale = Math.max(0.55, this.scale * 0.85); }
    } else {
      this.slow = 0;
      // Tras un buen rato fluido prueba a recuperar nitidez, sin pasar del punto donde ya falló.
      if (ms < 17.5 && ++this.good >= 20 && this.scale < this.ceil) { this.good = 0; this.scale = Math.min(this.ceil, this.scale / 0.92); }
    }
    return this.scale !== was;
  }
}
