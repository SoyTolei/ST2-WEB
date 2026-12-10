// Punto de entrada para embeber el juego.
//   import { mount } from './src/index.js';
//   const hero = mount(document.getElementById('tbh'), { dock: 'bottom', sprites: {...} });
import { Game, newState } from './engine.js';
import { W, H, stageZone, ACTS, ASSET_V } from './data.js';
import { loadImage, installImgRetry } from './loader.js';
import { Renderer, Sprites } from './render.js';
import { UI } from './ui.js';
import { defaultSprites } from './sprites.js';
import { tbhDialog } from './dialog.js';

export function mount(container, opts = {}) {
  const {
    saveKey = 'taskbar-hero-save',
    dock = 'bottom',          // 'bottom' = fijo abajo de la página tipo barra de tareas | 'inline' = dentro del contenedor
    assets = 'assets/',       // carpeta con sprites, íconos y fuente (con barra final)
    storage = window.localStorage,
    offline = true,           // false = el juego avanza mientras esté abierto en alguna pestaña (aunque no se vea) y nada con el juego cerrado
  } = opts;
  const sprites = opts.sprites ?? defaultSprites(assets);   // por defecto carga todo el arte incluido

  container.classList.add('tbh-root', dock === 'bottom' ? 'tbh-dock' : 'tbh-inline');

  const load = () => {
    try { const raw = storage.getItem(saveKey); return raw ? Game.fromJSON(raw) : null; } catch { return null; }
  };
  let game = load() || new Game(newState());
  game.s.settings.fx = 'high';
  let ui, renderer;
  const sprs = new Sprites(sprites);
  installImgRetry(document);   // íconos y retratos de los paneles: reintento si el servidor corta

  const setup = () => {
    ui = new UI(container, game, {
      iconBase: assets + 'ui/icons/',
      portraitBase: assets + 'portraits/',
      assets,
      sprites: sprs,
      thumb: (key) => sprs.thumb(key),
      onReset: () => { storage.removeItem(saveKey); restart(new Game(newState())); },
      onExport: () => { const ta = container.querySelector('.tbh-save'); if (ta) { ta.value = btoa(unescape(encodeURIComponent(game.serialize()))); ta.select(); } },
      onImport: (txt) => {
        try { const g = Game.fromJSON(decodeURIComponent(escape(atob(txt.trim())))); if (g) restart(g); } catch { tbhDialog({ text: 'Guardado inválido.' }); }
      },
    });
    sprs.onLoad = () => { if (ui) ui.dirty = true; };   // al cargar un sprite se redibujan los retratos
    renderer = new Renderer(ui.canvas, game, sprs);
    // Sin progreso offline: el tiempo con el juego cerrado no cuenta.
    const off = offline ? game.applyOffline() : null;
    if (!offline) game.s.lastSeen = Date.now();
    if (off) ui.showOffline(off);
  };

  const restart = (g) => {
    game = g;
    container.innerHTML = '';
    setup();
    save();
  };

  const save = () => { try { storage.setItem(saveKey, game.serialize()); } catch { /* sin espacio */ } };

  setup();

  // Escala entera (x1, x2, x3...): los píxeles quedan todos del mismo tamaño en cualquier pantalla.
  // También por alto: la franja de pelea no pasa del ~42 % de la ventana, así queda lugar para los
  // paneles (en notebooks de 13" se salían por arriba). Después se calcula cuánto alto les queda
  // a los paneles (--tbh-panel-max) para que nunca pasen el borde de arriba.
  const fit = () => {
    const avail = container.parentElement ? container.parentElement.clientWidth || window.innerWidth : window.innerWidth;
    const root = document.documentElement;
    const barH = root.classList.contains('st2bar-on') ? parseFloat(getComputedStyle(root).getPropertyValue('--st2bar-h')) || 0 : 0;
    const vh = window.innerHeight - barH;
    // Celular (pantalla angosta o baja y táctil): el juego ocupa todo el ancho de la pantalla.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    const mobile = window.innerWidth < 700 || (touch && window.innerHeight < 500);
    root.classList.toggle('tbh-mobile', mobile);
    root.classList.toggle('tbh-short', mobile && window.innerHeight < 500);
    let scale;
    if (mobile) {
      // escala libre (con pantallas de densidad 2-3 los píxeles desparejos no se notan)
      const byW = Math.floor(((Math.min(avail, window.innerWidth) - 8) / W) * 100) / 100;
      const byH = Math.floor(((vh * (window.innerHeight < 500 ? 0.24 : 0.3)) / H) * 100) / 100;
      scale = Math.max(1, Math.min(byW, byH, opts.maxScale || 5));
    } else {
      const byWidth = Math.floor(Math.min(avail, window.innerWidth) / W);
      const byHeight = Math.max(2, Math.floor((vh * 0.42 - 59) / H));
      scale = Math.max(1, Math.min(opts.maxScale || 5, byWidth, byHeight));
    }
    container.style.setProperty('--tbh-w', W * scale + 'px');
    requestAnimationFrame(() => {
      const stageH = [...container.children]
        .filter((c) => !c.classList.contains('tbh-panel') && !c.hidden)
        .reduce((sum, c) => sum + c.offsetHeight, 0);
      container.style.setProperty('--tbh-panel-max', Math.max(160, Math.floor(vh - stageH - 28)) + 'px');
    });
  };
  fit();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
  ro?.observe(document.documentElement);
  window.addEventListener('resize', fit);

  // Bucle con paso fijo; se pausa el render cuando la pestaña está oculta pero la simulación sigue por tiempo real.
  let last = performance.now(), acc = 0, saveT = 0, raf = 0;
  const STEP = 1 / 60;
  let sceneKey = '';

  // Sin progreso offline (offline: false): con la pestaña abierta el juego sigue aunque no se vea.
  // El navegador deja de dibujar las pestañas ocultas, así que un reloj aparte simula el tiempo real
  // en segundo plano (a una pestaña oculta le da un turno cada 1 s, o cada 1 min si lleva un rato).
  // Un hueco más largo que BG_MAX_GAP (compu suspendida, pestaña congelada) no cuenta.
  const BG_MAX_GAP = 75;
  let simLast = performance.now();
  const simulate = (now) => {
    let gap = (now - simLast) / 1000;
    simLast = now;
    if (!(gap > 0)) return;
    acc += Math.min(gap, BG_MAX_GAP);
    while (acc >= STEP) { game.update(STEP); acc -= STEP; }
    game.s.lastSeen = Date.now();
  };
  if (!offline) {
    setInterval(() => {
      if (!document.hidden) return;   // a la vista lo maneja el bucle de dibujo
      simulate(performance.now());
      saveT += 1;
      if (saveT > 5) { saveT = 0; save(); }
    }, 1000);
  }

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!offline) {
      simulate(now);
      if (dt > 1) dt = STEP;   // volvió a la vista: el tiempo ya se simuló en segundo plano
    } else {
      if (dt > 1) { // la pestaña estuvo en segundo plano: lo trata como tiempo offline
        const off = game.applyOffline(Date.now());
        if (off) ui.showOffline(off);
        dt = STEP;
      }
      acc += dt;
      while (acc >= STEP) { game.update(STEP); acc -= STEP; }
    }
    renderer.draw(dt);
    ui.tick();
    const loc = game.cur();
    const actN = ACTS[loc.a || 0]?.art ?? (loc.a || 0);   // dibujos del acto (el Vacío conserva los suyos)
    const zone = stageZone(loc.s);
    const key = actN + '-' + zone;
    if (sceneKey !== key) {
      sceneKey = key;
      const root = document.documentElement;
      const still = new URL(`assets/ui/scene/${actN}-${zone}/1.png?v=${ASSET_V}`, document.baseURI).href;
      // se pide con la cola de carga (reintenta si el servidor corta con 429) y se pone de fondo cuando llega
      const probe = loadImage(still, new Image(), { first: true });
      probe.addEventListener('load', () => { if (sceneKey === key) root.style.backgroundImage = `url("${probe.src}")`; });
    }
    saveT += dt;
    if (saveT > 5) { saveT = 0; save(); }
  };
  raf = requestAnimationFrame(frame);

  const onHide = () => { save(); };
  window.addEventListener('beforeunload', onHide);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  return {
    get game() { return game; },
    get renderer() { return renderer; },   // para depurar en consola
    save,
    destroy() { cancelAnimationFrame(raf); window.removeEventListener('beforeunload', onHide); window.removeEventListener('resize', fit); ro?.disconnect(); container.innerHTML = ''; },
  };
}
