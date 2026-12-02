/**
 * Aviso con mecha (idea de Swipe Toast de React Bits): abajo al centro, con una mecha que se va
 * consumiendo y un botón "Deshacer". Mientras la mecha no se termina, la acción se puede frenar.
 * - Deshacer: llama a onUndo.
 * - Se termina la mecha, se desliza el aviso hacia un costado o llega otro aviso: llama a onCommit.
 * - Si se cierra la página con la mecha encendida, también se confirma (onCommit).
 */

let current = null;

function prefersReducedMotion() {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function showFuseToast({ text, seconds = 7, undoLabel = "Deshacer", onUndo, onCommit } = {}) {
  current?.settle("commit");

  const el = document.createElement("div");
  el.className = "st2-fuse-toast";
  el.setAttribute("role", "status");
  el.style.setProperty("--st2-fuse-ms", `${Math.round(seconds * 1000)}ms`);
  el.innerHTML = `
    <span class="st2-fuse-toast__text"></span>
    <button type="button" class="st2-fuse-toast__undo"></button>
    <span class="st2-fuse-toast__fuse" aria-hidden="true"><span class="st2-fuse-toast__spark"></span></span>`;
  el.querySelector(".st2-fuse-toast__text").textContent = text || "";
  el.querySelector(".st2-fuse-toast__undo").textContent = undoLabel;
  document.body.appendChild(el);

  let done = false;
  const timer = window.setTimeout(() => settle("commit"), seconds * 1000);

  function settle(kind, swipeDir = 0) {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener("pagehide", onPageHide);
    if (current?.el === el) current = null;
    el.classList.remove("is-open");
    if (swipeDir) el.style.setProperty("--st2-fuse-out", `${swipeDir * 120}%`);
    el.classList.add(swipeDir ? "is-swiped" : "is-leaving");
    window.setTimeout(() => el.remove(), prefersReducedMotion() ? 0 : 260);
    try {
      if (kind === "undo") onUndo?.();
      else onCommit?.();
    } catch (err) {
      console.warn("[st2-fuse-toast]", err);
    }
  }

  const onPageHide = () => settle("commit");
  window.addEventListener("pagehide", onPageHide);

  el.querySelector(".st2-fuse-toast__undo").addEventListener("click", () => settle("undo"));

  // Deslizar hacia un costado lo descarta (y confirma la acción).
  let startX = null;
  let dx = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".st2-fuse-toast__undo")) return;
    startX = e.clientX;
    dx = 0;
    el.setPointerCapture?.(e.pointerId);
    el.classList.add("is-dragging");
  });
  el.addEventListener("pointermove", (e) => {
    if (startX === null) return;
    dx = e.clientX - startX;
    el.style.setProperty("--st2-fuse-dx", `${dx}px`);
  });
  const endDrag = () => {
    if (startX === null) return;
    startX = null;
    el.classList.remove("is-dragging");
    if (Math.abs(dx) > 90) settle("commit", Math.sign(dx));
    else el.style.setProperty("--st2-fuse-dx", "0px");
  };
  el.addEventListener("pointerup", endDrag);
  el.addEventListener("pointercancel", endDrag);

  current = { el, settle };
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-open")));
  return { dismiss: () => settle("commit"), undo: () => settle("undo") };
}
