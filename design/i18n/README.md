# Augnes UI localization

The web introduction, three task panels, Ways to work, shared web header,
appearance chooser, public footer, Connect, Palmer, News Watch AI history
and its first-edition editor support English plus the eleven targets in
`catalogue.mjs`. The same languages cover Explore and public search, Augnes
sign-in and retry prompts, first enrollment, the account overview and
connection controls, Workspace and the project editor. The public project and
request readers, evidence history, listing editor, application and publication
forms, participant returns and recovery, browser tool consent, project notes,
delegation, shared work, model settings and News Watch review inbox also use
these languages. Select **Language** on the introduction or in the shared
header (under settings on narrow screens). A manual choice is local to this
browser and origin. When storage fails the choice lasts for this page only.
Browsers without scripts or popovers get usable English links by default.

The HTML and discovery responses remain English. The browser changes marked
text and accessibility labels using a page-specific dictionary of reviewed
strings. Arabic sets RTL on translated regions. Articles, evidence, project
titles, application names, account identifiers, original notes and the local
app keep their own language. External sign-in screens use the provider's
language settings. User input is never passed to the translator. Locale
changes do not affect routes, account state, tool identifiers, APIs, exported
files or the language of an existing draft. Plural rules are out of scope.

## What the browser loads

English is in the page. For another language, the browser requests one same-origin
script per selected locale and page family. The two News Watch readers
share one family. Its review inbox has its own dictionary, as do model
settings, participation and sharing. Sign-in and enrollment use the account
family. The introduction
includes just the shared search and sign-in messages its sections use. The Worker
still bundles the full reviewed catalogue. It builds one content-addressed
response per family and target language from it and serves only registered paths. A locale switch does not
submit the current page, prompt, form contents or query string. Each script
assigns its data to its own script element. The picker binds its URL and SHA-256
integrity value, and static readers permit the matching hashes in their script
policy. A page reuses a successful load. A stale response cannot override a
later choice. On failure, keep the previous display and preference and allow
a retry. The initial HTML is English. On pages with a picker, a supported
saved translation can defer the first display for up to 600 ms while its script
loads. Failure or timeout reveals the English page. A late success can still
apply the saved language unless the user has made a newer choice.

Workflow templates opt in explicitly via the header's surface. The introduction
marks its extra regions with `data-entry-copy`. Other workflows and their
client scripts can add controls after navigation. The observer in
`web-workflow-copy.ts` translates known whole text nodes and selected display
attributes, keeping the original values for language switches. Never decide
which content to translate from the active menu item. For collaboration features, protect
authored nodes with `translate="no"` and keep display options separate from
their submitted values. The literal `Unknown` in the follow-up instructions
is parsed as a missing condition. Keep that token in every language.
The shared record reuses selected editor messages through `recordKeys`.

Keep study claims, measurements, source material, proposals, personal notes,
commands, technical payloads and saved files in their original language. Some
advanced setup notes, research commentary and downstream interfaces remain
in English. When adding dynamic UI, separate display labels from data and
include explicit option values. Check exclusions with data that equals a label.

## Check a UI change

With normal npm lifecycle scripts, `npm run web:typecheck` runs the language
check before TypeScript. To check a specific PR comparison, run from the root
with the relevant base commit available locally.

```sh
npm run web:i18n -- --base "$(git merge-base HEAD origin/main)"
```

The check compares the working tree, including untracked source files, with
the base. By default it uses the merge base with local `origin/main` or `main`,
then the previous commit or HEAD when neither ref exists. In a source archive
without Git metadata the default check verifies only released translations.

New, unregistered UI text in hosted or shared sources is reported as `missing`
and fails the check. Unchanged historical text is outside this comparison.
Mixed literals marked `inspect` need a human decision. Check that each new
control is covered by its own page dictionary even when another page uses the
same label. Verify interpolated text and attributes in the browser. The scan
cannot establish complete coverage or translation quality.

The check also rejects missing or stale approvals for the released catalogue,
including when a draft translation is available. Follow the review steps below
to promote approved text.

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
   `catalogue.mjs`, `workflows.json`, `workspace.json` or `collaboration.json`. Use a
   unique English source per family and match normalized text at the display
   node. Explicitly handle any new runtime slot in `web-workflow-copy.ts`.
   Rewrite fragments into complete messages with named parameters
   before translation. Keep tool names, API inputs, scopes, IDs, source text,
   persisted rules, fingerprints and export headings independent of labels.
   Use textContent, JSX or the appropriate HTML escaping at the rendering sink.
2. Give a translator or an offline translation tool a subset of the pending array.
   Change only `draft`. The CLI sends nothing to a provider. Never send the raw
   inventory as translation input.
3. Run `node scripts/i18n-review.mjs import < translated.json > candidate.json`.
   Use a new output path. Inspect the successful complete JSON output, then replace
   `drafts.json` with it. The preview overlays these entries on `released.json`.
   Unchanged entries survive a partial import. Invalid,
   repeated, stale or unknown tasks reject the batch. The CLI checks plain text,
   control characters and the exact placeholder multiset.
4. Run check and regenerate the queue. After an independent language and context
   review, record the new digest and reviewer under the locale and key in
   `reviews.json`. The digest binds the key, locale, English and draft. A change
   returns that task to the queue. Reviewer names are attribution. The PR records
   who actually reviewed the work.
5. `node scripts/i18n-review.mjs release` checks the combined candidate against
   current review digests. It never writes or activates translations. To promote
   a reviewed candidate in a PR, put the complete reviewed table in
   `released.json`, clear the promoted overrides from `drafts.json`, then run the
   checks below. To revise an existing translation, remove its old review first.
   The runtime imports only the reviewed table. The catalogue test checks this
   table against the reviews independently of the preview.
6. Test the controls, links, text direction, stored preference and draft transfer
   on both desktop and touch layouts. For these sets the translators and
   the separate language reviewers recorded in `reviews.json` are AI agents.
   A digest records the exact text reviewed and cannot establish fluency or
   independently verify a reviewer's identity.

## Focused checks

```sh
node scripts/i18n-review.mjs release
node --import tsx --test scripts/test-i18n-*.mjs scripts/test-locale-catalogue.mjs
node --import tsx scripts/test-public-connection-guide.mjs
```

The compatibility fixtures run real client functions with synthetic controls,
legacy Markdown, pinned Palmer data and the assistant connection catalog. Include
the News Watch inbox, sentence review, Palmer and Chronicle suites when changing
their display and storage boundaries.
