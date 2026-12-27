import assert from 'node:assert/strict';
import test from 'node:test';
import { extract, summarize } from './i18n-inventory.mjs';

const web = 'apps/web_planning/src/';

test('rendered fragments, nested templates, references, JSX, CSS and inline scripts', () => {
  const rows = extract(web + 'example.ts', [
    "import { x } from './other';",
    'const html = `<h1>Check<br>the source</h1>',
    '  ${items.map(x => `<a href="/item" title="Read more">${x} details</a>`)}',
    '  <textarea placeholder="Write">Saved text</textarea>',
    '  <p>Done</p>`;',
    "const sql = 'SELECT name FROM example WHERE id = ?';",
  ].join('\n'));
  assert.deepEqual(rows.map(({ text, line, group }) => [text, line, group]), [
    ['Check', 2, 'ui'], ['the source', 2, 'ui'], ['Saved text', 4, 'protected'],
    ['Write', 4, 'ui'], ['Done', 5, 'ui'], ['Read more', 3, 'ui'], ['{v1} details', 3, 'ui'],
  ]);
  const jsx = extract('components/text.tsx', 'const a = <p id="test" aria-label="Help">Check {ok ? "now" : "later"}</p>');
  assert.deepEqual(jsx.map(r => r.text), ['Help', 'Check', 'now', 'later']);
  assert.deepEqual(summarize([...jsx, ...jsx]), { occurrences: 8, unique: 4, sourceWords: 4 });
  const html = '<style>p:before{content:"Start"}</style><script>e.textContent="Done"</script>';
  assert.deepEqual(extract('apps/augnes_apps/public/console-widget.html', html).map(r => r.text), ['Start', 'Done']);
});

test('machine contracts and source data stay separate from display text', () => {
  const src = 'const label = "Open question";';
  assert.equal(extract(web + 'news-watch-client.js.txt', src)[0].group, 'protected');
  assert.equal(extract('lib/guide/model.ts', src)[0].group, 'projection');
  assert.equal(extract('app/api/status/route.ts', src)[0].group, 'protected');
  assert.deepEqual(extract('fixtures/sample.json', src), []);
  const news = JSON.stringify({ proposal: { fields: { reason: 'Form instructions' } },
    nodes: [{ id: 'w1', summary: 'Source summary', url: 'https://example.org' }] });
  const editorial = extract(web + 'news-watch-ai-history.json', news);
  assert.deepEqual(editorial.map(r => [r.text, r.group]), [['Source summary', 'content']]);
  assert.deepEqual(extract(web + 'news-watch-drought-archive.json', news), []);
  const intro = extract(web + 'public-intro.ts', 'const s = `<textarea placeholder="Use this example"></textarea>`;');
  assert.equal(intro[0].group, 'protected');
  assert.deepEqual(extract('design/i18n/drafts.json', news), []);
});
