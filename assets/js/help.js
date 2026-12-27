(() => {
  'use strict';
  const root = document.documentElement;
  const toggle = document.querySelector('[data-theme-toggle]');
  const label = document.querySelector('[data-theme-label]');

  function syncLabel() {
    const isNight = root.dataset.theme === 'night';
    if (toggle) toggle.setAttribute('aria-pressed', String(isNight));
    if (label) label.textContent = isNight ? 'Papel' : 'Noche';
  }
  syncLabel();

  if (toggle) {
    toggle.addEventListener('click', () => {
      const next = root.dataset.theme === 'night' ? 'paper' : 'night';
      root.dataset.theme = next;
      try { localStorage.setItem('anemoia.theme.v1', next); } catch {}
      syncLabel();
    });
  }

  const input = document.getElementById('help-filter');
  const clearBtn = document.getElementById('help-clear');
  const countEl = document.getElementById('help-count');
  const emptyEl = document.getElementById('help-empty');
  const items = Array.from(document.querySelectorAll('[data-help-item]'));

  function update() {
    if (!input || !items.length) return;
    const q = input.value.trim().toLowerCase();
    let visible = 0;
    items.forEach((item) => {
      const ok = !q || item.textContent.toLowerCase().includes(q);
      item.hidden = !ok;
      if (ok) visible += 1;
      if (q && ok) item.open = true;
    });
    if (countEl) {
      countEl.textContent = visible === 1 ? '1 solución disponible' : `${visible} soluciones disponibles`;
    }
    if (emptyEl) emptyEl.hidden = visible > 0;
  }

  if (input && items.length) {
    input.addEventListener('input', update);
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        update();
        input.focus();
      });
    }
  }
})();
