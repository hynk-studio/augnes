import assert from 'node:assert/strict';
import {
  formatMessage, locales, messages, placeholders, released, resolveLocale, translate,
} from '../design/i18n/catalogue.mjs';
import reviews from '../design/i18n/reviews.json' with { type: 'json' };
import { preview, reviewQueue, translations } from './i18n-review.mjs';

const tags = ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'pt-BR', 'fr', 'de', 'ru', 'id', 'ar'];
assert.deepEqual(locales.map(locale => locale.tag), tags);
assert.deepEqual(Object.keys(translations).sort(), tags.slice(1).sort());
assert.deepEqual(reviewQueue(messages, released, reviews), []);
const original = {
  'home.explore': 'Explore',
  'home.startProject': 'Start a project',
  'home.startQuestion': 'Start a question',
  'home.resume': 'Resume',
  'home.agentGuide': 'Agent guide',
  'home.ways': 'Ways to work',
};
for (const [key, value] of Object.entries(original)) assert.equal(messages[key], value);

for (const { tag, name, dir } of locales) {
  assert.ok(name.trim());
  assert.equal(dir, tag === 'ar' ? 'rtl' : 'ltr');
  assert.equal(resolveLocale(tag), tag);
  const draft = tag === 'en' ? messages : translations[tag];
  assert.deepEqual(Object.keys(draft).sort(), Object.keys(messages).sort());
  for (const [key, source] of Object.entries(messages)) {
    assert.ok(draft[key].trim());
    assert.deepEqual(placeholders(draft[key]), placeholders(source));
    const params = Object.fromEntries(placeholders(source).map(name => [name, '$& {' + name + '}']));
    assert.equal(preview(tag, key, params), formatMessage(draft[key], params));
    const published = tag === 'en' ? source : released[tag][key];
    assert.equal(translate(tag, key, params), formatMessage(published, params));
  }
}

for (const [input, expected] of [
  ['ko-KR', 'ko'], ['ja-JP', 'ja'], ['es-MX', 'es'], ['de-CH', 'de'], ['fr-CA', 'fr'],
  ['ar-EG', 'ar'], ['ru-RU', 'ru'], ['id-ID', 'id'], ['pt', 'pt-BR'], ['PT-br', 'pt-BR'],
  ['zh', 'zh-Hans'], ['zh-CN', 'zh-Hans'], ['zh-SG', 'zh-Hans'], ['zh-Hans-TW', 'zh-Hans'],
  ['zh-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'], ['zh-TW', 'zh-Hant'], ['zh-Hant-CN', 'zh-Hant'],
]) {
  assert.equal(resolveLocale(input), expected, input);
}
for (const input of [null, undefined, '', 'ko_KR', 'ko,ja', 'constructor', 'it', 'pt-PT', 'zh-Latn', 'ru-Latn']) {
  assert.equal(resolveLocale(input), 'en');
  assert.equal(preview(input, 'home.resume'), 'Resume');
}
for (const key of ['__proto__', 'constructor', 'home.unknown']) {
  assert.throws(() => translate('en', key), /unknown_message/);
}

assert.deepEqual(placeholders('{name} {n_2} {name}'), ['n_2', 'name', 'name']);
assert.equal(formatMessage('{name} {n_2} {name}', { name: '$& {n_2}', n_2: 0 }), '$& {n_2} 0 $& {n_2}');
for (const text of ['{', '}', '{}', '{not valid}', '{{name}}', '{0}']) {
  assert.throws(() => placeholders(text), /invalid_placeholder/);
  assert.throws(() => formatMessage(text), /invalid_placeholder/);
}
assert.throws(() => formatMessage('{name}'), /missing_parameter/);
assert.throws(() => formatMessage('{constructor}'), /missing_parameter/);
for (const value of [null, false, NaN, Infinity, {}]) {
  assert.throws(() => formatMessage('{value}', { value }), /invalid_parameter/);
}

const active = translate('ko', 'home.resume');
translations.ko['home.resume'] = 'Preview only';
assert.equal(preview('ko', 'home.resume'), 'Preview only');
assert.equal(translate('ko', 'home.resume'), active);
assert.equal(translate('it', 'home.resume'), 'Resume');
console.log('All published translations have current reviews. Draft previews remain separate.');
