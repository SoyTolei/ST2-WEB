// Barra de ST² arriba del juego, solo para usuarios de ST² con sesión (los invitados no ven nada).
// Es la misma barra de la web (/?barra=1 en un iframe, ver js/st2-bar-mode.js): logo, tarjeta con
// el blobatar y su menú, globo de mensajes y campanita. Mientras no confirma la sesión, no se ve.

// Con reintentos: si Cloudflare corta un pedido (muchos juntos al cargar el juego) antes la barra no salía.
export function initSt2Bar(attempt = 0) {
  fetch('/api/titlehero/me', { credentials: 'include', cache: 'no-store' })
    .then((r) => { if (r.status === 429 || r.status >= 500) throw new Error('reintentar'); return r.ok ? r.json() : null; })
    .then((me) => { if (me?.st2) mountBar(); })
    .catch(() => { if (attempt < 4) setTimeout(() => initSt2Bar(attempt + 1), 1500 * (attempt + 1)); });
}

function mountBar() {
  const root = document.documentElement;
  const frame = document.createElement('iframe');
  frame.className = 'st2bar-frame';
  frame.title = 'Barra de ST²';
  frame.src = '/?barra=1';
  // si la barra no avisa «ready» en un rato (se cortó algún pedido), se recarga el iframe (hasta 3 veces)
  let ready = false, reloads = 0;
  const watchdog = () => setTimeout(() => {
    if (ready || !frame.isConnected || reloads >= 3) return;
    reloads += 1; frame.src = `/?barra=1&r=${reloads}`; watchdog();
  }, 9000);
  watchdog();
  frame.setAttribute('allowtransparency', 'true');
  document.body.appendChild(frame);

  const remove = () => {
    frame.remove();
    root.classList.remove('st2bar-on');
  };

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin || e.source !== frame.contentWindow) return;
    const d = e.data;
    if (!d || d.type !== 'st2bar') return;
    if (typeof d.h === 'number' && d.h > 0) root.style.setProperty('--st2bar-h', `${Math.round(d.h)}px`);
    if (d.state === 'ready') {
      ready = true;
      frame.classList.add('is-ready');
      root.classList.add('st2bar-on');
      window.dispatchEvent(new Event('resize'));   // el juego recalcula su tamaño con la barra
    }
    // Sin sesión (o cerró sesión desde el menú): se saca la barra y queda el juego solo.
    if (d.state === 'gone') remove();
    if ('open' in d) frame.classList.toggle('is-open', !!d.open);
  });
}
