/**
 * Modo barra (/?barra=1): ST² muestra solo su barra de arriba, para ir embebida (iframe) encima de
 * otra página del mismo sitio, como el juego Title Hero. El script inicial de index.html marca
 * html.st2-bar-mode y window.__st2BarMode; el CSS crítico esconde todo lo demás.
 *
 * Mensajes a la página de afuera (postMessage, mismo origen):
 * - { type: "st2bar", state: "ready", h } la sesión está bien: ya se puede mostrar la barra (h = alto).
 * - { type: "st2bar", state: "gone" }    sin sesión (o cerró sesión): sacar la barra.
 * - { type: "st2bar", open: true|false } hay un menú/ventana abierto: la barra ocupa la pantalla
 *                                        (fondo transparente) para que no se corte.
 * Navegar a otra parte de ST² (logo, Acerca de, Críptico, avisos…) lleva la página de afuera ahí.
 */

const isBarMode = () => window.__st2BarMode === true && window.parent !== window;

function post(msg) {
  try {
    window.parent.postMessage({ type: "st2bar", ...msg }, window.location.origin);
  } catch {
    /* sin página de afuera */
  }
}

function goTop(url) {
  try {
    window.top.location.href = url;
  } catch {
    window.location.href = url;
  }
}

/** ¿Hay algo abierto que se salga de la barra? (menú del blobatar, avisos, galletita). */
function anyOpen() {
  const menu = document.getElementById("st2-session-menu");
  if (menu && !menu.hidden && !menu.classList.contains("hidden")) return true;
  const inbox = document.querySelector(".st2-notif-inbox");
  if (inbox && !inbox.hidden && !inbox.classList.contains("hidden")) return true;
  if (document.querySelector(".st2-fortune-pop")) return true;
  return false;
}

export function initBarMode() {
  if (!isBarMode()) return;

  // Después de arrancar, cualquier cambio de dirección es el usuario yendo a otra parte de ST².
  let booted = false;
  const wrap = (fn) => function patched(state, title, url) {
    if (booted && url != null) {
      const next = new URL(String(url), window.location.href);
      if (next.pathname !== window.location.pathname || next.search !== window.location.search) {
        goTop(next.pathname + next.search + next.hash);
        return undefined;
      }
    }
    return fn.call(this, state, title, url);
  };
  window.history.pushState = wrap(window.history.pushState);
  window.history.replaceState = wrap(window.history.replaceState);

  // El logo lleva a ST² (la página de afuera).
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("#homeBtn")) {
      e.preventDefault();
      e.stopPropagation();
      goTop("/");
    }
  }, true);

  let lastOpen = null;
  let raf = 0;
  const syncOpen = () => {
    raf = 0;
    const open = anyOpen();
    if (open !== lastOpen) {
      lastOpen = open;
      post({ open });
    }
  };
  new MutationObserver(() => {
    if (!raf) raf = requestAnimationFrame(syncOpen);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden"] });

  // Clic en la parte transparente (con un menú abierto): lo cierra como en ST².
  document.addEventListener("click", (e) => {
    if (lastOpen && !e.target.closest?.(".app-header, .st2-notif-inbox, .st2-fortune-pop")) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
  });

  const onSession = () => {
    if (document.body.classList.contains("st2-access-ok")) {
      const header = document.querySelector(".app-header");
      post({ state: "ready", h: header?.offsetHeight || 70 });
      // Alto real de la barra (cambia en pantallas chicas).
      if (header && !header.dataset.st2BarObserved) {
        header.dataset.st2BarObserved = "1";
        new ResizeObserver(() => post({ h: header.offsetHeight })).observe(header);
      }
      window.setTimeout(() => { booted = true; }, 1500);
    }
  };
  document.addEventListener("st2:session-changed", onSession);
  // La sesión a veces se confirma ANTES de que este script escuche el evento (depende de qué carga primero):
  // entonces la barra nunca avisaba «ready» y en el juego no aparecía. Se revisa al toque y un rato más.
  onSession();
  let tries = 0;
  const poll = window.setInterval(() => {
    tries += 1;
    if (document.body.classList.contains("st2-access-ok")) { onSession(); window.clearInterval(poll); }
    else if (tries > 40) window.clearInterval(poll);
  }, 250);
  document.addEventListener("st2:access-gate-shown", () => post({ state: "gone" }));
}
