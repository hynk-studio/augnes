import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { language } from '../apps/web_planning/src/web-language-client.ts';

function start(saved, popovers = true) {
  const attrs = new Map(), events = {}, timers = new Map();
  const documentElement = {
    showPopover:popovers ? () => {} : undefined,
    setAttribute(key,value) { attrs.set(key,value); },
    removeAttribute(key) { attrs.delete(key); },
  };
  runInNewContext(language, {
    document:{documentElement, addEventListener(event,fn) { events[event] = fn; },
      getElementById:() => null, querySelector:() => null},
    localStorage:{getItem(key) {
      assert.equal(key,'augnes.web.language.v1');
      if (saved instanceof Error) throw saved;
      return saved;
    }},
    setTimeout(fn,delay) { timers.set(fn,delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  return {pending:() => attrs.has('data-language-pending'), events, timers};
}

test('the initializer delays display only for a supported, restorable choice', () => {
  for (const value of [null, 'en', 'arbitrary', 'constructor', new Error('storage denied')]) {
    const view = start(value);
    assert(!view.pending());
    assert.equal(view.timers.size, 0);
  }
  assert(!start('ko',false).pending());
});

test('missing picker and stalled loads always release the initial display', () => {
  const noPicker = start('ar');
  assert(noPicker.pending());
  noPicker.events.DOMContentLoaded();
  assert(!noPicker.pending());
  assert.equal(noPicker.timers.size, 0);
  const slow = start('zh-Hant');
  assert(slow.pending());
  const [[reveal,delay]] = slow.timers;
  assert(delay > 0 && delay <= 600);
  reveal();
  assert(!slow.pending());
});
