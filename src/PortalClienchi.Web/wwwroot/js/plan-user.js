import { setSessionBirthdayMmDd, setFunEggEnabled } from "./planillas-easter-eggs.js";
import { mountSessionBlobatar } from "./st2-blobatar.js";
import { createBranchedMenu } from "./st2-branched-menu.js";
import { mountGreetBell } from "./st2-greet-bell.js";
import { closeNotifInbox } from "./st2-notif-inbox.js";

let cachedEmail = null;
let cachedDisplayName = null;
let modalPromise = null;
let accessPromise = null;
let appUnlocked = false;

const SESSION_OPTS = { credentials: "include" };
const ALLOWED_DOMAIN = "thomsonreuters.com";
const SUPER_ADMIN_EMAIL = "leonel.gallo@thomsonreuters.com";
const LOCAL_NAME_PATTERN = /^[a-z]{2,}(\.[a-z]{2,})+$/;

const DEVICE_ID_KEY = "st2_device_id";

/** Id estable por navegador/perfil; nueva PC o perfil limpio = id nuevo. */
export function getOrCreateDeviceId() {
  try {
    const existing = String(localStorage.getItem(DEVICE_ID_KEY) || "").trim().toLowerCase();
    if (/^[a-z0-9-]{6,32}$/.test(existing)) return existing;
  } catch {
    /* ignore */
  }

  const id = createDeviceId();
  try {
    localStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    /* ignore */
  }
  return id;
}

function createDeviceId() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    }
  } catch {
    /* ignore */
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36).slice(-4);
  return `${rand}${time}`.slice(0, 12);
}

function detectBrowserLabel() {
  try {
    const brands = navigator.userAgentData?.brands;
    if (Array.isArray(brands) && brands.length) {
      const pick = brands.find((b) => {
        const n = String(b?.brand || "");
        return /edg|chrome|opera|chromium|firefox|safari/i.test(n) && !/not.?a.?brand/i.test(n);
      }) || brands[0];
      let brand = String(pick?.brand || "").trim();
      if (/edg/i.test(brand)) return "Edge";
      if (/opera|opr/i.test(brand)) return "Opera";
      if (/firefox/i.test(brand)) return "Firefox";
      if (/chrome|chromium/i.test(brand)) return "Chrome";
      if (/safari/i.test(brand)) return "Safari";
      if (brand) return brand.replace(/^Google\s+/i, "");
    }
  } catch {
    /* ignore */
  }

  const ua = String(navigator.userAgent || "");
  if (/Edg(?:e|A|iOS)?\//i.test(ua)) return "Edge";
  if (/OPR\//i.test(ua)) return "Opera";
  if (/Firefox\//i.test(ua)) return "Firefox";
  if (/CriOS\//i.test(ua) || (/Chrome\//i.test(ua) && !/Chromium/i.test(ua))) return "Chrome";
  if (/Safari\//i.test(ua) && /Version\//i.test(ua)) return "Safari";
  return "";
}

export function buildPlanClientHint() {
  const parts = [];
  try {
    if (navigator.userAgentData?.platform) parts.push(navigator.userAgentData.platform);
    else if (navigator.platform) parts.push(navigator.platform);
  } catch {
    /* ignore */
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) parts.push(tz);
  } catch {
    /* ignore */
  }
  const browser = detectBrowserLabel();
  if (browser) parts.push(browser);
  const deviceId = getOrCreateDeviceId();
  if (deviceId) parts.push(`id:${deviceId}`);
  const hint = parts.filter(Boolean).join(" · ");
  return hint.slice(0, 160);
}

function buildSessionPayload(email, password = "") {
  const payload = {
    email,
    clientHint: buildPlanClientHint(),
    deviceId: getOrCreateDeviceId(),
  };
  if (isSuperAdminEmail(email)) payload.password = password || "";
  return payload;
}

function isAllowedEmail(email) {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at >= normalized.length - 1) return false;
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  if (!local || local.includes(" ") || local.includes("@")) return false;
  if (domain !== ALLOWED_DOMAIN) return false;
  return LOCAL_NAME_PATTERN.test(local);
}

function isSuperAdminEmail(email) {
  return String(email || "").trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function syncPasswordFieldVisibility(emailInput, wrapEl, passInput) {
  const needsPass = isSuperAdminEmail(emailInput?.value || "");
  wrapEl?.classList.toggle("hidden", !needsPass);
  if (!needsPass && passInput) passInput.value = "";
}

const EMAIL_HINT = "Correo incorrecto.";
const PENDING_COPY = "El administrador ya tiene tu pedido. Cuando te habilite, esta pantalla entra sola; también podés cerrarla y volver más tarde con el mismo correo.";
let lastPendingAccess = null;
let pendingPollTimer = null;
let pendingRetryFn = null;

function accessFormEl() {
  return document.getElementById("st2-access-form");
}

function accessPendingEl() {
  return document.getElementById("st2-access-pending");
}

function showAccessFormState() {
  stopPendingPoll();
  accessFormEl()?.classList.remove("hidden");
  accessPendingEl()?.classList.add("hidden");
}

function setPendingError(message) {
  const err = document.getElementById("st2-access-pending-error");
  if (!err) return;
  const text = String(message || "").trim();
  err.textContent = text;
  err.classList.toggle("hidden", !text);
}

function showAccessPendingState(email) {
  const box = accessPendingEl();
  const mailEl = document.getElementById("st2-access-pending-email");
  const textEl = document.getElementById("st2-access-pending-text");
  accessFormEl()?.classList.add("hidden");
  if (box) box.classList.remove("hidden");
  if (mailEl) mailEl.textContent = email || "";
  if (textEl) textEl.textContent = PENDING_COPY;
  setPendingError("");
  lockAppShell();
  startPendingPoll();
}

function startPendingPoll() {
  stopPendingPoll();
  pendingPollTimer = window.setInterval(() => {
    void pendingRetryFn?.(true);
  }, 5000);
}

function stopPendingPoll() {
  if (pendingPollTimer) {
    window.clearInterval(pendingPollTimer);
    pendingPollTimer = null;
  }
}

function displayNameFromEmail(email) {
  const local = String(email || "").split("@")[0] || "";
  if (!local) return "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

const VIEW_AS_STORAGE_KEY = "st2-view-as-profile-v1";

/** Perfil de “ver como” (sessionStorage); evita import circular con module-access. */
function readViewAsIdentity() {
  try {
    const raw = sessionStorage.getItem(VIEW_AS_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const email = String(data?.email || "").trim().toLowerCase();
    if (!email) return null;
    return {
      email,
      displayName: String(data?.displayName || "").trim(),
    };
  } catch {
    return null;
  }
}

function updateSessionEmailDisplay() {
  const el = document.getElementById("st2-session-email");
  const nameEl = document.getElementById("st2-session-name");
  if (!el) return;
  closeSessionMenu();
  const viewAs = readViewAsIdentity();
  const email = viewAs?.email || cachedEmail;
  if (email) {
    const pretty =
      (viewAs?.displayName || cachedDisplayName || "").trim() || displayNameFromEmail(email);
    if (nameEl) nameEl.textContent = pretty || email;
    el.title = viewAs ? `Vista previa · ${email}` : email;
    el.classList.toggle("st2-session-email--view-as", !!viewAs);
    el.classList.remove("hidden");
    mountSessionBlobatar(email, pretty);
  } else {
    if (nameEl) nameEl.textContent = "";
    el.removeAttribute("title");
    el.classList.remove("st2-session-email--view-as");
    el.classList.add("hidden");
    mountSessionBlobatar("");
  }
}

function closeSessionMenu() {
  const menu = document.getElementById("st2-session-menu");
  const menuBtn = document.getElementById("st2-session-menu-btn");
  if (menu) {
    menu.classList.add("hidden");
    menu.setAttribute("hidden", "");
  }
  if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
  document.body.classList.remove("st2-session-menu-open");
}

function openSessionMenu() {
  const menu = document.getElementById("st2-session-menu");
  const menuBtn = document.getElementById("st2-session-menu-btn");
  if (!menu || !cachedEmail) return;
  // No superponer menú del blobatar con la bandeja de avisos.
  try {
    closeNotifInbox();
  } catch {
    /* ignore */
  }
  syncSessionThemeMenuLabel();
  menu.classList.remove("hidden");
  menu.removeAttribute("hidden");
  sessionBranchedMenu?.refresh();
  if (menuBtn) menuBtn.setAttribute("aria-expanded", "true");
  document.body.classList.add("st2-session-menu-open");
}

function toggleSessionMenu() {
  const menu = document.getElementById("st2-session-menu");
  if (!menu) return;
  if (menu.classList.contains("hidden") || menu.hasAttribute("hidden")) openSessionMenu();
  else closeSessionMenu();
}

const MENU_ICONS = {
  news: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L19 8.2l-3.8 3.4 1.1 5L12 14.1 7.7 16.6l1.1-5L5 8.2l5.1-.6z"/></svg>',
  downloads: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>',
  about: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 8h.01"/></svg>',
  dark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 15.2A8 8 0 1 1 8.8 3.5 6.6 6.6 0 0 0 20.5 15.2z"/></svg>',
  light: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  game: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7" width="19" height="11" rx="4"/><path d="M7 11v3M5.5 12.5h3"/><path d="M15.5 12h.01M18 13.5h.01"/></svg>',
  logout: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/></svg>',
};

let sessionBranchedMenu = null;

function currentThemeValue() {
  return document.documentElement.classList.contains("st2-theme-dark") ? "dark" : "light";
}

function syncSessionThemeMenuLabel() {
  sessionBranchedMenu?.setActive(currentThemeValue());
}

function mountSessionBranchedMenu() {
  const host = document.getElementById("st2-session-branched");
  if (!host || sessionBranchedMenu) return;
  sessionBranchedMenu = createBranchedMenu(host, {
    items: [
      {
        label: "Apariencia",
        children: [
          { value: "dark", label: "Modo oscuro", icon: MENU_ICONS.dark },
          { value: "light", label: "Modo claro", icon: MENU_ICONS.light },
        ],
      },
      {
        label: "ST2",
        children: [
          { value: "descargas", label: "Descargas", icon: MENU_ICONS.downloads },
          { value: "about", label: "Acerca de", icon: MENU_ICONS.about },
          { value: "titlehero", label: "Jugar ST² Bejermancia", icon: MENU_ICONS.game },
        ],
      },
      {
        label: "Sesión",
        children: [
          { value: "logout", label: "Cerrar sesión", icon: MENU_ICONS.logout, tone: "danger" },
        ],
      },
    ],
    open: [0, 1, 2],
    active: currentThemeValue(),
    onSelect: (value) => {
      if (value === "about" || value === "descargas") {
        closeSessionMenu();
        const view = value === "about" ? "acerca" : value;
        document.dispatchEvent(new CustomEvent("st2:open-about", { detail: { view } }));
        return false;
      }
      if (value === "titlehero") {
        // El juego se abre en la misma pestaña; "Volver a ST²" vuelve acá.
        closeSessionMenu();
        // Desde la barra embebida en el juego, recarga la página de afuera (el juego).
        (window.__st2BarMode ? window.top : window).location.href = "/Bejermancia/";
        return false;
      }
      if (value === "logout") {
        closeSessionMenu();
        void clearPlanUserSession();
        return false;
      }
      // Sin .click() en #themeToggleBtn: ese click sintético burbujea y cerraba el menú.
      if (value !== currentThemeValue()) document.dispatchEvent(new CustomEvent("st2:toggle-theme"));
      return true;
    },
  });
  mountGreetBell(document.getElementById("st2-greet-bell"));
  syncNewsBadge();
}

/** Novedades sin ver (están dentro de Acerca de): etiqueta "Nuevo" en Acerca de y puntito en el botón. */
let newsUnseen = false;
export function setSessionNewsBadge(on) {
  newsUnseen = !!on;
  syncNewsBadge();
}

function syncNewsBadge() {
  sessionBranchedMenu?.setBadge("about", newsUnseen ? "Nuevo" : null);
  document.getElementById("st2-session-menu-btn")?.classList.toggle("has-news", newsUnseen);
}

function bindSessionLogout() {
  const menuBtn = document.getElementById("st2-session-menu-btn");
  const card = document.getElementById("st2-session-email");
  if (!menuBtn || menuBtn.dataset.bound === "1") return;
  menuBtn.dataset.bound = "1";
  mountSessionBranchedMenu();

  menuBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleSessionMenu();
  });

  document.addEventListener("click", (e) => {
    if (!card?.contains(e.target)) closeSessionMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSessionMenu();
  });

  document.addEventListener("st2:theme-changed", () => {
    syncSessionThemeMenuLabel();
  });

  syncSessionThemeMenuLabel();
}

bindSessionLogout();

document.addEventListener("st2:view-as-changed", () => {
  updateSessionEmailDisplay();
});
document.addEventListener("st2:session-changed", () => {
  updateSessionEmailDisplay();
});

export function isAppAccessGranted() {
  return appUnlocked && !!cachedEmail;
}

function isLocalHostname() {
  try {
    const h = String(location.hostname || "").toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
  } catch {
    return false;
  }
}

/** Solo local: ?login=1 muestra el login aunque haya sesión (para ver el diseño). */
function isLocalLoginPreview() {
  // Lo marca el script del index antes de que el ruteo limpie la dirección.
  return isLocalHostname() && window.__st2LoginPreview === true;
}

/** Host local: bypass de splash/login (solo UI de desarrollo; productivo intacto). */
function isLocalDevHost() {
  return isLocalHostname() && !isLocalLoginPreview();
}

async function tryLocalDevBypass() {
  if (!isLocalDevHost()) return null;
  try {
    const response = await fetch("/api/planillas/session/local-dev", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return null;
    applySessionIdentity(data);
    try {
      localStorage.setItem("st2_plan_user_hint", cachedEmail || "local.dev@thomsonreuters.com");
      localStorage.setItem("st2-modules-force-all", "1");
    } catch {
      /* ignore */
    }
    updatePlanUserBadge();
    return cachedEmail;
  } catch {
    return null;
  }
}

export async function ensureAppAccess() {
  if (accessPromise) return accessPromise;

  accessPromise = (async () => {
    if (isLocalDevHost()) {
      document.body.classList.add("st2-access-ok", "st2-local-dev");
      document.body.classList.remove("st2-access-pending", "st2-access-restoring", "show-access-gate");
      document.getElementById("st2-access-gate")?.classList.add("hidden");
      const local = await tryLocalDevBypass();
      if (local) {
        unlockAppShell();
        document.body.classList.add("st2-local-dev");
        return local;
      }
    }

    if (isLocalLoginPreview()) return waitForAccessGate();

    // Si ya hubo login en este navegador, no mostrar el formulario mientras se revalida.
    const hasHint = !!localStorage.getItem("st2_plan_user_hint");
    if (hasHint) {
      document.body.classList.add("st2-access-restoring", "st2-access-pending");
      document.body.classList.remove("st2-access-ok");
      document.getElementById("st2-access-gate")?.classList.add("hidden");
    }

    const synced = await syncPlanUserSession();
    if (synced) {
      unlockAppShell();
      return synced;
    }
    return waitForAccessGate();
  })().finally(() => {
    accessPromise = null;
  });

  return accessPromise;
}

function unlockAppShell() {
  appUnlocked = true;
  document.body.classList.remove("st2-access-pending", "st2-access-restoring", "show-access-gate");
  document.body.classList.add("st2-access-ok");
  document.getElementById("st2-access-gate")?.classList.add("hidden");
  document.dispatchEvent(new CustomEvent("st2:access-gate-hidden"));
  document.dispatchEvent(new CustomEvent("st2:session-changed"));
}

function lockAppShell() {
  appUnlocked = false;
  document.body.classList.add("st2-access-pending", "show-access-gate");
  document.body.classList.remove("st2-access-ok", "st2-access-restoring");
  document.getElementById("st2-access-gate")?.classList.remove("hidden");
  document.dispatchEvent(new CustomEvent("st2:access-gate-shown"));
}

function waitForAccessGate() {
  return new Promise((resolve) => {
    showAccessGate(resolve);
  });
}

async function postAccessSession(email, password = "") {
  const response = await fetch("/api/planillas/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildSessionPayload(email, password)),
    credentials: "include",
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

function showAccessGate(resolve) {
  const gate = document.getElementById("st2-access-gate");
  const input = document.getElementById("st2-access-email");
  const passInput = document.getElementById("st2-access-pass");
  const passWrap = document.getElementById("st2-access-pass-wrap");
  const error = document.getElementById("st2-access-error");
  const submit = document.getElementById("st2-access-submit");
  const retry = document.getElementById("st2-access-retry");
  const change = document.getElementById("st2-access-change");
  if (!gate || !input || !submit) {
    resolve(null);
    return;
  }

  lockAppShell();
  showAccessFormState();
  input.value = localStorage.getItem("st2_plan_user_hint") || "";
  if (passInput) passInput.value = "";
  syncPasswordFieldVisibility(input, passWrap, passInput);
  if (error) error.textContent = "";
  if (lastPendingAccess) {
    showAccessPendingState(lastPendingAccess.email);
    lastPendingAccess = null;
  } else {
    input.focus();
    input.select();
  }

  const finishOk = async (email) => {
    cachedEmail = email;
    localStorage.setItem("st2_plan_user_hint", email);
    if (passInput) passInput.value = "";
    await refreshPlanUserSession();
    if (!cachedEmail) return false;
    cleanup();
    unlockAppShell();
    updatePlanUserBadge();
    resolve(cachedEmail);
    return true;
  };

  const applySessionResult = async (response, data, fallbackEmail) => {
    const status = String(data.status || "").toLowerCase();
    const email = data.email || fallbackEmail || "";
    if (status === "pending" || (response.status === 403 && status !== "rejected" && status !== "password_required")) {
      if (email) localStorage.setItem("st2_plan_user_hint", email);
      showAccessPendingState(email);
      if (submit) submit.disabled = false;
      return;
    }
    if (status === "rejected") {
      try { localStorage.removeItem("st2_plan_user_hint"); } catch { /* ignore */ }
      showAccessFormState();
      if (error) error.textContent = data.error || "Este correo no está autorizado.";
      if (submit) submit.disabled = false;
      return;
    }
    if (status === "password_required" || data.requiresPassword) {
      showAccessFormState();
      syncPasswordFieldVisibility(input, passWrap, passInput);
      if (error) error.textContent = data.error || "Este correo pide contraseña.";
      passInput?.focus();
      if (submit) submit.disabled = false;
      return;
    }
    if (!response.ok) {
      showAccessFormState();
      if (error) error.textContent = data.error || EMAIL_HINT;
      if (submit) submit.disabled = false;
      return;
    }
    if (!data.email) {
      if (error) error.textContent = "No se pudo confirmar la sesión.";
      if (submit) submit.disabled = false;
      return;
    }
    const ok = await finishOk(data.email);
    if (!ok && error) error.textContent = "No se pudo confirmar la sesión. Probá de nuevo.";
    if (submit) submit.disabled = false;
  };

  const onSubmit = async () => {
    const email = input.value.trim();
    const password = passInput?.value || "";
    if (error) error.textContent = "";
    if (!email) {
      if (error) error.textContent = "Ingresá tu correo.";
      return;
    }
    if (!isAllowedEmail(email)) {
      if (error) error.textContent = EMAIL_HINT;
      return;
    }
    if (isSuperAdminEmail(email) && !password) {
      syncPasswordFieldVisibility(input, passWrap, passInput);
      if (error) error.textContent = "Ingresá la contraseña de este correo.";
      passInput?.focus();
      return;
    }

    submit.disabled = true;
    try {
      const { response, data } = await postAccessSession(email, password);
      await applySessionResult(response, data, email);
    } catch {
      if (error) error.textContent = "No se pudo contactar al servidor.";
      submit.disabled = false;
    }
  };

  const onRetry = async (silent = false) => {
    const email = document.getElementById("st2-access-pending-email")?.textContent?.trim()
      || localStorage.getItem("st2_plan_user_hint")
      || "";
    if (!email) {
      showAccessFormState();
      input.focus();
      return;
    }
    if (isSuperAdminEmail(email)) {
      showAccessFormState();
      input.value = email;
      syncPasswordFieldVisibility(input, passWrap, passInput);
      passInput?.focus();
      return;
    }
    if (!silent && retry) retry.disabled = true;
    try {
      const { response, data } = await postAccessSession(email);
      await applySessionResult(response, data, email);
    } catch {
      showAccessPendingState(email);
      setPendingError("No se pudo contactar al servidor. Probá de nuevo en un momento.");
    } finally {
      if (retry) retry.disabled = false;
    }
  };
  pendingRetryFn = onRetry;
  const onRetryClick = () => { void onRetry(false); };

  // Volver al formulario para escribir otro correo (deja de revisar el anterior).
  const onChange = () => {
    showAccessFormState();
    setPendingError("");
    if (error) error.textContent = "";
    input.value = "";
    syncPasswordFieldVisibility(input, passWrap, passInput);
    input.focus();
  };

  const onEmailInput = () => {
    syncPasswordFieldVisibility(input, passWrap, passInput);
  };

  const cleanup = () => {
    stopPendingPoll();
    pendingRetryFn = null;
    submit.removeEventListener("click", onSubmit);
    input.removeEventListener("keydown", onKey);
    passInput?.removeEventListener("keydown", onKey);
    input.removeEventListener("input", onEmailInput);
    retry?.removeEventListener("click", onRetryClick);
    change?.removeEventListener("click", onChange);
    submit.disabled = false;
  };

  const onKey = (e) => {
    if (e.key === "Enter") onSubmit();
  };

  submit.addEventListener("click", onSubmit);
  input.addEventListener("keydown", onKey);
  passInput?.addEventListener("keydown", onKey);
  input.addEventListener("input", onEmailInput);
  retry?.addEventListener("click", onRetryClick);
  change?.addEventListener("click", onChange);
}

export function getPlanUserEmail() {
  return cachedEmail;
}

export function getPlanUserDisplayName() {
  return cachedDisplayName;
}

function applySessionIdentity(data) {
  cachedEmail = data?.email || null;
  const name = String(data?.displayName ?? data?.DisplayName ?? "").trim();
  cachedDisplayName = name || null;
  setSessionBirthdayMmDd(data?.birthdayMmDd || "");
  const funEgg = data?.funEggEnabled ?? data?.FunEggEnabled;
  if (data?.email && funEgg !== undefined && setFunEggEnabled(data.email, funEgg !== false)) {
    document.dispatchEvent(new CustomEvent("st2:easter-eggs-changed"));
  }
}

/**
 * fetch de la sesión con tope de tiempo y reintentos: si el servidor está reiniciando (p. ej.
 * justo después de publicar) la consulta puede quedar colgada; en vez de esperar para siempre
 * en "Cargando…", corta a los 8 s y vuelve a probar (hasta 3 veces). Solo reintenta si no hubo
 * respuesta o el servidor devolvió 5xx; un 401/403 es una respuesta real.
 */
async function fetchSession(url, options = {}) {
  const attempts = 3;
  let lastError = null;
  for (let i = 0; i < attempts; i++) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    try {
      const response = await fetch(url, { ...options, signal: ctrl.signal });
      if (response.status < 500 || i === attempts - 1) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (err) {
      lastError = err;
    } finally {
      window.clearTimeout(timer);
    }
    await new Promise((r) => window.setTimeout(r, 1500));
  }
  throw lastError || new Error("Sin respuesta");
}

export async function refreshPlanUserSession() {
  try {
    const response = await fetchSession("/api/planillas/session", SESSION_OPTS);
    const data = await response.json().catch(() => ({}));
    applySessionIdentity(data);
  } catch {
    cachedEmail = null;
    cachedDisplayName = null;
    setSessionBirthdayMmDd("");
  }
  updatePlanUserBadge();
  return cachedEmail;
}

/** Re-establece la cookie de sesión desde el correo guardado en el navegador. */
export async function syncPlanUserSession() {
  const hint = localStorage.getItem("st2_plan_user_hint");
  if (!hint) return refreshPlanUserSession();

  // Super-admin: no reabrir sesión solo con el mail guardado; hace falta cookie o contraseña.
  if (isSuperAdminEmail(hint)) {
    return refreshPlanUserSession();
  }

  try {
    const response = await fetchSession("/api/planillas/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildSessionPayload(hint)),
      credentials: "include",
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      applySessionIdentity(data);
      updatePlanUserBadge();
      return cachedEmail;
    }
    const status = String(data.status || "").toLowerCase();
    if (status === "rejected") {
      try { localStorage.removeItem("st2_plan_user_hint"); } catch { /* ignore */ }
      return null;
    }
    if (status === "pending" || response.status === 403) {
      lastPendingAccess = {
        email: data.email || hint,
      };
      return null;
    }
  } catch {
    /* fallback a GET */
  }
  return refreshPlanUserSession();
}

export async function ensurePlanUser({ forcePrompt = false } = {}) {
  const synced = await syncPlanUserSession();
  if (!forcePrompt && synced) return synced;
  await refreshPlanUserSession();
  if (!forcePrompt && cachedEmail) return cachedEmail;

  if (modalPromise) return modalPromise;

  modalPromise = new Promise((resolve) => {
    showPlanUserModal(resolve);
  }).finally(() => {
    modalPromise = null;
  });

  return modalPromise;
}

export async function clearPlanUserSession() {
  try {
    await fetch("/api/planillas/session", { method: "DELETE", ...SESSION_OPTS });
  } catch {
    /* ignore */
  }
  cachedEmail = null;
  cachedDisplayName = null;
  setSessionBirthdayMmDd("");
  try {
    localStorage.removeItem("st2_plan_user_hint");
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem("st2-view-as-profile-v1");
  } catch {
    /* ignore */
  }
  updatePlanUserBadge();
  lockAppShell();
  document.dispatchEvent(new CustomEvent("st2:session-changed"));
  return ensureAppAccess();
}

export function planUserFetch(url, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const canCoalesce = method === "GET" && !options.body && !options.signal;
  if (canCoalesce) {
    const existing = inflightGets.get(url);
    if (existing) return existing;
  }

  const run = fetchWithRetry(url, { ...options, credentials: "include" });
  if (canCoalesce) {
    inflightGets.set(url, run);
    void run.finally(() => {
      if (inflightGets.get(url) === run) inflightGets.delete(url);
    });
  }
  return run;
}

const inflightGets = new Map();

async function fetchWithRetry(url, options) {
  const maxAttempts = 4;
  let lastRes = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    lastRes = await fetch(url, options);
    // Cloudflare 1015 llega como 429; también reintentamos 503 ocasionales.
    if (lastRes.status !== 429 && lastRes.status !== 503) return lastRes;
    if (attempt >= maxAttempts - 1) break;
    const retryAfter = Number(lastRes.headers.get("retry-after"));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(retryAfter * 1000, 12000)
      : 700 * (2 ** attempt) + Math.floor(Math.random() * 350);
    await sleep(waitMs);
  }
  return lastRes;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function showPlanUserModal(resolve) {
  const overlay = document.getElementById("plan-user-overlay");
  const input = document.getElementById("plan-user-email");
  const passInput = document.getElementById("plan-user-pass");
  const passWrap = document.getElementById("plan-user-pass-wrap");
  const error = document.getElementById("plan-user-error");
  if (!overlay || !input) {
    resolve(null);
    return;
  }

  input.value = localStorage.getItem("st2_plan_user_hint") || "";
  if (passInput) passInput.value = "";
  syncPasswordFieldVisibility(input, passWrap, passInput);
  if (error) error.textContent = "";
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  input.focus();
  input.select();

  const onSubmit = async () => {
    const email = input.value.trim();
    const password = passInput?.value || "";
    if (error) error.textContent = "";
    if (!email) {
      if (error) error.textContent = "Ingresá tu correo.";
      return;
    }
    if (!isAllowedEmail(email)) {
      if (error) error.textContent = EMAIL_HINT;
      return;
    }
    if (isSuperAdminEmail(email) && !password) {
      syncPasswordFieldVisibility(input, passWrap, passInput);
      if (error) error.textContent = "Ingresá la contraseña de este correo.";
      passInput?.focus();
      return;
    }

    let response;
    try {
      const payload = buildSessionPayload(email);
      if (isSuperAdminEmail(email)) payload.password = password;
      response = await fetch("/api/planillas/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "include",
      });
    } catch {
      if (error) error.textContent = "No se pudo contactar al servidor. ¿Está corriendo dotnet run?";
      return;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      if (error) {
        error.textContent = response.status === 404 || response.status === 405
          ? "El servidor es una versión anterior. Cerrá PortalClienchi.Web y volvé a ejecutar dotnet run."
          : "Respuesta inesperada del servidor. Reiniciá la app y probá de nuevo.";
      }
      return;
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (data.requiresPassword || String(data.status || "").toLowerCase() === "password_required") {
        syncPasswordFieldVisibility(input, passWrap, passInput);
        if (error) error.textContent = data.error || "Este correo pide contraseña.";
        passInput?.focus();
        return;
      }
      if (error) error.textContent = data.error || EMAIL_HINT;
      return;
    }

    if (!data.email) {
      if (error) error.textContent = "El servidor no confirmó el correo. Reiniciá la app e intentá de nuevo.";
      return;
    }

    applySessionIdentity(data);
    localStorage.setItem("st2_plan_user_hint", data.email);
    if (passInput) passInput.value = "";
    await refreshPlanUserSession();
    if (!cachedEmail) {
      if (error) error.textContent = "No se pudo confirmar la sesión. Probá de nuevo.";
      return;
    }
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
    cleanup();
    updatePlanUserBadge();
    resolve(cachedEmail);
  };

  const onCancel = () => {
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
    cleanup();
    resolve(null);
  };

  const onEmailInput = () => {
    syncPasswordFieldVisibility(input, passWrap, passInput);
  };

  const cleanup = () => {
    document.getElementById("plan-user-submit")?.removeEventListener("click", onSubmit);
    document.getElementById("plan-user-cancel")?.removeEventListener("click", onCancel);
    input.removeEventListener("keydown", onKey);
    passInput?.removeEventListener("keydown", onKey);
    input.removeEventListener("input", onEmailInput);
  };

  const onKey = (e) => {
    if (e.key === "Enter") onSubmit();
    if (e.key === "Escape") onCancel();
  };

  document.getElementById("plan-user-submit")?.addEventListener("click", onSubmit);
  document.getElementById("plan-user-cancel")?.addEventListener("click", onCancel);
  input.addEventListener("keydown", onKey);
  passInput?.addEventListener("keydown", onKey);
  input.addEventListener("input", onEmailInput);
}

function updatePlanUserBadge() {
  updateSessionEmailDisplay();
}
