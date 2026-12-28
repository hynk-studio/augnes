// Navigation and filtering are enhancements. Offline snapshots never poll the network.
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

  // Hide the former edition before a tab or history entry can be restored.
  if (root.dataset.check) {
    const notice = document.querySelector('#aw-verifying');
    let request = 0;
    const suspend = () => {
      request++;
      root.hidden = true;
      notice.hidden = false;
    };
    const refresh = async () => {
      if (document.hidden || !root.hidden) return;
      const attempt = ++request;
      const timer = new AbortController();
      const timeout = setTimeout(() => timer.abort(), 8000);
      try {
        const response = await fetch(root.dataset.check, {cache:'no-store', signal:timer.signal});
        if (attempt !== request) return;
        // The pinned JSON can disappear after a correction. Reopen the same
        // HTML route so a fixed address never falls through to a newer record.
        if (!response.ok) {
          location.reload();
          return;
        }
        const body = await response.json();
        if (attempt !== request) return;
        const matches = root.dataset.record
          ? body.record_sha256 === root.dataset.record
          : body.citation?.edition_sha256 === root.dataset.seal &&
            Boolean(body.links?.news) === Boolean(root.querySelector('a[data-view="news"]')) &&
            (body.citation?.next_comparison || '') === root.dataset.outlook;
        if (!matches) {
          location.reload();
          return;
        }
        root.hidden = false;
        notice.hidden = true;
      } catch {
        if (attempt !== request) return;
        const link = document.createElement('a');
        link.href = location.pathname;
        link.textContent = 'Try again';
        notice.replaceChildren('This edition could not be verified. ', link);
      } finally {
        clearTimeout(timeout);
      }
    };
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', () => document.hidden ? suspend() : refresh());
  }

  const search = root.querySelector('#aw-search');
  if (!search) return;
  const flips = root.querySelector('#aw-flips');
  const rows = [...root.querySelectorAll('.aw-row')];
  const choices = [...root.querySelectorAll('[data-basis]')];
  const select = basis => {
    const choice = choices[basis];
    for (const button of choices) button.setAttribute('aria-pressed', String(button === choice));
    root.querySelector('#aw-basis').textContent = choice.textContent;
    for (const row of rows) {
      for (const read of row.querySelectorAll('.aw-read')) {
        read.hidden = read.dataset.mode !== choice.dataset.basis;
        if (!read.hidden) row.querySelector('summary').setAttribute('aria-label', read.dataset.name);
      }
    }
  };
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
  for (const button of choices) button.addEventListener('click', () => select(button.dataset.basis));
  search.addEventListener('input', filter);
  flips.addEventListener('change', filter);
  root.querySelector('#aw-reset').addEventListener('click', () => {
    search.value = '';
    flips.checked = false;
    filter();
    search.focus();
  });
  root.querySelector('.aw-tools').hidden = false;
  if (!single) {
    // Preserve a return trip without sending search terms or storing them across tabs.
    window.addEventListener('pagehide', () => {
      history.replaceState({...history.state, watch: {
        query: search.value, reversals: flips.checked,
        basis: choices[1].getAttribute('aria-pressed') === 'true' ? 1 : 0,
        open: rows.map(r => r.open), seal: root.dataset.seal
      }}, '');
    });
    const saved = history.state?.watch;
    if (saved && saved.seal === root.dataset.seal) {
      search.value = saved.query;
      flips.checked = saved.reversals;
      select(saved.basis);
      rows.forEach((r, i) => r.open = !!saved.open[i]);
    }
  }
  window.addEventListener('pageshow', filter);
  filter();
})();
