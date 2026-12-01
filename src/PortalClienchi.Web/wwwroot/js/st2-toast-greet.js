import { getPlanUserEmail, getPlanUserDisplayName } from "./plan-user.js";
import { getViewAsProfile, canSeePlanillasChile } from "./module-access.js";
import { isBirthdayGreetingForEmail } from "./planillas-easter-eggs.js";

export const TOAST_FOOD_MARK = "{{toast-food}}";
const TOAST_FOOD_KEY = "st2-toast-food-pizza-used";
const TOAST_FOOD_EMOJIS = [
  "🍕",
  "🍔", "🍟", "🌮", "🍣", "🍩", "🍦", "🥐", "🍜", "🥗", "🍪", "🍉",
  "🌭", "🍝", "🧁", "🍓", "🥑", "🧀",
];

export function firstNameFromEmail(email) {
  const local = String(email || "").split("@")[0] || "";
  const first = local.split(/[._\-]+/).filter(Boolean)[0] || "";
  if (!first) return "";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/** Primer nombre del display (admin / ver como); si no hay, cae al correo. */
export function toastFirstName() {
  const viewAs = getViewAsProfile();
  const display = String(viewAs?.displayName || getPlanUserDisplayName() || "").trim();
  const fromDisplay = display.split(/\s+/).filter(Boolean)[0] || "";
  if (fromDisplay) {
    return fromDisplay.charAt(0).toUpperCase() + fromDisplay.slice(1);
  }
  return firstNameFromEmail(toastUserEmail());
}

function nextFoodEmoji() {
  try {
    if (sessionStorage.getItem(TOAST_FOOD_KEY) !== "1") {
      sessionStorage.setItem(TOAST_FOOD_KEY, "1");
      return TOAST_FOOD_EMOJIS[0];
    }
  } catch {
    return TOAST_FOOD_EMOJIS[0];
  }
  const rest = TOAST_FOOD_EMOJIS.slice(1);
  return rest[Math.floor(Math.random() * rest.length)] || "🍕";
}

export function foodForToast(text) {
  const key = `st2-toast-food:${String(text || "").slice(0, 160)}`;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) return cached;
    const food = nextFoodEmoji();
    sessionStorage.setItem(key, food);
    return food;
  } catch {
    return nextFoodEmoji();
  }
}

export function escapeToastHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** @deprecated Prefer plain text + Sonner; se mantiene por compat. */
export function setToastText(el, text) {
  if (!el) return;
  const food = foodForToast(text);
  el.innerHTML = escapeToastHtml(text).replace(
    /\{\{toast-food\}\}/g,
    `<span class="toast-emoji" aria-hidden="true">${food}</span>`,
  );
}

export function toastUserEmail() {
  const viewAs = getViewAsProfile();
  if (viewAs?.email) return String(viewAs.email).trim().toLowerCase();
  return String(getPlanUserEmail() || "").trim().toLowerCase();
}

/*
 * Globo del blobatar: mensajes que van rotando (reemplazan al saludo por hora).
 * - Clima actual: Buenos Aires, o Mar del Plata para quienes viven allá.
 * - Dólar oficial y blue del día.
 * - Próximo feriado en Argentina y, para quien tiene Chile, el de Chile y la hora en Santiago.
 * - Si falta el Críptico, el recordatorio (tocando el globo se abre).
 * - Los viernes, cuánto falta para el finde.
 * - En diciembre, cuánto falta para Navidad / Año Nuevo.
 * - El día del cumpleaños, el saludo va primero.
 * Los datos los da el servidor (/api/info/…, con cache); si algo falla, ese mensaje no aparece.
 */
const ROTATE_MS = 12_000;
const INFO_TTL_MS = 10 * 60_000;

/**
 * Quienes viven en Mar del Plata ven el clima de allá. Se reconoce por nombre y apellido
 * dentro del correo (así "yohanaelizabeth.orellana" también entra).
 */
const MAR_DEL_PLATA = [
  ["yohana", "orellana"],
  ["franco", "zanna"],
  ["william", "cespedes"],
  ["ariel", "alves"],
];

function livesInMarDelPlata(email) {
  const local = String(email || "").split("@")[0].toLowerCase();
  return MAR_DEL_PLATA.some(([first, last]) => local.includes(first) && local.includes(last));
}

/** Datos ya bajados para el usuario actual; las frases se arman al mostrarlas (hora, Críptico…). */
let greetData = null;
let greetMessages = [];
let greetIndex = 0;
let greetFor = null;
let greetLoadedAt = 0;
let greetLoading = null;
let greetTimer = 0;
/** Sube cuando cambian permisos/perfil: un armado que estaba en curso queda viejo. */
let greetGen = 0;

function argentinaToday() {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
        year: "numeric",
        month: "numeric",
        day: "numeric",
      })
        .formatToParts(new Date())
        .map((p) => [p.type, Number(p.value)]),
    );
    return { year: parts.year, month: parts.month, day: parts.day };
  } catch {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }
}

/** "lun 8/12" */
function shortDate(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  const weekday = new Intl.DateTimeFormat("es-AR", { weekday: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, d, 12)))
    .replace(".", "");
  return `${weekday} ${d}/${m}`;
}

/** Sin banderas emoji: en Windows se ven como "AR"/"CL". El país va escrito. */
function holidayLine(info, country) {
  if (!info?.fecha || typeof info.dias !== "number") return "";
  const name = String(info.nombre || "feriado")
    .replace(/^Puente turístico no laborable$/i, "puente turístico")
    .trim();
  if (info.dias <= 0) return `🎉 ¡Hoy es feriado en ${country}! ${name}`;
  if (info.dias === 1) return `🎉 Mañana es feriado en ${country}: ${name}`;
  return `📅 Feriado en ${country} en ${info.dias} días: ${name} (${shortDate(info.fecha)})`;
}

/** Códigos WMO de Open-Meteo → ícono. */
function weatherIcon(code, isDay) {
  if (code === 0) return isDay ? "☀️" : "🌙";
  if (code <= 2) return isDay ? "🌤️" : "🌙";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 95) return "⛈️";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "❄️";
  if (code >= 51) return "🌧️";
  return "🌡️";
}

function weatherLine(info) {
  if (typeof info?.tempC !== "number") return "";
  const icon = weatherIcon(info.codigo, info.dia);
  let line = `${icon} En ${info.ciudad} hace ${Math.round(info.tempC)}°`;
  if (typeof info.maxC === "number") line += ` (máx ${Math.round(info.maxC)}°)`;
  const snow = (info.codigo >= 71 && info.codigo <= 77) || info.codigo === 85 || info.codigo === 86;
  if (info.codigo >= 51 && !snow) line += " · ¡llevá paraguas! ☔";
  else if (info.tempC >= 30) line += " · ¡qué calor! 🥵";
  return line;
}

function holidaySeasonLine() {
  const { month, day } = argentinaToday();
  if (month !== 12) return "";
  if (day < 24) return `🎄 Faltan ${25 - day} días para Navidad`;
  if (day === 24) return "🎄 ¡Mañana es Navidad!";
  if (day === 25) return "🎄 ¡Feliz Navidad!";
  if (day === 31) return "🥂 ¡Hoy se brinda! Feliz Año Nuevo";
  return `🥂 Faltan ${32 - day} días para Año Nuevo`;
}

async function fetchInfo(url) {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function pesos(value) {
  return typeof value === "number" ? `$${Math.round(value).toLocaleString("es-AR")}` : "";
}

function dollarLine(info) {
  const oficial = pesos(info?.oficial?.venta);
  const blue = pesos(info?.blue?.venta);
  if (!oficial && !blue) return "";
  return `💵 Dólar ${[oficial && `oficial ${oficial}`, blue && `blue ${blue}`].filter(Boolean).join(" · ")}`;
}

function chileTimeLine() {
  try {
    const time = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Santiago",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
    return `🕒 En Santiago de Chile son las ${time}`;
  } catch {
    return "";
  }
}

/** Viernes (hora AR): cuánto falta para las 18. */
function fridayLine() {
  const now = new Date();
  let weekday;
  let hour;
  let minute;
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Argentina/Buenos_Aires",
        weekday: "short",
        hour: "numeric",
        minute: "numeric",
        hour12: false,
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    weekday = parts.weekday;
    hour = Number(parts.hour) % 24;
    minute = Number(parts.minute);
  } catch {
    return "";
  }
  if (weekday !== "Fri") return "";
  const left = 18 * 60 - (hour * 60 + minute);
  if (hour < 13) return "🍻 ¡Es viernes!";
  if (left <= 0) return "🍻 ¡Buen finde!";
  if (left < 60) return `🍻 Faltan ${left} minutos para el finde`;
  const hours = Math.ceil(left / 60);
  return `🍻 Falta${hours === 1 ? "" : "n"} ${hours} hora${hours === 1 ? "" : "s"} para el finde`;
}

let crypticGreetPending = false;
let crypticGreetAfternoon = false;

function crypticLine() {
  if (!crypticGreetPending) return null;
  return {
    text: crypticGreetAfternoon ? "🧩 Ya está el Críptico de la tarde" : "🧩 ¿Ya hiciste el Críptico de hoy?",
    kind: "cryptic",
  };
}

async function buildGreetData(email) {
  const city = livesInMarDelPlata(email) ? "mdp" : "caba";
  const withChile = canSeePlanillasChile();
  const [ar, cl, clima, dolar] = await Promise.all([
    fetchInfo("/api/info/feriado?pais=AR"),
    withChile ? fetchInfo("/api/info/feriado?pais=CL") : Promise.resolve(null),
    fetchInfo(`/api/info/clima?ciudad=${city}`),
    fetchInfo("/api/info/dolar"),
  ]);
  return { email, withChile, ar, cl, clima, dolar };
}

/** Frases del momento (las de hora y Críptico cambian solas). */
function currentGreetMessages() {
  if (!greetData) return [];
  const { email, withChile, ar, cl, clima, dolar } = greetData;
  const list = [
    isBirthdayGreetingForEmail(email) ? `🎂 ¡Feliz cumpleaños, ${toastFirstName()}!` : "",
    weatherLine(clima),
    crypticLine(),
    holidayLine(ar, "Argentina"),
    dollarLine(dolar),
    withChile ? holidayLine(cl, "Chile") : "",
    withChile ? chileTimeLine() : "",
    fridayLine(),
    holidaySeasonLine(),
  ];
  return list
    .filter(Boolean)
    .map((item) => (typeof item === "string" ? { text: item, kind: "" } : item));
}

/** Mensajes del usuario actual; se rearman cada 10 min o si cambia la sesión / "ver como". */
function ensureGreetMessages() {
  const email = toastUserEmail();
  const fresh = email === greetFor && Date.now() - greetLoadedAt < INFO_TTL_MS;
  if (fresh || greetLoading) return;
  const gen = greetGen;
  greetLoading = buildGreetData(email)
    .then((data) => {
      if (email !== greetFor) greetIndex = 0;
      greetFor = email;
      // Si mientras tanto llegaron los permisos (p. ej. Chile), se vuelve a armar enseguida.
      greetLoadedAt = gen === greetGen ? Date.now() : 0;
      greetData = data;
    })
    .finally(() => {
      greetLoading = null;
      syncSessionGreetBubble();
    });
}

function rotateGreet() {
  if (document.hidden || currentGreetMessages().length < 2) return;
  greetIndex += 1;
  syncSessionGreetBubble({ swap: true });
}

function syncGreetTimer(on) {
  if (on && !greetTimer) greetTimer = window.setInterval(rotateGreet, ROTATE_MS);
  if (!on && greetTimer) {
    window.clearInterval(greetTimer);
    greetTimer = 0;
  }
}

/** Cambian los permisos (Chile) o el perfil: se rearman los mensajes. */
function resetGreetMessages() {
  greetGen += 1;
  greetLoadedAt = 0;
  if (greetFor !== null) syncSessionGreetBubble();
}

document.addEventListener("st2:modules-flags-refreshed", resetGreetMessages);
document.addEventListener("st2:modules-access-changed", resetGreetMessages);
document.addEventListener("st2:view-as-changed", resetGreetMessages);

let greetCurrentKind = "";

/** Mensaje que toca mostrar ahora (vacío mientras carga o si no hay datos). */
export function greetLine() {
  ensureGreetMessages();
  greetMessages = toastUserEmail() === greetFor ? currentGreetMessages() : [];
  const item = greetMessages.length ? greetMessages[greetIndex % greetMessages.length] : null;
  greetCurrentKind = item?.kind || "";
  return item?.text || "";
}

/** El saludo vive en el globo del blobatar; las notifs solo llevan el aviso. */
export function formatToastMessage(body, { greet: _greet = false } = {}) {
  return String(body || "").trim();
}

export function syncSessionGreetBubble({ swap = false } = {}) {
  const bubble = document.getElementById("st2-blobatar-greet");
  const textEl = document.getElementById("st2-blobatar-greet-text");
  const card = document.getElementById("st2-session-email");
  if (!bubble || !textEl) return;

  const visible = !!card && !card.classList.contains("hidden") && !!toastUserEmail();
  if (!visible) {
    bubble.classList.add("hidden");
    bubble.setAttribute("hidden", "");
    textEl.textContent = "";
    syncCrypticGreet(false);
    syncGreetTimer(false);
    return;
  }

  const line = greetLine();
  if (!line) {
    bubble.classList.add("hidden");
    bubble.setAttribute("hidden", "");
    textEl.textContent = "";
    syncCrypticGreet(false);
    return;
  }

  const wasHidden = bubble.classList.contains("hidden");
  if (textEl.textContent !== line) {
    if (swap && !wasHidden) {
      // Al rotar: el texto se apaga, cambia y vuelve (sin que salte el globo).
      textEl.classList.add("is-swapping");
      window.setTimeout(() => {
        textEl.textContent = line;
        textEl.classList.remove("is-swapping");
      }, 220);
    } else {
      textEl.textContent = line;
      bubble.classList.remove("st2-blobatar-greet--pop");
      void bubble.offsetWidth;
      bubble.classList.add("st2-blobatar-greet--pop");
    }
  }
  bubble.classList.remove("hidden");
  bubble.removeAttribute("hidden");
  syncCrypticGreet();
  syncGreetTimer(true);
}

const CRYPTIC_POP_MS = 5 * 60 * 1000;
let crypticPending = false;
let crypticAfternoon = false;
let crypticPopTimer = 0;
let crypticBubbleBound = false;

function crypticLinkCopy() {
  return crypticAfternoon ? "Ya está el de la tarde →" : "¿Ya hiciste el Críptico?";
}

function openCrypticFromGreet(event) {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  document.dispatchEvent(new CustomEvent("st2:open-cryptic"));
}

function popCrypticBubble() {
  const bubble = document.getElementById("st2-blobatar-greet");
  if (!bubble || bubble.classList.contains("hidden") || !crypticPending) return;
  bubble.classList.remove("st2-blobatar-greet--pop");
  void bubble.offsetWidth;
  bubble.classList.add("st2-blobatar-greet--pop");
  document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
    detail: { expression: "wink", ms: 2200 },
  }));
}

function syncCrypticPopTimer(on) {
  window.clearInterval(crypticPopTimer);
  crypticPopTimer = 0;
  if (!on) return;
  crypticPopTimer = window.setInterval(popCrypticBubble, CRYPTIC_POP_MS);
}

function syncCrypticGreet(_pending = false) {
  const link = document.getElementById("st2-blobatar-cryptic");
  const bubble = document.getElementById("st2-blobatar-greet");
  const avatar = document.getElementById("st2-session-avatar-host");
  if (link) {
    link.classList.add("hidden");
    link.setAttribute("hidden", "");
  }
  bubble?.classList.toggle("st2-blobatar-greet--cryptic", greetCurrentKind === "cryptic");
  avatar?.classList.remove("st2-blobatar-cryptic-dot");
  if (!crypticBubbleBound && bubble) {
    crypticBubbleBound = true;
    bubble.addEventListener("click", (event) => {
      if (!crypticPending && greetCurrentKind !== "cryptic") return;
      if (event.target?.closest?.("#st2-session-menu-btn, #st2-session-menu")) return;
      openCrypticFromGreet(event);
    });
  }
  if (link && link.dataset.crypticBound !== "1") {
    link.dataset.crypticBound = "1";
    link.addEventListener("click", openCrypticFromGreet);
  }
}

document.addEventListener("st2:cryptic-pending", (event) => {
  // El aviso del Críptico es un mensaje más de la rotación (ya no reemplaza al globo).
  crypticGreetPending = !!event?.detail?.pending;
  crypticGreetAfternoon = !!event?.detail?.afternoon;
  crypticPending = false;
  crypticAfternoon = false;
  syncCrypticGreet(false);
  syncCrypticPopTimer(false);
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && crypticPending) popCrypticBubble();
});

document.addEventListener("st2:greet-bubble-sync", () => syncSessionGreetBubble());
document.addEventListener("st2:session-changed", () => syncSessionGreetBubble());
document.addEventListener("st2:view-as-changed", () => syncSessionGreetBubble());
document.addEventListener("st2:theme-changed", () => syncSessionGreetBubble());
