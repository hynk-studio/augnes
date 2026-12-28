// Inside the private API renderer. Restore public controls only. Never serialize search text.
function apiSelection() {
  const panel = $('dialog');
  return {
    lens, basis: $('basis').value, tab, order: ordering, reversals: +reversalsOnly, metric,
    detail: panel.open && panel.dataset.detail || 'none',
  };
}

function applyApiSelection(s) {
  lens = Number(s.lens);
  $('basis').value = s.basis;
  tab = Number(s.tab);
  ordering = Number(s.order);
  reversalsOnly = s.reversals === '1';
  metric = Number(s.metric);
  $('search').value = '';
}

function reopenApiPanel(detail) {
  if (detail === 'none') return;
  const topic = all.find(t => t.topic === detail);
  const trigger = topic
    ? [...document.querySelectorAll('#v-old button[data-id="' + topic.i + '"]')]
        .find(el => el.getClientRects().length)
    : $({guide: 'guide', article: 'feature', source: 'source'}[detail]);
  if (trigger && trigger.getClientRects().length) {
    trigger.scrollIntoView({block: 'center', inline: 'nearest'});
    trigger.focus({preventScroll: true});
  }
  openPanel(topic ? topic.i : detail);
}
