// Intro con la historia de ST² Bejermancia: escenas del juego con texto que se escribe solo y la presentación
// de cada héroe a lo anime (líneas de velocidad, banda de color, nombre que se estampa). Todo con el arte que ya
// tiene el juego. Tocar avanza a la escena siguiente; "Saltar" (o Esc) la cierra.
import { ASSET_V, CLASSES } from './data.js';
import { sfx } from './sfx.js';

export const LORE_SEEN_KEY = 'tbh-lore-seen';
export const loreSeen = () => { try { return localStorage.getItem(LORE_SEEN_KEY) === '1'; } catch { return true; } };
export const markLoreSeen = () => { try { localStorage.setItem(LORE_SEEN_KEY, '1'); } catch { /* sin almacenamiento: se verá de nuevo */ } };

const HEROES = [
  ['knight', 'El', 'Juró defender el cierre de mes.'],
  ['ranger', 'El', 'Nunca erra un asiento.'],
  ['sorcerer', 'La', 'Conjura planillas imposibles.'],
  ['priest', 'La', 'Cura hasta un balance roto.'],
  ['hunter', 'El', 'Rastrea cada diferencia de un centavo.'],
  ['chef', 'El', 'Sartenazo primero, preguntas después.'],
  ['fisher', 'El', 'Armado con un filet de merluza.'],
];
const BOSSES = ['treant', 'lich', 'titan', 'dragon'];

export function playLore({ assets = 'assets/', onDone = () => {} } = {}) {
  const A = (p) => `${assets}${p}?v=${ASSET_V}`;
  const root = document.createElement('div');
  root.className = 'tbh-lore';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'La historia de ST² Bejermancia');
  root.innerHTML = '<div class="tbh-lore-stage"></div><div class="tbh-lore-bar top"></div><div class="tbh-lore-bar bot"></div>'
    + '<div class="tbh-lore-flash"></div><button type="button" class="tbh-lore-skip">Saltar ▸▸</button>';
  document.body.appendChild(root);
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
    flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on');
    flashEl.style.animationDuration = ms + 'ms';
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
  const animate = (el) => {
    const imgs = [...el.querySelectorAll('.tbh-lore-bg, .tbh-lore-face')];
    if (imgs.length < 2) return;
    let k = 0;
    every(260, () => { imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on'); });
  };
  // texto que se escribe solo (si se toca, se completa de una)
  const type = async (el, html, cps = 48) => {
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
    // 1. La magia del reino
    let el = scene('kb', still('0-0'));
    animate(el);
    let cap = caption(el);
    await wait(500);
    await type(cap, 'El reino de ST² se sostiene con una magia antigua…');
    await wait(700);
    el.insertAdjacentHTML('beforeend', '<div class="tbh-lore-word">BEJERMANCIA</div>');
    flash('#ffe9a8', 300); play('level');
    await wait(900);
    await type(cap, '…<b>la Bejermancia</b>: el arte de que todo cuadre.');
    await wait(1500);
    if (over) return;

    // 2. Se abre la Grieta
    el = scene('kb grieta', still('3-2', 3));
    animate(el);
    cap = caption(el);
    await type(cap, 'Hasta que una noche de <b>cierre de mes</b>, alguien abrió la Grieta del Abismo…');
    await wait(400);
    el.insertAdjacentHTML('beforeend', '<svg class="tbh-lore-crack" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="48,0 53,14 45,27 56,41 47,55 58,68 49,83 54,100"/></svg>');
    await wait(450);
    flash('#c08aff', 380); shake(true); play('boom');
    el.classList.add('glitch');
    await type(cap, '<span class="red">…y nada volvió a cuadrar.</span>', 30);
    await wait(1300);
    if (over) return;

    // 3. Criaturas del desorden: cortes rápidos de los jefes sobre sus actos
    const acts = ['1-2', '2-1', '1-0', '2-2'];
    cap = document.createElement('div'); cap.className = 'tbh-lore-cap';
    type(cap, 'Del desorden nacieron criaturas, de la Pradera de Finky hasta las Llanuras de Ceniza…');
    for (let k = 0; k < BOSSES.length && !over; k++) {
      const b = scene('kb boss', still(acts[k], 1) + `<img class="tbh-lore-boss ${k % 2 ? 'r' : 'l'}" alt="" src="${A(`ui/bosses/${BOSSES[k]}/1.png`)}">`);
      b.appendChild(cap);
      flash('#fff', 160); shake(false); play('hit');
      await wait(620);
      if (sceneSkip) break;
    }
    if (over) return;

    // 4. El Leviatán
    el = scene('kb storm', still('4-2', 1));
    animate(el);
    cap = caption(el);
    await type(cap, '…y en el <b>Mar del Silver</b>, algo enorme despertó bajo el muelle.');
    await wait(300);
    el.insertAdjacentHTML('beforeend', `<img class="tbh-lore-levi" alt="" src="${A('ui/bosses/leviathan/1.png')}">`);
    flash('#9fe0ff', 300); shake(true); play('boss');
    await wait(1400);
    if (over) return;

    // 5. Los que respondieron
    el = scene('black', '');
    cap = caption(el); cap.classList.add('mid');
    await type(cap, 'No respondió ningún gran héroe.', 34);
    await wait(700);
    await type(cap, 'Respondieron <b>ellos</b>.', 22);
    await wait(700);
    if (over) return;

    // 6. Presentación de cada héroe, a lo anime
    for (let k = 0; k < HEROES.length && !over; k++) {
      const [cls, art, epi] = HEROES[k], c = CLASSES[cls];
      const faces = Array.from({ length: 5 }, (_, f) => `<img class="tbh-lore-face${f ? '' : ' on'}" alt="" src="${A(`ui/faces/${cls}/${f + 1}.png`)}">`).join('');
      el = scene(`cut ${k % 2 ? 'r' : 'l'}`, `
        <div class="tbh-lore-lines"></div>
        <div class="tbh-lore-band" style="--c:${c.color}"></div>
        <div class="tbh-lore-ghost">${c.name.toUpperCase()} ${c.name.toUpperCase()} ${c.name.toUpperCase()}</div>
        <div class="tbh-lore-hero">${faces}</div>
        <div class="tbh-lore-name" style="--c:${c.color}"><small>${art}</small>${c.name.toUpperCase()}</div>
        <div class="tbh-lore-epi">${epi}</div>`);
      animate(el);
      flash('#fff', 200); play('shoot');
      setTimeout(() => { if (!over) { shake(false); play('hit'); } }, 380);
      await wait(1300);
    }
    if (over) return;

    // 7. El grupo y el remate
    el = scene('final', `<div class="tbh-lore-lines slow"></div><div class="tbh-lore-lineup">${HEROES.map(([cls], k) => `<img style="--i:${k}" alt="" src="${A(`portraits/${cls}.png`)}">`).join('')}</div>`);
    cap = caption(el); cap.classList.add('mid', 'top');
    await wait(900);
    await type(cap, 'Tu grupo. Tu cierre.', 24);
    await wait(500);
    el.insertAdjacentHTML('beforeend', '<div class="tbh-lore-shout">¡QUE CUADRE!</div>');
    flash('#ffe27a', 320); shake(true); play('boom');
    await wait(1200);
    el.insertAdjacentHTML('beforeend', '<div class="tbh-lore-title">ST² BEJERMANCIA</div>');
    play('win');
    await wait(2400);
    finish();
  }
  run();
  return { close: finish };
}
