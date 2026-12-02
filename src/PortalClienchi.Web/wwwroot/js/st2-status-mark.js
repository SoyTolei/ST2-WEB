/**
 * Status Mark (idea de React Bits): al lado del texto de estado de una generación aparece un
 * aro que gira mientras trabaja y termina en tilde (salió bien) o en cruz (falló).
 *
 * paintStatus(el, texto, { error }) reemplaza a `el.textContent = texto` y decide solo qué marca va:
 * - "Generando…", "Subiendo…", "Mejorando…" → aro girando.
 * - Lo primero que se escribe después (sin error) → tilde; con error → cruz.
 * - La tilde se mantiene si enseguida (≤ 1,5 s) llega otro mensaje de éxito, por ejemplo
 *   "Planilla generada." seguido de "Texto copiado al portapapeles.".
 * - Cualquier otro mensaje va sin marca.
 */

const BUSY_RE = /^(Generando|Subiendo|Mejorando|Exportando)/i;
const KEEP_DONE_MS = 1500;

const MARK_SVG = `
  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <circle class="st2-status-mark__ring" cx="10" cy="10" r="8"/>
    <path class="st2-status-mark__tick" d="M6 10.4l2.7 2.7L14.2 7.6"/>
    <path class="st2-status-mark__cross" d="M7.2 7.2l5.6 5.6M12.8 7.2l-5.6 5.6"/>
  </svg>`;

function stateFor(el, text, error) {
  const prev = el.dataset.st2Mark || "";
  const doneAt = Number(el.dataset.st2MarkAt || 0);
  if (!text) return "";
  if (BUSY_RE.test(text)) return "busy";
  if (error) return prev === "busy" ? "error" : "";
  if (prev === "busy") return "done";
  if (prev === "done" && Date.now() - doneAt <= KEEP_DONE_MS) return "done";
  return "";
}

export function paintStatus(el, text, { error = false } = {}) {
  if (!el) return;
  const msg = String(text || "");
  const state = stateFor(el, msg, error);
  el.dataset.st2Mark = state;
  if (state === "done" && el.querySelector(".st2-status-mark.is-done")) {
    // Ya está la tilde: solo cambia el texto (no se vuelve a dibujar).
    const label = el.querySelector(".st2-status-mark-text");
    if (label) {
      label.textContent = msg;
      return;
    }
  }
  if (state === "done") el.dataset.st2MarkAt = String(Date.now());
  if (!state) {
    el.textContent = msg;
    return;
  }
  const mark = document.createElement("span");
  mark.className = `st2-status-mark is-${state}`;
  mark.innerHTML = MARK_SVG;
  const label = document.createElement("span");
  label.className = "st2-status-mark-text";
  label.textContent = msg;
  el.replaceChildren(mark, label);
}
