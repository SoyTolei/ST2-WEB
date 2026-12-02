import { getPlanUserEmail, planUserFetch } from "./plan-user.js";
import {
  canSeeBlanqueoModule as canSeeFromAccess,
  canConfirmBlanqueoModule as canConfirmFromAccess,
  canLoadBlanqueoModule as canLoadFromAccess,
  refreshModuleFlags,
  isSt2SuperAdmin,
  getViewAsProfile,
  isViewingAsProfile,
} from "./module-access.js";
import { notifyBlanqueoChanged, markBlanqueoAlertsSeenOnEnter, markBlanqueoObservationOpened, getBlanqueoAlertTargets } from "./blanqueo-alerts.js";
import { createPlanillasLiveList } from "./planillas-live-list.js";
import { paintStatus } from "./st2-status-mark.js";
import { showFuseToast } from "./st2-fuse-toast.js";

/**
 * Override: localStorage.setItem("st2-blanqueo-force", "1")
 * o localStorage.setItem("st2-modules-force-all", "1")
 */
const FORCE_KEY = "st2-blanqueo-force";
const TIPOS_POR_PORTAL = {
  OnBalance: ["Blanqueo", "MFA", "Blanqueo + MFA"],
  Onvio: ["Blanqueo", "MFA", "Blanqueo + MFA"],
  PortalCliente: ["Activación", "Cambio de contraseña", "Habilitación de Módulos"],
};
const TIPO_HABILITACION = "Habilitación de Módulos";
const PORTALES = ["OnBalance", "Onvio", "PortalCliente"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

let blanqueoInited = false;
let items = [];
let selectedId = null;
const PREVIEW_LIST_KEY = "st2-blanqueo-preview-list-only";

let canConfirm = false;
let canLoad = true;
let editingId = null;
/** @type {"desc" | "asc"} — por defecto desc: lo más nuevo arriba */
let fechaSortDir = "desc";
let monthFilterTouched = false;
let listLoadGen = 0;
let scrollListToEndOnce = false;
let defaultClaveBlanqueo = "Sueldo.2027";

const liveList = createPlanillasLiveList({
  viewId: "planillas-blanqueo",
  reload: (opts) => reloadList(opts),
  isBusy: isBlanqueoUiBusy,
});

export function stopBlanqueoLiveRefresh() {
  liveList.stop();
}

export function canSeeBlanqueoModule(email = getPlanUserEmail()) {
  if (isViewingAsProfile()) return canSeeFromAccess();
  try {
    if (localStorage.getItem(FORCE_KEY) === "1") return true;
  } catch { /* ignore */ }

  if (!String(email || "").trim()) return false;
  return canSeeFromAccess();
}

function canConfirmBlanqueo(email = getPlanUserEmail()) {
  if (isViewingAsProfile()) return canConfirmFromAccess();
  try {
    if (localStorage.getItem(FORCE_KEY) === "1") return true;
  } catch { /* ignore */ }

  if (!String(email || "").trim()) return false;
  return canConfirmFromAccess();
}

function canLoadBlanqueo(email = getPlanUserEmail()) {
  if (isViewingAsProfile()) return canLoadFromAccess();
  try {
    if (localStorage.getItem(FORCE_KEY) === "1") return true;
  } catch { /* ignore */ }

  if (isSt2SuperAdmin(email)) return true;
  if (!String(email || "").trim()) return false;
  return canLoadFromAccess();
}

/** En vista previa de perfil, ignorar canConfirm/canLoad del API (son los del admin real). */
function applyEffectiveAccess(data = {}) {
  if (isViewingAsProfile()) {
    canConfirm = canConfirmBlanqueo();
    canLoad = canLoadBlanqueo();
    return;
  }
  canConfirm = !!data.canConfirm || canConfirmBlanqueo();
  canLoad = data.canLoad == null ? canLoadBlanqueo() : !!data.canLoad || isSt2SuperAdmin();
}

function sistemaHidesCommercialModules() {
  const sistema = document.body.dataset.planSistema;
  return sistema === "Legal" || sistema === "Chile";
}

export function syncBlanqueoModuleVisibility() {
  const btn = document.getElementById("plan-modulo-blanqueo");
  if (!btn) return;
  const allowed = canSeeBlanqueoModule() && !sistemaHidesCommercialModules();
  btn.classList.toggle("hidden", !allowed);
  btn.setAttribute("aria-hidden", allowed ? "false" : "true");
}

export function initBlanqueoModule() {
  syncBlanqueoModuleVisibility();
  canConfirm = canConfirmBlanqueo();
  canLoad = canLoadBlanqueo();
  if (blanqueoInited) return;
  blanqueoInited = true;

  document.getElementById("blanqueo-add")?.addEventListener("click", () => {
    void createSolicitud();
  });

  document.getElementById("planillas-blanqueo")?.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.classList.contains("st2-field-invalid")) {
      t.classList.remove("st2-field-invalid");
      t.removeAttribute("aria-invalid");
    }
  });
  document.getElementById("planillas-blanqueo")?.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.classList.contains("st2-field-invalid")) {
      t.classList.remove("st2-field-invalid");
      t.removeAttribute("aria-invalid");
    }
    if (t.matches?.('input[name="blanqueo-modulo"]')) {
      document.getElementById("blanqueo-modulos-field")?.classList.remove("st2-field-invalid");
    }
  });

  ["blanqueo-caso", "blanqueo-cliente"].forEach((id) => {
    document.getElementById(id)?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void createSolicitud();
      }
    });
  });
  document.getElementById("blanqueo-correos")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target?.classList?.contains("blanqueo-correo-input")) {
      e.preventDefault();
      void createSolicitud();
    }
  });
  document.getElementById("blanqueo-correos")?.addEventListener("click", (e) => {
    if (e.target?.closest?.(".blanqueo-correo-add")) {
      e.preventDefault();
      addCorreoRow();
      return;
    }
    const btn = e.target?.closest?.(".blanqueo-correo-remove");
    if (!btn) return;
    const row = btn.closest(".blanqueo-correo-row");
    row?.remove();
    syncCorreoRows();
  });

  document.getElementById("blanqueo-filter-month")?.addEventListener("change", () => {
    monthFilterTouched = true;
    applyFilters();
  });
  document.getElementById("blanqueo-filter-portal")?.addEventListener("change", () => applyFilters());
  document.getElementById("blanqueo-filter-estado")?.addEventListener("change", () => applyFilters());
  document.addEventListener("st2:blanqueo-alerts-changed", () => {
    if (document.getElementById("planillas-blanqueo")?.classList.contains("hidden")) return;
    applyFilters();
  });
  document.getElementById("blanqueo-search")?.addEventListener("input", () => applyFilters());
  document.getElementById("blanqueo-filter-mine")?.addEventListener("change", (e) => {
    const check = e.target;
    if (check) check.dataset.userTouched = "1";
    applyFilters();
  });
  document.getElementById("blanqueo-preview-confirm")?.addEventListener("change", (e) => {
    const on = !!e.target?.checked;
    try {
      sessionStorage.setItem(PREVIEW_LIST_KEY, on ? "1" : "0");
    } catch { /* ignore */ }
    syncLoadFormVisibility();
    setStatus(on
      ? "Vista confirmador: solo listado (ocultá el formulario)."
      : "Formulario de carga visible. Marcá “Vista confirmador” para volver al listado.");
  });
  document.getElementById("blanqueo-th-fecha")?.addEventListener("click", () => {
    fechaSortDir = fechaSortDir === "desc" ? "asc" : "desc";
    syncFechaSortHeader();
    applyFilters();
  });
  syncFechaSortHeader();

  document.getElementById("blanqueo-edit-save")?.addEventListener("click", () => {
    void saveEdit();
  });
  document.getElementById("blanqueo-edit-cancel")?.addEventListener("click", () => hideEditModal());
  document.getElementById("blanqueo-edit-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) hideEditModal();
  });

  document.getElementById("blanqueo-delete-cancel")?.addEventListener("click", () => hideDeleteModal());
  document.getElementById("blanqueo-delete-confirm")?.addEventListener("click", () => {
    void confirmDeleteModal();
  });
  document.getElementById("blanqueo-delete-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) hideDeleteModal();
  });

  document.getElementById("blanqueo-clave-cancel")?.addEventListener("click", () => hideClaveModal());
  document.getElementById("blanqueo-clave-save")?.addEventListener("click", () => {
    void saveClaveModal();
  });
  document.getElementById("blanqueo-clave-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) hideClaveModal();
  });
  document.getElementById("blanqueo-clave-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const hasNota = !!document.getElementById("blanqueo-clave-has-nota")?.checked;
      if (hasNota) document.getElementById("blanqueo-clave-nota")?.focus();
      else void saveClaveModal();
    }
  });
  document.getElementById("blanqueo-clave-has-nota")?.addEventListener("change", () => {
    syncClaveNotaField();
  });
  document.getElementById("blanqueo-clave-sugerida-btn")?.addEventListener("click", () => {
    void applySuggestedClave();
  });

  document.getElementById("blanqueo-rechazado-cancel")?.addEventListener("click", () => hideRechazadoModal());
  document.getElementById("blanqueo-rechazado-save")?.addEventListener("click", () => {
    void saveRechazadoModal();
  });
  document.getElementById("blanqueo-rechazado-overlay")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) hideRechazadoModal();
  });

  document.getElementById("blanqueo-mod-pop-close")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideModPop();
  });
  document.getElementById("blanqueo-aclaracion-pop-close")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideAclaracionPop();
  });
  document.getElementById("blanqueo-aclaracion-pop-copy")?.addEventListener("click", (e) => {
    e.preventDefault();
    void copyAclaracionPopText();
  });
  document.addEventListener("click", (e) => {
    if (e.target?.closest?.("#blanqueo-mod-pop") || e.target?.closest?.(".blanqueo-hab-pill")) return;
    if (
      e.target?.closest?.("#blanqueo-aclaracion-pop")
      || e.target?.closest?.(".blanqueo-clave-previa-pill")
      || e.target?.closest?.(".blanqueo-clave-nota-pill")
    ) return;
    hideModPop();
    hideAclaracionPop();
  });
  document.addEventListener("scroll", () => {
    hideModPop();
    hideAclaracionPop();
  }, true);

  const ctx = document.getElementById("blanqueo-ctx");
  ctx?.addEventListener("click", (e) => {
    e.stopPropagation();
    const btn = e.target.closest("[data-blanqueo-ctx]");
    if (!btn || btn.classList.contains("hidden")) return;
    const action = btn.getAttribute("data-blanqueo-ctx");
    hideCtx();
    void handleCtxAction(action);
  });

  document.addEventListener("click", () => hideCtx());
  document.addEventListener("scroll", () => hideCtx(), true);

  document.getElementById("blanqueo-clave-copy")?.addEventListener("click", () => {
    void copyClaveBlanqueo();
  });

  document.getElementById("blanqueo-portal")?.addEventListener("change", () => {
    syncTipoOptions("blanqueo-tipo", getFormPortal());
    syncClaveVisibility();
    syncModulosField();
  });
  document.getElementById("blanqueo-tipo")?.addEventListener("change", () => syncModulosField());
  document.getElementById("blanqueo-edit-portal")?.addEventListener("change", () => {
    syncTipoOptions("blanqueo-edit-tipo", getEditPortal());
    syncEditModulosField();
  });
  document.getElementById("blanqueo-edit-tipo")?.addEventListener("change", () => syncEditModulosField());

  document.getElementById("blanqueo-export")?.addEventListener("click", () => {
    void exportExcel();
  });
  document.getElementById("blanqueo-import-file")?.addEventListener("change", (e) => {
    const input = e.target;
    const file = input?.files?.[0];
    if (file) void importExcel(file);
    if (input) input.value = "";
  });

  document.addEventListener("st2:planillas-home", () => {
    listLoadGen += 1;
    hideCtx();
    hideEditModal();
    hideDeleteModal();
    hideClaveModal();
    const status = document.getElementById("blanqueo-status");
    if (status) {
      status.classList.add("hidden");
      status.textContent = "";
    }
  });

  syncSolicitanteBadge();
  syncTipoOptions("blanqueo-tipo", getFormPortal());
  syncClaveVisibility();
  syncModulosField();
  syncCorreoRows();
}

export async function openBlanqueoModule() {
  if (!canSeeBlanqueoModule()) return;
  void markBlanqueoAlertsSeenOnEnter();
  initBlanqueoModule();
  // Permisos desde cache; refresco en paralelo (no bloquea el listado).
  canConfirm = canConfirmBlanqueo();
  canLoad = canLoadBlanqueo();
  syncSolicitanteBadge();
  syncMineFilterVisibility();
  syncLoadFormVisibility();
  clearForm();
  monthFilterTouched = false;
  syncTipoOptions("blanqueo-tipo", getFormPortal());
  syncClaveVisibility();
  setStatus("Cargando solicitudes…");
  const flagsTask = refreshModuleFlags().then(() => {
    canConfirm = canConfirmBlanqueo();
    canLoad = canLoadBlanqueo();
    syncSolicitanteBadge();
    syncMineFilterVisibility();
    syncLoadFormVisibility();
  });
  await reloadList();
  void flagsTask;
  liveList.start({ immediate: false });
}

function ensureConfirmViewDefault() {
  if (!canConfirm) return;
  try {
    if (sessionStorage.getItem(PREVIEW_LIST_KEY) === null) {
      sessionStorage.setItem(PREVIEW_LIST_KEY, "1");
    }
  } catch { /* ignore */ }
}

function isPreviewConfirmListOnly() {
  if (!canConfirm) return false;
  try {
    const v = sessionStorage.getItem(PREVIEW_LIST_KEY);
    if (v === null || v === "") return true; // por defecto ON
    return v === "1";
  } catch {
    return true;
  }
}

function effectiveCanLoad() {
  if (isPreviewConfirmListOnly()) return false;
  // Confirmadores pueden abrir el form al desmarcar “Vista confirmador”.
  return canLoad || canConfirm;
}

function syncLoadFormVisibility() {
  ensureConfirmViewDefault();
  const showForm = effectiveCanLoad();
  const formPanel = document.querySelector(".blanqueo-form-panel");
  const formWrap = document.querySelector("#planillas-blanqueo .st2-form-side-wrap");
  if (formPanel) formPanel.classList.toggle("hidden", !showForm);
  if (formWrap) formWrap.classList.toggle("hidden", !showForm);
  if (!showForm) hideFormSideToast();

  const app = document.querySelector(".blanqueo-app");
  if (app) app.classList.toggle("blanqueo-list-only", !showForm);

  const previewWrap = document.getElementById("blanqueo-preview-confirm-wrap");
  const previewCheck = document.getElementById("blanqueo-preview-confirm");
  // Visible para todo confirmador (también en “ver como”).
  const showPreview = !!canConfirm;
  if (previewWrap) {
    previewWrap.classList.toggle("hidden", !showPreview);
    previewWrap.setAttribute("aria-hidden", showPreview ? "false" : "true");
  }
  if (previewCheck && showPreview) {
    previewCheck.checked = isPreviewConfirmListOnly();
  }
  syncClaveVisibility();
}

function syncSolicitanteBadge() {
  const badge = document.getElementById("blanqueo-user-badge");
  if (!badge) return;
  badge.classList.add("hidden");
  badge.hidden = true;
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = "";
}

function syncMineFilterVisibility() {
  const wrap = document.getElementById("blanqueo-filter-mine-wrap");
  const check = document.getElementById("blanqueo-filter-mine");
  if (!wrap) return;
  // Quien confirma (admin de blanqueo) siempre ve el listado completo.
  const show = !canConfirm;
  wrap.classList.toggle("hidden", !show);
  if (!show && check) {
    check.checked = false;
  } else if (show && check && check.dataset.userTouched !== "1") {
    check.checked = true;
  }
  syncConfirmToolsVisibility();
}

function syncConfirmToolsVisibility() {
  const exportBtn = document.getElementById("blanqueo-export");
  if (exportBtn) exportBtn.classList.toggle("hidden", !canConfirm);

  const importWrap = document.getElementById("blanqueo-import-wrap");
  if (importWrap) importWrap.classList.toggle("hidden", !isSt2SuperAdmin() || isViewingAsProfile());

  syncLoadFormVisibility();
}

function displayNameFromEmail(email) {
  const local = String(email || "").split("@")[0] || "";
  const parts = local.split(".").filter(Boolean);
  if (!parts.length) return email;
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

function currentEmail() {
  const viewAs = getViewAsProfile();
  if (viewAs?.email) return String(viewAs.email).trim().toLowerCase();
  return String(getPlanUserEmail() || "").trim().toLowerCase();
}

function isOwner(item) {
  return String(item?.solicitadoPorEmail || "").trim().toLowerCase() === currentEmail();
}

/** Pendiente = sin listo y sin aclaración. Ahí el solicitante puede editar/eliminar. */
function isPendingSolicitud(item) {
  return !item?.listo && !String(item?.aclaracion || "").trim();
}

function matchesEstadoFilter(item, estado, isUnverified) {
  const note = String(item?.aclaracion || "").trim();
  if (estado === "pending") return isUnverified(item);
  if (estado === "nota") return !!note;
  if (estado === "empty") return !note;
  return true;
}

function canOwnerMutate(item) {
  return isOwner(item) && isPendingSolicitud(item);
}

function setStatus(msg, isError = false) {
  const el = document.getElementById("blanqueo-status");
  if (!el) return;
  paintStatus(el, msg || "", { error: isError });
  el.classList.toggle("hidden", !msg);
  el.classList.toggle("is-error", !!isError && !!msg);
}

function clearFormFieldErrors(root = document.getElementById("planillas-blanqueo")) {
  root?.querySelectorAll(".st2-field-invalid").forEach((el) => {
    el.classList.remove("st2-field-invalid");
    el.removeAttribute("aria-invalid");
  });
}

function markFormFieldInvalid(el) {
  if (!el) return;
  el.classList.add("st2-field-invalid");
  el.setAttribute("aria-invalid", "true");
}

let formSideToastTimer = 0;

function hideFormSideToast() {
  const toast = document.getElementById("blanqueo-form-toast");
  const text = document.getElementById("blanqueo-form-toast-text");
  if (!toast) return;
  toast.classList.add("hidden");
  toast.setAttribute("hidden", "");
  toast.classList.remove("st2-form-side-toast--warn", "st2-form-side-toast--ok", "st2-form-side-toast--bad");
  if (text) text.textContent = "";
}

function showFormSideToast(message, tone = "warn", duration = 5200) {
  const toast = document.getElementById("blanqueo-form-toast");
  const text = document.getElementById("blanqueo-form-toast-text");
  const msg = String(message || "").trim();
  if (!toast || !text || !msg) return;

  window.clearTimeout(formSideToastTimer);
  toast.classList.remove("st2-form-side-toast--warn", "st2-form-side-toast--ok", "st2-form-side-toast--bad", "hidden");
  toast.classList.add(`st2-form-side-toast--${tone === "ok" || tone === "bad" ? tone : "warn"}`);
  toast.removeAttribute("hidden");
  text.textContent = msg;
  // Re-trigger entrada
  toast.style.animation = "none";
  void toast.offsetWidth;
  toast.style.animation = "";

  formSideToastTimer = window.setTimeout(() => hideFormSideToast(), Math.max(2200, Number(duration) || 5200));
}

function notifyFormIncomplete(message, focusEl) {
  const msg = String(message || "Completá los datos faltantes.").trim();
  setStatus(msg, true);
  showFormSideToast(msg, "warn");
  if (focusEl && typeof focusEl.focus === "function") {
    try {
      focusEl.focus({ preventScroll: false });
    } catch {
      focusEl.focus();
    }
    focusEl.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }
}

function clearForm({ keepCaso = false } = {}) {
  clearFormFieldErrors();
  hideFormSideToast();
  const portal = document.getElementById("blanqueo-portal");
  const caso = document.getElementById("blanqueo-caso");
  const cliente = document.getElementById("blanqueo-cliente");
  if (!keepCaso) {
    if (portal) portal.value = "OnBalance";
    if (caso) caso.value = "";
    if (cliente) cliente.value = "";
    syncTipoOptions("blanqueo-tipo", "OnBalance");
  }
  resetCorreoRows();
  clearModulosChecks("blanqueo-modulo");
  syncModulosField();
}

function resetCorreoRows() {
  const wrap = document.getElementById("blanqueo-correos");
  if (!wrap) return;
  wrap.innerHTML = `
    <div class="blanqueo-correo-row">
      <input id="blanqueo-correo" class="blanqueo-correo-input" type="email" autocomplete="off" spellcheck="false"/>
    </div>`;
  syncCorreoRows();
}

function addCorreoRow() {
  const wrap = document.getElementById("blanqueo-correos");
  if (!wrap) return;
  const row = document.createElement("div");
  row.className = "blanqueo-correo-row";
  row.innerHTML = `
    <input class="blanqueo-correo-input" type="email" autocomplete="off" spellcheck="false" placeholder="otro correo…"/>`;
  wrap.appendChild(row);
  syncCorreoRows();
  row.querySelector(".blanqueo-correo-input")?.focus();
}

function syncCorreoRows() {
  const wrap = document.getElementById("blanqueo-correos");
  if (!wrap) return;
  const rows = [...wrap.querySelectorAll(".blanqueo-correo-row")];
  rows.forEach((row, idx) => {
    const input = row.querySelector(".blanqueo-correo-input");
    if (input && idx === 0) input.id = "blanqueo-correo";
    else if (input) input.removeAttribute("id");

    row.querySelectorAll(".blanqueo-correo-add, .blanqueo-correo-remove").forEach((btn) => btn.remove());

    const isLast = idx === rows.length - 1;
    const canRemove = rows.length > 1;

    if (canRemove) {
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "blanqueo-correo-remove";
      removeBtn.title = "Quitar";
      removeBtn.setAttribute("aria-label", "Quitar correo");
      removeBtn.textContent = "−";
      row.appendChild(removeBtn);
    }

    if (isLast) {
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "blanqueo-correo-add";
      addBtn.title = "Agregar otro correo del mismo caso";
      addBtn.setAttribute("aria-label", "Agregar otro correo");
      addBtn.textContent = "+";
      row.appendChild(addBtn);
    }
  });
}

function collectCorreos() {
  const wrap = document.getElementById("blanqueo-correos");
  const inputs = wrap
    ? [...wrap.querySelectorAll(".blanqueo-correo-input")]
    : [document.getElementById("blanqueo-correo")].filter(Boolean);
  const seen = new Set();
  const list = [];
  for (const input of inputs) {
    const v = String(input?.value || "").trim().toLowerCase();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    list.push(String(input.value || "").trim());
  }
  return list;
}

function getFormPortal() {
  const value = document.getElementById("blanqueo-portal")?.value.trim() || "OnBalance";
  return PORTALES.includes(value) ? value : "OnBalance";
}

function getEditPortal() {
  const value = document.getElementById("blanqueo-edit-portal")?.value.trim() || "OnBalance";
  return PORTALES.includes(value) ? value : "OnBalance";
}

function tiposForPortal(portal) {
  return TIPOS_POR_PORTAL[portal] || TIPOS_POR_PORTAL.OnBalance;
}

function syncTipoOptions(selectId, portal, preferred = "") {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const tipos = tiposForPortal(portal);
  const current = preferred === "Blanqueo MFA" ? "Blanqueo + MFA" : (preferred || sel.value);
  sel.innerHTML = tipos
    .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
    .join("");
  sel.value = tipos.includes(current) ? current : tipos[0];
}

function isHabilitacionTipo(tipo) {
  return String(tipo || "").trim() === TIPO_HABILITACION;
}

function syncModulosField() {
  const show = getFormPortal() === "PortalCliente" && isHabilitacionTipo(document.getElementById("blanqueo-tipo")?.value);
  const field = document.getElementById("blanqueo-modulos-field");
  field?.classList.toggle("hidden", !show);
  field?.setAttribute("aria-hidden", show ? "false" : "true");
  if (!show) clearModulosChecks("blanqueo-modulo");
}

function syncEditModulosField(selected = null) {
  const show = getEditPortal() === "PortalCliente" && isHabilitacionTipo(document.getElementById("blanqueo-edit-tipo")?.value);
  const field = document.getElementById("blanqueo-edit-modulos-field");
  field?.classList.toggle("hidden", !show);
  field?.setAttribute("aria-hidden", show ? "false" : "true");
  if (!show) {
    clearModulosChecks("blanqueo-edit-modulo");
    return;
  }
  if (selected != null) setModulosChecks("blanqueo-edit-modulo", selected);
}

function clearModulosChecks(name) {
  document.querySelectorAll(`input[name="${name}"]`).forEach((el) => {
    el.checked = false;
  });
}

function setModulosChecks(name, raw) {
  const picked = parseModulos(raw);
  document.querySelectorAll(`input[name="${name}"]`).forEach((el) => {
    el.checked = picked.includes(el.value);
  });
}

function collectModulos(name) {
  return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map((el) => el.value);
}

function parseModulos(raw) {
  return String(raw || "")
    .split(/[|,\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatTipoCell(item) {
  const tipo = item.tipoSolicitud || "—";
  const shown = tipo === "Cambio de contraseña" ? "Contraseña" : tipo;
  if (!isHabilitacionTipo(tipo)) return escapeHtml(shown);
  const mods = parseModulos(item.modulosDetalle);
  if (!mods.length) return escapeHtml(tipo);
  const n = mods.length;
  const modsJson = escapeAttr(JSON.stringify(mods));
  return `<span class="blanqueo-hab-wrap"><button type="button" class="blanqueo-hab-pill" title="Clic para ver módulos" aria-label="Ver módulos a habilitar" aria-haspopup="dialog" data-blanqueo-mod-list="${modsJson}"><span class="blanqueo-hab-pill-label">Hab. módulos</span><span class="blanqueo-hab-pill-action" aria-hidden="true">ver</span></button><span class="blanqueo-hab-count" aria-hidden="true">${n}</span></span>`;
}

function hideModPop() {
  const pop = document.getElementById("blanqueo-mod-pop");
  if (!pop) return;
  pop.classList.add("hidden");
  pop.setAttribute("aria-hidden", "true");
}

/** position:fixed dentro de la tarjeta queda corrido: la animación de la vista arma un containing block. */
function placeFloat(el, x, y) {
  if (!el) return;
  if (el.parentElement !== document.body) document.body.appendChild(el);
  el.classList.remove("hidden");
  el.style.position = "fixed";
  el.style.zIndex = "4500";
  const pad = 8;
  const w = el.offsetWidth || 240;
  const h = el.offsetHeight || 140;
  const left = Math.min(Math.max(pad, x), Math.max(pad, window.innerWidth - w - pad));
  const top = Math.min(Math.max(pad, y), Math.max(pad, window.innerHeight - h - pad));
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

function showModPop(anchor, mods = []) {
  const pop = document.getElementById("blanqueo-mod-pop");
  const list = document.getElementById("blanqueo-mod-pop-list");
  if (!pop || !anchor) return;
  hideCtx();
  hideAclaracionPop();
  const items = Array.isArray(mods) ? mods : parseModulos(mods);
  if (list) {
    list.innerHTML = items.length
      ? items.map((m) => `<li>${escapeHtml(m)}</li>`).join("")
      : "<li>—</li>";
  }
  pop.classList.remove("hidden");
  pop.setAttribute("aria-hidden", "false");
  const rect = anchor.getBoundingClientRect();
  placeFloat(pop, rect.left, rect.bottom + 6);
}

function hideAclaracionPop() {
  const pop = document.getElementById("blanqueo-aclaracion-pop");
  if (!pop) return;
  pop.classList.add("hidden");
  pop.setAttribute("aria-hidden", "true");
}

function showAclaracionPop(anchor, detail) {
  const pop = document.getElementById("blanqueo-aclaracion-pop");
  const text = document.getElementById("blanqueo-aclaracion-pop-text");
  const copyBtn = document.getElementById("blanqueo-aclaracion-pop-copy");
  if (!pop || !anchor) return;
  hideCtx();
  hideModPop();
  if (text) text.textContent = detail || "—";
  if (copyBtn) {
    copyBtn.classList.remove("is-copied");
    copyBtn.setAttribute("data-copy-hint", "Copiar");
    copyBtn.textContent = "Copiar";
  }
  pop.classList.remove("hidden");
  pop.setAttribute("aria-hidden", "false");
  const rect = anchor.getBoundingClientRect();
  placeFloat(pop, rect.left, rect.bottom + 6);
  if (selectedId) void markBlanqueoObservationOpened(selectedId);
}

async function copyAclaracionPopText() {
  const text = document.getElementById("blanqueo-aclaracion-pop-text")?.textContent || "";
  const btn = document.getElementById("blanqueo-aclaracion-pop-copy");
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      btn.classList.add("is-copied");
      btn.textContent = "Copiado";
      btn.setAttribute("data-copy-hint", "Copiado");
      const prev = Number(btn.dataset.copyFlashTimer || 0);
      if (prev) window.clearTimeout(prev);
      btn.dataset.copyFlashTimer = String(window.setTimeout(() => {
        btn.classList.remove("is-copied");
        btn.textContent = "Copiar";
        btn.setAttribute("data-copy-hint", "Copiar");
        delete btn.dataset.copyFlashTimer;
      }, 1400));
    }
  } catch {
    setStatus(text, false);
  }
}

function syncDefaultClave(clave) {
  const value = String(clave || defaultClaveBlanqueo).trim();
  if (value) defaultClaveBlanqueo = value;
  syncClaveUi(value);
}

/** Contraseña sugerida arriba del listado: solo para quien confirma (la usa al blanquear). */
function syncClaveVisibility() {
  const hint = document.getElementById("blanqueo-clave-hint");
  if (!hint) return;
  const show = !!canConfirm;
  hint.classList.toggle("hidden", !show);
  hint.hidden = !show;
  hint.setAttribute("aria-hidden", show ? "false" : "true");
}

function syncClaveUi(clave) {
  const btn = document.getElementById("blanqueo-clave-copy");
  if (!btn) return;
  const value = String(clave || defaultClaveBlanqueo || "Sueldo.2027").trim() || "Sueldo.2027";
  btn.textContent = value;
  btn.dataset.clave = value;
  const sugerida = document.getElementById("blanqueo-clave-sugerida-btn");
  if (sugerida) {
    sugerida.textContent = value;
    sugerida.dataset.clave = value;
  }
  syncClaveVisibility();
}

async function copyClaveBlanqueo() {
  const btn = document.getElementById("blanqueo-clave-copy");
  const value = btn?.dataset.clave || btn?.textContent?.trim() || claveDefault();
  await copyText(value, {
    el: btn,
    attr: "data-copy-hint",
    copiedText: "Copiado",
    restoreText: "Clic para copiar",
  });
}

async function createSolicitud() {
  if (!effectiveCanLoad()) {
    notifyFormIncomplete("Tu perfil es solo listado: no podés cargar solicitudes.");
    return;
  }
  clearFormFieldErrors();
  const portal = getFormPortal();
  const casoEl = document.getElementById("blanqueo-caso");
  const clienteEl = document.getElementById("blanqueo-cliente");
  const tipoEl = document.getElementById("blanqueo-tipo");
  const nroCaso = casoEl?.value.trim() || "";
  const nroCliente = clienteEl?.value.trim() || "";
  const correos = collectCorreos();
  const tipoSolicitud = tipoEl?.value.trim() || "";
  const modulos = collectModulos("blanqueo-modulo");
  const correoInputs = [...document.querySelectorAll("#blanqueo-correos .blanqueo-correo-input")];

  const missing = [];
  if (!nroCaso) {
    missing.push("N° de caso");
    markFormFieldInvalid(casoEl);
  }
  if (!nroCliente) {
    missing.push("N° de cliente");
    markFormFieldInvalid(clienteEl);
  }
  if (!correos.length) {
    missing.push("correo");
    (correoInputs.length ? correoInputs : [document.getElementById("blanqueo-correo")]).forEach(markFormFieldInvalid);
  }
  if (missing.length) {
    const focusEl = !nroCaso ? casoEl : !nroCliente ? clienteEl : (correoInputs[0] || document.getElementById("blanqueo-correo"));
    notifyFormIncomplete(`Falta completar: ${missing.join(", ")}.`, focusEl);
    return;
  }
  if (!tiposForPortal(portal).includes(tipoSolicitud)) {
    markFormFieldInvalid(tipoEl);
    notifyFormIncomplete("Elegí un tipo de solicitud válido para esa plataforma.", tipoEl);
    return;
  }
  if (isHabilitacionTipo(tipoSolicitud) && !modulos.length) {
    const modWrap = document.getElementById("blanqueo-modulos-field");
    markFormFieldInvalid(modWrap);
    modWrap?.querySelectorAll('input[type="checkbox"]').forEach(markFormFieldInvalid);
    notifyFormIncomplete("Elegí al menos un módulo a habilitar.", modWrap?.querySelector("input") || modWrap);
    return;
  }

  setStatus(correos.length > 1 ? `Guardando ${correos.length} correos…` : "Guardando…");
  try {
    let ok = 0;
    for (const correo of correos) {
      const res = await planUserFetch("/api/planillas/blanqueo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal,
          nroCaso,
          nroCliente,
          correo,
          tipoSolicitud,
          modulosDetalle: isHabilitacionTipo(tipoSolicitud) ? modulos.join("|") : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.detail || `Error ${res.status}`);
      ok += 1;
    }
    // Caso cerrado: limpio todo el formulario para el próximo ingreso.
    clearForm();
    setStatus(ok === 1 ? "Solicitud agregada." : `${ok} solicitudes agregadas.`);
    showFormSideToast(
      ok === 1 ? "Solicitud agregada." : `${ok} solicitudes agregadas.`,
      "ok",
      3200,
    );
    scrollListToEndOnce = true;
    await reloadList();
    notifyBlanqueoChanged();
    document.getElementById("blanqueo-caso")?.focus();
  } catch (err) {
    const msg = err?.message || "No se pudo guardar.";
    setStatus(msg, true);
    showFormSideToast(msg, "bad");
  }
}

async function reloadList({ silent = false } = {}) {
  const gen = ++listLoadGen;
  try {
    const res = await planUserFetch("/api/planillas/blanqueo");
    if (gen !== listLoadGen) return;
    const data = await res.json().catch(() => ({}));
    if (gen !== listLoadGen) return;
    if (res.status === 429) {
      throw new Error("Demasiadas solicitudes (429). Esperá unos segundos y reabrí Blanqueo.");
    }
    if (!res.ok) throw new Error(data.error || data.detail || `Error ${res.status}`);
    const nextItems = (Array.isArray(data.items) ? data.items : [])
      .map(normalizeBlanqueoItem)
      .filter((item) => !pendingDeleteIds.has(item.id));
    const changed = listFingerprint(nextItems) !== listFingerprint(items);
    items = nextItems;
    applyEffectiveAccess(data);
    syncMineFilterVisibility();
    syncLoadFormVisibility();
    syncDefaultClave(data.claveBlanqueo);
    rebuildMonthOptions();
    if (!silent || changed) applyFilters();
  } catch (err) {
    if (gen !== listLoadGen) return;
    // No vaciar el listado si falló un refresh en background; solo avisar.
    if (!items.length) applyFilters();
    if (silent) return;
    const msg = String(err?.message || "");
    setStatus(
      msg.includes("429")
        ? "Cloudflare limitó las peticiones. Esperá 20–40 s y volvé a entrar."
        : (msg || "No se pudo cargar el listado."),
      true,
    );
  }
}

function listFingerprint(list) {
  return list.map((i) => `${i.id}:${i.listo ? 1 : 0}:${i.aclaracion || ""}:${i.confirmadoPorNombre || ""}`).join("|");
}

function isBlanqueoUiBusy() {
  if (editingId) return true;
  for (const id of ["blanqueo-edit-overlay", "blanqueo-note-overlay", "blanqueo-delete-overlay"]) {
    const el = document.getElementById(id);
    if (el && !el.classList.contains("hidden")) return true;
  }
  return false;
}

function flashCopied(el, { hintSelector, copiedText = "Copiado", restoreText = "Copiar", attr } = {}) {
  if (!el) return;
  el.classList.add("is-copied");
  if (attr) el.setAttribute(attr, copiedText);
  const hint = hintSelector ? el.querySelector(hintSelector) : null;
  if (hint) hint.textContent = copiedText;
  const prev = Number(el.dataset.copyFlashTimer || 0);
  if (prev) window.clearTimeout(prev);
  const timer = window.setTimeout(() => {
    el.classList.remove("is-copied");
    if (attr) el.setAttribute(attr, restoreText);
    if (hint) hint.textContent = restoreText;
    delete el.dataset.copyFlashTimer;
  }, 1600);
  el.dataset.copyFlashTimer = String(timer);
}

async function copyText(value, flash) {
  try {
    await navigator.clipboard.writeText(value);
    if (flash?.el) flashCopied(flash.el, flash);
    else setStatus("Copiado.");
  } catch {
    setStatus(String(value || ""), false);
  }
}

async function exportExcel() {
  if (!canConfirm) return;
  setStatus("Generando Excel…");
  try {
    const res = await planUserFetch("/api/planillas/blanqueo/export");
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || data.detail || `Error ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `blanqueo-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus("Excel exportado (solicitudes + resumen mensual).");
  } catch (err) {
    setStatus(err?.message || "No se pudo exportar.", true);
  }
}

async function importExcel(file) {
  if (!isSt2SuperAdmin() || !file) return;
  setStatus(`Importando ${file.name}…`);
  try {
    const form = new FormData();
    form.append("file", file);
    const res = await planUserFetch("/api/planillas/blanqueo/import", {
      method: "POST",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const details = Array.isArray(data.details) && data.details.length
        ? ` ${data.details.slice(0, 3).join(" · ")}`
        : "";
      throw new Error((data.error || data.detail || `Error ${res.status}`) + details);
    }
    await reloadList();
    const parts = [`Importadas ${data.inserted || 0}`];
    if (data.skippedDuplicates) parts.push(`${data.skippedDuplicates} ya existían`);
    if (Array.isArray(data.pendingAgents) && data.pendingAgents.length) {
      const names = data.pendingAgents.slice(0, 3).join(", ");
      const more = data.pendingAgents.length > 3 ? ` +${data.pendingAgents.length - 3}` : "";
      parts.push(`${data.pendingAgents.length} sin registro aún (${names}${more})`);
    }
    if (data.skippedErrors) parts.push(`${data.skippedErrors} con error`);
    setStatus(`${parts.join(" · ")}.`);
  } catch (err) {
    setStatus(err?.message || "No se pudo importar.", true);
  }
}

function rebuildMonthOptions() {
  const sel = document.getElementById("blanqueo-filter-month");
  if (!sel) return;

  const previous = String(sel.value || "").trim();
  const current = currentMonthKey();
  const keys = new Set();
  for (const item of items) {
    const key = monthKeyFromIso(item.fechaSolicitud);
    if (key) keys.add(key);
  }
  keys.add(current);

  const sorted = [...keys].sort((a, b) => b.localeCompare(a));
  sel.innerHTML = `<option value="all">Todos los meses</option>` +
    sorted.map((key) => {
      const [y, m] = key.split("-");
      const monthIdx = Number(m) - 1;
      const label = `${MONTHS[monthIdx] || m} ${y}`;
      return `<option value="${key}">${escapeHtml(label)}</option>`;
    }).join("");

  let next = current;
  if (monthFilterTouched) {
    next = previous || current;
    if (next !== "all" && !sorted.includes(next)) next = current;
  }

  sel.value = next;
  if (![...sel.options].some((o) => o.value === sel.value)) {
    sel.value = current;
  }
}

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthKeyFromIso(iso) {
  const raw = String(iso || "").trim();
  // Acepta yyyy-MM, yyyy-MM-dd y variantes con hora.
  const isoMatch = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[T\s].*)?/.exec(raw);
  if (isoMatch) {
    return `${isoMatch[1]}-${String(Number(isoMatch[2])).padStart(2, "0")}`;
  }
  const dmy = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(raw);
  if (dmy) {
    return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, "0")}`;
  }
  return "";
}

function normalizeBlanqueoItem(raw) {
  const src = raw || {};
  return {
    id: src.id ?? src.Id ?? 0,
    portal: src.portal ?? src.Portal ?? "PortalCliente",
    nroCaso: src.nroCaso ?? src.NroCaso ?? "",
    nroCliente: src.nroCliente ?? src.NroCliente ?? "",
    correo: src.correo ?? src.Correo ?? "",
    fechaSolicitud: src.fechaSolicitud ?? src.FechaSolicitud ?? "",
    fechaCreacion: src.fechaCreacion ?? src.FechaCreacion ?? "",
    solicitadoPorEmail: src.solicitadoPorEmail ?? src.SolicitadoPorEmail ?? "",
    solicitadoPorNombre: src.solicitadoPorNombre ?? src.SolicitadoPorNombre ?? "",
    tipoSolicitud: src.tipoSolicitud ?? src.TipoSolicitud ?? "",
    modulosDetalle: src.modulosDetalle ?? src.ModulosDetalle ?? null,
    listo: !!(src.listo ?? src.Listo),
    aclaracion: src.aclaracion ?? src.Aclaracion ?? null,
    confirmadoPorNombre: src.confirmadoPorNombre ?? src.ConfirmadoPorNombre ?? null,
  };
}

function alertTargetIdSet() {
  return new Set(getBlanqueoAlertTargets().map((alert) => Number(alert.solicitudId || alert.id) || 0));
}

function getFilteredItems() {
  const month = document.getElementById("blanqueo-filter-month")?.value || "all";
  const portal = document.getElementById("blanqueo-filter-portal")?.value || "all";
  const q = String(document.getElementById("blanqueo-search")?.value || "").trim().toLowerCase();
  const estado = document.getElementById("blanqueo-filter-estado")?.value || "all";
  const onlyMine = !canConfirm && !!document.getElementById("blanqueo-filter-mine")?.checked;
  const me = currentEmail();
  const pinned = alertTargetIdSet();
  const outsideMonth = [];

  const filtered = items.filter((item) => {
    const isAlert = pinned.has(Number(item.id));
    if (!isAlert && onlyMine && String(item.solicitadoPorEmail || "").trim().toLowerCase() !== me) return false;
    if (!isAlert && !matchesEstadoFilter(item, estado, (row) => !row?.listo && !isRejectedState(row?.aclaracion))) return false;
    if (!isAlert && portal !== "all" && (item.portal || "PortalCliente") !== portal) return false;
    if (month !== "all" && monthKeyFromIso(item.fechaSolicitud) !== month) {
      if (isAlert) outsideMonth.push(item);
      return false;
    }
    if (q) {
      const hay = [
        item.correo,
        item.nroCaso,
        item.nroCliente,
        item.solicitadoPorNombre,
        item.aclaracion,
        item.tipoSolicitud,
        item.modulosDetalle,
        portalLabel(item.portal),
      ].map((x) => String(x || "").toLowerCase()).join(" ");
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.outsideMonth = outsideMonth;
  if (outsideMonth.length) filtered.unshift(...outsideMonth);

  const dir = fechaSortDir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const pa = pinned.has(Number(a.id)) ? 0 : 1;
    const pb = pinned.has(Number(b.id)) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const fa = String(a.fechaSolicitud || "");
    const fb = String(b.fechaSolicitud || "");
    if (fa !== fb) return fa < fb ? -dir : dir;
    // Dentro del mismo día: por hora de carga / id → lo más nuevo al final en asc.
    const ca = String(a.fechaCreacion || "");
    const cb = String(b.fechaCreacion || "");
    if (ca && cb && ca !== cb) return ca < cb ? -dir : dir;
    return ((a.id || 0) - (b.id || 0)) * dir;
  });
  return filtered;
}

function syncFechaSortHeader() {
  const th = document.getElementById("blanqueo-th-fecha");
  if (!th) return;
  const mark = th.querySelector(".blanqueo-sort-mark");
  const desc = fechaSortDir === "desc";
  th.setAttribute("aria-sort", desc ? "descending" : "ascending");
  th.title = desc
    ? "Lo más nuevo arriba — clic para invertir"
    : "Lo más antiguo arriba — clic para invertir";
  if (mark) mark.textContent = desc ? "↓" : "↑";
}

function applyFilters() {
  const filtered = getFilteredItems();
  const outside = filtered.outsideMonth || [];
  renderTable(filtered);
  const count = document.getElementById("blanqueo-count");
  if (count) count.textContent = filtered.length ? `(${filtered.length})` : "";
  syncMonthStat(filtered);
  const statusEl = document.getElementById("blanqueo-status");
  if (statusEl && !statusEl.classList.contains("is-error")) {
    const base = filtered.length ? `${filtered.length} solicitud(es).` : "Sin solicitudes con ese filtro.";
    const extra = outside.length === 1
      ? " El aviso está arriba: es de otro mes."
      : outside.length > 1
        ? ` ${outside.length} avisos están arriba: son de otro mes.`
        : "";
    setStatus(`${base}${extra}`);
  }
}

function syncMonthStat(filtered) {
  const el = document.getElementById("blanqueo-month-stat");
  if (!el) return;
  const list = Array.isArray(filtered) ? filtered : getFilteredItems();
  const monthSel = document.getElementById("blanqueo-filter-month")?.value || "all";
  const prefix = monthSel === "all" ? "Todos los meses" : monthLabelFromKey(monthSel);
  const n = list.length;
  const listos = list.filter((item) => item.listo).length;
  const noReg = list.filter((item) => isRejectedState(item.aclaracion)).length;
  const total = n === 1 ? `${prefix}: 1 blanqueo` : `${prefix}: ${n} blanqueos`;
  const listosTxt = listos === 1 ? "1 listo" : `${listos} listos`;
  const noRegTxt = noReg === 1 ? "1 no registrado" : `${noReg} no registrados`;
  el.textContent = `${total} · ${listosTxt} · ${noRegTxt}`;
  el.title = monthSel === "all"
    ? "Totales con el filtro actual (todos los meses)"
    : `Cantidad en ${prefix} con el filtro actual`;
}

function monthLabelFromKey(key) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(key || ""));
  if (!m) return key;
  const idx = Number(m[2]) - 1;
  return `${MONTHS[idx] || m[2]} ${m[1]}`;
}

function renderTable(filtered) {
  const tbody = document.getElementById("blanqueo-table-body");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!filtered.length) {
    const row = document.createElement("tr");
    row.className = "plan-gestor-empty-row";
    row.innerHTML = `<td colspan="10">No hay solicitudes con ese filtro.</td>`;
    tbody.appendChild(row);
    return;
  }

  for (const item of filtered) {
    tbody.appendChild(buildRow(item));
  }

  if (scrollListToEndOnce && fechaSortDir === "desc") {
    scrollListToEndOnce = false;
    const wrap = document.querySelector(".blanqueo-table-wrap");
    if (wrap) requestAnimationFrame(() => { wrap.scrollTop = 0; });
  } else if (scrollListToEndOnce) {
    scrollListToEndOnce = false;
    const wrap = document.querySelector(".blanqueo-table-wrap");
    if (wrap) requestAnimationFrame(() => { wrap.scrollTop = wrap.scrollHeight; });
  }
}

const ROW_INTERACTIVE_SELECTOR = "[data-blanqueo-copy-mail], [data-blanqueo-copy-cliente], [data-blanqueo-copy-caso], [data-blanqueo-copy-clave], [data-blanqueo-owner], .blanqueo-hab-pill, .blanqueo-clave-previa-pill, .blanqueo-clave-nota-pill, .blanqueo-obs-pill";

function buildRow(item) {
  const row = document.createElement("tr");
  if (selectedId === item.id) row.classList.add("selected");
  if (alertTargetIdSet().has(Number(item.id))) {
    row.classList.add("blanqueo-row-alert");
    row.title = "Este es el aviso del numerito";
  }
  row.classList.add(portalRowClass(item.portal));
  const hasAclaracion = !!String(item.aclaracion || "").trim();
  const noReg = isRejectedState(item.aclaracion) && !item.listo;
  if (noReg) row.classList.add("blanqueo-row-noreg");
  else if (item.listo && hasAclaracion && !isActivacionAutoNote(item.aclaracion)) row.classList.add("blanqueo-row-listo-nota");
  else if (item.listo) row.classList.add("blanqueo-row-listo");
  else if (hasAclaracion) row.classList.add("blanqueo-row-aclaracion");

  const mailCell = canConfirm
    ? `<td class="blanqueo-col-correo">
        <button type="button" class="blanqueo-mail-copy" data-blanqueo-copy-mail="${escapeHtml(item.correo)}" title="Clic para copiar el correo">
          <span class="blanqueo-mail-copy-icon" aria-hidden="true">📋</span>
          <span class="blanqueo-mail-copy-text">${escapeHtml(item.correo)}</span>
          <span class="blanqueo-mail-copy-hint" aria-hidden="true">copiar</span>
        </button>
      </td>`
    : `<td class="blanqueo-col-correo" title="${escapeHtml(item.correo)}">${escapeHtml(item.correo)}</td>`;

  const clienteCell = (canConfirm && String(item.nroCliente || "").trim())
    ? `<td class="blanqueo-col-cliente">
        <button type="button" class="blanqueo-mail-copy" data-blanqueo-copy-cliente="${escapeHtml(item.nroCliente)}" title="Clic para copiar el n° de cliente">
          <span class="blanqueo-mail-copy-text">${escapeHtml(item.nroCliente)}</span>
          <span class="blanqueo-mail-copy-hint" aria-hidden="true">copiar</span>
        </button>
      </td>`
    : `<td class="blanqueo-col-cliente">${escapeHtml(item.nroCliente || "—")}</td>`;

  const casoCell = (canConfirm && String(item.nroCaso || "").trim())
    ? `<td class="blanqueo-col-caso">
        <button type="button" class="blanqueo-mail-copy" data-blanqueo-copy-caso="${escapeHtml(item.nroCaso)}" title="Clic para copiar el n° de caso">
          <span class="blanqueo-mail-copy-text">${escapeHtml(item.nroCaso)}</span>
          <span class="blanqueo-mail-copy-hint" aria-hidden="true">copiar</span>
        </button>
      </td>`
    : `<td class="blanqueo-col-caso">${escapeHtml(item.nroCaso || "—")}</td>`;

  const estadoAclaracionCells = `<td class="blanqueo-col-listo">${formatEstadoCell(item)}</td>
    <td class="blanqueo-col-aclaracion">${formatAclaracionCell(item)}</td>`;

  row.innerHTML = `
    <td class="blanqueo-col-fecha" title="${escapeHtml(item.fechaSolicitud || "")}">${escapeHtml(formatFecha(item.fechaSolicitud))}</td>
    ${casoCell}
    ${clienteCell}
    ${mailCell}
    <td class="blanqueo-col-solicitante">${escapeHtml(item.solicitadoPorNombre || item.solicitadoPorEmail || "")}</td>
    <td class="blanqueo-col-portal" title="${escapeHtml(portalLabel(item.portal))}">
      <span class="blanqueo-portal-chip" data-portal="${escapeAttr(portalKey(item.portal))}">
        <span class="blanqueo-portal-chip-mark" aria-hidden="true">${escapeHtml(portalMark(item.portal))}</span>
        <span class="blanqueo-portal-chip-label">${escapeHtml(portalShort(item.portal))}</span>
      </span>
    </td>
    <td class="blanqueo-col-tipo">${formatTipoCell(item)}</td>
    ${estadoAclaracionCells}
    <td class="blanqueo-col-confirmado" title="${escapeAttr(item.confirmadoPorNombre || "")}">${formatGestionadoPorCell(item)}</td>
  `;

  row.querySelector(".blanqueo-hab-pill")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    let mods = [];
    try {
      mods = JSON.parse(btn.getAttribute("data-blanqueo-mod-list") || "[]");
    } catch {
      mods = [];
    }
    showModPop(btn, mods);
  });

  row.querySelectorAll(".blanqueo-clave-previa-pill, .blanqueo-clave-nota-pill, .blanqueo-obs-pill").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectedId = item.id;
      const btn = e.currentTarget;
      showAclaracionPop(btn, btn.getAttribute("data-blanqueo-aclaracion-detail") || "");
    });
  });

  row.querySelector(".blanqueo-col-aclaracion .blanqueo-pill")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    selectedId = item.id;
    const pill = e.currentTarget;
    const detail = pill.getAttribute("title") || pill.textContent || "";
    showAclaracionPop(pill, detail);
  });

  row.querySelector("[data-blanqueo-copy-cliente]")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const cliente = btn.getAttribute("data-blanqueo-copy-cliente") || item.nroCliente;
    void copyText(cliente, {
      el: btn,
      hintSelector: ".blanqueo-mail-copy-hint",
      copiedText: "copiado",
      restoreText: "copiar",
    });
  });

  row.querySelector("[data-blanqueo-copy-caso]")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const caso = btn.getAttribute("data-blanqueo-copy-caso") || item.nroCaso;
    void copyText(caso, {
      el: btn,
      hintSelector: ".blanqueo-mail-copy-hint",
      copiedText: "copiado",
      restoreText: "copiar",
    });
  });

  row.querySelectorAll("[data-blanqueo-owner]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectedId = item.id;
      void handleCtxAction(btn.getAttribute("data-blanqueo-owner"));
    });
  });

  row.querySelector("[data-blanqueo-copy-mail]")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const mail = btn.getAttribute("data-blanqueo-copy-mail") || item.correo;
    void copyText(mail, {
      el: btn,
      hintSelector: ".blanqueo-mail-copy-hint",
      copiedText: "copiado",
      restoreText: "copiar",
    });
  });

  row.querySelector("[data-blanqueo-copy-clave]")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const clave = btn.getAttribute("data-blanqueo-copy-clave") || claveDefault();
    const action = btn.querySelector(".blanqueo-clave-pill-action");
    void copyText(clave, {
      el: btn,
      hintSelector: ".blanqueo-clave-pill-action",
      copiedText: "Copiado",
      restoreText: "Copiar",
    });
    if (action) action.textContent = "Copiado";
  });

  row.addEventListener("click", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest(ROW_INTERACTIVE_SELECTOR)) return;
    selectedId = item.id;
    applyFilters();
  });

  row.addEventListener("dblclick", (e) => {
    e.preventDefault();
    if (e.target.closest(ROW_INTERACTIVE_SELECTOR)) return;
    selectedId = item.id;
    applyFilters();
    if (!canConfirm) return;
    void toggleListoByDoubleClick(item);
  });

  row.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    selectedId = item.id;
    applyFilters();
    showCtx(e.clientX, e.clientY, item);
  });

  return row;
}

async function toggleListoByDoubleClick(item) {
  try {
    if (item.listo) {
      await patchItem(item.id, { listo: false });
      setStatus("Se quitó el listo.");
      await reloadList();
      notifyBlanqueoChanged();
      document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
        detail: { expression: "thinking", ms: 2800 },
      }));
      return;
    }
    await startListoFlow(item);
  } catch (err) {
    setStatus(err?.message || "No se pudo actualizar.", true);
    document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
      detail: { expression: "mad", ms: 3200 },
    }));
  }
}

/** Hab. módulos / MFA: listo directo. Blanqueo de claves: pide contraseña (+ aclaración opcional). */
async function startListoFlow(item) {
  if (!item) return;
  if (needsClaveOnListo(item)) {
    openClaveModal(item);
    return;
  }
  await patchItem(item.id, { listo: true, clearAclaracion: true });
  setStatus(isHabilitacionTipo(item.tipoSolicitud) ? "Habilitación marcada como lista." : "Marcado como listo.");
  document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
    detail: { expression: "happy", ms: 2800 },
  }));
  await reloadList();
  notifyBlanqueoChanged();
}

function needsClaveOnListo(item) {
  if (isHabilitacionTipo(item?.tipoSolicitud)) return false;
  return isBlanqueoConClave(item);
}

function portalLabel(portal) {
  if (portal === "OnBalance") return "On Balance";
  if (portal === "Onvio") return "ONVIO";
  return "Portal Cliente";
}

function portalKey(portal) {
  if (portal === "OnBalance") return "onbalance";
  if (portal === "Onvio") return "onvio";
  return "cliente";
}

function portalRowClass(portal) {
  if (portal === "OnBalance") return "blanqueo-portal-onbalance";
  if (portal === "Onvio") return "blanqueo-portal-onvio";
  return "blanqueo-portal-cliente";
}

function isPortalCliente(portal) {
  return String(portal || "") === "PortalCliente";
}

const ACTIVACION_CORREO_NOTA = "El usuario deberá terminar de activar la cuenta desde su correo";

function isActivacionAutoNote(text) {
  return String(text || "").trim() === ACTIVACION_CORREO_NOTA;
}

/** Marca corta dentro del chip (forma/lectura distinta entre productos). */
function portalMark(portal) {
  if (portal === "OnBalance") return "OB";
  if (portal === "Onvio") return "OV";
  return "PC";
}

function portalShort(portal) {
  if (portal === "OnBalance") return "On Balance";
  if (portal === "Onvio") return "ONVIO";
  return "Portal";
}

function formatFecha(iso) {
  const raw = String(iso || "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return raw || "—";
  const day = Number(m[3]);
  const month = MONTHS[Number(m[2]) - 1] || m[2];
  const year = Number(m[1]);
  const nowY = new Date().getFullYear();
  // Compacto: 13-ago · si es otro año, 13-ago-25
  if (year === nowY) return `${day}-${month}`;
  return `${day}-${month}-${String(year).slice(-2)}`;
}

function claveDefault() {
  return String(defaultClaveBlanqueo || "Sueldo.2027").trim() || "Sueldo.2027";
}

/** Lo que se usaba antes de pasar la sugerida a Sueldo.2027. Los listos viejos no guardaban la clave. */
const CLAVE_HISTORICA = "Sueldo.2026";

function isBlanqueoConClave(item) {
  const t = String(item?.tipoSolicitud || "");
  // On Balance / ONVIO: Blanqueo (+ MFA). Portal Cliente: Cambio de contraseña.
  return /blanqueo/i.test(t) || /cambio\s+de\s+contrase[nñ]a/i.test(t);
}

/** Detalle libre tras "Rechazado --- …" (misma forma que borrado). */
function rechazoDetalle(aclaracion) {
  const raw = String(aclaracion || "").trim();
  if (!raw || !isIncorrecto(raw)) return "";
  if (raw.includes("---")) return raw.slice(raw.indexOf("---") + 3).trim();
  return raw.replace(/^(rechazado|incorrecto)\s*[:·-]?\s*/i, "").trim();
}

function formatObservacionPill(detail) {
  const text = String(detail || "").trim();
  if (!text) return "";
  const tip = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  return `<button type="button" class="blanqueo-obs-pill" title="${escapeAttr(tip)}" aria-label="Ver observación" aria-haspopup="dialog" data-blanqueo-aclaracion-detail="${escapeAttr(text)}"><span class="blanqueo-obs-pill-label">Ver observación</span></button>`;
}

const BLANQUEO_CLAVE_PREVIA = "Sueldo.20261";

/** Separador interno clave + aclaración (un solo campo en API). */
const BLANQUEO_NOTA_SEP = "\n---nota---\n";

function packClaveAclaracion(clave, nota) {
  const c = String(clave || "").trim();
  const n = String(nota || "").trim();
  if (!c) return n;
  if (!n) return c;
  return `${c}${BLANQUEO_NOTA_SEP}${n}`;
}

function unpackClaveAclaracion(raw) {
  const t = String(raw || "").trim();
  if (!t) return { clave: "", nota: "" };
  if (isRejectedState(t) || isActivacionAutoNote(t)) return { clave: "", nota: t };
  const i = t.indexOf(BLANQUEO_NOTA_SEP);
  if (i >= 0) {
    return { clave: t.slice(0, i).trim(), nota: t.slice(i + BLANQUEO_NOTA_SEP.length).trim() };
  }
  if (aclaracionTieneClavePrevia(t)) return { clave: t, nota: "" };
  if (looksLikeClaveOnly(t)) return { clave: t, nota: "" };
  return { clave: "", nota: t };
}

/** Pastilla con la clave: punteada, “Copiar” al hover, clic copia. */
function formatClaveCopyPill(clave, title = "Clic para copiar la clave", { custom = false, bubble = false, soft = false } = {}) {
  const value = String(clave || "").trim();
  if (!value) return "";
  const isCustom = custom || value.toLowerCase() !== claveDefault().toLowerCase();
  const cls = bubble
    ? `blanqueo-clave-pill blanqueo-clave-bubble${soft ? " blanqueo-clave-bubble--soft" : ""}`
    : isCustom
      ? "blanqueo-clave-pill blanqueo-clave-pill--custom"
      : "blanqueo-clave-pill";
  return `<button type="button" class="${cls}" data-blanqueo-copy-clave="${escapeHtml(value)}" title="${escapeHtml(title)}" aria-label="Copiar clave ${escapeHtml(value)}">
    <code class="blanqueo-clave-pill-label">${escapeHtml(value)}</code>
    <span class="blanqueo-clave-pill-action" aria-hidden="true">Copiar</span>
  </button>`;
}

/** Clave arriba + “Ver observación” abajo (misma pastilla que el rechazo). */
function formatClaveConNotaPill(clave, nota) {
  const pass = String(clave || "").trim();
  const detail = String(nota || "").trim();
  if (!pass || !detail) return "";
  const passPill = formatClaveCopyPill(pass, "Clic para copiar la contraseña", { bubble: true, soft: true });
  const obsPill = formatObservacionPill(detail);
  if (!passPill || !obsPill) return passPill || obsPill || "";
  return `<div class="blanqueo-aclaracion-stack">${passPill}${obsPill}</div>`;
}

/** Clave “sola” (Sueldo.07612) vs aclaración libre (“ya estaba aceptado”, “Sueldo.2027 Sin MFA”). */
function looksLikeClaveOnly(text) {
  const t = String(text || "").trim();
  if (!t) return false;
  if (/^sueldo\.\d+$/i.test(t)) return true;
  if (/\s/.test(t)) return false;
  return /^[A-Za-z0-9._@-]{4,48}$/.test(t);
}

function aclaracionTieneClavePrevia(aclaracion) {
  return String(aclaracion || "").toLowerCase().includes(BLANQUEO_CLAVE_PREVIA.toLowerCase());
}

function aclaracionPreviaDetalle(aclaracion) {
  const real = String(aclaracion || "").trim();
  if (!real || real.toLowerCase() === BLANQUEO_CLAVE_PREVIA.toLowerCase()) {
    return "Ya fue blanqueada anteriormente con esta clave.";
  }
  return real;
}

function formatClavePreviaPill(aclaracion) {
  const detail = aclaracionPreviaDetalle(aclaracion);
  const tip = "Clic para ver la aclaración";
  return `<button type="button" class="blanqueo-clave-previa-pill" title="${escapeAttr(tip)}" aria-label="Ver aclaración de ${escapeAttr(BLANQUEO_CLAVE_PREVIA)}" aria-haspopup="dialog" data-blanqueo-aclaracion-detail="${escapeAttr(detail)}"><span class="blanqueo-clave-previa-pill-label">${escapeHtml(BLANQUEO_CLAVE_PREVIA)}</span><span class="blanqueo-clave-previa-pill-action" aria-hidden="true">ver</span></button>`;
}

function formatAclaracionCell(item) {
  const aclaracion = String(item.aclaracion || "").trim();
  if (aclaracion) {
    if (isIncorrecto(aclaracion)) {
      return formatObservacionPill(rechazoDetalle(aclaracion)) || "—";
    }
    if (isNoRegistrado(aclaracion)) return "—";
    if (aclaracionTieneClavePrevia(aclaracion)) {
      return formatClavePreviaPill(aclaracion);
    }
    if (isActivacionAutoNote(aclaracion)) {
      return `<span class="blanqueo-pill blanqueo-pill-clave-style" title="${escapeHtml(aclaracion)}">${escapeHtml(aclaracion)}</span>`;
    }
    const packed = unpackClaveAclaracion(aclaracion);
    if (packed.clave && packed.nota) {
      return formatClaveConNotaPill(packed.clave, packed.nota) || "—";
    }
    if (packed.clave) {
      return formatClaveCopyPill(packed.clave, "Clic para copiar la contraseña", { bubble: true, soft: true }) || "—";
    }
    if (packed.nota) {
      return formatClaveCopyPill(packed.nota, "Clic para copiar la aclaración", { custom: true })
        || `<span class="blanqueo-pill note" title="${escapeHtml(packed.nota)}">${escapeHtml(packed.nota)}</span>`;
    }
  }
  // Histórico: listo sin texto guardado. Esas filas son anteriores a la sugerida vigente.
  if (item?.listo && isBlanqueoConClave(item)) {
    return formatClaveCopyPill(CLAVE_HISTORICA, "Clave histórica · clic para copiar", { bubble: true, soft: true }) || "—";
  }
  return "—";
}

function formatGestionadoPorCell(item) {
  const nombre = String(item.confirmadoPorNombre || "").trim();
  const gestionado = !!item?.listo || !!String(item?.aclaracion || "").trim();
  if (!gestionado) return "—";
  return escapeHtml(nombre || "—");
}

function formatEstadoCell(item) {
  const aclaracion = String(item.aclaracion || "").trim();
  if (item.listo) {
    const packed = unpackClaveAclaracion(aclaracion);
    if (packed.clave && packed.nota) {
      return '<span class="blanqueo-pill ok-note" title="Listo con aclaración">Listo · nota</span>';
    }
    if (packed.clave || (aclaracion && looksLikeClaveOnly(aclaracion))) {
      return '<span class="blanqueo-pill ok" title="Listo con contraseña">Listo · clave</span>';
    }
    if (aclaracion && !isActivacionAutoNote(aclaracion) && !looksLikeClaveOnly(aclaracion) && !packed.clave) {
      return '<span class="blanqueo-pill ok-note" title="Listo + Aclaración">Listo · nota</span>';
    }
    return '<span class="blanqueo-pill ok">Listo</span>';
  }
  if (isIncorrecto(aclaracion)) {
    return '<span class="blanqueo-pill bad" title="Rechazado">Rechazado</span>';
  }
  if (isNoRegistrado(aclaracion)) {
    return '<span class="blanqueo-pill bad" title="No registrado">No registrado</span>';
  }
  if (!aclaracion) {
    const pending = '<span class="blanqueo-estado-pending" title="Pendiente de confirmación" aria-label="Pendiente">⏳</span>';
    // Editar/Eliminar fuera del menú contextual: íconos en pendientes (dueño o confirmador).
    if (!(canOwnerMutate(item) || (canConfirm && isPendingSolicitud(item)))) return pending;
    return `<span class="blanqueo-owner-actions">${pending}
      <button type="button" class="blanqueo-owner-btn" data-blanqueo-owner="editar" title="Editar solicitud pendiente" aria-label="Editar solicitud">✏️</button>
      <button type="button" class="blanqueo-owner-btn blanqueo-owner-btn--del" data-blanqueo-owner="eliminar" title="Eliminar solicitud pendiente" aria-label="Eliminar solicitud">🗑️</button>
    </span>`;
  }
  return '<span class="blanqueo-pill note" title="Con aclaración">Nota</span>';
}

function showCtx(x, y, item) {
  const menu = document.getElementById("blanqueo-ctx");
  if (!menu) return;

  const confirm = canConfirm;
  const canMutate = confirm || isOwner(item);
  if (!confirm && !canMutate) {
    menu.classList.add("hidden");
    return;
  }

  const listoHint = menu.querySelector('[data-blanqueo-ctx="listo"] .st2-ctx-copy small');
  if (listoHint) {
    listoHint.textContent = needsClaveOnListo(item)
      ? "Contraseña y/o aclaración"
      : isHabilitacionTipo(item?.tipoSolicitud)
        ? "Marca el proceso listo"
        : "Confirmar proceso";
  }

  menu.querySelectorAll("[data-blanqueo-ctx]").forEach((btn) => {
    const action = btn.getAttribute("data-blanqueo-ctx");
    let show = false;
    if (action === "listo" || action === "incorrecto" || action === "unlisto") {
      if (!confirm) show = false;
      else if (action === "listo") show = true;
      else if (action === "incorrecto") show = !item?.listo;
      else if (action === "unlisto") show = !!item?.listo;
    } else if (action === "editar" || action === "eliminar") {
      show = canMutate;
    }
    btn.classList.toggle("hidden", !show);
  });

  const showUnlisto = confirm && !!item?.listo;
  const showReject = confirm && !item?.listo;
  const showMutate = canMutate;
  menu.querySelectorAll("hr").forEach((hr) => {
    if (hr.classList.contains("blanqueo-ctx-hr-unlisto")) {
      hr.classList.toggle("hidden", !showUnlisto);
    } else if (hr.classList.contains("blanqueo-ctx-hr-mutate")) {
      hr.classList.toggle("hidden", !(confirm && showMutate));
    } else {
      hr.classList.toggle("hidden", !showReject);
    }
  });

  const anyVisible = [...menu.querySelectorAll("[data-blanqueo-ctx]")].some((b) => !b.classList.contains("hidden"));
  if (!anyVisible) {
    menu.classList.add("hidden");
    return;
  }

  menu.classList.remove("hidden");
  placeFloat(menu, x, y);
}

function hideCtx() {
  document.getElementById("blanqueo-ctx")?.classList.add("hidden");
}

async function handleCtxAction(action) {
  if (!selectedId) return;
  const item = items.find((x) => x.id === selectedId);
  if (!item) return;

  try {
    // Editar/Eliminar: solo desde íconos de fila (pendientes), no desde el menú contextual.
    if (action === "editar") {
      if (!canConfirm && !isOwner(item)) {
        setStatus("No podés editar esta solicitud.", true);
        return;
      }
      openEditModal(item);
      return;
    }
    if (action === "eliminar") {
      if (!canConfirm && !isOwner(item)) {
        setStatus("No podés eliminar esta solicitud.", true);
        return;
      }
      openDeleteModal(item);
      return;
    }
    if (action === "listo") {
      await startListoFlow(item);
      return;
    }
    if (action === "incorrecto") {
      openRechazadoModal(item);
      return;
    }
    if (action === "unlisto") {
      await patchItem(selectedId, { listo: false, clearAclaracion: true });
      document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
        detail: { expression: "thinking", ms: 2400 },
      }));
    } else {
      return;
    }
    setStatus("Actualizado.");
    await reloadList();
    notifyBlanqueoChanged();
  } catch (err) {
    setStatus(err?.message || "No se pudo actualizar.", true);
    document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
      detail: { expression: "mad", ms: 3200 },
    }));
  }
}

function openEditModal(item) {
  editingId = item.id;
  const overlay = document.getElementById("blanqueo-edit-overlay");
  const portal = document.getElementById("blanqueo-edit-portal");
  const caso = document.getElementById("blanqueo-edit-caso");
  const cliente = document.getElementById("blanqueo-edit-cliente");
  const correo = document.getElementById("blanqueo-edit-correo");
  const portalValue = PORTALES.includes(item.portal) ? item.portal : "OnBalance";
  if (portal) portal.value = portalValue;
  if (caso) caso.value = item.nroCaso || "";
  if (cliente) cliente.value = item.nroCliente || "";
  if (correo) correo.value = item.correo || "";
  syncTipoOptions("blanqueo-edit-tipo", portalValue, item.tipoSolicitud || "");
  syncEditModulosField(item.modulosDetalle || "");
  overlay?.classList.remove("hidden");
  overlay?.setAttribute("aria-hidden", "false");
  caso?.focus();
}

function hideEditModal() {
  editingId = null;
  const overlay = document.getElementById("blanqueo-edit-overlay");
  overlay?.classList.add("hidden");
  overlay?.setAttribute("aria-hidden", "true");
}

async function saveEdit() {
  if (!editingId) return;
  const portal = getEditPortal();
  const nroCaso = document.getElementById("blanqueo-edit-caso")?.value.trim() || "";
  const nroCliente = document.getElementById("blanqueo-edit-cliente")?.value.trim() || "";
  const correo = document.getElementById("blanqueo-edit-correo")?.value.trim() || "";
  const tipoSolicitud = document.getElementById("blanqueo-edit-tipo")?.value.trim() || "";
  const modulos = collectModulos("blanqueo-edit-modulo");

  if (!tiposForPortal(portal).includes(tipoSolicitud)) {
    setStatus("Elegí un tipo de solicitud válido para esa plataforma.", true);
    return;
  }
  if (isHabilitacionTipo(tipoSolicitud) && !modulos.length) {
    setStatus("Elegí al menos un módulo a habilitar.", true);
    return;
  }

  try {
    const res = await planUserFetch(`/api/planillas/blanqueo/${editingId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        portal,
        nroCaso,
        nroCliente,
        correo,
        tipoSolicitud,
        modulosDetalle: isHabilitacionTipo(tipoSolicitud) ? modulos.join("|") : null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.detail || `Error ${res.status}`);
    hideEditModal();
    setStatus("Solicitud editada.");
    await reloadList();
  } catch (err) {
    setStatus(err?.message || "No se pudo editar.", true);
  }
}

function openDeleteModal(item) {
  selectedId = item.id;
  const overlay = document.getElementById("blanqueo-delete-overlay");
  const desc = document.getElementById("blanqueo-delete-desc");
  if (desc) {
    desc.textContent = `${portalLabel(item.portal)} · ${item.nroCaso || "—"} · ${item.correo || "—"}`;
  }
  overlay?.classList.remove("hidden");
  overlay?.setAttribute("aria-hidden", "false");
  document.getElementById("blanqueo-delete-cancel")?.focus();
}

function hideDeleteModal() {
  const overlay = document.getElementById("blanqueo-delete-overlay");
  overlay?.classList.add("hidden");
  overlay?.setAttribute("aria-hidden", "true");
}

/** Ids con la mecha encendida: ya no se ven, pero todavía no se borraron en el servidor. */
const pendingDeleteIds = new Set();

/**
 * Eliminar con mecha: la fila desaparece enseguida y aparece "Solicitud eliminada · Deshacer".
 * El borrado real sale recién cuando se termina la mecha (o si se cierra la página).
 */
function confirmDeleteModal() {
  if (!selectedId) return;
  const id = selectedId;
  selectedId = null;
  hideDeleteModal();
  pendingDeleteIds.add(id);
  items = items.filter((item) => item.id !== id);
  applyFilters();
  setStatus("");
  showFuseToast({
    text: "Solicitud eliminada.",
    seconds: 7,
    onUndo: () => {
      pendingDeleteIds.delete(id);
      setStatus("Solicitud restaurada.");
      void reloadList();
    },
    onCommit: () => {
      void commitDelete(id);
    },
  });
}

async function commitDelete(id) {
  try {
    const res = await planUserFetch(`/api/planillas/blanqueo/${id}`, { method: "DELETE", keepalive: true });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    pendingDeleteIds.delete(id);
    await reloadList();
    notifyBlanqueoChanged();
  } catch (err) {
    pendingDeleteIds.delete(id);
    setStatus(err?.message || "No se pudo eliminar.", true);
    void reloadList();
  }
}

function syncClaveNotaField() {
  const on = !!document.getElementById("blanqueo-clave-has-nota")?.checked;
  const wrap = document.getElementById("blanqueo-clave-nota-wrap");
  wrap?.classList.toggle("hidden", !on);
  if (wrap) wrap.hidden = !on;
  if (on) document.getElementById("blanqueo-clave-nota")?.focus();
}

function syncClaveSugeridaUi() {
  const btn = document.getElementById("blanqueo-clave-sugerida-btn");
  if (!btn) return;
  const value = claveDefault();
  btn.textContent = value;
  btn.dataset.clave = value;
  btn.classList.remove("is-copied");
  btn.setAttribute("data-copy-hint", "Clic para usar");
}

async function applySuggestedClave() {
  const btn = document.getElementById("blanqueo-clave-sugerida-btn");
  const input = document.getElementById("blanqueo-clave-input");
  const value = String(btn?.dataset.clave || btn?.textContent || claveDefault()).trim() || claveDefault();
  if (input) {
    input.value = value;
    input.focus();
    input.select?.();
  }
  await copyText(value, {
    el: btn,
    attr: "data-copy-hint",
    copiedText: "Lista",
    restoreText: "Clic para usar",
  });
}

function openClaveModal(item) {
  selectedId = item.id;
  const overlay = document.getElementById("blanqueo-clave-overlay");
  const input = document.getElementById("blanqueo-clave-input");
  const notaInput = document.getElementById("blanqueo-clave-nota");
  const hasNota = document.getElementById("blanqueo-clave-has-nota");
  const previa = String(item.aclaracion || "").trim();
  const packed = unpackClaveAclaracion(previa);
  const usable = previa && !isRejectedState(previa) && !isActivacionAutoNote(previa);
  syncClaveSugeridaUi();
  if (input) {
    input.value = usable ? (packed.clave || (looksLikeClaveOnly(previa) ? previa : "")) : "";
    input.placeholder = `Ej: ${claveDefault()}`;
  }
  if (notaInput) notaInput.value = usable ? packed.nota : "";
  if (hasNota) hasNota.checked = !!(usable && packed.nota);
  syncClaveNotaField();
  overlay?.classList.remove("hidden");
  overlay?.setAttribute("aria-hidden", "false");
  input?.focus();
  input?.select?.();
  void markBlanqueoObservationOpened(item.id);
}

function hideClaveModal() {
  const overlay = document.getElementById("blanqueo-clave-overlay");
  overlay?.classList.add("hidden");
  overlay?.setAttribute("aria-hidden", "true");
}

async function saveClaveModal() {
  if (!selectedId) return;
  const clave = String(document.getElementById("blanqueo-clave-input")?.value || "").trim();
  const withNota = !!document.getElementById("blanqueo-clave-has-nota")?.checked;
  const nota = withNota
    ? String(document.getElementById("blanqueo-clave-nota")?.value || "").trim()
    : "";
  if (!clave) {
    setStatus("Indicá la contraseña que colocaste.", true);
    document.getElementById("blanqueo-clave-input")?.focus();
    return;
  }
  if (withNota && !nota) {
    setStatus("Escribí la aclaración o desmarcá el check.", true);
    document.getElementById("blanqueo-clave-nota")?.focus();
    return;
  }
  try {
    const packed = packClaveAclaracion(clave, nota);
    await patchItem(selectedId, { listo: true, aclaracion: packed });
    hideClaveModal();
    setStatus(nota ? "Listo con contraseña y aclaración." : "Marcado como listo con la contraseña.");
    document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
      detail: { expression: "happy", ms: 2800 },
    }));
    await reloadList();
    notifyBlanqueoChanged();
  } catch (err) {
    setStatus(err?.message || "No se pudo confirmar el blanqueo.", true);
  }
}

async function patchItem(id, body) {
  const res = await planUserFetch(`/api/planillas/blanqueo/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.detail || `Error ${res.status}`);
  return data;
}

function isNoRegistrado(value) {
  return String(value || "").trim().toLowerCase() === "no registrado";
}

function isIncorrecto(value) {
  const raw = String(value || "").trim();
  if (!raw) return false;
  const head = raw.includes("---") ? raw.slice(0, raw.indexOf("---")).trim() : raw.split(/\n+/)[0].trim();
  return /^(rechazado|incorrecto)\b/i.test(head);
}

function openRechazadoModal(item) {
  selectedId = item.id;
  const overlay = document.getElementById("blanqueo-rechazado-overlay");
  const nota = document.getElementById("blanqueo-rechazado-nota");
  if (nota) nota.value = rechazoDetalle(item.aclaracion);
  overlay?.classList.remove("hidden");
  overlay?.setAttribute("aria-hidden", "false");
  nota?.focus();
}

function hideRechazadoModal() {
  const overlay = document.getElementById("blanqueo-rechazado-overlay");
  overlay?.classList.add("hidden");
  overlay?.setAttribute("aria-hidden", "true");
  const nota = document.getElementById("blanqueo-rechazado-nota");
  if (nota) nota.value = "";
}

async function saveRechazadoModal() {
  if (!selectedId) return;
  const detalle = String(document.getElementById("blanqueo-rechazado-nota")?.value || "").trim();
  if (!detalle) {
    setStatus("Explicá por qué se rechaza.", true);
    document.getElementById("blanqueo-rechazado-nota")?.focus();
    return;
  }
  try {
    const aclaracion = `Rechazado\n---\n${detalle}`;
    await patchItem(selectedId, { listo: false, aclaracion });
    hideRechazadoModal();
    setStatus("Marcado como rechazado.");
    document.dispatchEvent(new CustomEvent("st2:blobatar-flash", {
      detail: { expression: "mad", ms: 3200 },
    }));
    await reloadList();
    notifyBlanqueoChanged();
  } catch (err) {
    setStatus(err?.message || "No se pudo rechazar.", true);
  }
}

function isRejectedState(value) {
  return isNoRegistrado(value) || isIncorrecto(value);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}
