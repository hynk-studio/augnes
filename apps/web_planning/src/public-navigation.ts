import { createHash } from 'node:crypto';
import { workspaceAssetRoot } from './workspace-brand';

const navigation = `(() => {
  const spread = document.querySelector('.record-spread[data-initial]');
  const primary = event => !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  // Group buttons refine the published plot only. The two trend modes,
  // evidence anchors and review selection remain independent.
  const groups = document.querySelector('#compare .fold-groups');
  if (groups) {
    const output = groups.querySelector('[role="status"]'), prompt = output.textContent;
    const buttons = groups.querySelectorAll('button[data-group]');
    const branches = groups.querySelectorAll('[data-branch]');
    const lines = document.querySelectorAll('#compare [data-fit]');
    function inspect(selected) {
      const id = selected?.dataset.group;
      for (const button of buttons) button.setAttribute('aria-pressed', String(button === selected));
      for (const branch of branches) branch.classList.toggle('fold-dim', !!id && branch.dataset.branch !== id);
      for (const line of lines) {
        line.classList.toggle('fold-dim', !!id && line.dataset.fit !== id);
        line.classList.toggle('fold-chosen', line.dataset.fit === id);
      }
      output.textContent = selected?.dataset.reading || prompt;
    }
    for (const button of buttons) button.addEventListener('click', () =>
      inspect(button.getAttribute('aria-pressed') === 'true' ? null : button));
    for (const radio of document.querySelectorAll('#compare [name="trend"]'))
      radio.addEventListener('change', () => inspect(null));
    groups.hidden = false;
  }

  if (spread) {
    // Without this enhancement all the labelled notes are readable. Pair
    // them by their real fragment links, independently of the review module.
    const pairs = Array.from(spread.querySelectorAll('a[id^="observation-"]'), row => {
      const note = document.getElementById(row.hash.slice(1));
      return {row, note, panel:note.closest('details')};
    });
    const find = hash => pairs.find(({row,note}) => hash === '#' + row.id || hash === '#' + note.id);
    const runs = document.querySelectorAll('.fold-cases [data-run]');
    function show(selected) {
      if (!selected) return;
      for (const run of runs) run.hidden = selected.row.id !== 'observation-' + run.dataset.run;
      for (const pair of pairs) {
        pair.panel.open = pair === selected;
        if (pair === selected) pair.row.setAttribute('aria-current','location');
        else pair.row.removeAttribute('aria-current');
      }
    }
    // Opening one note folds the preceding one. Native fragment scrolling
    // and history restoration can still refer to the earlier layout.
    function reveal(pair, target) {
      const start = target === pair.note ? pair.panel.querySelector('summary') : target;
      const bar = document.querySelector('.study-nav')?.getBoundingClientRect();
      const inset = bar?.top === 0 ? bar.bottom : 0;
      if (start.getBoundingClientRect().top < inset || target.getBoundingClientRect().bottom > innerHeight)
        start.scrollIntoView({block:'start'});
    }
    const initial = find('#observation-' + spread.dataset.initial);
    const restore = () => show(find(location.hash) || (!location.hash && initial));
    show(find(location.hash) || initial);
    spread.dataset.linked = '';
    spread.addEventListener('click', event => {
      if (!primary(event)) return;
      const link = event.target.closest('a');
      if (link) {
        // Reveal the target before native focus and scrolling, even when
        // the reader activates a link to the current fragment again.
        show(find(link.hash));
        return;
      }
      const summary = event.target.closest('summary');
      if (!summary) return;
      const pair = pairs.find(({panel}) => panel === summary.parentElement);
      if (!pair || pair.panel.open) return;
      event.preventDefault();
      show(pair);
      // A manual choice keeps focus on its disclosure. Preserve the
      // reader's selection and Explore return information on the new entry.
      try { history.pushState(history.state, '', '#' + pair.note.id); }
      catch { /* The normal evidence links still work. */ }
      reveal(pair, pair.note);
    });
    window.addEventListener('hashchange', () => {
      restore();
      const pair = find(location.hash);
      if (pair) reveal(pair, location.hash === '#' + pair.note.id ? pair.note : pair.row);
    });
    window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  }

  // Pass only an explicit same-tab visit. Do not put a search in a study
  // URL, send it as a referrer, or make a later direct visit inherit it.
  const key = 'augnes.explore.visit';
  // Explore installs this just after the search form. Delegate from main so
  // even the first project link can be followed while HTML is still arriving.
  const catalogue = document.querySelector('.explore-page main, .public-directory');
  function remember(destination, results) {
    try {
      sessionStorage.setItem(key, JSON.stringify({destination,results,at:Date.now()}));
      return true;
    }
    catch { /* Native Back remains available without tab storage. */ }
  }
  function arrival() {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      sessionStorage.removeItem(key);
      const {destination,results,at} = JSON.parse(raw);
      // A reader may reach a citation before the study script arrives.
      // Only the fragment can change within the same result document.
      if (destination.split('#')[0] === location.href.split('#')[0] && Date.now() - at < 60000) return results;
    } catch { /* Unavailable or malformed tab state. */ }
  }
  if (catalogue) {
    const returning = arrival();
    const views = catalogue.querySelector('.explore-views');
    if (views) {
      const field = document.getElementById('explore-query');
      const hint = document.createElement('p');
      hint.id = 'search-pending';
      hint.className = 'hint search-pending';
      hint.setAttribute('role', 'status');
      field.setAttribute('aria-describedby', hint.id);
      field.form.append(hint);
      const edited = () => field.value !== field.defaultValue;
      function describe() {
        const note = edited() ? 'Draft query · Press Search to update results.' : '';
        if (hint.textContent !== note) hint.textContent = note;
      }
      // Only an explicit same-tab scope change carries an unsubmitted edit.
      // Consume the existing one-hop tab record even on an empty result page.
      const draft = returning?.draft;
      if (typeof draft === 'string' && draft.length <= field.maxLength && !edited()) field.value = draft;
      describe();
      field.addEventListener('input', describe);
      window.addEventListener('pageshow', describe);
      views.addEventListener('click', event => {
        const link = event.target.closest('a');
        if (!link || !primary(event) || !edited()) return;
        if (link.hasAttribute('aria-current')) {
          event.preventDefault();
          field.focus();
        } else if (!remember(link.href, {draft:field.value})) {
          event.preventDefault();
          hint.textContent = 'This tab cannot carry your edit. Search or clear the edit before switching views.';
          field.focus();
        }
      });
    }
    if (Number.isFinite(returning?.y)) {
      window.addEventListener('pageshow', () => scrollTo(0, returning.y), {once:true});
    }
    catalogue.addEventListener('click', event => {
      const link = event.target.closest('a[href^="/research/"],a[href^="/public-projects/"],a[href^="/public-requests/"]');
      if (!link?.closest('.explore-catalog, .public-directory') || !primary(event)) return;
      const params = new URLSearchParams(location.search);
      remember(link.href, {directory:location.pathname === '/public-projects', cursor:params.get('cursor'),
        q:params.get('q'), open:params.get('open') === '1', y:scrollY});
    });
  } else if (spread || document.querySelector('[data-back-to-results]')) {
    const results = arrival() ?? history.state?.augnesResults;
    if (!results || !Number.isFinite(results.y)) return;
    const target = new URL(results.directory ? '/public-projects' : '/explore', location.origin);
    if (typeof results.q === 'string') target.searchParams.set('q', results.q);
    if (results.open) target.searchParams.set('open','1');
    if (results.directory && typeof results.cursor === 'string') target.searchParams.set('cursor',results.cursor);
    const keep = () => {
      try {
        if (!history.state?.augnesResults)
          history.replaceState({...history.state,augnesResults:results}, '');
      } catch { /* The link still works for this document. */ }
    };
    keep();
    // A native fragment can create an empty entry. Attach the result before
    // an immediate reload, even if the queued hashchange never arrives.
    window.addEventListener('popstate', keep);
    window.addEventListener('hashchange', keep);
    for (const link of document.querySelectorAll('[data-back-to-results]')) {
      link.href = target.href;
      link.hidden = false;
      link.addEventListener('click', event => {
        if (primary(event)) remember(target.href, results);
      });
    }
  }
})();`;

// Catalogue, project, request and study pages use fragment or return navigation.
// Keep static readers hash-only and Palmer on its existing same-origin policy.
const digest = createHash('sha256').update(navigation);
export const navigationFile = 'reading-' + digest.copy().digest('hex').slice(0,16) + '.js';
export const navigationPolicy = " 'sha256-" + digest.digest('base64') + "'";
export const staticNavigation = `<script data-reading>${navigation}</script>`;
export const interactiveNavigation = `<script src="${workspaceAssetRoot}${navigationFile}"></script>`;
export { navigation };
