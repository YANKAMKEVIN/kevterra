/** Sons synthétisés (aucun fichier) et musique d'ambiance générative. */
export type Sfx = 'bele' | 'casse' | 'pose' | 'pas' | 'aie' | 'gain' | 'fabrique' | 'quete' | 'phare' | 'brume' | 'clic' | 'mange';

const PENTA = [0, 2, 4, 7, 9];
const MINOR = [0, 3, 5, 7, 10];

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private nextNote = 0;
  private step = 0;
  volume = 0.8;
  music = 0.5;

  /** Doit être appelé depuis un geste utilisateur. */
  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    const verb = this.ctx.createConvolver();
    verb.buffer = this.impulse(2.4);
    const wet = this.ctx.createGain();
    wet.gain.value = 0.5;
    this.musicBus.connect(this.master);
    this.musicBus.connect(verb);
    verb.connect(wet);
    wet.connect(this.master);
    this.sfxBus.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  /** Met le son en veille (onglet caché) sans perdre le contexte. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
  }

  /** Reprend après `suspend` (sans effet tant que le son n'a pas été débloqué par un geste). */
  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  applyVolumes(): void {
    if (!this.master) return;
    this.master.gain.value = this.volume;
    this.musicBus!.gain.value = this.music * 0.5;
    this.sfxBus!.gain.value = 0.9;
  }

  private impulse(sec: number): AudioBuffer {
    const c = this.ctx!;
    const b = c.createBuffer(2, c.sampleRate * sec, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    return b;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, bus: GainNode, when = 0, attack = 0.005): void {
    const c = this.ctx!;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, gain: number, q = 1): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus!);
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }

  play(s: Sfx, pitch = 1): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const b = this.sfxBus!;
    switch (s) {
      case 'casse': this.burst(0.18, 900 * pitch, 0.5, 0.8); this.tone(140 * pitch, 0.12, 'triangle', 0.25, b); break;
      case 'pose': this.burst(0.08, 400 * pitch, 0.5, 1.5); this.tone(110, 0.1, 'sine', 0.3, b); break;
      case 'pas': this.burst(0.06, 600 * pitch, 0.12, 1); break;
      case 'aie': this.tone(220, 0.18, 'square', 0.12, b); this.tone(160, 0.25, 'square', 0.1, b, 0.06); break;
      case 'gain': this.tone(880 * pitch, 0.08, 'sine', 0.12, b); this.tone(1320 * pitch, 0.1, 'sine', 0.08, b, 0.04); break;
      case 'fabrique': this.tone(523, 0.12, 'triangle', 0.18, b); this.tone(784, 0.2, 'triangle', 0.16, b, 0.08); break;
      case 'quete': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.16, b, i * 0.09)); break;
      case 'phare': [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone(f, 2.2, 'sine', 0.12, b, i * 0.12, 0.3)); break;
      case 'brume': this.burst(0.5, 2400, 0.25, 4); this.tone(660, 0.4, 'sine', 0.08, b); break;
      case 'clic': this.tone(660, 0.05, 'square', 0.05, b); break;
      case 'mange': this.burst(0.1, 1200, 0.3, 2); this.burst(0.1, 900, 0.3, 2); break;
      case 'bele': this.tone(330 * pitch, 0.32, 'sawtooth', 0.05, b); this.tone(300 * pitch, 0.3, 'sawtooth', 0.04, b, 0.14); this.tone(1320, 0.12, 'sine', 0.06, b, 0.05); break;
    }
  }

  /** Musique : notes de harpe et nappes lentes, gamme selon le moment du jour. */
  updateMusic(night: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.music <= 0) return;
    const c = this.ctx;
    if (c.currentTime < this.nextNote) return;
    const scale = night ? MINOR : PENTA;
    const root = night ? 196 : 220;
    const deg = scale[Math.floor(Math.random() * scale.length)];
    const oct = Math.random() < 0.3 ? 2 : 1;
    const f = root * Math.pow(2, deg / 12) * oct;
    this.tone(f, 2.8, 'triangle', 0.07, this.musicBus!, 0, 0.02);
    if (this.step++ % 8 === 0) {
      this.tone(root / 2, 7, 'sine', 0.05, this.musicBus!, 0, 1.5);
      this.tone(root / 2 * Math.pow(2, scale[2] / 12), 7, 'sine', 0.035, this.musicBus!, 0, 1.8);
    }
    this.nextNote = c.currentTime + 0.6 + Math.random() * 1.6;
  }
}
