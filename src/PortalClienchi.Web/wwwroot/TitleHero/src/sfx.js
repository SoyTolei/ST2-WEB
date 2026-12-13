// Efectos de sonido procedurales (WebAudio), sin archivos. Apagados por defecto: se activan en ⚙ Ajustes.
// Los navegadores exigen un gesto del usuario para sonar; el contexto se crea al primer click.
class Sfx {
  constructor() { this.enabled = false; this.ctx = null; this.last = {}; this.vol = 0.12; }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, { type = 'square', vol = 1, slide = 0, delay = 0 } = {}) {
    const c = this.ensure();
    if (!c) return;
    const t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(Math.max(0.0002, this.vol * vol), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 1, delay = 0) {
    const c = this.ensure();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; g.gain.value = this.vol * vol * 0.8;
    s.connect(g).connect(c.destination); s.start(c.currentTime + delay);
  }

  // limita la cantidad de sonidos por segundo de cada tipo para que no sature
  play(name) {
    if (!this.enabled) return;
    const now = performance.now(), gap = { hit: 70, shoot: 90, coin: 80, hurt: 120 }[name] || 0;
    if (now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    switch (name) {
      case 'hit': this.noise(0.05, 0.6); this.tone(180, 0.06, { type: 'square', slide: -80, vol: 0.5 }); break;
      case 'crit': this.noise(0.09, 0.9); this.tone(520, 0.1, { type: 'square', slide: -300 }); this.tone(900, 0.06, { delay: 0.02, vol: 0.5 }); break;
      case 'shoot': this.tone(700, 0.07, { type: 'triangle', slide: -400, vol: 0.6 }); break;
      case 'fire': this.tone(300, 0.14, { type: 'sawtooth', slide: -180, vol: 0.5 }); break;
      case 'boom': this.noise(0.18, 1); this.tone(110, 0.2, { type: 'sawtooth', slide: -70 }); break;
      case 'hurt': this.tone(150, 0.1, { type: 'square', slide: -60, vol: 0.7 }); break;
      case 'heal': this.tone(660, 0.1, { type: 'sine' }); this.tone(880, 0.14, { type: 'sine', delay: 0.07 }); break;
      case 'coin': this.tone(1200, 0.05, { type: 'square', vol: 0.5 }); this.tone(1600, 0.09, { type: 'square', delay: 0.05, vol: 0.5 }); break;
      case 'loot': [880, 1100, 1320, 1760].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', delay: i * 0.06 })); break;
      case 'level': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, { type: 'square', delay: i * 0.08, vol: 0.8 })); break;
      case 'boss': this.tone(70, 0.5, { type: 'sawtooth', slide: -20 }); this.noise(0.3, 0.7); break;
      case 'warp': this.tone(280, 0.16, { type: 'sine', slide: 900, vol: 0.55 }); this.noise(0.07, 0.25); break;   // se tiran al portal
      case 'zap': this.noise(0.04, 0.35); this.tone(1800, 0.04, { type: 'square', slide: -1200, vol: 0.25 }); break;   // relámpago del portal
      case 'pop': this.tone(1300, 0.09, { type: 'triangle', slide: -1000, vol: 0.6 }); this.noise(0.05, 0.3); break;   // el portal se cierra
      case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, { type: 'square', delay: i * 0.07 })); break;
    }
  }
}
export const sfx = new Sfx();
