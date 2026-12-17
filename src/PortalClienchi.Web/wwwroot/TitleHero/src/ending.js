// Reproductor de las escenas de final (ver ending_data.js): escenario de PixelLab con zoom lento, los héroes del juego
// animados encima, partículas, voz del narrador con subtítulos que se escriben solos y música.
// Tocar / espacio avanza; «Saltar» (o Esc) cierra. Respeta el sonido del juego: arranca en silencio salvo que ya esté prendido.
import { ASSET_V } from './data.js';
import { loadImage, fetchJson } from './loader.js';
import { makeSound } from './lore.js';
import { sfx } from './sfx.js';
import { getScene } from './ending_data.js';

const ALL_CLS = ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'taladro', 'chef', 'fisher', 'dad'];
const DIFF_TINT = ['', 'rgba(150,70,255,.20)', 'rgba(255,70,40,.24)', 'rgba(225,225,255,.26)'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- atlas de los héroes (los mismos del juego) ----------
const atlasCache = new Map();
function loadAtlas(assets, name) {
  if (atlasCache.has(name)) return atlasCache.get(name);
  const p = (async () => {
    const img = new Image();
    const loaded = new Promise((res) => { img.addEventListener('load', res); img.addEventListener('error', res); });
    loadImage(`${assets}${name}.png?v=${ASSET_V}`, img);
    const [json] = await Promise.all([fetchJson(`${assets}${name}.json?v=${ASSET_V}`), loaded]);
    const list = Array.isArray(json.frames) ? json.frames : Object.values(json.frames);
    const frames = list.map((f) => ({ x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h, dur: f.duration || 100 }));
    const tags = {};
    for (const t of json.meta?.frameTags || []) tags[t.name] = frames.slice(t.from, t.to + 1);
    return { img, tags };
  })().catch(() => null);
  atlasCache.set(name, p);
  return p;
}

/**
 * Reproduce una escena. opts: { key, assets, party: ['knight', …], muted, onDone }
 * Devuelve { close() }.
 */
export function playEnding({ key, assets = 'assets/', party = [], muted = true, onDone = () => {} }) {
  const sc = getScene(key);
  if (!sc) { onDone(); return { close() {} }; }
  const A = (p) => `${assets}${p}?v=${ASSET_V}e1`;
  // solo aparecen los héroes que pelearon y ganaron (nunca se completan con otros al azar)
  const partyCls = [...new Set(party.filter((c) => ALL_CLS.includes(c)))].slice(0, 3);
  if (!partyCls.length) partyCls.push('knight');

  const root = document.createElement('div');
  root.className = 'tbh-end';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Escena de la historia');
  root.innerHTML = `<div class="tbh-end-stage"><div class="tbh-end-layers"></div><div class="tbh-end-flash"></div>
      <div class="tbh-end-banner" hidden></div><div class="tbh-end-card" hidden></div><div class="tbh-end-sub"><span></span></div></div>
    <button type="button" class="tbh-end-snd"></button><button type="button" class="tbh-end-skip">Saltar ▸▸</button><div class="tbh-end-hint">Tocá para avanzar</div>`;
  document.body.appendChild(root);
  const stage = root.querySelector('.tbh-end-stage'), layers = root.querySelector('.tbh-end-layers'), flashEl = root.querySelector('.tbh-end-flash');
  const bannerEl = root.querySelector('.tbh-end-banner'), cardEl = root.querySelector('.tbh-end-card'), subEl = root.querySelector('.tbh-end-sub span');
  const sndBtn = root.querySelector('.tbh-end-snd');

  // ---- sonido ----
  const voice = makeSound(assets);
  voice.setMuted(muted);
  const paintSnd = () => { sndBtn.textContent = voice.muted ? '🔇 Sonido' : voice.blocked ? '🔈 Tocá para escuchar' : '🔊 Sonido'; sndBtn.classList.toggle('off', voice.muted || voice.blocked); };
  sndBtn.addEventListener('click', (e) => { e.stopPropagation(); if (voice.blocked) { voice.setMuted(false); voice.unlock(); } else voice.setMuted(!voice.muted); setTimeout(paintSnd, 80); });
  root.addEventListener('pointerdown', () => { if (voice.blocked) { voice.unlock(); setTimeout(paintSnd, 120); } });
  paintSnd();
  voice.prefetch(sc.shots.flatMap((s) => s.lines.map((l) => l.id)));
  voice.music(sc.music, `${assets}music/${sc.music}.mp3?v=${ASSET_V}`);
  setTimeout(paintSnd, 400);
  // precarga de los escenarios de la escena
  sc.shots.forEach((s) => loadImage(A(`ending/${s.img}.png`)));

  // ---- control de tiempos (tocar avanza) ----
  let over = false, wake = null, skipShot = false;
  const timers = new Set();
  const wait = (ms) => new Promise((res) => {
    if (over || skipShot) return res();
    const t = setTimeout(() => { timers.delete(t); if (wake === w) wake = null; res(); }, ms);
    timers.add(t);
    const w = () => { clearTimeout(t); timers.delete(t); if (wake === w) wake = null; res(); };
    wake = w;
  });
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.add(t); return t; };
  const flash = (color = '#fff', ms = 600) => { flashEl.style.background = color; flashEl.style.animationDuration = ms + 'ms'; flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on'); };
  const shake = (n) => { stage.classList.remove('shake', 'shake2'); void stage.offsetWidth; if (n) stage.classList.add(n > 1 ? 'shake2' : 'shake'); };

  // ---- héroes animados encima del escenario ----
  let actors = [], raf = 0, shotT0 = 0;
  const clearActors = () => { actors = []; };
  const spawnActors = (layer, shot) => {
    const out = [];
    for (const a of shot.actors || []) {
      const list = a.who === 'party' || a.who === 'all' ? partyCls : [a.who];
      list.forEach((cls, i) => {
        const n = list.length;
        const cv = document.createElement('canvas'); cv.className = 'tbh-end-actor';
        layer.querySelector('.tbh-end-actors').appendChild(cv);
        const moving = a.mode === 'walk';
        const spread = a.spread || (!moving && a.to != null);
        const x0 = moving ? a.x - i * 5 : spread ? lerp(a.x, a.to, n > 1 ? i / (n - 1) : 0) : a.x + i * 7;
        const x1 = moving ? a.to - i * 5 : x0;
        const atlasName = a.mode === 'sit' ? `sit_${cls}` : cls;
        const tag = a.mode === 'sit' ? 'seated' : a.mode;
        // el dibujo del Cocinero es más grande que el resto: el juego lo achica igual (HERO_SCALE chef 0.48; acá 0.56 porque las escenas ponen a todos más grandes)
        const up = (y) => (y >= 88 ? y - 13 : y);   // los de abajo suben para que el subtítulo no los tape
        const gait = moving ? (a.gait || 'walk') : null;
        const act = { gait, cv, cls, tag: gait === 'run' ? 'run' : tag, x0, x1, y0: up(a.y), y1: up(a.toY ?? a.y), dur: (a.dur || 8) * ({ run: 0.55, sneak: 1.3, wary: 1.15 }[gait] || 1), scale: (a.scale || 1.2) * 1.75 * (cls === 'chef' ? 0.56 : 1), shrink: a.shrink || 1, moving, fade: !!a.shrink, atlas: null, flip: !!a.flip, off: i * 90 };
        loadAtlas(assets, atlasName).then((at) => { act.atlas = at; });
        out.push(act);
      });
    }
    actors = out;
  };
  const drawActors = (t) => {
    const sw = stage.clientWidth, u = sw / 640;
    for (const a of actors) {
      const at = a.atlas; if (!at) continue;
      // modo de andar de cada escena: 'walk' normal · 'run' corren · 'sneak' despacito y atentos · 'wary' avanzan y se frenan a mirar · 'awe' caminan y se quedan mirando al final
      let moving = a.moving && t < a.dur, p = a.moving ? Math.min(1, t / a.dur) : 0, slow = 1;
      if (a.moving && a.gait === 'sneak') slow = 0.6;
      if (a.moving && a.gait === 'wary') {   // tres tramos con dos pausas para mirar alrededor
        const segs = [[0, 0.22], [0.34, 0.58], [0.7, 1]], u = Math.min(1, t / a.dur);
        let acc = 0; moving = false; p = 0;
        for (const [s0, s1] of segs) { if (u >= s1) acc += s1 - s0; else { if (u > s0) { acc += u - s0; moving = true; } break; } }
        p = acc / 0.76; if (u >= 1) { p = 1; moving = false; }
      }
      if (a.moving && a.gait === 'awe') { const u = Math.min(1, t / (a.dur * 0.7)); p = u; moving = t < a.dur * 0.7; }
      const tag = a.moving && !moving ? 'idle' : a.tag;
      const fr = at.tags[tag] || at.tags.idle; if (!fr?.length) continue;
      const total = fr.reduce((s, f) => s + f.dur, 0);
      let m = ((t * 1000 * slow + a.off) % total), f = fr[fr.length - 1];
      for (const q of fr) { if (m < q.dur) { f = q; break; } m -= q.dur; }
      if (a.cv.width !== f.w) { a.cv.width = f.w; a.cv.height = f.h; }
      const c = a.cv.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, f.w, f.h);
      c.drawImage(at.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      const sc2 = a.scale * lerp(1, a.shrink, p);
      a.cv.style.width = f.w * u * sc2 + 'px'; a.cv.style.height = f.h * u * sc2 + 'px';
      a.cv.style.left = lerp(a.x0, a.x1, p) + '%'; a.cv.style.top = lerp(a.y0, a.y1, p) + '%';
      a.cv.style.opacity = a.fade && p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;
      a.cv.style.transform = `translate(-50%, -100%)${a.flip ? ' scaleX(-1)' : ''}`;
    }
  };
  const loop = (now) => { raf = requestAnimationFrame(loop); drawActors((now - shotT0) / 1000); };
  raf = requestAnimationFrame(loop);

  // ---- partículas ----
  const particles = (layer, kind) => {
    if (!kind) return;
    const box = layer.querySelector('.tbh-end-fall');
    const n = kind === 'confetti' ? 60 : 34;
    const pal = { confetti: ['#ff5a6a', '#ffd34a', '#5ad0ff', '#7aff8a', '#c06bff', '#ffffff'], embers: ['#ff9a2a', '#ffd34a', '#ff5a1a'], fireflies: ['#fff3a0', '#ffe27a', '#d8ff9a'], dust: ['#ffffff', '#cfe0ff', '#ffe9b0'], petals: ['#ffb0d0', '#fff0a0', '#c0f0ff', '#ffffff'] }[kind];
    let html = '';
    for (let i = 0; i < n; i++) {
      const s = kind === 'confetti' ? 4 + Math.random() * 4 : 2 + Math.random() * 3;
      html += `<i class="${kind}" style="left:${Math.random() * 100}%;top:${kind === 'embers' ? 70 + Math.random() * 40 : Math.random() * 100}%;width:${s}px;height:${s}px;background:${pal[Math.floor(Math.random() * pal.length)]};animation-delay:${-Math.random() * 12}s;animation-duration:${(kind === 'confetti' ? 4 : 7) + Math.random() * 6}s"></i>`;
    }
    box.innerHTML = html;
  };

  // ---- escena nueva (la anterior se desvanece) ----
  const newLayer = (shot) => {
    layers.querySelectorAll('.tbh-end-layer').forEach((o) => { o.classList.add('gone'); setTimeout(() => o.remove(), 700); });
    const el = document.createElement('div');
    el.className = 'tbh-end-layer';
    const tint = shot.tint || (shot.tintDiff != null ? DIFF_TINT[shot.tintDiff] : '');
    el.innerHTML = `<div class="tbh-end-bg fx-${shot.fx || 'still'}"><img alt="" src="${A(`ending/${shot.img}.png`)}"></div>
      ${tint ? `<div class="tbh-end-tint" style="background:${tint}"></div>` : ''}
      <div class="tbh-end-fall"></div><div class="tbh-end-actors"></div>
      ${shot.label ? `<div class="tbh-end-label${shot.label.ring ? ' ring' : ''}" style="left:${shot.label.x}%;top:${shot.label.y}%"></div>` : ''}`;
    layers.appendChild(el);
    particles(el, shot.fall);
    return el;
  };

  // texto que se escribe solo (el subtítulo)
  let typeTok = 0;
  const typeText = (el, text, ms) => new Promise((res) => {
    const tok = ++typeTok;   // si llega otro texto (o se salta), este deja de escribir
    el.textContent = ''; const full = text; let i = 0;
    const step = Math.max(16, ms / Math.max(1, full.length));
    const iv = every(step, () => {
      if (tok !== typeTok) { clearInterval(iv); timers.delete(iv); res(); return; }
      i++; el.textContent = full.slice(0, i);
      if (i >= full.length || over || skipShot) { clearInterval(iv); timers.delete(iv); el.textContent = full; res(); }
    });
  });

  const finish = () => {
    if (over) return;
    over = true; cancelAnimationFrame(raf); voice.end();
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    wake?.();
    document.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    setTimeout(() => { root.remove(); onDone(); }, 600);
  };
  const advance = () => { skipShot = true; wake?.(); voice.stop(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); }
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); advance(); }
  };
  document.addEventListener('keydown', onKey, true);
  root.querySelector('.tbh-end-skip').addEventListener('click', (e) => { e.stopPropagation(); finish(); });
  root.addEventListener('click', (e) => { if (e.target.closest('.tbh-end-btn')) return; advance(); });

  // ---- la película ----
  (async () => {
    // cartel de apertura
    if (sc.banner) {
      bannerEl.innerHTML = `<b>${esc(sc.banner.top)}</b><small>${esc(sc.banner.sub)}</small>`;
      bannerEl.hidden = false; bannerEl.classList.remove('on'); void bannerEl.offsetWidth; bannerEl.classList.add('on');
      await wait(sc.kind === 'act' ? 2300 : 3000); skipShot = false;
      bannerEl.classList.add('off');
      setTimeout(() => { bannerEl.hidden = true; }, 700);
    }
    for (const shot of sc.shots) {
      if (over) return;
      skipShot = false;
      const layer = newLayer(shot);
      shotT0 = performance.now(); spawnActors(layer, shot);
      if (shot.flash) flash(shot.flash, shot.shake > 1 ? 900 : 650);
      if (shot.shake) { shake(shot.shake); try { sfx.play('boom'); } catch { /* sin sonido */ } }
      const lab = layer.querySelector('.tbh-end-label');
      if (lab) { lab.textContent = shot.label.text; if (!shot.label.ring) { lab.style.opacity = 0; setTimeout(() => { lab.style.opacity = 1; }, 900); } }
      await wait(650);
      for (const ln of shot.lines) {
        if (over) return;
        skipShot = false;
        const vp = voice.say(ln.id);
        setTimeout(paintSnd, 150);
        const dur = voice.duration(ln.id);
        const typing = typeText(subEl, ln.text, Math.max(1500, (dur ? dur * 1000 : ln.text.length * 62) * 0.85));
        // espera a que termine la voz y el texto (con un piso por si la voz no suena); tocar corta
        await new Promise((res) => {
          let fin = false; const done = () => { if (!fin) { fin = true; res(); } };
          wake = done;
          Promise.all([vp, typing, new Promise((r) => { const t = setTimeout(r, ln.text.length * 34 + 800); timers.add(t); })]).then(done);
        });
        wake = null;
        if (!skipShot) await wait(650);
      }
      typeTok++; subEl.textContent = '';
      if (shot.card) {
        cardEl.innerHTML = `<b style="color:${shot.card.color || '#ffe27a'}">${esc(shot.card.text)}</b><small>${esc(shot.card.sub || '')}</small>${shot.card.stay ? '<button type="button" class="tbh-end-btn" data-end="go">Seguir jugando ▶</button><small class="tbh-end-note">La Mesa nunca cierra: el loop continúa.</small>' : ''}`;
        cardEl.hidden = false; cardEl.classList.remove('on'); void cardEl.offsetWidth; cardEl.classList.add('on');
        flash(shot.card.color || '#fff', 500);
        if (shot.card.stay) {
          await new Promise((res) => { cardEl.querySelector('[data-end=go]').addEventListener('click', (e) => { e.stopPropagation(); res(); }); });   // solo el botón cierra el final
          wake = null;
        } else { skipShot = false; await wait(2600); }
        cardEl.classList.add('off'); setTimeout(() => { cardEl.hidden = true; cardEl.classList.remove('off'); }, 600);
      }
      clearActors();
    }
    finish();
  })();

  return { close: finish };
}
