// Offline only. Keep review metadata and draft import out of the UI bundle.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { locales, lookup, messages, placeholders, released } from '../design/i18n/catalogue.mjs';

const drafts = JSON.parse(readFileSync(new URL('../design/i18n/drafts.json', import.meta.url), 'utf8'));

// Keep the reviewed baseline separate so pending changes cannot reach browsers.
if (!isObject(drafts)) throw new Error('Invalid drafts');
export const translations = structuredClone(released);
for (const [tag, entries] of Object.entries(drafts)) {
  if (!locales.some(l => l.tag === tag && tag !== 'en') || !isObject(entries)) throw new Error('Invalid draft locale');
  translations[tag] = { ...translations[tag], ...entries };
}

export function preview(tag, key, params = {}) {
  return lookup(translations, tag, key, params);
}

const targets = locales.map(({ tag }) => tag).filter(tag => tag !== 'en');
function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }

function requireShape(value, fields, label) {
  if (!isObject(value) || Object.keys(value).length !== fields.length ||
      !fields.every(field => Object.hasOwn(value, field))) throw new Error(`Invalid ${label}`);
}

// The seed catalogue contains single-line plain text. Reject direction overrides,
// unpaired surrogates and invisible control characters even in imported JSON.
function plainText(value, label) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() ||
      /[<>\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}\u200b\ufeff\ufffd]/u.test(value)) {
    throw new Error(`Expected plain text for ${label}`);
  }
}

export function reviewQueue(sources, drafts, reviews, { allowStalePlaceholders = false } = {}) {
  for (const table of [drafts, reviews]) {
    if (!isObject(table)) throw new Error('Invalid catalogue');
    for (const [locale, entries] of Object.entries(table)) {
      if (!targets.includes(locale) || !isObject(entries)) throw new Error('Invalid target locale');
      if (Object.keys(entries).some(key => !Object.hasOwn(sources, key))) throw new Error('Unknown message');
    }
  }
  const pending = [];
  for (const [key, source] of Object.entries(sources)) {
    plainText(source, key);
    const expected = placeholders(source).join(',');
    for (const locale of targets) {
      const label = `${locale} ${key}`;
      const draft = drafts[locale]?.[key];
      if (draft !== undefined) plainText(draft, label);
      const matches = draft !== undefined && placeholders(draft).join(',') === expected;
      if (draft !== undefined && !matches && !allowStalePlaceholders) {
        throw new Error(`Placeholder mismatch for ${label}`);
      }
      const digest = createHash('sha256').update(JSON.stringify([locale, key, source, draft ?? null])).digest('hex');
      const review = reviews[locale]?.[key];
      if (review !== undefined) {
        requireShape(review, ['digest', 'reviewer'], `review for ${label}`);
        plainText(review.reviewer, label);
        if (typeof review.digest !== 'string' || !/^[a-f0-9]{64}$/.test(review.digest)) {
          throw new Error(`Invalid review digest for ${label}`);
        }
        if (matches && review.digest === digest) continue;
      }
      pending.push({ locale, key, source, draft: draft ?? null, digest });
    }
  }
  return pending;
}

// The translator may select a subset of the pending queue and change only draft.
// A digest covers the previous draft too, so an older batch cannot undo newer work.
export function importDrafts(pending, batch) {
  if (!Array.isArray(batch) || !batch.length) throw new Error('Expected a nonempty task array');
  const tasks = new Map(pending.map(task => [task.digest, task]));
  const patch = {};
  for (const row of batch) {
    requireShape(row, ['locale', 'key', 'source', 'draft', 'digest'], 'task');
    const { locale, key, source, draft, digest } = row;
    const task = tasks.get(digest);
    if (!task || task.locale !== locale || task.key !== key || task.source !== source) {
      throw new Error('Stale, unknown or duplicate task');
    }
    tasks.delete(digest);
    plainText(draft, `${locale} ${key}`);
    if (placeholders(source).join(',') !== placeholders(draft).join(',')) {
      throw new Error(`Placeholder mismatch for ${locale} ${key}`);
    }
    (patch[locale] ??= {})[key] = draft.normalize('NFC');
  }
  return patch;
}

function run(command) {
  const reviews = JSON.parse(readFileSync(new URL('../design/i18n/reviews.json', import.meta.url), 'utf8'));
  // Changing a source parameter must not prevent translators from fixing the draft.
  const pending = reviewQueue(messages, translations, reviews, {
    allowStalePlaceholders: command === 'queue' || command === 'import',
  });
  if (command === 'queue') return pending;
  if (command === 'import') {
    const patch = importDrafts(pending, JSON.parse(readFileSync(0, 'utf8')));
    const result = structuredClone(translations);
    for (const [tag, changes] of Object.entries(patch)) Object.assign(result[tag] ??= {}, changes);
    return result;
  }
  if (command === 'release' && pending.length) {
    throw new Error(`${pending.length} translations missing or awaiting current review`);
  }
  if (command !== 'check' && command !== 'release') throw new Error('Expected check, queue, import or release');
  const total = Object.keys(messages).length * targets.length;
  const missing = pending.filter(row => row.draft === null).length;
  return { total, missing, unreviewed: pending.length - missing, reviewed: total - pending.length };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(run(process.argv[2]), null, 2));
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid JSON' : error.message);
    process.exitCode = 1;
  }
}
