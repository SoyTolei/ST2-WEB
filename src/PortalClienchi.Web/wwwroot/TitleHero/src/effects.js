// Sistema de efectos visuales liviano (Canvas 2D): partículas, proyectiles, anillos, haces de luz, fantasmas de muerte,
// sacudida de cámara y destello. Todas las coordenadas son de pantalla (ya espejadas).
import { W, H, TOP, VIEW_H, GROUND_Y, ASSET_V } from './data.js';
import { drawDigits } from './digits.js';
import { tinyText } from './tinyfont.js';
import { loadImage, fetchJson } from './loader.js';
import { snap } from './px.js';

// Atlas de efectos (scripts/bejermancia_fx_atlas.py): las ~43 hojas juntas en 2 imágenes + 1 índice. Se pide una sola vez
// por página (la demo de la portada y el juego lo comparten). Antes eran ~90 pedidos sueltos y Cloudflare baneaba (1015).
const ATLAS = { p: null };
function loadAtlas(base, v) {
  if (!ATLAS.p) {
    ATLAS.p = fetchJson(`${base}atlas.json${v}`).then((j) => ({
      sheets: j.sheets || {},
      imgs: (j.images || []).map((f) => { const im = new Image(); loadImage(`${base}${f}${v}`, im, { first: true }); return im; }),
    })).catch(() => null);
  }
  return ATLAS.p;
}

// Texto pixel nítido en la grilla del juego: la fuente TBHPixel tiene 12 px por em (grilla de 85 en 1020), así que a 12px
// cada punto de la letra es un píxel exacto. Se binariza (sin suavizado) y se le pone contorno negro; queda en caché.
const TXT = new Map();
const rgbOf = (() => { let g; return (col) => { g ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 1, 1); g.fillStyle = col; g.fillRect(0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data; }; })();
export function textSprite(text, color = '#ffffff', outline = '#000000') {
  const key = `${text}|${color}|${outline}`;
  let cv = TXT.get(key);
  if (cv) return cv;
  const font = '12px TBHPixel, monospace';
  const probe = document.createElement('canvas').getContext('2d'); probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + 4, h = 17;
  cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(text, 2, 12);
  const src = g.getImageData(0, 0, w, h).data, on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = src[i * 4 + 3] >= 110 ? 1 : 0;
  const out = g.createImageData(w, h), d = out.data, c = rgbOf(color), o = rgbOf(outline);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let col = null;
    if (on[i]) col = c;
    else if ((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < h - 1 && on[i + w]) || (x > 0 && y > 0 && on[i - w - 1])) col = o;
    if (col) { d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255; }
  }
  g.clearRect(0, 0, w, h); g.putImageData(out, 0, 0);
  if (!document.fonts || document.fonts.check(font)) { TXT.set(key, cv); if (TXT.size > 160) TXT.delete(TXT.keys().next().value); }
  return cv;
}
// dibuja el texto centrado en x, con la línea base aproximada en y (centro vertical de las mayúsculas)
export function pixelText(ctx, text, x, y, color, alpha = 1, outline) {
  const cv = textSprite(String(text), color, outline);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = alpha;
  ctx.drawImage(cv, Math.round(x - cv.width / 2), Math.round(y - 8));
  ctx.restore();
  return cv.width;
}

const MAX_PARTICLES = 900;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const mx = (x) => W - x;

export class Fx {
  constructor() {
    this.p = [];         // partículas
    this.proj = [];      // proyectiles
    this.ghosts = [];    // enemigos muriendo
    this.beams = [];     // haces de luz de botín
    this.pops = [];      // textos grandes (NIVEL!, JEFE!)
    this.timers = [];    // acciones diferidas (se pausan junto con el juego)
    this.bolts = [];     // rayos
    this.arcs = [];      // tajos en arco
    this.lines = [];     // rayos de luz radiales (starburst)
    this.clips = [];     // spritesheets de VFX (PixelLab)
    this.sheets = {};    // catálogo de sheets precargados
    this.mouse = null;
    this.shakeAmt = 0;
    this.flashA = 0; this.flashC = '#ffffff';
    this.sweeps = [];
    this.chests = [];
    this.level = 'high'; // siempre alto
    // chalas de PixelLab (hoja de cannabis de 24 px, dos variantes): proyectiles y hojas que caen
    // Pedro (el bebé) volando y el cochecito de la ulti del Padre de Pedro (PixelLab)
    this.pedroImg = new Image(); loadImage(`assets/fx/pedro.png?v=${ASSET_V}`, this.pedroImg);
    this.strollerImg = new Image(); loadImage(`assets/fx/cochecito.png?v=${ASSET_V}`, this.strollerImg);
    this.cupImg = new Image(); loadImage(`assets/fx/copa.png?v=${ASSET_V}`, this.cupImg);   // la copa gigante de Apertura 2009
    this.leafImgs = ['a', 'b'].map((k) => { const im = new Image(); loadImage(`assets/fx/chala_${k}.png?v=${ASSET_V}`, im); return im; });
  }

  // Registra un atlas de VFX (PNG + JSON estilo Aseprite / PixelLab game-pack). No se pide enseguida: se carga
  // la primera vez que se usa, o de a uno y despacio unos segundos después de arrancar (Cloudflare corta con 429
  // si llegan muchos pedidos juntos).
  loadSheet(key, pngUrl, jsonUrl, { now = false } = {}) {
    const entry = { img: new Image(), frames: [], ok: false, started: false, pivot: { x: 0.5, y: 0.5 }, pngUrl, jsonUrl };
    this.sheets[key] = entry;
    if (now || /\.png(\?|$)/.test(pngUrl)) this.startSheet(entry);   // con el atlas todo sale de 3 pedidos: se arranca ya
    else {
      (this._warm ||= []).push(entry);
      if (!this._warmT) this._warmT = setTimeout(() => this.warmNext(), 6000);
    }
  }
  warmNext() {
    const e = (this._warm || []).shift();
    if (!e) return;
    this.startSheet(e);
    this._warmT = setTimeout(() => this.warmNext(), 450);
  }
  startSheet(entry) {
    if (entry.started) return;
    entry.started = true;
    // primero el atlas; si no está (o falta esta hoja), los archivos sueltos de siempre
    const m = /^(.*\/)([^/?]+)\.png(\?.*)?$/.exec(entry.pngUrl);
    if (m) {
      loadAtlas(m[1], m[3] || '').then((a) => {
        const sh = a?.sheets[m[2]];
        if (!sh) { this.startLoose(entry); return; }
        const img = a.imgs[sh.a];
        entry.img = img;
        entry.frames = sh.f.map(([x, y, w, h, dur, px, py]) => ({ x, y, w, h, dur: (dur || 60) / 1000, px, py }));
        if (entry.frames[0]) entry.pivot = { x: entry.frames[0].px, y: entry.frames[0].py };
        if (img.complete && img.naturalWidth > 0) entry.ok = true;
        else img.addEventListener('load', () => { entry.ok = true; });
      });
      return;
    }
    this.startLoose(entry);
  }
  startLoose(entry) {
    const img = entry.img;
    fetchJson(entry.jsonUrl).then((j) => {
      const list = Array.isArray(j.frames) ? j.frames : Object.values(j.frames || {});
      entry.frames = list.map((f) => ({
        x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h,
        dur: (f.duration || 60) / 1000,
        px: f.pivot?.x ?? 0.5, py: f.pivot?.y ?? 0.5,
      }));
      if (entry.frames[0]) entry.pivot = { x: entry.frames[0].px, y: entry.frames[0].py };
      entry.ok = entry.img.complete && entry.img.naturalWidth > 0;
    }).catch(() => {});
    img.addEventListener('load', () => { entry.ok = entry.frames.length > 0; });
    loadImage(entry.pngUrl, img);
  }

  // Reproduce un sheet en (x,y). scale ~0.5-0.7 para la tira de 60px
  play(key, x, y, { scale = 0.55, flip = false, tint = null } = {}) {
    if (!this.on) return;
    const s = this.sheets[key];
    if (!s) return;
    if (!s.started) this.startSheet(s);          // primera vez: se pide ahora y se ve desde la próxima
    if (!s.frames.length) return;
    if (!tint && this.tintUntil > performance.now()) tint = this.defaultTint;   // poder teñido con el elemento del héroe
    this.clips.push({ key, x, y, t: 0, i: 0, scale, flip, tint });
  }

  get on() { return this.level !== 'off'; }
  scale() { return this.level === 'low' ? 0.4 : 1; }

  add(o) {
    if (!this.on || this.p.length >= MAX_PARTICLES) return;
    this.p.push({ x: 0, y: 0, vx: 0, vy: 0, ay: 0, drag: 0, life: 0.5, t: 0, size: 1, color: '#fff', shape: 'px', fade: true, glow: false, ...o });
  }

  burst(x, y, n, { speed = 40, angle = 0, spread = Math.PI * 2, life = 0.5, colors = ['#fff'], size = 1, gravity = 0, shape = 'px', drag = 1.5, glow = false } = {}) {
    n = Math.max(1, Math.round(n * this.scale()));
    for (let i = 0; i < n; i++) {
      const a = angle + rnd(-spread / 2, spread / 2), s = speed * rnd(0.4, 1);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, ay: gravity, life: life * rnd(0.6, 1.1), color: pick(colors), size, shape, drag, glow });
    }
  }

  ring(x, y, { r1 = 16, life = 0.3, color = '#fff', r0 = 2, width = 1 } = {}) {
    this.add({ x, y, shape: 'ring', r0, r1, life, color, width, glow: true });
  }

  sparkle(x, y, colors, n = 6, up = 24) {
    this.burst(x, y, n, { speed: up, angle: -Math.PI / 2, spread: 1.4, life: 0.7, colors, shape: 'star', gravity: -6, drag: 0.8, glow: true });
  }

  // Tajo en forma de media luna (additivo) que se abre y se desvanece
  arc(x, y, ang, { r = 12, span = 2.2, life = 0.22, color = '#fff', w = 2, grow = 1.5 } = {}) { if (this.on) this.arcs.push({ x, y, ang, r, span, life, t: 0, color, w, grow }); }
  // Rayos radiales de luz
  starburst(x, y, { n = 8, len = 14, life = 0.22, colors = ['#fff'], r0 = 2 } = {}) {
    if (!this.on) return;
    n = Math.max(2, Math.round(n * this.scale()));
    const base = Math.random() * Math.PI;
    for (let i = 0; i < n; i++) this.lines.push({ x, y, a: base + (i / n) * Math.PI * 2, len: len * rnd(0.6, 1.1), r0, life: life * rnd(0.8, 1.2), t: 0, color: colors[i % colors.length] });
  }
  // Anillo cromático: tres anillos rojo/verde/azul ligeramente desfasados (efecto de aberración)
  chroma(x, y, r1 = 20, life = 0.4) {
    if (!this.on) return;
    [['#ff4a6a', 0], ['#4aff9a', 0.05], ['#4a8aff', 0.1]].forEach(([c, d]) => this.later(d, () => this.ring(x, y, { r1: r1 * (1 + d * 2), color: c, life, width: 1 })));
  }
  // Espiral de partículas que gira alrededor de un punto
  spiral(x, y, { n = 14, r = 12, life = 0.5, colors = ['#fff'], rise = 12, turns = 1.2 } = {}) {
    if (!this.on) return;
    n = Math.max(3, Math.round(n * this.scale()));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 * turns, rr = r * (0.4 + (i / n) * 0.8);
      this.add({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.55, vx: -Math.sin(a) * 36, vy: Math.cos(a) * 20 - rise, life: life * rnd(0.8, 1.2), color: colors[i % colors.length], glow: true, drag: 2.4, size: 1 });
    }
  }
  // Aura: chispas de color que orbitan hacia arriba (al lanzar habilidades)
  aura(x, y, colors, n = 12) {
    if (!this.on) return;
    this.spiral(x, y + 6, { n, r: 9, life: 0.55, colors, rise: 30, turns: 1.6 });
    this.ring(x, y + 8, { r1: 17, color: colors[0], life: 0.35 });
  }

  // calm (Ajustes → Efectos suaves): temblor y destellos a un cuarto, para quien se maree
  shake(a) { if (this.on) this.shakeAmt = Math.min(4, Math.max(this.shakeAmt, a * (this.level === 'low' ? 0.5 : 1) * (this.calm ? 0.25 : 1))); }
  flash(c, a) { if (this.on) { this.flashC = c; this.flashA = Math.max(this.flashA, a * (this.calm ? 0.3 : 1)); } }
  sweep(color, life = 0.4) { if (this.on) this.sweeps.push({ color, t: 0, life }); }
  chest(worldX, color) {
    const waiting = this.chests.filter((c) => c.state === 'wait');
    if (waiting.length >= 2) waiting[0].state = 'open';
    this.chests.push({ x: worldX, color, state: 'wait', t: 0, age: 0, life: 1.25, ph: Math.random() * 6 });
  }

  // Dibuja una chala (imagen) centrada en x,y: size en px, rot en radianes (de a 1/16 de vuelta: sin bordes borrosos)
  drawLeaf(ctx, x, y, size = 24, rot = 0, alpha = 1, variant = 0) {
    const im = this.leafImgs?.[variant % 2];
    if (!im || !im.complete || !im.naturalWidth) return false;
    const st = Math.PI / 8;
    ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
    ctx.translate(snap(x), snap(y)); ctx.rotate(Math.round(rot / st) * st);
    ctx.drawImage(im, -size / 2, -size / 2, size, size);
    ctx.restore();
    return true;
  }
  // Borra todo lo que está en pantalla (al volver a la pestaña: no se muestra de golpe lo que pasó mientras estaba oculta)
  clear() {
    this.p = []; this.proj = []; this.ghosts = []; this.beams = []; this.pops = []; this.sweeps = []; this.chests = [];
    this.timers = []; this.bolts = []; this.arcs = []; this.lines = [];
  }
  // Pedro: tira de cuadros de 48x48 (n cuadros en fila). (x,y) = el centro de los pies; k = escala
  drawPedro(ctx, x, y, frame, k = 0.8, alpha = 1, flip = false) {
    const im = this.pedroImg; if (!im?.complete || !im.naturalWidth) return false;
    const n = Math.max(1, Math.round(im.naturalWidth / 24)), f = Math.max(0, Math.min(n - 1, frame | 0)), s = Math.round(24 * k);   // tira de cuadros de 24 px (pixelado como el resto)
    ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
    ctx.translate(snap(x), snap(y)); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, f * 24, 0, 24, 24, -s / 2, -s, s, s);
    ctx.restore(); return true;
  }
  drawStroller(ctx, x, y, k = 0.7, rot = 0) {   // el dibujo mira a la izquierda: en el mundo espejado hay que darlo vuelta
    const im = this.strollerImg; if (!im?.complete || !im.naturalWidth) return false;
    const s = Math.round(32 * k);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(snap(x), snap(y)); ctx.scale(-1, 1); ctx.rotate(rot);
    ctx.drawImage(im, -s / 2, -s * 0.85, s, s);
    ctx.restore(); return true;
  }
  projectile(o) { if (this.on) this.proj.push({ t: 0, trail: 0, ...o }); }
  beam(x, color, strong) { if (this.on) this.beams.push({ x, color, t: 0, life: strong ? 1.6 : 1.0, strong }); }
  pop(text, x, y, color) { if (this.on) this.pops.push({ text, x, y, color, t: 0, life: 0.85 }); }
  ghost(g) { if (this.on) this.ghosts.push({ t: 0, life: g.boss ? 0.7 : 0.4, ...g }); }
  later(sec, fn) { if (this.on) this.timers.push({ t: sec, fn }); }
  // rayo en zigzag desde (x0,y0) hasta (x1,y1)
  lightning(x0, y0, x1, y1) {
    if (!this.on) return;
    const pts = [[x0, y0]], n = 6;
    for (let i = 1; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n + rnd(-5, 5), y0 + ((y1 - y0) * i) / n]);
    pts.push([x1, y1]);
    this.bolts.push({ pts, t: 0, life: 0.22 });
  }

  update(dt) {
    for (const tm of this.timers) tm.t -= dt;
    const due = this.timers.filter((tm) => tm.t <= 0);
    if (due.length) { this.timers = this.timers.filter((tm) => tm.t > 0); due.forEach((tm) => tm.fn()); }
    for (const b of this.bolts) b.t += dt;
    this.bolts = this.bolts.filter((b) => b.t < b.life);
    for (const a of this.arcs) a.t += dt;
    this.arcs = this.arcs.filter((a) => a.t < a.life);
    for (const l of this.lines) l.t += dt;
    this.lines = this.lines.filter((l) => l.t < l.life);
    for (const q of this.p) {
      q.t += dt;
      if (q.shape === 'ring') continue;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vy = q.vy * d + q.ay * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.home && q.t > (q.homeAt || 0)) { const k = 1 - Math.exp(-9 * dt); q.x += (q.home.x - q.x) * k; q.y += (q.home.y - q.y) * k; q.vx *= 0.8; q.vy *= 0.8; }
      if (q.shape === 'coin' && q.y > GROUND_Y + 1 && q.vy > 0) { q.y = GROUND_Y + 1; q.vy *= -0.45; q.vx *= 0.6; }
    }
    this.p = this.p.filter((q) => q.t < q.life);
    for (const pr of this.proj) {
      pr.t += dt;
      const p = Math.min(1, pr.t / pr.dur);
      const px = pr.x ?? pr.x0, py = pr.y ?? pr.y0;
      pr.x = pr.x0 + (pr.x1 - pr.x0) * p;
      pr.y = pr.y0 + (pr.y1 - pr.y0) * p - Math.sin(p * Math.PI) * (pr.arc || 0);
      const steps = Math.max(1, Math.ceil(Math.hypot(pr.x - px, pr.y - py) / 1.5));   // una partícula cada ~1.5 px: estela continua y fluida
      for (let s = 1; s <= steps; s++) this.trail(pr, px + ((pr.x - px) * s) / steps, py + ((pr.y - py) * s) / steps);
      if (p >= 1 && !pr.done) { pr.done = true; pr.onHit?.(pr); }
    }
    this.proj = this.proj.filter((pr) => !pr.done);
    for (const g of this.ghosts) g.t += dt;
    this.ghosts = this.ghosts.filter((g) => g.t < g.life);
    for (const b of this.beams) b.t += dt;
    this.beams = this.beams.filter((b) => b.t < b.life);
    for (const q of this.pops) q.t += dt;
    this.pops = this.pops.filter((q) => q.t < q.life);
    for (const s of this.sweeps) s.t += dt;
    this.sweeps = this.sweeps.filter((s) => s.t < s.life);
    for (const c of this.chests) { c.age += dt; if (c.state !== 'wait') c.t += dt; }
    this.chests = this.chests.filter((c) => c.state === 'wait' || c.t < c.life);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 9);
    this.flashA = Math.max(0, this.flashA - dt * 2.2);
    for (const c of this.clips) {
      c.t += dt;
      const s = this.sheets[c.key];
      if (!s || !s.frames.length) { c.dead = true; continue; }
      while (c.i < s.frames.length && c.t >= s.frames[c.i].dur) { c.t -= s.frames[c.i].dur; c.i++; }
      if (c.i >= s.frames.length) c.dead = true;
    }
    this.clips = this.clips.filter((c) => !c.dead);
  }

  trail(pr, x = pr.x, y = pr.y) {
    const h0 = { fire: 22, ice: 195, arrow: 52, holy: 52, bolt: 205 }[pr.kind] ?? 200, ph = (performance.now() / 5) % 360;
    const hue = (h0 + Math.sin(ph / 40) * 35 + rnd(-10, 10) + 360) % 360;       // el tono ondula: estela de colores que fluye
    this.add({ x, y, vx: rnd(-8, 8), vy: rnd(-8, 8) - 3, life: rnd(0.25, 0.45), size: pr.kind === 'fire' || pr.kind === 'ice' ? 2 : 1, color: `hsl(${hue},100%,${60 + rnd(0, 25)}%)`, drag: 3.2, glow: true });
    if (Math.random() < 0.35) this.add({ x, y, vx: rnd(-14, 14), vy: rnd(-14, 14), life: 0.3, size: 1, color: '#ffffff', drag: 4, glow: true });
  }

  shakeOffset() { return this.shakeAmt > 0 ? [rnd(-1, 1) * this.shakeAmt, rnd(-1, 1) * this.shakeAmt] : [0, 0]; }

  // Capas que van detrás de los personajes (haces de luz, fantasmas de muerte)
  drawBack(ctx, sprites) {
    for (const c of this.chests) this.drawChest(ctx, c);   // el cofre va en el piso, detrás de los personajes
    for (const b of this.beams) {
      const k = b.t / b.life, a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * (b.strong ? 0.75 : 0.5);
      const w = b.strong ? 6 : 4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(0, GROUND_Y - 60 - TOP, 0, GROUND_Y + 2);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, b.color);
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = g;
      ctx.fillRect(snap(b.x - w / 2), GROUND_Y - 60 - TOP, w, 62 + TOP);
      ctx.fillStyle = '#fff'; ctx.globalAlpha = Math.max(0, a) * 0.8;
      ctx.fillRect(snap(b.x - 0.5), GROUND_Y - 40, 1, 42);
      ctx.restore();
    }
    for (const g of this.ghosts) {
      const k = g.t / g.life;
      ctx.save();
      if (g.key && sprites.hasAnim(g.key, 'death')) {
        // animación de muerte dibujada (cae, rebota y se disuelve)
        const rem = g.life - g.t;                                   // al final se desvanece (no se queda el cuerpo)
        const fly = (g.push || 0) * (1 - Math.exp(-g.t * 7)), up = Math.sin(Math.min(1, g.t / 0.35) * Math.PI) * (g.push ? 5 : 0);
        sprites.draw(ctx, g.key, g.x + fly, g.y - up, 0, { anim: 'death', t: g.t, flip: g.flip, alpha: rem < 0.4 ? Math.max(0, rem / 0.4) : 1 });
      } else {
        ctx.globalAlpha = Math.max(0, 1 - k);
        const s = g.boss ? 26 : 12;
        if (!(g.key && sprites.drawWhite(ctx, g.key, g.x, g.y - k * 6, 1, 1, g.flip))) {
          ctx.fillStyle = '#fff'; ctx.fillRect(g.x - s / 2, g.y - s - k * 6, s, s);
        }
      }
      ctx.restore();
    }
  }

  drawClips(ctx) {
    for (const c of this.clips) {
      const s = this.sheets[c.key]; if (!s?.ok || !s.frames[c.i]) continue;
      const f = s.frames[c.i], w = f.w * c.scale, h = f.h * c.scale;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (c.tint) ctx.filter = c.tint;
      ctx.translate(snap(c.x), snap(c.y));
      if (c.flip) ctx.scale(-1, 1);
      ctx.drawImage(s.img, f.x, f.y, f.w, f.h, snap(-w * f.px), snap(-h * f.py), snap(w), snap(h));
      ctx.restore();
    }
  }

  // Proyectiles, partículas y textos (encima de todo)
  drawFront(ctx) {
    this.drawClips(ctx);
    for (const pr of this.proj) {
      if (pr.kind === 'hook') {
        ctx.save();
        ctx.strokeStyle = '#6a4424'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(snap(pr.x0), snap(pr.y0)); ctx.lineTo(snap(pr.x), snap(pr.y)); ctx.stroke();
        ctx.fillStyle = '#f2c14e'; ctx.fillRect(snap(pr.x) - 2, snap(pr.y) - 2, 4, 2);
        ctx.fillStyle = '#cfd6df'; ctx.fillRect(snap(pr.x) - 1, snap(pr.y), 2, 4);
        ctx.restore();
      } else if (pr.kind === 'ray') {
        ctx.save();
        ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(snap(pr.x0), snap(pr.y0)); ctx.lineTo(snap(pr.x), snap(pr.y)); ctx.stroke();
        ctx.fillStyle = '#ffe27a'; ctx.fillRect(snap(pr.x) - 2, snap(pr.y) - 2, 4, 4);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(snap(pr.x) - 1, snap(pr.y) - 3, 2, 6); ctx.fillRect(snap(pr.x) - 3, snap(pr.y) - 1, 6, 2);
        ctx.restore();
      } else if (pr.kind === 'quarrel') {
        const ang = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
        ctx.save(); ctx.translate(snap(pr.x), snap(pr.y)); ctx.rotate(ang);
        ctx.fillStyle = '#2a2418'; ctx.fillRect(-7, -1, 10, 2);
        ctx.fillStyle = '#8a3030'; ctx.fillRect(-7, -2, 3, 4);
        ctx.fillStyle = '#e8eef8'; ctx.fillRect(3, -1, 3, 2);
        ctx.restore();
      } else if (pr.kind === 'leaf') {   // una chala (hoja de cannabis de PixelLab) volando y girando
        if (!this.drawLeaf(ctx, pr.x, pr.y, pr.size || 16, pr.t * (pr.spin || 14), 1, pr.v || 0)) {
          ctx.fillStyle = '#3fbf4a'; ctx.fillRect(snap(pr.x) - 2, snap(pr.y) - 2, 4, 4);
        }
      } else if (pr.kind === 'cup') {   // copa gigante que cae (imagen de PixelLab, de a 3x para que no se borronee)
        const im = this.cupImg, sz = pr.size || 72;
        if (im && im.complete && im.naturalWidth) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(im, snap(pr.x - sz / 2), snap(pr.y - sz * 0.8), sz, sz); ctx.restore(); }
      } else if (pr.kind === 'puff') {   // bocanada de humo
        const r = pr.r || 3;
        ctx.save(); ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#6f7a75'; ctx.fillRect(snap(pr.x - r), snap(pr.y - r + 1), r * 2, r * 2 - 2); ctx.fillRect(snap(pr.x - r + 1), snap(pr.y - r), r * 2 - 2, r * 2);
        ctx.fillStyle = '#cfd8d2'; ctx.fillRect(snap(pr.x - r + 1), snap(pr.y - r + 1), r, r);
        ctx.restore();
      } else if (pr.kind === 'toy') {   // juguete de Pedro: cubito de colores que gira (el bebé lo tira)
        const f = Math.floor(performance.now() / 80) % 4, cols = [['#ff5a5a', '#ffd34a'], ['#5ad0ff', '#ffffff'], ['#7aff8a', '#ffd34a'], ['#c06bff', '#ffffff']][(pr.seed || 0) % 4];
        ctx.save(); ctx.translate(snap(pr.x), snap(pr.y)); ctx.rotate(f * Math.PI / 4);
        ctx.fillStyle = '#1a1208'; ctx.fillRect(-3, -3, 6, 6);
        ctx.fillStyle = cols[0]; ctx.fillRect(-2, -2, 4, 4);
        ctx.fillStyle = cols[1]; ctx.fillRect(-2, -2, 2, 2);
        ctx.restore();
      } else if (pr.kind === 'arrow' || pr.kind === 'bolt') {
        const ang = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
        ctx.save(); ctx.translate(snap(pr.x), snap(pr.y)); ctx.rotate(ang);
        ctx.fillStyle = pr.kind === 'arrow' ? '#e8d9a8' : '#cfd6df'; ctx.fillRect(-4, -0.5, 7, 1);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(3, -0.5, 2, 1);
        ctx.restore();
      } else {
        const c = pr.kind === 'fire' ? ['#e0552a', '#ff9a2a', '#fff3b0'] : pr.kind === 'ice' ? ['#4aa3ff', '#7fd0ff', '#ffffff'] : pr.kind === 'void' ? ['#6a2a9a', '#c06bff', '#ffb0ff'] : pr.kind === 'aqua' ? ['#0a6a6a', '#3ad0c0', '#c8fff6'] : ['#ffe27a', '#fff7b0', '#ffffff'];
        const r = pr.r || (pr.kind === 'fire' || pr.kind === 'ice' ? 3 : 2);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, r * 3);
        g.addColorStop(0, c[1]); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.globalAlpha = 0.7; ctx.fillRect(pr.x - r * 3, pr.y - r * 3, r * 6, r * 6);
        ctx.restore();
        ctx.fillStyle = c[0]; ctx.fillRect(snap(pr.x - r), snap(pr.y - r), r * 2, r * 2);
        ctx.fillStyle = c[2]; ctx.fillRect(snap(pr.x - r + 1), snap(pr.y - r + 1), r, r);
      }
    }
    for (const a of this.arcs) {
      const k = a.t / a.life, r = a.r * (1 + (a.grow - 1) * k);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [wd, al, col] of [[a.w + 2, 0.25, a.color], [a.w, 0.9 * (1 - k), '#ffffff'], [Math.max(1, a.w - 1), 0.8 * (1 - k), a.color]]) {
        ctx.globalAlpha = Math.max(0, al * (1 - k)); ctx.strokeStyle = col; ctx.lineWidth = wd;
        ctx.beginPath(); ctx.arc(a.x, a.y, r, a.ang - a.span / 2 + k * 0.5, a.ang + a.span / 2 + k * 0.5); ctx.stroke();
      }
      ctx.restore();
    }
    for (const l of this.lines) {
      const k = l.t / l.life, r1 = l.r0 + l.len * (1 - (1 - k) * (1 - k)), r0 = l.r0 + l.len * Math.max(0, k - 0.3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.max(0, 1 - k); ctx.strokeStyle = l.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(l.x + Math.cos(l.a) * r0, l.y + Math.sin(l.a) * r0 * 0.7); ctx.lineTo(l.x + Math.cos(l.a) * r1, l.y + Math.sin(l.a) * r1 * 0.7); ctx.stroke(); ctx.restore();
    }
    for (const b of this.bolts) {            // rayos: línea blanca con halo amarillo
      const a = 1 - b.t / b.life;
      for (const [w, col, al] of [[3, '#ffee55', 0.35], [1, '#ffffff', 1]]) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * al; ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); b.pts.forEach(([x, y], i) => (i ? ctx.lineTo(snap(x), snap(y)) : ctx.moveTo(snap(x), snap(y)))); ctx.stroke(); ctx.restore();
      }
    }
    for (const q of this.p) {
      const k = q.t / q.life, a = q.fade ? 1 - k * k : 1;
      ctx.save();
      if (q.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, a);
      if (q.shape === 'ring') {
        const r = q.r0 + (q.r1 - q.r0) * (1 - (1 - k) * (1 - k));
        ctx.strokeStyle = q.color; ctx.lineWidth = q.width;
        ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();   // aplastado: se ve en el piso
      } else if (q.shape === 'star') {
        ctx.fillStyle = q.color;
        const s = Math.max(1, Math.round(q.size * (1 - k * 0.5)));
        ctx.fillRect(snap(q.x) - s, snap(q.y), s * 2 + 1, 1); ctx.fillRect(snap(q.x), snap(q.y) - s, 1, s * 2 + 1);
      } else if (q.shape === 'streak') {
        ctx.fillStyle = q.color; ctx.fillRect(snap(q.x), snap(q.y), Math.max(2, snap(q.size * 6 * (1 - k * 0.5))), 1);
      } else if (q.shape === 'leaf') {   // chala que cae girando (imagen de PixelLab; size = lado en px, por defecto 10)
        const sz = q.px || (q.size >= 3 ? 14 : 10);
        if (!this.drawLeaf(ctx, q.x, q.y, sz, q.t * (q.spin || 5) + (q.ph || 0), Math.min(1, (1 - k) * 2), (q.v ?? Math.floor(q.ph || 0)) % 2)) {
          const x = snap(q.x), y = snap(q.y);
          ctx.fillStyle = '#3fbf4a'; ctx.fillRect(x, y, 2, 2);
        }
      } else if (q.shape === 'cloud') {   // nube de humo de pixel art (lóbulos redondeados, panza más oscura): para la Lluvia verde
        const u = q.cs || 2, rows = [[6, -3], [10, -5], [14, -7], [18, -9], [22, -11], [22, -11], [20, -10], [14, -7]];
        const al = Math.min(1, q.t * 5) * Math.min(1, (q.life - q.t) * 3), cx = snap(q.x), cy = snap(q.y);
        ctx.globalAlpha = 0.9 * al;
        rows.forEach(([w, ox], ri) => { ctx.fillStyle = ri >= 6 ? '#8fa89a' : ri >= 5 ? '#bccdc3' : '#e6efe9'; ctx.fillRect(cx + ox * u / 2, cy + ri * u, w * u / 2 * 1, u); });
        ctx.fillStyle = '#e6efe9'; ctx.fillRect(cx + 4 * u, cy - u, 5 * u, u); ctx.fillRect(cx - 7 * u, cy, 4 * u, u);   // lóbulos de arriba
        ctx.fillStyle = 'rgba(120,200,130,.55)'; ctx.fillRect(cx - 2 * u, cy + 2 * u, 3 * u, u);   // un toque verde
        ctx.globalAlpha = 1;
      } else if (q.shape === 'puff') {   // humo: círculo gris que crece y se apaga
        const r = Math.max(1, Math.round(q.size * (1 + k * 1.6)));
        ctx.fillStyle = q.color; ctx.fillRect(snap(q.x) - r, snap(q.y) - r + 1, r * 2, r * 2 - 2); ctx.fillRect(snap(q.x) - r + 1, snap(q.y) - r, r * 2 - 2, r * 2);
      } else if (q.shape === 'coin') {
        ctx.fillStyle = '#b8860b'; ctx.fillRect(snap(q.x), snap(q.y), 3, 3);
        ctx.fillStyle = (Math.floor(q.t * 10) % 2) ? '#ffe14a' : '#ffd34a'; ctx.fillRect(snap(q.x), snap(q.y), 2, 2);
      } else {
        ctx.fillStyle = q.color; ctx.fillRect(snap(q.x), snap(q.y), q.size, q.size);
      }
      ctx.restore();
    }
    for (const q of this.pops) {
      const k = q.t / q.life;
      const fade = k > 0.65 ? Math.max(0, 1 - (k - 0.65) / 0.35) : 1;
      if (fade < 0.35) continue;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const px = snap(q.x), py = snap(q.y - k * 10);
      // pops cortos (¡NIVEL!, oro): dígitos pixel; si hay letras raras, fallback a fuente
      const plain = /^[0-9+\-!.KM]+$/.test(String(q.text));
      if (plain) drawDigits(ctx, q.text, px, py, q.color, 1, fade);
      else if (fade >= 0.55) tinyText(ctx, q.text, Math.round(q.x), Math.round(q.y - k * 10), q.color);
      ctx.restore();
    }
  }

  // Cofre de botín: cae del enemigo y rebota, espera dando saltitos con destellos de su rareza, y cuando llega el
  // grupo se abre (animación de PixelLab), larga un estallido de luz y se desvanece. Cuadros de 64x64, piso en y=58.
  drawChest(ctx, c) {
    const x = snap(mx(c.x)), sc = 0.4, F = 64;
    ctx.imageSmoothingEnabled = false;
    // caída con rebote al aparecer
    let dy = 0, sq = 1;
    if (c.age < 0.55) { const k = c.age / 0.55; dy = -Math.abs(Math.cos(k * Math.PI * 1.5)) * 14 * (1 - k); }
    // al tocar el piso: se aplasta un instante y levanta polvo (así se siente apoyado, no flotando)
    let bn = 0; while (bn < 3 && c.age >= [0.18, 0.37, 0.55][bn]) bn++;   // piques del rebote
    if (bn > (c.landN || 0)) { c.landN = bn; c.sqT = c.age; this.burst(x, GROUND_Y + 1, bn === 1 ? 6 : 3, { speed: 18, angle: -Math.PI / 2, spread: 2.6, colors: ['#8a7f72', '#b8ad9a'], life: 0.35, drag: 3, size: 1 }); }
    if (c.sqT !== undefined && c.age - c.sqT < 0.12) sq = 1 - 0.18 * (1 - (c.age - c.sqT) / 0.12);
    else if (c.state === 'wait') { const w = (c.age * 1.3 + c.ph) % 2.2; if (w < 0.25) dy = -snap(Math.sin((w / 0.25) * Math.PI) * 2); }   // saltito cada tanto
    const sheet = this.chestOpen, ok = sheet && sheet.complete && sheet.naturalWidth >= F * 2;
    const n = ok ? Math.floor(sheet.naturalWidth / F) : 1;
    const fi = c.state === 'open' ? Math.min(n - 1, Math.floor((c.t / 0.55) * n)) : 0;
    const fade = c.state === 'open' && c.t > 0.85 ? Math.max(0, 1 - (c.t - 0.85) / 0.4) : 1;
    const w = F * sc, hh = w * sq, top = GROUND_Y + 1 - 58 * sc * sq + dy;
    ctx.save(); ctx.globalAlpha = fade;
    const sh = Math.max(0.45, 1 + dy / 16);                                                      // sombra: más chica cuando está en el aire
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 1, 8 * sh, 2, 0, 0, Math.PI * 2); ctx.fill();
    if (ok) ctx.drawImage(sheet, fi * F, 0, F, F, Math.round(x - (w / sq) / 2), Math.round(top), Math.round(w / sq), Math.round(hh));
    else if (this.chestClosed?.complete && this.chestClosed.naturalWidth) ctx.drawImage(this.chestClosed, snap(x - w / 2), snap(top + 10 * sc), snap(w), snap(48 * sc));
    // brillo de la rareza: suave mientras espera, fuerte al abrirse
    ctx.globalCompositeOperation = 'lighter';
    const glow = c.state === 'open' ? Math.max(0, 1 - c.t / 1.1) : 0.25 + 0.15 * Math.sin(c.age * 4 + c.ph);
    const gr = ctx.createRadialGradient(x, GROUND_Y - 8, 0, x, GROUND_Y - 8, c.state === 'open' ? 22 : 11);
    gr.addColorStop(0, c.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = glow * fade * 0.7; ctx.fillStyle = gr; ctx.fillRect(x - 24, GROUND_Y - 32, 48, 40);
    ctx.restore();
    if (c.state === 'wait' && Math.random() < 0.06) this.add({ x: x + rnd(-6, 6), y: GROUND_Y - 6 - rnd(0, 8), vy: -8, life: 0.5, color: c.color, glow: true, shape: 'star', size: 1 });
    if (c.state === 'open' && !c.burst && c.t > 0.3) {          // al abrirse: estallido de chispas de su color
      c.burst = true;
      this.burst(x, GROUND_Y - 9, 14, { speed: 55, angle: -Math.PI / 2, spread: 1.6, colors: [c.color, '#ffffff', '#ffe27a'], life: 0.7, gravity: 60, glow: true, size: 1 });
      this.ring(x, GROUND_Y + 1, { r1: 16, color: c.color, life: 0.4 });
    }
  }

  drawFlash(ctx) {
    ctx.save();
    if (this.flashA > 0.01) {
      ctx.globalAlpha = Math.min(0.6, this.flashA); ctx.fillStyle = this.flashC; ctx.fillRect(0, -TOP, W, VIEW_H);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.sweeps) {
      const k = s.t / s.life;
      ctx.globalAlpha = 0.7 * (1 - k);
      ctx.fillStyle = s.color;
      ctx.fillRect(snap(k * (W + 30) - 16), -TOP, 22, VIEW_H);
    }
    ctx.restore();
  }
}

// Ambiente por acto: luciérnagas (bosque), polvo (mazmorra), brasas (volcán).
export class Ambient {
  constructor() { this.items = []; this.act = -1; this.diff = 0; }
  reset(act, n, diff = 0) {
    this.act = act; this.diff = diff;
    this.items = Array.from({ length: n }, () => ({ x: rnd(0, W), y: rnd(4, 52), ph: rnd(0, 6.28), sp: rnd(0.5, 1.5), dark: diff >= 1 && Math.random() < 0.35 + diff * 0.12 }));
  }
  update(dt, act, level, mouse = null, diff = 0) {
    const n = level === 'off' ? 0 : level === 'low' ? 8 + diff * 2 : 26 + diff * 8;
    if (act !== this.act || this.diff !== diff || this.items.length !== n) this.reset(act, n, diff);
    for (const a of this.items) {
      a.ph += dt * a.sp * (1 + diff * 0.15);
      if (act === 3) { a.y -= dt * (4 + a.sp * 3 + diff); a.x += Math.sin(a.ph) * dt * (6 + diff); if (a.y < -4) { a.y = 62; a.x = rnd(0, W); } }
      else if (act === 2) { a.y -= dt * (8 + a.sp * 6 + diff * 2); a.x += Math.sin(a.ph) * dt * 10; if (a.y < -4) { a.y = 60; a.x = rnd(0, W); } }
      else if (act === 1) { a.y += Math.sin(a.ph) * dt * 3; a.x += dt * (4 + diff); }
      else if (act === 4) { a.x -= dt * (10 + a.sp * 8); a.y += Math.sin(a.ph * 1.3) * dt * 6; }   // brisa de mar
      else { a.x += Math.sin(a.ph * 0.7) * dt * 8; a.y += Math.cos(a.ph) * dt * 5; }
      if (mouse) { const dx = a.x - mouse.x, dy = a.y - mouse.y, d = Math.hypot(dx, dy); if (d < 26 && d > 0.1) { a.x += (dx / d) * 70 * dt; a.y += (dy / d) * 70 * dt; } }
      a.x = (a.x + W) % W;
    }
  }
  draw(ctx, act, t) {
    const d = this.diff;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const a of this.items) {
      if (a.dark) {
        ctx.globalAlpha = 0.3 + 0.35 * Math.sin(a.ph * 2);
        ctx.fillStyle = d >= 3 ? '#c08aff' : d >= 2 ? '#ff6a2a' : '#ff4a8a';
        ctx.fillRect(snap(a.x), snap(a.y), 1, 1);
        ctx.globalAlpha *= 0.35; ctx.fillRect(snap(a.x) - 1, snap(a.y) - 1, 3, 3);
        continue;
      }
      if (act === 3) { ctx.globalAlpha = 0.35 + 0.35 * Math.sin(a.ph * 2); ctx.fillStyle = a.sp > 1 ? '#e08aff' : '#8a5aff'; ctx.fillRect(snap(a.x), snap(a.y), 1, 1); ctx.globalAlpha *= 0.3; ctx.fillRect(snap(a.x) - 1, snap(a.y) - 1, 3, 3); }
      else if (act === 0) { const b = 0.35 + 0.65 * Math.max(0, Math.sin(a.ph * 2)); ctx.globalAlpha = b; ctx.fillStyle = '#e8ff9a'; ctx.fillRect(snap(a.x), snap(a.y), 1, 1); ctx.globalAlpha = b * 0.25; ctx.fillRect(snap(a.x) - 1, snap(a.y) - 1, 3, 3); }
      else if (act === 1) { ctx.globalAlpha = 0.25 + 0.2 * Math.sin(a.ph); ctx.fillStyle = '#cfc8ff'; ctx.fillRect(snap(a.x), snap(a.y), 1, 1); }
      else if (act === 4) { ctx.globalAlpha = 0.25 + 0.25 * Math.sin(a.ph * 2); ctx.fillStyle = '#e8fbff'; ctx.fillRect(snap(a.x), snap(a.y), a.sp > 1 ? 2 : 1, 1); }
      else { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(a.ph * 3); ctx.fillStyle = a.sp > 1 ? '#ffd34a' : '#ff7a2a'; ctx.fillRect(snap(a.x), snap(a.y), 1, 1); }
    }
    ctx.restore();
  }
}
