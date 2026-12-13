// Intro con la historia de ST² Bejermancia: escenas del juego con texto que se escribe solo y la presentación
// de cada héroe a lo anime (líneas de velocidad, banda de color, nombre que se estampa). Todo con el arte que ya
// tiene el juego. Tocar avanza a la escena siguiente; "Saltar" (o Esc) la cierra.
import { ASSET_V, CLASSES } from './data.js';
import { sfx } from './sfx.js';
import { loadImage } from './loader.js';

export const LORE_SEEN_KEY = 'tbh-lore-seen';
export const loreSeen = () => { try { return localStorage.getItem(LORE_SEEN_KEY) === '1'; } catch { return true; } };
export const markLoreSeen = () => { try { localStorage.setItem(LORE_SEEN_KEY, '1'); } catch { /* sin almacenamiento: se verá de nuevo */ } };

// [clase, artículo, título, descripción]
const HEROES = [
  ['knight', 'El', 'Primera línea de la Mesa', 'Atiende antes del segundo ring. Con él, ningún cliente queda en espera.'],
  ['ranger', 'El', 'Especialista en acceso remoto', 'Entra a la PC del cliente y resuelve antes de que termine de explicar.'],
  ['sorcerer', 'La', 'Maga de las bases de datos', 'Restaura bases que todos daban por perdidas. No preguntes cómo.'],
  ['priest', 'La', 'La voz que calma', 'Con una sola llamada, el cliente más furioso corta agradeciendo.'],
  ['hunter', 'El', 'Rastreador de errores', 'Sigue un error por mil líneas de log hasta encontrar su guarida.'],
  ['chef', 'El', 'El cocinero de la Mesa', 'Resuelve con lo que haya en la heladera. Y la solución siempre sale caliente.'],
  ['fisher', 'El', 'Pescador de tickets', 'Del mar de pendientes saca justo el que importa. Y tiene un filet de merluza a mano.'],
];
// el nombre en japonés que grita la presentación (騎士、見参! = «¡el Caballero ha llegado!»)
const BOSS_JP = { treant: 'エント長老', leviathan: 'リヴァイアサン', lich: 'リッチ', dragon: '赤竜', titan: '混沌の巨人', aibukowski: 'ブコウスキー' };   // «降臨» = desciende
const HERO_JP = { knight: '騎士', ranger: '弓兵', sorcerer: '魔女', priest: '巫女', hunter: '狩人', chef: '料理人', fisher: '釣り師' };
// [jefe, escena, nombre, lo que es en el reino]
const BOSSES = [
  ['treant', '0-2', 'Ent Anciano', 'Ese ticket abierto hace tanto tiempo que echó raíces.'],
  ['lich', '1-2', 'Lich', 'El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.'],
  ['dragon', '2-1', 'Dragón Rojo', 'Escribe todo en MAYÚSCULAS, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.'],
  ['aibukowski', '5-2', 'BUK-0WSK1', 'Guardián del tiempo libre. Maneja el algoritmo de las tareas pendientes.'],
];
const TITAN = ['titan', 'Titán del Caos', 'Nació de una actualización instalada un viernes a las seis de la tarde.'];
const BOSS_AR = { dragon: '208 / 160', treant: '104 / 108', aibukowski: '128 / 192' };
const BOSS_DIR = { treant: 'treant2' };   // el Ent nuevo (gorila de madera), rugiendo y golpeándose el pecho   // el dragón tiene lienzo más ancho (alas abiertas)
const ANIM_FRAMES = 9;    // poses de héroes (ui/pose) y jefes animados (ui/bossanim), hechos con PixelLab
const frames = (dir, n) => Array.from({ length: n }, (_, f) => `${dir}/${f + 1}.png`);
// escena animada del Leviatán (PixelLab) en ui/scene/levi/: los cuadros 1 y 2 tienen otro encuadre (saltaba la imagen), van del 3 al 17
const LEVI = Array.from({ length: 15 }, (_, f) => `ui/scene/levi/${f + 3}.png`);
const LEVI_LINE = 'Despertó en el Mar del Silver. Cada ola que levanta es otro cliente esperando en la línea.';

// ---------- Voz del narrador y música (ElevenLabs, ver scripts/bejermancia_voz.py) ----------
// La historia arranca SIEMPRE con sonido; el botón lo silencia solo mientras se mira (no se guarda).
// Silenciar no corta los audios: siguen corriendo mudos, así los tiempos de la historia no cambian y al
// volver a prender suena justo donde va. Si el navegador no deja sonar sin un toque, el primer toque lo destraba.
// En las presentaciones de jefe del juego la voz suena solo si el sonido del juego está prendido.
const VOICE_V = 6;   // subir al regenerar las voces o la música (se cachean un año)
const LEVEL = () => Math.max(0.15, Math.min(1, (sfx.vol || 0.12) / 0.17));
function makeSound(assets) {
  const cache = new Map();
  let cur = null, gen = 0, muted = false, blocked = false, music = null;
  const src = (id, retry) => `${assets}voice/${id}.mp3?v=${VOICE_V}${retry ? '&r=' + retry : ''}`;
  // Si el servidor corta (Cloudflare 429) o falla la red, se vuelve a pedir hasta 4 veces, cada vez más espaciado.
  const retrying = (a, id) => {
    let n = 0;
    a.addEventListener('error', () => {
      if (++n > 4) return;
      setTimeout(() => { a.src = src(id, n); a.load(); }, 700 * n);
    });
    return a;
  };
  const get = (id) => {
    let a = cache.get(id);
    if (!a) { a = retrying(new Audio(src(id)), id); a.preload = 'auto'; cache.set(id, a); }
    return a;
  };
  // espera a que el audio esté listo para sonar (o se rinda tras los reintentos)
  const ready = (a, ms) => new Promise((res) => {
    if (a.readyState >= 3) return res(true);
    const ok = () => { clearTimeout(t); a.removeEventListener('canplay', ok); res(true); };
    const t = setTimeout(() => { a.removeEventListener('canplay', ok); res(false); }, ms);
    a.addEventListener('canplay', ok);
  });
  const tryPlay = (a) => a.play().then(() => { blocked = false; return true; }, (e) => { if (e?.name === 'NotAllowedError') blocked = true; return e?.name === 'NotAllowedError' ? false : null; });
  return {
    get blocked() { return blocked; },
    get muted() { return muted; },
    // Precarga de a poco: solo las próximas frases (pedir las 30 juntas hacía que Cloudflare cortara las primeras
    // y la historia arrancaba muda hasta la 4ª frase).
    order: [],
    prefetch(ids) { this.order = ids; ids.slice(0, 3).forEach((id, k) => setTimeout(() => get(id), k * 250)); },
    ahead(id) { const k = this.order.indexOf(id); if (k >= 0) this.order.slice(k + 1, k + 4).forEach((n, j) => setTimeout(() => get(n), 200 + j * 300)); },
    duration(id) { const d = cache.get(id)?.duration; return Number.isFinite(d) ? d : 0; },
    // reproduce y devuelve una promesa que se cumple cuando termina (al toque si no puede sonar)
    say(id, keep = false) {
      this.stop(keep);
      if (!id) return Promise.resolve();
      const a = get(id); cur = a; this.ahead(id);
      try { a.currentTime = 0; } catch { /* */ }
      a.volume = 0.9 * LEVEL(); a.muted = muted;
      return new Promise((res) => {
        let fin = false;
        const done = () => { if (fin) return; fin = true; a.removeEventListener('ended', done); a.removeEventListener('pause', done); res(); };
        a.addEventListener('ended', done); a.addEventListener('pause', done);
        // si todavía no llegó (o el servidor la cortó), espera los reintentos en vez de saltear la frase muda
        const go = (left) => tryPlay(a).then((ok) => {
          if (ok || fin || cur !== a) return;
          if (ok === false || left <= 0) return done();
          ready(a, 2500).then(() => { if (!fin && cur === a) go(left - 1); });
        });
        if (a.readyState >= 2) go(3); else ready(a, 4000).then(() => { if (!fin && cur === a) go(3); });
      });
    },
    // varias frases seguidas (el grito en japonés y después el narrador); si se corta, no sigue con la próxima
    async sayAll(ids) {
      const g = ++gen;
      for (const id of ids) { if (g !== gen) return; await this.say(id, true); }
    },
    stop(keep) { if (!keep) gen++; if (cur) { const a = cur; cur = null; a.pause(); } },
    music(id) {
      const a = retrying(new Audio(src(id)), id); a.volume = 0; a.muted = muted; music = a;
      const go = (left) => tryPlay(a).then((ok) => {
        if (music !== a) return;
        if (ok) return this.fade(a, 0.42 * LEVEL(), 2500);
        if (ok === null && left > 0) ready(a, 3000).then(() => go(left - 1));   // falló la carga: reintenta
      });
      go(4);
    },
    fade(a, to, ms, then) {
      const from = a.volume, t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
        if (k < 1) requestAnimationFrame(step); else then?.();
      };
      requestAnimationFrame(step);
    },
    // con un toque del usuario: si el navegador había bloqueado el sonido, arranca la música (la voz sigue en la próxima frase)
    unlock() {
      if (music && music.paused && !music.ended) tryPlay(music).then((ok) => { if (ok) this.fade(music, 0.42 * LEVEL(), 1200); });
    },
    setMuted(m) { muted = m; if (cur) cur.muted = m; if (music) music.muted = m; },
    end() { this.stop(); const a = music; music = null; if (a) this.fade(a, 0, 500, () => a.pause()); },
  };
}

export function playLore({ assets = 'assets/', onDone = () => {} } = {}) {
  const A = (p) => `${assets}${p}?v=${ASSET_V}h2`;   // h2: arte de la historia renovado (dragón y Hechicera)
  const root = document.createElement('div');
  root.className = 'tbh-lore';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'La historia de ST² Bejermancia');
  root.innerHTML = '<div class="tbh-lore-stage"></div><div class="tbh-lore-bar top"></div><div class="tbh-lore-bar bot"></div>'
    + '<div class="tbh-lore-flash"></div><button type="button" class="tbh-lore-voice"></button><button type="button" class="tbh-lore-skip">Saltar ▸▸</button>';
  document.body.appendChild(root);
  const voice = makeSound(assets);
  voice.prefetch(['l01', 'l02', 'l03', 'l04', 'l05', 'bj_treant', 'bj_leviathan', ...BOSSES.map(([k]) => ['bj_' + k]).flat(), 'l08', 'bj_titan', 'l09', 'l10',
    ...HEROES.map(([cls]) => ['hj_' + cls, 'ht_' + cls]).flat(), 'l11', 'l12', 'l13']);
  voice.music('m_lore');   // una sola pieza orquestal que acompaña toda la historia (crece con el relato)
  const voiceBtn = root.querySelector('.tbh-lore-voice');
  const paintVoice = () => {
    voiceBtn.textContent = voice.muted ? '🔇 Sonido' : voice.blocked ? '🔈 Tocá para escuchar' : '🔊 Sonido';
    voiceBtn.classList.toggle('off', voice.muted || voice.blocked);
  };
  voiceBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (voice.blocked) { voice.setMuted(false); voice.unlock(); }   // el toque destraba el sonido
    else voice.setMuted(!voice.muted);
    setTimeout(paintVoice, 80);
  });
  root.addEventListener('pointerdown', () => { if (voice.blocked) { voice.unlock(); setTimeout(paintVoice, 120); } });
  paintVoice();
  const say = (id) => { const p = voice.say(id); setTimeout(paintVoice, 120); return p; };
  const sayAll = (ids) => { const p = voice.sayAll(ids); setTimeout(paintVoice, 120); return p; };
  // precarga en orden de aparición (con la cola del juego, para no chocar con el límite de Cloudflare)
  const pre = [...BOSSES.map(([k, sc]) => [`ui/scene/${sc}/1.png`, ...frames(`ui/bossanim/${BOSS_DIR[k] || k}`, ANIM_FRAMES)]).flat(),
    ...LEVI, ...frames(`ui/bossanim/${TITAN[0]}`, ANIM_FRAMES),
    ...HEROES.map(([cls]) => frames(`ui/pose/${cls}`, ANIM_FRAMES)).flat(),
    ...HEROES.map(([cls]) => `ui/lineup/${cls}.png`)];
  pre.forEach((p) => loadImage(A(p)));
  const stage = root.querySelector('.tbh-lore-stage'), flashEl = root.querySelector('.tbh-lore-flash');

  let over = false, wake = null, sceneSkip = false;
  const timers = new Set();
  // espera cortable: tocar la pantalla la termina antes (avanza)
  const wait = (ms) => new Promise((res) => {
    if (over) return res();
    const t = setTimeout(() => { timers.delete(t); wake = null; res(); }, ms);
    timers.add(t);
    wake = () => { clearTimeout(t); timers.delete(t); wake = null; res(); };
  });
  // espera a que el narrador termine la frase; tocar la pantalla (o saltar la escena) la corta
  const hold = (p) => new Promise((res) => {
    if (over || sceneSkip) { voice.stop(); return res(); }
    let fin = false;
    const end = (tap) => { if (fin) return; fin = true; if (wake === end) wake = null; if (tap) voice.stop(); res(); };
    wake = () => end(true);
    p.then(() => end(false));
  });
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.add(t); return t; };
  const play = (n) => { try { sfx.play(n); } catch { /* sin sonido */ } };

  const finish = () => {
    if (over) return;
    over = true; markLoreSeen(); voice.end();
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
    wake?.();
    document.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    setTimeout(() => { root.remove(); onDone(); }, 450);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
    else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); skipScene(); }
  };
  const skipScene = () => { sceneSkip = true; wake?.(); };
  document.addEventListener('keydown', onKey, true);
  root.querySelector('.tbh-lore-skip').addEventListener('click', (e) => { e.stopPropagation(); finish(); });
  root.addEventListener('click', skipScene);

  const flash = (color = '#fff', ms = 260) => {
    flashEl.style.background = color;
    flashEl.style.animationDuration = ms + 'ms';
    flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on');
  };
  const shake = (strong) => { root.classList.remove('shake', 'shake2'); void root.offsetWidth; root.classList.add(strong ? 'shake2' : 'shake'); };

  // escena nueva (la anterior se desvanece)
  const scene = (cls, html) => {
    stage.querySelectorAll('.tbh-lore-scene').forEach((old) => { old.classList.add('gone'); setTimeout(() => old.remove(), 500); });
    const el = document.createElement('div');
    el.className = 'tbh-lore-scene ' + cls;
    el.innerHTML = html;
    stage.appendChild(el);
    sceneSkip = false;
    return el;
  };
  // fondo de una zona del juego, con sus cuadros animados y un zoom lento
  const still = (key, frames = 4) => {
    const imgs = Array.from({ length: frames }, (_, k) => `<img class="tbh-lore-bg${k ? '' : ' on'}" alt="" src="${A(`ui/scene/${key}/${k + 1}.png`)}">`).join('');
    return `<div class="tbh-lore-kb">${imgs}</div>`;
  };
  const animate = (el, ms = 260) => {
    const imgs = [...el.querySelectorAll('.tbh-lore-bg')];   // solo el fondo (los personajes tienen su propia animación)
    if (imgs.length < 2) return;
    let k = 0;
    every(ms, () => { imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on'); });
  };
  // cuadros de una animación: 'once' la hace una vez y queda en la pose final; 'pingpong' va y vuelve sin parar
  const imgs = (dir, n) => frames(dir, n).map((p, f) => `<img class="tbh-lore-face${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('');
  const playFrames = (box, ms, mode, delay = 0) => {
    const fr = [...box.querySelectorAll('.tbh-lore-face')];
    let k = 0, dir = 1;
    const t = setTimeout(() => {
      timers.delete(t);
      const iv = every(ms, () => {
        let n = k + dir;
        if (n >= fr.length) { if (mode === 'once') { clearInterval(iv); return; } dir = -1; n = k - 1; }
        if (n < 0) { dir = 1; n = 1; }
        fr[k].classList.remove('on'); k = n; fr[k].classList.add('on');
      });
    }, delay);
    timers.add(t);
  };
  // texto que se escribe solo (si se toca, se completa de una)
  const type = async (el, html, cps = 40, vid = null) => {
    // antes del primer texto de cada escena, esperar (hasta 3 s) a que carguen sus imágenes: si Cloudflare corta
    // alguna, el reintento la trae y la historia no avanza con la pantalla vacía
    const sc = el.closest('.tbh-lore-scene');
    if (sc && !sc.dataset.ready) {
      sc.dataset.ready = '1';
      const pend = [...sc.querySelectorAll('img')].filter((i) => !i.complete || !i.naturalWidth);
      if (pend.length) {
        await Promise.race([
          Promise.all(pend.map((i) => new Promise((r) => { const ok = () => { if (i.naturalWidth) r(); }; i.addEventListener('load', ok); ok(); }))),
          new Promise((r) => setTimeout(r, 3000)),
        ]);
      }
    }
    el.innerHTML = '';
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const chars = [];
    const walk = (node, parent) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) for (const c of n.textContent) { const s = document.createElement('span'); s.textContent = c; s.className = 'ch'; parent.appendChild(s); chars.push(s); }
        else { const c = n.cloneNode(false); parent.appendChild(c); walk(n, c); }
      }
    };
    walk(tmp, el);
    let spoken = null;
    if (vid && !sceneSkip && !over) {
      spoken = say(vid);
      const d = voice.duration(vid);
      if (d > 0.5) cps = Math.max(12, Math.min(60, chars.length / (d * 0.82)));   // el texto acompaña a la voz
    }
    for (const s of chars) {
      if (over) return;
      if (sceneSkip) { chars.forEach((x) => x.classList.add('on')); voice.stop(); return; }
      s.classList.add('on');
      if (s.textContent.trim()) await wait(1000 / cps); else await wait(10);
    }
    if (spoken) await hold(spoken);
  };
  const caption = (el) => { const c = document.createElement('div'); c.className = 'tbh-lore-cap'; el.appendChild(c); return c; };

  async function run() {
    // 1. El reino y su magia
    let el = scene('kb', still('0-0'));
    animate(el);
    let cap = caption(el);
    await wait(700);
    await type(cap, 'En el reino de ST², miles y miles de clientes trabajan cada día con una magia antigua…', 40, 'l01');
    await wait(1600);
    await type(cap, 'Con ella llevan sus cuentas, sus sueldos y sus stocks… Y cuando algo falla, llaman a <b>la Mesa</b>.', 40, 'l02');
    await wait(2600);
    if (over) return;

    // 2. Se abre la Grieta
    el = scene('kb grieta', still('3-2', 3));
    animate(el);
    cap = caption(el);
    await type(cap, 'Hasta que un <b>lunes a las 9:00</b>, alguien abrió la Grieta del Abismo…', 40, 'l03');
    await wait(700);
    el.insertAdjacentHTML('beforeend', '<svg class="tbh-lore-crack" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="48,0 53,14 45,27 56,41 47,55 58,68 49,83 54,100"/></svg>');
    await wait(700);
    flash('#c08aff', 800); shake(true); play('boom');
    el.classList.add('glitch');
    await type(cap, '<span class="red">…y empezaron a salir los llamados que nadie nunca quiso atender.</span>', 34, 'l04');
    await wait(1600);
    flash('#ff2a2a', 700); shake(true); play('boss');
    await type(cap, 'Los peores clientes, con el mismo problema. <span class="red">Una y otra vez.</span>', 34, 'l05');
    await wait(2600);
    if (over) return;

    // 3. Los jefes en el orden de los actos: Ent (I), Leviatán (II, escena animada), Liche (III), Dragón (IV)
    // presentado como los demás jefes: grito en japonés + kanji, nombre y su cartel (una sola escena)
    const showLevi = async () => {
      el = scene('kb storm', `<div class="tbh-lore-kb">${LEVI.map((p, f) => `<img class="tbh-lore-bg${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`
        + `<div class="tbh-lore-bname l"><span class="tbh-kj">${BOSS_JP.leviathan}</span>LEVIATÁN<small>${LEVI_LINE}</small></div>`);
      animate(el, 110);
      flash('#9fe0ff', 900); shake(true); play('boss');
      const vl = sayAll(['bj_leviathan']);   // solo el nombre en japonés: la descripción la lee el jugador
      await wait(4000);
      await hold(vl);
      await wait(400);
    };
    for (let k = 0; k < BOSSES.length && !over; k++) {
      if (k === 1) { await showLevi(); if (over) return; }
      const [kind, sc, name, line] = BOSSES[k], side = k % 2 ? 'r' : 'l';
      const b = scene(`kb boss ${side}`, still(sc, 1) + `<div class="tbh-lore-boss ${side}" style="aspect-ratio:${BOSS_AR[kind] || '128 / 160'}">${imgs(`ui/bossanim/${BOSS_DIR[kind] || kind}`, ANIM_FRAMES)}</div>`
        + `<div class="tbh-lore-bname ${side}"><span class="tbh-kj">${BOSS_JP[kind]}</span><span style="white-space:nowrap">${name.toUpperCase()}</span><small>${line}</small></div>`);
      playFrames(b.querySelector('.tbh-lore-boss'), 130, 'pingpong', 600);
      flash('#fff', 500); shake(false); play('hit');
      setTimeout(() => { if (!over) { shake(true); play('boss'); } }, 1100);   // ruge
      const vb = sayAll(['bj_' + kind]);   // «¡赤竜、降臨!» y el narrador lo presenta, como a los héroes
      await wait(4000);
      await hold(vb);
      await wait(400);
    }
    if (over) return;

    // 4b. El peor de todos: el Titán, en el Vacío Final
    el = scene('kb titan', still('3-2', 3) + `<div class="tbh-lore-boss big">${imgs(`ui/bossanim/${TITAN[0]}`, ANIM_FRAMES)}</div>`);
    animate(el);
    cap = caption(el);
    await type(cap, 'Y más allá de todo, en el <b>Vacío Final</b>, espera el peor de todos…', 34, 'l08');
    await wait(500);
    el.querySelector('.tbh-lore-boss').classList.add('in');
    playFrames(el.querySelector('.tbh-lore-boss'), 130, 'pingpong', 700);
    flash('#b06bff', 1000); shake(true); play('boss');
    setTimeout(() => { if (!over) { shake(true); play('boom'); } }, 1300);
    await wait(1400);
    cap.classList.add('fadeout');   // el relato deja lugar al cartel
    el.insertAdjacentHTML('beforeend', `<div class="tbh-lore-bname r"><span class="tbh-kj">${BOSS_JP.titan}</span>${TITAN[1].toUpperCase()}<small>${TITAN[2]}</small></div>`);
    const vt = sayAll(['bj_titan']);
    await wait(4200);
    await hold(vt);
    await wait(400);
    if (over) return;

    // 5. Quién atiende
    el = scene('black', '');
    cap = caption(el); cap.classList.add('mid');
    await type(cap, 'El reino necesitaba a alguien que atendiera.', 32, 'l09');
    await wait(1200);
    await type(cap, 'Y atendió <b>la Mesa</b>.', 22, 'l10');
    await wait(1400);
    if (over) return;

    // 6. Presentación de cada héroe, a lo anime (grito en japonés + el narrador en castellano)
    for (let k = 0; k < HEROES.length && !over; k++) {
      const [cls, art, title, epi] = HEROES[k], c = CLASSES[cls];
      el = scene(`cut ${k % 2 ? 'r' : 'l'}`, `
        <div class="tbh-lore-lines"></div>
        <div class="tbh-lore-band" style="--c:${c.color}"></div>
        <div class="tbh-lore-ghost">${c.name.toUpperCase()} ${c.name.toUpperCase()} ${c.name.toUpperCase()}</div>
        <div class="tbh-lore-hero">${imgs(`ui/pose/${cls}`, ANIM_FRAMES)}</div>
        <div class="tbh-lore-name" style="--c:${c.color}"><small>${art}</small><span class="tbh-kj">${HERO_JP[cls] || ''}</span>${c.name.toUpperCase()}</div>
        <div class="tbh-lore-epi"><b>${title}</b>${epi}</div>
`);
      playFrames(el.querySelector('.tbh-lore-hero'), 110, 'once', 900);   // hace su pose y queda así
      flash('#fff', 550); play('shoot');
      setTimeout(() => { if (!over) { shake(false); play('hit'); } }, 520);
      const vh = sayAll(['hj_' + cls, 'ht_' + cls]);   // grito y solo el título amarillo   // «¡騎士、見参!» y después la descripción
      await wait(4400);
      await hold(vh);
      await wait(350);
    }
    if (over) return;

    // 7. El equipo completo y el título
    el = scene('final', `<div class="tbh-lore-lines slow"></div><div class="tbh-lore-lineup">${HEROES.map(([cls], k) => `${k === 4 ? '<i class="br"></i>' : ''}<img class="${k > 3 ? 'flip' : ''}" style="--i:${k}" alt="" src="${A(`ui/lineup/${cls}.png`)}">`).join('')}</div>`);
    cap = caption(el); cap.classList.add('mid', 'top');
    await wait(1400);
    await type(cap, 'Siete héroes. Una Mesa.', 22, 'l11');
    await wait(900);
    const cap2 = caption(el); cap2.classList.add('mid', 'top', 'second');
    await type(cap2, 'Ningún cliente se queda sin respuesta.', 34, 'l12');
    await wait(1200);
    const word = 'BEJERMANCIA';
    el.insertAdjacentHTML('beforeend', `<div class="tbh-lore-logo"><div class="tbh-lore-logo-ray"></div><div class="tbh-lore-logo-w">${[...word].map((c, k) => `<span style="--k:${k}">${c}</span>`).join('')}</div><div class="tbh-lore-logo-line"></div></div>`);
    for (let k = 0; k < word.length; k++) setTimeout(() => { if (!over) play('coin'); }, 200 + k * 90);
    await wait(200 + word.length * 90 + 350);
    flash('#ffe27a', 1000); shake(true); play('win');
    el.querySelector('.tbh-lore-logo')?.classList.add('lit');
    const vl = say('l13');
    await wait(4200);
    await hold(vl);
    finish();
  }
  run();
  return { close: finish };
}

// Una frase suelta con la voz (el festejo del héroe al vencer a un jefe). Solo con el sonido del juego prendido.
export function sayLine(assets, id) {
  if (!sfx.enabled) return;
  try { makeSound(assets).say(id); } catch { /* sin sonido */ }
}

// ---------- Presentación del jefe al llegar a su fase (a lo anime, como en la historia) ----------
const BOSS_INTRO = {
  treant: { voice: ['bj_treant'], act: 'ACTO I', scene: '0-2', frames: 1, dir: 'treant2', ar: '104 / 108', name: 'Ent Anciano', line: 'Ese ticket abierto hace tanto tiempo que echó raíces.' },
  lich: { voice: ['bj_lich'], act: 'ACTO III', scene: '1-2', frames: 4, dir: 'lich', ar: '128 / 160', name: 'Lich', line: 'El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.' },
  dragon: { voice: ['bj_dragon'], act: 'ACTO IV', scene: '2-1', frames: 4, dir: 'dragon', ar: '208 / 160', name: 'Dragón Rojo', line: 'Escribe todo en MAYÚSCULAS, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.' },
  leviathan: { voice: ['bj_leviathan'], act: 'ACTO II', levi: true, name: 'Leviatán', line: LEVI_LINE },
  aibukowski: { voice: ['bj_aibukowski'], act: 'ACTO V', scene: '5-2', frames: 8, dir: 'aibukowski', ar: '128 / 192', name: 'BUK-0WSK1', line: 'Guardián del tiempo libre. Maneja el algoritmo de las tareas pendientes.' },
  titan: { voice: ['bj_titan'], act: 'ACTO VI', scene: '3-2', frames: 3, dir: 'titan', ar: '128 / 160', big: true, name: 'Titán del Caos', line: 'Nació de una actualización instalada un viernes a las seis de la tarde.' },
};

export function playBossIntro({ assets = 'assets/', kind = 'treant', warn = '', onDone = () => {} } = {}) {
  if (!BOSS_INTRO[kind]) { setTimeout(onDone, 0); return; }   // jefe sin presentación todavía (la IA Bukowski): directo a pelear
  const B = BOSS_INTRO[kind];
  const A = (p) => `${assets}${p}?v=${ASSET_V}h2`;
  const frames = (dir, n) => Array.from({ length: n }, (_, f) => `${dir}/${f + 1}.png`);
  const root = document.createElement('div');
  root.className = 'tbh-lore tbh-bossshow';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', B.name);
  const bg = B.levi
    ? `<div class="tbh-lore-kb">${LEVI.map((p, f) => `<img class="tbh-lore-bg${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`
    : `<div class="tbh-lore-kb">${frames(`ui/scene/${B.scene}`, B.frames).map((p, f) => `<img class="tbh-lore-bg${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`;
  const boss = B.levi ? '' : `<div class="tbh-lore-boss ${B.big ? 'big in' : 'l'}" style="aspect-ratio:${B.ar}">${frames(`ui/bossanim/${B.dir}`, 9).map((p, f) => `<img class="tbh-lore-face${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`;
  root.innerHTML = `<div class="tbh-lore-stage"><div class="tbh-lore-scene kb ${B.levi ? 'storm' : B.big ? 'titan' : 'boss l'}">${bg}${boss}
      <div class="tbh-bossshow-act">${B.act} · JEFE</div>
      <div class="tbh-lore-bname ${B.big ? 'r' : 'l'}"><span class="tbh-kj">${BOSS_JP[kind] || ''}</span><span style="white-space:nowrap">${B.name.toUpperCase()}</span><small>${B.line}</small></div>
      ${warn ? `<div class="tbh-bossshow-warn">${warn}</div>` : ''}</div></div>
    <div class="tbh-lore-bar top"></div><div class="tbh-lore-bar bot"></div><div class="tbh-lore-flash on" style="background:#ff4a2a;animation-duration:700ms"></div>
    <button type="button" class="tbh-lore-skip">Saltar ▸▸</button>`;
  document.body.appendChild(root);
  const timers = [];
  const loop = (sel, ms, pingpong) => {
    const fr = [...root.querySelectorAll(sel)];
    if (fr.length < 2) return;
    let k = 0, dir = 1;
    timers.push(setInterval(() => {
      let n = k + dir;
      if (n >= fr.length) { if (!pingpong) n = 0; else { dir = -1; n = k - 1; } }
      if (n < 0) { dir = 1; n = 1; }
      fr[k].classList.remove('on'); k = n; fr[k].classList.add('on');
    }, ms));
  };
  loop('.tbh-lore-bg', B.levi ? 110 : 260, false);
  loop('.tbh-lore-face', 130, true);
  try { sfx.play('boss'); } catch { /* sin sonido */ }
  root.classList.add('shake2');
  let over = false;
  // con el sonido del juego prendido, el narrador dice el nombre del jefe (y la presentación dura lo que la frase)
  const voice = makeSound(assets);
  let talking = false;
  if (sfx.enabled && B.voice) {
    talking = true;
    setTimeout(() => { if (!over) voice.sayAll(B.voice).then(() => { talking = false; if (!over && Date.now() - t0 >= 6800) setTimeout(finish, 500); }); }, 500);
  }
  const t0 = Date.now();
  const finish = () => {
    if (over) return;
    over = true;
    voice.stop();
    timers.forEach(clearInterval);
    document.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    setTimeout(() => { root.remove(); onDone(); }, 400);
  };
  const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); finish(); } };
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('click', finish);
  timers.push(setTimeout(() => { try { sfx.play('boom'); } catch { /* */ } root.classList.remove('shake2'); void root.offsetWidth; root.classList.add('shake2'); }, 2300));   // el aviso llega con otro temblor
  timers.push(setTimeout(() => { if (!talking) finish(); }, 6800));
  timers.push(setTimeout(finish, 14000));   // por las dudas
}
