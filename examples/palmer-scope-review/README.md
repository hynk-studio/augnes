# Review a Palmer claim from another site

Can a negative trend across all birds tell us what happens within each group?
This small static site reuses the [Augnes scope reviewer](https://augnes.com/agentic/methods/scope_review)
on two claims and eight slopes. Copy this directory to a separate host.
The example needs no Augnes account, server code, packages or credentials.

## Try it locally

From the repository root, run the following command.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory examples/palmer-scope-review
```

Open [the local page](http://127.0.0.1:8765/) in a current Chromium browser.
For another host, use HTTPS and serve the modules as JavaScript and the JSON as
`application/json`.

1. Inspect [the public input](sample.json). Select **Run local check** to apply
   the two sign tests without contacting Augnes or a model.
2. Optionally select **Review contact with augnes.com**. Cancel to keep working
   locally. **Allow once** permits three GETs for the manifest, reviewer and
   links under `https://augnes.com/agentic/methods/`. The host sees your network
   address and origin. The caller sends no cookies, credentials, answers or input.
   If the reviewed instructions, tool bindings or links differ, the page stops
   and offers an explicit return to the bundled copy.
3. To try an agent, expand **Use your own agent**. Inspect the two messages,
   choose where to run them and paste the agent's JSON response. The page
   checks both judgments and each cited row. It never sends the messages for you.
   You control any provider access and cost. All results are proposals.

## Use the module

With Node.js 24, compare the local result with [expected.json](expected.json).

```sh
cd examples/palmer-scope-review
node --input-type=module -e "import {localReview} from './caller.mjs'; console.log(JSON.stringify(localReview(), null, 2))"
```

For an existing application, pass a function that accepts the two messages and
returns the response object or its JSON string. Omit `approveContact` to use the
[bundled reviewer](scope_review.network.json). When provided, the callback
receives the three URLs and must return `true` after consent. Declining stops
that attempt before any request or call to `complete`. Authorize model use
separately in the host.

```js
import {runScopeReview} from './caller.mjs';

export async function reviewWith(complete, approveContact) {
  const {source, method_revision, proposal} =
    await runScopeReview({complete, approveContact});
  return {source, method_revision, proposal};
}
```

The caller uses only the tool-free reviewer's instructions. The host chooses
the model. The method revision is the SHA-256 of the received network bytes
or the compact JSON serialization of the bundled network. Use `prepareReview`
to inspect the messages and `checkAnswer` to check an existing response.

## Expected result and provenance

- Retain the pooled claim. The slopes are −191.64 g/mm for 342 measured birds
  and −193.01 g/mm for the 333 with recorded sex. Cite both rows.
- Revise the claim that this also holds within each species and sex group.
  All six slopes on those same 333 birds are positive. Cite all six rows.
  Removing one citation from the sample answer should cause a rejection.

This caller checks the rounded estimates. The [study](https://augnes.com/research/palmer-penguins)
can refit the [pinned CSV](https://raw.githubusercontent.com/allisonhorst/palmerpenguins/8957207b78d6ccd1b4654a9dd9c9041b657478ab/inst/extdata/penguins.csv).
[The community rerun by @nootxlm of 1OF1 Research](https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256/4)
covers these eight fits. Augnes calculated the three later species-pair fits
in the study's successor view.

The example code is available under [MPL-2.0](../../LICENSE.md). The
palmerpenguins measurements by Palmer Station LTER and K. Gorman, packaged by
Horst, Hill and Gorman, are available under CC0.
