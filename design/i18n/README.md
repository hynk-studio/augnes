# Augnes UI localization

The public site still serves English. The six introduction keys exercise the shared
catalogue. The 11 additional locales are draft targets. Language selection, storage,
plural rules and translated pages are future work. Arabic needs a real RTL layout
review before release.

## Inventory

Run these commands at the repository root after installing the root dependencies.

```sh
node scripts/i18n-inventory.mjs > inventory.json
node scripts/i18n-review.mjs check
node scripts/i18n-review.mjs queue > pending.json
```

The inventory reads working copies of Git-tracked files. Run in a clean checkout
to reproduce a revision. It lists source paths, approximate one-based lines, kinds,
text, per-group counts and the union of UI and review candidates. The surface
boundaries live in `surfaceOf`. It covers web templates, browser scripts, the local
app, shared design, the console widget and selected published examples. It skips
generated assets, private state, operator scripts, tests, docs, raw evidence and
the duplicate copy of the workflow-cost example in the plugin.

| Group | Next step |
| --- | --- |
| ui | Inspect visible text and accessibility labels in their actual controls. |
| review | Trace ambiguous literals such as dynamic status messages before keying them. |
| projection | Trace shared helpers to the UI. Keep canonical data stable. |
| content | Review editorial overlays separately from the UI and preserve source identifiers. |
| protected | Leave contract fields, stored values, agent instructions and source attribution intact. |

This is static discovery. Branches, generated labels, code in strings, interpolation
and adjacent markup can cause misses, fragments or false positives. Whitespace and
Unicode are normalized. Each distinct text counts once within its group or union.
Word counts use letter and number sequences and omit synthetic `{v1}` slots.
The multiplied workload assumes every UI and review candidate is translated once
into each additional locale. Shared helpers and editorial overlays have separate
budgets. A single English phrase can require different translations by context.

## Translate and review

1. Trace each use to its sink. Give display-only text a stable semantic key in
   `catalogue.mjs`. Rewrite fragments into complete messages with named parameters
   before translation. Keep tool names, API inputs, scopes, IDs, source text,
   persisted rules, fingerprints and export headings independent of labels.
   Use textContent, JSX or the appropriate HTML escaping at the rendering sink.
2. Give a translator or an offline translation tool a subset of the pending array.
   Change only `draft`. The CLI sends nothing to a provider. Never send the raw
   inventory as translation input.
3. Run `node scripts/i18n-review.mjs import < translated.json > candidate.json`.
   Use a new output path. Inspect the successful complete JSON output, then replace
   `drafts.json` with it. Unchanged entries survive a partial import. Invalid,
   repeated, stale or unknown tasks reject the batch. The CLI checks plain text,
   control characters and the exact placeholder multiset.
4. Run check and regenerate the queue. After an independent language and context
   review, record the new digest and reviewer under the locale and key in
   `reviews.json`. The digest binds the key, locale, English and draft. A change
   returns that task to the queue. Reviewer names are attribution. The PR records
   who actually reviewed the work.
5. `node scripts/i18n-review.mjs release` fails while any catalogue task lacks a
   current review. It cannot publish a language or certify coverage beyond the
   catalogue. A separate change must connect reviewed strings to the runtime and
   verify the complete user journey.

## Focused checks

```sh
node --import tsx --test scripts/test-i18n-*.mjs scripts/test-locale-catalogue.mjs
```

The compatibility fixtures run real client functions with synthetic controls,
legacy Markdown, pinned Palmer data and the assistant connection catalog. Include
the News Watch inbox, sentence review, Palmer and Chronicle suites when changing
their display and storage boundaries.
