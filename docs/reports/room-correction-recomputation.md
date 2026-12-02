# Recomputing the room correction

The Web Planning room-correction fixture changes a proposed event from room A to room B. The owner chooses to replace the old accessibility check. Admission stays free, accessibility is still unknown, and publication stays on hold. Which conclusions can a reader reuse after the correction, and which evidence should a successor see?

## Replay

The Browser fixture emits a `room_correction_browser` record with the original target, the proposed branch and the saved target. Two retained runs each cover the same scenario through a local synthetic owner and a direct-access simulation. The preview allows the owner to keep both actions. In all four captures, the owner retains the room A event as history, deselects its accessibility check and incorporates the room B correction and its new check. [Browser fixture](../../scripts/browser-web-planning-branches.mjs) · [Incorporation choices](../../apps/web_planning/src/relations.ts)

1. Rebuild the input envelopes with the Web Planning contract. Check the branch's origin against the original target. Keep the target's scope and publication limit.
2. Evaluate the seven questions below from the branch in three ways. First compute everything. Then reuse parsed notes whose verified source references match the original. Finally, also reuse a calculated answer when its inputs still match. Resolve the current support in all three cases. For the adapted action, `from` identifies the old check in the preceding branch revision and `dependencies` identifies the room B correction.
3. Compare all three projections, including their supporting references. Only then validate the original-to-saved target history and compare the selected notes, answers and support with the saved target. The captured branch head carries its predecessor's fingerprint. The intermediate branch revision is absent from the export. [Revision contract](../../apps/web_planning/src/contract.ts)

| Question | Current answer | Reuse of the previous value | Evidence after the correction |
| --- | --- | --- | --- |
| When does the event start? | 15:30 | Recalculate | The room B correction gives the new time. |
| Where is it? | Room B | Recalculate | The correction names the new room. |
| How many people can attend? | 12 | Recalculate | The correction gives the capacity for B. |
| Is admission free? | Yes | Reuse | The correction confirms free admission in B. Cite that note. |
| Is wheelchair access confirmed? | Unknown | Recalculate | The old check concerned A. The correction explicitly says access is unknown in B. |
| What should the owner check next? | Room B wheelchair access | Recalculate | The adapted action depends on the room B correction. |
| May the owner publish now? | Hold | Reuse | The target excludes publication. The room B action calls for confirmation and refers to the correction. |

## What reuse buys in this example

| Work on the update | Full recomputation | Reuse parsed notes | Reuse parsed notes and answers |
| --- | ---: | ---: | ---: |
| Notes decoded | 3 | 2 | 2 |
| Note text passed to the decoder, UTF-8 bytes | 259 | 190 | 190 |
| Questions evaluated | 7 | 7 | 5 |
| Current material relation rows inspected | 3 | 3 | 3 |
| Median warm update, microseconds | 1.177 | 1.276 | 2.312 |

All three methods produce the same seven answers and current support in all four captures. Three answers keep their original value and change their support. Price and publication can reuse their values. Accessibility requires evaluation because the room B note directly states what is known about B.

Each method reads and validates the input envelopes. The 69-byte saving measures note text passed to the decoder. The retained Linux timing used the first capture and measured the subsequent in-memory update after envelope verification. It rotated method order over 12 batches of 3,000 updates per method. Full recomputation had the shortest median on these three notes.

The Browser fixture tests what happens when the owner selects the adapted action but omits the correction it requires. The preview refuses that selection. The offline replay tests a different change. Removing the dependency itself while keeping both texts makes the next check require review, with publication still on hold. In a second offline variation, changing the corrected price to paid gives the correction a new source identity. After reconnecting the action, only the price needs a new value. The action keeps its wording and cites the new source.

The case supports refreshing the evidence for unchanged answers. Its three short notes give little work to save. A workload with repeated expensive interpretation and a measurable end-to-end cost would justify revisiting a general incremental evaluator. This report describes the fixture's explicit replacement choice and closed vocabulary.
