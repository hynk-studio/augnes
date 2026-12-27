// Offline change check for the hosted UI. Historical English, agent contracts,
// authored material and unpromoted drafts are not a source of release approvals.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { extract } from './i18n-inventory.mjs';
import { reviewQueue } from './i18n-review.mjs';
import { messages, released } from '../design/i18n/catalogue.mjs';

const git = (...args) => execFileSync('git', args, { encoding:'utf8', maxBuffer:32 * 1024 * 1024 });
const files = output => output.split('\0').filter(Boolean);
const locations = ['apps/web_planning/src', 'design'];
const eligible = row => ['web','shared'].includes(row.surface) && ['ui','review'].includes(row.group);
const signature = row => JSON.stringify([row.group, row.kind, row.text.replace(/\{v\d+\}/g, '{}')]);
const normalize = text => text.replace(/\s+/g, ' ').trim().normalize('NFC');
// Compare the number and positions of interpolation slots. An extracted v1
// has no stable semantic name, so exact named slots are checked at release.
const pattern = text => normalize(text).replace(/\{\w+\}/g, '{}');

export function checkReleased(sources, table, reviews) {
  const pending = reviewQueue(sources, table, reviews);
  if (pending.length) {
    const preview = pending.slice(0,5).map(row => row.locale + '/' + row.key);
    throw new Error('Missing or stale release reviews (' + pending.length + ') ' + preview.join(', '));
  }
}

export function additions(path, before, after, catalogue = messages) {
  const registered = new Set(Object.values(catalogue).map(pattern));
  const previous = new Map();
  for (const row of extract(path, before).filter(eligible)) {
    const key = signature(row);
    previous.set(key, (previous.get(key) || 0) + 1);
  }
  return extract(path, after).filter(eligible).filter(row => {
    const key = signature(row);
    if (previous.get(key)) {
      previous.set(key, previous.get(key) - 1);
      return false;
    }
    const source = pattern(row.text);
    // Inline labels in the review history can have a decorative separator.
    return !registered.has(source) && !registered.has(source.replace(/^· | ·$/g, ''));
  });
}

function reference(ref) {
  return git('rev-parse','--verify','--end-of-options', ref + '^{commit}').trim();
}

function defaultBase() {
  // No network or dependency on a developer's personal tracking branch.
  const refs = files(git('for-each-ref','--format=%(refname)%00','refs/remotes/origin/main','refs/heads/main'))
    .map(ref => ref.trim());
  const ref = ['refs/remotes/origin/main','refs/heads/main'].find(name => refs.includes(name));
  if (ref) return git('merge-base', 'HEAD', ref).trim();
  const history = git('rev-list','--max-count=2','HEAD').trim().split('\n');
  return history[1] || history[0];
}

export function scan(base) {
  const paths = new Set([
    ...files(git('diff','--name-only','--no-renames','--diff-filter=ACMT','-z',base,'--',...locations)),
    ...files(git('ls-files','-z','--others','--exclude-standard','--',...locations)),
  ].filter(path => !path.startsWith('design/i18n/') && /\.(?:[cm]?[jt]sx?|css)(?:\.txt)?$/.test(path)));
  if (!paths.size) return [];
  const original = new Set(files(git('ls-tree','--name-only','-rz',base,'--',...locations)));
  return Array.from(paths).sort().flatMap(path => {
    if (!lstatSync(path).isFile()) throw new Error('Expected a source file at ' + path);
    const before = original.has(path) ? git('show', base + ':' + path) : '';
    return additions(path, before, readFileSync(path,'utf8'));
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--base' || !args[1]))
    throw new Error('Expected an optional --base <commit>');
  const reviews = JSON.parse(readFileSync(new URL('../design/i18n/reviews.json', import.meta.url), 'utf8'));
  checkReleased(messages, released, reviews);
  if (!args.length && !existsSync('.git')) {
    console.warn('Release reviews verified. Source comparison requires a Git checkout.');
    process.exit(0);
  }
  const base = args.length ? reference(args[1]) : defaultBase();
  const rows = scan(base);
  const missing = rows.filter(row => row.group === 'ui');
  for (const row of rows) {
    const label = row.group === 'ui' ? 'missing' : 'inspect';
    console.error(label, row.path + ':' + row.line, row.kind, JSON.stringify(row.text.slice(0,150)));
  }
  console.log(JSON.stringify({base, sources:Object.keys(messages).length, reviewedLocales:Object.keys(released).length,
    missing:missing.length, inspect:rows.length - missing.length}));
  if (missing.length) process.exitCode = 1;
}
