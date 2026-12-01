/**
 * Nieve de diciembre (1 al 31, hora Argentina) en Planillas: una capa de fondo a
 * pantalla completa (con acumulación abajo) en el menú y en todos los módulos, y otra
 * dentro del recuadro del título del menú. Las dos van detrás del contenido.
 *
 * Vista previa fuera de temporada: agregar ?nieve=1 a la URL (queda guardado en esta
 * pestaña). ?nieve=0 la apaga.
 */

const PREVIEW_KEY = "st2-nieve-preview";
const CHECK_MS = 800;

/** Colores: azul hielo (no blanco) para que se lea en los dos temas. */
const THEME = {
  dark: { color: "#bfe3ff", lightMode: false },
  light: { color: "#3b82c4", lightMode: true },
};

const BACKGROUND = {
  variant: "snowflake",
  density: 0.45,
  flakeSize: 0.75,
  accumulate: true,
  pixelSize: 3,
  speed: 1,
  wind: 0.25,
  sway: 0.5,
  depth: 0.6,
  glow: 0.8,
  twinkle: 0.35,
  // Sin interacción con el mouse: la nieve no se aparta al pasar el puntero.
  mouseInteraction: false,
  intro: true,
};

/** Título: copos más chicos (flakeSize y pixelSize menores) y bastante densidad. */
const TITLE = {
  ...BACKGROUND,
  density: 0.75,
  flakeSize: 0.35,
  pixelSize: 2,
  glow: 0.6,
  opacity: 0.9,
};

function argentinaMonthDay() {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
        month: "numeric",
        day: "numeric",
      })
        .formatToParts(new Date())
        .map((p) => [p.type, p.value]),
    );
    return { month: Number(parts.month), day: Number(parts.day) };
  } catch {
    const d = new Date();
    return { month: d.getMonth() + 1, day: d.getDate() };
  }
}

function previewFlag() {
  try {
    const param = new URLSearchParams(window.location.search).get("nieve");
    if (param === "1") sessionStorage.setItem(PREVIEW_KEY, "1");
    if (param === "0") sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === "1";
  } catch {
    return false;
  }
}

/** Temporada: todo diciembre (1 al 31) en Argentina, o vista previa. */
export function isSnowSeason() {
  return argentinaMonthDay().month === 12 || previewFlag();
}

function currentTheme() {
  return document.documentElement.classList.contains("st2-theme-dark") ? THEME.dark : THEME.light;
}

/** Pestaña Planillas activa: menú o cualquier módulo (transferencia, referral, PDF…). */
function isPlanillasTab() {
  const tab = document.querySelector('.tab-btn[data-tab="planillas"]');
  if (!tab?.classList.contains("active")) return false;
  const panel = document.getElementById("panel-planillas");
  return !panel || panel.classList.contains("active");
}

const BG_PROPS = [
  "backgroundColor",
  "backgroundImage",
  "backgroundSize",
  "backgroundPosition",
  "backgroundRepeat",
  "backgroundAttachment",
];
let bodyBgMoved = false;

/**
 * El body tiene fondo propio y se pinta encima de cualquier capa con z-index negativo.
 * Mientras nieva, ese mismo fondo lo pinta <html> (debajo de todo) y el body queda
 * transparente: se ve igual y la nieve aparece entre el fondo y el contenido.
 */
function moveBodyBackground(on) {
  const html = document.documentElement;
  const body = document.body;
  if (bodyBgMoved) {
    for (const prop of BG_PROPS) {
      html.style[prop] = "";
      body.style[prop] = "";
    }
    bodyBgMoved = false;
  }
  if (!on) return;
  const cs = getComputedStyle(body);
  for (const prop of BG_PROPS) html.style[prop] = cs[prop];
  body.style.backgroundColor = "transparent";
  body.style.backgroundImage = "none";
  bodyBgMoved = true;
}

/**
 * Dos bolas, scripts clásicos que se bajan recién al tocar el ícono:
 * - la ASCII del Obelisco (window.SnowGlobe), la de siempre;
 * - la que se derrite (window.SnowGlobeMelt), cuando en Buenos Aires hace más de 30 °C.
 * Las dos tienen la misma API: mount(el, { bg }) → { shake, destroy }.
 */
const GLOBES = {
  snow: { src: "/js/st2-snowglobe.js", global: "SnowGlobe", ratio: 0.876, label: "Bola de nieve con el Obelisco" },
  melt: {
    src: "/js/st2-snowglobe-melt.js",
    global: "SnowGlobeMelt",
    ratio: 176 / 200,
    label: "Bola de nieve derritiéndose por el calor de Buenos Aires",
  },
};

function loadGlobe(kind) {
  const { src, global } = GLOBES[kind];
  if (window[global]) return Promise.resolve(window[global]);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve(window[global]);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

const HEAT_PREVIEW_KEY = "st2-calor-preview";
const HEAT_TTL_MS = 10 * 60 * 1000;
let heat = { hot: false, at: 0 };

/**
 * ¿Hace más de 30 °C en Buenos Aires? Lo responde el servidor (cachea la temperatura).
 * Sin dato o con error: bola de siempre. Vista previa: ?calor=1 / ?calor=0 (?calor=auto vuelve al real).
 */
async function isHotInBuenosAires() {
  try {
    const preview = sessionStorage.getItem(HEAT_PREVIEW_KEY);
    if (preview === "1" || preview === "0") return preview === "1";
  } catch {
    /* sin storage: dato real */
  }
  if (Date.now() - heat.at < HEAT_TTL_MS) return heat.hot;
  try {
    const res = await fetch("/api/clima/buenos-aires", { credentials: "same-origin" });
    const data = res.ok ? await res.json() : null;
    heat = { hot: data?.hot === true, at: Date.now() };
  } catch {
    heat = { hot: false, at: Date.now() };
  }
  return heat.hot;
}

/**
 * Decoración del título en pixel art (img/navidad, PNG animados). Se muestran a tamaño nativo
 * o a la mitad exacta para que los píxeles queden nítidos.
 */
const XMAS_IMG = (name) => `/img/navidad/${name}.png?v=20261201`;

const SNOWMAN_IMG = `<img src="${XMAS_IMG("muneco_ventilador")}" alt="" width="172" height="112" draggable="false">`;

const GIFT = (name, w, h) => `<img class="st2-xmas-deco__gift" src="${XMAS_IMG(name)}" alt="" width="${w}" height="${h}" draggable="false">`;

/** Luces arriba de todo; regalos a los dos lados; arbolito a la derecha (el muñeco va aparte: es el botón). */
const XMAS_DECO = `
  <div class="st2-xmas-deco__lights"></div>
  <div class="st2-xmas-deco__side is-left">${GIFT("regalo_rojo", 44, 40)}${GIFT("regalo_verde", 36, 28)}</div>
  <div class="st2-xmas-deco__side is-right">${GIFT("regalo_verde", 36, 28)}${GIFT("regalo_rojo", 44, 40)}<img class="st2-xmas-deco__tree" src="${XMAS_IMG("arbolito")}" alt="" width="80" height="104" draggable="false"></div>`;

let globeZoom = null;

/**
 * La bola ASCII se ve bien a partir de ~450 px: al tocar el ícono crece desde ahí mismo
 * (sin ventana ni fondo oscuro), se agita al tocarla y vuelve al ícono al tocar afuera,
 * con Esc o al scrollear. Se libera al cerrarse.
 */
async function toggleSnowGlobeZoom(icon) {
  if (globeZoom) {
    globeZoom.close();
    return;
  }
  const kind = (await isHotInBuenosAires()) ? "melt" : "snow";
  let Globe;
  try {
    Globe = await loadGlobe(kind);
  } catch {
    return;
  }
  if (!Globe || globeZoom) return;
  const { ratio, label } = GLOBES[kind];

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.round(Math.min(480, vw - 32, (vh - 72) * ratio));
  const height = Math.round(width / ratio) + 26;
  const r = icon.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const left = Math.round(Math.min(Math.max(16, cx - width / 2), vw - 16 - width));
  const top = Math.round(Math.min(Math.max(16, r.top - 8), vh - 16 - height));

  const pop = document.createElement("div");
  pop.className = "st2-snowglobe-zoom";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", label);
  pop.style.cssText = `left:${left}px;top:${top}px;width:${width}px;` +
    `transform-origin:${Math.round(cx - left)}px ${Math.round(cy - top)}px;` +
    `--st2-zoom-from:${(r.width / width).toFixed(3)}`;
  pop.innerHTML = `
    <div class="st2-snowglobe-zoom__globe"></div>
    <p class="st2-snowglobe-zoom__hint">Tocá para agitar</p>`;
  document.body.appendChild(pop);
  const globe = Globe.mount(pop.querySelector(".st2-snowglobe-zoom__globe"), { bg: "#02030a" });
  icon.classList.add("is-zoomed");
  icon.setAttribute("aria-expanded", "true");

  const onPointer = (e) => {
    if (!pop.contains(e.target) && !icon.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  const close = () => {
    if (!globeZoom) return;
    globeZoom = null;
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", close, true);
    window.removeEventListener("resize", close);
    icon.classList.remove("is-zoomed");
    icon.setAttribute("aria-expanded", "false");
    pop.classList.remove("is-open");
    const done = () => {
      globe?.destroy();
      pop.remove();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) done();
    else window.setTimeout(done, 240);
  };
  globeZoom = { close };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("keydown", onKey);
  window.addEventListener("scroll", close, true);
  window.addEventListener("resize", close);
  // Dos frames: primero se pinta chico sobre el ícono y después crece.
  requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add("is-open")));
}

/** El muñeco va solo en el menú, a la izquierda del título. En los módulos no va (se saca y se cierra el zoom). */
function placeSnowGlobe(host) {
  const hero = document.querySelector("#planillas-menu .planillas-hero");
  if (!hero || hero.offsetParent === null) {
    globeZoom?.close();
    host.remove();
    return;
  }
  if (host.parentElement !== hero) hero.appendChild(host);
}

let started = false;

export async function initDecemberSnow() {
  if (started || !isSnowSeason()) return;
  started = true;

  // El código WebGL solo se descarga en temporada.
  const { createPixelSnow } = await import("./st2-pixel-snow.js");

  const bgHost = document.createElement("div");
  bgHost.className = "st2-snow st2-snow--bg";
  bgHost.setAttribute("aria-hidden", "true");
  document.body.appendChild(bgHost);

  let titleHost = null;
  let bg = null;
  let title = null;

  // Bola de nieve: para todos en diciembre, a la izquierda del título del menú. Ícono → zoom en el lugar.
  const globeHost = document.createElement("button");
  globeHost.type = "button";
  globeHost.className = "st2-snowglobe st2-snowman";
  globeHost.title = "Tocá al muñeco para ver la bola de nieve";
  globeHost.setAttribute("aria-label", "Abrir la bola de nieve del Obelisco");
  globeHost.setAttribute("aria-expanded", "false");
  globeHost.innerHTML = SNOWMAN_IMG;
  globeHost.addEventListener("click", () => void toggleSnowGlobeZoom(globeHost));

  const mountTitle = () => {
    const hero = document.querySelector("#planillas-menu .planillas-hero");
    if (!hero || hero.querySelector(".st2-snow--title")) return;
    titleHost = document.createElement("div");
    titleHost.className = "st2-snow st2-snow--title";
    titleHost.setAttribute("aria-hidden", "true");
    hero.prepend(titleHost);
    title = createPixelSnow(titleHost, { ...TITLE, ...currentTheme() });
    const deco = document.createElement("div");
    deco.className = "st2-xmas-deco";
    deco.setAttribute("aria-hidden", "true");
    deco.innerHTML = XMAS_DECO;
    hero.appendChild(deco);
    hero.classList.add("has-xmas-deco");
  };

  const sync = () => {
    const show = isPlanillasTab();
    document.body.classList.toggle("st2-snow-on", show);
    if (show !== bodyBgMoved) moveBodyBackground(show);
    if (!show) return;
    if (!bg) bg = createPixelSnow(bgHost, { ...BACKGROUND, ...currentTheme() });
    if (!title) mountTitle();
    placeSnowGlobe(globeHost);
  };

  // Tema claro/oscuro: cambiar color sin recrear.
  new MutationObserver(() => {
    // El fondo del body cambia con el tema: volver a tomarlo.
    if (bodyBgMoved) moveBodyBackground(true);
    const theme = currentTheme();
    bg?.set(theme);
    title?.set(theme);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  document.addEventListener("st2:planillas-home", sync);
  document.addEventListener("st2:planillas-view-changed", () => requestAnimationFrame(sync));
  window.setInterval(sync, CHECK_MS);
  sync();

  // Se pregunta el clima de entrada: al tocar el muñeco ya se sabe qué bola mostrar.
  void isHotInBuenosAires();
}
