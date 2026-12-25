import type { EventKind, GameEvent } from '../sim/world.ts';

export interface Mood { place: 'portada' | 'fuera' | 'nido'; rain: number; night: number; danger: number; speed: number }
export interface Ear { x: number; y: number; half: number }

/** Pentatónica menor de re en varias octavas: cualquier combinación suena bien junta. */
const SCALE = [0, 3, 5, 7, 10];
const hz = (step: number, base = 146.83): number => base * 2 ** (Math.floor(step / 5) + SCALE[((step % 5) + 5) % 5] / 12);
/** Fundamentales de cada acorde, como grados de la escala. */
const CHORDS = [[0, 2, 4, 6], [-2, 1, 3, 5], [-1, 2, 4, 5], [-3, 0, 3, 6]];
const GAP: Partial<Record<EventKind, number>> = { bite: 0.045, sting: 0.09, leaf: 0.09, store: 0.12, death: 0.12, hatch: 0.5, preydeath: 0.2, hop: 0.2, alarm: 2, invade: 3, raft: 0.4, ability: 0.3, nest: 0.3, queen: 1, thunder: 2 };

/** Todo el sonido se sintetiza al vuelo: no hay archivos de audio. */
export class Sound {
  ctx: AudioContext | null = null;
  music = 0.55;
  fx = 0.7;
  /** Salida final, ya limitada. */
  master!: DynamicsCompressorNode;
  private out!: GainNode;
  private mus!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private ambLow!: BiquadFilterNode;
  private wet!: ConvolverNode;
  private noise!: AudioBuffer;
  private rainG!: GainNode;
  private windG!: GainNode;
  private rumble!: GainNode;
  private lastAt: Record<string, number> = {};
  private mood: Mood = { place: 'portada', rain: 0, night: 0, danger: 0, speed: 1 };
  private beatAt = 0;
  private beat = 0;
  private chirpAt = 0;
  private crickAt = 0;
  private walk = 5;

  /** Los navegadores solo permiten sonar tras un gesto: se llama en el primero. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    if (typeof AudioContext === 'undefined') return;
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    const lim = this.master = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2;
    const g = (v: number, to: AudioNode): GainNode => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.out = g(0.9, lim); lim.connect(c.destination);
    this.mus = g(0, this.out); this.sfx = g(0, this.out);
    this.ambLow = c.createBiquadFilter(); this.ambLow.type = 'lowpass'; this.ambLow.frequency.value = 9000; this.ambLow.connect(this.sfx);
    this.amb = g(1.9, this.ambLow);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Reverberación: ruido estéreo que decae, como un claro rodeado de troncos.
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < a.length; i++) { const t = i / a.length; lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.5 * t); a[i] = lp * (1 - t) ** 3; } }
    this.wet = c.createConvolver(); this.wet.buffer = ir; this.wet.connect(g(0.8, this.mus));
    const bed = (type: BiquadFilterType, f: number, q: number): GainNode => {
      const s = c.createBufferSource(), b = c.createBiquadFilter(), v = g(0, this.amb);
      s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(v); s.start(); return v;
    };
    this.windG = bed('bandpass', 320, 0.6); this.rainG = bed('highpass', 2400, 0.2); this.rumble = bed('lowpass', 110, 0.7);
    this.beatAt = c.currentTime + 0.4; this.chirpAt = c.currentTime + 2; this.crickAt = c.currentTime + 1;
    this.volumes(this.music, this.fx);
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); });
  }
  volumes(music: number, fx: number): void {
    this.music = music; this.fx = fx;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.mus.gain.setTargetAtTime(music ** 1.6 * 2.1, t, 0.08); this.sfx.gain.setTargetAtTime(fx ** 1.6 * 1.6, t, 0.05);
  }

  // ---------- Piezas ----------
  private tone(f: number, t: number, dur: number, v: number, o: { type?: OscillatorType; to?: number; a?: number; pan?: number; dest?: AudioNode; send?: number } = {}): void {
    const c = this.ctx!, s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), a = o.a ?? 0.004;
    s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    p.pan.value = o.pan ?? 0; s.connect(g); g.connect(p); p.connect(o.dest ?? this.sfx);
    if (o.send) { const w = c.createGain(); w.gain.value = o.send; p.connect(w); w.connect(this.wet); }
    s.start(t); s.stop(t + a + dur + 0.05);
  }
  private hiss(t: number, dur: number, v: number, f: number, q: number, o: { type?: BiquadFilterType; to?: number; pan?: number; a?: number } = {}): void {
    const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), a = o.a ?? 0.002;
    s.buffer = this.noise; b.type = o.type ?? 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    p.pan.value = o.pan ?? 0; s.connect(b); b.connect(g); g.connect(p); p.connect(this.sfx);
    s.start(t, Math.random() * 2.5); s.stop(t + a + dur + 0.05);
  }
  private ready(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  // ---------- Efectos ----------
  ui(k: 'toque' | 'mal' | 'pinta' | 'logro' | 'derrota' | 'aviso'): void {
    if (!this.ready() || this.fx <= 0) return;
    const t = this.ctx!.currentTime, r = Math.random();
    if (t - (this.lastAt[k] ?? -9) < (k === 'pinta' ? 0.07 : 0.03)) return;
    this.lastAt[k] = t;
    if (k === 'toque') { this.tone(620, t, 0.05, 0.09, { type: 'triangle', to: 420 }); this.hiss(t, 0.02, 0.05, 3000, 1); }
    if (k === 'mal') { this.tone(196, t, 0.12, 0.12, { type: 'triangle' }); this.tone(165, t + 0.09, 0.18, 0.12, { type: 'triangle' }); }
    if (k === 'pinta') this.hiss(t, 0.09, 0.045, 1500 + r * 1400, 2.5, { to: 900 });
    if (k === 'aviso') { this.tone(hz(6), t, 0.3, 0.09, { type: 'triangle' }); this.tone(hz(8), t + 0.1, 0.4, 0.08, { type: 'triangle' }); }
    if (k === 'logro') [5, 7, 9, 10, 12].forEach((s, i) => this.pluck(hz(s), t + i * 0.11, 0.2, this.sfx));
    if (k === 'derrota') [7, 5, 3, 0].forEach((s, i) => this.pluck(hz(s, 110), t + i * 0.26, 0.24, this.sfx));
  }
  /** Sonidos de la simulación, situados según la cámara y callados si quedan lejos. */
  events(ev: GameEvent[], ear: Ear, me: number): void {
    if (!this.ready() || this.fx <= 0) return;
    const t = this.ctx!.currentTime;
    for (const e of ev) {
      const gap = GAP[e.k];
      if (gap === undefined || t - (this.lastAt[e.k] ?? -9) < gap) continue;
      const big = e.k === 'thunder' || e.k === 'queen' || (e.k === 'invade' && e.col === me), d = Math.hypot(e.x - ear.x, e.y - ear.y) / ear.half;
      const near = big ? 1 : Math.max(0, 1 - d * 0.75) * Math.min(1, 26 / ear.half);
      if (near < 0.04) continue;
      this.lastAt[e.k] = t;
      this.play(e.k, t + Math.random() * 0.02, near, big ? 0 : Math.max(-0.8, Math.min(0.8, (e.x - ear.x) / ear.half)), 0.88 + Math.random() * 0.24, e.col === me);
    }
  }
  private play(k: EventKind, t: number, v: number, pan: number, r: number, mine: boolean): void {
    switch (k) {
      case 'bite': this.hiss(t, 0.03, 0.2 * v, 2600 * r, 3, { pan }); this.hiss(t + 0.028, 0.02, 0.13 * v, 3900 * r, 4, { pan }); break;
      case 'sting': this.tone(900 * r, t, 0.13, 0.1 * v, { type: 'sawtooth', to: 170, pan }); this.hiss(t, 0.06, 0.12 * v, 1500, 1.5, { pan }); break;
      case 'leaf': for (let i = 0; i < 3; i++) this.hiss(t + i * 0.055, 0.035, 0.11 * v, (3200 + i * 500) * r, 1.6, { pan }); break;
      case 'store': this.tone(hz(10 + Math.floor(Math.random() * 4)), t, 0.13, 0.05 * v, { pan }); break;
      case 'hatch': if (mine) { this.tone(hz(12), t, 0.08, 0.05 * v, { pan }); this.tone(hz(14), t + 0.07, 0.12, 0.05 * v, { pan }); } break;
      case 'death': this.tone(170 * r, t, 0.1, 0.13 * v, { to: 70, pan }); this.hiss(t, 0.05, 0.08 * v, 900, 1, { pan }); break;
      case 'preydeath': for (let i = 0; i < 4; i++) this.hiss(t + i * 0.04, 0.05, 0.16 * v, (1100 + Math.random() * 900) * r, 2, { pan }); this.tone(120, t, 0.18, 0.18 * v, { to: 55, pan }); break;
      case 'hop': this.tone(260 * r, t, 0.09, 0.05 * v, { to: 520, pan }); break;
      case 'alarm': if (mine) { this.tone(hz(7), t, 0.14, 0.08, { type: 'triangle' }); this.tone(hz(7), t + 0.18, 0.14, 0.08, { type: 'triangle' }); } break;
      case 'invade': [0, 0.17, 0.34].forEach((o) => this.tone(mine ? 311 : 233, t + o, 0.15, 0.13 * v, { type: 'triangle', to: mine ? 294 : 220 })); this.tone(62, t, 0.7, 0.3 * v); break;
      case 'raft': for (let i = 0; i < 5; i++) this.tone((300 + Math.random() * 300) * r, t + i * 0.06, 0.07, 0.07 * v, { to: 900, pan }); this.hiss(t, 0.4, 0.09 * v, 700, 0.8, { pan, to: 1400, a: 0.08 }); break;
      case 'ability': if (mine) [5, 7, 10].forEach((s, i) => this.tone(hz(s), t + i * 0.07, 0.3, 0.09, { type: 'triangle' })); break;
      case 'nest': if (mine) [5, 8, 10, 12].forEach((s, i) => this.pluck(hz(s), t + i * 0.09, 0.16, this.sfx)); break;
      case 'queen': [36.7, 73.4, 110.2, 174.6].forEach((f, i) => this.tone(f, t, 2.6 - i * 0.3, 0.24 / (i + 1), { a: 0.01 })); this.hiss(t, 0.7, 0.2, 260, 0.7, { type: 'lowpass' }); break;
      case 'thunder': this.hiss(t, 2.6, 0.75, 260, 0.4, { type: 'lowpass', to: 60, a: 0.03 }); this.hiss(t + 0.25, 1.9, 0.4, 130, 0.5, { type: 'lowpass', a: 0.15 }); break;
      default:
    }
  }

  // ---------- Ambiente y música ----------
  /** Láminas de madera: fundamental, cuarto armónico y un toque de golpe. */
  private pluck(f: number, t: number, v: number, dest: AudioNode = this.mus, pan = 0): void {
    const send = dest === this.mus ? 0.5 : 0;
    this.tone(f, t, 1.1, v, { dest, pan, send }); this.tone(f * 3.98, t, 0.18, v * 0.22, { dest, pan }); this.tone(f * 2.01, t, 0.5, v * 0.12, { type: 'triangle', dest, pan });
  }
  private pad(ch: number[], t: number, dur: number, v: number): void {
    const c = this.ctx!, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(this.mood.night > 0.5 ? 620 : 1050, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(380, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.setValueAtTime(v, t + dur * 0.65); g.gain.linearRampToValueAtTime(0, t + dur * 1.12);
    lp.connect(g); g.connect(this.mus); const w = c.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(this.wet);
    ch.forEach((s, i) => { for (const det of [-6, 7]) { const o = c.createOscillator(); o.type = i === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = hz(s, i === 0 ? 73.42 : 146.83); o.detune.value = det; const q = c.createGain(); q.gain.value = i === 0 ? 0.5 : 0.13; o.connect(q); q.connect(lp); o.start(t); o.stop(t + dur * 1.15); } });
  }
  /** Se llama en cada fotograma; programa notas con un poco de antelación. */
  update(m: Mood): void {
    this.mood = m;
    if (!this.ready()) return;
    const c = this.ctx!, t = c.currentTime, out = m.place !== 'nido', R = Math.random;
    this.ambLow.frequency.setTargetAtTime(out ? 9000 : 420, t, 0.25);
    this.windG.gain.setTargetAtTime(0.05 + 0.03 * Math.sin(t * 0.31) + 0.05 * m.rain, t, 0.5);
    this.rainG.gain.setTargetAtTime(m.rain * 0.11, t, 0.6);
    this.rumble.gain.setTargetAtTime(out ? 0.02 : 0.5, t, 0.4);
    if (m.night > 0.5 && m.rain < 0.4 && t > this.crickAt) {
      // Grillos: ráfagas de pulsos agudos, siempre a un lado.
      const f = 3900 + R() * 900, pan = R() * 1.6 - 0.8, n = 3 + Math.floor(R() * 4), v = 0.012 + R() * 0.016;
      for (let i = 0; i < n; i++) this.tone(f, t + i * 0.055, 0.032, v, { dest: this.amb, pan });
      this.crickAt = t + 0.35 + R() * 0.8;
    }
    if (m.night < 0.4 && m.rain < 0.3 && t > this.chirpAt) {
      const f = 1700 + R() * 1700, pan = R() * 1.8 - 0.9, n = 1 + Math.floor(R() * 4), up = R() < 0.5;
      for (let i = 0; i < n; i++) this.tone(f * (1 + (up ? 0.06 : -0.05) * i), t + i * 0.14, 0.09, 0.016 + R() * 0.012, { to: f * (up ? 1.35 : 0.78), dest: this.amb, pan, a: 0.015 });
      this.chirpAt = t + 2.5 + R() * 6;
    }
    if (this.music <= 0) { this.beatAt = Math.max(this.beatAt, t); return; }
    if (this.beatAt < t - 1) this.beatAt = t + 0.05;
    while (this.beatAt < t + 0.25) {
      const b = this.beat, at = this.beatAt, tense = m.danger > 0.25, step = tense ? 0.29 : m.night > 0.5 ? 0.4 : 0.34, bar = b % 32, ch = CHORDS[Math.floor(b / 32) % 4];
      if (bar === 0) this.pad(ch, at, step * 32, 0.1);
      // Melodía: paseo por la escala que descansa a menudo y resuelve en el acorde.
      const p = b % 4 === 0 ? 0.62 : b % 2 === 0 ? 0.4 : 0.16;
      if (R() < p * (m.night > 0.5 ? 0.7 : 1) * (Math.floor(b / 64) % 4 === 3 ? 0.35 : 1)) {
        this.walk = Math.max(3, Math.min(14, this.walk + Math.floor(R() * 5) - 2));
        const s = b % 8 === 0 ? ch[Math.floor(R() * 4)] + 5 : this.walk;
        this.pluck(hz(s), at + R() * 0.012, 0.1 + R() * 0.05, this.mus, R() * 0.8 - 0.4);
      }
      if (bar % 16 === 0 || (bar % 16 === 10 && R() < 0.6)) this.pluck(hz(ch[0], 73.42), at, 0.17, this.mus);
      if (tense) {
        if (b % 4 === 0) this.tone(82, at, 0.22, 0.28 * m.danger, { to: 44, dest: this.mus });
        if (b % 8 === 3 || b % 8 === 6) this.tone(110, at, 0.14, 0.15 * m.danger, { to: 62, dest: this.mus });
        if (b % 2 === 1) this.tone(5200, at, 0.02, 0.012 * m.danger, { type: 'square', dest: this.mus });
      }
      this.beatAt += step; this.beat++;
    }
  }
}
export const sound = new Sound();
