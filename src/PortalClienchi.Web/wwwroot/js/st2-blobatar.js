import { _parts } from "./vendor/blobatar-internal.js";
import { gaze } from "./vendor/blobatar-gaze.js";
import {
  happy,
  surprised,
  sleepy,
  thinking,
  smug,
  unsure,
  scared,
  shy,
  wink,
  mad,
  love,
} from "./vendor/blobatar-expression.js";
import { isBirthdayGreetingForEmail } from "./planillas-easter-eggs.js";
import { isSnowSeason } from "./st2-december-snow.js";

/**
 * Gorro de Papá Noel sobre el blobatar (dibujo y medidas de xmas.ts). Para sacarlo después de
 * las fiestas sin borrar nada: XMAS_MODE = false. Además solo aparece en diciembre.
 * Va dentro del grupo que respira y se balancea, así acompaña la animación y la mirada.
 */
const XMAS_MODE = true;
const XMAS_HAT = {
  /** Ancho del gorro respecto al ancho del cuerpo. */
  hatScale: 0.7,
  /** Inclinación en grados (negativo = hacia la izquierda). */
  tilt: -12,
  /** Corrimiento horizontal, en fracción del ancho del cuerpo. */
  offsetX: 0.08,
  /** Cuánto se hunde la base en la cabeza, en fracción del ancho del cuerpo. */
  sink: 0.14,
};
/** Gorro en coordenadas locales: base centrada en (0,0), ~112 de ancho y ~87 de alto. */
const HAT_SVG =
  '<path d="M-50 0C-46-30-10-62 24-70C34-50 46-20 50 0Z" fill="#d62828"/>'
  + '<path d="M24-70C34-50 46-20 50 0L28 0C32-22 30-48 24-70Z" fill="#a61c1c" opacity=".55"/>'
  + '<rect x="-56" y="-9" width="112" height="19" rx="9.5" fill="#fff"/>'
  + '<circle cx="25" cy="-73" r="11" fill="#fff"/>';
const HAT_W = 112;
const HAT_H = 87;

/** Le pone el gorro a un blobatar ya montado en el DOM (hace falta para medir el cuerpo). */
export function addXmasHat(svg, tries = 20) {
  if (!XMAS_MODE || !isSnowSeason() || !svg.isConnected) return;
  const bob = svg.querySelector(".mo-bob");
  const body = bob?.firstElementChild;
  if (!bob || !body || bob.querySelector(":scope > .st2-xmas-hat")) return;
  let box;
  try {
    box = body.getBBox();
  } catch {
    return;
  }
  if (!box.width) {
    // Todavía sin pintar (contenedor oculto): se reintenta en los próximos cuadros.
    if (tries > 0) requestAnimationFrame(() => addXmasHat(svg, tries - 1));
    return;
  }
  const { hatScale, tilt, offsetX, sink } = XMAS_HAT;
  const baseY = box.y + box.width * sink;
  const baseX = box.x + box.width / 2 + box.width * offsetX;
  // Que la punta nunca se salga del viewBox 0..100.
  const scale = Math.min((box.width * hatScale) / HAT_W, (baseY - 2) / HAT_H);
  const hat = document.createElementNS("http://www.w3.org/2000/svg", "g");
  hat.setAttribute("class", "st2-xmas-hat");
  hat.setAttribute(
    "transform",
    `translate(${baseX.toFixed(2)} ${baseY.toFixed(2)}) rotate(${tilt}) scale(${scale.toFixed(4)})`,
  );
  hat.innerHTML = HAT_SVG;
  bob.appendChild(hat);
}

function requestGreetBubbleSync() {
  document.dispatchEvent(new CustomEvent("st2:greet-bubble-sync"));
}

const EXPR = {
  happy,
  surprised,
  sleepy,
  thinking,
  smug,
  unsure,
  scared,
  shy,
  wink,
  mad,
  love,
};

const POSE_VAR_KEYS = [
  "--mo-esx",
  "--mo-esy",
  "--mo-tilt",
  "--mo-edy",
  "--mo-edx",
  "--mo-esx2",
  "--mo-esy2",
  "--mo-tilt2",
  "--mo-edy2",
  "--mo-lock",
  "--mo-shake",
  "--mo-rock",
  "--mo-bdy",
];

const FLASH_MS = 3200;
const HOUR_TICK_MS = 60_000;

let gazeHandle = null;
let lastSeed = "";
let currentEmail = "";
let listenersBound = false;
let hourTimer = null;
let flashTimer = null;
let flashName = null;
/** Contexto de app: planillas view, tab portal/admin, pdf modal… */
let appContext = "menu";
let lastExprName = "";
let pdfPortalOpen = false;
let birthdayFlashedFor = "";

/** Semilla estable: nombre + apellido (sin puntos del mail). */
export function blobatarSeedFromEmail(email, displayName = "") {
  const fromDisplay = String(displayName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (fromDisplay) return fromDisplay;

  const local = String(email || "").split("@")[0].trim().toLowerCase();
  // leonel.gallo → "leonel gallo"
  return local.replace(/[._\-]+/g, " ").replace(/\s+/g, " ").trim() || "st2";
}

/**
 * Monta el blobatar animado (idle + gaze). Mood: evento > módulo/tab > hora ART.
 * @param {string} email
 * @param {string} [displayName]
 */
export function mountSessionBlobatar(email, displayName = "") {
  ensureListeners();
  const host = document.getElementById("st2-session-avatar-host");
  if (!host) return;

  if (!email) {
    stopHourTicker();
    clearFlash();
    teardownGaze();
    host.classList.remove("st2-blobatar-zzz");
    host.replaceChildren();
    host.setAttribute("hidden", "");
    lastSeed = "";
    currentEmail = "";
    lastExprName = "";
    birthdayFlashedFor = "";
    requestGreetBubbleSync();
    return;
  }

  currentEmail = email;
  const seed = blobatarSeedFromEmail(email, displayName);
  const needsMount = seed !== lastSeed || !host.querySelector("svg.st2-session-blobatar");
  lastSeed = seed;

  if (needsMount) {
    teardownGaze();
    const exprName = resolveMoodName();
    const expression = EXPR[exprName] || surprised;
    let parts;
    try {
      parts = _parts(seed, {
        animate: "always",
        background: false,
        size: 96,
        expression,
      });
    } catch {
      host.replaceChildren();
      host.setAttribute("hidden", "");
      return;
    }

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("width", "56");
    svg.setAttribute("height", "56");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("st2-session-blobatar");
    applyPartsToSvg(svg, parts);
    svg.style.setProperty("--mo-track-travel", "4.8px");

    const root = document.createElementNS("http://www.w3.org/2000/svg", "g");
    if (parts.cls) root.setAttribute("class", parts.cls);
    root.innerHTML = parts.inner || "";
    svg.appendChild(root);

    host.replaceChildren(svg);
    host.removeAttribute("hidden");
    addXmasHat(svg);
    lastExprName = exprName;

    requestAnimationFrame(() => {
      if (!svg.isConnected) return;
      try {
        gazeHandle = gaze(svg, { target: "pointer" });
      } catch {
        gazeHandle = null;
      }
    });
  } else {
    applyMood();
  }

  startHourTicker();
  requestGreetBubbleSync();

  if (isBirthdayGreetingForEmail(email) && birthdayFlashedFor !== email) {
    birthdayFlashedFor = email;
    flashBlobatarExpression("love", 4500);
  }
}

/** Flash corto (OK, error, update…). */
export function flashBlobatarExpression(name, ms = FLASH_MS) {
  if (!EXPR[name]) return;
  flashName = name;
  if (flashTimer) window.clearTimeout(flashTimer);
  applyMood();
  flashTimer = window.setTimeout(() => {
    flashName = null;
    flashTimer = null;
    applyMood();
  }, Math.max(800, Number(ms) || FLASH_MS));
}

export function setBlobatarAppContext(context) {
  appContext = String(context || "menu");
  applyMood();
}

function ensureListeners() {
  if (listenersBound) return;
  listenersBound = true;

  document.addEventListener("st2:planillas-view-changed", (e) => {
    if (pdfPortalOpen) return;
    const tab = activeTabId();
    if (tab && tab !== "planillas") return;
    appContext = mapPlanillasView(e?.detail?.view);
    applyMood();
  });

  document.addEventListener("st2:tab-changed", (e) => {
    const tab = e?.detail?.tab || activeTabId();
    syncContextFromTab(tab);
  });

  document.addEventListener("st2:pdf-portal-open", () => {
    pdfPortalOpen = true;
    appContext = "pdfPortal";
    applyMood();
  });

  document.addEventListener("st2:pdf-portal-close", () => {
    pdfPortalOpen = false;
    syncContextFromTab(activeTabId());
  });

  document.addEventListener("st2:update-ui-changed", (e) => {
    if (e?.detail?.mode === "banner") flashBlobatarExpression("surprised", 4000);
  });

  document.addEventListener("st2:blobatar-flash", (e) => {
    const name = e?.detail?.expression;
    const ms = e?.detail?.ms;
    if (name) flashBlobatarExpression(name, ms);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) applyMood();
  });

  syncContextFromTab(activeTabId());
}

function syncContextFromTab(tab) {
  if (pdfPortalOpen) {
    appContext = "pdfPortal";
    applyMood();
    return;
  }
  if (tab === "portal") appContext = "portal";
  else if (tab === "admin") appContext = "admin";
  else if (tab === "planillas") {
    const view = document.querySelector(".planillas-view:not(.hidden)")?.id || "";
    appContext = mapPlanillasDomId(view) || "menu";
  } else {
    appContext = "menu";
  }
  applyMood();
}

function mapPlanillasView(view) {
  const v = String(view || "");
  if (v === "blanqueo") return "blanqueo";
  if (v === "borradoBases") return "borradoBases";
  if (v === "transferencia") return "transferencia";
  if (v === "referral") return "referral";
  if (v.startsWith("oportunidad")) return "oportunidad";
  if (v === "pdfPortal") return "pdfPortal";
  if (v === "chileEmbed") return "chileEmbed";
  return "menu";
}

function mapPlanillasDomId(id) {
  if (id === "planillas-blanqueo") return "blanqueo";
  if (id === "planillas-borrado-bases") return "borradoBases";
  if (id === "planillas-transferencia") return "transferencia";
  if (id === "planillas-referral") return "referral";
  if (id?.startsWith("planillas-oportunidad")) return "oportunidad";
  if (id === "planillas-chile-embed") return "chileEmbed";
  return "menu";
}

function activeTabId() {
  return document.querySelector(".tab-btn.active")?.dataset?.tab || "planillas";
}

function resolveMoodName() {
  if (flashName && EXPR[flashName]) return flashName;

  const byCtx = expressionForContext(appContext);
  if (byCtx) return byCtx;

  return expressionForHourArt();
}

/**
 * Franjas ART (America/Argentina/Buenos_Aires):
 * 05:00–09:00 happy · 09:00–10:30 happy · 10:30–13:00 surprised
 * 13:00–14:30 sleepy (siesta) · 14:30–16:30 thinking · 16:30–19:00 smug
 * 19:00–05:00 sleepy (+ zzz / buenas noches)
 */
function expressionForHourArt() {
  const mins = argentinaMinutesNow();
  // Noche: 19:00 → 04:59
  if (mins >= 19 * 60 || mins < 5 * 60) return "sleepy";
  if (mins >= 5 * 60 && mins < 10 * 60 + 30) return "happy";
  if (mins >= 10 * 60 + 30 && mins < 13 * 60) return "surprised";
  if (mins >= 13 * 60 && mins < 14 * 60 + 30) return "sleepy";
  if (mins >= 14 * 60 + 30 && mins < 16 * 60 + 30) return "thinking";
  // 16:30–18:59
  return "smug";
}

function isNightArtHours() {
  const mins = argentinaMinutesNow();
  return mins >= 19 * 60 || mins < 5 * 60;
}

function expressionForContext(ctx) {
  switch (ctx) {
    case "blanqueo":
      return "unsure";
    case "borradoBases":
      return "scared";
    case "transferencia":
    case "referral":
      return "thinking";
    case "oportunidad":
      return "happy";
    case "pdfPortal":
      return "shy";
    case "portal":
      return "wink";
    case "admin":
      return "smug";
    default:
      return null;
  }
}

function argentinaMinutesNow() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Argentina/Buenos_Aires",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
    // en-GB a veces da "24" a medianoche
    const h = hour === 24 ? 0 : hour;
    return h * 60 + minute;
  } catch {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  }
}

function syncLateZzz(host) {
  if (!host) return;
  host.classList.toggle("st2-blobatar-zzz", isNightArtHours());
}

function applyMood() {
  if (!currentEmail || !lastSeed) return;
  const host = document.getElementById("st2-session-avatar-host");
  const svg = host?.querySelector("svg.st2-session-blobatar");
  const root = svg?.querySelector(":scope > g");
  if (!svg || !root) return;

  syncLateZzz(host);

  const exprName = resolveMoodName();
  if (exprName === lastExprName) return;

  const expression = EXPR[exprName] || surprised;
  let parts;
  try {
    parts = _parts(lastSeed, {
      animate: "always",
      background: false,
      size: 80,
      expression,
    });
  } catch {
    return;
  }

  applyPartsToSvg(svg, parts);
  if (parts.cls) root.setAttribute("class", parts.cls);
  svg.style.setProperty("--mo-track-travel", "4.2px");
  lastExprName = exprName;
}

function applyPartsToSvg(svg, parts) {
  for (const key of POSE_VAR_KEYS) svg.style.removeProperty(key);
  if (parts?.vars) {
    for (const [key, value] of Object.entries(parts.vars)) {
      svg.style.setProperty(key, value);
    }
  }
}

function startHourTicker() {
  stopHourTicker();
  hourTimer = window.setInterval(() => {
    applyMood();
    requestGreetBubbleSync();
  }, HOUR_TICK_MS);
}

function stopHourTicker() {
  if (hourTimer) {
    window.clearInterval(hourTimer);
    hourTimer = null;
  }
}

function clearFlash() {
  if (flashTimer) window.clearTimeout(flashTimer);
  flashTimer = null;
  flashName = null;
}

function teardownGaze() {
  try {
    gazeHandle?.stop?.();
  } catch {
    /* ignore */
  }
  gazeHandle = null;
}
