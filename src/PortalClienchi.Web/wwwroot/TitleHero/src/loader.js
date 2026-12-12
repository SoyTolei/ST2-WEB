// Carga de imágenes y JSON del juego con cola y reintentos.
// En producción el sitio pasa por Cloudflare, que corta con 429 cuando llegan muchos pedidos juntos:
// acá se piden de a pocos y, si uno rebota, se vuelve a pedir con una espera creciente.
const MAX_AT_ONCE = 6;
const MAX_TRIES = 6;
let running = 0;
const queue = [];

const withTry = (url, n) => (n ? `${url}${url.includes('?') ? '&' : '?'}r=${n}` : url);
const wait = (n) => Math.min(8000, 700 * 2 ** n) + Math.random() * 300;

function pump() {
  while (running < MAX_AT_ONCE && queue.length) {
    const job = queue.shift();
    running++;
    job(() => { running--; pump(); });
  }
}

// Carga `src` en `img` (o en una imagen nueva). Prioridad alta = adelante en la cola.
export function loadImage(src, img = new Image(), { first = false } = {}) {
  let tries = 0;
  const attempt = (done) => {
    img.onload = () => { done(); };
    img.onerror = () => {
      done();
      if (++tries < MAX_TRIES) setTimeout(() => { queue.unshift(attempt); pump(); }, wait(tries));
    };
    img.src = withTry(src, tries);
  };
  if (first) queue.unshift(attempt); else queue.push(attempt);
  pump();
  return img;
}

// fetch de JSON con reintento ante 429 / 5xx / red caída.
export async function fetchJson(url) {
  for (let n = 0; n < MAX_TRIES; n++) {
    try {
      const r = await fetch(withTry(url, n));
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (String(e.message).startsWith('HTTP ')) throw e;
    }
    await new Promise((res) => setTimeout(res, wait(n + 1)));
  }
  throw new Error('no se pudo cargar ' + url);
}

// <img> de los paneles (íconos, retratos, objetos): si una falla, se reintenta antes de que corra su onerror
// (que la oculta o pone un reemplazo). Se escucha en captura, así que se adelanta al handler del propio <img>.
export function installImgRetry(root = document) {
  root.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest('.tbh-root, .tbh-camp, .tbh-bossintro, .tbh-dock, .tbh-lore')) return;
    const n = +(img.dataset.retry || 0);
    if (n >= MAX_TRIES - 1 || img.src.startsWith('data:')) return;      // se rindió: que actúe su onerror
    e.stopImmediatePropagation();
    img.dataset.retry = String(n + 1);
    const base = img.dataset.src0 || (img.dataset.src0 = img.src.replace(/[?&]r=\d+$/, ''));
    setTimeout(() => { img.src = withTry(base, n + 1); }, wait(n + 1));
  }, true);
}
