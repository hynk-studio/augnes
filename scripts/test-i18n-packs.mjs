import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { locales, messages, released } from '../design/i18n/catalogue.mjs';
import { dictionaries, languageAssets } from '../apps/web_planning/src/web-language-packs.ts';
import { languagePicker } from '../apps/web_planning/src/web-language.ts';

test('each surface advertises integrity metadata only and loads one reviewed locale', () => {
  const files = new Set();
  for (const [surface, { packs, policy, english }] of Object.entries(dictionaries)) {
    const html = languagePicker(surface);
    const { keys, values } = JSON.parse(english.replaceAll('&lt;', '<').replaceAll('&amp;', '&'));
    assert.deepEqual(values, keys.map(key => messages[key]));
    assert(!html.includes(released.ko['nav.scope']));
    assert(!packs.has('en'));
    assert.equal(packs.size, locales.length - 1);
    const shared = {
      home: ['searchWork','searchAll','searchStudies','search','filter','public','contributions','intakeOpen','none','checkFailed'],
      account: ['cannotOpen','cannotOpenHelp','home','work','own','public','local'],
    };
    const bodyKeys = Object.keys(messages).filter(key => {
      const [group, name] = key.split('.');
      if (group === 'explore' && shared[surface]?.includes(name)) return true;
      if (group === 'signin') return ['home','account'].includes(surface) ||
        (surface === 'explore' && ['paused','available','join','full','unavailable'].includes(name));
      if (group === 'entrySearch') return surface === 'home' || (surface === 'account' && !['find','view'].includes(name));
      if (surface === 'home') return false;
      return surface !== 'nav' && group === surface;
    });
    assert(!keys.some(key => /^(explore|account|signin|entrySearch)\./.test(key)));
    assert.equal(new Set(bodyKeys.map(key => messages[key])).size, bodyKeys.length);
    const allowed = [];
    for (const {tag} of locales.slice(1)) {
      const { source, integrity } = packs.get(tag);
      const script = languageAssets.get(source);
      const sha = createHash('sha256').update(script).digest();
      assert.equal(integrity, 'sha256-' + sha.toString('base64'));
      assert.equal(source, 'languages/' + surface + '-' + tag + '-' + sha.toString('hex').slice(0,16) + '.js');
      assert(html.includes('data-locale="' + tag + '" data-source="/assets/augnes/' + source + '" data-integrity="' + integrity + '"'));
      const data = { tag, common:keys.map(key => released[tag][key]),
        body:bodyKeys.map(key => [messages[key], released[tag][key]]) };
      // A data-only assignment to the loading element, with no executable translation text.
      assert.equal(script, 'document.currentScript.augnesCopy=' + JSON.stringify(data) + ';');
      const currentScript = {};
      runInNewContext(script, {document:{currentScript}}, {timeout:1000});
      assert.deepEqual(JSON.parse(JSON.stringify(currentScript.augnesCopy)), data);
      allowed.push(" '" + integrity + "'");
      files.add(source);
    }
    assert.equal(policy, allowed.join(''));
  }
  assert.deepEqual(files, new Set(languageAssets.keys()));
});
