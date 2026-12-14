// Música del juego (14/12): un tema por pantalla, hecho con ElevenLabs Music (scripts/bejermancia_audio.py).
// Portada → title · fogata → camp · cada acto su tema (act<arte>) · fase del jefe → boss.
// Suena en loop, con fundido al cambiar de tema; se calla mientras corre la historia (que tiene su propia música).
// Los navegadores no dejan sonar nada hasta el primer clic/tecla: se arranca en ese gesto.

const FADE = 1.2;   // segundos de fundido

class Music {
  constructor() {
    this.base = 'assets/music/';
    this.on = true;          // Ajustes → Música
    this.vol = 0.7;          // volumen general del juego (Ajustes → Volumen)
    this.want = null;        // tema que corresponde ahora
    this.cur = null;         // { id, el }
    this.old = [];           // los que se están apagando
    this.unlocked = false;
    this.muted = false;      // la historia está sonando
    const unlock = () => { this.unlocked = true; this.sync(); };
    for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { capture: true });
    this.last = performance.now();
    const tick = () => { this.step(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  level() { return this.on && !this.muted ? 0.42 * this.vol : 0; }

  // qué tema pide la pantalla (se llama seguido: solo cambia si es otro)
  set(id) { if (id !== this.want) { this.want = id; this.sync(); } }

  sync() {
    if (!this.unlocked) return;
    const id = this.level() > 0 ? this.want : null;
    if (this.cur?.id === id) return;
    if (this.cur) { this.old.push(this.cur); this.cur = null; }
    if (!id) return;
    this.start(id);
  }

  // arranca el tema desde el principio con fundido de entrada (también para encadenar la vuelta del loop)
  start(id) {
    const el = new Audio(`${this.base}${id}.mp3?v=1`);
    el.loop = false; el.volume = 0; el.preload = 'auto';
    el.play().catch(() => { /* sin permiso todavía: se reintenta en el próximo gesto */ this.unlocked = false; if (this.cur?.el === el) this.cur = null; });
    this.cur = { id, el, g: 0 };
  }

  step() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    const lore = !!document.querySelector('.tbh-lore, .tbh-end');   // la historia tiene su propia música
    if (lore !== this.muted) { this.muted = lore; this.sync(); }
    const top = this.level();
    if (this.cur) {
      this.cur.g = Math.min(1, this.cur.g + dt / FADE); this.cur.el.volume = top * this.cur.g;
      // cerca del final, el mismo tema vuelve a empezar encima con fundido cruzado: el loop no se nota
      const el = this.cur.el;
      if (el.duration && el.duration - el.currentTime < FADE + 0.3 && top > 0) { const id = this.cur.id; this.old.push(this.cur); this.cur = null; this.start(id); }
    }
    for (const o of this.old) { o.g = Math.max(0, o.g - dt / FADE); o.el.volume = top * o.g; if (o.g <= 0) { o.el.pause(); o.el.src = ''; } }
    this.old = this.old.filter((o) => o.g > 0);
    if (this.cur && top === 0) { this.old.push(this.cur); this.cur = null; }
  }

  setOn(on, vol) {
    const was = this.level();
    this.on = on; if (vol != null) this.vol = vol;
    if ((was > 0) !== (this.level() > 0)) this.sync();
  }
}

export const music = new Music();
