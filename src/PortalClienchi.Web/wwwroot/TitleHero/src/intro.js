// Intro del juego: título animado + una demo REAL del juego corriendo (un grupo de ejemplo peleando por los 5 actos) + resumen de cómo se juega.
import { Game, newState } from './engine.js';
import { Renderer } from './render.js';
import { GAME_TITLE, ACTS, PETS, TRANSIT_SEC } from './data.js';

// Grupos de 3 con un cuerpo a cuerpo adelante y apoyo o distancia atrás. El cazador, el cocinero y el pescador entran en varios.
const PARTIES = [
  ['knight', 'chef', 'fisher'],
  ['chef', 'hunter', 'priest'],
  ['knight', 'fisher', 'hunter'],
  ['chef', 'sorcerer', 'fisher'],
  ['knight', 'ranger', 'hunter'],
  ['chef', 'priest', 'fisher'],
];

const CARDS = [
  ['tab_heroes', 'Tu equipo pelea solo', 'Elige a tus héroes y míralos combatir, recoger botín y subir de nivel.'],
  ['tab_inv', 'Equipa y mejora', 'Arrastra el botín a tus héroes. Gasta oro en habilidades y mejoras.'],
  ['tab_runes', 'Runas y mascotas', 'Un árbol de runas, mascotas y hasta 3 héroes en el grupo.'],
  ['tab_camp', '5 actos, 4 dificultades', 'Jefes, piedras del alma y un acto final secreto esperándote.'],
];

export class Intro {
  // host: contenedor · sprites: instancia de Sprites · opts: { iconBase, onPlay }
  constructor(host, sprites, { iconBase = 'assets/ui/icons/', onPlay = () => {}, onLore = null } = {}) {
    this.host = host;
    const letters = [...GAME_TITLE.toUpperCase()].map((c, i) => {
      const sup = c === '2';
      const ch = sup ? '²' : (c === ' ' ? '&nbsp;' : c);
      return `<span class="${sup ? 'tbh-sq' : ''}" style="animation-delay:${(i * 0.08).toFixed(2)}s">${ch}</span>`;
    }).join('');
    host.innerHTML = `<div class="tbh-intro">
      <div class="tbh-intro-title">${letters}</div>
      <div class="tbh-intro-demo"><canvas class="tbh-intro-cv"></canvas>
        <div class="tbh-info">
          <span class="tbh-stat" data-k="dstage"></span>
          <span class="tbh-stat tbh-gold" data-k="dgold"></span>
          <span class="tbh-stat" data-k="dstones"></span>
        </div>
        <div class="tbh-intro-tag">DEMO</div></div>
      <div class="tbh-intro-cards">${CARDS.map(([ic, h, p]) => `<div class="tbh-intro-card"><img src="${iconBase}${ic}.png" width="24" height="24" alt="" onerror="this.style.display='none'"><b>${h}</b><span>${p}</span></div>`).join('')}</div>
      <div class="tbh-intro-btns"><button class="tbh-intro-play" data-intro="play">¡Jugar!</button>${onLore ? '<button class="tbh-intro-lore" data-intro="lore">📜 La historia</button>' : ''}</div></div>`;
    host.querySelector('[data-intro=play]').addEventListener('click', () => onPlay());
    host.querySelector('[data-intro=lore]')?.addEventListener('click', () => onLore());
    document.documentElement.classList.add('tbh-intro-on');   // mientras está la portada, el título grande de la página se oculta (no se ven dos)

    // partida de demostración: un trío al azar, con vida infinita, que rota de grupo y de acto
    const g = new Game(newState());
    const s = g.s;
    s.started = true; s.stones = 3; s.gold = 0; s.cleared = 50;
    const order = PARTIES.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const applyParty = (list) => {
      s.heroes = list.map((cls) => ({ cls, level: 32, xp: 0, equip: {}, skills: {} }));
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
      if (!screens.length) screens = shuffle(ACTS.flatMap((_, a) => ZONE_STAGE.map((st) => ({ d: 0, a, s: st }))));
      let sc = screens.pop();
      if (last && sc.a === last.a && screens.length) { screens.unshift(sc); sc = screens.pop(); }   // que no repita el mismo acto seguido
      last = sc;
      return { ...sc };
    };
    let party = Math.floor(Math.random() * order.length);
    applyParty(order[party]);
    this.g = g; this.sceneT = 0; this.sceneLen = 11 + Math.random() * 3;
    s.farm = nextScreen();
    this.renderer = new Renderer(host.querySelector('.tbh-intro-cv'), g, sprites);
    const demoEl = host.querySelector('.tbh-intro-demo');
    this.last = performance.now(); this.acc = 0;
    // Cambio de escena: casi siempre con un fundido corto; de vez en cuando por el portal (como en el juego).
    const swapParty = () => { party = (party + 1) % order.length; applyParty(order[party]); };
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
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
      this.acc += dt;
      while (this.acc >= 1 / 30) {
        g.update(1 / 30); this.acc -= 1 / 30;
        g.rt.forEach((r, i) => { if (g.heroStats(i)) { r.hp = g.heroStats(i).maxHp; r.dead = false; } });
      }
      this.sceneT += dt;
      const zi = g.stageInfo();
      const stageEl = host.querySelector('[data-k=dstage]');
      if (stageEl) stageEl.textContent = `${g.locLabel()} · ${zi.zoneName || ''}`;   // igual que la barra del juego
      const goldEl = host.querySelector('[data-k=dgold]');
      if (goldEl) goldEl.innerHTML = `<img class="tbh-ico" src="${iconBase}gold.png" width="14" height="14" alt=""> ${g.s.gold}`;
      const stoneEl = host.querySelector('[data-k=dstones]');
      if (stoneEl) stoneEl.innerHTML = `<img class="tbh-ico" src="${iconBase}stone.png" width="14" height="14" alt=""> ${g.s.stones}`;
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
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() { cancelAnimationFrame(this.raf); this.host.innerHTML = ''; document.documentElement.classList.remove('tbh-intro-on'); }
}
