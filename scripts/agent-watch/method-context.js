// Private, read-only navigation. Both directions use the same reviewed pair.
// There is no input for a destination URL, arbitrary node, search text or claim.
function methodContext({link, edition, topic, files, added}) {
  const codec = viewLinks(edition, {economy: {days: []}}, [{topic}]);
  const fallback = codec.encode({
    lang: 'en', view: 'api', lens: 0, basis: 0, tab: 1, order: 0,
    reversals: 1, metric: 0, detail: topic,
  });
  function reading(hash) {
    if (new URLSearchParams(hash.slice(1)).getAll('view').join(',') !== 'api') return null;
    const s = codec.parse(hash);
    return s && [topic, 'article'].includes(s.detail) ? s : null;
  }

  function incoming(page) {
    if (!link) return null;
    if (!location.search) return {page, state: reading(fallback)};
    const q = new URLSearchParams(location.search);
    const from = q.get('from');
    if (q.size !== 3 || q.get('link') !== link.id || !['reader', 'observation'].includes(from))
      return null;
    const hash = q.get('selection') || '';
    const state = reading(hash);
    if (!state || hash !== codec.encode(state)) return null;
    return {page: from, state};
  }

  function query(page, state) {
    return '?' + new URLSearchParams({link: link.id, from: page, selection: codec.encode(state)});
  }

  function element(tag, label) {
    const el = document.createElement(tag);
    el.textContent = label;
    return el;
  }

  function action(href, label) {
    const a = element('a', label);
    a.href = href;
    a.rel = 'noreferrer';
    return a;
  }

  function panel(target, screen, route) {
    if (!link) return;
    if (!route) {
      const notice = element('p', '이 판본에서 복귀 조건을 확인할 수 없습니다. · Invalid return link for this edition.');
      notice.setAttribute('role', 'alert');
      target.append(notice);
      return;
    }
    const {state, page} = route;
    const tr = (ko, en) => state.lang === 'ko' ? ko : en;
    const box = document.createElement('aside');
    box.className = 'aw-context';
    box.lang = state.lang;
    box.dataset.relation = link.id;
    box.dataset.record = link.reading.record_sha256;
    box.dataset.basis = state.basis;
    const back = files.reader + codec.encode(state);
    const basis = state.basis === '1' ? tr('20개 주제 합계', 'All 20 topics') : tr('전체 표본', 'Full sample');
    const label = tr('방법론 참고', 'Method reference');
    box.setAttribute('aria-label', label);
    if (screen === 'news') {
      const url = page === 'observation' ? files.observation + query(page, state) : back;
      box.append(action(url, tr('고객 지원 관측 열기', 'Open support observation') + ' →'));
    }
    box.append(element('strong', label + ' · c8'));
    box.append(element('span', tr('고객 지원', 'Customer support') + ' · ' + basis +
      ' · ' + tr('판본 ', 'Edition ') + link.reading.edition_sha256.slice(0, 12)));
    box.append(element('p', link.explanation[state.lang]));
    box.append(element('span', tr('추가 독립 검증 ', 'Additional independent confirmations · ') + added));
    if (screen === 'news') {
      const source = element('span', link.news.locator);
      source.lang = 'en';
      box.append(source);
    } else {
      box.append(action(files.news + query(screen, state) + '#c8',
        tr('News Watch에서 자율성 연구 열기', 'Open autonomy study in News Watch') + ' →'));
      if (screen === 'observation')
        box.append(action(back, tr('선택한 조건으로 돌아가기', 'Return to selected view') + ' →'));
    }
    target.append(box);
  }

  return {
    reader(hash) {
      const summary = document.querySelector('#detail .common');
      const state = reading(hash);
      if (!summary || !state) return;
      const evidence = summary.querySelector('a');
      evidence.href = files.observation + (link ? query('observation', state) : '');
      const parent = summary.parentElement;
      if (!parent.querySelector('.aw-context')) {
        const target = document.createElement('div');
        summary.after(target);
        panel(target, 'reader', {state});
      }
    },
    observation() {
      panel(document.getElementById('aw-method'), 'observation', incoming('observation'));
    },
    news(target, node) {
      if (link && node.id === link.news.id && node.url === link.news.url)
        panel(target, 'news', incoming('reader'));
    },
  };
}
