// Inside the private API view. Keep its existing topic buttons and their dialog behavior.
function enhanceApi() {
  $('leaders').setAttribute('role', 'group');
  $('leaders').setAttribute('aria-labelledby', 'ranktitle');
  $('viewmode').setAttribute('role', 'group');
  $('viewmode').setAttribute('aria-label', tr('표시 방식', 'Display mode'));
  $('colnames').hidden = true;
  if ($('table').hidden) return;

  const list = $('tablelist');
  const rows = list.querySelectorAll('button.row');
  if (!rows.length) return; // Keep the empty state and its clear button.

  const table = document.createElement('table');
  const caption = table.createCaption();
  caption.textContent = basis(scale) + ' · ' + $('more').textContent;
  const headers = table.createTHead().insertRow();
  const columns = [tr('주제', 'Topic'), ...snap.months.map(m => m + ' (%)'), tr('증감 (%p)', 'Δ (pp)')];
  for (const label of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    headers.append(th);
  }
  headers.cells[ordering ? 3 : 2].setAttribute('aria-sort', ordering ? 'other' : 'descending');

  // The snapshot renderer already filtered, sorted and formatted these values.
  const body = table.createTBody();
  for (const button of rows) {
    const row = body.insertRow();
    const title = document.createElement('th');
    title.scope = 'row';
    row.append(title);
    title.append(button);
    button.className = 'api-topic';
    button.setAttribute('aria-haspopup', 'dialog');
    for (const value of [...button.children].slice(1)) row.insertCell().append(value);
  }
  list.replaceChildren(table);
}
