/**
 * Pantalla de carga navideña, del 26/11 al 31/12/2026 (hora Argentina). Hay varias escenas que
 * rotan en cada carga: el script inicial de index.html elige cuál (data-xmas-scene en <html>) y
 * deja html.st2-xmas-splash-on.
 *
 * - Escenas en video (roca, bus, subte, office, home, noel): 6 s a pantalla completa, con la marca abajo.
 * - "led": el tren Roca de puntos LED de antes (st2-trenroca.js); ya no está en la rueda, queda
 *   para la vista previa y por si falta un video.
 *
 * En cada carga se ve la escena entera aunque la app ya esté lista. Se puede saltar tocando o
 * con Esc. Si el video no arranca en unos segundos, se comporta como el splash de siempre.
 *
 * Vista previa (también en localhost): ?splash=tren (rueda), ?splash=roca|bus|subte|office|home|noel|led.
 * ?splash=0 la apaga.
 */

import { initSplashDecryptedText } from "./st2-decrypted-text.js";

const VIDEO_VERSION = "20261221b";
const VIDEOS = {
  roca: `/img/navidad/splash/roca.mp4?v=${VIDEO_VERSION}`,
  bus: `/img/navidad/splash/bus.mp4?v=${VIDEO_VERSION}`,
  subte: `/img/navidad/splash/subte.mp4?v=${VIDEO_VERSION}`,
  office: `/img/navidad/splash/office.mp4?v=${VIDEO_VERSION}`,
  home: `/img/navidad/splash/home.mp4?v=${VIDEO_VERSION}`,
  noel: `/img/navidad/splash/noel.mp4?v=${VIDEO_VERSION}`,
};

/** Tren LED: velocidad y segundo en que el tren ya salió de cuadro. */
const LED_SPEED = 1.5;
const LED_END = 9.2;
/** Si el video no empezó en este tiempo, no se lo espera más. */
const VIDEO_START_TIMEOUT_MS = 3500;
/**
 * Tope por si la app nunca termina de cargar (abajo queda el splash de siempre). Mientras tanto
 * la escena queda en su último cuadro con "Cargando…": antes era 12 s y, si el servidor tardaba
 * (p. ej. reiniciando tras publicar), se pasaba al splash naranja viejo. Alcanza para los
 * reintentos de la sesión (3 × 8 s).
 */
const MAX_MS = 30000;

function loadTrenRoca() {
  if (window.TrenRoca) return Promise.resolve(window.TrenRoca);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/js/st2-trenroca.js";
    script.onload = () => resolve(window.TrenRoca);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

/** App lista: sesión validada o formulario de acceso a la vista. */
function appReady() {
  const cls = document.body.classList;
  return cls.contains("st2-access-ok") || cls.contains("show-access-gate");
}

function makeVideo(src, className) {
  const v = document.createElement("video");
  v.className = className;
  v.muted = true;
  v.defaultMuted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.setAttribute("muted", "");
  v.setAttribute("playsinline", "");
  v.setAttribute("aria-hidden", "true");
  v.disablePictureInPicture = true;
  v.src = src;
  return v;
}

export function initXmasSplash() {
  const root = document.documentElement;
  const el = document.getElementById("st2-xmas-splash");
  if (!el) return;
  if (!root.classList.contains("st2-xmas-splash-on")) {
    el.remove();
    return;
  }

  const scene = root.getAttribute("data-xmas-scene") || "led";
  const videoSrc = VIDEOS[scene] || null;
  el.dataset.scene = videoSrc ? scene : "led";
  el.classList.toggle("is-video", !!videoSrc);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const opened = performance.now();
  let animStart = 0;
  let minMs = 0;
  let player = null;
  let video = null;
  let videoDone = false;
  let raf = 0;
  let closed = false;
  let loadFailed = false;

  const finish = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    el.classList.add("is-leaving");
    window.setTimeout(() => {
      cancelAnimationFrame(raf);
      player?.destroy();
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      el.remove();
      root.classList.remove("st2-xmas-splash-on");
    }, 450);
  };

  const onKey = (e) => {
    if (e.key === "Escape") finish();
  };

  const tick = () => {
    if (closed) return;
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    if (player && !reduce) {
      player.renderAt(Math.min(((now - animStart) / 1000) * LED_SPEED, LED_END));
    }
    // Esperar a que termine la escena; si no carga, como el splash de siempre.
    const shownEnough = reduce
      || loadFailed
      || videoDone
      || (player && now - animStart >= minMs);
    if ((appReady() && shownEnough) || now - opened >= MAX_MS) finish();
  };

  // Misma marca y mismo efecto (texto que se descifra) que el splash de siempre.
  initSplashDecryptedText(el);
  el.addEventListener("click", finish);
  document.addEventListener("keydown", onKey);
  window.setTimeout(() => el.classList.add("show-skip"), 1500);

  if (videoSrc) {
    const frameScene = el.querySelector(".st2-xmas-splash__scene");
    video = makeVideo(videoSrc, "st2-xmas-splash__video");
    frameScene.appendChild(video);

    const startTimer = window.setTimeout(() => {
      if (!el.classList.contains("is-playing")) loadFailed = true;
    }, VIDEO_START_TIMEOUT_MS);

    video.addEventListener("playing", () => {
      window.clearTimeout(startTimer);
      el.classList.add("is-playing");
    }, { once: true });
    // Queda en el último cuadro hasta que la app esté lista.
    video.addEventListener("ended", () => { videoDone = true; });
    video.addEventListener("error", () => { loadFailed = true; });

    if (reduce) {
      // Sin movimiento: un cuadro quieto del medio de la escena.
      video.addEventListener("loadeddata", () => {
        video.currentTime = 3;
        el.classList.add("is-playing");
      }, { once: true });
    } else {
      void video.play().catch(() => { loadFailed = true; });
    }
  } else {
    loadTrenRoca()
      .then((TrenRoca) => {
        if (closed) return;
        if (!TrenRoca) {
          loadFailed = true;
          return;
        }
        // freeze: monta sin su propio reloj; acá se maneja el tiempo (más rápido que el original).
        player = TrenRoca.mount(el.querySelector(".st2-xmas-splash__scene"), { freeze: reduce ? 3 : 0, timer: false });
        animStart = performance.now();
        minMs = reduce ? 0 : (LED_END / LED_SPEED) * 1000;
        el.classList.add("is-playing");
      })
      .catch(() => {
        loadFailed = true;
      });
  }

  tick();
}
