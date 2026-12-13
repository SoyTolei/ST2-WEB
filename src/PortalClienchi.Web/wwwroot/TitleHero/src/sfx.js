// Efectos de sonido procedurales (WebAudio), sin archivos. Apagados por defecto: se activan en ⚙ Ajustes.
// Los navegadores exigen un gesto del usuario para sonar; el contexto se crea al primer click.
// 14/12: los sonidos de verdad son archivos hechos con ElevenLabs (assets/sfx/<id>.mp3, ver scripts/bejermancia_audio.py);
// si falta alguno (o todavía no cargó) suena el beep procedural de siempre.
const FILES = ['hit', 'crit', 'shoot', 'magic', 'holy', 'crossbow', 'pan', 'whip', 'fire', 'ice', 'shield_bash', 'aegis', 'arrow_rain',
  'fireball', 'ice_orb', 'blessing', 'wrath', 'frost_bolt', 'trap', 'frying_pan', 'feast', 'hook', 'net', 'ulti', 'hurt', 'die', 'boom',
  'boss', 'bosshit', 'heal', 'dodge', 'shock', 'zap', 'warp', 'pop', 'coin', 'loot', 'legend', 'level', 'win', 'wipe', 'ach', 'click',
  'equip', 'sell', 'step'];
const GAP = { hit: 70, crit: 90, shoot: 90, magic: 90, holy: 120, crossbow: 90, pan: 90, whip: 90, coin: 80, hurt: 120, die: 60, dodge: 150, shock: 120, step: 140, click: 40 };
class Sfx {
  constructor() { this.enabled = false; this.ctx = null; this.last = {}; this.vol = 0.12; this.base = 'assets/sfx/'; this.bufs = {}; this.loading = false; }

  // carga los archivos (una sola vez, cuando se prende el sonido): de a pocos para no saturar el servidor
  loadFiles() {
    const c = this.ensure();
    if (!c || this.loading) return;
    this.loading = true;
    const queue = FILES.slice();
    const next = () => {
      const id = queue.shift(); if (!id) return;
      fetch(`${this.base}${id}.mp3?v=1`).then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab ? c.decodeAudioData(ab) : null)).then((b) => { if (b) this.bufs[id] = b; })
        .catch(() => {}).finally(() => setTimeout(next, 40));
    };
    for (let k = 0; k < 3; k++) next();
  }

  sample(id, vol = 1) {
    const c = this.ctx, b = this.bufs[id];
    if (!c || !b) return false;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b; src.playbackRate.value = 0.94 + Math.random() * 0.12;   // un poquito distinto cada vez
    g.gain.value = Math.min(1, this.vol * 5.5 * vol);
    src.connect(g).connect(c.destination); src.start();
    return true;
  }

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
  play(name, vol = 1) {
    if (!this.enabled) return;
    const now = performance.now(), gap = GAP[name] || 0;
    if (now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    if (!this.loading) this.loadFiles();
    if (this.sample(name, vol)) return;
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
