// Navigation and filtering are optional. The document contains every reading.
(() => {
  const root = document.querySelector('.aw');
  const single = root.dataset.mode === 'single';
  const show = (focus) => {
    const views = [...root.querySelectorAll('.aw-view')];
    const selected = views.find(v => '#' + v.id === location.hash) || views[0];
    for (const view of views) view.hidden = view !== selected;
    for (const link of root.querySelectorAll('a[data-view]')) {
      if (link.dataset.view === selected.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (single && focus) {
      selected.focus({preventScroll:true});
      window.scrollTo(0, 0);
    }
  };
  show(false);
  if (single) window.addEventListener('hashchange', () => show(true));
  const search = root.querySelector('#aw-search');
  if (!search) return;
  const flips = root.querySelector('#aw-flips');
  const rows = [...root.querySelectorAll('.aw-row')];
  const filter = () => {
    let count = 0;
    const phrase = search.value.trim().toLowerCase();
    for (const row of rows) {
      const name = row.querySelector('.aw-label span').textContent.toLowerCase();
      row.hidden = !name.includes(phrase) || (flips.checked && row.dataset.flip !== '1');
      if (!row.hidden) count++;
    }
    root.querySelector('#aw-count').textContent = count + ' of ' + rows.length;
    root.querySelector('#aw-empty').hidden = count !== 0;
  };
  search.addEventListener('input', filter);
  flips.addEventListener('change', filter);
  root.querySelector('#aw-reset').addEventListener('click', () => {
    search.value = '';
    flips.checked = false;
    filter();
    search.focus();
  });
  root.querySelector('.aw-tools').hidden = false;
  window.addEventListener('pageshow', filter);
  filter();
})();
