// Vida del mapa: cosas que pasan "de fondo" en cada acto (pájaros, venados, ratas, volcanes, ojos en la oscuridad...).
// Todo se dibuja por código sobre la ilustración del acto, con movimiento propio y reacciona al mouse (clic = sobresalto).
import { W, H, GROUND_Y } from './data.js';
import { snap } from './px.js';

const HZ = 36;                                   // horizonte (igual que en render.js)
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(snap(x), snap(y), w, h); };

export class Backdrop {
  constructor() {
    this.t = 0; this.act = -1; this.diff = -1; this.far = 0; this.near = 0;
    this.birds = []; this.critters = []; this.drops = []; this.bombs = []; this.leaves = []; this.meteors = []; this.puffs = [];
    this.embers = []; this.wisps = []; this.skulls = []; this.ash = [];
    this.cd = {};                                 // temporizadores de eventos
    this.lightning = 0; this.bolt = null; this.flareA = 0; this.tintA = 0;
    this.mouse = null; this.startle = 0;
    this.fx = null;                               // se asigna desde el renderer (efectos de partículas)
    this.spiders = [];
    this.bugs = [];
  }

  setAct(a, diff = 0) {
    this.act = a; this.diff = diff;
    this.birds = []; this.critters = []; this.drops = []; this.bombs = []; this.meteors = []; this.puffs = [];
    this.embers = []; this.wisps = []; this.skulls = []; this.ash = [];
    const haste = 1 / (1 + diff * 0.35);          // en dificultades altas todo ocurre más seguido
    this.cd = {
      bird: rnd(1, 4) * haste, critter: rnd(3, 8) * haste, drop: rnd(1, 3) * haste,
      bomb: rnd(2, 5) * haste, meteor: rnd(3, 9) * haste, lightning: rnd(6, 14) * haste,
      spider: rnd(2, 6) * haste,       ember: rnd(0.4, 1.2), wisp: rnd(1.5, 3.5), skull: rnd(2, 5), ash: rnd(0.2, 0.6), erupt: rnd(1.6, 3.2),
    };
    this.bugs = Array.from({ length: a === 0 ? 16 : a === 3 ? 10 : 8 }, () => ({ x: rnd(0, W), y: rnd(4, 26), ph: rnd(0, TAU), vx: rnd(-8, 8), c: a }));
    this.leaves = Array.from({ length: a === 0 ? 9 + diff * 3 : 0 }, () => ({ x: rnd(0, W), y: rnd(0, H), ph: rnd(0, TAU), c: Math.random() }));
    this.spiders = Array.from({ length: a === 1 ? 3 + diff : 0 }, () => ({ sx: rnd(0, 800), len: rnd(8, 22), ph: rnd(0, TAU), up: 0 }));
    // Ciudad de los Datos: lluvia de datos (columnas de bits que caen, como código)
    this.data = Array.from({ length: a === 5 ? 22 + diff * 4 : 0 }, () => ({ x: Math.floor(rnd(0, W)), y: rnd(-H, H), v: rnd(14, 34), n: 3 + Math.floor(rnd(0, 5)), c: Math.random() < 0.7 ? 0 : 1 }));
  }

  hover(x, y) { this.mouse = { x, y }; }
  leave() { this.mouse = null; }
  // clic: todo lo vivo del fondo se sobresalta
  poke(x, y) {
    this.startle = 1;
    for (const b of this.birds) { b.vx *= 2.2; b.vy = -rnd(10, 22); }
    for (const c of this.critters) c.flee = 1.4;
    for (const s of this.spiders || []) s.up = 1.2;
    if (this.act === 2) this.bombs.push(this.newBomb(x));
    if (this.act === 3) this.cd.eyes = 1.2;
    if (this.fx && y < HZ + 12) { this.fx.ring(x, Math.min(y, GROUND_Y), { r1: 14, color: '#ffffff', life: 0.35 }); this.fx.sparkle(x, y, ['#ffffff', '#ffe27a', '#7fd0ff'], 6, 20); }
  }
  flare() { this.flareA = 1; }

  newBomb(x) { return { x: x ?? rnd(30, W - 30), y: HZ - 4, vx: rnd(-14, 14), vy: -rnd(55, 80), t: 0 }; }
  sx(sceneX, k = 0.3) { return ((sceneX + this.far * k / 0.3) % 800 + 800) % 800; }     // posición en pantalla de algo "pegado" al paisaje lejano

  update(dt, act, scrollDelta, diff = 0, zone = 0) {
    this.zone = zone;
    if (act !== this.act || diff !== this.diff) this.setAct(act, diff);
    this.t += dt;
    this.far += scrollDelta * 0.3; this.near += scrollDelta * 1.5;
    for (const d of this.data || []) { d.y += d.v * dt; d.x += scrollDelta * 0.6; if (d.x > W + 2) d.x -= W + 4; if (d.y - d.n * 3 > H) { d.y = -rnd(0, 20); d.x = Math.floor(rnd(0, W)); } }
    this.startle = Math.max(0, this.startle - dt * 1.5);
    this.flareA = Math.max(0, this.flareA - dt * 1.6);
    this.tintA = Math.max(0, this.tintA - dt * 0.35);
    const haste = 1 / (1 + diff * 0.35);
    const tick = (k, lo, hi, fn) => { this.cd[k] -= dt; if (this.cd[k] <= 0) { this.cd[k] = rnd(lo, hi) * haste; fn(); } };

    for (const b of this.bugs) {
      b.ph += dt * 3; b.x += b.vx * dt; b.y += Math.sin(b.ph) * dt * 8;
      if (b.x < -4) b.x = W + 4; if (b.x > W + 4) b.x = -4;
      if (b.y < 3) b.y = 3; if (b.y > HZ - 2) b.y = HZ - 4;
    }
    if (this.act === 2) {
      tick('erupt', 2.4, 4.6, () => {
        this.flareA = 1; this.tintA = 0.8;
        const crater = [80, 300, 520, 710][Math.floor(Math.random() * 4)];
        const x = this.sx(crater);
        for (let i = 0; i < 7; i++) this.bombs.push({ x: x + rnd(-8, 8), y: HZ - 6, vx: rnd(-36, 36), vy: -rnd(50, 100), t: 0 });
      });
    }
    tick('bird', 2.2, 4.8, () => {
      const dir = Math.random() < 0.5 ? 1 : -1, n = 3 + Math.floor(Math.random() * 4) + (diff > 0 ? 2 : 0), y0 = rnd(6, 24);
      for (let i = 0; i < n; i++) this.birds.push({
        x: dir > 0 ? -8 - i * 7 : W + 8 + i * 7, y: y0 + rnd(-4, 4) + i * 1.5,
        vx: dir * rnd(16, 26 + diff * 4), vy: 0, ph: rnd(0, TAU), big: act === 2 || diff >= 2,
        dark: diff >= 1 && Math.random() < 0.45 + diff * 0.15,
      });
    });
    for (const b of this.birds) { b.x += b.vx * dt; b.y += (b.vy + Math.sin(this.t * 2 + b.ph) * 4) * dt; b.vy *= 0.97; b.ph += dt * 12; }
    this.birds = this.birds.filter((b) => b.x > -30 && b.x < W + 30 && b.y > -10);

    // criaturas del suelo lejano: venado (bosque), ratas (mazmorra), salamandras (volcán), sombras (vacío)
    tick('critter', 2.4, 5.5, () => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const kinds = [['deer', 'wolfish'], ['rat', 'scarab'], ['newt', 'impish'], ['shade', 'skull'], ['crabby', 'crabby']][act] || ['rat', 'rat'];
      const kind = diff >= 1 && Math.random() < 0.55 ? kinds[1] : kinds[0];
      this.critters.push({ x: dir > 0 ? -14 : W + 14, y: HZ + (act === 0 ? 0 : 4 + Math.random() * 5), vx: dir * (act === 0 ? rnd(7, 11) : rnd(22, 34 + diff * 4)), ph: rnd(0, TAU), flee: 0, kind });
    });
    for (const c of this.critters) { const f = c.flee > 0 ? 3 : 1; c.x += c.vx * f * dt; c.ph += dt * (c.kind === 'deer' ? 6 : 16) * f; c.flee = Math.max(0, c.flee - dt); }
    this.critters = this.critters.filter((c) => c.x > -30 && c.x < W + 30);

    // gotas que caen del techo (mazmorra) — en Infierno/Tormento gotea sangre/ichor
    if (act === 1) {
      tick('drop', 1.2, 3.2, () => this.drops.push({ x: rnd(10, W - 10), y: 4, vy: 0, splash: 0, ichor: diff >= 2 }));
      for (const d of this.drops) { if (d.splash > 0) { d.splash += dt; continue; } d.vy += 140 * dt; d.y += d.vy * dt; if (d.y >= HZ + 6) { d.y = HZ + 6; d.splash = 0.001; } }
      this.drops = this.drops.filter((d) => d.splash < 0.5);
      for (const s of this.spiders) { s.ph += dt * 1.4; s.up = Math.max(0, s.up - dt); }
    }
    // volcán: bombas de lava, humo y relámpagos
    if (act === 2) {
      tick('bomb', 3, 7, () => { this.bombs.push(this.newBomb()); if (diff >= 1) this.bombs.push(this.newBomb(rnd(20, W - 20))); });
      for (const b of this.bombs) {
        b.t += dt; b.vy += 120 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (this.fx && Math.random() < dt * 40) this.fx.add({ x: b.x, y: b.y, vx: rnd(-6, 6), vy: rnd(-4, 8), life: 0.45, color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd34a', glow: true, drag: 2 });
        if (b.y >= HZ + 2 && b.vy > 0) { b.dead = true; if (this.fx) { this.fx.burst(b.x, HZ + 2, 14, { speed: 40, angle: -Math.PI / 2, spread: 2.4, colors: ['#ffd34a', '#ff8a2a', '#e0552a'], gravity: 90, life: 0.6, glow: true }); this.fx.ring(b.x, HZ + 2, { r1: 16, color: '#ff8a2a', life: 0.4 }); } this.flareA = Math.max(this.flareA, 0.6); }
      }
      this.bombs = this.bombs.filter((b) => !b.dead);
      tick('lightning', 7, 16, () => { this.lightning = 0.14 + diff * 0.04; this.bolt = { x: rnd(40, W - 40), pts: null }; this.tintA = Math.max(this.tintA, 0.35); });
      if (this.lightning > 0) this.lightning -= dt;
    }
    // Mar del Silver: clima según la zona (Rambla: destellos en el agua · Puerto: niebla · Acantilado: lluvia y rayos)
    if (act === 4) {
      if (zone === 2) {
        this.rain ||= Array.from({ length: 70 }, () => ({ x: rnd(0, W + 40), y: rnd(-H, H), v: rnd(140, 220), l: Math.random() < 0.3 ? 4 : 3 }));
        for (const r of this.rain) { r.y += r.v * dt; r.x -= r.v * 0.35 * dt; if (r.y > H + 4) { r.y = rnd(-20, -2); r.x = rnd(0, W + 50); } }
        tick('lightning', 4, 10, () => { this.lightning = 0.22; this.bolt = { x: rnd(30, W - 30), pts: null }; this.flareA = Math.max(this.flareA, 0.5); });
        if (this.lightning > 0) this.lightning -= dt;
      } else this.rain = null;
      if (zone === 1) {
        this.fog ||= [0, 1, 2].map((k) => ({ x: rnd(0, W), w: rnd(90, 150), y: HZ - 10 + k * 7, v: 6 + k * 4, a: 0.16 + k * 0.05 }));
        for (const f of this.fog) { f.x -= f.v * dt; if (f.x + f.w < -10) f.x = W + rnd(0, 40); }
      } else this.fog = null;
    }
    if (act === 3) {
      tick('meteor', 4, 10, () => this.meteors.push({ x: rnd(W * 0.2, W), y: rnd(0, 12), vx: -rnd(60, 90), vy: rnd(18, 30), t: 0 }));
      for (const m of this.meteors) { m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; }
      this.meteors = this.meteors.filter((m) => m.y < HZ && m.x > -10);
    } else if (act === 0) {
      tick('meteor', 8, 20, () => this.meteors.push({ x: rnd(W * 0.3, W), y: rnd(0, 8), vx: -rnd(70, 110), vy: rnd(14, 24), t: 0 }));
      for (const m of this.meteors) { m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; }
      this.meteors = this.meteors.filter((m) => m.y < HZ - 6 && m.x > -10);
    }

    // —— capas nuevas por dificultad (mismo mapa base, vida distinta) ——
    if (diff >= 1) {                                         // Pesadilla+: brasas / chispas negras
      tick('ember', 0.35, 1.1, () => {
        for (let i = 0; i < 1 + diff; i++) this.embers.push({ x: rnd(0, W), y: HZ + rnd(0, 8), vx: rnd(-8, 8), vy: -rnd(10, 22), ph: rnd(0, TAU), life: rnd(0.8, 1.6), c: diff >= 3 ? '#c08aff' : diff >= 2 ? '#ff6a2a' : '#5a2a6a' });
      });
      for (const e of this.embers) { e.life -= dt; e.x += e.vx * dt; e.y += e.vy * dt; e.ph += dt * 8; e.vy -= 4 * dt; }
      this.embers = this.embers.filter((e) => e.life > 0 && e.y > -4);
    }
    if (diff >= 2) {                                         // Infierno+: will-o-wisps / ceniza
      tick('wisp', 1.2, 3.2, () => this.wisps.push({ x: rnd(10, W - 10), y: rnd(8, HZ - 4), ph: rnd(0, TAU), life: rnd(2.5, 4.5), hue: act === 3 || diff >= 3 ? 0 : 1 }));
      for (const w of this.wisps) { w.life -= dt; w.ph += dt * 3; w.x += Math.sin(w.ph) * 18 * dt; w.y += Math.cos(w.ph * 0.7) * 8 * dt; }
      this.wisps = this.wisps.filter((w) => w.life > 0);
      tick('ash', 0.15, 0.45, () => { for (let i = 0; i < 2 + diff; i++) this.ash.push({ x: rnd(0, W), y: -2, vx: rnd(-6, 2), vy: rnd(12, 28), life: rnd(1.2, 2.4) }); });
      for (const a of this.ash) { a.life -= dt; a.x += a.vx * dt; a.y += a.vy * dt; }
      this.ash = this.ash.filter((a) => a.life > 0 && a.y < H + 4);
    }
    if (diff >= 3) {                                         // Tormento: calaveras flotantes / rasgaduras
      tick('skull', 1.8, 4.2, () => this.skulls.push({ x: rnd(20, W - 20), y: rnd(6, HZ - 6), ph: rnd(0, TAU), life: rnd(3, 5.5), vx: rnd(-10, 10) }));
      for (const s of this.skulls) { s.life -= dt; s.ph += dt * 2.2; s.x += s.vx * dt + Math.sin(s.ph) * 10 * dt; s.y += Math.cos(s.ph * 0.8) * 5 * dt; }
      this.skulls = this.skulls.filter((s) => s.life > 0);
      if (Math.random() < dt * 0.15) this.tintA = Math.max(this.tintA, 0.55);
    }

    // hojas que caen (bosque), repelidas por el mouse
    for (const l of this.leaves) {
      l.ph += dt * 2; l.y += (6 + Math.sin(l.ph) * 3) * dt; l.x += (Math.sin(l.ph * 0.7) * 10 - 4 - this.near * 0) * dt;
      if (this.mouse) { const dx = l.x - this.mouse.x, dy = l.y - this.mouse.y, d = Math.hypot(dx, dy); if (d < 22 && d > 0.1) { l.x += (dx / d) * 60 * dt; l.y += (dy / d) * 60 * dt; } }
      if (l.y > H + 2 || l.x < -4) { l.y = -3; l.x = rnd(0, W + 20); }
    }
  }

  // ---- capa del cielo y paisaje lejano (se dibuja justo después de la ilustración del acto) ----
  drawSky(ctx, act, scenery) {
    const t = this.t;
    ctx.save();
    // nubes / humo / bruma que se desplazan
    const cloudCol = ['rgba(120,150,200,0.13)', 'rgba(140,130,190,0.10)', 'rgba(160,70,50,0.22)', 'rgba(170,100,230,0.14)', 'rgba(255,190,170,0.16)'][act] || 'rgba(120,150,200,0.13)';
    if (act !== 1) for (let k = 0; k < 4; k++) {
      const cx = ((t * (1.5 + k * 0.8) + k * 83 + this.far * 0.4) % (W + 140)) - 70, cy = 7 + k * 6;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.22);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 52); g.addColorStop(0, cloudCol); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(-52, -52, 104, 104); ctx.restore();
    }
    // aves / murciélagos / dragones / cuervos de pesadilla
    for (const b of this.birds) {
      ctx.fillStyle = b.dark ? (act === 3 ? 'rgba(80,20,100,0.95)' : 'rgba(8,4,12,0.95)') : (act === 2 ? 'rgba(20,6,6,0.85)' : 'rgba(4,6,16,0.85)');
      const fl = Math.sin(b.ph) > 0 ? 1 : -1, w = b.big ? 5 : 3;
      ctx.fillRect(snap(b.x), snap(b.y), 1, 1);
      for (let i = 1; i <= w; i++) { ctx.fillRect(snap(b.x - i), snap(b.y - fl * (i > 1 ? 1 : 0) + (i > 2 ? -fl : 0)), 1, 1); ctx.fillRect(snap(b.x + i), snap(b.y - fl * (i > 1 ? 1 : 0) + (i > 2 ? -fl : 0)), 1, 1); }
      if (b.big) ctx.fillRect(snap(b.x) + (b.vx > 0 ? 3 : -3), snap(b.y) + 1, 2, 1);
      if (b.dark) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; R(ctx, b.x - 1, b.y - 1, 3, 2, act === 3 ? '#c08aff' : '#ff4a6a'); ctx.restore(); }
    }
    // capas de dificultad sobre el cielo
    this.drawDiffSky(ctx, act);
    // estrellas fugaces
    for (const m of this.meteors) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) { ctx.globalAlpha = (1 - i / 9) * 0.9; ctx.fillStyle = act === 3 ? '#d9a0ff' : '#cfe8ff'; ctx.fillRect(snap(m.x - m.vx * 0.012 * i), snap(m.y - m.vy * 0.012 * i), 1, 1); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const mote = ['#d8ff9a', '#ffb060', '#ff9a3a', '#e0a0ff', '#e8fbff'][act] || '#d8ff9a';
    for (const b of this.bugs || []) {
      const f = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(b.ph * 2));
      ctx.globalAlpha = f;
      R(ctx, b.x, b.y, 1, 1, mote);
      ctx.globalAlpha = f * 0.28;
      R(ctx, b.x - 1, b.y, 3, 1, mote);
    }
    ctx.restore();
    // detalles pegados a la ilustración vieja (búhos, faroles, volcán, mar, vacío): con los fondos nuevos (13/12) quedarían corridos
    if (!scenery?.fresh) {
      if (act === 0) this.drawOwls(ctx);
      if (act === 1) this.drawLamps(ctx, scenery);
      if (act === 2) this.drawVolcano(ctx);
      if (act === 3) this.drawVoidSky(ctx);
      if (act === 4) this.drawSeaSky(ctx);
    }
    ctx.restore();
  }

  drawOwls(ctx) {
    // ojos de lechuza que parpadean entre los árboles (pegados al paisaje lejano)
    for (const [sx, y, ph] of [[60, 17, 0], [215, 22, 1.7], [388, 14, 3.1], [540, 24, 4.4], [690, 18, 5.6]]) {
      const x = this.sx(sx);
      if (x > W + 4) continue;
      const open = Math.sin(this.t * 0.9 + ph * 3) > -0.88 && !(this.startle > 0.4);
      if (open) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; R(ctx, x, y, 1, 1, '#ffe27a'); R(ctx, x + 3, y, 1, 1, '#ffe27a'); ctx.globalAlpha = 0.2; R(ctx, x - 1, y - 1, 7, 3, '#ffd34a'); ctx.restore(); }
    }
  }

  drawLamps(ctx, sc) {
    // las lámparas de la pared de la mazmorra titilan (posiciones tomadas de la ilustración)
    if (!sc) return;
    const LAMPS = [57, 205, 352, 448, 597, 745];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let x0 = sc.off - sc.bw; x0 < W + 4; x0 += sc.bw) {
      for (const lx of LAMPS) {
        const x = x0 + lx; if (x < -30 || x > W + 30) continue;
        const f = 0.65 + 0.2 * Math.sin(this.t * 13 + lx) + 0.15 * Math.sin(this.t * 31 + lx * 2) + this.flareA * 0.5, y = sc.by + 32;
        const g = ctx.createRadialGradient(x, y, 1, x, y, 26); g.addColorStop(0, `rgba(255,170,70,${0.5 * f})`); g.addColorStop(1, 'rgba(255,130,40,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 26, y - 26, 52, 52);
      }
    }
    ctx.restore();
    // arañas que bajan de hilo
    for (const s of this.spiders) {
      const x = this.sx(s.sx), len = s.len + Math.sin(s.ph) * 4 - (s.up > 0 ? 14 : 0);
      if (x > W + 2) continue;
      ctx.fillStyle = 'rgba(220,220,235,0.35)'; ctx.fillRect(snap(x), 0, 1, Math.max(0, snap(len)));
      R(ctx, x - 1, len, 3, 2, '#14121a'); R(ctx, x - 2, len + 1, 1, 1, '#14121a'); R(ctx, x + 2, len + 1, 1, 1, '#14121a');
    }
    // gotas
    for (const d of this.drops) {
      const col = d.ichor ? '#ff4a6a' : '#9fc4ff';
      if (d.splash > 0) { ctx.globalAlpha = 1 - d.splash * 2; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.splash * 14, d.splash * 4, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
      else R(ctx, d.x, d.y, 1, 2, col);
    }
  }

  drawDiffSky(ctx, act) {
    const d = this.diff;
    if (d < 1) return;
    ctx.save();
    // velo de dificultad (rojo/púrpura) que respira
    if (this.tintA > 0.02 || d >= 2) {
      const a = Math.max(this.tintA * 0.25, d >= 3 ? 0.07 : d >= 2 ? 0.04 : 0.02);
      ctx.globalAlpha = a;
      ctx.fillStyle = d >= 3 ? '#4a1080' : d >= 2 ? '#801010' : '#401028';
      ctx.fillRect(0, 0, W, HZ + 2);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.embers) {
      ctx.globalAlpha = Math.min(1, e.life) * 0.85;
      R(ctx, e.x, e.y, 1, 1, e.c);
      ctx.globalAlpha *= 0.35; R(ctx, e.x - 1, e.y - 1, 3, 3, e.c);
    }
    for (const w of this.wisps) {
      const col = w.hue ? '#ff9a3a' : '#c08aff';
      ctx.globalAlpha = Math.min(1, w.life * 0.35) * (0.5 + 0.5 * Math.sin(w.ph * 2));
      const g = ctx.createRadialGradient(w.x, w.y, 0, w.x, w.y, 6);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(w.x - 6, w.y - 6, 12, 12);
    }
    for (const a of this.ash) {
      ctx.globalAlpha = Math.min(1, a.life) * 0.55;
      R(ctx, a.x, a.y, 1, 1, act === 3 ? '#8a6aaa' : '#6a4a3a');
    }
    for (const s of this.skulls) {
      const x = snap(s.x), y = snap(s.y + Math.sin(s.ph) * 1.5);
      ctx.globalAlpha = Math.min(1, s.life * 0.4) * 0.9;
      R(ctx, x - 2, y - 2, 5, 4, '#e8e0d0'); R(ctx, x - 1, y - 1, 1, 1, '#1a1020'); R(ctx, x + 1, y - 1, 1, 1, '#1a1020');
      R(ctx, x, y + 1, 1, 1, '#1a1020');
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.45; R(ctx, x - 3, y - 3, 7, 6, '#c08aff');
      ctx.globalCompositeOperation = 'lighter';
    }
    ctx.restore();
  }

  drawVolcano(ctx) {
    const t = this.t;
    // resplandor de lava que respira en el horizonte
    const pu = 0.5 + 0.5 * Math.sin(t * 1.3) + this.flareA * 0.6;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, HZ - 22, 0, HZ + 2); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, `rgba(255,110,30,${0.22 + pu * 0.16})`);
    ctx.fillStyle = g; ctx.fillRect(0, HZ - 22, W, 24);
    // columnas de humo que suben de los cráteres
    for (const sx of [80, 300, 520, 710]) {
      const x = this.sx(sx); if (x > W + 20) continue;
      for (let i = 0; i < 6; i++) { const ph = (t * 0.35 + i / 6 + sx) % 1; ctx.globalAlpha = (1 - ph) * 0.35; ctx.fillStyle = '#5a2a2a'; const r = 2 + ph * 5; ctx.beginPath(); ctx.arc(x + Math.sin(ph * 5 + sx) * 3 + ph * 6, HZ - 6 - ph * 26, r, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
    // bombas de lava
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bombs) { const gl = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 7); gl.addColorStop(0, 'rgba(255,200,80,0.9)'); gl.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gl; ctx.fillRect(b.x - 7, b.y - 7, 14, 14); }
    ctx.restore();
    for (const b of this.bombs) R(ctx, b.x - 1, b.y - 1, 3, 3, '#ffd34a');
    // relámpago
    if (this.lightning > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,200,160,${this.lightning * 1.4})`; ctx.fillRect(0, 0, W, HZ);
      if (this.bolt) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); let x = this.bolt.x; ctx.moveTo(x, 0); for (let y = 4; y < HZ; y += 4) { x += Math.sin(y * 7 + this.bolt.x) * 4; ctx.lineTo(snap(x), y); } ctx.stroke(); }
      ctx.restore();
    }
  }

  // Costa: gaviotas que planean y el haz del faro que barre el cielo
  drawSeaSky(ctx) {
    const t = this.t, zone = this.zone || 0;
    if (zone === 0) {                              // destellos del sol sobre el agua, cerca del horizonte
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const x = ((i * 47 + this.far * 0.3) % (W + 20) + W + 20) % (W + 20) - 10, y = HZ - 3 - (i % 4);
        const a = Math.max(0, Math.sin(t * 3 + i * 1.7)); if (a < 0.4) continue;
        ctx.globalAlpha = a * 0.8; R(ctx, x, y, i % 3 ? 1 : 2, 1, '#fff2c0');
      }
      ctx.restore();
    }
    if (zone === 1) {                              // faroles que titilan entre los barcos
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [sx, y] of [[70, HZ - 14], [230, HZ - 18], [410, HZ - 12], [590, HZ - 16]]) {
        const x = this.sx(sx); if (x > W + 10) continue;
        const f = 0.55 + 0.25 * Math.sin(t * 9 + sx) + 0.2 * Math.sin(t * 23 + sx * 2);
        const gl = ctx.createRadialGradient(x, y, 0, x, y, 9); gl.addColorStop(0, `rgba(255,190,90,${0.55 * f})`); gl.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = gl; ctx.fillRect(x - 9, y - 9, 18, 18); R(ctx, x, y, 1, 1, '#ffe2a0');
      }
      ctx.restore();
    }
    if (zone === 2 && this.lightning > 0) {        // relámpago: el cielo se ilumina y cae un rayo
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(190,215,255,${this.lightning * 1.6})`; ctx.fillRect(0, 0, W, HZ);
      if (this.bolt) { ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 1; ctx.beginPath(); let x = this.bolt.x; ctx.moveTo(x, 0); for (let y = 4; y < HZ; y += 4) { x += Math.sin(y * 7 + this.bolt.x) * 4; ctx.lineTo(snap(x), y); } ctx.stroke(); }
      ctx.restore();
    }
    for (const [sx, y0, ph] of [[90, 10, 0], [240, 6, 2], [420, 13, 4], [610, 8, 1]]) {
      const x = this.sx(sx, 0.2) + Math.sin(t * 0.4 + ph) * 10; if (x > W + 6) continue;
      const y = y0 + Math.sin(t * 0.9 + ph) * 2, fl = Math.sin(t * 3 + ph) > 0.6 ? 1 : 0;
      R(ctx, x, y, 1, 1, '#f4f4f4'); R(ctx, x - 1, y - 1 + fl, 1, 1, '#f4f4f4'); R(ctx, x + 1, y - 1 + fl, 1, 1, '#f4f4f4'); R(ctx, x - 2, y - fl, 1, 1, '#cfd6e0'); R(ctx, x + 2, y - fl, 1, 1, '#cfd6e0');
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lx = this.sx(600, 0.3), ly = 2, a = Math.sin(t * 0.8);
    ctx.globalAlpha = 0.10 + 0.08 * Math.abs(a); ctx.fillStyle = '#fff2b0';
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + a * 120 - 10, ly + 30); ctx.lineTo(lx + a * 120 + 10, ly + 30); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawVoidSky(ctx) {
    const t = this.t;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // remolino en el cielo
    const cx = ((W * 0.55) - this.far * 0.15) % (W * 1.6), cy = 14;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let i = 0; i < 40; i++) { const r = i * 1.9, a = arm * TAU / 3 + i * 0.16 + t * 0.35; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.32; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = 'rgba(200,120,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(240,200,255,0.18)'; ctx.lineWidth = 1; ctx.stroke();
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 18); g.addColorStop(0, 'rgba(255,220,255,0.5)'); g.addColorStop(1, 'rgba(160,80,255,0)'); ctx.fillStyle = g; ctx.fillRect(cx - 18, cy - 18, 36, 36);
    // cristales flotando
    for (const [sx, y0, ph] of [[100, 12, 0], [260, 18, 2], [430, 9, 4], [600, 16, 1], [740, 11, 5]]) {
      const x = this.sx(sx, 0.18); if (x > W + 6) continue; const y = y0 + Math.sin(t * 1.1 + ph) * 3;
      ctx.globalAlpha = 0.85; R(ctx, x, y, 2, 4, '#9a6aff'); R(ctx, x, y - 2, 1, 2, '#e0c0ff'); R(ctx, x + 1, y + 4, 1, 1, '#7a4ac8');
      ctx.globalAlpha = 0.18; R(ctx, x - 2, y - 2, 6, 8, '#c08aff');
    }
    ctx.restore();
  }

  // ---- capa del suelo lejano: criaturas, ojos, tentáculos (antes de la utilería y los personajes) ----
  drawMid(ctx, act) {
    const t = this.t;
    for (const c of this.critters) {
      const x = snap(c.x), y = snap(c.y), dir = c.vx > 0 ? 1 : -1, fr = Math.floor(c.ph) % 2;
      ctx.save();
      if (c.kind === 'deer') {
        const col = '#0c1520';
        R(ctx, x - 4 * dir, y - 5, 8, 3, col); R(ctx, x + 3 * dir, y - 8, 2, 4, col); R(ctx, x + 4 * dir, y - 9, 3, 2, col);
        R(ctx, x + 5 * dir, y - 12, 1, 3, col); R(ctx, x + 7 * dir, y - 12, 1, 3, col); R(ctx, x + 6 * dir, y - 13, 1, 1, col);
        R(ctx, x - 4 * dir + (fr ? 0 : 1), y - 2, 1, 3, col); R(ctx, x - 2 * dir + (fr ? 1 : 0), y - 2, 1, 3, col); R(ctx, x + 2 * dir + (fr ? 0 : 1), y - 2, 1, 3, col); R(ctx, x + 3 * dir + (fr ? 1 : 0), y - 2, 1, 3, col);
        R(ctx, x - 5 * dir, y - 5, 1, 1, col);
      } else if (c.kind === 'wolfish') {
        const col = '#1a0a12'; R(ctx, x - 5 * dir, y - 4, 9, 3, col); R(ctx, x + 4 * dir, y - 6, 3, 3, col); R(ctx, x + 6 * dir, y - 7, 1, 1, '#ff4a6a');
        R(ctx, x - 3 * dir + fr, y - 1, 1, 2, col); R(ctx, x + 2 * dir - fr, y - 1, 1, 2, col);
        ctx.globalCompositeOperation = 'lighter'; R(ctx, x + 5 * dir, y - 6, 1, 1, '#ff6a8a');
      } else if (c.kind === 'rat') {
        const col = '#1a1620'; R(ctx, x - 3, y - 3, 6, 2, col); R(ctx, x + 3 * dir, y - 3, 2, 2, col); R(ctx, x + 4 * dir, y - 4, 1, 1, '#d8a0a0'); R(ctx, x - 4 * dir, y - 2, 3, 1, '#2a2430');
        R(ctx, x - 2 + fr, y - 1, 1, 1, col); R(ctx, x + 1 - fr, y - 1, 1, 1, col);
      } else if (c.kind === 'scarab') {
        const col = '#0e1a12'; R(ctx, x - 3, y - 3, 6, 3, col); R(ctx, x - 4, y - 2, 1, 1, col); R(ctx, x + 4, y - 2, 1, 1, col);
        ctx.globalCompositeOperation = 'lighter'; R(ctx, x - 1, y - 2, 2, 1, '#4aff9a');
      } else if (c.kind === 'newt') {
        const col = '#2a0c08'; R(ctx, x - 4, y - 2, 8, 2, col); R(ctx, x + 4 * dir, y - 3, 2, 2, col); R(ctx, x - 5 * dir, y - 1 + fr, 3, 1, col);
        ctx.globalCompositeOperation = 'lighter'; R(ctx, x - 2, y - 2, 4, 1, '#ff6a1a'); R(ctx, x + 4 * dir, y - 3, 1, 1, '#ffd34a');
      } else if (c.kind === 'impish') {
        const col = '#2a0808'; R(ctx, x - 3, y - 5, 6, 4, col); R(ctx, x - 2, y - 7, 1, 2, col); R(ctx, x + 2, y - 7, 1, 2, col);
        ctx.globalCompositeOperation = 'lighter'; R(ctx, x - 1, y - 4, 1, 1, '#ffd34a'); R(ctx, x + 1, y - 4, 1, 1, '#ffd34a'); R(ctx, x, y - 2, 1, 1, '#ff6a1a');
      } else if (c.kind === 'crabby') {   // cangrejitos que cruzan la playa de costado
        const col = '#c8442a'; R(ctx, x - 2, y - 2, 5, 2, col); R(ctx, x - 3, y - 3 - fr, 1, 1, col); R(ctx, x + 3, y - 3 - (1 - fr), 1, 1, col);
        R(ctx, x - 2 + fr, y, 1, 1, '#8a2a1a'); R(ctx, x + 2 - fr, y, 1, 1, '#8a2a1a'); R(ctx, x - 1, y - 3, 1, 1, '#ffffff'); R(ctx, x + 1, y - 3, 1, 1, '#ffffff');
      } else if (c.kind === 'skull') {
        ctx.globalAlpha = 0.7; R(ctx, x - 2, y - 5, 5, 4, '#d8d0c0'); R(ctx, x - 1, y - 4, 1, 1, '#2a1040'); R(ctx, x + 1, y - 4, 1, 1, '#2a1040');
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.4; R(ctx, x - 3, y - 6, 7, 6, '#c08aff');
      } else {
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 6 + c.ph); R(ctx, x - 3, y - 6, 6, 6, '#12061e'); R(ctx, x - 2, y - 5, 1, 1, '#ff4ae0'); R(ctx, x + 1, y - 5, 1, 1, '#ff4ae0');
        ctx.globalAlpha = 0.25; R(ctx, x - 4 + fr * 2, y, 8, 1, '#8a5aff');
      }
      ctx.restore();
    }
    if (act === 3) {
      // ojos en la oscuridad y tentáculos que se mecen sobre el horizonte
      for (const [sx, y, ph] of [[40, HZ - 6, 0], [160, HZ - 12, 2], [330, HZ - 5, 4], [470, HZ - 11, 1], [640, HZ - 7, 3]]) {
        const x = this.sx(sx); if (x > W + 4) continue;
        const open = Math.sin(t * 0.7 + ph * 2) > -0.7 && !(this.cd.eyes > 0);
        if (open) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; R(ctx, x, y, 2, 1, '#ff3ad0'); R(ctx, x + 4, y, 2, 1, '#ff3ad0'); ctx.globalAlpha = 0.25; R(ctx, x - 1, y - 1, 8, 3, '#ff3ad0'); ctx.restore(); }
      }
      if (this.cd.eyes > 0) this.cd.eyes -= 0.016;
      ctx.save(); ctx.strokeStyle = '#10051c'; ctx.lineWidth = 2;
      for (const [sx, h] of [[120, 16], [380, 20], [590, 14]]) {
        const x = this.sx(sx, 0.25); if (x > W + 10) continue;
        ctx.beginPath(); ctx.moveTo(x, HZ + 2);
        for (let i = 1; i <= 8; i++) ctx.lineTo(x + Math.sin(t * 1.6 + i * 0.6 + sx) * i * 0.9 * (this.startle > 0 ? 2 : 1), HZ + 2 - (h * i) / 8);
        ctx.stroke();
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(190,100,255,0.35)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
      }
      ctx.restore();
    }
  }

  // ---- primer plano: siluetas que pasan por delante (profundidad). Se aclaran sobre la zona de los héroes para no taparlos ----
  drawFore(ctx, act, scroll) {
    const t = this.t, spacing = [170, 150, 190, 160, 200][act] || 170, total = spacing * 6, sc = scroll * 1.5;
    for (let i = 0; i < 6; i++) {
      const wob = ((i * 53 + act * 17) % 40) - 20;
      const x = snap(((i * spacing + wob + sc) % total) - 30);
      if (x < -16 || x > W + 16) continue;
      const inHeroZone = x > 105 && x < W - 5;
      ctx.save();
      ctx.globalAlpha = inHeroZone ? 0.28 : 0.95;
      const sway = Math.sin(t * 0.8 + i) * 1.2;
      if (act === 0) {          // troncos con hojas colgando
        R(ctx, x - 3, 0, 6, H, '#03060d'); R(ctx, x - 3 + sway, 0, 6, 5, '#050a14'); R(ctx, x - 4, H - 6, 8, 6, '#03060d');
        R(ctx, x + 3, 6, 1, 1, '#0f2a22'); R(ctx, x - 5, 10, 2, 1, '#0f2a22');
        for (let k = 0; k < 4; k++) R(ctx, x - 9 + k * 4 + sway, 4 + (k % 2) * 2, 3, 2 + (k % 3), '#06101a');
      } else if (act === 1) {   // pilares de piedra
        R(ctx, x - 4, 0, 8, H, '#0a0912'); R(ctx, x - 5, 0, 10, 4, '#14121f'); R(ctx, x - 5, H - 4, 10, 4, '#14121f'); R(ctx, x - 4, 8, 1, H - 16, '#1c1a2a'); R(ctx, x + 3, 8, 1, H - 16, '#050409');
      } else if (act === 2) {   // espinas de obsidiana con borde de lava
        R(ctx, x - 3, 6, 6, H, '#0d0504'); R(ctx, x - 2, 0, 4, 8, '#0d0504'); R(ctx, x - 1, 0, 2, 3, '#0d0504');
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.5 + 0.3 * Math.sin(t * 3 + i); R(ctx, x + 2, 8, 1, H - 8, '#ff6a1a');
      } else if (act === 4) {   // postes del muelle con soga
        R(ctx, x - 2, 4, 5, H, '#2a1c12'); R(ctx, x - 2, 4, 5, 2, '#4a3422'); R(ctx, x - 1, 10, 1, H - 14, '#3a2a1a');
        R(ctx, x + 3, 12 + snap(sway), 10, 1, '#c8b080');
      } else if (act === 5) {   // columnas de metal con tiras de neón (Ciudad de los Datos)
        R(ctx, x - 3, 0, 6, H, '#07081a'); R(ctx, x - 4, 6, 8, 2, '#141838'); R(ctx, x - 4, H - 10, 8, 2, '#141838');
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.45 + 0.35 * (Math.sin(t * 5 + i * 2) > 0.7 ? 1 : 0.5);
        R(ctx, x - 1, 10, 1, H - 22, i % 2 ? '#ff3ad0' : '#3ad0ff');
      } else {                  // pilares de cristal que brillan
        R(ctx, x - 3, 0, 6, H, 'rgba(20,8,40,0.95)');
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.4 + 0.3 * Math.sin(t * 2.2 + i); R(ctx, x - 1, 0, 1, H, '#c08aff'); R(ctx, x + 2, 4, 1, H - 8, '#8a5aff');
      }
      ctx.restore();
    }
    // Mar del Silver: niebla del Puerto y lluvia del Acantilado, por delante de todo
    if (act === 4 && this.fog) for (const f of this.fog) {
      const g = ctx.createLinearGradient(f.x, 0, f.x + f.w, 0);
      g.addColorStop(0, 'rgba(170,200,200,0)'); g.addColorStop(0.5, `rgba(170,200,200,${f.a})`); g.addColorStop(1, 'rgba(170,200,200,0)');
      ctx.fillStyle = g; ctx.fillRect(f.x, f.y, f.w, 9);
    }
    if (act === 4 && this.rain) {
      ctx.save(); ctx.strokeStyle = 'rgba(200,220,255,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const r of this.rain) { ctx.moveTo(snap(r.x), snap(r.y)); ctx.lineTo(snap(r.x - r.l * 0.35), snap(r.y + r.l)); }
      ctx.stroke(); ctx.restore();
      if (this.lightning > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(190,215,255,${this.lightning * 0.5})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    }
    // lluvia de datos (Ciudad de los Datos): la cabeza brilla y la cola se apaga
    if (act === 5 && this.data) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const d of this.data) for (let k = 0; k < d.n; k++) {
        const y = d.y - k * 3; if (y < -2 || y > H) continue;
        ctx.globalAlpha = (k === 0 ? 0.75 : 0.42 * (1 - k / d.n));
        R(ctx, d.x, y, 1, k === 0 ? 2 : 1, k === 0 ? '#e0fff4' : d.c ? '#ff5ad0' : '#3ad0ff');
      }
      ctx.restore();
    }
    // hojas que caen (bosque)
    if (act === 0) for (const l of this.leaves) { ctx.globalAlpha = 0.85; R(ctx, l.x, l.y, 2, 1, l.c < 0.5 ? '#3a5a2a' : '#8a5a2a'); R(ctx, l.x + 1, l.y + 1, 1, 1, '#1a2a14'); }
    ctx.globalAlpha = 1;
  }
}
