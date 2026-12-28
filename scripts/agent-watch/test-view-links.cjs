const assert = require('node:assert/strict');
const test = require('node:test');
const viewLinks = require('./view-links.cjs');

// Small artificial domains keep the tests independent of the private edition.
const bundle = {
  signals: {months: ['2026-02'], regions: [{geo: 'KR'}, {geo: 'GB'}], topics: [{}, {}]},
  economy: {days: Array.from({length: 31}, (_, i) => '2026-05-' + String(i + 1).padStart(2, '0'))},
  activity: {daily: [{date: '2026-01-31'}]},
  choice: {
    wiki: [{min: 3, both: false}, {min: 10, both: true}],
    bins: [{label: '2–5'}, {label: '100+'}],
  },
};
const {encode, parse} = viewLinks('reviewed', bundle, [{topic: 'support'}]);
const payment = {view: 'money', window: '7', collected: '2026-05-25', tables: '1'};
const regional = {view: 'chat', type: 'region', region: 'KR', reg: 'diff', tables: '0'};
const wiki = {view: 'first', choice: 'wiki', both: '1', min: '10', tables: '1'};
const api = {
  view: 'api', lens: '0', basis: '1', tab: '1', order: '0',
  reversals: '1', metric: '2', detail: 'support',
};
const defaults = {edition: 'reviewed', lang: 'en'};

test('restore each view and point in either language without auxiliary data', () => {
  const selections = [
    {view: 'home'}, {view: 'notes'}, payment, regional, wiki, api,
    {...api, lens: '2', detail: 'guide'}, {...api, lens: '1', detail: 'article'},
    {view: 'labs', lab: 'hits', date: '2026-01-31', tables: '01'},
    {view: 'first', choice: 'match', links: '100+', tables: '0'},
    {view: 'chat', type: 'month', geo: 'KR', scope: 'work', topic: '0', month: '2026-02', tables: '0'},
  ];
  for (const lang of ['ko', 'en']) for (const selection of selections) {
    const state = {...defaults, lang, ...selection};
    const hash = encode({...state, search: 'private query', memo: 'internal'});
    assert.deepEqual(parse(hash), state);
    assert.equal(encode(parse(hash)), hash);
  }
});

test('reject malformed, cross-edition, missing, extra and duplicate fields', () => {
  const hash = encode({...defaults, ...payment});
  for (const invalid of [
    hash.slice(1), '#money', hash + '&query=x', hash + '&window=7',
    hash.replace('window=7', 'tables=1'), hash.replace('&lang=en', ''),
    hash.replace('reviewed', 'old'), hash.replace('lang=en', 'lang=ja'),
    hash.replace('money', 'home'), hash.replace('tables=1', 'tables=01'),
    hash.replace('collected', 'date'), hash.replace('2026-05-25', '2026-05-24'),
    hash.replace('window=7', 'window=07'), hash + 'a'.repeat(1024),
  ]) assert.equal(parse(invalid), null);
});

test('validate every dependent value against its selected data series', () => {
  for (const [valid, key, value] of [
    [payment, 'collected', '2026-05-24'], [regional, 'region', 'XX'],
    [wiki, 'both', '0'], [wiki, 'min', '3'], [api, 'detail', 'missing'],
    [api, 'basis', '2'], [api, 'tab', '3'], [api, 'metric', '4'],
  ]) {
    const state = {...defaults, ...valid};
    const params = new URLSearchParams(encode(state).slice(1));
    params.set(key, value);
    assert.equal(parse('#' + params), null);
    assert.throws(() => encode({...state, [key]: value}), /Invalid reading field/);
  }
});
