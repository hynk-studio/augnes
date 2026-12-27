import assert from 'node:assert/strict';
import test from 'node:test';
import { additions, checkReleased } from './i18n-check.mjs';
import { reviewQueue } from './i18n-review.mjs';
import { locales } from '../design/i18n/catalogue.mjs';

const path = 'apps/web_planning/src/fixture.ts';

test('new render sites fail even when a historical literal already exists', () => {
  const control = 'const view = "<button>New task</button>";';
  assert.deepEqual(additions(path, control, '\n' + control, {}), []);
  const changed = control + ' el.textContent = "New task"; const prompt = "<button>New task</button>";';
  const rows = additions(path, control, changed, {});
  assert.deepEqual(rows.map(row => [row.group,row.kind]), [['ui','textContent'],['ui','html']]);
  assert.deepEqual(additions(path, control, changed, {newTask:'New task'}), []);
});

test('display labels, templates and browser callbacks are covered, protocol data is excluded', () => {
  const code = [
    'const html = `<p>Revision ${n}</p><input aria-label="Choose a name" placeholder="Type here">`;',
    'field.value = "Internal value"; status("Try again"); issue("Invalid file");',
    'const option = new Option("One choice","stable_key");',
    'const data = { instructions:"Internal instructions", operation:"resume_work" };',
    'const event = "Needs manual inspection";',
  ].join('\n');
  const rows = additions(path, '', code, {revision:'Revision {revision}'});
  assert.deepEqual(rows.filter(r => r.group === 'ui').map(r=>r.text),
    ['Choose a name','Type here','Try again','Invalid file','One choice']);
  assert.deepEqual(rows.filter(r => r.group === 'review').map(r=>r.text), ['Needs manual inspection']);
  assert.deepEqual(additions('apps/web_planning/src/agent-research-contract.ts','',code,{}), []);
  assert.deepEqual(additions(path,'const x = `${a}<p>Revision ${n}</p>`;', 'const x = `<p>Revision ${n}</p>`;',{}), []);
});

test('release checks run against the served entries even when a draft has been approved', () => {
  const sources = {save:'Save {name}'};
  const live = Object.fromEntries(locales.slice(1).map(({tag})=>[tag,{save:tag+' {name}'}]));
  const reviews = {};
  for (const {locale,key,digest} of reviewQueue(sources, live, {})) reviews[locale] = {[key]:{digest,reviewer:'fixture'}};
  checkReleased(sources,live,reviews);
  assert.throws(()=>checkReleased(sources,{...live,ko:{}},reviews),/ko\/save/);
  assert.throws(()=>checkReleased(sources,{...live,ko:{save:'바뀜 {name}'}},reviews),/ko\/save/);
  assert.throws(()=>checkReleased(sources,{...live,ko:{save:'바뀜 {file}'}},reviews),/Placeholder mismatch/);
  assert.throws(()=>checkReleased({save:'Publish {name}'},live,reviews),/11/);
});
