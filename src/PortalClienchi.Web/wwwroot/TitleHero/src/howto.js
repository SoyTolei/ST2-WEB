// Guía de bienvenida de ST² Bejermancia: varias pantallas cortas, pensadas para alguien que nunca jugó un RPG «idle».
// Usa el arte del juego y una mini partida real en la primera pantalla. Se muestra una vez, antes de elegir héroe
// (y se puede volver a ver desde Ajustes).
import { Game, newState } from './engine.js';
import { Renderer } from './render.js';
import { RARITIES, ASSET_V, KILLS_PER_STAGE, DIFFICULTIES, ACTS } from './data.js';
import { sfx } from './sfx.js';

// La guía aparece cada vez que se llega a elegir héroe, salvo que la persona diga «ya sé jugar» (se guarda esa elección).
const OFF_KEY = 'tbh-howto-off';
export const howtoOff = () => { try { return localStorage.getItem(OFF_KEY) === '1'; } catch { return true; } };
export const setHowtoOff = (off) => { try { if (off) localStorage.setItem(OFF_KEY, '1'); else localStorage.removeItem(OFF_KEY); } catch { /* sin guardado */ } };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]);

export function openHowTo({ assets = 'assets/', sprites = null, first = false, onDone = () => {} } = {}) {
  const ic = (n, px = 32) => `<img src="${assets}ui/icons/${n}.png?v=${ASSET_V}" width="${px}" height="${px}" alt="">`;
  const sk = (id, px = 40) => `<img src="${assets}ui/skills/${id}.png?v=${ASSET_V}" width="${px}" height="${px}" alt="">`;
  const it = (slug, color, px = 40) => `<span class="tbh-ht-item" style="--c:${color}"><img src="${assets}ui/items/${slug}.png?v=${ASSET_V}" width="${px}" height="${px}" alt=""></span>`;
  const step = (img, t, sub) => `<div class="tbh-ht-step">${img}<b>${t}</b><small>${sub}</small></div>`;
  const arrow = '<span class="tbh-ht-arrow">▶</span>';

  const slides = [
    {
      title: '¡Bienvenido a ST² Bejermancia!',
      gfx: '<div class="tbh-ht-live"><canvas class="tbh-ht-cv"></canvas></div>',
      text: `Esto es un <b>RPG «idle»</b>: un juego de aventuras donde tus héroes <b>pelean solos</b>.<br>
        No tenés que apretar nada para que ataquen: mirá cómo avanzan, y vos decidís <b>cómo hacerlos más fuertes</b>.<br>
        <span class="tbh-ht-note">Lo que ves arriba es una partida de verdad.</span>`,
    },
    {
      title: 'Así se juega: un ciclo simple',
      gfx: `<div class="tbh-ht-flow">${step(ic('intro_solo', 48), 'Pelean solos', 'Tus héroes atacan a los monstruos')}${arrow}
        ${step(ic('coin', 48), 'Ganan oro y botín', 'Cada monstruo suelta monedas y, a veces, un objeto')}${arrow}
        ${step(ic('up_atk', 48), 'Los mejorás', 'Gastás el oro y equipás lo que encontrás')}${arrow}
        ${step(ic('intro_acts', 48), 'Llegan más lejos', 'Con más fuerza, pasan fases más difíciles')}</div>`,
      text: `Ese es todo el juego: <b>pelear → juntar → mejorar → avanzar</b>, una y otra vez.<br>
        Los menús de abajo (<b>Héroe, Mejoras, Runas, Mascotas…</b>) son donde gastás lo que ganás. Podés abrirlos cuando quieras: el combate sigue mientras tanto.`,
    },
    {
      title: 'Fases, líderes y jefes',
      gfx: `<div class="tbh-ht-pips">${Array.from({ length: 10 }, (_, k) => `<i class="${k === 9 ? 'boss' : k < 4 ? 'done' : ''}"></i>`).join('')}</div>
        <div class="tbh-ht-row">
          <div class="tbh-ht-chip"><img src="${assets}ui/crown.png?v=${ASSET_V}" width="30" height="30" alt=""><b>Líder</b><small>cierra cada fase</small></div>
          <div class="tbh-ht-chip"><img src="${assets}ui/elite_skull.png?v=${ASSET_V}" width="30" height="30" alt=""><b>Élite</b><small>más duro, mejor botín</small></div>
          <div class="tbh-ht-chip"><span class="tbh-ht-boss"></span><b>Jefe</b><small>espera en la fase 10</small></div>
        </div>`,
      text: `El mundo se divide en <b>actos</b> de <b>10 fases</b>. En cada fase hay que vencer unos ${KILLS_PER_STAGE} monstruos; el último es un <b>líder</b> con corona.<br>
        De vez en cuando sale un <b>élite</b> (más fuerte, pero suelta mejor botín). Al final de cada acto te espera un <b>jefe</b>.<br>
        <b>Si tu grupo cae, no pasa nada grave:</b> reintenta la fase, y si cae dos veces seguidas retrocede una para que farmees algo más fácil.`,
    },
    {
      title: 'Botín y equipo',
      gfx: `<div class="tbh-ht-row">${it('espada', RARITIES[0].color)}${it('armadura', RARITIES[1].color)}${it('yelmo', RARITIES[2].color)}${it('botas', RARITIES[3].color)}${it('anillo', RARITIES[4].color)}${it('amuleto', RARITIES[5].color)}</div>
        <div class="tbh-ht-rar">${RARITIES.slice(0, 7).map((r) => `<span style="--c:${r.color}">${esc(r.name)}</span>`).join('')}</div>`,
      text: `Los monstruos sueltan <b>objetos</b>: armas, armaduras, anillos… El color indica su <b>rareza</b>: cuanto más rara, más fuerte (de gris a dorado, y mucho más allá).<br>
        En <b>Héroe</b> podés equiparlos. Con <b>«Equipar lo mejor»</b> el juego elige por vos. Lo que no uses, lo vendés por oro.<br>
        <span class="tbh-ht-note">Los casilleros de equipo se van abriendo a medida que tu héroe sube de nivel.</span>`,
    },
    {
      title: 'Oro y mejoras',
      gfx: `<div class="tbh-ht-row">${[['up_atk', 'Fuerza'], ['up_hp', 'Vitalidad'], ['up_gold', 'Avaricia'], ['up_xp', 'Sabiduría'], ['up_drop', 'Suerte'], ['up_speed', 'Celeridad']]
        .map(([i, n]) => `<div class="tbh-ht-chip">${ic(i, 36)}<b>${n}</b></div>`).join('')}</div>`,
      text: `El <b>oro</b> sirve para comprar <b>Mejoras</b> permanentes: más daño, más vida, más oro, más experiencia… Cada nivel cuesta un poco más que el anterior.<br>
        También subís de nivel a tus héroes solos, peleando. Y en la ficha de cada héroe podés mejorar sus <b>habilidades</b>.`,
    },
    {
      title: 'Poderes y ultis',
      gfx: `<div class="tbh-ht-row">
          <div class="tbh-ht-chip big">${sk('fireball', 48)}<b>Poder</b><small>se usa solo cada pocos segundos</small></div>
          <div class="tbh-ht-chip big">${sk('ice_orb', 48)}<b>Ulti</b><small>muy fuerte, recarga lenta</small></div></div>`,
      text: `Cada héroe tiene un <b>poder</b> (rápido, desde el principio) y una <b>ulti</b> (devastadora, se abre al nivel 20). Se lanzan <b>solos</b> cuando están listos.<br>
        Al elegir tu héroe, pasá el mouse sobre sus habilidades para ver una <b>demo</b> de lo que hacen.`,
    },
    {
      title: 'El Taller de Crafteo',
      gfx: `<div class="tbh-ht-row">${[['tab_cube', 'Crafteo', 'equipo nuevo por oro'], ['tab_inv', 'Síntesis', '9 iguales → 1 mejor'], ['gold', 'Alquimia', 'desarmá lo que sobra'], ['mat_gema', 'Gemas', 'engarzá un elemento']]
        .map(([i, n, t]) => `<div class="tbh-ht-chip big">${ic(i, 40)}<b>${n}</b><small>${t}</small></div>`).join('')}</div>`,
      text: `Con un héroe nivel 4 se abre el <b>Taller</b> (menú de abajo). Ahí <b>desarmás</b> los objetos que te sobran, <b>combinás 9 iguales en 1 de rareza mayor</b>, <b>creás equipo</b> pagando oro y <b>engarzás gemas</b>.<br>
        Las gemas de <b>Fuego, Frío y Rayo</b> dan elemento: cada héroe pega con la mezcla de lo que lleva puesto.<br>
        <span class="tbh-ht-note">Cada objeto que usás sube el nivel del Taller y se abren recetas nuevas. La primera vez que lo abras te lo explica de nuevo, cortito.</span>`,
    },
    {
      title: 'Y mucho más para descubrir',
      gfx: `<div class="tbh-ht-row">${[['tab_runes', 'Runas', 'un árbol de bonus permanentes'], ['tab_heroes', 'Pasivas', 'puntos por nivel de cada héroe'], ['tab_pets', 'Mascotas', 'compañeras con bonus'], ['tab_ach', 'Logros', 'premios por hazañas']]
        .map(([i, n, s]) => `<div class="tbh-ht-chip big">${ic(i, 40)}<b>${n}</b><small>${s}</small></div>`).join('')}</div>`,
      text: `A medida que avances se abren más cosas: el <b>Taller</b>, <b>runas</b>, <b>pasivas</b>, <b>mascotas</b>, nuevos <b>héroes</b> para tu grupo (hasta 3) y <b>logros</b> con premios.<br>
        No hace falta entender todo de entrada: el juego te va avisando cuando algo nuevo está disponible.`,
    },
    {
      title: 'Tu objetivo',
      gfx: `<div class="tbh-ht-row wrap">${ACTS.map((a, i) => `<div class="tbh-ht-act"><b>${['I', 'II', 'III', 'IV', 'V', 'VI'][i]}</b><small>${a.secret ? '???' : esc(a.name)}</small></div>`).join('')}</div>
        <div class="tbh-ht-rar diff">${DIFFICULTIES.map((d) => `<span>${esc(d)}</span>`).join('')}</div>`,
      text: `Recorré los <b>6 actos</b>, vencé a cada jefe y después volvé a hacerlo en dificultades más duras: <b>${DIFFICULTIES.join(', ')}</b>.<br>
        Cada acto y cada dificultad cierran con una <b>escena narrada</b>, hasta el gran final: tenés una historia por descubrir.<br>
        <b>Tips:</b> el juego avanza <b>solo con esta pestaña abierta</b> · no tengas miedo de probar mejoras · si te cuesta, subí de nivel o equipate mejor y reintentá · tu avance queda en el <b>ranking</b>.`,
    },
  ];

  const root = document.createElement('div');
  root.className = 'tbh-howto-ov';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Cómo se juega');
  root.innerHTML = `<div class="tbh-howto">
    <button type="button" class="tbh-ht-skip" data-ht="skip">${first ? 'Saltar guía ▸▸' : 'Cerrar ✕'}</button>
    <div class="tbh-ht-title"></div>
    <div class="tbh-ht-gfx"></div>
    <div class="tbh-ht-text"></div>
    <div class="tbh-ht-nav"><button type="button" data-ht="prev">◀ Anterior</button><div class="tbh-ht-dots">${slides.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div><button type="button" class="go" data-ht="next">Siguiente ▶</button></div>
    ${first ? '<label class="tbh-ht-off"><input type="checkbox" data-ht-off> Ya sé jugar: no volver a mostrar esta guía</label>' : ''}
  </div>`;
  document.body.appendChild(root);
  const $ = (q) => root.querySelector(q);
  let i = 0, scene = null, closed = false;

  // mini partida real de la primera pantalla (3 héroes peleando, vida infinita), como la demo de la portada
  const startScene = () => {
    if (scene || !sprites) return;
    const cv = $('.tbh-ht-cv'); if (!cv) return;
    const g = new Game(newState()); g.hitstopOn = false;
    const s = g.s; s.started = true; s.gold = 0; s.cleared = 50; s.farm = { d: 0, a: 0, s: 5 };
    s.heroes = ['knight', 'sorcerer', 'ranger'].map((cls) => ({ cls, level: 32, xp: 0, equip: {}, skills: {} }));
    ['knight', 'sorcerer', 'ranger'].forEach((c) => { s.unlocked[c] = true; });
    g.invalidate(); g.resetRuntime(); g.enemies = [];
    const r = new Renderer(cv, g, sprites);
    r.hudRunes = 0;
    scene = { g, r, raf: 0, acc: 0, last: performance.now() };
    const loop = (now) => {
      scene.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - scene.last) / 1000); scene.last = now; scene.acc += dt;
      while (scene.acc >= 1 / 30) { g.update(1 / 30); scene.acc -= 1 / 30; g.rt.forEach((rt, k) => { if (g.heroStats(k)) { rt.hp = g.heroStats(k).maxHp; rt.dead = false; } }); }
      r.draw(dt);
    };
    scene.raf = requestAnimationFrame(loop);
  };
  const stopScene = () => { if (scene) { cancelAnimationFrame(scene.raf); scene = null; } };

  const render = () => {
    const sl = slides[i];
    $('.tbh-ht-title').textContent = sl.title;
    $('.tbh-ht-gfx').innerHTML = sl.gfx;
    $('.tbh-ht-text').innerHTML = sl.text;
    root.querySelectorAll('.tbh-ht-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    $('[data-ht=prev]').style.visibility = i ? 'visible' : 'hidden';
    const next = $('[data-ht=next]');
    next.textContent = i === slides.length - 1 ? (first ? '¡Elegir mi héroe! ▶' : 'Entendido ✓') : 'Siguiente ▶';
    stopScene();
    if (i === 0) startScene();
    $('.tbh-howto').classList.remove('turn'); void $('.tbh-howto').offsetWidth; $('.tbh-howto').classList.add('turn');
  };
  const close = (finished) => {
    if (closed) return; closed = true;
    stopScene();
    document.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    setTimeout(() => root.remove(), 220);
    if (first && root.querySelector('[data-ht-off]')?.checked) setHowtoOff(true);   // «ya sé jugar»: no vuelve a aparecer (se reactiva en Ajustes)
    onDone(finished);
  };
  const go = (d) => { const n = i + d; if (n < 0) return; if (n >= slides.length) { close(true); return; } i = n; sfx.play('click'); render(); };
  const onKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
  };
  document.addEventListener('keydown', onKey, true);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ht]'); const d = e.target.closest('.tbh-ht-dots i');
    if (d) { i = +d.dataset.i; sfx.play('click'); render(); return; }
    if (!b) return;
    if (b.dataset.ht === 'next') go(1); else if (b.dataset.ht === 'prev') go(-1); else close(false);
  });
  render();
  return { close: () => close(false) };
}
