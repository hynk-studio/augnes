# Private comparison handoff

This offline Python 3.11+ command reconciles two frozen review files from
[the private candidate split](https://github.com/hynk-studio/augnes/pull/2140)
and [the provenance review](https://github.com/hynk-studio/augnes/pull/2141).
It has no web entry point, journal writes, collection, release approval or
deployment step. Keep all inputs and stdout in a trusted private directory
outside the checkout. The reader embeds restricted material. Never serve it.

## Inputs and invocation

Use the original bytes of the B8 metrics selection and B9 standalone reader.
Only the embedded evidence JSON is parsed. Select one source per call.
Use fresh output paths and discard output on any failure.

```sh
umask 077
python3 -B scripts/agent-watch/comparison_handoff.py "$metrics" "$reader" --census-q7 > "$private/q7.json"
python3 -B scripts/agent-watch/comparison_handoff.py "$metrics" "$reader" --api-history "$history" > "$private/api.json"
```

For the API, the third input is the frozen citation index from the original
[stage 39](https://github.com/hynk-studio/augnes/pull/2107) comparison series.
It contains only the original source revision, upstream file SHA-256 and the
six support edition IDs keyed by end month. To reproduce the index against
that checkout, use the prior private test fixture's compact series JSON as
`raw` in the following Python snippet. It runs in the prior environment only.

```python
import json
from pathlib import Path
from support_delta import edition
from support_series import _compact, _end

rows = json.loads(raw)["series"]
index = dict(revision=rows[0]["revision"], sha256=rows[0]["sha256"],
             editions={_end(row): edition(_compact(row)) for row in rows})
Path(history).write_bytes(json.dumps(index, sort_keys=True, separators=(",", ":")).encode())
```

The command pins its inputs by digest. A later release, a changed source rule
or a new citation history needs a new review. Do not use an old packet as a
fallback for a missing or withdrawn source.

## Reading the result

- Each packet identifies one source, edition, attribution, transformation,
  conditions check date and input digests. To review the full terms, resolve
  the origin in the pinned metrics file under `sources[origin].conditions`.
  All output remains private with `approved_for_release` set to false.
- `points` contains only selected full observations with matching citations.
  `comparisons` follows the archived sequence including its missing endpoints.
  The archived direction, reasons and change must agree with a fresh check of
  adjacency, label, denominator, method, coverage and exact decimal difference.
  A held comparison has no numerical change. A partial observation leaves its
  date but no value or citation. Two valid points can still have a held edge.
- The Census packet keeps business use (Q7), including its publication dates
  and standard errors. Employee use (Q8) has a different question.
- The API packet also has a private v1 compatibility preview. Its two strings
  preserve the legacy field order and original pair identities. A held topic
  suppresses the entire pair in that preview because both bases use the full
  topic matrix. The pair retains its prior ID and the topic vectors are null.
  The packet supplies no host review settings. Legacy IDs alone cannot
  validate every topic, so check both bases against the prior fixed responses.

Run the synthetic checks without private inputs or a sibling checkout.

```sh
python3 -B -m unittest discover -s scripts/agent-watch -p test_comparison_handoff.py -v
```
