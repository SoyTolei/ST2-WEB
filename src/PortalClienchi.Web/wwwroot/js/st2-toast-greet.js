import { getPlanUserEmail, getPlanUserDisplayName } from "./plan-user.js";
import { getViewAsProfile, canSeePlanillasChile } from "./module-access.js";
import { isBirthdayGreetingForEmail, birthdayPreviewMode } from "./planillas-easter-eggs.js";
import { todaysFortune, openTodaysFortune, playFortuneOpening, preloadCookie, COOKIE_IDLE, COOKIE_OPEN } from "./st2-fortune.js";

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
 * - Próximo feriado en Argentina y, para quien tiene Chile, el de Chile y la hora en Santiago.
 * - Si falta el Críptico, el recordatorio (tocando el globo se abre).
 * - Los viernes, cuánto falta para el finde.
 * - En diciembre, cuánto falta para Navidad / Año Nuevo y, hasta el 17, para el aguinaldo.
 * - La frase del día (una por persona, sale de la galletita animada): cerrada, se toca para abrirla.
 * - El día del cumpleaños, el saludo va primero; al resto se le avisa de quién es el cumple
 *   (los viernes, los del finde; los lunes, los del finde que pasó).
 * Los datos los da el servidor (/api/info/…, con cache); si algo falla, ese mensaje no aparece.
 */
/** Cuánto queda cada mensaje: el clima 12 s, los feriados 10 s y el resto 8 s. */
const ROTATE_MS = 8_000;
function rotateMsFor(key) {
  const k = String(key || "");
  if (k.startsWith("clima")) return 12_000;
  if (k.startsWith("feriado")) return 10_000;
  return ROTATE_MS;
}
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

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function isoWeekday(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

/** "por la Inmaculada Concepción", "por Navidad"… El puente turístico se cuenta aparte. */
function holidayReason(name) {
  const clean = String(name || "").trim();
  if (!clean) return "";
  // "por el Día de la Soberanía…", "por Navidad".
  return /^d[ií]a/i.test(clean) ? `por el ${clean}` : `por ${clean}`;
}

/**
 * "El martes que viene es feriado por Inmaculada Concepción." Ordenado y sin agregados.
 * Sin banderas emoji (en Windows se ven como "AR"/"CL"): para Chile se aclara en el texto.
 */
/** "lunes 7" */
function dayLabel(iso) {
  const [, , d] = String(iso).split("-").map(Number);
  return `${WEEKDAYS[isoWeekday(iso)]} ${d}`;
}

/** "a, b y c" */
function joinEs(parts) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
}

function holidayLine(info, country) {
  if (!info?.fecha || typeof info.dias !== "number") return "";
  const where = country === "Chile" ? " en Chile" : "";
  const isBridge = (name, tipo) => /puente/i.test(String(tipo || "")) || /puente tur/i.test(String(name || ""));
  const run = Array.isArray(info.seguidos) && info.seguidos.length
    ? info.seguidos.map((h) => ({ fecha: h.fecha, nombre: h.nombre, puente: !!h.puente }))
    : [{ fecha: info.fecha, nombre: info.nombre, puente: isBridge(info.nombre, info.tipo) }];

  // Lejos (más de una semana): cuánto falta, qué feriado es y la fecha. "Faltan 13 días para Navidad (viernes 25/12)."
  if (info.dias > 7) {
    const [, m, d] = String(info.fecha).split("-").map(Number);
    const first = run[0];
    const name = first.puente ? "el puente turístico" : String(first.nombre || "").trim();
    const what = name ? (/^d[ií]a/i.test(name) ? `el ${name}` : name) : "el próximo feriado";
    return `📅 Faltan ${info.dias} días para ${what}${where} (${WEEKDAYS[isoWeekday(info.fecha)]} ${d}/${m}).`;
  }

  // Varios días seguidos: "El lunes 7 y el martes 8 son feriado (puente turístico y Día de …)."
  if (run.length > 1) {
    const dates = joinEs(run.map((h, i) => `${i === 0 ? "El" : "el"} ${dayLabel(h.fecha)}`));
    const names = [...new Set(run.filter((h) => !h.puente).map((h) => String(h.nombre || "").trim()))];
    const hasBridge = run.some((h) => h.puente);
    const detail = hasBridge
      ? ` (puente turístico${names.length ? ` y ${joinEs(names)}` : ""})`
      : names.length ? ` ${holidayReason(joinEs(names))}` : "";
    return `📅 ${dates} son feriado${where}${detail}.`;
  }

  const one = run[0];
  const motivo = String(info.motivo || "").trim();
  const what = one.puente
    ? `hay puente turístico${where}${motivo ? ` (${holidayReason(motivo)})` : ""}`
    : `es feriado${where} ${holidayReason(one.nombre)}`;
  if (info.dias <= 0) return `📅 Hoy ${what}.`;
  if (info.dias === 1) return `📅 Mañana ${what}.`;
  return `📅 El ${dayLabel(one.fecha)} ${what}.`;
}

/** Códigos WMO de Open-Meteo → ícono y cómo está el cielo. */
function weatherSky(code, isDay) {
  if (code === 0) return { icon: isDay ? "☀️" : "🌙", sky: "Despejado" };
  if (code <= 2) return { icon: isDay ? "🌤️" : "🌙", sky: "Algo nublado" };
  if (code === 3) return { icon: "☁️", sky: "Nublado" };
  if (code === 45 || code === 48) return { icon: "🌫️", sky: "Con niebla" };
  if (code >= 95) return { icon: "⛈️", sky: "Hay tormenta", wet: true };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: "❄️", sky: "Nieva" };
  if (code >= 51) return { icon: "🌧️", sky: "Llueve", wet: true };
  return { icon: "🌡️", sky: "" };
}

/** "En Buenos Aires hace 26°, con una sensación térmica de 28°." */
function weatherLine(info) {
  if (typeof info?.tempC !== "number") return "";
  const { icon, wet } = weatherSky(info.codigo, info.dia);
  const temp = Math.round(info.tempC);
  const feels = typeof info.stC === "number" ? Math.round(info.stC) : null;
  const where = wet ? `Llueve en ${info.ciudad}` : `En ${info.ciudad}`;
  const thermal = feels !== null && feels !== temp ? `, con una sensación térmica de ${feels}°` : "";
  return `${icon} ${where}${wet ? ":" : ""} hace ${temp}°${thermal}.`;
}

function holidaySeasonLine() {
  const { month, day } = argentinaToday();
  if (month !== 12) return "";
  const left = 25 - day;
  if (left > 1) return `🎄 Faltan ${left} días para Navidad.`;
  if (left === 1) return "🎄 Mañana es Navidad.";
  if (left === 0) return "🎄 ¡Feliz Navidad!";
  if (day === 31) return "🥂 ¡Feliz Año Nuevo!";
  return `🥂 Faltan ${32 - day} días para Año Nuevo.`;
}

/** Aguinaldo de diciembre: se cobra el 17 (pedido del usuario, 12/12/2026). Cuenta los días hasta ese día. */
const AGUINALDO_DAY = 17;
function aguinaldoLine() {
  const { month, day } = argentinaToday();
  if (month !== 12 || day > AGUINALDO_DAY) return "";
  const left = AGUINALDO_DAY - day;
  if (left > 1) return `🤑 Faltan ${left} días para el aguinaldo.`;
  if (left === 1) return "🤑 Mañana cobramos el aguinaldo.";
  return "🤑 ¡Hoy cobramos el aguinaldo!";
}

async function fetchInfo(url) {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function chileTimeLine() {
  try {
    const timeIn = (timeZone) => new Intl.DateTimeFormat("es-AR", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
    const time = timeIn("America/Santiago");
    // Si en Chile es la misma hora que acá (en verano pasa), el mensaje no aporta nada.
    if (time === timeIn("America/Argentina/Buenos_Aires")) return "";
    return `🕒 En Santiago de Chile son las ${time}.`;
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
    text: crypticGreetAfternoon
      ? "🧩 Ya salió el de la tarde. Tocá para jugarlo."
      : "🧩 ¿Ya hiciste el de hoy? Tocá para jugarlo.",
    kind: "cryptic",
    key: "cryptic",
  };
}

/** Galletita de la fortuna: cerrada invita a tocarla; abierta muestra la frase del día. */
function fortuneLine(email) {
  const fortune = todaysFortune(email);
  if (!fortune) return null;
  // El dibujo de la galletita va al lado del texto (en lugar de emoji).
  return fortune.opened
    ? { key: "galletita", text: fortune.author ? `«${fortune.text}»` : fortune.text, author: fortune.author || "", kind: "fortune" }
    : { key: "galletita", text: "Tocá la galletita para abrirla.", kind: "fortune-closed" };
}

async function buildGreetData(email) {
  const city = livesInMarDelPlata(email) ? "mdp" : "caba";
  const withChile = canSeePlanillasChile();
  const [ar, cl, clima, cumples] = await Promise.all([
    fetchInfo("/api/info/feriado?pais=AR"),
    withChile ? fetchInfo("/api/info/feriado?pais=CL") : Promise.resolve(null),
    fetchInfo(`/api/info/clima?ciudad=${city}`),
    fetchInfo("/api/info/cumples"),
  ]);
  // Vista previa local (?cumple=1 / ?cumple=otros): cumpleaños de ejemplo.
  const sample = birthdayPreviewMode()
    ? [
      { nombre: "Eleana Blanco", email: "eleana.blanco@thomsonreuters.com", cuando: "hoy" },
      { nombre: "Franco Zanna", email: "franco.zanna@thomsonreuters.com", cuando: "sabado" },
    ]
    : null;
  return { email, withChile, ar, cl, clima, cumples: sample || (Array.isArray(cumples) ? cumples : []) };
}

const BIRTHDAY_WHEN = {
  hoy: (names) => `🎂 Hoy es el cumpleaños de ${names}.`,
  sabado: (names) => `🎂 El sábado es el cumpleaños de ${names}.`,
  domingo: (names) => `🎂 El domingo es el cumpleaños de ${names}.`,
  "fue-sabado": (names) => `🎂 El sábado fue el cumpleaños de ${names}.`,
  "fue-domingo": (names) => `🎂 El domingo fue el cumpleaños de ${names}.`,
};

/** "Hoy es el cumpleaños de Belén Foschiatti y Gisela Crosenzi." (sin la persona que mira: ella tiene su saludo). */
function birthdayLines(list, email) {
  const me = String(email || "").toLowerCase();
  const lines = [];
  for (const [cuando, phrase] of Object.entries(BIRTHDAY_WHEN)) {
    const names = (list || [])
      .filter((p) => p?.cuando === cuando && String(p.email || "").toLowerCase() !== me)
      .map((p) => String(p.nombre || "").trim())
      .filter(Boolean);
    if (names.length) lines.push({ key: `cumple-${cuando}`, text: phrase(joinEs(names)) });
  }
  return lines;
}

/** Frases del momento (las de hora y Críptico cambian solas). Cada una con clave estable. */
function currentGreetMessages() {
  if (!greetData) return [];
  const { email, withChile, ar, cl, clima, cumples } = greetData;
  const item = (key, value) => {
    if (!value) return null;
    return typeof value === "string" ? { key, text: value, kind: "" } : { key, ...value };
  };
  const others = [
    ...birthdayLines(cumples, email).map((line) => item(line.key, line.text)),
    crypticLine(),
    fortuneLine(email),
    item("feriado-ar", holidayLine(ar, "Argentina")),
    withChile ? item("feriado-cl", holidayLine(cl, "Chile")) : null,
    withChile ? item("hora-cl", chileTimeLine()) : null,
    item("viernes", fridayLine()),
    item("navidad", holidaySeasonLine()),
    item("aguinaldo", aguinaldoLine()),
  ].filter(Boolean);
  // El clima aparece más que el resto: vuelve cada tres mensajes.
  const weather = weatherLine(clima);
  const list = [];
  if (isBirthdayGreetingForEmail(email)) list.push(item("cumple", `🎂 ¡Feliz cumpleaños, ${toastFirstName()}!`));
  others.forEach((entry, i) => {
    if (weather && i % 3 === 0) list.push(item(`clima-${i}`, weather));
    list.push(entry);
  });
  if (weather && !others.length) list.push(item("clima-0", weather));
  return list;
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
  greetAdvance = true;
  syncSessionGreetBubble();
}

/** El próximo cambio se agenda según el mensaje que está a la vista (cada uno con su tiempo). */
function scheduleNextGreet() {
  window.clearTimeout(greetTimer);
  greetTimer = window.setTimeout(() => {
    greetTimer = 0;
    rotateGreet();
    if (greetTimerOn) scheduleNextGreet();
  }, rotateMsFor(greetCurrentKey));
}

let greetTimerOn = false;
function syncGreetTimer(on) {
  if (on && !greetTimerOn) {
    greetTimerOn = true;
    scheduleNextGreet();
  }
  if (!on && greetTimerOn) {
    greetTimerOn = false;
    window.clearTimeout(greetTimer);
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
let greetCurrentKey = "";
/** Solo la rotación pasa al siguiente; cualquier otro refresco mantiene el mensaje a la vista. */
let greetAdvance = false;

/** Mensaje que toca mostrar ahora (vacío mientras carga o si no hay datos). */
export function greetLine() {
  ensureGreetMessages();
  greetMessages = toastUserEmail() === greetFor ? currentGreetMessages() : [];
  if (!greetMessages.length) {
    greetCurrentKind = "";
    greetCurrentKey = "";
    return "";
  }
  const at = greetMessages.findIndex((m) => m.key === greetCurrentKey);
  if (at >= 0) greetIndex = at;
  if (greetAdvance || at < 0) {
    greetIndex = at < 0 ? greetIndex % greetMessages.length : (at + 1) % greetMessages.length;
  }
  greetAdvance = false;
  const current = greetMessages[greetIndex];
  greetCurrentKind = current.kind || "";
  greetCurrentKey = current.key;
  greetCurrentAuthor = current.author || "";
  return current.text || "";
}

/** El saludo vive en el globo del blobatar; las notifs solo llevan el aviso. */
export function formatToastMessage(body, { greet: _greet = false } = {}) {
  return String(body || "").trim();
}

let shownGreetLine = "";
let greetSwapTimer = 0;
let greetCurrentAuthor = "";

/**
 * Cada mensaje lleva arriba una etiqueta chiquita con su tipo, en su color (Clima, Feriados,
 * Críptico, Frase del día…); el emoji del principio del texto pasa a la etiqueta.
 */
const GREET_TYPES = [
  [/^clima/, "Clima", "weather"],
  [/^feriado-cl/, "Feriados de Chile", "chile"],
  [/^feriado/, "Feriados", "holiday"],
  [/^hora-cl/, "Chile", "chile"],
  [/^cumple/, "Cumpleaños", "birthday"],
  [/^cryptic/, "Críptico", "cryptic"],
  [/^galletita/, "Frase del día", "fortune"],
  [/^viernes/, "Viernes", "friday"],
  [/^navidad/, "Fiestas", "season"],
  [/^aguinaldo/, "Aguinaldo", "season"],
];

function greetType(key) {
  const hit = GREET_TYPES.find(([re]) => re.test(String(key || "")));
  return hit ? { label: hit[1], tone: hit[2] } : { label: "", tone: "" };
}

const LEADING_EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;

function paintGreet(line, key, author) {
  const bubble = document.getElementById("st2-blobatar-greet");
  const labelEl = document.getElementById("st2-blobatar-greet-label");
  const textEl = document.getElementById("st2-blobatar-greet-text");
  const authorEl = document.getElementById("st2-blobatar-greet-author");
  const m = LEADING_EMOJI.exec(line);
  const emoji = m ? m[1] : "";
  const text = m ? line.slice(m[0].length) : line;
  const type = greetType(key);
  if (labelEl) {
    const base = type.label ? `${emoji ? `${emoji} ` : ""}${type.label}` : emoji;
    // El autor de la cita va en la misma etiqueta: así el globo entra entero en la barra.
    labelEl.textContent = author && base ? `${base} · ${author}` : base;
    labelEl.hidden = !labelEl.textContent;
  }
  if (textEl) textEl.textContent = type.label ? text : line;
  if (authorEl) {
    authorEl.textContent = "";
    authorEl.hidden = true;
  }
  if (bubble) bubble.dataset.tone = type.tone;
}

function applyGreetKind(kind) {
  const icon = document.getElementById("st2-blobatar-greet-icon");
  if (icon) {
    const src = kind === "fortune-closed" ? COOKIE_IDLE : kind === "fortune" ? COOKIE_OPEN : "";
    if (src) {
      if (icon.getAttribute("src") !== src) icon.src = src;
      icon.classList.remove("hidden");
      icon.removeAttribute("hidden");
      if (kind === "fortune-closed") preloadCookie();
    } else {
      icon.classList.add("hidden");
      icon.setAttribute("hidden", "");
      icon.removeAttribute("src");
    }
  }
  document.getElementById("st2-blobatar-greet")
    ?.classList.toggle("st2-blobatar-greet--cryptic", kind === "cryptic" || kind === "fortune-closed");
  document.getElementById("st2-blobatar-greet")
    ?.classList.toggle("st2-blobatar-greet--wide", kind === "fortune");
}

export function syncSessionGreetBubble() {
  const bubble = document.getElementById("st2-blobatar-greet");
  const textEl = document.getElementById("st2-blobatar-greet-text");
  const card = document.getElementById("st2-session-email");
  if (!bubble || !textEl) return;

  const visible = !!card && !card.classList.contains("hidden") && !!toastUserEmail();
  const line = visible ? greetLine() : "";
  if (!line) {
    window.clearTimeout(greetSwapTimer);
    bubble.classList.add("hidden");
    bubble.setAttribute("hidden", "");
    paintGreet("", "", "");
    textEl.classList.remove("is-swapping");
    shownGreetLine = "";
    applyGreetKind("");
    syncCrypticGreet(false);
    if (!visible) syncGreetTimer(false);
    return;
  }

  const wasHidden = bubble.classList.contains("hidden");
  if (line !== shownGreetLine) {
    shownGreetLine = line;
    const kind = greetCurrentKind;
    const key = greetCurrentKey;
    const author = greetCurrentAuthor;
    const copy = bubble.querySelector(".st2-blobatar-greet-copy");
    window.clearTimeout(greetSwapTimer);
    if (!wasHidden) {
      // Cambio con el globo a la vista: el texto se apaga, cambia (con su color) y vuelve.
      copy?.classList.add("is-swapping");
      greetSwapTimer = window.setTimeout(() => {
        paintGreet(line, key, author);
        applyGreetKind(kind);
        copy?.classList.remove("is-swapping");
      }, 220);
    } else {
      paintGreet(line, key, author);
      applyGreetKind(kind);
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

/**
 * Tocar la galletita: debajo del globo se raja, se parte y suelta el papelito con la frase.
 * Mientras está abierta el globo no rota; al cerrarla, el globo muestra la frase 8 s completos.
 */
function openFortuneFromGreet() {
  const bubble = document.getElementById("st2-blobatar-greet");
  const email = toastUserEmail();
  const fortune = todaysFortune(email);
  if (!bubble || !fortune) return;
  syncGreetTimer(false);
  // Ya abierta: tocar el globo vuelve a mostrar el papelito entero (las frases largas se cortan en el globo).
  if (fortune.opened) {
    playFortuneOpening(bubble, fortune.text, () => syncGreetTimer(true), null, fortune.author, { instant: true });
    return;
  }
  // La frase pasa al globo recién cuando sale el papelito (si no, se adelanta la sorpresa).
  playFortuneOpening(bubble, fortune.text, () => syncGreetTimer(true), () => {
    openTodaysFortune(email);
    syncSessionGreetBubble();
  }, fortune.author);
}

function syncCrypticGreet(_pending = false) {
  const link = document.getElementById("st2-blobatar-cryptic");
  const bubble = document.getElementById("st2-blobatar-greet");
  const avatar = document.getElementById("st2-session-avatar-host");
  if (link) {
    link.classList.add("hidden");
    link.setAttribute("hidden", "");
  }
  avatar?.classList.remove("st2-blobatar-cryptic-dot");
  if (!crypticBubbleBound && bubble) {
    crypticBubbleBound = true;
    bubble.addEventListener("click", (event) => {
      if (greetCurrentKind === "fortune-closed" || greetCurrentKind === "fortune") {
        openFortuneFromGreet();
        return;
      }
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
