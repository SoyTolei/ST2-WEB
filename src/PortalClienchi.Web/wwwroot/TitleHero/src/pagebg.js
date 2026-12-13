// Fondo de la página animado: la ilustración de la zona actual (ui/scene/<arte>-<zona>, cuadros hechos con PixelLab)
// en ida y vuelta, más un poco de vida dibujada en la MISMA grilla de píxeles de la ilustración (256×144):
// luciérnagas, polvo, brasas, destellos en el agua, motas del vacío. Todo sutil: es fondo, no juego.
import { loadImage } from './loader.js';

const SW = 256, SH = 144;
// cuántos cuadros tiene cada escena (1.png es el original)
const FRAMES = { '0-0': 4, '0-1': 2, '0-2': 4, '1-0': 4, '1-1': 4, '1-2': 4, '2-0': 4, '2-1': 4, '2-2': 4, '3-0': 4, '3-1': 9, '3-2': 3, '4-0': 9, '4-1': 9, '4-2': 9, '5-0': 8, '5-1': 4, '5-2': 8 };
const rnd = (a, b) => a + Math.random() * (b - a);

export class PageBackdrop {
  constructor(assets, version) {
    this.assets = assets; this.v = version;
    this.still = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.cv = document.createElement('canvas');
    this.cv.className = 'tbh-pagebg';
    this.cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.low = document.createElement('canvas'); this.low.width = SW; this.low.height = SH;
    this.lc = this.low.getContext('2d');
    this.key = null; this.frames = []; this.parts = []; this.spark = []; this.t = 0; this.acc = 0; this.last = performance.now();
    this.resize = () => { this.cv.width = innerWidth; this.cv.height = innerHeight; };
    this.resize(); addEventListener('resize', this.resize);
    const loop = (now) => { this.raf = requestAnimationFrame(loop); this.tick(now); };
    this.raf = requestAnimationFrame(loop);
  }

  set(art, zone) {
    const key = `${art}-${zone}`;
    if (key === this.key) return;
    this.key = key; this.art = art; this.zone = zone;
    const n = FRAMES[key] || 1, imgs = [];
    let ok = 0;
    for (let f = 1; f <= n; f++) {
      const img = loadImage(`${this.assets}ui/scene/${key}/${f}.png?v=${this.v}`, new Image(), { first: f === 1 });
      img.addEventListener('load', () => {
        if (this.key !== key) return;
        if (f === 1) { this.frames = [img]; this.scan(img); this.seed(); document.documentElement.classList.add('tbh-pagebg-on'); }
        if (++ok === n) this.frames = imgs;   // todos listos: arranca la animación completa
      }, { once: true });
      imgs.push(img);
    }
  }

  // puntos claros de la ilustración: ahí aparecen los destellos (estrellas, agua, faroles)
  scan(img) {
    this.spark = []; this.warm = [];
    try {
      this.lc.clearRect(0, 0, SW, SH); this.lc.drawImage(img, 0, 0);
      const d = this.lc.getImageData(0, 0, SW, SH).data;
      for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) {
        const i = (y * SW + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], l = 0.3 * r + 0.59 * g + 0.11 * b;
        if (l > 200) this.spark.push([x, y]);
        if (r > 220 && g > 110 && g < 210 && b < 110) this.warm.push([x, y]);
      }
    } catch { /* sin acceso a los píxeles: solo partículas */ }
    const pick = (a, n) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
    this.spark = pick(this.spark, 400); this.warm = pick(this.warm, 120);
  }

  // partículas según el acto (índice de arte): 0 bosque · 1 mazmorra · 2 fuego · 3 vacío · 4 mar
  seed() {
    const a = this.art;
    this.parts = [];
    const n = { 0: 16, 1: 18, 2: 26, 3: 18, 4: 10 }[a] || 10;
    for (let i = 0; i < n; i++) this.parts.push(this.spawn(true));
    this.sparks = [];
  }

  spawn(anywhere) {
    const a = this.art;
    if (a === 0) return { k: 'fly', x: rnd(0, SW), y: rnd(SH * 0.4, SH - 4), ph: rnd(0, 6.3), sp: rnd(0.6, 1.4), c: Math.random() < 0.7 ? '#e8ff8a' : '#ffe27a' };
    if (a === 1) return { k: 'dust', x: rnd(0, SW), y: rnd(0, SH), vx: rnd(-1.5, 1.5), vy: rnd(-1, 1), ph: rnd(0, 6.3), c: '#d8d0f0' };
    if (a === 2) {
      if (Math.random() < 0.25) return { k: 'ash', x: rnd(0, SW), y: anywhere ? rnd(0, SH) : -2, vx: rnd(-3, 3), vy: rnd(3, 7), ph: rnd(0, 6.3), c: '#8a7a74' };
      return { k: 'ember', x: rnd(0, SW), y: anywhere ? rnd(0, SH) : SH + 2, vx: rnd(-3, 3), vy: -rnd(6, 16), ph: rnd(0, 6.3), life: rnd(4, 9), c: Math.random() < 0.5 ? '#ffb42a' : '#ff6a2a' };
    }
    if (a === 3) return { k: 'mote', x: rnd(0, SW), y: anywhere ? rnd(0, SH) : SH + 2, vx: rnd(-1.5, 1.5), vy: -rnd(2, 6), ph: rnd(0, 6.3), c: Math.random() < 0.6 ? '#c06bff' : '#ff7ae6' };
    return { k: 'spray', x: rnd(0, SW), y: rnd(SH * 0.45, SH), vx: rnd(4, 9), vy: rnd(-0.5, 0.5), ph: rnd(0, 6.3), c: '#e8f6ff' };
  }

  tick(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.acc += dt;
    if (this.acc < 1 / 20) return;            // 20 cuadros por segundo alcanzan para el fondo
    const step = this.acc; this.acc = 0; this.t += step;
    const fr = this.frames;
    if (!fr.length) return;
    const lc = this.lc;
    // cuadro de la ilustración en ida y vuelta (sin salto al reiniciar)
    let f = 0;
    if (fr.length > 1 && !this.still) {
      const per = fr.length > 5 ? 0.16 : 0.24, cyc = fr.length * 2 - 2, k = Math.floor(this.t / per) % cyc;
      f = k < fr.length ? k : cyc - k;
    }
    lc.clearRect(0, 0, SW, SH);
    lc.drawImage(fr[f], 0, 0);
    if (!this.still) this.life(lc, step);
    this.blit();
  }

  life(c, dt) {
    const t = this.t, px = (x, y, col, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); };
    // destellos en los puntos claros: titilan en cruz y se apagan
    if (this.spark.length && Math.random() < dt * (this.art === 4 ? 5 : 2.5)) {
      const [x, y] = this.spark[Math.floor(Math.random() * this.spark.length)];
      this.sparks.push({ x, y, t: 0, life: rnd(0.5, 0.9) });
    }
    if (this.warm.length && (this.art === 1 || this.art === 2) && Math.random() < dt * 2) {   // chispas de antorchas y lava
      const [x, y] = this.warm[Math.floor(Math.random() * this.warm.length)];
      this.parts.push({ k: 'spark', x, y, vx: rnd(-2, 2), vy: -rnd(5, 10), life: rnd(0.6, 1.2), c: '#ffd36a' });
    }
    this.sparks = this.sparks.filter((s) => {
      s.t += dt; const p = s.t / s.life;
      if (p >= 1) return false;
      const a = Math.sin(p * Math.PI);
      px(s.x, s.y, '#ffffff', a);
      if (a > 0.6) { px(s.x - 1, s.y, '#ffffff', a * 0.6); px(s.x + 1, s.y, '#ffffff', a * 0.6); px(s.x, s.y - 1, '#ffffff', a * 0.6); px(s.x, s.y + 1, '#ffffff', a * 0.6); }
      return true;
    });
    const keep = [];
    for (const p of this.parts) {
      p.ph = (p.ph || 0) + dt;
      switch (p.k) {
        case 'fly': {   // luciérnagas: vagan y se prenden y apagan
          p.x += Math.cos(p.ph * 0.7 * p.sp) * dt * 4; p.y += Math.sin(p.ph * 1.1 * p.sp) * dt * 3;
          const on = Math.max(0, Math.sin(p.ph * 1.6 * p.sp));
          if (on > 0.1) { px(p.x, p.y, p.c, on); if (on > 0.75) { px(p.x - 1, p.y, p.c, 0.25); px(p.x + 1, p.y, p.c, 0.25); px(p.x, p.y - 1, p.c, 0.25); px(p.x, p.y + 1, p.c, 0.25); } }
          break;
        }
        case 'dust': p.x += (p.vx + Math.sin(p.ph * 0.5)) * dt; p.y += (p.vy + Math.cos(p.ph * 0.4) * 0.6) * dt; px(p.x, p.y, p.c, 0.35 + 0.25 * Math.sin(p.ph)); break;
        case 'ember': p.x += (p.vx + Math.sin(p.ph * 2) * 3) * dt; p.y += p.vy * dt; p.life -= dt; px(p.x, p.y, p.c, Math.min(1, p.life) * (0.7 + 0.3 * Math.sin(p.ph * 9))); break;
        case 'ash': p.x += (p.vx + Math.sin(p.ph * 1.3) * 4) * dt; p.y += p.vy * dt; px(p.x, p.y, p.c, 0.6); break;
        case 'mote': p.x += (p.vx + Math.sin(p.ph) * 2) * dt; p.y += p.vy * dt; px(p.x, p.y, p.c, 0.5 + 0.4 * Math.sin(p.ph * 3)); break;
        case 'spray': p.x += p.vx * dt; p.y += Math.sin(p.ph * 2) * dt * 2; px(p.x, p.y, p.c, 0.35 + 0.3 * Math.sin(p.ph * 4)); if (p.ph % 3 < dt) px(p.x - 1, p.y, p.c, 0.2); break;
        case 'spark': p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; px(p.x, p.y, p.c, Math.max(0, Math.min(1, p.life * 2))); break;
      }
      const out = p.x < -4 || p.x > SW + 4 || p.y < -4 || p.y > SH + 4 || p.life <= 0;
      if (!out) keep.push(p);
      else if (p.k !== 'spark') keep.push(this.spawn(false));
    }
    this.parts = keep;
    c.globalAlpha = 1;
  }

  // a pantalla completa como "cover", con el paneo lento de siempre, sin suavizar (píxeles nítidos)
  blit() {
    const { ctx, cv } = this, vw = cv.width, vh = cv.height;
    const s = Math.max(vw / SW, vh / SH), dw = SW * s, dh = SH * s;
    const e = (Math.sin(this.t * Math.PI / 18) + 1) / 2, k = 0.42 + 0.16 * e;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.low, Math.round((vw - dw) * k), Math.round((vh - dh) * (0.38 + 0.24 * e)), Math.ceil(dw), Math.ceil(dh));
  }

  destroy() { cancelAnimationFrame(this.raf); removeEventListener('resize', this.resize); this.cv.remove(); document.documentElement.classList.remove('tbh-pagebg-on'); }
}
