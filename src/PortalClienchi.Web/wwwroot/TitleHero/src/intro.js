// Intro del juego: título animado + una demo REAL del juego corriendo (un grupo de ejemplo peleando por los 6 actos) + resumen de cómo se juega.
import { Game, newState } from './engine.js';
import { Renderer } from './render.js';
import { GAME_TITLE, GAME_VERSION, ACTS, PETS, TRANSIT_SEC, KILLS_PER_STAGE, SKILLS } from './data.js';
const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)));

// Grupos de 3 con un cuerpo a cuerpo adelante y apoyo o distancia atrás. El cazador, el cocinero y el pescador entran en varios.
const PARTIES = [
  ['knight', 'chef', 'fisher'],
  ['chef', 'hunter', 'priest'],
  ['knight', 'fisher', 'hunter'],
  ['chef', 'sorcerer', 'fisher'],
  ['knight', 'ranger', 'hunter'],
  ['hunter', 'sorcerer', 'dad'],
  ['chef', 'hunter', 'fisher'],
  ['chef', 'priest', 'fisher'],
  ['dad', 'sorcerer', 'priest'],
  ['knight', 'dad', 'ranger'],
];

// Portada: solo el título de cada idea; el detalle sale en un cartel al pasar el mouse.
const CARDS = [
  ['intro_solo', 'Se juega solo', 'Tus héroes pelean y suben de nivel solos', 'Es un <b>RPG idle</b>: tus héroes pelean, juntan botín y suben de nivel solos mientras tengas el juego abierto. Vos mirás cómo avanzan y decidís cómo mejorarlos.'],
  ['intro_gear', 'Mejorá tu equipo', 'Botín, habilidades, runas y mascotas', 'Equipales lo mejor que encuentren y gastá el oro en <b>habilidades y mejoras</b>. Más adelante se suman <b>runas</b>, <b>mascotas</b> y hasta <b>3 héroes</b> en el grupo.'],
  ['intro_acts', '6 actos y 4 dificultades', 'Cada acto termina con un jefe', 'Cada acto tiene 10 fases y termina con un <b>jefe</b>. Al pasar los actos se abre la dificultad siguiente: <b>Normal, Pesadilla, Infierno y Tormento</b>.'],
]

export class Intro {
  // host: contenedor · sprites: instancia de Sprites · opts: { iconBase, onPlay }
  constructor(host, sprites, { iconBase = 'assets/ui/icons/', onPlay = () => {}, onLore = null, getSound = null, onSound = null } = {}) {
    this.host = host;
    host.tbhIntro = this;   // para las pruebas automáticas
    const letters = [...GAME_TITLE.toUpperCase()].map((c, i) => {
      const sup = c === '2';
      const ch = sup ? '²' : (c === ' ' ? '&nbsp;' : c);
      return `<span class="${sup ? 'tbh-sq' : ''}" style="animation-delay:${(i * 0.08).toFixed(2)}s">${ch}</span>`;
    }).join('');
    host.innerHTML = `<div class="tbh-intro">
      <div class="tbh-intro-title">${letters}</div>
      <div class="tbh-intro-demo"><canvas class="tbh-intro-cv"></canvas>
        <div class="tbh-hudinfo">
          <div class="tbh-plate">
            <div class="tbh-crest"><b data-k="dact"></b></div>
            <div class="tbh-platebody">
              <div class="tbh-platetop"><b data-k="dstage"></b><span data-k="dzone"></span></div>
              <div class="tbh-pips" data-k="dpips">${Array.from({ length: 10 }, (_, k) => `<i class="${k === 9 ? 'boss' : ''}"></i>`).join('')}</div>
            </div>
          </div>
          <div class="tbh-purse"><div class="tbh-coins"><img class="tbh-ico" src="${iconBase}coin.png" width="16" height="16" alt=""><b data-k="dgold"></b></div>
          <div class="tbh-coins rune"><img class="tbh-ico" src="${iconBase}rune.png" width="16" height="16" alt=""><b data-k="drunes"></b></div></div>
        </div>
        <div class="tbh-intro-tagrow"><div class="tbh-intro-tag">DEMO</div>${onSound ? `<button type="button" class="tbh-intro-snd" data-intro="snd"></button>` : ''}</div></div>
      <div class="tbh-intro-cards">${CARDS.map(([ic, h, sub, p]) => `<div class="tbh-intro-card" tabindex="0"><img src="${iconBase}${ic}.png" width="48" height="48" alt="" onerror="this.style.display='none'"><span class="tbh-intro-cardtx"><b>${h}</b><small>${sub}</small></span><div class="tbh-intro-cardtip" role="tooltip"><div class="tbh-tipname">${h}</div>${p}</div></div>`).join('')}</div>
      <div class="tbh-intro-btns"><button class="tbh-intro-play" data-intro="play">¡Jugar!</button>${onLore ? '<button class="tbh-intro-lore" data-intro="lore">📜 La historia</button>' : ''}</div></div>`;
    host.querySelector('[data-intro=play]').addEventListener('click', () => onPlay());
    host.querySelector('[data-intro=lore]')?.addEventListener('click', () => onLore());
    // parlante al lado de DEMO (PixelLab): música y sonido arrancan apagados; un clic los prende o los apaga
    const snd = host.querySelector('[data-intro=snd]');
    const paintSnd = () => { const on = !!getSound?.(); snd.innerHTML = `<img src="${iconBase}speaker_${on ? 'on' : 'off'}.png?v=1" width="32" height="32" alt="">`; snd.title = on ? 'Apagar música y sonido' : 'Prender música y sonido'; snd.classList.toggle('on', on); };
    if (snd) { paintSnd(); snd.addEventListener('click', () => { onSound(); paintSnd(); }); }
    document.documentElement.classList.add('tbh-intro-on');   // mientras está la portada, el título grande de la página se oculta (no se ven dos)

    // partida de demostración: un trío al azar, con vida infinita, que rota de grupo y de acto
    const g = new Game(newState());
    const s = g.s;
    s.started = true; s.gold = 0; s.cleared = 50;
    const order = PARTIES.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const DEMO_LVL = [32, 46, 62, 78];   // más nivel en las dificultades altas, para que los enemigos de cada una caigan a buen ritmo
    let curD = 0;
    const applyParty = (list) => {
      s.heroes = list.map((cls) => ({ cls, level: DEMO_LVL[curD], xp: 0, equip: {}, skills: {} }));
      list.forEach((c) => { s.unlocked[c] = true; });
      // en algunas escenas el grupo lleva mascotas (de 1 a 3, al azar) para que se vean en la demo
      const pets = Math.random() < 0.65 ? PETS.map((p) => p.kind).sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3)) : [];
      s.pets = Object.fromEntries(pets.map((k) => [k, true])); s.petActive = pets; g.invalidate();
      g.resetRuntime();
      g.enemies = [];
    };
    // Pantallas: todos los actos × sus 3 zonas, en orden al azar (sin repetir hasta dar la vuelta). Nunca la fase del jefe.
    const ZONE_STAGE = [2, 5, 8];
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    let screens = [], last = null;
    const nextScreen = () => {
      // todos los actos × las 4 dificultades × 3 zonas: así se ven también los enemigos nuevos de Pesadilla, Infierno y Tormento
      if (!screens.length) screens = shuffle([0, 1, 2, 3].flatMap((d) => ACTS.flatMap((_, a) => ZONE_STAGE.map((st) => ({ d, a, s: st })))));
      let sc = screens.pop();
      if (last && sc.a === last.a && screens.length) { screens.unshift(sc); sc = screens.pop(); }   // que no repita el mismo acto seguido
      last = sc;
      curD = sc.d; s.heroes?.forEach((h) => { h.level = DEMO_LVL[curD]; });
      return { ...sc };
    };
    let party = Math.floor(Math.random() * order.length);
    applyParty(order[party]);
    this.runes = 3 + Math.floor(Math.random() * 10);
    this.g = g; this.sceneT = 0; this.sceneLen = 11 + Math.random() * 3;
    s.farm = nextScreen();
    this.renderer = new Renderer(host.querySelector('.tbh-intro-cv'), g, sprites);
    const demoEl = host.querySelector('.tbh-intro-demo');
    this.last = performance.now(); this.acc = 0;
    // Cambio de escena: casi siempre con un fundido corto; de vez en cuando por el portal (como en el juego).
    const swapParty = () => { party = (party + 1) % order.length; applyParty(order[party]); this.pickDown(); };
    this.pickDown = () => {
      this.down = null; this.downAt = Math.random() < 0.12 ? 3 + Math.random() * 3 : null;   // cae alguien solo de vez en cuando, para que se entienda
      // la ulti (con su corte de anime) es un condimento: más o menos 2 de cada 6 escenas y nunca en dos seguidas,
      // así la demo muestra de todo (pelea, esquivas, portal, mascotas, el fantasmita…) y no solo poderes
      this.sinceUlt = (this.sinceUlt ?? 3) + 1;
      this.ultAt = this.sinceUlt >= 2 && Math.random() < 0.5 ? 4 + Math.random() * 4 : null;   // ≈ 2 de cada 6 escenas, nunca dos seguidas
      if (this.ultAt != null) this.sinceUlt = 0;
    };
    this.pickDown();
    this.tr = null; this.fade = null; this.portals = 0;
    const change = () => {
      const next = nextScreen();
      this.sceneT = 0; this.sceneLen = 11 + Math.random() * 3;
      if (Math.random() < 0.35) {
        this.tr = { swapped: false };
        g.enemies = [];
        g.depart = { ...s.farm };
        s.farm = next; s.cleared = 50;
        g.transitTotal = TRANSIT_SEC; g.transit = TRANSIT_SEC;
        g.emit('portal', { label: g.locLabel() });
      } else {
        this.fade = { t: 0, next };
        demoEl?.classList.add('tbh-intro-fading');
      }
    };
    this.loop = (now) => {
      this.raf = requestAnimationFrame(this.loop);
      if (this.paused) { this.last = now; return; }   // demo en pausa: queda la imagen quieta
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      this.acc += dt;
      while (this.acc >= 1 / 30) {
        g.update(1 / 30); this.acc -= 1 / 30;
        // vida infinita, salvo el héroe que en esta escena "cae" para mostrar el cuerpo y su fantasmita
        g.rt.forEach((r, i) => { if (i !== this.down && g.heroStats(i)) { r.hp = g.heroStats(i).maxHp; r.dead = false; } });
      }
      this.sceneT += dt;
      // en algunas escenas (más o menos 1 de cada 3) cae uno de los de atrás a los pocos segundos
      if (this.downAt != null && this.down == null && this.sceneT > this.downAt && !this.tr && !this.fade) {
        const i = 1 + Math.floor(Math.random() * Math.max(1, g.rt.length - 1));
        const r = g.rt[i];
        if (r && g.enemies.length) { this.down = i; r.hp = 0; r.dead = true; g.emit('hitHero', { i, x: g.heroX(i), dmg: 1 }); } else this.downAt += 1;
      }
      // ulti de muestra: se le termina la espera a un héroe al azar y la lanza como en el juego
      if (this.ultAt != null && this.sceneT > this.ultAt && !this.tr && !this.fade) {
        const opts = g.s.heroes.map((h, i) => [i, (SKILLS[h.cls] || []).find((sk) => sk.unlock >= 20 && sk.kind === 'cd')]).filter(([i, sk]) => sk && !g.rt[i]?.dead && i !== this.down);
        if (opts.length && g.enemies.some((e) => e.hp > 0)) {
          const [i, sk] = opts[Math.floor(Math.random() * opts.length)];
          g.rt[i].cds[sk.id] = 0; this.ultAt = null;
        } else this.ultAt += 1;
      }
      // el mismo cartel de arriba que en el juego (acto, etapa, zona, rombos de las fases y oro)
      const zi = g.stageInfo(), l = g.cur();
      const set = (k, v) => { const el = host.querySelector(`[data-k=${k}]`); if (el && el.textContent !== v) el.textContent = v; };
      set('dact', ['I', 'II', 'III', 'IV', 'V', 'VI'][l.a] || String(l.a + 1));
      set('dstage', g.locLabel());
      set('dzone', zi.zoneName || '');
      set('dgold', fmtN(g.s.gold));
      set('drunes', String(this.runes));
      this.renderer.hudRunes = this.runes;
      const pips = host.querySelector('[data-k=dpips]');
      if (pips) {
        const p = Math.min(1, (s.kills || 0) / KILLS_PER_STAGE), key = `${l.s}|${Math.round(p * 8)}`;
        if (pips.dataset.k2 !== key) {
          pips.dataset.k2 = key;
          [...pips.children].forEach((el, k) => { el.className = `${k === 9 ? 'boss ' : ''}${k + 1 < l.s ? 'done' : k + 1 === l.s ? 'cur' : ''}`; if (k + 1 === l.s) el.style.setProperty('--p', p); });
        }
      }
      if (this.tr) {
        // el grupo nuevo aparece mientras todos están adentro del portal (salen ellos del otro lado)
        if (!this.tr.swapped && g.transit < TRANSIT_SEC * 0.25) { this.tr.swapped = true; swapParty(); }
        if (g.transit <= 0) this.tr = null;
      } else if (this.fade) {
        this.fade.t += dt;
        if (this.fade.t > 0.4 && this.fade.next) {   // con la pantalla a oscuras: grupo y escenario nuevos
          s.farm = this.fade.next; s.cleared = 50; this.fade.next = null;
          swapParty();
          demoEl?.classList.remove('tbh-intro-fading');
        }
        if (this.fade.t > 0.9) this.fade = null;
      } else if (this.sceneT > this.sceneLen) change();
      this.renderer.draw(dt);
    };
    // tocar la demo la frena (y otro toque la sigue); el parlante tiene su propio botón
    this.paused = false;
    const pauseTag = document.createElement('div'); pauseTag.className = 'tbh-intro-pause'; pauseTag.hidden = true; pauseTag.textContent = '❚❚ EN PAUSA · tocá para seguir';
    demoEl.appendChild(pauseTag);
    demoEl.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      this.paused = !this.paused; pauseTag.hidden = !this.paused;
    });
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() { cancelAnimationFrame(this.raf); this.host.innerHTML = ''; document.documentElement.classList.remove('tbh-intro-on'); }
}
