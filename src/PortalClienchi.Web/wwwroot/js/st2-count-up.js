/**
 * Count Up (idea de React Bits): los números suben rodando hasta su valor en vez de aparecer
 * de golpe.
 * - countUp(el, hasta, { desde }) anima un número puntual (por ejemplo, un badge que cambia).
 * - Cualquier elemento con data-count-up="N" que aparezca en la página arranca en 0 y sube
 *   solo hasta N (lo detecta un observador; no hace falta llamar a nada).
 */

const DURATION_MS = 750;

function prefersReducedMotion() {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

const running = new WeakMap();

export function countUp(el, to, { from = 0, duration = DURATION_MS, format = (n) => String(n) } = {}) {
  if (!el) return;
  const target = Math.round(Number(to) || 0);
  const start = Math.round(Number(from) || 0);
  if (running.has(el)) cancelAnimationFrame(running.get(el));
  if (start === target || prefersReducedMotion()) {
    el.textContent = format(target);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / duration);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = format(Math.round(start + (target - start) * eased));
    if (t < 1) running.set(el, requestAnimationFrame(step));
    else running.delete(el);
  };
  el.textContent = format(start);
  running.set(el, requestAnimationFrame(step));
}

function runIn(root) {
  if (!(root instanceof Element)) return;
  const nodes = root.matches?.("[data-count-up]") ? [root] : [];
  nodes.push(...root.querySelectorAll("[data-count-up]"));
  for (const el of nodes) {
    if (el.dataset.countUpDone === "1") continue;
    el.dataset.countUpDone = "1";
    countUp(el, Number(el.dataset.countUp));
  }
}

let observing = false;
export function initCountUps() {
  if (observing || typeof MutationObserver === "undefined") return;
  observing = true;
  runIn(document.body);
  new MutationObserver((records) => {
    for (const r of records) for (const node of r.addedNodes) runIn(node);
  }).observe(document.body, { childList: true, subtree: true });
}
