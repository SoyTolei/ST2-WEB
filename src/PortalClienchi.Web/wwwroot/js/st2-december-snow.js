/**
 * Nieve de diciembre (1 al 31, hora Argentina): una capa de fondo a pantalla completa
 * (con acumulación abajo) en todas las pestañas, y otra dentro del recuadro del título
 * del menú de Planillas. Las dos van detrás del contenido.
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
 * Decoración del título en pixel art (img/navidad, PNG animados). Se muestran a tamaño nativo
 * o a la mitad exacta para que los píxeles queden nítidos.
 */
const XMAS_ASSET = (file) => `/img/navidad/${file}?v=20261201`;

const IMG = (cls, file, w, h) =>
  `<img class="${cls}" src="${XMAS_ASSET(file)}" alt="" width="${w}" height="${h}" draggable="false">`;

const GIFTS = (first, second) => `
    <button type="button" class="st2-xmas-gifts" aria-label="Abrir el regalo: video de Crónica" aria-expanded="false" title="Abrí el regalo">
      ${first}${second}
    </button>`;

const RED_GIFT = IMG("st2-xmas-deco__gift", "regalo_rojo.png", 44, 40);
const GREEN_GIFT = IMG("st2-xmas-deco__gift", "regalo_verde.png", 36, 28);

/** Assets del festejo de cumpleaños (img/cumple). Mismo criterio: tamaño nativo o la mitad exacta. */
const BDAY_IMG = (cls, file, w, h) =>
  `<img class="${cls}" src="/img/cumple/${file}?v=20261201" alt="" width="${w}" height="${h}" draggable="false">`;
const SALUDO_IMG = (cls, file, w, h) =>
  `<img class="${cls}" src="/img/cumple-saludo/${file}?v=20261201" alt="" width="${w}" height="${h}" draggable="false">`;

/**
 * Luces arriba; muñeco y regalos a la izquierda; regalos y arbolito a la derecha. Los regalos se tocan.
 * El día del cumpleaños (título en modo banner) se cambia por: banderines, confeti, muñeco con
 * gorrito, cartel "¡Feliz cumple!" y la torta rodeada de regalos al medio, y dos ramos de globos a la
 * derecha. Cartel y torta al 75 % (píxel de 3); el resto a la mitad exacta.
 * Los regalos rojo y verde siguen ahí y siguen abriendo el video.
 */
const XMAS_DECO = `
  <div class="st2-xmas-deco__lights" aria-hidden="true"></div>
  <div class="st2-bday-confetti" aria-hidden="true"></div>
  <div class="st2-bday-flags" aria-hidden="true"></div>
  ${IMG("st2-xmas-deco__snowman", "muneco_ventilador.png", 150, 98)}
  ${BDAY_IMG("st2-bday-snowman", "muneco_cumple.png", 144, 116)}
  <div class="st2-bday-center" aria-hidden="true">
    ${BDAY_IMG("st2-bday-sign", "cartel_feliz_cumple.png", 492, 84)}
    <div class="st2-bday-table">
      ${SALUDO_IMG("is-extra", "regalo_turquesa.png", 36, 28)}
      ${SALUDO_IMG("", "regalo_violeta.png", 48, 52)}
      ${BDAY_IMG("", "regalo_cumple_azul.png", 44, 40)}
      ${BDAY_IMG("st2-bday-cake", "torta_cumple.png", 132, 114)}
      ${BDAY_IMG("", "regalo_cumple_amarillo.png", 36, 28)}
      ${SALUDO_IMG("", "regalo_rosa.png", 48, 52)}
      ${SALUDO_IMG("is-extra", "regalo_naranja.png", 32, 28)}
    </div>
  </div>
  <div class="st2-xmas-deco__side is-left">${GIFTS(RED_GIFT, GREEN_GIFT)}</div>
  <div class="st2-xmas-deco__side is-right">${GIFTS(GREEN_GIFT, RED_GIFT)}${IMG("st2-xmas-deco__tree", "arbolito.png", 64, 83)}${SALUDO_IMG("st2-bday-balloons is-second", "globos_corazon_estrella.png", 76, 92)}${BDAY_IMG("st2-bday-balloons", "globos_cumple.png", 100, 140)}</div>`;

const VIDEO_SRC = XMAS_ASSET("pone-cronica.mp4");
/** El video es vertical (540×960). */
const VIDEO_RATIO = 540 / 960;

let xmasZoom = null;

/**
 * Muñeco con ventilador chiquito en el encabezado de cada módulo (todas las plataformas),
 * a la izquierda del título. 86×56 es su grilla de píxeles real (el PNG está a 4×).
 */
/** Del otro lado del título va rotando: regalos, arbolito o nada (a la mitad: siguen nítidos). */
const HEAD_EXTRAS = [
  `<span class="st2-xmas-head-extra">${IMG("", "regalo_rojo.png", 22, 20)}${IMG("", "regalo_verde.png", 18, 14)}</span>`,
  `<span class="st2-xmas-head-extra">${IMG("", "arbolito.png", 40, 52)}</span>`,
  "",
];

function mountModuleSnowmen() {
  const snowman = IMG("st2-xmas-head-snowman", "muneco_ventilador.png", 86, 56);
  let turn = 0;
  for (const bar of document.querySelectorAll(".plan-module-sticky-head > .plan-module-header-bar")) {
    // Blanqueo siempre lleva arbolito; el resto va rotando.
    const extra = bar.closest("#planillas-blanqueo") ? HEAD_EXTRAS[1] : HEAD_EXTRAS[turn++ % HEAD_EXTRAS.length];
    if (bar.querySelector(".st2-xmas-head-snowman")) continue;
    let row = bar.querySelector(":scope > .plan-module-title-row");
    if (!row) {
      // Encabezado sin título (menú de Oportunidad): el muñeco va solo, al centro.
      row = document.createElement("div");
      row.className = "plan-module-title-row is-xmas-solo";
      bar.insertBefore(row, bar.querySelector(":scope > .plan-sistema-badge"));
    }
    row.classList.add("has-xmas-snowman");
    row.insertAdjacentHTML("afterbegin", snowman);
    row.insertAdjacentHTML("beforeend", extra);
  }
  // Generador de PDF (ventana aparte): al lado del botón de cerrar.
  const pdfClose = document.getElementById("pdf-portal-modal-close");
  if (pdfClose && !pdfClose.parentElement.querySelector(".st2-xmas-head-snowman")) {
    pdfClose.insertAdjacentHTML("beforebegin", snowman.replace("st2-xmas-head-snowman", "st2-xmas-head-snowman is-pdf"));
  }
}

/**
 * Al tocar un regalo, el video de Crónica crece desde ahí mismo (sin ventana ni fondo oscuro)
 * y arranca con sonido. Tocarlo lo pausa o lo vuelve a pasar; se achica de nuevo al regalo al
 * tocar afuera, con Esc o al scrollear.
 */
function toggleVideoZoom(anchor) {
  if (xmasZoom) {
    const same = xmasZoom.anchor === anchor;
    xmasZoom.close();
    if (same) return;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.round(Math.min(320, vw - 32, (vh - 72) * VIDEO_RATIO));
  const height = Math.round(width / VIDEO_RATIO) + 26;
  const r = anchor.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const left = Math.round(Math.min(Math.max(16, cx - width / 2), vw - 16 - width));
  const top = Math.round(Math.min(Math.max(16, r.top - 8), vh - 16 - height));

  const pop = document.createElement("div");
  pop.className = "st2-xmas-zoom";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Video de Crónica");
  pop.style.cssText = `left:${left}px;top:${top}px;width:${width}px;` +
    `transform-origin:${Math.round(cx - left)}px ${Math.round(cy - top)}px;` +
    `--st2-zoom-from:${(r.width / width).toFixed(3)}`;
  pop.innerHTML = `
    <video class="st2-xmas-zoom__video" src="${VIDEO_SRC}" playsinline preload="auto"></video>
    <p class="st2-xmas-zoom__hint">Tocá el video para pausarlo</p>`;
  document.body.appendChild(pop);
  const video = pop.querySelector("video");
  // A volumen completo suena muy fuerte.
  video.volume = 0.5;
  const hint = pop.querySelector(".st2-xmas-zoom__hint");
  anchor.classList.add("is-zoomed");
  anchor.setAttribute("aria-expanded", "true");

  // Viene de un clic: el navegador deja arrancar con sonido. Si igual lo frena, arranca mudo.
  video.play().catch(() => {
    video.muted = true;
    hint.textContent = "Tocá el video para activar el sonido";
    void video.play().catch(() => {});
  });
  video.addEventListener("click", () => {
    if (video.muted) {
      video.muted = false;
      hint.textContent = "Tocá el video para pausarlo";
      return;
    }
    if (video.paused || video.ended) void video.play().catch(() => {});
    else video.pause();
  });
  video.addEventListener("play", () => {
    if (!video.muted) hint.textContent = "Tocá el video para pausarlo";
  });
  video.addEventListener("pause", () => {
    hint.textContent = video.ended ? "Tocá el video para verlo de nuevo" : "Tocá el video para seguir";
  });

  const onPointer = (e) => {
    if (!pop.contains(e.target) && !anchor.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  const close = () => {
    if (xmasZoom?.pop !== pop) return;
    xmasZoom = null;
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", close, true);
    window.removeEventListener("resize", close);
    anchor.classList.remove("is-zoomed");
    anchor.setAttribute("aria-expanded", "false");
    video.pause();
    pop.classList.remove("is-open");
    const done = () => {
      video.removeAttribute("src");
      video.load();
      pop.remove();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) done();
    else window.setTimeout(done, 240);
  };
  xmasZoom = { close, anchor, pop };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("keydown", onKey);
  window.addEventListener("scroll", close, true);
  window.addEventListener("resize", close);
  // Dos frames: primero se pinta chico sobre el regalo y después crece.
  requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add("is-open")));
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
  let moduleSnowmen = false;

  const mountTitle = () => {
    const hero = document.querySelector("#planillas-menu .planillas-hero");
    if (!hero || hero.querySelector(".st2-snow--title")) return;
    titleHost = document.createElement("div");
    titleHost.className = "st2-snow st2-snow--title";
    titleHost.setAttribute("aria-hidden", "true");
    hero.prepend(titleHost);
    title = createPixelSnow(titleHost, { ...TITLE, ...currentTheme() });
    // Decoración navideña para todos en diciembre, solo en el título del menú.
    const deco = document.createElement("div");
    deco.className = "st2-xmas-deco";
    deco.innerHTML = XMAS_DECO;
    for (const gifts of deco.querySelectorAll(".st2-xmas-gifts")) {
      gifts.addEventListener("click", () => toggleVideoZoom(gifts));
    }
    hero.appendChild(deco);
    hero.classList.add("has-xmas-deco");
  };

  let lastTab = null;

  const sync = () => {
    // La nieve de fondo va en todas las pestañas (Planillas, THOM, AI Platform, Portal, ADMIN…).
    document.body.classList.add("st2-snow-on");
    // El fondo del body puede cambiar con la pestaña: se vuelve a tomar al cambiar.
    const tab = document.querySelector(".tab-btn.active")?.dataset.tab || "";
    if (!bodyBgMoved || tab !== lastTab) moveBodyBackground(true);
    lastTab = tab;
    if (!bg) bg = createPixelSnow(bgHost, { ...BACKGROUND, ...currentTheme() });
    const hero = document.querySelector("#planillas-menu .planillas-hero");
    // Fuera del menú (módulos u otra pestaña) el video se cierra.
    if (!hero || hero.offsetParent === null) xmasZoom?.close();
    // Título, decoración y muñecos de los módulos: solo en Planillas.
    if (!isPlanillasTab()) return;
    if (!title) mountTitle();
    if (!moduleSnowmen) {
      mountModuleSnowmen();
      moduleSnowmen = true;
    }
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
}
