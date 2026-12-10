// Ventana de aviso/confirmación con la estética del juego (en vez de confirm()/alert() del navegador).
//   const ok = await tbhDialog({ text: '¿Borrar todo el progreso?', ok: 'Borrar', cancel: 'Cancelar', danger: true });
// Enter acepta, Esc cancela. Sin "cancel" es un aviso con un solo botón.

export function tbhDialog({ title = 'ST² Bejermancia', text = '', ok = 'Aceptar', cancel = null, danger = false } = {}) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'tbh-dlg';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `
      <div class="tbh-dlg-card">
        <b class="tbh-dlg-title"></b>
        <p class="tbh-dlg-text"></p>
        <div class="tbh-dlg-actions">
          <button type="button" class="tbh-dlg-btn${danger ? ' tbh-dlg-btn--danger' : ''}" data-ok></button>
          ${cancel ? '<button type="button" class="tbh-dlg-btn tbh-dlg-btn--ghost" data-cancel></button>' : ''}
        </div>
      </div>`;
    el.querySelector('.tbh-dlg-title').textContent = title;
    el.querySelector('.tbh-dlg-text').textContent = text;
    el.querySelector('[data-ok]').textContent = ok;
    if (cancel) el.querySelector('[data-cancel]').textContent = cancel;
    el.setAttribute('aria-label', text);

    const done = (value) => {
      document.removeEventListener('keydown', onKey, true);
      el.classList.add('out');
      setTimeout(() => el.remove(), 180);
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Enter' && !e.target.closest?.('[data-cancel]')) { e.preventDefault(); e.stopPropagation(); done(true); }
    };
    el.querySelector('[data-ok]').addEventListener('click', () => done(true));
    el.querySelector('[data-cancel]')?.addEventListener('click', () => done(false));
    el.addEventListener('click', (e) => { if (e.target === el) done(false); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(el);
    // En lo destructivo el foco arranca en "Cancelar", así un Enter apurado no borra nada.
    (el.querySelector(danger && cancel ? '[data-cancel]' : '[data-ok]')).focus();
  });
}
