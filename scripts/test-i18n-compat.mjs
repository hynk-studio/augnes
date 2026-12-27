import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { locales } from '../design/i18n/catalogue.mjs';
import { preview } from './i18n-review.mjs';
import { assistantConnections, connectionCatalogPath } from '../lib/assistant-connections.mts';
import { newsWatchFields, newsWatchHeading } from '../apps/web_planning/src/news-watch-format.ts';
import { preparePalmerEvidence, serializePalmerHostReview } from '../apps/web_planning/src/palmer-host-review.mjs';
import { prepareProjectReview, readProjectReview } from '../apps/web_planning/src/evidence-review-contract.mjs';

const web = new URL('../apps/web_planning/src/', import.meta.url);

test('News Watch preserves saved rules and legacy Markdown attribution under translated labels', async () => {
  // Run the actual client with just its form controls. No browser storage or file picker.
  const controls = new Map();
  function $(id) {
    if (!controls.has(id)) controls.set(id, {
      dataset: {}, labels: [{ textContent: '번역된 항목' }], value: '',
      addEventListener() {}, setCustomValidity(error) { assert.equal(error, ''); },
    });
    return controls.get(id);
  }
  $('news-watch-dialog').dataset.draftFormat = JSON.stringify({ heading: newsWatchHeading, fields: newsWatchFields });
  const client = { $ };
  runInNewContext(await readFile(new URL('news-watch-client.js.txt', web), 'utf8'), client);
  $('news-watch-coverage').value = '수질';
  $('news-watch-language').value = '日本語';
  $('news-watch-editor').value = 'Léa';
  $('news-watch-followup').value = 'عند التحديث';
  $('news-watch-standard').value = '원문 인용';
  assert.equal(client.configuredNewsRules(), [
    'Coverage: 수질', 'Edition language: 日本語', 'Responsible editor: Léa',
    'Follow-up condition: عند التحديث', 'Evidence standard: 원문 인용',
  ].join('\n'));

  // Keep this fixture independent of today's heading and field definitions.
  const text = [
    '\uFEFF# News Watch · Edition 1', '', '## Reporting question', '', '수질은?', '',
    '## First source', '', '調査結果', 'Édition 1', '', '## Next check', '', 'عند التحديث', '',
  ].join('\r\n');
  const sections = client.newsDraftSections(text);
  assert.deepEqual(structuredClone(sections), { question: '수질은?', source: '調査結果\nÉdition 1', trigger: 'عند التحديث' });
  $('news-watch-draft-source').value = sections.source;
  $('news-watch-draft-trigger').value = sections.trigger;
  const name = '원본.md';
  const notes = client.newsDraftNotes({ text, sections, name, source: { name } }, sections.question, 'Léa');
  assert.deepEqual(structuredClone(notes), [
    { text: sections.source, label: 'Unclassified / needs review', source: '원본.md · First source' },
    { text: sections.question, label: 'Open question', source: '원본.md · Reporting question' },
    { text: sections.trigger, label: 'Next check', source: '원본.md · Next check' },
  ].map(note => ({ ...note, observed_at: null, provenance: 'imported_unverified' })));
});

test('Chronicle scale options retain their period keys when the visible labels change', async () => {
  const calendar = {};
  runInNewContext(await readFile(new URL('chronicle-calendar.js.txt', web), 'utf8'), calendar);
  const selects = [];
  function el(tag, css, text) {
    const node = {
      children: [], textContent: text, setAttribute() {},
      append(...children) { this.children.push(...children); },
    };
    if (tag === 'select') selects.push(node);
    return node;
  }
  const cutoff = '2026-10-09T12:00:00.000Z';
  const view = { cutoff, event: { available: cutoff }, scoped: [], rows: [], sources: [], uses: [] };
  const ui = { el, button: el, group: el, mono: el };
  const zooms = [];
  calendar.chronicleCalendar(view, ui, { zoom: 'Quarter' }, { zoom: value => zooms.push(value) });
  const scale = selects.find(select => select.children.some(option => option.selected));
  const labels = ['년', '분기', '월', '일', '이벤트'];
  scale.children.forEach((option, i) => {
    option.textContent = labels[i];
    // HTML uses an option's text when the value attribute is absent.
    scale.value = option.value ?? option.textContent;
    scale.onchange();
  });
  assert.deepEqual(zooms, ['Year', 'Quarter', 'Month', 'Day', 'Event']);
  assert.equal(calendar.chroniclePeriod(cutoff, zooms[1]), '2026 Q4');
});

test('assistant discovery keeps MCP tools and scopes separate from UI language and labels', () => {
  assert.equal(connectionCatalogPath, '/assistant-connections.json');
  const site = {
    account: false, browserInvitation: false, agentRegistration: false,
    accountScopes: [], participantScopes: ['augnes:read-request'],
  };
  const query = new URLSearchParams('transport=mcp_http&authority=user_delegated_assistant&need=resume_work');
  const catalog = JSON.parse(JSON.stringify(assistantConnections(query, site)));
  assert.equal(catalog.schema, 'augnes.assistant-connections.v1');
  assert.deepEqual(catalog.profiles.map(profile => profile.id), ['participant-mcp']);
  const [route] = catalog.profiles;
  assert.equal(route.entry, '/mcp/participant');
  assert.deepEqual(route.operations, {
    resume_work: 'augnes_read_participant_request', read_evidence: 'augnes_read_participant_text',
  });
  assert.deepEqual(route.scope_by_operation, { resume_work: 'augnes:read-request', read_evidence: 'augnes:read-request' });
  for (const { tag } of locales) {
    for (const [key, value] of [['lang', tag], ['need', preview(tag, 'home.resume')]]) {
      const invalid = new URLSearchParams(query);
      invalid.set(key, value);
      assert.throws(() => assistantConnections(invalid, site), { name: 'RangeError', message: 'invalid_connection_query' });
    }
  }
});

test('the published Palmer review restores with its pre-i18n attachment identity', async () => {
  const evidence = await preparePalmerEvidence(await readFile(new URL('agentic-review-data.csv.txt', web)));
  const raw = serializePalmerHostReview(evidence, 'other', [
    { id: 'pooled-trend', assessment: 'retain', evidence: ['all-birds', 'recorded-sex'] },
    { id: 'within-group-trend', assessment: 'revise', evidence: [
      'adelie-female', 'adelie-male', 'chinstrap-female', 'chinstrap-male', 'gentoo-female', 'gentoo-male',
    ] },
  ]);
  const basis = {
    workspace_id: '00000000-0000-4000-8000-000000000001',
    project_id: '00000000-0000-4000-8000-000000000002',
    work_id: '00000000-0000-4000-8000-000000000003',
    revision: 7, fingerprint: 'sha256:' + 'a'.repeat(64),
  };
  const { name, text } = await prepareProjectReview(new TextEncoder().encode(raw), basis);
  // From 3e57f191. The name binds the revision and the exact review bytes, including claim prose.
  assert.equal(name, 'research-review-eac63572548a6bb0fa0ced82572c4ebfd2a76f3035699b9df60a4bb5bd671f53.txt');
  const restored = await readProjectReview(name, text);
  assert.deepEqual(restored.basis, basis);
  assert.equal(restored.review.format, 'augnes_evidence_review.v2');
  assert.deepEqual(restored.review, JSON.parse(raw));
});
