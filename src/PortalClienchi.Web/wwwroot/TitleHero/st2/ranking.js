// Ranking de ST² Title Hero (agregado de ST², aparte del motor del juego).
// - Usuario de ST² con sesión: entra con el nombre de su cuenta, sin preguntar nada.
// - Sin cuenta: se le pregunta un nombre una vez (queda en este navegador) y juega como invitado.
// Cada 30 s (y al salir) manda el mejor progreso: stage superado, nivel máximo y enemigos vencidos.

import { tbhDialog } from '../src/dialog.js';

const NAME_KEY = 'tbh-ranking-name';
const SEND_EVERY_MS = 30000;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => Number(n || 0).toLocaleString('es-AR');

function readName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}
function saveName(name) {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* sin guardado */ }
}

export function initRanking({ getGame, board }) {
  let me = { st2: false, name: '' };
  let lastSent = '';

  const playerName = () => (me.st2 ? me.name : readName());

  const snapshot = () => {
    const s = getGame()?.s;
    if (!s || !s.heroes || !s.heroes.length) return null;
    const maxLevel = Math.max(0, ...s.heroes.map((h) => h.level || 0), ...Object.values(s.bench || {}).map((h) => h.level || 0));
    return { cleared: s.cleared || 0, maxLevel, kills: s.totalKills || 0, wipes: s.stats?.wipes || 0, heroes: s.heroes.map((h) => h.cls).join(',') };
  };

  const HERO_NAME = { knight: 'El Caballero', ranger: 'El Arquero', sorcerer: 'La Hechicera Ajam', priest: 'La Sacerdotisa', hunter: 'El especialista', chef: 'El Cocinero', fisher: 'El Pescador', dad: 'El Padre de Pedro' };
  // la carita de cada héroe (mini retrato de assets/ui/heads); con el nombre al pasar el mouse
  const heroNames = (h) => String(h || '').split(',').filter(Boolean).map((c) => `<span class="st2r-head" title="${esc(HERO_NAME[c] || c)}"><img src="/TitleHero/assets/ui/heads/${esc(c)}.png" alt="${esc(HERO_NAME[c] || c)}" width="30" height="30" loading="lazy"/></span>`).join('') || '—';

  const send = (beacon = false) => {
    const snap = snapshot();
    const name = playerName();
    if (!snap || !name) return;
    const body = JSON.stringify({ name, ...snap, season: 4 });   // temporada 4: reinicio del 21/12/2026 (el servidor ignora clientes viejos)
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
        <p>${force ? '¿Con qué nombre querés aparecer en el ranking?' : 'Para jugar sin cuenta de ST² necesitás un nombre: así te identificamos en el ranking.'}</p>
        <input class="st2r-input" name="n" maxlength="24" placeholder="Tu nombre" value="${esc(readName())}" aria-label="Tu nombre para el ranking">
        <span class="st2r-err" role="alert"></span>
        <div class="st2r-actions">
          <button type="submit" class="st2r-btn">${force ? 'Guardar' : '¡A jugar!'}</button>
          ${force && readName() ? '<button type="button" class="st2r-btn st2r-btn--ghost" data-skip>Cancelar</button>' : ''}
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
      lastSent = '';
      close(el);
      send();
      resolve(name);
    });
    // sin cuenta de ST² el nombre es obligatorio: solo se puede cancelar un cambio de nombre (ya tiene uno)
    el.querySelector('[data-skip]')?.addEventListener('click', () => { close(el); resolve(readName()); });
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
    const admin = !!me.admin;
    let rows = [];
    const medal = (r) => (r.blocked ? '⛔' : r.position >= 1 && r.position <= 3 ? ['🥇', '🥈', '🥉'][r.position - 1] : r.position);
    const adminCell = (r, i) => `<td class="st2r-admin">
        <button type="button" data-adm="rename" data-i="${i}" title="Cambiar el nombre">✎</button>
        <button type="button" data-adm="block" data-i="${i}" title="${r.blocked ? 'Desbloquear' : 'Bloquear: no aparece más'}">${r.blocked ? '↺' : '⛔'}</button>
        <button type="button" data-adm="delete" data-i="${i}" title="Borrar del ranking">🗑</button></td>`;
    const load = async () => {
      try {
        const res = await fetch('/api/titlehero/ranking', { credentials: 'include' });
        ({ rows = [] } = await res.json());
        renderBoard(rows);
        if (!rows.length) { body.innerHTML = '<p class="st2r-empty">Todavía no hay nadie. ¡Sé el primero!</p>'; return; }
        // para comparar con justicia: entre los que llegaron igual de lejos, quién cayó menos veces
        const mine = rows.find((r) => r.isMe && !r.blocked);
        let fair = '';
        if (mine) {
          const same = rows.filter((r) => !r.blocked && r.cleared === mine.cleared).sort((a, b) => (a.wipes || 0) - (b.wipes || 0));
          const place = same.findIndex((r) => r === mine) + 1;
          fair = `<p class="st2r-fair">Estás en el puesto <b>${mine.position}</b> con <b>${fmt(mine.wipes || 0)}</b> caída${(mine.wipes || 0) === 1 ? '' : 's'} del grupo.${same.length > 1 ? ` Entre los ${same.length} que llegaron a <b>${esc(mine.stage)}</b>, sos el <b>${place}°</b> con menos caídas.` : ''}</p>`;
        }
        body.innerHTML = `${fair}<table class="st2r-table">
          <thead><tr><th>#</th><th>Jugador</th><th>Progreso</th><th>Nivel</th><th>Enemigos</th><th title="Veces que cayó el grupo entero">Caídas</th><th>Héroes</th>${admin ? '<th>Admin</th>' : ''}</tr></thead>
          <tbody>${rows.map((r, i) => `<tr class="${r.isMe ? 'is-me' : ''}${r.blocked ? ' is-blocked' : ''}">
            <td>${medal(r)}</td>
            <td>${esc(r.name)}${r.isSt2 ? '' : ' <span class="st2r-tag">invitado</span>'}${admin && r.ownName ? ` <span class="st2r-tag" title="Nombre que puso el jugador">era ${esc(r.ownName)}</span>` : ''}${r.blocked ? ' <span class="st2r-tag">bloqueado</span>' : ''}</td>
            <td>${esc(r.stage)}</td><td>${r.maxLevel}</td><td>${fmt(r.kills)}</td><td>${fmt(r.wipes || 0)}</td><td class="st2r-heroes">${heroNames(r.heroes)}</td>${admin ? adminCell(r, i) : ''}</tr>`).join('')}</tbody></table>`;
      } catch {
        body.innerHTML = '<p class="st2r-empty">No se pudo cargar el ranking. Probá de nuevo en un rato.</p>';
      }
    };

    // Acciones del admin (solo el dueño de ST²; el servidor lo vuelve a chequear).
    const adminCall = async (action, payload) => {
      const res = await fetch(`/api/titlehero/admin/${action}`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({}));
        await tbhDialog({ title: 'Ranking', text: error || 'No se pudo hacer el cambio.' });
        return false;
      }
      return true;
    };
    body.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-adm]');
      if (!btn || !admin) return;
      const r = rows[Number(btn.dataset.i)];
      if (!r?.key) return;
      if (btn.dataset.adm === 'rename') {
        const name = await askText({ title: 'Cambiar nombre', text: `Nombre de "${r.name}" en el ranking. Vacío vuelve al que puso el jugador.`, value: r.ownName ? r.name : '' });
        if (name === null) return;
        if (await adminCall('rename', { key: r.key, name })) load();
      } else if (btn.dataset.adm === 'block') {
        const ok = r.blocked || await tbhDialog({ title: 'Bloquear', text: `¿Bloquear a "${r.name}"? No aparece más en el ranking aunque siga jugando.`, ok: 'Bloquear', cancel: 'Cancelar', danger: true });
        if (ok && await adminCall('block', { key: r.key, blocked: !r.blocked })) load();
      } else if (btn.dataset.adm === 'delete') {
        const ok = await tbhDialog({ title: 'Borrar', text: `¿Borrar a "${r.name}" del ranking? Si sigue jugando, vuelve a aparecer.`, ok: 'Borrar', cancel: 'Cancelar', danger: true });
        if (ok && await adminCall('delete', { key: r.key })) load();
      }
    });
    load();
  };

  /** Pedir un texto con la estética del ranking (resuelve null si se cancela). */
  const askText = ({ title, text, value = '' }) => new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'st2r-overlay st2r-overlay--top';
    el.innerHTML = `
      <form class="st2r-card st2r-ask" autocomplete="off">
        <b class="st2r-title"></b>
        <p></p>
        <input class="st2r-input" maxlength="24">
        <div class="st2r-actions">
          <button type="submit" class="st2r-btn">Guardar</button>
          <button type="button" class="st2r-btn st2r-btn--ghost" data-cancel>Cancelar</button>
        </div>
      </form>`;
    el.querySelector('.st2r-title').textContent = title;
    el.querySelector('p').textContent = text;
    const input = el.querySelector('input');
    input.value = value;
    document.body.appendChild(el);
    setTimeout(() => input.focus(), 50);
    const done = (v) => { close(el); resolve(v); };
    el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); done(input.value.replace(/\s+/g, ' ').trim()); });
    el.querySelector('[data-cancel]').addEventListener('click', () => done(null));
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
  });

  // ---------- Ranking en vivo (arriba a la derecha): top 5 y tu puesto; un clic abre la tabla entera ----------
  const MEDAL_C = ['#ffd34a', '#d8e0ec', '#e09a5a'];
  const renderBoard = (rows) => {
    if (!board) return;
    const vis = rows.filter((r) => !r.blocked);
    const top = vis.slice(0, 5);
    const mine = vis.find((r) => r.isMe);
    const line = (r) => `<li class="${r.isMe ? 'is-me' : ''}"><b style="${r.position <= 3 ? `color:${MEDAL_C[r.position - 1]}` : ''}">${r.position}</b><span>${esc(r.name)}</span><i>${esc(r.stage)}</i></li>`;
    board.innerHTML = `<div class="st2r-mini-head"><img src="assets/ui/icons/trophy.png?v=1" alt="" width="28" height="26"><b>Ranking</b></div>
      ${top.length ? `<ol>${top.map(line).join('')}${mine && !top.includes(mine) ? `<li class="st2r-mini-gap">···</li>${line(mine)}` : ''}</ol>` : '<p>Todavía no hay nadie. ¡Sé el primero!</p>'}
      <small>Ver ranking completo</small>`;
    board.classList.add('is-on');
  };
  const refreshBoard = async () => {
    if (!board) return;
    try {
      const res = await fetch('/api/titlehero/ranking', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) return;
      const { rows = [] } = await res.json();
      renderBoard(rows);
    } catch { /* sin servidor: no se muestra */ }
  };
  if (board) {
    board.tabIndex = 0;
    board.setAttribute('role', 'button');
    board.addEventListener('click', () => showRanking());
    board.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showRanking(); } });
  }

  // ---------- Arranque ----------
  (async () => {
    // con reintentos: si un pedido se corta no hay que pedirle nombre a alguien que sí tiene cuenta de ST²
    let known = false;
    for (let k = 0; k < 4 && !known; k++) {
      try {
        const res = await fetch('/api/titlehero/me', { credentials: 'include', cache: 'no-store' });
        if (res.ok) { me = await res.json(); known = true; } else if (res.status < 500 && res.status !== 429) known = true;
      } catch { /* reintenta */ }
      if (!known) await new Promise((r) => setTimeout(r, 1200 * (k + 1)));
    }
    window.tbhAdmin = !!me.admin; window.dispatchEvent(new Event('tbh-admin'));   // el juego muestra la galería de escenas solo al admin
    if (!me.st2 && !readName()) await askName();   // sin cuenta: el nombre es obligatorio
    send();
    setTimeout(refreshBoard, 1500);
  })();

  setInterval(() => send(), SEND_EVERY_MS);
  setInterval(() => { if (!document.hidden) refreshBoard(); }, 60000);   // también con la pestaña en segundo plano (el juego sigue)
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(true); });
  window.addEventListener('pagehide', () => send(true));
}
