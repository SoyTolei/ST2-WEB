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
// [jefe, escena, nombre, lo que es en el reino]
const BOSSES = [
  ['treant', '0-2', 'Ent Anciano', 'Ese ticket abierto hace tanto tiempo que echó raíces.'],
  ['lich', '1-2', 'Lich', 'El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.'],
  ['dragon', '2-1', 'Dragón Rojo', 'Escribe todo en MAYÚSCULAS, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.'],
];
const TITAN = ['titan', 'Titán del Caos', 'Nació de una actualización instalada un viernes a las seis de la tarde.'];
const BOSS_AR = { dragon: '208 / 160', treant: '104 / 108' };
const BOSS_DIR = { treant: 'treant2' };   // el Ent nuevo (gorila de madera), rugiendo y golpeándose el pecho   // el dragón tiene lienzo más ancho (alas abiertas)
const ANIM_FRAMES = 9;    // poses de héroes (ui/pose) y jefes animados (ui/bossanim), hechos con PixelLab
const frames = (dir, n) => Array.from({ length: n }, (_, f) => `${dir}/${f + 1}.png`);
const LEVI_FRAMES = 17;   // escena animada del Leviatán (PixelLab) en ui/scene/levi/

export function playLore({ assets = 'assets/', onDone = () => {} } = {}) {
  const A = (p) => `${assets}${p}?v=${ASSET_V}h2`;   // h2: arte de la historia renovado (dragón y Hechicera)
  const root = document.createElement('div');
  root.className = 'tbh-lore';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'La historia de ST² Bejermancia');
  root.innerHTML = '<div class="tbh-lore-stage"></div><div class="tbh-lore-bar top"></div><div class="tbh-lore-bar bot"></div>'
    + '<div class="tbh-lore-flash"></div><button type="button" class="tbh-lore-skip">Saltar ▸▸</button>';
  document.body.appendChild(root);
  // precarga en orden de aparición (con la cola del juego, para no chocar con el límite de Cloudflare)
  const pre = [...BOSSES.map(([k, sc]) => [`ui/scene/${sc}/1.png`, ...frames(`ui/bossanim/${BOSS_DIR[k] || k}`, ANIM_FRAMES)]).flat(),
    ...frames('ui/scene/levi', LEVI_FRAMES), ...frames(`ui/bossanim/${TITAN[0]}`, ANIM_FRAMES),
    ...HEROES.map(([cls]) => frames(`ui/pose/${cls}`, ANIM_FRAMES)).flat(),
    ...HEROES.map(([cls]) => `ui/lineup/${cls}.png`)];
  pre.forEach((p) => loadImage(A(p)));
  const stage = root.querySelector('.tbh-lore-stage'), flashEl = root.querySelector('.tbh-lore-flash');

  let over = false, wake = null;
  const timers = new Set();
  // espera cortable: tocar la pantalla la termina antes (avanza)
  const wait = (ms) => new Promise((res) => {
    if (over) return res();
    const t = setTimeout(() => { timers.delete(t); wake = null; res(); }, ms);
    timers.add(t);
    wake = () => { clearTimeout(t); timers.delete(t); wake = null; res(); };
  });
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.add(t); return t; };
  const play = (n) => { try { sfx.play(n); } catch { /* sin sonido */ } };

  const finish = () => {
    if (over) return;
    over = true; markLoreSeen();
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
  let sceneSkip = false;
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
  const type = async (el, html, cps = 40) => {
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
    for (const s of chars) {
      if (over) return;
      if (sceneSkip) { chars.forEach((x) => x.classList.add('on')); return; }
      s.classList.add('on');
      if (s.textContent.trim()) await wait(1000 / cps); else await wait(10);
    }
  };
  const caption = (el) => { const c = document.createElement('div'); c.className = 'tbh-lore-cap'; el.appendChild(c); return c; };

  async function run() {
    // 1. El reino y su magia
    let el = scene('kb', still('0-0'));
    animate(el);
    let cap = caption(el);
    await wait(700);
    await type(cap, 'En el reino de ST², miles y miles de clientes trabajan cada día con una magia antigua…');
    await wait(1600);
    await type(cap, 'Con ella llevan sus cuentas, sus sueldos y sus stocks… Y cuando algo falla, llaman a <b>la Mesa</b>.');
    await wait(2600);
    if (over) return;

    // 2. Se abre la Grieta
    el = scene('kb grieta', still('3-2', 3));
    animate(el);
    cap = caption(el);
    await type(cap, 'Hasta que un <b>lunes a las 9:00</b>, alguien abrió la Grieta del Abismo…');
    await wait(700);
    el.insertAdjacentHTML('beforeend', '<svg class="tbh-lore-crack" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="48,0 53,14 45,27 56,41 47,55 58,68 49,83 54,100"/></svg>');
    await wait(700);
    flash('#c08aff', 800); shake(true); play('boom');
    el.classList.add('glitch');
    await type(cap, '<span class="red">…y empezaron a salir los llamados que nadie nunca quiso atender.</span>', 34);
    await wait(1600);
    flash('#ff2a2a', 700); shake(true); play('boss');
    await type(cap, 'Los peores clientes, con el mismo problema. <span class="red">Una y otra vez.</span>', 34);
    await wait(2600);
    if (over) return;

    // 3. Los jefes en el orden de los actos: Ent (I), Leviatán (II, escena animada), Liche (III), Dragón (IV)
    const showLevi = async () => {
      el = scene('kb storm', still('levi', LEVI_FRAMES));
      animate(el, 110);
      cap = caption(el);
      flash('#9fe0ff', 900); shake(true); play('boss');
      await wait(1200);
      await type(cap, 'En el <b>Mar del Silver</b> se despertó <b>el Leviatán de la Cola Infinita</b>.');
      await wait(1000);
      await type(cap, 'Cada ola que levanta es un cliente más esperando en la línea.');
      await wait(2400);
    };
    for (let k = 0; k < BOSSES.length && !over; k++) {
      if (k === 1) { await showLevi(); if (over) return; }
      const [kind, sc, name, line] = BOSSES[k], side = k % 2 ? 'r' : 'l';
      const b = scene(`kb boss ${side}`, still(sc, 1) + `<div class="tbh-lore-boss ${side}" style="aspect-ratio:${BOSS_AR[kind] || '128 / 160'}">${imgs(`ui/bossanim/${BOSS_DIR[kind] || kind}`, ANIM_FRAMES)}</div>`
        + `<div class="tbh-lore-bname ${side}">${name.toUpperCase()}<small>${line}</small></div>`);
      playFrames(b.querySelector('.tbh-lore-boss'), 130, 'pingpong', 600);
      flash('#fff', 500); shake(false); play('hit');
      setTimeout(() => { if (!over) { shake(true); play('boss'); } }, 1100);   // ruge
      await wait(4000);
    }
    if (over) return;

    // 4b. El peor de todos: el Titán, en el Vacío Final
    el = scene('kb titan', still('3-2', 3) + `<div class="tbh-lore-boss big">${imgs(`ui/bossanim/${TITAN[0]}`, ANIM_FRAMES)}</div>`);
    animate(el);
    cap = caption(el);
    await type(cap, 'Y más allá de todo, en el <b>Vacío Final</b>, espera el peor de todos…', 34);
    await wait(500);
    el.querySelector('.tbh-lore-boss').classList.add('in');
    playFrames(el.querySelector('.tbh-lore-boss'), 130, 'pingpong', 700);
    flash('#b06bff', 1000); shake(true); play('boss');
    setTimeout(() => { if (!over) { shake(true); play('boom'); } }, 1300);
    await wait(1400);
    cap.classList.add('fadeout');   // el relato deja lugar al cartel
    el.insertAdjacentHTML('beforeend', `<div class="tbh-lore-bname r">${TITAN[1].toUpperCase()}<small>${TITAN[2]}</small></div>`);
    await wait(4200);
    if (over) return;

    // 5. Quién atiende
    el = scene('black', '');
    cap = caption(el); cap.classList.add('mid');
    await type(cap, 'El reino necesitaba a alguien que atendiera.', 32);
    await wait(1200);
    await type(cap, 'Y atendió <b>la Mesa</b>.', 22);
    await wait(1400);
    if (over) return;

    // 6. Presentación de cada héroe, a lo anime
    for (let k = 0; k < HEROES.length && !over; k++) {
      const [cls, art, title, epi] = HEROES[k], c = CLASSES[cls];
      el = scene(`cut ${k % 2 ? 'r' : 'l'}`, `
        <div class="tbh-lore-lines"></div>
        <div class="tbh-lore-band" style="--c:${c.color}"></div>
        <div class="tbh-lore-ghost">${c.name.toUpperCase()} ${c.name.toUpperCase()} ${c.name.toUpperCase()}</div>
        <div class="tbh-lore-hero">${imgs(`ui/pose/${cls}`, ANIM_FRAMES)}</div>
        <div class="tbh-lore-name" style="--c:${c.color}"><small>${art}</small>${c.name.toUpperCase()}</div>
        <div class="tbh-lore-epi"><b>${title}</b>${epi}</div>`);
      playFrames(el.querySelector('.tbh-lore-hero'), 110, 'once', 900);   // hace su pose y queda así
      flash('#fff', 550); play('shoot');
      setTimeout(() => { if (!over) { shake(false); play('hit'); } }, 520);
      await wait(4400);
    }
    if (over) return;

    // 7. El equipo completo y el título
    el = scene('final', `<div class="tbh-lore-lines slow"></div><div class="tbh-lore-lineup">${HEROES.map(([cls], k) => `${k === 4 ? '<i class="br"></i>' : ''}<img class="${k > 3 ? 'flip' : ''}" style="--i:${k}" alt="" src="${A(`ui/lineup/${cls}.png`)}">`).join('')}</div>`);
    cap = caption(el); cap.classList.add('mid', 'top');
    await wait(1400);
    await type(cap, 'Siete héroes. Una Mesa.', 22);
    await wait(900);
    const cap2 = caption(el); cap2.classList.add('mid', 'top', 'second');
    await type(cap2, 'Ningún cliente se queda sin respuesta.', 34);
    await wait(1200);
    const word = 'BEJERMANCIA';
    el.insertAdjacentHTML('beforeend', `<div class="tbh-lore-logo"><div class="tbh-lore-logo-ray"></div><div class="tbh-lore-logo-w">${[...word].map((c, k) => `<span style="--k:${k}">${c}</span>`).join('')}</div><div class="tbh-lore-logo-line"></div></div>`);
    for (let k = 0; k < word.length; k++) setTimeout(() => { if (!over) play('coin'); }, 200 + k * 90);
    await wait(200 + word.length * 90 + 350);
    flash('#ffe27a', 1000); shake(true); play('win');
    el.querySelector('.tbh-lore-logo')?.classList.add('lit');
    await wait(4200);
    finish();
  }
  run();
  return { close: finish };
}

// ---------- Presentación del jefe al llegar a su fase (a lo anime, como en la historia) ----------
const BOSS_INTRO = {
  treant: { act: 'ACTO I', scene: '0-2', frames: 1, dir: 'treant2', ar: '104 / 108', name: 'Ent Anciano', line: 'Ese ticket abierto hace tanto tiempo que echó raíces.' },
  lich: { act: 'ACTO III', scene: '1-2', frames: 4, dir: 'lich', ar: '128 / 160', name: 'Lich', line: 'El guardián de los backups que nadie restauró y de los scripts que nunca nadie probó.' },
  dragon: { act: 'ACTO IV', scene: '2-1', frames: 4, dir: 'dragon', ar: '208 / 160', name: 'Dragón Rojo', line: 'Escribe todo en MAYÚSCULAS, con copia al gerente. Y cada respuesta tuya la vuelve a incendiar.' },
  leviathan: { act: 'ACTO II', levi: true, name: 'Leviatán', line: 'Cada ola que levanta es un cliente más esperando en la línea.' },
  titan: { act: 'ACTO V', scene: '3-2', frames: 3, dir: 'titan', ar: '128 / 160', big: true, name: 'Titán del Caos', line: 'Nació de una actualización instalada un viernes a las seis de la tarde.' },
};

export function playBossIntro({ assets = 'assets/', kind = 'treant', warn = '', onDone = () => {} } = {}) {
  const B = BOSS_INTRO[kind] || BOSS_INTRO.treant;
  const A = (p) => `${assets}${p}?v=${ASSET_V}h2`;
  const frames = (dir, n) => Array.from({ length: n }, (_, f) => `${dir}/${f + 1}.png`);
  const root = document.createElement('div');
  root.className = 'tbh-lore tbh-bossshow';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', B.name);
  const bg = B.levi
    ? `<div class="tbh-lore-kb">${frames('ui/scene/levi', LEVI_FRAMES).map((p, f) => `<img class="tbh-lore-bg${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`
    : `<div class="tbh-lore-kb">${frames(`ui/scene/${B.scene}`, B.frames).map((p, f) => `<img class="tbh-lore-bg${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`;
  const boss = B.levi ? '' : `<div class="tbh-lore-boss ${B.big ? 'big in' : 'l'}" style="aspect-ratio:${B.ar}">${frames(`ui/bossanim/${B.dir}`, 9).map((p, f) => `<img class="tbh-lore-face${f ? '' : ' on'}" alt="" src="${A(p)}">`).join('')}</div>`;
  root.innerHTML = `<div class="tbh-lore-stage"><div class="tbh-lore-scene kb ${B.levi ? 'storm' : B.big ? 'titan' : 'boss l'}">${bg}${boss}
      <div class="tbh-bossshow-act">${B.act} · JEFE</div>
      <div class="tbh-lore-bname ${B.big ? 'r' : 'l'}">${B.name.toUpperCase()}<small>${B.line}</small></div>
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
  const finish = () => {
    if (over) return;
    over = true;
    timers.forEach(clearInterval);
    document.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    setTimeout(() => { root.remove(); onDone(); }, 400);
  };
  const onKey = (e) => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); finish(); } };
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('click', finish);
  timers.push(setTimeout(() => { try { sfx.play('boom'); } catch { /* */ } root.classList.remove('shake2'); void root.offsetWidth; root.classList.add('shake2'); }, 2300));   // el aviso llega con otro temblor
  timers.push(setTimeout(finish, 6800));
}
