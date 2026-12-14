import { snapshotFields, restoreFields, bindIaUndoButtons, syncIaUndoBar, notifyIaUndoHint } from "./plan-ia-undo.js";
import { enhancePlanSelect, syncPlanCustomSelect } from "./plan-custom-select.js";
import { initLegalReferralHub, openLegalReferralHub, openLegalProduct, resetLegalReferralHub, syncLegalMenuProducts, prefetchLegalCatalog, handleLegalReferralBack } from "./planillas-referral-legal.js";
import { autoTourForReferral } from "./st2-tour-init.js";
import {
  initChileReferral,
  buildChileReferralPanel,
  resetChileReferral,
  buildChileReferralPayload,
  syncChileReferralCards,
  isChileReferralStep1Complete,
  isChileReferralStep2Complete,
} from "./planillas-referral-chile.js";
import { showPlanTextPreview, clearPlanTextPreview, mountPlanTextPreview } from "./plan-text-preview.js";
import { wirePlanActionTrio } from "./plan-action-fx.js";
import { paintStatus } from "./st2-status-mark.js";
import { mountStarBorder } from "./star-border.js";
import { enhancePillNavTrack, syncPillNav } from "./plan-pill-nav.js";
import { setupOnedrivePasteInput } from "./plan-onedrive-paste.js";
import { alertSt2, errorSt2, askSt2 } from "./st2-dialog.js";

let ctx = null;
let refStep = 1;
let versionSel = null;
let moduloSel = null;
let capturaFiles = [];
let trazaFiles = [];
let onvioCapturaFiles = [];
let legalCapturaFiles = [];
let chileCapturaFiles = [];
let legalProdutoSel = null;
let legalModuloSel = null;
let legalAmbienteSel = null;
let ticketAvisoOmitido = false;
let mamState = {};
let sdkState = {};
let mamPersActu = "";
let mamTriggers = "";
let sdkApp = "";
let planillaState = { relevada: false, procesoFuncionaba: false, reproduceError: false, ultimaActualizOk: false };
let referralIaUndo = null;
let referralDialogsPromise = null;
const REF_PERFIL_KEY = "st2-ref-perfil-tecnico";
let esTecnico = loadEsTecnico();
let maxStepReached = 1;
let planillaStepDone = false;

function loadEsTecnico() {
  try {
    return localStorage.getItem(REF_PERFIL_KEY) === "1";
  } catch {
    return false;
  }
}

function saveEsTecnico(value) {
  esTecnico = !!value;
  try {
    localStorage.setItem(REF_PERFIL_KEY, esTecnico ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function isPlanillaEmpty(state = planillaState) {
  return !(
    state.relevada
    || state.procesoFuncionaba
    || state.reproduceError
    || state.ultimaActualizOk
    || state.optVinculos
    || state.optBaseModelo
    || state.optSoloCliente
    || state.optReproduceSistematicamente
  );
}

function syncPerfilUi() {
  const otra = document.getElementById("ref-perfil-otra");
  const tecnico = document.getElementById("ref-perfil-tecnico");
  otra?.classList.toggle("active", !esTecnico);
  tecnico?.classList.toggle("active", esTecnico);

  // MAM / SDK / Traza siempre visibles; si no es técnico quedan grisados (no spawnean).
  const mamWrap = document.getElementById("ref-wrap-mam");
  const sdkWrap = document.getElementById("ref-wrap-sdk");
  const techLabel = document.getElementById("ref-tech-group-label");
  mamWrap?.classList.remove("hidden");
  sdkWrap?.classList.remove("hidden");
  mamWrap?.classList.add("is-optional-card");
  sdkWrap?.classList.add("is-optional-card");
  mamWrap?.classList.toggle("is-locked", !esTecnico);
  sdkWrap?.classList.toggle("is-locked", !esTecnico);
  techLabel?.classList.toggle("is-locked-label", !esTecnico);
  document.getElementById("ref-btn-mam")?.toggleAttribute("disabled", !esTecnico);
  document.getElementById("ref-btn-sdk")?.toggleAttribute("disabled", !esTecnico);

  const trazaCard = document.getElementById("ref-card-traza");
  const trazaPanel = document.getElementById("ref-traza-panel");
  const trazaCheck = document.getElementById("ref-adj-traza");
  trazaCard?.classList.remove("hidden");
  trazaCard?.classList.toggle("is-locked-adj", !esTecnico);
  trazaCard?.classList.add("is-optional-adj");
  const trazaBadge = document.getElementById("ref-traza-tech-badge");
  if (trazaBadge) {
    trazaBadge.classList.toggle("hidden", esTecnico);
    trazaBadge.hidden = !!esTecnico;
  }
  if (!esTecnico) {
    if (trazaCheck?.checked) {
      trazaCheck.checked = false;
      setReferralTrazaUi(false);
      trazaFiles.length = 0;
      refreshTrazaChips();
    } else {
      trazaPanel?.classList.add("hidden");
    }
    trazaCard?.classList.remove("selected");
  }

  updateSqlHint();
  updateCheckStatuses();
  syncPillNav();
}

function updateSqlHint() {
  // Solo para "Otra mesa": orientar dónde mirar collation/SQL en el zip de ST2.
  document.getElementById("ref-sql-hint")?.classList.toggle("hidden", esTecnico);
}

function loadReferralDialogs() {
  if (!referralDialogsPromise) {
    // con un reintento: si Cloudflare corta el pedido, la promesa fallida no queda guardada para siempre
    referralDialogsPromise = import("./planillas-referral-dialogs.js")
      .catch(() => new Promise((r) => setTimeout(r, 1200)).then(() => import(`./planillas-referral-dialogs.js?retry=${Date.now()}`)))
      .then((mod) => {
        mod.initReferralDialogs();
        return mod;
      })
      .catch((err) => {
        referralDialogsPromise = null;
        throw err;
      });
  }
  return referralDialogsPromise;
}

export function initReferralModule(context) {
  ctx = context;
  initLegalReferralHub(context);
  initChileReferral(context);
  bindReferralEvents();
  void loadReferralDialogs();
}

export async function openReferral({ legalProductId = null } = {}) {
  if (!ctx) return;
  refStep = 1;
  maxStepReached = 1;
  if (ctx.getSistema() === "BejermanSql") {
    saveEsTecnico(false);
  }
  if (isLegal() && legalProductId) {
    resetReferralForm({ keepLegalHub: true });
  } else {
    resetReferralForm();
  }
  updateReferralPanels();
  if (isLegal()) {
    const productId = legalProductId || ctx.getPendingLegalProductId?.();
    if (productId) await openLegalProduct(productId);
    else openLegalReferralHub();
  } else {
    ctx.syncReferralModuleLabels?.();
  }
  document.getElementById("ref-sistema-badge").textContent = sistemaLabel();
  ctx.showView("referral");
  if (!isLegal()) autoTourForReferral(650);
}

export { syncLegalMenuProducts, prefetchLegalCatalog };

function sistemaLabel() {
  const id = ctx.getSistema();
  const label = {
    BejermanSql: "BEJERMAN SQL",
    OnvioWeb: "ONVIO/WEB",
    Legal: "LEGAL",
    Chile: "Chile",
  }[id] || "BEJERMAN SQL";
  return label;
}

function isChile() {
  return ctx.getSistema() === "Chile";
}

function isBejerman() {
  return ctx.getSistema() === "BejermanSql";
}

function isOnvio() {
  return ctx.getSistema() === "OnvioWeb";
}

function isLegal() {
  return ctx.getSistema() === "Legal";
}

function updateReferralPanels() {
  const bej = isBejerman();
  const legal = isLegal();
  const chile = isChile();
  const standard = document.getElementById("ref-standard-flow");

  document.getElementById("ref-bejerman-panel")?.classList.toggle("hidden", !bej || legal || chile);
  document.getElementById("ref-chile-panel")?.classList.toggle("hidden", !chile);

  if (legal) {
    standard?.classList.add("hidden");
    document.getElementById("ref-bejerman-post")?.classList.add("hidden");
    document.getElementById("ref-chile-post")?.classList.add("hidden");
    document.getElementById("ref-onvio-panel")?.classList.add("hidden");
    document.getElementById("ref-legal-panel")?.classList.add("hidden");
    syncReferralStepper();
    return;
  }

  document.getElementById("ref-legal-hub")?.classList.add("hidden");
  document.getElementById("ref-legal-templates")?.classList.add("hidden");
  document.getElementById("ref-legal-form")?.classList.add("hidden");
  standard?.classList.remove("hidden");
  document.getElementById("ref-bejerman-post")?.classList.toggle("hidden", !bej);
  document.getElementById("ref-chile-post")?.classList.toggle("hidden", !chile);
  document.getElementById("ref-onvio-panel")?.classList.toggle("hidden", bej || chile);
  document.getElementById("ref-legal-panel")?.classList.add("hidden");
  syncIaUndoBar("ref-btn-ia", "ref-btn-ia-undo", ctx.getConfig()?.referral?.iaConfigured);
  if (bej) {
    buildReferralPills();
    syncPerfilUi();
    updateSqlPanel();
  }
  if (chile) buildChileReferralPanel();
  syncReferralCards();
  if (chile) syncChileReferralCards();
  syncReferralStepper();
}

/** Actualiza pills sin recrear el DOM (evita el “refresh” visual Versión/Módulo). */
function syncSegmentPillRow(row, items, selected, dataKey) {
  if (!row || !Array.isArray(items)) return;
  const attr = dataKey === "modulo" ? "modulo" : "version";
  const btns = [...row.querySelectorAll(".plan-segment-btn")];
  const same =
    btns.length === items.length
    && btns.every((btn, i) => String(btn.dataset[attr] || "") === String(items[i]));

  if (!same) {
    const thumb = row.querySelector(":scope > .plan-pill-thumb");
    row.innerHTML = items.map((v) =>
      `<button type="button" class="plan-segment-btn${selected === v ? " active" : ""}" data-${attr}="${v}">${v}</button>`
    ).join("");
    if (thumb) row.prepend(thumb);
  } else {
    btns.forEach((btn) => {
      btn.classList.toggle("active", String(btn.dataset[attr] || "") === String(selected || ""));
    });
  }
  enhancePillNavTrack(row);
}

function buildReferralPills() {
  const cfg = ctx.getConfig()?.referral;
  const legalCfg = ctx.getConfig()?.legal;
  if (!cfg && !legalCfg) return;

  if (isLegal()) return;

  if (!cfg) return;

  const verRow = document.getElementById("ref-version-pills");
  const modRow = document.getElementById("ref-modulo-pills");
  if (!verRow || !modRow) return;

  syncSegmentPillRow(verRow, cfg.versiones || [], versionSel, "version");
  syncSegmentPillRow(modRow, cfg.modulos || [], moduloSel, "modulo");
  syncReferralStepCompletion();

  const col = document.getElementById("ref-collation");
  const sql = document.getElementById("ref-sql-server");
  if (col && col.options.length === 0) {
    col.innerHTML = `<option value="">Seleccionar…</option>${cfg.collations.map((c) => `<option>${c}</option>`).join("")}`;
    sql.innerHTML = `<option value="">Seleccionar…</option>${cfg.sqlServers.map((s) => `<option>${s}</option>`).join("")}`;
    enhancePlanSelect(col);
    enhancePlanSelect(sql);
    syncPlanSelectFilled(col);
    syncPlanSelectFilled(sql);
    col.addEventListener("change", () => syncPlanSelectFilled(col));
    sql.addEventListener("change", () => syncPlanSelectFilled(sql));
  }
}

function syncPlanSelectFilled(select) {
  if (!select) return;
  select.classList.toggle("has-value", Boolean(select.value));
}

function updateSqlPanel() {
  document.getElementById("ref-sql-panel")?.classList.remove("hidden");
}

function updateCheckStatuses() {
  const mamOk = Object.values(mamState).some(Boolean);
  const sdkOk = Object.values(sdkState).some(Boolean);
  const planOk = !isPlanillaEmpty();
  setStatus("ref-mam-status", mamOk);
  setStatus("ref-sdk-status", sdkOk);
  setStatus("ref-planilla-status", planOk);

  setCheckBadge("ref-planilla-badge", planOk ? "Hecho" : "Opcional", planOk ? "is-done" : "is-optional");
  setCheckBadge(
    "ref-mam-badge",
    !esTecnico ? "Técnico" : mamOk ? "Hecho" : "Opcional",
    !esTecnico ? "is-locked-badge" : mamOk ? "is-done" : "is-optional"
  );
  setCheckBadge(
    "ref-sdk-badge",
    !esTecnico ? "Técnico" : sdkOk ? "Hecho" : "Opcional",
    !esTecnico ? "is-locked-badge" : sdkOk ? "is-done" : "is-optional"
  );
  syncReferralStepCompletion();
}

function setCheckBadge(id, text, className) {
  const badge = document.getElementById(id);
  if (!badge) return;
  badge.textContent = text;
  badge.className = `plan-check-badge ${className}`;
}

function setStatus(id, ok) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = ok ? "✓" : "○";
  el.classList.toggle("is-on", !!ok);
  el.style.color = "";
  el.setAttribute("aria-label", ok ? "Hecho" : "Pendiente");
}

function bindAdjCard(cardId, checkId, markId, onChange) {
  const card = document.getElementById(cardId);
  const check = document.getElementById(checkId);
  const mark = markId ? document.getElementById(markId) : card?.querySelector(".card-mark");
  if (!card || !check) return;
  const sync = () => {
    if (card.classList.contains("is-locked-adj")) return;
    check.checked = !check.checked;
    card.classList.toggle("selected", check.checked);
    if (mark) applyCardMark(mark, check.checked);
    onChange?.();
    syncReferralStepCompletion();
  };
  card.addEventListener("click", sync);
}

function syncCardVisual(cardId, checkId, markId, markEl) {
  const card = document.getElementById(cardId);
  const check = document.getElementById(checkId);
  const mark = markEl || (markId ? document.getElementById(markId) : card?.querySelector(".card-mark"));
  if (!card || !check) return;
  card.classList.toggle("selected", check.checked);
  if (mark) applyCardMark(mark, check.checked);
}

function applyCardMark(mark, checked) {
  if (!mark) return;
  const useYn = mark.classList.contains("plan-onvio-state")
    || mark.classList.contains("plan-yn-state")
    || mark.closest(".plan-onvio-card")
    || mark.closest(".plan-adj-card")
    || mark.closest(".plan-backup-base-card")
    || mark.classList.contains("plan-capturas-mark");
  if (useYn) {
    mark.textContent = checked ? "Sí" : "No";
    mark.classList.toggle("is-on", !!checked);
    mark.style.color = "";
    return;
  }
  mark.textContent = checked ? "✓" : "○";
  mark.classList.toggle("is-on", !!checked);
  mark.style.color = "";
}

function clearBackupBases() {
  ["ref-backup-manager", "ref-backup-sbda", "ref-backup-cg", "ref-backup-sj"].forEach((id) => {
    const c = document.getElementById(id);
    if (c) c.checked = false;
  });
  [
    ["ref-card-backup-manager", "ref-mark-backup-manager"],
    ["ref-card-backup-sbda", "ref-mark-backup-sbda"],
    ["ref-card-backup-cg", "ref-mark-backup-cg"],
    ["ref-card-backup-sj", "ref-mark-backup-sj"],
  ].forEach(([cardId, markId]) => {
    document.getElementById(cardId)?.classList.remove("selected");
    const mark = document.getElementById(markId);
    if (mark) applyCardMark(mark, false);
  });
  const od = document.getElementById("ref-backup-onedrive");
  if (od) od.value = "";
  updateSqlPanel();
}

function setupBackupOnedrivePaste() {
  setupOnedrivePasteInput(document.getElementById("ref-backup-onedrive"));
}

function syncReferralCards() {
  [
    ["ref-card-pantallas", "ref-adj-pantallas", "ref-mark-pantallas"],
    ["ref-card-traza", "ref-adj-traza", "ref-mark-traza"],
    ["ref-card-backup", "ref-adj-backup", "ref-mark-backup"],
    ["ref-card-chile-pantallas", "ref-chile-pantallas", "ref-mark-chile-pantallas"],
    ["ref-card-chile-bases", "ref-chile-bases-check", "ref-mark-chile-bases"],
    ["ref-card-onvio-pantallas", "ref-onvio-pantallas", "ref-mark-onvio-pantallas"],
    ["ref-card-onvio-ticket", "ref-onvio-ticket", "ref-mark-onvio-ticket"],
    ["ref-card-onvio-rep-ticket", "ref-onvio-rep-ticket", "ref-mark-onvio-rep-ticket"],
    ["ref-card-onvio-rep-prueba", "ref-onvio-rep-prueba", "ref-mark-onvio-rep-prueba"],
  ].forEach(([cardId, checkId, markId]) => syncCardVisual(cardId, checkId, markId));
  [
    ["ref-card-backup-manager", "ref-backup-manager", "ref-mark-backup-manager"],
    ["ref-card-backup-sbda", "ref-backup-sbda", "ref-mark-backup-sbda"],
    ["ref-card-backup-cg", "ref-backup-cg", "ref-mark-backup-cg"],
    ["ref-card-backup-sj", "ref-backup-sj", "ref-mark-backup-sj"],
  ].forEach(([cardId, checkId, markId]) => syncCardVisual(cardId, checkId, markId));
  document.querySelectorAll(".plan-onvio-card[data-onvio]").forEach((card) => {
    syncCardVisual(card.id, `ref-onvio-${card.dataset.onvio}`, null, card.querySelector(".card-mark"));
  });
  document.querySelectorAll(".plan-onvio-card[data-legal]").forEach((card) => {
    syncCardVisual(card.id, `ref-legal-${card.dataset.legal}`, null, card.querySelector(".card-mark"));
  });
  [
    ["ref-card-legal-rep-ticket", "ref-legal-rep-ticket"],
    ["ref-card-legal-rep-homolog", "ref-legal-rep-homolog"],
    ["ref-card-legal-rep-usuario", "ref-legal-rep-usuario"],
  ].forEach(([cardId, checkId]) => syncCardVisual(cardId, checkId, null));
}

function clearLegalTicketFields() {
  ["ref-legal-ticket-num", "ref-legal-tecnico"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  ["ref-legal-rep-ticket", "ref-legal-rep-homolog", "ref-legal-rep-usuario"].forEach((id) => {
    const c = document.getElementById(id);
    if (c) c.checked = false;
  });
  [
    "ref-card-legal-rep-ticket",
    "ref-card-legal-rep-homolog",
    "ref-card-legal-rep-usuario",
  ].forEach((cardId) => {
    const card = document.getElementById(cardId);
    const mark = card?.querySelector(".card-mark");
    card?.classList.remove("selected");
    applyCardMark(mark, false);
  });
}

function clearOnvioTicketFields() {
  ["ref-onvio-ticket-num", "ref-onvio-tecnico"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  ["ref-onvio-rep-ticket", "ref-onvio-rep-prueba"].forEach((id) => {
    const c = document.getElementById(id);
    if (c) c.checked = false;
  });
  [
    ["ref-card-onvio-rep-ticket", "ref-mark-onvio-rep-ticket"],
    ["ref-card-onvio-rep-prueba", "ref-mark-onvio-rep-prueba"],
  ].forEach(([cardId, markId]) => {
    document.getElementById(cardId)?.classList.remove("selected");
    applyCardMark(document.getElementById(markId), false);
  });
}

function bindOnvioCard(cardId, checkId, onChange) {
  const card = document.getElementById(cardId);
  const check = document.getElementById(checkId);
  if (!card || !check) return;
  const mark = card.querySelector(".card-mark");
  const sync = () => {
    check.checked = !check.checked;
    card.classList.toggle("selected", check.checked);
    applyCardMark(mark, check.checked);
    onChange?.();
  };
  card.addEventListener("click", sync);
}

function bindReferralEvents() {
  document.querySelector("[data-ref-header-step-back]")?.addEventListener("click", () => {
    if (isLegal()) return;
    setReferralStep(refStep - 1);
  });

  document.querySelector("[data-plan-back-referral]")?.addEventListener("click", () => {
    void leaveReferralToMenu();
  });

  document.getElementById("ref-bejerman-panel")?.addEventListener("click", (e) => {
    const v = e.target.closest("[data-version]");
    const m = e.target.closest("[data-modulo]");
    if (v) {
      const val = v.dataset.version;
      versionSel = versionSel === val ? null : val;
      buildReferralPills();
      syncReferralStepCompletion();
    }
    if (m) {
      const val = m.dataset.modulo;
      moduloSel = moduloSel === val ? null : val;
      if (!moduloSel) {
        const col = document.getElementById("ref-collation");
        const sql = document.getElementById("ref-sql-server");
        if (col) {
          col.selectedIndex = 0;
          syncPlanSelectFilled(col);
          syncPlanCustomSelect(col);
        }
        if (sql) {
          sql.selectedIndex = 0;
          syncPlanSelectFilled(sql);
          syncPlanCustomSelect(sql);
        }
      }
      buildReferralPills();
      syncReferralStepCompletion();
    }
  });

  bindAdjCard("ref-card-pantallas", "ref-adj-pantallas", "ref-mark-pantallas", () => {
    document.getElementById("ref-capturas-panel")?.classList.toggle("hidden", !document.getElementById("ref-adj-pantallas").checked);
  });
  bindAdjCard("ref-card-traza", "ref-adj-traza", "ref-mark-traza", () => {
    document.getElementById("ref-traza-panel")?.classList.toggle("hidden", !document.getElementById("ref-adj-traza").checked);
  });
  bindAdjCard("ref-card-backup", "ref-adj-backup", "ref-mark-backup", () => {
    const on = document.getElementById("ref-adj-backup")?.checked;
    document.getElementById("ref-backup-panel")?.classList.toggle("hidden", !on);
    if (!on) clearBackupBases();
    updateSqlPanel();
    syncReferralStepCompletion();
  });

  const syncBackupStep = () => {
    updateSqlPanel();
    syncReferralStepCompletion();
  };
  bindAdjCard("ref-card-backup-manager", "ref-backup-manager", "ref-mark-backup-manager", syncBackupStep);
  bindAdjCard("ref-card-backup-sbda", "ref-backup-sbda", "ref-mark-backup-sbda", syncBackupStep);
  bindAdjCard("ref-card-backup-cg", "ref-backup-cg", "ref-mark-backup-cg", syncBackupStep);
  bindAdjCard("ref-card-backup-sj", "ref-backup-sj", "ref-mark-backup-sj", syncBackupStep);
  setupBackupOnedrivePaste();

  bindOnvioCard("ref-card-onvio-proceso", "ref-onvio-proceso");
  bindOnvioCard("ref-card-onvio-reproduce", "ref-onvio-reproduce");
  bindAdjCard("ref-card-onvio-pantallas", "ref-onvio-pantallas", "ref-mark-onvio-pantallas", () => {
    document.getElementById("ref-onvio-capturas")?.classList.toggle("hidden", !document.getElementById("ref-onvio-pantallas").checked);
  });
  bindAdjCard("ref-card-onvio-ticket", "ref-onvio-ticket", "ref-mark-onvio-ticket", () => {
    const on = document.getElementById("ref-onvio-ticket")?.checked;
    document.getElementById("ref-onvio-ticket-panel")?.classList.toggle("hidden", !on);
    if (!on) clearOnvioTicketFields();
  });
  bindAdjCard("ref-card-onvio-rep-ticket", "ref-onvio-rep-ticket", "ref-mark-onvio-rep-ticket");
  bindAdjCard("ref-card-onvio-rep-prueba", "ref-onvio-rep-prueba", "ref-mark-onvio-rep-prueba");

  bindOnvioCard("ref-card-legal-proceso", "ref-legal-proceso");
  bindOnvioCard("ref-card-legal-reproduce", "ref-legal-reproduce");
  bindOnvioCard("ref-card-legal-pantallas", "ref-legal-pantallas", () => {
    document.getElementById("ref-legal-capturas")?.classList.toggle("hidden", !document.getElementById("ref-legal-pantallas").checked);
  });
  bindOnvioCard("ref-card-legal-ticket", "ref-legal-ticket", () => {
    const on = document.getElementById("ref-legal-ticket")?.checked;
    document.getElementById("ref-legal-ticket-panel")?.classList.toggle("hidden", !on);
    if (!on) clearLegalTicketFields();
  });
  bindOnvioCard("ref-card-legal-planilha", "ref-legal-planilha");
  bindOnvioCard("ref-card-legal-log", "ref-legal-log");
  bindOnvioCard("ref-card-legal-rep-ticket", "ref-legal-rep-ticket");
  bindOnvioCard("ref-card-legal-rep-homolog", "ref-legal-rep-homolog");
  bindOnvioCard("ref-card-legal-rep-usuario", "ref-legal-rep-usuario");

  bindAdjCard("ref-card-chile-pantallas", "ref-chile-pantallas", "ref-mark-chile-pantallas", () => {
    document.getElementById("ref-chile-capturas")?.classList.toggle("hidden", !document.getElementById("ref-chile-pantallas").checked);
  });
  bindAdjCard("ref-card-chile-bases", "ref-chile-bases-check", "ref-mark-chile-bases", () => {
    syncChileReferralCards();
  });

  document.getElementById("ref-btn-mam")?.addEventListener("click", () => {
    if (!esTecnico) return;
    openMamModal();
  });
  document.getElementById("ref-btn-sdk")?.addEventListener("click", () => {
    if (!esTecnico) return;
    openSdkModal();
  });
  document.getElementById("ref-btn-planilla")?.addEventListener("click", () => openPlanillaModalAsync());
  document.getElementById("ref-perfil-otra")?.addEventListener("click", () => {
    saveEsTecnico(false);
    syncPerfilUi();
  });
  document.getElementById("ref-perfil-tecnico")?.addEventListener("click", () => {
    saveEsTecnico(true);
    syncPerfilUi();
  });
  syncPerfilUi();

  setupCapturas("ref-capturas", capturaFiles);
  setupCapturas("ref-onvio-capt", onvioCapturaFiles);
  setupCapturas("ref-legal-capt", legalCapturaFiles);
  setupCapturas("ref-chile-capt", chileCapturaFiles);
  setupTraza();

  mountPlanTextPreview("ref-text-preview");
  wirePlanActionTrio({
    copyBtn: document.getElementById("ref-btn-copiar"),
    previewBtn: document.getElementById("ref-btn-ver-planilla"),
    clearBtn: document.getElementById("ref-btn-limpiar"),
    onCopy: () => generarReferral(true),
    onPreview: () => generarReferral(false),
    onClear: resetReferralForm,
  });
  document.getElementById("ref-btn-ia")?.addEventListener("click", mejorarReferralIa);

  referralIaUndo = bindIaUndoButtons({
    undoBtnId: "ref-btn-ia-undo",
    getSnapshot: () => snapshotFields(referralIaFieldDefs()),
    onUndo: (snap) => restoreFields(referralIaFieldDefs(), snap),
  });
  document.getElementById("ref-btn-ia-undo")?.addEventListener("click", () => referralIaUndo.undo());

  [
    "ref-asunto",
    "ref-descripcion",
    "ref-paso",
    "ref-collation",
    "ref-sql-server",
    "ref-onvio-empresa",
    "ref-onvio-usuario",
    "ref-onvio-ticket-num",
    "ref-chile-usuario",
    "ref-chile-clave",
    "ref-chile-so",
    "ref-chile-motor-sql",
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", () => syncReferralStepCompletion());
    document.getElementById(id)?.addEventListener("change", () => syncReferralStepCompletion());
  });

  ["ref-chile-panel", "ref-chile-post"].forEach((id) => {
    const root = document.getElementById(id);
    if (!root) return;
    root.addEventListener("click", () => syncReferralStepCompletion());
    root.addEventListener("input", () => syncReferralStepCompletion());
    root.addEventListener("change", () => syncReferralStepCompletion());
  });

  document.querySelectorAll("[data-ref-step]").forEach((btn) => {
    btn.addEventListener("click", () => setReferralStep(Number(btn.dataset.refStep) || 1));
  });
  document.getElementById("ref-step-prev")?.addEventListener("click", () => setReferralStep(refStep - 1));
  document.getElementById("ref-step-next")?.addEventListener("click", () => setReferralStep(refStep + 1));

  // labels del header/nav se refrescan en syncReferralStepper

  mountStarBorder(document.getElementById("ref-stepper"), {
    color: "#fdba74",
    trailColor: "#fb923c",
    duration: 14,
    thickness: 1.5,
    radius: 16,
    trailLength: 0.22,
    glow: 0.38,
  });
}

function referralIaFieldDefs() {
  return [
    { id: "ref-asunto" },
    { id: "ref-descripcion" },
    { id: "ref-paso" },
  ];
}

function plainValue(id) {
  return document.getElementById(id)?.value.trim() || "";
}

function setReferralStep(step) {
  refStep = Math.min(3, Math.max(1, Number(step) || 1));
  maxStepReached = Math.max(maxStepReached, refStep);
  syncReferralStepper();
}

function referralStepBackLabel() {
  if (refStep <= 1) return "← Anterior";
  if (refStep === 2) return "← Datos";
  return "← Chequeos y adjuntos";
}

function referralHasDraft() {
  if (versionSel || moduloSel) return true;
  if (capturaFiles.length || trazaFiles.length || onvioCapturaFiles.length || chileCapturaFiles.length) {
    return true;
  }
  const ids = [
    "ref-asunto",
    "ref-descripcion",
    "ref-paso",
    "ref-onvio-empresa",
    "ref-onvio-usuario",
    "ref-onvio-ticket-num",
  ];
  if (ids.some((id) => isFilled(id))) return true;
  return ["ref-adj-backup", "ref-adj-pantallas", "ref-adj-traza", "ref-onvio-ticket"]
    .some((id) => !!document.getElementById(id)?.checked);
}

async function leaveReferralToMenu() {
  if (isLegal() && handleLegalReferralBack()) return;
  if (referralHasDraft()) {
    const ok = await askSt2(
      "Si salís al menú se borra lo cargado en esta planilla. ¿Salís igual?",
      {
        title: "Salir al menú",
        okLabel: "Salir y borrar",
        cancelLabel: "Seguir acá",
      },
    );
    if (!ok) return;
  }
  if (ctx.goPlanillasMenu) ctx.goPlanillasMenu();
  else ctx.showView("menu");
}

function isFilled(id) {
  return Boolean(plainValue(id));
}

function isBackupSelectionValid() {
  const backupOn = !!document.getElementById("ref-adj-backup")?.checked;
  if (!backupOn) return true;
  return ["ref-backup-manager", "ref-backup-sbda", "ref-backup-cg", "ref-backup-sj"]
    .some((id) => !!document.getElementById(id)?.checked);
}

/** Alineado a ReferralIdValidator. */
function isReferralStep1Complete() {
  const common = isFilled("ref-asunto") && isFilled("ref-descripcion") && isFilled("ref-paso");
  if (isBejerman()) return !!versionSel && !!moduloSel && common;
  if (isChile()) return isChileReferralStep1Complete() && common;
  return common;
}

/**
 * Paso 2:
 * - Bejerman: sin fijos (salvo backup con bases). ✓ recién al pasar a Generar (Siguiente).
 * - Onvio: Empresa + Usuario obligatorios (+ N° ticket si marcó ticket).
 * - Chile: Usuario + Clave + SO (+ tipo/base si aplica).
 */
function isReferralStep2Complete() {
  if (isBejerman()) {
    if (!isBackupSelectionValid()) return false;
    // Sin obligatorios fijos: no marcar ✓ solo por entrar al paso.
    return maxStepReached > 2;
  }
  if (isOnvio()) {
    if (!(isFilled("ref-onvio-empresa") && isFilled("ref-onvio-usuario"))) return false;
    const ticketOn = !!document.getElementById("ref-onvio-ticket")?.checked;
    if (ticketOn && !isFilled("ref-onvio-ticket-num")) return false;
    return true;
  }
  if (isChile()) return isChileReferralStep2Complete();
  return true;
}

function isReferralStep3Complete() {
  return planillaStepDone;
}

function stepWarnMessage(n) {
  if (n === 1) {
    if (isBejerman()) return "Falta versión, módulo, asunto, descripción o paso a paso";
    if (isChile()) return "Falta producto/versión, año, RUT, asunto, descripción o paso a paso";
    return "Falta asunto, descripción o paso a paso";
  }
  if (n === 2) {
    if (isBejerman()) return "Si marcaste backup, elegí al menos una base";
    if (isOnvio()) {
      const ticketOn = !!document.getElementById("ref-onvio-ticket")?.checked;
      if (ticketOn && !isFilled("ref-onvio-ticket-num")) return "Falta el N° de Ticket";
      return "Falta Empresa o Usuario/Contador";
    }
    if (isChile()) return "Falta usuario, clave, SO o datos de base";
    return "Faltan datos del paso 2";
  }
  if (n === 3) {
    if (!isReferralStep1Complete() || !isReferralStep2Complete()) {
      return "Completá los pasos anteriores antes de generar";
    }
    return "Generá o copiá la planilla para marcar este paso";
  }
  return `Paso ${n}`;
}

function syncReferralStepCompletion() {
  const complete = {
    1: isReferralStep1Complete(),
    2: isReferralStep2Complete(),
    3: isReferralStep3Complete(),
  };
  const warn = {
    1: !complete[1] && maxStepReached > 1,
    2: !complete[2] && maxStepReached > 2,
    3: !complete[3] && maxStepReached >= 3,
  };
  document.querySelectorAll("#ref-stepper [data-ref-step]").forEach((btn) => {
    const n = Number(btn.dataset.refStep) || 0;
    if (!n) return;
    const done = !!complete[n];
    const alert = !!warn[n] && !done;
    btn.classList.toggle("is-complete", done);
    btn.classList.toggle("is-incomplete", alert);
    btn.dataset.stepStatus = done ? "ok" : alert ? "warn" : "idle";
    btn.title = done
      ? `Paso ${n}: completo`
      : alert
        ? `Paso ${n}: ${stepWarnMessage(n)}`
        : `Paso ${n}`;
    const num = btn.querySelector(".plan-ref-step-num");
    if (!num) return;
    num.dataset.stepNum = String(n);
    if (done) {
      num.textContent = "✓";
      num.setAttribute("aria-label", `Paso ${n} completo`);
    } else if (alert) {
      num.textContent = "!";
      num.setAttribute("aria-label", `Paso ${n}: ${stepWarnMessage(n)}`);
    } else {
      num.textContent = String(n);
      num.removeAttribute("aria-label");
    }
  });
}

function syncReferralStepper() {
  const legal = isLegal();
  const stepper = document.getElementById("ref-stepper");
  const stepNav = document.getElementById("ref-step-nav");
  const stepperShell = stepper?.closest(".star-border-host") || stepper;
  stepperShell?.classList.toggle("hidden", legal);
  stepper?.classList.toggle("hidden", legal);
  stepNav?.classList.toggle("hidden", legal || refStep >= 3);

  if (legal) {
    document.querySelectorAll("[data-ref-step-panel]").forEach((panel) => {
      panel.classList.remove("ref-step-hidden");
    });
    document.getElementById("ref-header-step-back")?.classList.add("hidden");
    return;
  }

  document.querySelectorAll("[data-ref-step]").forEach((btn) => {
    const n = Number(btn.dataset.refStep) || 0;
    const active = n === refStep;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "step");
    else btn.removeAttribute("aria-current");
  });

  document.querySelectorAll("[data-ref-step-panel]").forEach((panel) => {
    const n = Number(panel.dataset.refStepPanel) || 0;
    panel.classList.toggle("ref-step-hidden", n !== refStep);
  });

  document.getElementById("ref-step-prev")?.classList.toggle("hidden", refStep <= 1);
  document.getElementById("ref-step-next")?.classList.toggle("hidden", refStep >= 3);
  const next = document.getElementById("ref-step-next");
  if (next) next.textContent = refStep === 2 ? "Ir a Generar Planilla →" : "Siguiente →";
  const prev = document.getElementById("ref-step-prev");
  if (prev) prev.textContent = referralStepBackLabel();

  const headerBack = document.getElementById("ref-header-step-back");
  if (headerBack) {
    const showStepBack = !legal && refStep > 1;
    headerBack.classList.toggle("hidden", !showStepBack);
    headerBack.textContent = referralStepBackLabel();
  }
  syncReferralStepCompletion();
}

function setReferralPantallasUi(checked) {
  if (isBejerman()) {
    const check = document.getElementById("ref-adj-pantallas");
    if (!check) return;
    check.checked = checked;
    applyCardMark(document.getElementById("ref-mark-pantallas"), checked);
    document.getElementById("ref-capturas-panel")?.classList.toggle("hidden", !checked);
    return;
  }

  if (isLegal()) {
    const check = document.getElementById("ref-legal-pantallas");
    if (!check) return;
    check.checked = checked;
    const card = document.getElementById("ref-card-legal-pantallas");
    const mark = card?.querySelector(".card-mark");
    card?.classList.toggle("selected", checked);
    applyCardMark(mark, checked);
    document.getElementById("ref-legal-capturas")?.classList.toggle("hidden", !checked);
    return;
  }

  if (isChile()) {
    const check = document.getElementById("ref-chile-pantallas");
    if (!check) return;
    check.checked = checked;
    const card = document.getElementById("ref-card-chile-pantallas");
    card?.classList.toggle("selected", checked);
    applyCardMark(document.getElementById("ref-mark-chile-pantallas"), checked);
    document.getElementById("ref-chile-capturas")?.classList.toggle("hidden", !checked);
    return;
  }

  const check = document.getElementById("ref-onvio-pantallas");
  if (!check) return;
  check.checked = checked;
  document.getElementById("ref-card-onvio-pantallas")?.classList.toggle("selected", checked);
  applyCardMark(document.getElementById("ref-mark-onvio-pantallas"), checked);
  document.getElementById("ref-onvio-capturas")?.classList.toggle("hidden", !checked);
}

const REFERRAL_CAPTURAS_ACCEPT = "image/*,.mp4,.webm,video/mp4,video/webm,.pdf,application/pdf,.txt,text/plain,.xlsx,.xlsm,.xlsb,.xls,.csv,.ods,.docx,.docm,.dotx,.doc,.dot,.rtf,.odt,.pptx,.pptm,.ppsx,.ppt,.pps,.odp,.xml,application/xml,text/xml";

function isReferralVideoFile(file) {
  if (/\.(mp4|webm)$/i.test(file.name || "")) return true;
  const t = file.type || "";
  return t === "video/mp4" || t === "video/webm";
}

function isReferralPdfFile(file) {
  if (/\.pdf$/i.test(file.name || "")) return true;
  return (file.type || "") === "application/pdf";
}

function isReferralTxtFile(file) {
  return /\.txt$/i.test(file.name || "");
}

/** Excel, Word, PowerPoint, CSV, RTF y OpenDocument (mismo listado que OfficeFileTypes.cs). */
function isReferralOfficeFile(file) {
  return /\.(xlsx|xlsm|xlsb|xls|csv|ods|docx|docm|dotx|doc|dot|rtf|odt|pptx|pptm|ppsx|ppt|pps|odp)$/i.test(file.name || "");
}

function isReferralXmlFile(file) {
  if (/\.xml$/i.test(file.name || "")) return true;
  const t = file.type || "";
  return t === "application/xml" || t === "text/xml";
}

function isReferralCapturaFile(file) {
  if (isReferralVideoFile(file)) return true;
  if (isReferralPdfFile(file)) return true;
  if (isReferralTxtFile(file)) return true;
  if (isReferralOfficeFile(file)) return true;
  if (isReferralXmlFile(file)) return true;
  if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(file.name || "")) return true;
  return (file.type || "").startsWith("image/");
}

const MAX_REFERRAL_VIDEOS = 1;
const MAX_REFERRAL_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_REFERRAL_PDF_BYTES = 12 * 1024 * 1024;
const MAX_REFERRAL_TXT_BYTES = 12 * 1024 * 1024;
const MAX_REFERRAL_OFFICE_BYTES = 12 * 1024 * 1024;
const MAX_REFERRAL_XML_BYTES = 12 * 1024 * 1024;

function addReferralCapturaFiles(fileList, targetList) {
  let added = 0;
  let rejectedHeavy = false;
  let rejectedPdfHeavy = false;
  let rejectedTxtHeavy = false;
  let rejectedOfficeHeavy = false;
  let rejectedXmlHeavy = false;
  let rejectedVideo = false;
  let rejectedFormat = false;

  for (const file of fileList) {
    if (!isReferralCapturaFile(file)) {
      rejectedFormat = true;
      continue;
    }

    if (isReferralVideoFile(file)) {
      if (file.size > MAX_REFERRAL_VIDEO_BYTES) {
        rejectedHeavy = true;
        continue;
      }
      if (targetList.filter(isReferralVideoFile).length >= MAX_REFERRAL_VIDEOS) {
        rejectedVideo = true;
        continue;
      }
    } else if (isReferralPdfFile(file)) {
      if (file.size > MAX_REFERRAL_PDF_BYTES) {
        rejectedPdfHeavy = true;
        continue;
      }
    } else if (isReferralTxtFile(file)) {
      if (file.size > MAX_REFERRAL_TXT_BYTES) {
        rejectedTxtHeavy = true;
        continue;
      }
    } else if (isReferralOfficeFile(file)) {
      if (file.size > MAX_REFERRAL_OFFICE_BYTES) {
        rejectedOfficeHeavy = true;
        continue;
      }
    } else if (isReferralXmlFile(file)) {
      if (file.size > MAX_REFERRAL_XML_BYTES) {
        rejectedXmlHeavy = true;
        continue;
      }
    }

    if (!targetList.some((f) => f.name === file.name && f.size === file.size)) {
      targetList.push(file);
      added++;
    }
  }

  if (rejectedHeavy) {
    void alertSt2("Ese video pesa más de 100 MB. Recomendamos subirlo en los comentarios del caso.");
  } else if (rejectedPdfHeavy) {
    void alertSt2("Ese PDF pesa más de 12 MB. Recomendamos subirlo en los comentarios del caso.");
  } else if (rejectedTxtHeavy) {
    void alertSt2("Ese TXT pesa más de 12 MB. Recomendamos subirlo en los comentarios del caso.");
  } else if (rejectedOfficeHeavy) {
    void alertSt2("Ese archivo Office pesa más de 12 MB. Recomendamos subirlo en los comentarios del caso.");
  } else if (rejectedXmlHeavy) {
    void alertSt2("Ese XML pesa más de 12 MB. Recomendamos subirlo en los comentarios del caso.");
  } else if (rejectedVideo) {
    void alertSt2("Solo se permite 1 video MP4/WEBM de hasta 100 MB.");
  } else if (rejectedFormat && added === 0 && fileList?.length > 0) {
    void alertSt2("Solo se admiten imágenes (PNG, JPG, GIF, BMP, WEBP), PDF, TXT, Office (Excel, Word, PowerPoint, CSV), XML (.xml) o video MP4/WEBM.");
  }
  if (added > 0) setReferralPantallasUi(true);
  return added;
}

function refreshCapturasEstadoReferral(prefix, fileList) {
  const estadoId = prefix === "ref-capturas"
    ? "ref-capturas-estado"
    : prefix === "ref-legal-capt"
      ? "ref-legal-capt-estado"
      : prefix === "ref-chile-capt"
        ? "ref-chile-capt-estado"
        : "ref-onvio-capt-estado";
  const estado = document.getElementById(estadoId);
  if (!estado) return;
  if (fileList.length === 0) {
    estado.textContent = "";
    return;
  }
  const videos = fileList.filter(isReferralVideoFile).length;
  const pdfs = fileList.filter(isReferralPdfFile).length;
  const txts = fileList.filter(isReferralTxtFile).length;
  const excels = fileList.filter(isReferralOfficeFile).length;
  const xmls = fileList.filter(isReferralXmlFile).length;
  const imgs = fileList.length - videos - pdfs - txts - excels - xmls;
  const parts = [];
  if (imgs > 0) parts.push(`${imgs} imagen(es)`);
  if (videos > 0) parts.push(`${videos} video(s)`);
  if (pdfs > 0) parts.push(`${pdfs} PDF`);
  if (txts > 0) parts.push(`${txts} TXT`);
  if (excels > 0) parts.push(`${excels} Office`);
  if (xmls > 0) parts.push(`${xmls} XML`);
  estado.textContent = `${parts.join(" · ")} listo(s) para subir al generar el texto.`;
}

function revokeCapturaThumbUrls(container) {
  if (!container) return;
  container.querySelectorAll("img[data-object-url], video[data-object-url]").forEach((el) => {
    const url = el.getAttribute("data-object-url");
    if (url) URL.revokeObjectURL(url);
  });
}

function setupCapturas(prefix, fileList) {
  const input = document.getElementById(`${prefix}-input`);
  if (input) input.setAttribute("accept", REFERRAL_CAPTURAS_ACCEPT);
  document.getElementById(`${prefix}-agregar`)?.addEventListener("click", () => {
    input?.click();
  });
  input?.addEventListener("change", (e) => {
    const added = addReferralCapturaFiles(e.target.files, fileList);
    if (added === 0 && e.target.files?.length > 0) {
      // alert ya se mostró en addReferralCapturaFiles si corresponde
    }
    refreshChips(`${prefix}-chips`, fileList, prefix, fileList);
    refreshCapturasEstadoReferral(prefix, fileList);
    e.target.value = "";
  });
}

function getReferralCapturaFiles() {
  if (isBejerman()) return capturaFiles;
  if (isLegal()) return legalCapturaFiles;
  if (isChile()) return chileCapturaFiles;
  return onvioCapturaFiles;
}

function isTrazaFile(file) {
  return /\.(trc|csv|txt)$/i.test(file.name || "");
}

function setReferralTrazaUi(checked) {
  const check = document.getElementById("ref-adj-traza");
  if (!check) return;
  check.checked = checked;
  applyCardMark(document.getElementById("ref-mark-traza"), checked);
  document.getElementById("ref-card-traza")?.classList.toggle("selected", checked);
  document.getElementById("ref-traza-panel")?.classList.toggle("hidden", !checked);
}

function addTrazaFiles(fileList) {
  let added = 0;
  for (const file of fileList) {
    if (!isTrazaFile(file)) continue;
    if (!trazaFiles.some((f) => f.name === file.name && f.size === file.size)) {
      trazaFiles.push(file);
      added++;
    }
  }
  if (added > 0) setReferralTrazaUi(true);
  return added;
}

function refreshTrazaChips() {
  const el = document.getElementById("ref-traza-chips");
  const estado = document.getElementById("ref-traza-estado");
  if (!el) return;
  el.innerHTML = "";
  trazaFiles.forEach((f, index) => {
    const card = document.createElement("div");
    card.className = "plan-traza-chip";

    const ext = document.createElement("span");
    ext.className = "plan-traza-chip-ext";
    const match = /\.([^.]+)$/.exec(f.name || "");
    ext.textContent = (match?.[1] || "file").toUpperCase();

    const name = document.createElement("span");
    name.className = "plan-traza-chip-name";
    name.textContent = f.name;
    name.title = f.name;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "plan-captura-thumb-remove";
    btn.setAttribute("aria-label", `Quitar ${f.name}`);
    btn.textContent = "×";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      trazaFiles.splice(index, 1);
      refreshTrazaChips();
    });

    card.append(ext, name, btn);
    el.appendChild(card);
  });

  if (estado) {
    estado.textContent = trazaFiles.length === 0
      ? ""
      : `${trazaFiles.length} archivo(s) listo(s) para subir al generar el texto.`;
  }
}

function setupTraza() {
  document.getElementById("ref-traza-agregar")?.addEventListener("click", () => {
    document.getElementById("ref-traza-input")?.click();
  });
  document.getElementById("ref-traza-input")?.addEventListener("change", (e) => {
    const added = addTrazaFiles(e.target.files || []);
    if (added === 0 && e.target.files?.length > 0) {
      void alertSt2("Solo se admiten archivos .trc, .csv o .txt.");
    }
    refreshTrazaChips();
    e.target.value = "";
  });
}

function refreshChips(id, files, prefix, fileList) {
  const el = document.getElementById(id);
  if (!el) return;
  revokeCapturaThumbUrls(el);
  el.innerHTML = "";
  files.forEach((f, index) => {
    const isVideo = isReferralVideoFile(f);
    const isPdf = isReferralPdfFile(f);
    const isTxt = isReferralTxtFile(f);
    const isExcel = isReferralOfficeFile(f);
    const isXml = isReferralXmlFile(f);
    const isChip = isVideo || isPdf || isTxt || isExcel || isXml;
    const card = document.createElement("div");
    card.className = isChip
      ? `plan-traza-chip ${isVideo ? "plan-video-chip" : isTxt ? "plan-txt-chip" : isExcel ? "plan-excel-chip" : isXml ? "plan-xml-chip" : "plan-pdf-chip"}`
      : "plan-captura-thumb";

    let preview;
    if (isChip) {
      preview = document.createElement("span");
      preview.className = "plan-traza-chip-ext";
      const match = /\.([^.]+)$/.exec(f.name || "");
      preview.textContent = (match?.[1] || (isPdf ? "pdf" : isTxt ? "txt" : isExcel ? "xlsx" : isXml ? "xml" : "mp4")).toUpperCase();
    } else {
      preview = document.createElement("img");
      const url = URL.createObjectURL(f);
      preview.src = url;
      preview.alt = f.name;
      preview.setAttribute("data-object-url", url);
    }

    const name = document.createElement("span");
    name.className = isChip ? "plan-traza-chip-name" : "plan-captura-thumb-name";
    name.textContent = f.name;
    name.title = f.name;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "plan-captura-thumb-remove";
    btn.setAttribute("aria-label", `Quitar ${f.name}`);
    btn.textContent = "×";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      fileList.splice(index, 1);
      refreshChips(id, fileList, prefix, fileList);
      refreshCapturasEstadoReferral(prefix, fileList);
    });

    card.append(preview, name, btn);
    el.appendChild(card);
  });
}

function buildPayload() {
  const payload = {
    sistema: ctx.getSistema(),
    asunto: document.getElementById("ref-asunto")?.value.trim() || "",
    descripcion: plainValue("ref-descripcion") || null,
    pasoAPaso: plainValue("ref-paso") || null,
    ticketAvisoOmitido,
  };

  if (isBejerman()) {
    payload.version = versionSel || "";
    payload.modulo = moduloSel || "";
    payload.collation = document.getElementById("ref-collation")?.value || "";
    payload.sqlServer = document.getElementById("ref-sql-server")?.value || "";
    payload.esTecnico = esTecnico;
    payload.mamSelections = esTecnico ? { ...mamState } : {};
    payload.mamPersActuNombre = esTecnico ? mamPersActu : "";
    payload.mamTriggersDesactivados = esTecnico ? mamTriggers : "";
    payload.sdkSelections = esTecnico ? { ...sdkState } : {};
    payload.sdkAplicacionIntegracion = esTecnico ? sdkApp : "";
    payload.planilla = {
      relevada: planillaState.relevada,
      procesoFuncionaba: planillaState.procesoFuncionaba,
      reproduceError: planillaState.reproduceError,
      ultimaActualizOk: planillaState.ultimaActualizOk,
      optVinculos: planillaState.optVinculos || false,
      optBaseModelo: planillaState.optBaseModelo || false,
      optSoloCliente: planillaState.optSoloCliente || false,
      optReproduceSistematicamente: planillaState.optReproduceSistematicamente || false,
    };
    payload.adjuntos = {
      pantallas: document.getElementById("ref-adj-pantallas")?.checked,
      trazaSql: esTecnico && !!document.getElementById("ref-adj-traza")?.checked,
      backupBases: document.getElementById("ref-adj-backup")?.checked,
      backupManager: document.getElementById("ref-backup-manager")?.checked,
      backupSbda: document.getElementById("ref-backup-sbda")?.checked,
      backupCg: document.getElementById("ref-backup-cg")?.checked,
      backupSj: document.getElementById("ref-backup-sj")?.checked,
      backupOnedriveUrl: document.getElementById("ref-backup-onedrive")?.value.trim() || null,
    };
  } else if (isLegal()) {
    payload.legal = {
      produto: legalProdutoSel || "",
      modulo: legalModuloSel || "",
      ambiente: legalAmbienteSel || "",
      procesoFuncionaba: document.getElementById("ref-legal-proceso")?.checked,
      reproduceSistematicamente: document.getElementById("ref-legal-reproduce")?.checked,
      adjuntaPantallas: document.getElementById("ref-legal-pantallas")?.checked,
      hayTicket: document.getElementById("ref-legal-ticket")?.checked,
      numeroTicket: document.getElementById("ref-legal-ticket-num")?.value.trim(),
      tecnico: document.getElementById("ref-legal-tecnico")?.value.trim(),
      reproduceConTicket: document.getElementById("ref-legal-rep-ticket")?.checked,
      reproduceHomologacao: document.getElementById("ref-legal-rep-homolog")?.checked,
      reproduceOutroUsuario: document.getElementById("ref-legal-rep-usuario")?.checked,
      adjuntaPlanilhaImport: document.getElementById("ref-legal-planilha")?.checked,
      adjuntaLogIntegracao: document.getElementById("ref-legal-log")?.checked,
      chaveRegistro: document.getElementById("ref-legal-chave")?.value.trim(),
      usuarioOnePass: document.getElementById("ref-legal-usuario")?.value.trim(),
      escritorio: document.getElementById("ref-legal-escritorio")?.value.trim(),
    };
  } else if (isChile()) {
    payload.chile = buildChileReferralPayload();
  } else {
    payload.onvio = {
      procesoFuncionaba: document.getElementById("ref-onvio-proceso")?.checked,
      reproduceSistematicamente: document.getElementById("ref-onvio-reproduce")?.checked,
      adjuntaPantallas: document.getElementById("ref-onvio-pantallas")?.checked,
      hayTicket: document.getElementById("ref-onvio-ticket")?.checked,
      numeroTicket: document.getElementById("ref-onvio-ticket-num")?.value.trim(),
      tecnico: document.getElementById("ref-onvio-tecnico")?.value.trim(),
      reproduceConTicket: document.getElementById("ref-onvio-rep-ticket")?.checked,
      reproduceEmpresaPrueba: document.getElementById("ref-onvio-rep-prueba")?.checked,
      usuarioContador: document.getElementById("ref-onvio-usuario")?.value.trim(),
      empresa: document.getElementById("ref-onvio-empresa")?.value.trim(),
      ejercicioNumero: document.getElementById("ref-onvio-ejercicio")?.value.trim(),
    };
  }
  return payload;
}

function pickReferralCapturaFiles(payload) {
  const files = getReferralCapturaFiles();
  if (files.length > 0) {
    if (isBejerman()) {
      if (!payload.adjuntos) payload.adjuntos = {};
      payload.adjuntos.pantallas = true;
    } else if (isLegal()) {
      if (!payload.legal) payload.legal = {};
      payload.legal.adjuntaPantallas = true;
    } else if (isChile()) {
      if (!payload.chile) payload.chile = {};
      payload.chile.adjuntaPantallas = true;
    } else {
      if (!payload.onvio) payload.onvio = {};
      payload.onvio.adjuntaPantallas = true;
    }
    return files;
  }

  const marcado = isBejerman()
    ? !!payload.adjuntos?.pantallas
    : isLegal()
      ? !!payload.legal?.adjuntaPantallas
      : isChile()
        ? !!payload.chile?.adjuntaPantallas
        : !!payload.onvio?.adjuntaPantallas;
  return marcado ? files : [];
}

async function subirCapturasReferral(files) {
  const form = new FormData();
  files.forEach((f) => form.append("capturas", f, f.name || "captura.png"));
  const response = await fetch("/api/planillas/capturas/upload", { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.error || data.title || "Error al subir capturas");
  }
  return (data.enlaces || []).filter((e) => e?.url);
}

async function subirTrazasReferral(files) {
  const form = new FormData();
  files.forEach((f) => form.append("trazas", f, f.name || "traza.trc"));
  const response = await fetch("/api/planillas/trazas/upload", { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.error || data.title || "Error al subir traza");
  }
  return (data.enlaces || []).filter((e) => e?.url);
}

async function generarReferral(copiar) {
  const status = document.getElementById("ref-status");
  const btnCopiar = document.getElementById("ref-btn-copiar");
  const btnVer = document.getElementById("ref-btn-ver-planilla");
  const payload = buildPayload();
  const files = pickReferralCapturaFiles(payload);
  const trazas = isBejerman() && esTecnico ? [...trazaFiles] : [];
  if (trazas.length > 0) {
    if (!payload.adjuntos) payload.adjuntos = {};
    payload.adjuntos.trazaSql = true;
  }
  const quierePantallas = isBejerman()
    ? !!payload.adjuntos?.pantallas
    : isLegal()
      ? !!payload.legal?.adjuntaPantallas
      : isChile()
        ? !!payload.chile?.adjuntaPantallas
        : !!payload.onvio?.adjuntaPantallas;

  // LEGAL: si marcó capturas tiene que subirlas. Bejerman/Onvio permiten generar sin subir (van en comentarios).
  if (isLegal() && quierePantallas && files.length === 0) {
    void alertSt2(
      "Marcaste capturas pero no hay archivos. Usá «Examinar imágenes, video, PDF o TXT».",
      { title: "Falta completar" },
    );
    status.textContent = "Faltan capturas para adjuntar.";
    return;
  }

  try {
    if (btnCopiar) btnCopiar.disabled = true;
    if (btnVer) btnVer.disabled = true;
    payload.capturasEnlaces = [];
    if (files.length > 0) {
      paintStatus(status, "Subiendo capturas…");
      payload.capturasEnlaces = await subirCapturasReferral(files);
      if (payload.capturasEnlaces.length === 0) {
        throw new Error("No se obtuvieron links de las capturas subidas.");
      }
    }

    if (trazas.length > 0) {
      paintStatus(status, "Subiendo traza…");
      payload.trazaEnlaces = await subirTrazasReferral(trazas);
      if (payload.trazaEnlaces.length === 0) {
        throw new Error("No se obtuvieron links de la traza subida.");
      }
    }

    paintStatus(status, "Generando…");
    const response = await fetch("/api/planillas/referral/generar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (data.code === "ticket_confirm") {
        const ticketId = isLegal() ? "ref-legal-ticket" : "ref-onvio-ticket";
        const panelId = isLegal() ? "ref-legal-ticket-panel" : "ref-onvio-ticket-panel";
        if (await askSt2("¿Se solicitó ticket de servicio?", { title: "Ticket de servicio" })) {
          document.getElementById(ticketId).checked = true;
          document.getElementById(panelId)?.classList.remove("hidden");
          await alertSt2("Completá los datos del ticket y volvé a generar.");
        } else {
          await alertSt2(
            "Es probable que I+D solicite un ticket de servicio para el análisis del caso.",
            { title: "Aviso" },
          );
          ticketAvisoOmitido = true;
        }
        paintStatus(status, "");
        return;
      }
      throw new Error(data.error || data.detail || data.title || "Error al generar Referral I+D");
    }

    const capturasMsg = data.capturasSubidas > 0
      ? ` (${data.capturasSubidas} captura(s) con link en el texto)`
      : "";
    const trazasMsg = (payload.trazaEnlaces?.length || 0) > 0
      ? ` (${payload.trazaEnlaces.length} traza(s) con link de descarga)`
      : "";
    if (copiar) {
      await navigator.clipboard.writeText(data.texto);
      paintStatus(status, `Texto copiado al portapapeles.${capturasMsg}${trazasMsg}`);
    } else {
      const texto = data.texto;
      showPlanTextPreview("ref-text-preview", texto);
      paintStatus(status, `Planilla lista.${capturasMsg}${trazasMsg} Podés copiar desde el panel de vista previa.`);
    }
    planillaStepDone = true;
    syncReferralStepCompletion();
  } catch (ex) {
    paintStatus(status, ex.message || "Error", { error: true });
    void errorSt2(ex.message || "Error");
  } finally {
    if (btnCopiar) btnCopiar.disabled = false;
    if (btnVer) btnVer.disabled = false;
  }
}

async function mejorarReferralIa() {
  const status = document.getElementById("ref-status");
  const btn = document.getElementById("ref-btn-ia");
  referralIaUndo?.saveSnapshot();
  if (btn) btn.disabled = true;
  if (status) {
    status.textContent = "";
    status.classList.remove("is-error");
  }

  try {
    const response = await fetch("/api/planillas/referral/mejorar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ form: buildPayload() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      referralIaUndo?.clearSnapshot();
      const msg = data.detail || data.title || data.error || `Error ${response.status}`;
      if (status) {
        status.textContent = msg;
        status.classList.add("is-error");
      }
      void errorSt2(msg);
      return;
    }

    let updated = 0;
    if (data.asunto) {
      document.getElementById("ref-asunto").value = data.asunto;
      updated += 1;
    }
    if (data.descripcion) {
      setField("ref-descripcion", data.descripcion);
      updated += 1;
    }
    if (data.pasoAPaso) {
      setField("ref-paso", data.pasoAPaso);
      updated += 1;
    }

    if (updated === 0) {
      referralIaUndo?.clearSnapshot();
      const msg = "La IA respondió pero no se pudieron aplicar cambios en los campos.";
      if (status) {
        status.textContent = msg;
        status.classList.add("is-error");
      }
      void errorSt2(msg);
      return;
    }

    if (status) {
      status.textContent = "";
      status.classList.remove("is-error");
    }
    notifyIaUndoHint("ref-btn-ia-undo");
  } catch (ex) {
    referralIaUndo?.clearSnapshot();
    const msg = ex?.message || "Error al mejorar con IA";
    if (status) {
      status.textContent = msg;
      status.classList.add("is-error");
    }
    void errorSt2(msg);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function setField(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  el.value = value;
}

function resetReferralForm({ keepLegalHub = false } = {}) {
  referralIaUndo?.clearSnapshot();
  if (isLegal() && !keepLegalHub) resetLegalReferralHub();
  resetChileReferral();
  versionSel = null;
  moduloSel = null;
  legalProdutoSel = null;
  legalModuloSel = null;
  legalAmbienteSel = null;
  capturaFiles.length = 0;
  trazaFiles.length = 0;
  onvioCapturaFiles.length = 0;
  legalCapturaFiles.length = 0;
  chileCapturaFiles.length = 0;
  ticketAvisoOmitido = false;
  mamState = {};
  sdkState = {};
  mamPersActu = "";
  mamTriggers = "";
  sdkApp = "";
  planillaState = { relevada: false, procesoFuncionaba: false, reproduceError: false, ultimaActualizOk: false };
  refStep = 1;
  maxStepReached = 1;
  planillaStepDone = false;
  document.getElementById("ref-asunto").value = "";
  ["ref-descripcion", "ref-paso"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  document.querySelectorAll("#ref-bejerman-post input[type=checkbox], #ref-onvio-panel input[type=checkbox], #ref-legal-panel input[type=checkbox]").forEach((c) => { c.checked = false; });
  document.querySelectorAll(".plan-adj-card, .plan-backup-base-card, .plan-onvio-card").forEach((el) => el.classList.remove("selected"));
  document.querySelectorAll(".plan-adj-card .card-mark, .plan-onvio-card .card-mark").forEach((mark) => applyCardMark(mark, false));
  clearBackupBases();
  clearOnvioTicketFields();
  clearLegalTicketFields();
  ["ref-legal-chave", "ref-legal-usuario", "ref-legal-escritorio", "ref-onvio-usuario", "ref-onvio-empresa", "ref-onvio-ejercicio"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
  ["ref-capturas-panel", "ref-traza-panel", "ref-backup-panel", "ref-onvio-capturas", "ref-onvio-ticket-panel", "ref-legal-capturas", "ref-legal-ticket-panel", "ref-chile-capturas", "ref-chile-bases-panel"].forEach((id) => {
    document.getElementById(id)?.classList.add("hidden");
  });
  revokeCapturaThumbUrls(document.getElementById("ref-capturas-chips"));
  revokeCapturaThumbUrls(document.getElementById("ref-onvio-capt-chips"));
  revokeCapturaThumbUrls(document.getElementById("ref-legal-capt-chips"));
  revokeCapturaThumbUrls(document.getElementById("ref-chile-capt-chips"));
  document.getElementById("ref-capturas-chips").innerHTML = "";
  document.getElementById("ref-traza-chips").innerHTML = "";
  document.getElementById("ref-onvio-capt-chips").innerHTML = "";
  document.getElementById("ref-legal-capt-chips").innerHTML = "";
  document.getElementById("ref-chile-capt-chips").innerHTML = "";
  document.getElementById("ref-capturas-estado").textContent = "";
  document.getElementById("ref-traza-estado").textContent = "";
  document.getElementById("ref-onvio-capt-estado").textContent = "";
  document.getElementById("ref-legal-capt-estado").textContent = "";
  document.getElementById("ref-chile-capt-estado").textContent = "";
  document.getElementById("ref-status").textContent = "";
  clearPlanTextPreview("ref-text-preview");
  updateReferralPanels();
}

async function openMamModal() {
  const { runMamDialog } = await loadReferralDialogs();
  const result = await runMamDialog(ctx.getConfig()?.referral, { mamState, mamPersActu, mamTriggers });
  if (!result) return;
  mamState = result.mamState;
  mamPersActu = result.mamPersActu;
  mamTriggers = result.mamTriggers;
  updateCheckStatuses();
}

async function openSdkModal() {
  const { runSdkDialog } = await loadReferralDialogs();
  const result = await runSdkDialog(ctx.getConfig()?.referral, { sdkState, sdkApp });
  if (!result) return;
  sdkState = result.sdkState;
  sdkApp = result.sdkApp;
  updateCheckStatuses();
}

async function openPlanillaModalAsync() {
  const { runPlanillaDialog } = await loadReferralDialogs();
  const result = await runPlanillaDialog(planillaState);
  if (!result) return;
  planillaState = { ...planillaState, ...result };
  updateCheckStatuses();
}
