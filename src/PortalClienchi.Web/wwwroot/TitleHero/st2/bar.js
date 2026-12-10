// Barra de ST² arriba del juego, solo para usuarios de ST² con sesión (los invitados no ven nada).
// Es la misma barra de la web (/?barra=1 en un iframe, ver js/st2-bar-mode.js): logo, tarjeta con
// el blobatar y su menú, globo de mensajes y campanita. Mientras no confirma la sesión, no se ve.

export function initSt2Bar() {
  fetch('/api/titlehero/me', { credentials: 'include' })
    .then((r) => (r.ok ? r.json() : null))
    .then((me) => { if (me?.st2) mountBar(); })
    .catch(() => { /* sin servidor: sin barra */ });
}

function mountBar() {
  const root = document.documentElement;
  const frame = document.createElement('iframe');
  frame.className = 'st2bar-frame';
  frame.title = 'Barra de ST²';
  frame.src = '/?barra=1';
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
      frame.classList.add('is-ready');
      root.classList.add('st2bar-on');
      window.dispatchEvent(new Event('resize'));   // el juego recalcula su tamaño con la barra
    }
    // Sin sesión (o cerró sesión desde el menú): se saca la barra y queda el juego solo.
    if (d.state === 'gone') remove();
    if ('open' in d) frame.classList.toggle('is-open', !!d.open);
  });
}
