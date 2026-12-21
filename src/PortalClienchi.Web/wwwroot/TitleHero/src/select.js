// Pantalla de elección de héroe: héroes sentados alrededor de la hoguera.
// Al tocar uno libre: se para, camina con ease hasta el fuego → ficha. Al confirmar: teletransporte y arranca.
// Bloqueados: grisados visibles + candado a los pies.
import { CLASSES, SKILLS, FREE_CLASSES, CODE_CLASSES, ASSET_V } from './data.js';
import { SkillPreview } from './skillprev.js';
import { loadImage } from './loader.js';

const SW = 400, SH = 224;
const FIRE = { x: 200, y: 134 };   // centro del círculo de piedras de campfire_bg (PixelLab, 14/12: sin fogata pintada)
const SC = 1.4;
const PORTAL = { x: 202, y: 34 };    // al confirmar se abre un portal al final del sendero del bosque y el héroe se mete
const RISE = 0.5;                    // lo que tarda en pararse (animación «stand» de PixelLab)
// Sentados en ronda alrededor del fuego (dejando el frente libre para ver la hoguera)
const LAYOUT = [
  // los tres de siempre
  ['ranger', 148, 102],
  ['knight', 252, 102],
  ['priest', 200, 184],
  // los que aparecen al decir la clave en la piedra (último valor = 1)
  ['fisher', 122, 138, 1],
  ['sorcerer', 152, 170, 1],
  ['chef', 284, 136, 1],
  ['hunter', 248, 170, 1],
  ['dad', 304, 166, 1],
];
const STONE = { x: 44, y: 204, w: 30, h: 38 };   // la piedra rúnica donde se dice la clave
const rnd = (a, b) => a + Math.random() * (b - a);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const lerp = (a, b, t) => a + (b - a) * t;

export class Campfire {
  constructor(host, sprites, { assets = 'assets/', lockText = () => '', onChoose = () => {}, onExit = null, codeOk = false, onCode = () => false } = {}) {
    this.codeOk = codeOk; this.onCode = onCode;
    this.host = host; this.S = sprites; this.assets = assets; this.lockText = lockText; this.onChoose = onChoose; this.onExit = onExit;
    host.innerHTML = `<div class="tbh-camp"><canvas class="tbh-campcv" width="${SW}" height="${SH}"></canvas>
      ${onExit ? '<button type="button" class="tbh-camp-exit" data-camp-exit>◀ Volver al inicio</button>' : ''}<div class="tbh-camptitle">Elige a tu héroe</div><div class="tbh-camphint">Toca un héroe para conocerlo</div>
      <div class="tbh-campcard" hidden></div>
      <div class="tbh-code" hidden><div class="tbh-code-box"><b>La piedra susurra…</b><small>Decí la palabra y se abre la fogata.</small>
        <input class="tbh-code-in" maxlength="24" placeholder="la clave" autocomplete="off" spellcheck="false"><div class="tbh-code-msg"></div>
        <div class="tbh-code-btns"><button type="button" data-code="ok">Susurrar</button><button type="button" data-code="no">Volver</button></div></div></div></div>`;
    this.cv = host.querySelector('canvas'); this.ctx = this.cv.getContext('2d'); this.ctx.imageSmoothingEnabled = false;
    this.card = host.querySelector('.tbh-campcard');
    this.codeEl = host.querySelector('.tbh-code'); this.codeIn = host.querySelector('.tbh-code-in'); this.codeMsg = host.querySelector('.tbh-code-msg');
    this.stoneImg = loadImage(assets + 'ui/runestone.png?v=' + ASSET_V, new Image(), { first: true });
    this.hint = host.querySelector('.tbh-camphint');
    this.bg = loadImage(assets + 'campfire_bg.png?v=' + ASSET_V, new Image(), { first: true });
    this.fireFrames = [1, 2, 3, 4].map((n) => {
      return loadImage(assets + `ui/fire/f${n}.png?v=` + ASSET_V, new Image(), { first: true });
    });
    this.lock = loadImage(assets + 'ui/icons/lock.png?v=' + ASSET_V, new Image(), { first: true });
    this.portalFrames = Array.from({ length: 16 }, (_, n) => loadImage(`${assets}ui/portal/${n + 1}.png?v=${ASSET_V}`, new Image()));
    this.portal = null;   // { t, open } mientras el elegido se va
    // retratos de la ficha precargados: si se pedían al abrirla, la ficha se reacomodaba cuando llegaba la imagen
    this.portraits = Object.fromEntries(LAYOUT.map(([cls]) => [cls, loadImage(`${assets}portraits/${cls}.png?v=${ASSET_V}`)]));
    this.heroes = LAYOUT.map(([cls, x, y, flag]) => ({
      cls, hx: x, hy: y, x, y,
      walking: false, standing: false, rising: 0,
      face: x > FIRE.x ? -1 : 1,
      free: FREE_CLASSES.includes(cls) || (this.codeOk && CODE_CLASSES.includes(cls)),
      code: !!flag,
      shake: 0, hide: flag && !this.codeOk ? 1 : 0, teleport: 0,
      target: null, path: null,
    }));
    this.sel = null; this.hover = null; this.sparks = []; this.fx = []; this.t = 0; this.cardAt = 0;
    this.leaving = null;
    this.cv.addEventListener('mousemove', (e) => { this.hover = this.at(e); this.cv.style.cursor = this.hover ? 'pointer' : 'default'; });
    this.cv.addEventListener('mouseleave', () => { this.hover = null; });
    this.cv.addEventListener('click', (e) => { const h = this.at(e); if (h?.stone) this.openCode(); else if (h) this.pick(h); });
    this.codeEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-code]');
      if (b?.dataset.code === 'ok') this.tryCode(); else if (b?.dataset.code === 'no' || e.target === this.codeEl) this.closeCode();
    });
    this.codeIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') this.tryCode(); else if (e.key === 'Escape') this.closeCode(); });
    this.card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-camp]');
      if (!b) return;
      if (b.dataset.camp === 'back') this.back();
      else if (b.dataset.camp === 'choose' && this.sel) this.confirm(this.sel);
    });
    host.querySelector('[data-camp-exit]')?.addEventListener('click', () => { if (!this.leaving) this.onExit?.(); });   // vuelve a la pantalla principal
    this.last = performance.now();
    this.loop = (now) => { this.raf = requestAnimationFrame(this.loop); this.step(Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.draw(); };
    this.raf = requestAnimationFrame(this.loop);
  }

  // La piedra: al decir la clave se abre la fogata y aparecen los otros cinco héroes
  openCode() {
    if (this.leaving || this.codeOk) return;
    this.back();
    this.codeMsg.textContent = ''; this.codeIn.value = ''; this.codeEl.hidden = false;
    this.burst(STONE.x, STONE.y - 8, 10, ['#7fffa0', '#c8ffd8', '#ffffff']);
    setTimeout(() => this.codeIn.focus(), 30);
  }
  closeCode() { this.codeEl.hidden = true; }
  tryCode() {
    if (this.onCode(this.codeIn.value)) {
      this.codeOk = true; this.codeEl.hidden = true; this.hint.hidden = false;
      this.flare = 1.4;
      this.burst(FIRE.x, FIRE.y, 40, ['#7fffa0', '#ffe27a', '#ffffff', '#ff9a2a']);
      this.burst(STONE.x, STONE.y - 8, 24, ['#7fffa0', '#c8ffd8', '#ffffff']);
      let k = 0;
      for (const h of this.heroes) if (h.code) { h.free = true; h.hide = 1; h.appear = 0.9 + k * 0.28; h.appearMax = 0.9; k++; }
    } else {
      this.codeMsg.textContent = 'La piedra no responde…';
      this.codeEl.classList.remove('shake'); void this.codeEl.offsetWidth; this.codeEl.classList.add('shake');
      this.codeIn.select();
    }
  }

  prevHide() { this.prev?.hide(); }
  destroy() { cancelAnimationFrame(this.raf); this.prev?.destroy(); this.host.innerHTML = ''; }

  heroH(h) {
    const sit = !h.standing && !h.walking && !h.target && h.rising <= 0;
    const k = sit ? 'sit_' + h.cls : h.cls;
    return Math.max(22, (this.S.height(k) || this.S.height(h.cls) || 30) * SC);
  }
  heroR(h) { return Math.max(12, Math.round(this.heroH(h) * 0.36)); }

  at(e) {
    const r = this.cv.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * SW, py = ((e.clientY - r.top) / r.height) * SH;
    if (!this.codeOk && px > STONE.x - STONE.w / 2 && px < STONE.x + STONE.w / 2 && py > STONE.y - STONE.h && py < STONE.y + 4) return { stone: true, x: STONE.x, y: STONE.y };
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
    this.card.hidden = true; this.prevHide(); this.cardFor = null;
    if (this.sel) this.seat(this.sel);
    this.sel = h;
    this.hint.hidden = true;
    if (h.free) {
      // se para un instante y luego camina con ease hasta la hoguera
      h.rising = RISE;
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

  // Al elegir: se abre un portal entre los árboles, el héroe camina hasta él y se mete (y en el juego cae desde otro portal)
  confirm(h) {
    if (!h?.free || this.leaving) return;
    this.leaving = { cls: h.cls, t: 0, h, phase: 'open' };
    this.card.hidden = true; this.prevHide();
    h.hide = 0;
    this.portal = { t: 0 };
    this.burst(PORTAL.x, PORTAL.y + 10, 22, ['#9fe0ff', '#ffffff', '#c06bff', '#7fd0ff']);
  }

  back() {
    if (this.leaving) return;
    if (this.sel) this.seat(this.sel);
    this.sel = null; this.card.hidden = true; this.prevHide(); this.cardFor = null; this.hint.hidden = false;
  }

  step(dt) {
    this.t += dt;
    if (this.flare > 0) this.flare = Math.max(0, this.flare - dt);
    for (const h of this.heroes) {
      if (h.code && !this.codeOk) { h.hide = 1; continue; }   // siguen escondidos hasta decir la clave
      if (h.appear > 0) {   // aparece de a uno, con chispas
        h.appear -= dt;
        const left = h.appear / (h.appearMax || 0.9);
        if (left <= 1) { const was = h.hide; h.hide = Math.max(0, Math.min(1, left)); if (was >= 1 && h.hide < 1) this.burst(h.hx, h.hy, 14, ['#7fffa0', '#ffe27a', '#ffffff']); }
        if (h.appear <= 0) { h.appear = 0; h.hide = 0; }
        continue;
      }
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
          if (!this.leaving) h.face = h.x > FIRE.x ? -1 : 1;
        }
      }
      if (h.shake > 0) h.shake -= dt;
    }

    // ficha al llegar caminando
    if (this.sel && this.sel.free && this.sel.target && !this.sel.walking && !this.sel.path && this.sel.rising <= 0 && this.card.hidden && !this.leaving && this.cardFor !== this.sel) {
      this.showCard(this.sel);
    }
    if (this.sel && !this.sel.free && this.card.hidden && this.t >= this.cardAt && this.cardFor !== this.sel) this.showCard(this.sel);

    if (this.portal) this.portal.t += dt;
    if (this.leaving) {
      const L = this.leaving, h = L.h;
      L.t += dt;
      if (L.phase === 'open' && L.t > 0.45) {   // camina hasta el portal
        L.phase = 'walk';
        const dist = Math.hypot(PORTAL.x - h.x, PORTAL.y + 14 - h.y);
        h.path = { x0: h.x, y0: h.y, x1: PORTAL.x, y1: PORTAL.y + 14, t: 0, dur: Math.max(0.6, dist / 80) };
        h.standing = true; h.walking = true; h.face = PORTAL.x >= h.x ? 1 : -1;
      }
      if (L.phase === 'walk' && !h.path) { L.phase = 'in'; L.t2 = 0; }
      if (L.phase === 'in') {                   // se achica girando hacia adentro del portal
        L.t2 += dt; h.hide = Math.min(1, L.t2 / 0.4);
        if (L.t2 > 0.4 && !L.flash) { L.flash = true; this.burst(PORTAL.x, PORTAL.y + 12, 26, ['#ffffff', '#9fe0ff', '#ffe27a']); }
        if (L.t2 > 0.85) { const cls = L.cls; this.leaving = null; this.onChoose(cls); return; }
      }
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
    // cada habilidad con su ícono (PixelLab) y si es Poder o Ulti
    const skills = sk.map((s, k) => `<div class="tbh-cc-sk" data-k="${k}" tabindex="0" title="Pasá el mouse para ver cómo se ve"><img src="${this.assets}ui/skills/${s.id}.png?v=${ASSET_V}" width="36" height="36" alt="" onerror="this.style.visibility='hidden'"><div><b>${esc(s.name)}</b> <em>${k ? 'Ulti' : 'Poder'}</em><span>${esc(s.text)}</span></div></div>`).join('');
    const foot = h.free
      ? `<button data-camp="choose" class="tbh-cc-go">¡Empezar con ${esc(c.name)}!</button>`
      : `<div class="tbh-cc-lock"><img src="${this.assets}ui/icons/lock.png" width="16" height="16" alt=""> ${esc(this.lockText(h.cls))}</div>`;
    this.card.innerHTML = `<div class="tbh-cc-art">${art}</div><div class="tbh-cc-info">
      <div class="tbh-cc-name" style="color:${c.color}">${esc(c.name)}</div>
      <div class="tbh-cc-desc">${esc(c.desc)}</div>${stats}<div class="tbh-cc-sub">Habilidades</div>${skills}
      <div class="tbh-cc-foot">${foot}<button data-camp="back">Volver</button></div></div>`;
    // al pasar el mouse (o tocar) por una habilidad: mini demo con el motor real lanzándola
    this.prevHide();
    this.card.querySelectorAll('.tbh-cc-sk').forEach((row) => {
      const k = +row.dataset.k, s0 = sk[k];
      const open = () => { this.prev ||= new SkillPreview(this.host.querySelector('.tbh-camp'), this.S); this.prev.show(h.cls, s0, k > 0, row); };
      row.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') open(); });
      row.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') this.prevHide(); });
      row.addEventListener('focus', open); row.addEventListener('blur', () => this.prevHide());
      row.addEventListener('click', () => { if (this.prev && !this.prev.el.hidden && this.prev.skill === s0) this.prevHide(); else open(); });   // en celular: tocar
    });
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
    if (this.bg.complete && this.bg.naturalWidth) { ctx.filter = 'brightness(1.05)'; ctx.drawImage(this.bg, 0, 0, SW, SH); ctx.filter = 'none'; }
    const fl = 0.82 + 0.18 * Math.sin(t * 14) + 0.08 * Math.sin(t * 37) + 0.04 * Math.sin(t * 71);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(FIRE.x, FIRE.y - 8, 2, FIRE.x, FIRE.y - 8, 130 * fl);
    g.addColorStop(0, 'rgba(255,180,70,0.3)'); g.addColorStop(0.25, 'rgba(255,140,40,0.22)'); g.addColorStop(0.55, 'rgba(255,90,20,0.1)'); g.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH); ctx.restore();

    this.fl = fl;
    this.drawPortal(ctx, t);
    const list = [...this.heroes].sort((a, b) => a.y - b.y);
    let firePut = false;
    for (const h of list) {
      if (!firePut && h.y > FIRE.y - 2) { this.drawFire(ctx, t); firePut = true; }
      this.drawHero(ctx, h, t);
    }
    if (!firePut) this.drawFire(ctx, t);
    this.drawStone(ctx, t);
    // (los nombres ya no se dibujan en la fogata: se ven en la tarjeta al tocar a cada héroe)
    this.drawFx(ctx);
  }

  drawHero(ctx, h, t) {
    if (h.hide >= 0.95) return;
    const S = this.S, sel = this.sel === h, hov = this.hover === h;
    const sit = !h.standing && !h.walking && !h.target && h.rising <= 0;
    const hasSit = S.hasAnim('sit_' + h.cls, 'seated');
    if (sit && !hasSit) return;   // el dibujo sentado todavía no cargó: no se muestra parado (se veía un «refresh» al entrar y que se sentaran de golpe)
    const x = Math.round(h.x + (h.shake > 0 ? Math.sin(t * 60) * 2 : 0));
    const bob = h.walking ? Math.sin(t * 14) * 1.2 : (sit ? Math.sin(t * 2.2 + h.hx) * 0.4 : Math.sin(t * 3 + h.hx) * 0.6);
    const y = Math.round(h.y + bob);
    const alpha = h.hide > 0 ? Math.max(0, 1 - h.hide) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.ellipse(x, Math.round(h.y) + 1, sit ? 13 : 11, sit ? 3.6 : 3.2, 0, 0, Math.PI * 2); ctx.fill();
    if (sit || h.rising > 0) {   // tronco donde están sentados
      const ly = Math.round(h.hy);
      ctx.fillStyle = '#12161c'; ctx.fillRect(x - 11, ly - 2, 22, 4);          // piedra donde se sientan (ya no hay troncos)
      ctx.fillStyle = '#5f6d75'; ctx.fillRect(x - 10, ly - 3, 20, 3);
      ctx.fillStyle = '#8a9aa2'; ctx.fillRect(x - 8, ly - 3, 13, 1);
      ctx.fillStyle = '#4f7a4a'; ctx.fillRect(x + (h.face < 0 ? 3 : -8), ly - 3, 4, 1);
    }
    // la luz del fuego le pega más o menos según titila (y más a los que están cerca)
    const near = Math.max(0, 1 - Math.hypot(h.x - FIRE.x, (h.y - FIRE.y) * 1.6) / 170);
    const light = 0.78 + near * 0.35 * (this.fl || 1);
    if (!h.free) ctx.filter = 'grayscale(0.85) brightness(0.72) contrast(1.05)';
    else ctx.filter = `brightness(${(hov || sel ? 1.2 : 1) * light}) sepia(${(0.22 * near).toFixed(2)})`;
    let ok;
    if (hasSit && sit) ok = S.draw(ctx, 'sit_' + h.cls, x, Math.round(h.y), t + h.hx * 0.37, { anim: 'seated', flip: h.face < 0, scale: SC, alpha });
    else if (hasSit && h.rising > 0) ok = S.draw(ctx, 'sit_' + h.cls, x, Math.round(h.y), t, { anim: 'stand', t: RISE - h.rising, flip: h.face < 0, scale: SC, alpha });
    else {
      // entrando al portal: se achica girando
      const L = this.leaving, into = L && L.h === h && L.phase === 'in' ? Math.min(1, L.t2 / 0.4) : 0;
      ok = S.draw(ctx, h.cls, x, y, t + h.hx * 0.01, { anim: h.walking ? 'walk' : 'idle', flip: h.face < 0, scale: SC * (1 - into * 0.85), alpha });
    }
    ctx.filter = 'none';
    if (!ok) { ctx.fillStyle = CLASSES[h.cls].color; ctx.fillRect(x - 8, y - (sit ? 20 : 26), 16, sit ? 20 : 26); }
    if (!h.free && this.lock.complete) ctx.drawImage(this.lock, x - 8, Math.round(h.y) - 14, 16, 16);
    ctx.restore();
  }

  drawName(ctx, h) {
    if (h.hide > 0.7) return;
    if (!h.standing && !h.walking && !h.target && h.rising <= 0 && !this.S.hasAnim('sit_' + h.cls, 'seated')) return;   // todavía no está dibujado
    const sel = this.sel === h, hov = this.hover === h;
    const hh = this.heroH(h);
    const txt = CLASSES[h.cls].name;
    ctx.font = '9px TBHPixel, monospace'; ctx.textAlign = 'center';
    const x = Math.round(h.x), y = Math.round(h.y - hh - 5);
    ctx.globalAlpha = h.hide > 0 ? 1 - h.hide : 1;
    // cartelito oscuro detrás del nombre (con el color de la clase en el borde) para que se lea sobre cualquier fondo
    const w = Math.ceil(ctx.measureText(txt).width), col = !h.free ? '#8a8a92' : CLASSES[h.cls].color;
    ctx.fillStyle = 'rgba(6, 8, 20, 0.78)'; ctx.fillRect(x - w / 2 - 4, y - 9, w + 8, 12);
    ctx.fillStyle = col; ctx.fillRect(x - w / 2 - 4, y + 3, w + 8, 1); ctx.fillRect(x - w / 2 - 4, y - 10, w + 8, 1);
    ctx.fillStyle = '#000';
    for (const [ox, oy] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1]]) ctx.fillText(txt, x + ox, y + oy);
    ctx.fillStyle = !h.free ? '#b8b4aa' : sel ? '#ffffff' : hov ? '#fff3c8' : '#f3e6b8';
    ctx.fillText(txt, x, y);
    ctx.globalAlpha = 1;
  }

  drawStone(ctx, t) {
    const im = this.stoneImg, k = this.codeOk ? 0.35 : 1, hov = this.hover?.stone;
    if (this.flare > 0) {   // la fogata se agranda un instante al abrirse
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(FIRE.x, FIRE.y - 8, 4, FIRE.x, FIRE.y - 8, 150 * (1.4 - this.flare * 0.4));
      g.addColorStop(0, `rgba(160,255,190,${0.45 * this.flare})`); g.addColorStop(1, 'rgba(60,200,120,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, SW, SH); ctx.restore();
    }
    if (im?.complete && im.naturalWidth) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pul = 0.5 + 0.5 * Math.sin(t * 2.4), g = ctx.createRadialGradient(STONE.x, STONE.y - 18, 2, STONE.x, STONE.y - 18, 52);
      g.addColorStop(0, `rgba(110,255,170,${(0.5 + 0.35 * pul + (hov ? 0.2 : 0)) * k})`); g.addColorStop(0.5, `rgba(60,230,120,${(0.22 + 0.15 * pul) * k})`); g.addColorStop(1, 'rgba(40,200,100,0)');
      ctx.fillStyle = g; ctx.fillRect(STONE.x - 56, STONE.y - 76, 112, 112);
      ctx.restore();
      ctx.drawImage(im, Math.round(STONE.x - 24), Math.round(STONE.y - 46), 48, 48);
    }
    if (!this.codeOk) {
      ctx.save(); ctx.font = '9px TBHPixel, monospace'; ctx.textAlign = 'center';
      const txt = '???', w = Math.ceil(ctx.measureText(txt).width);
      ctx.fillStyle = 'rgba(6,8,20,.78)'; ctx.fillRect(STONE.x - w / 2 - 4, STONE.y - 62, w + 8, 12);
      ctx.fillStyle = '#7fffa0'; ctx.fillRect(STONE.x - w / 2 - 4, STONE.y - 50, w + 8, 1);
      ctx.fillStyle = hov ? '#ffffff' : '#c8ffd8'; ctx.fillText(txt, STONE.x, STONE.y - 53);
      ctx.restore();
      if (Math.random() < 0.3) this.fx.push({ x: STONE.x + rnd(-14, 14), y: STONE.y - rnd(4, 40), vx: rnd(-6, 6), vy: rnd(-26, -8), life: rnd(0.7, 1.4), t: 0, c: Math.random() < 0.5 ? '#7fffa0' : '#e8fff0', sz: Math.random() < 0.3 ? 2 : 1 });
    }
  }

  drawFire(ctx, t) {
    const fx = FIRE.x, fy = FIRE.y;
    const frames = this.fireFrames || [];
    const fr = frames[Math.floor(t * 8) % (frames.length || 1)];
    if (fr && fr.complete && fr.naturalWidth) {
      ctx.drawImage(fr, Math.round(fx - 20), Math.round(fy - 34), 40, 40);   // fuego centrado en el círculo de piedras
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

  // Portal entre los árboles (anillo animado de PixelLab; el centro oscuro no suma con «lighter»)
  drawPortal(ctx, t) {
    if (!this.portal) return;
    const u = Math.min(1, this.portal.t / 0.45), closing = this.leaving?.phase === 'in' ? Math.min(1, (this.leaving.t2 - 0.35) / 0.5) : 0;
    const k = Math.max(0, u * (1 - Math.max(0, closing)));
    if (k <= 0) return;
    const fr = this.portalFrames[Math.floor(t * 14) % 16];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(PORTAL.x, PORTAL.y, 2, PORTAL.x, PORTAL.y, 46 * k);
    g.addColorStop(0, 'rgba(160,220,255,.45)'); g.addColorStop(1, 'rgba(120,80,255,0)');
    ctx.fillStyle = g; ctx.fillRect(PORTAL.x - 50, PORTAL.y - 50, 100, 100);
    if (fr?.complete && fr.naturalWidth) ctx.drawImage(fr, Math.round(PORTAL.x - 24 * k), Math.round(PORTAL.y - 30 * k), Math.round(48 * k), Math.round(60 * k));
    ctx.restore();
    if (Math.random() < 0.5) this.fx.push({ x: PORTAL.x + rnd(-16, 16) * k, y: PORTAL.y + rnd(-20, 20) * k, vx: rnd(-10, 10), vy: rnd(-30, -6), life: rnd(0.3, 0.6), t: 0, c: Math.random() < 0.5 ? '#9fe0ff' : '#c06bff', sz: 1 });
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
