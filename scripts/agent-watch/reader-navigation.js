// This runs inside the frozen overview. Only selections from this edition enter the URL.
const links = viewLinks(edition, bundle, B);
const apiDialog = document.getElementById('dialog');
const tables = () => [...main.querySelectorAll('.v-gridtable')];
const openings = () => tables().map(t => Number(t.open)).join('');
const setOpen = mask => tables().forEach((t, i) => { t.open = mask[i] === '1'; });
let moving = false;
let applied = '';
opts.region = 'KR';

function selection() {
  const state = {...opts, view: route, lang: en ? 'en' : 'ko', tables: openings()};
  if (route === 'api') Object.assign(state, v2.selection());
  const position = links.axis(state);
  if (position) {
    const [id, key, labels] = position;
    state[key] = labels[picks[id] ?? labels.length - 1];
  }
  return links.encode(state);
}

function save(push = false) {
  if (moving || !route) return;
  const fragment = selection();
  if (location.hash !== fragment) {
    history[push ? 'pushState' : 'replaceState'](null, '', fragment);
  }
  applied = fragment;
}

function moneyDate(day) {
  // The earlier cutoff did not identify a full preceding UTC day.
  if (day <= E.days[E.cut]) return day === E.days[E.cut]
    ? tr('집계 전환일', 'Cutoff transition') : tr('이전 집계 기준', 'Earlier cutoff');
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10) + ' UTC';
}

function regionalControls() {
  const names = new Intl.DisplayNames([en ? 'en' : 'ko'], {type: 'region'});
  const label = document.createElement('label');
  label.className = 'v-country';
  label.append(tr('비교 지역', 'Region to inspect'));
  const select = document.createElement('select');
  for (const row of S.regions) {
    select.add(new Option(row.geo + ' · ' + names.of(row.geo), row.geo));
  }
  select.value = opts.region;
  label.append(select);
  main.querySelector('.v-controls').append(label);
  const output = document.createElement('output');
  output.className = 'v-selected-region';
  const chart = main.querySelector('.v-regions');
  chart.before(output);
  function highlight() {
    opts.region = select.value;
    const r = S.regions.find(row => row.geo === opts.region);
    output.textContent = r.geo + ' ' + signed(r[opts.reg], 3) + pp() + ' · ' +
      (opts.reg === 'diff' ? tr('2026년 증감 − 2025년 증감', '2026 change − 2025 change')
                          : tr('2026년 2분기 → 3분기', '2026 Q2 → Q3'));
    const index = [...chart.children].findIndex(row => row.querySelector('small').textContent === r.geo);
    const grid = main.querySelector('tbody');
    for (const list of [chart, grid]) {
      [...list.children].forEach((node, i) => node.classList.toggle('v-selected', i === index));
      const node = list.children[index];
      const box = list === chart ? list : grid.closest('[role=region]');
      if (box.clientHeight) box.scrollTop += node.getBoundingClientRect().top -
        box.getBoundingClientRect().top - box.clientHeight / 2;
    }
  }
  select.onchange = () => { highlight(); save(); };
  main.querySelector('details').addEventListener('toggle', highlight);
  highlight();
}

function sourceFocus(anchor) {
  const dialog = $('sources');
  const opener = document.activeElement;
  const heading = anchor ? $('entry-' + anchor).querySelector('h3') : $('sourcehead');
  heading.tabIndex = -1;
  dialog.showModal();
  dialog.scrollTop = 0;
  heading.focus({preventScroll: true});
  if (anchor) heading.scrollIntoView({block: 'start'});
  dialog.addEventListener('close', () => {
    if (opener.isConnected && !dialog.open) opener.focus({preventScroll: true});
  }, {once: true});
}

function linkButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'v-copy';
  button.textContent = tr('링크 복사', 'Copy link');
  button.setAttribute('aria-label', tr('이 조건의 링크 복사', 'Copy link to this view'));
  const hint = tr('이 기기의 파일 경로를 포함합니다. 검색어는 제외됩니다.',
                  'Includes the local file path. Search text is omitted.');
  button.title = hint;
  button.onclick = async () => {
    const address = new URL(selection(), location.href);
    address.search = '';
    const url = address.href;
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = tr('복사됨', 'Copied');
      setTimeout(() => { button.textContent = tr('링크 복사', 'Copy link'); }, 1600);
    } catch {
      const field = document.createElement('input');
      field.readOnly = true;
      field.value = url;
      field.setAttribute('aria-label', tr('직접 복사할 주소', 'Link for manual copying'));
      const box = document.createElement('div');
      box.className = 'v-manual';
      box.append(hint, field);
      const parent = button.closest('dialog') || $('intro');
      parent.querySelector('.v-manual')?.remove();
      parent.append(box);
      field.focus();
      field.select();
      field.onblur = () => box.remove();
    }
  };
  return button;
}

function decorate() {
  $('nav').append(linkButton());
  if (route === 'chat' && opts.type === 'region') regionalControls();
}

function go(to, mode) {
  const previous = route;
  moving = true;
  try {
    move(to, mode);
    if (to === 'api' && mode === 'bases') v2.article();
  } finally { moving = false; }
  save(previous !== route);
}

function restore() {
  if (applied && applied === location.hash) return;
  const legacy = location.hash.slice(1);
  const bare = !legacy || viewIds.includes(legacy);
  const state = bare ? null : links.parse(location.hash);
  moving = true;
  try {
    $('sources').close();
    apiDialog.close();
    const invalid = !bare && !state;
    $('invalid').hidden = !invalid;
    for (const section of ['intro', 'nav', 'end']) $(section).hidden = invalid;
    $('lang').disabled = invalid;
    if (invalid) {
      route = '';
      applied = location.hash;
      main.hidden = $('old').hidden = true;
      main.replaceChildren();
      document.title = 'Agent Watch · Invalid link';
      $('invalid').focus();
      return;
    }
    if (state) {
      en = state.lang === 'en';
      for (const key of Object.keys(opts)) {
        if (Object.hasOwn(state, key)) opts[key] = key === 'topic' ? Number(state[key]) : state[key];
      }
      const axis = links.axis(state);
      if (axis) picks[axis[0]] = axis[2].indexOf(state[axis[1]]);
      if (state.view === 'api') v2.applySelection(state);
    }
    move(state ? state.view : legacy || 'home');
    if (state?.tables) setOpen(state.tables);
    if (state?.view === 'api') v2.reopen(state.detail);
  } finally { moving = false; }
  save();
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('popstate', restore);
window.addEventListener('hashchange', restore);
main.addEventListener('toggle', e => { if (e.target.matches('details')) save(); }, true);
main.addEventListener('input', () => save());
main.addEventListener('click', e => { if (e.target.closest('.v-graph')) save(); });
apiDialog.addEventListener('close', () => save());
document.addEventListener('aw-api', () => {
  if (route !== 'api') return;
  if (apiDialog.open && !$('old').querySelector('#detail .v-copy')) {
    document.getElementById('detail').append(linkButton());
  }
  save();
});

document.addEventListener('click', e => {
  const node = e.target.closest('button[data-go],button[data-option],button[data-ref],#v-top a[href="#home"]');
  if (!node) return;
  const {go: target, mode, option, value, ref} = node.dataset;
  if (node.tagName === 'A') {
    e.preventDefault();
    if (route) go('home');
    else { history.replaceState(null, '', '#home'); restore(); }
    return;
  }
  if (target) { go(target, mode); return; }
  if (ref) {
    node.focus({preventScroll: true});
    citations(route === 'first' && opts.choice === 'wiki' ? 'wiki' : ref);
    return;
  }
  const y = scrollY;
  const mask = openings();
  opts[option] = option === 'topic' ? Number(value) : value;
  if (option === 'window') delete picks.money;
  refresh();
  if (option !== 'type' && option !== 'choice') setOpen(mask);
  main.querySelector('[data-option="' + option + '"][data-value="' + value + '"]').focus({preventScroll: true});
  window.scrollTo(0, y);
  save();
});
$('lang').onclick = () => {
  en = !en;
  const y = scrollY;
  const mask = openings();
  refresh();
  setOpen(mask);
  window.scrollTo(0, y);
  save();
};
$('credit').onclick = () => { $('credit').focus({preventScroll: true}); citations(); };
$('dismiss').onclick = () => $('sources').close();
new ResizeObserver(redraw).observe(main);
restore();
document.fonts.ready.then(redraw);
