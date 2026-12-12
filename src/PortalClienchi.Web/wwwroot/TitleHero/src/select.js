// Pantalla de elección de héroe: héroes sentados alrededor de la hoguera.
// Al tocar uno libre: se para, camina con ease hasta el fuego → ficha. Al confirmar: teletransporte y arranca.
// Bloqueados: grisados visibles + candado a los pies.
import { CLASSES, SKILLS, FREE_CLASSES, ASSET_V } from './data.js';
import { loadImage } from './loader.js';

const SW = 400, SH = 224;
const FIRE = { x: 200, y: 172 };
const SC = 1.15;
// Alrededor de la fogata, con aire entre uno y otro para ver cómo se acercan.
const LAYOUT = [
  ['fisher', 200, 112],
  ['ranger', 86, 138],
  ['knight', 314, 138],
  ['sorcerer', 44, 176],
  ['chef', 356, 176],
  ['hunter', 124, 210],
  ['priest', 276, 210],
];
const rnd = (a, b) => a + Math.random() * (b - a);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const lerp = (a, b, t) => a + (b - a) * t;

export class Campfire {
  constructor(host, sprites, { assets = 'assets/', lockText = () => '', onChoose = () => {} } = {}) {
    this.host = host; this.S = sprites; this.assets = assets; this.lockText = lockText; this.onChoose = onChoose;
    host.innerHTML = `<div class="tbh-camp"><canvas class="tbh-campcv" width="${SW}" height="${SH}"></canvas>
      <div class="tbh-camptitle">Elige a tu héroe</div><div class="tbh-camphint">Toca un héroe para conocerlo</div>
      <div class="tbh-campcard" hidden></div></div>`;
    this.cv = host.querySelector('canvas'); this.ctx = this.cv.getContext('2d'); this.ctx.imageSmoothingEnabled = false;
    this.card = host.querySelector('.tbh-campcard');
    this.hint = host.querySelector('.tbh-camphint');
    this.bg = loadImage(assets + 'campfire_bg.png?v=' + ASSET_V, new Image(), { first: true });
    this.fireFrames = [1, 2, 3, 4].map((n) => {
      return loadImage(assets + `ui/fire/f${n}.png?v=` + ASSET_V, new Image(), { first: true });
    });
    this.lock = loadImage(assets + 'ui/icons/lock.png?v=' + ASSET_V, new Image(), { first: true });
    // retratos de la ficha precargados: si se pedían al abrirla, la ficha se reacomodaba cuando llegaba la imagen
    this.portraits = Object.fromEntries(LAYOUT.map(([cls]) => [cls, loadImage(`${assets}portraits/${cls}.png?v=${ASSET_V}`)]));
    this.heroes = LAYOUT.map(([cls, x, y]) => ({
      cls, hx: x, hy: y, x, y,
      walking: false, standing: false, rising: 0,
      face: x > FIRE.x ? -1 : 1,
      free: FREE_CLASSES.includes(cls),
      shake: 0, hide: 0, teleport: 0,
      target: null, path: null,
    }));
    this.sel = null; this.hover = null; this.sparks = []; this.fx = []; this.t = 0; this.cardAt = 0;
    this.leaving = null;
    this.cv.addEventListener('mousemove', (e) => { this.hover = this.at(e); this.cv.style.cursor = this.hover ? 'pointer' : 'default'; });
    this.cv.addEventListener('mouseleave', () => { this.hover = null; });
    this.cv.addEventListener('click', (e) => { const h = this.at(e); if (h) this.pick(h); });
    this.card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-camp]');
      if (!b) return;
      if (b.dataset.camp === 'back') this.back();
      else if (b.dataset.camp === 'choose' && this.sel) this.confirm(this.sel);
    });
    this.last = performance.now();
    this.loop = (now) => { this.raf = requestAnimationFrame(this.loop); this.step(Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.draw(); };
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() { cancelAnimationFrame(this.raf); this.host.innerHTML = ''; }

  heroH(h) {
    const sit = !h.standing && !h.walking && !h.target && h.rising <= 0;
    const rise = h.rising > 0 ? (1 - h.rising) : 1;
    const sy = sit ? 0.86 : lerp(0.86, 1, Math.min(1, rise));
    return Math.max(22, (this.S.height(h.cls) || 30) * SC * sy);
  }
  heroR(h) { return Math.max(12, Math.round(this.heroH(h) * 0.36)); }

  at(e) {
    const r = this.cv.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * SW, py = ((e.clientY - r.top) / r.height) * SH;
    let best = null;
    for (const h of this.heroes) {
      if (h.hide > 0.55) continue;
      const hh = this.heroH(h), rr = this.heroR(h);
      if (Math.abs(px - h.x) < rr + 6 && py > h.y - hh - 6 && py < h.y + 10) if (!best || h.y > best.y) best = h;
    }
    return best;
  }

  burst(x, y, n = 18, colors = ['#9fe0ff', '#ffffff', '#c06bff', '#ffe27a']) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(30, 110);
      this.fx.push({ x, y: y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rnd(0.35, 0.7), t: 0, c: colors[i % colors.length], sz: Math.random() < 0.35 ? 2 : 1 });
    }
    for (let i = 0; i < 6; i++) this.fx.push({ x: x + rnd(-10, 10), y: y - rnd(4, 28), vx: rnd(-12, 12), vy: rnd(-40, -10), life: rnd(0.4, 0.8), t: 0, c: '#ffffff', sz: 1, ring: true });
  }

  seat(h) {
    h.target = null; h.path = null; h.standing = false; h.walking = false; h.rising = 0;
    h.x = h.hx; h.y = h.hy;
    h.face = h.hx > FIRE.x ? -1 : 1;
    h.hide = 0; h.teleport = 0;
  }

  pick(h) {
    if (this.sel === h || this.leaving) return;
    this.card.hidden = true; this.cardFor = null;
    if (this.sel) this.seat(this.sel);
    this.sel = h;
    this.hint.hidden = true;
    if (h.free) {
      // se para un instante y luego camina con ease hasta la hoguera
      h.rising = 0.28;
      h.standing = false;
      h.walking = false;
      h.target = null;
      h.path = null;
      this.cardAt = 0;
    } else {
      h.shake = 0.45;
      this.cardAt = this.t + 0.18;
    }
  }

  startWalk(h) {
    const dx = FIRE.x - h.hx, dy = FIRE.y - h.hy;
    const len = Math.hypot(dx, dy) || 1;
    const dest = { x: FIRE.x - (dx / len) * 40, y: FIRE.y - (dy / len) * 26 };
    const dist = Math.hypot(dest.x - h.x, dest.y - h.y);
    h.path = { x0: h.x, y0: h.y, x1: dest.x, y1: dest.y, t: 0, dur: Math.max(0.55, dist / 95) };
    h.target = dest;
    h.standing = true;
    h.walking = true;
    h.face = dest.x >= h.x ? 1 : -1;
  }

  confirm(h) {
    if (!h?.free || this.leaving) return;
    this.leaving = { cls: h.cls, t: 0 };
    this.card.hidden = true;
    h.hide = 0;
    h.teleport = 0.85;
    for (let i = 0; i < 22; i++) {
      this.fx.push({
        x: h.x + rnd(-6, 6), y: h.y - rnd(4, 22),
        vx: rnd(-18, 18), vy: rnd(-90, -36),
        life: rnd(0.35, 0.6), t: 0,
        c: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffe27a' : '#9fe0ff',
        sz: 2,
      });
    }
  }

  back() {
    if (this.leaving) return;
    if (this.sel) this.seat(this.sel);
    this.sel = null; this.card.hidden = true; this.cardFor = null; this.hint.hidden = false;
  }

  step(dt) {
    this.t += dt;
    for (const h of this.heroes) {
      if (h.teleport > 0) {
        h.teleport -= dt;
        h.hide = Math.min(1, h.hide + dt * 1.6);
        if (h.teleport <= 0) h.teleport = 0;
      } else if (h.hide > 0 && this.leaving) {
        // se queda invisible mientras sale
      } else if (h.hide > 0) {
        h.hide = Math.max(0, h.hide - dt * 2.8);
      }

      if (h.rising > 0) {
        h.rising = Math.max(0, h.rising - dt);
        h.standing = true;
        if (h.rising <= 0 && this.sel === h && h.free && !h.path) this.startWalk(h);
      }

      if (h.path) {
        h.path.t = Math.min(1, h.path.t + dt / h.path.dur);
        const u = easeOut(h.path.t);
        h.x = lerp(h.path.x0, h.path.x1, u);
        h.y = lerp(h.path.y0, h.path.y1, u);
        h.walking = h.path.t < 0.98;
        h.standing = true;
        if (Math.abs(h.path.x1 - h.path.x0) > 1) h.face = h.path.x1 > h.path.x0 ? 1 : -1;
        if (h.path.t >= 1) {
          h.x = h.path.x1; h.y = h.path.y1;
          h.path = null; h.target = { x: h.x, y: h.y };
          h.walking = false;
          h.face = h.x > FIRE.x ? -1 : 1;
        }
      }
      if (h.shake > 0) h.shake -= dt;
    }

    // ficha al llegar caminando
    if (this.sel && this.sel.free && this.sel.target && !this.sel.walking && !this.sel.path && this.sel.rising <= 0 && this.card.hidden && !this.leaving && this.cardFor !== this.sel) {
      this.showCard(this.sel);
    }
    if (this.sel && !this.sel.free && this.card.hidden && this.t >= this.cardAt && this.cardFor !== this.sel) this.showCard(this.sel);

    if (this.leaving) {
      this.leaving.t += dt;
      if (this.leaving.t > 0.6) { const cls = this.leaving.cls; this.leaving = null; this.onChoose(cls); return; }
    }

    if (Math.random() < dt * 22) this.sparks.push({ x: FIRE.x + rnd(-7, 7), y: FIRE.y - 8, vx: rnd(-10, 10), vy: rnd(-48, -22), life: rnd(0.8, 1.8), t: 0, c: Math.random() < 0.3 ? '#fff3b0' : '#ffb040' });
    for (const s of this.sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.98; }
    this.sparks = this.sparks.filter((s) => s.t < s.life);
    for (const p of this.fx) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; }
    this.fx = this.fx.filter((p) => p.t < p.life);
  }

  showCard(h) {
    this.cardFor = h;
    const c = CLASSES[h.cls], sk = SKILLS[h.cls] || [];
    const pi = this.portraits[h.cls], ar = pi?.naturalWidth ? `${pi.naturalWidth} / ${pi.naturalHeight}` : (['knight', 'priest', 'ranger'].includes(h.cls) ? '160 / 256' : '128 / 160');
    const art = `<img class="tbh-cc-img ${h.free ? '' : 'locked'}" style="aspect-ratio:${ar}" src="${this.assets}portraits/${h.cls}.png?v=${ASSET_V}" alt="${esc(c.name)}">`;
    const stats = `<div class="tbh-cc-stats"><span>HP <b>${c.hp}</b></span><span>ATK <b>${c.atk}</b></span><span>VEL <b>${c.spd}</b></span><span>${c.reach >= 60 ? 'Distancia' : 'Cuerpo a cuerpo'}</span></div>`;
    const skills = sk.map((s) => `<div class="tbh-cc-sk"><b>${esc(s.name)}</b> <span>${esc(s.text)}</span></div>`).join('');
    const foot = h.free
      ? `<button data-camp="choose" class="tbh-cc-go">¡Empezar con ${esc(c.name)}!</button>`
      : `<div class="tbh-cc-lock"><img src="${this.assets}ui/icons/lock.png" width="16" height="16" alt=""> ${esc(this.lockText(h.cls))}</div>`;
    this.card.innerHTML = `<div class="tbh-cc-art">${art}</div><div class="tbh-cc-info">
      <div class="tbh-cc-name" style="color:${c.color}">${esc(c.name)}</div>
      <div class="tbh-cc-desc">${esc(c.desc)}</div>${stats}<div class="tbh-cc-sub">Habilidades</div>${skills}
      <div class="tbh-cc-foot">${foot}<button data-camp="back">Volver</button></div></div>`;
    // se muestra recién con el retrato listo (máx. medio segundo), así aparece armada de una
    const img = this.card.querySelector('.tbh-cc-img'), sel = h;
    const show = () => { if (this.sel === sel && !this.leaving) this.card.hidden = false; };
    if (img.complete && img.naturalWidth) show();
    else { let done = false; const once = () => { if (!done) { done = true; show(); } }; img.addEventListener('load', once); img.addEventListener('error', once); setTimeout(once, 500); }
  }

  draw() {
    const ctx = this.ctx, t = this.t;
    ctx.clearRect(0, 0, SW, SH);
    ctx.fillStyle = '#070912'; ctx.fillRect(0, 0, SW, SH);
    if (this.bg.complete && this.bg.naturalWidth) { ctx.filter = 'brightness(1.5) saturate(1.2)'; ctx.drawImage(this.bg, 0, 0, SW, SH); ctx.filter = 'none'; }
    const fl = 0.82 + 0.18 * Math.sin(t * 14) + 0.08 * Math.sin(t * 37) + 0.04 * Math.sin(t * 71);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(FIRE.x, FIRE.y - 8, 2, FIRE.x, FIRE.y - 8, 130 * fl);
    g.addColorStop(0, 'rgba(255,200,80,0.55)'); g.addColorStop(0.25, 'rgba(255,140,40,0.28)'); g.addColorStop(0.55, 'rgba(255,90,20,0.1)'); g.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH); ctx.restore();

    const list = [...this.heroes].sort((a, b) => a.y - b.y);
    let firePut = false;
    for (const h of list) {
      if (!firePut && h.y > FIRE.y - 2) { this.drawFire(ctx, t); firePut = true; }
      this.drawHero(ctx, h, t);
    }
    if (!firePut) this.drawFire(ctx, t);
    for (const h of this.heroes) this.drawName(ctx, h);
    this.drawFx(ctx);
  }

  drawHero(ctx, h, t) {
    if (h.hide >= 0.95) return;
    const S = this.S, sel = this.sel === h, hov = this.hover === h;
    const sit = !h.standing && !h.walking && !h.target && h.rising <= 0;
    const riseK = h.rising > 0 ? 1 - h.rising / 0.28 : 1;
    const x = Math.round(h.x + (h.shake > 0 ? Math.sin(t * 60) * 2 : 0));
    const bob = h.walking ? Math.sin(t * 14) * 1.2 : (sit ? Math.sin(t * 2.2 + h.hx) * 0.4 : Math.sin(t * 3 + h.hx) * 0.6);
    const y = Math.round(h.y + bob);
    const alpha = h.hide > 0 ? Math.max(0, 1 - h.hide) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.ellipse(x, Math.round(h.y) + 1, sit ? 13 : 11, sit ? 3.6 : 3.2, 0, 0, Math.PI * 2); ctx.fill();
    if (sit) {
      ctx.fillStyle = '#2a1a10'; ctx.fillRect(x - 9, Math.round(h.y) - 1, 18, 3);
      ctx.fillStyle = '#4a2c18'; ctx.fillRect(x - 8, Math.round(h.y) - 2, 16, 2);
    }
    const anim = h.walking ? 'walk' : 'idle';
    if (!h.free) ctx.filter = 'grayscale(0.85) brightness(0.72) contrast(1.05)';
    else if (hov || sel) ctx.filter = 'brightness(1.22)';
    // sentado: leve achique (sin aplastar); al levantarse interpola a 1
    const sy = sit ? 0.86 : lerp(0.86, 1, Math.min(1, riseK));
    const sx = sit ? 1.04 : 1;
    const ok = S.draw(ctx, h.cls, x, y, t + h.hx * 0.01, {
      anim, flip: h.face < 0, scale: SC, alpha, sy, sx,
    });
    ctx.filter = 'none';
    if (!ok) { ctx.fillStyle = CLASSES[h.cls].color; ctx.fillRect(x - 8, y - (sit ? 20 : 26), 16, sit ? 20 : 26); }
    if (!h.free && this.lock.complete) ctx.drawImage(this.lock, x - 8, Math.round(h.y) - 14, 16, 16);
    ctx.restore();
  }

  drawName(ctx, h) {
    if (h.hide > 0.7) return;
    const sel = this.sel === h, hov = this.hover === h;
    const hh = this.heroH(h);
    const txt = CLASSES[h.cls].name;
    ctx.font = '9px TBHPixel, monospace'; ctx.textAlign = 'center';
    const x = Math.round(h.x), y = Math.round(h.y - hh - 5);
    ctx.globalAlpha = h.hide > 0 ? 1 - h.hide : 1;
    ctx.fillStyle = '#000';
    for (const [ox, oy] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1]]) ctx.fillText(txt, x + ox, y + oy);
    ctx.fillStyle = !h.free ? '#a8a49a' : sel ? '#ffffff' : hov ? '#ffe9a8' : '#e9d9a8';
    ctx.fillText(txt, x, y);
    ctx.globalAlpha = 1;
  }

  drawFire(ctx, t) {
    const fx = FIRE.x, fy = FIRE.y;
    const frames = this.fireFrames || [];
    const fr = frames[Math.floor(t * 8) % (frames.length || 1)];
    if (fr && fr.complete && fr.naturalWidth) {
      ctx.drawImage(fr, Math.round(fx - 16), Math.round(fy - 30), 32, 32);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.max(0, 1 - s.t / s.life);
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    ctx.restore();
  }

  drawFx(ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of this.fx) {
      const a = 1 - p.t / p.life;
      ctx.globalAlpha = a; ctx.fillStyle = p.c;
      if (p.ring) ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
      else ctx.fillRect(Math.round(p.x), Math.round(p.y), p.sz || 1, p.sz || 1);
    }
    ctx.restore();
  }
}
