// Ranking de ST² Title Hero (agregado de ST², aparte del motor del juego).
// - Usuario de ST² con sesión: entra con el nombre de su cuenta, sin preguntar nada.
// - Sin cuenta: se le pregunta un nombre una vez (queda en este navegador) y juega como invitado.
// Cada 30 s (y al salir) manda el mejor progreso: stage superado, nivel máximo y enemigos vencidos.

const NAME_KEY = 'tbh-ranking-name';
const SKIP_KEY = 'tbh-ranking-skip';
const SEND_EVERY_MS = 30000;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => Number(n || 0).toLocaleString('es-AR');

function readName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}
function saveName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* sin guardado */ }
}

export function initRanking({ getGame, button }) {
  let me = { st2: false, name: '' };
  let lastSent = '';

  const playerName = () => (me.st2 ? me.name : readName());

  const snapshot = () => {
    const s = getGame()?.s;
    if (!s || !s.heroes || !s.heroes.length) return null;
    const maxLevel = Math.max(0, ...s.heroes.map((h) => h.level || 0), ...Object.values(s.bench || {}).map((h) => h.level || 0));
    return { cleared: s.cleared || 0, maxLevel, kills: s.totalKills || 0 };
  };

  const send = (beacon = false) => {
    const snap = snapshot();
    const name = playerName();
    if (!snap || !name) return;
    const body = JSON.stringify({ name, ...snap });
    if (body === lastSent) return;
    lastSent = body;
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon('/api/titlehero/score', new Blob([body], { type: 'application/json' }));
      return;
    }
    fetch('/api/titlehero/score', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body, keepalive: true,
    }).catch(() => { lastSent = ''; });
  };

  // ---------- Ventanas ----------
  const close = (el) => { el.classList.add('out'); setTimeout(() => el.remove(), 180); };

  const askName = ({ force = false } = {}) => new Promise((resolve) => {
    if (me.st2) return resolve(me.name);
    if (!force && readName()) return resolve(readName());
    const el = document.createElement('div');
    el.className = 'st2r-overlay';
    el.innerHTML = `
      <form class="st2r-card st2r-ask" autocomplete="off">
        <b class="st2r-title">Ranking</b>
        <p>¿Con qué nombre querés aparecer en el ranking?</p>
        <input class="st2r-input" name="n" maxlength="24" placeholder="Tu nombre" value="${esc(readName())}" aria-label="Tu nombre para el ranking">
        <span class="st2r-err" role="alert"></span>
        <div class="st2r-actions">
          <button type="submit" class="st2r-btn">Guardar</button>
          <button type="button" class="st2r-btn st2r-btn--ghost" data-skip>Ahora no</button>
        </div>
        <small>Jugás sin cuenta de ST²: el nombre queda en este navegador.</small>
      </form>`;
    document.body.appendChild(el);
    const form = el.querySelector('form');
    const input = el.querySelector('input');
    const err = el.querySelector('.st2r-err');
    setTimeout(() => input.focus(), 50);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.replace(/\s+/g, ' ').trim();
      if (name.length < 2) { err.textContent = 'Poné al menos 2 letras.'; input.focus(); return; }
      saveName(name);
      try { sessionStorage.removeItem(SKIP_KEY); } catch { /* */ }
      lastSent = '';
      close(el);
      send();
      resolve(name);
    });
    el.querySelector('[data-skip]').addEventListener('click', () => {
      try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* */ }
      close(el);
      resolve('');
    });
  });

  const showRanking = async () => {
    send();
    const el = document.createElement('div');
    el.className = 'st2r-overlay';
    el.innerHTML = `<div class="st2r-card st2r-board" role="dialog" aria-label="Ranking"><b class="st2r-title">Ranking</b><div class="st2r-body"><p class="st2r-empty">Cargando…</p></div><div class="st2r-foot"></div><button type="button" class="st2r-btn" data-close>Cerrar</button></div>`;
    document.body.appendChild(el);
    const doClose = () => close(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) doClose(); });
    document.addEventListener('keydown', function onKey(e) { if (e.key === 'Escape') { doClose(); document.removeEventListener('keydown', onKey); } });

    const foot = el.querySelector('.st2r-foot');
    const name = playerName();
    foot.innerHTML = me.st2
      ? `Jugás como <b>${esc(name)}</b> (cuenta de ST²)`
      : name
        ? `Jugás como <b>${esc(name)}</b> · <button type="button" class="st2r-link" data-rename>Cambiar nombre</button>`
        : `<button type="button" class="st2r-link" data-rename>Poné tu nombre para entrar al ranking</button>`;
    foot.querySelector('[data-rename]')?.addEventListener('click', async () => { doClose(); await askName({ force: true }); showRanking(); });

    const body = el.querySelector('.st2r-body');
    try {
      const res = await fetch('/api/titlehero/ranking', { credentials: 'include' });
      const { rows = [] } = await res.json();
      if (!rows.length) { body.innerHTML = '<p class="st2r-empty">Todavía no hay nadie. ¡Sé el primero!</p>'; return; }
      body.innerHTML = `<table class="st2r-table">
        <thead><tr><th>#</th><th>Jugador</th><th>Progreso</th><th>Nivel</th><th>Enemigos</th></tr></thead>
        <tbody>${rows.map((r) => `<tr class="${r.isMe ? 'is-me' : ''}">
          <td>${r.position <= 3 ? ['🥇', '🥈', '🥉'][r.position - 1] : r.position}</td>
          <td>${esc(r.name)}${r.isSt2 ? '' : ' <span class="st2r-tag">invitado</span>'}</td>
          <td>${esc(r.stage)}</td><td>${r.maxLevel}</td><td>${fmt(r.kills)}</td></tr>`).join('')}</tbody></table>`;
    } catch {
      body.innerHTML = '<p class="st2r-empty">No se pudo cargar el ranking. Probá de nuevo en un rato.</p>';
    }
  };

  button?.addEventListener('click', (e) => { e.preventDefault(); showRanking(); });

  // ---------- Arranque ----------
  (async () => {
    try {
      const res = await fetch('/api/titlehero/me', { credentials: 'include' });
      if (res.ok) me = await res.json();
    } catch { /* sin servidor: se juega igual, sin ranking */ }
    let skipped = false;
    try { skipped = sessionStorage.getItem(SKIP_KEY) === '1'; } catch { /* */ }
    if (!me.st2 && !readName() && !skipped) await askName();
    send();
  })();

  setInterval(() => send(), SEND_EVERY_MS);   // también con la pestaña en segundo plano (el juego sigue)
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); });
  window.addEventListener('pagehide', () => send(true));
}
