# Which sentences survive a statistical revision?

Two publishers provided three real edition pairs. A separate archive entry tests an issue that was never published. Full recalculation and selective recalculation both matched an independently read reference on all 14 sentences. Five sentences needed revision, five could stand and four required a hold. The selective path recomputed eight of eleven calculations and inspected all sixteen distinct requested inputs. It saved three calculations. The small trial supports using the ledger in a reviewed draft. General automatic updating and a net human time saving remain unestablished. [Parent research question](https://github.com/hynk-studio/augnes/issues/1213)

## Publications and judgments

Both paths and both successor readers received the same frozen source extracts. Each source has a dated edition, original URL, SHA-256 of the downloaded bytes and a table locator. The extracts contain all four seasonally adjusted monthly level columns of the selected BLS row, and all five rate columns of Eurostat's EA19, EA20 and EU27 rows in printed order. The 46 numerical cells were checked against the source HTML or the PDF's printed columns. [Source extracts](sources.json)

| Input | Sentence to decide | Finding |
| --- | --- | --- |
| BLS US nonfarm payrolls, July 5 → August 2, 2024 | How much did payrolls grow in June? Did the gain exceed 200,000? Was the change positive? | The regular revision took the gain from 206,000 to 179,000. The threshold sentence changed and the positive direction held. The claim explicitly pinned to July 5 still reads 206,000. |
| BLS US nonfarm payrolls, May 8, 2020 original → May 11 payroll correction | What was the March-to-April change? Did the decline round to 20.5 million jobs? | The loss changed from 20,500,000 to 20,537,000. The rounded sentence held. FRASER preserves the first printing on PDF p. 31. The BLS HTML records the payroll correction and a separate September household-survey reissue. |
| Eurostat unemployment, February 1 → March 2, 2023 | Can the two headline rates for October 2022 be used to calculate a revision? | Both print 6.6%. The new headline includes Croatia in the labour-force denominator. Hold the comparison. Each table also prints *both* fixed memberships. EA19 moves from row 1 to 2 and EA20 from 2 to 1. For fixed EA20, the December rate revision is +0.1 percentage point. |
| Eurostat, same releases | Which December sentences still apply? | Fixed EA19 goes from 6.6% to 6.7%. Fixed EU27 stays at 6.1% and its current citation moves one column. Within fixed EA19, November and December remain level in both editions even though both underlying rates change. |
| Rolling table windows and a missing issue | What number can be attributed to this exact table or issue? | August BLS B-1 omits April 2024. The March Eurostat totals table omits September 2022. Both results retain the queried edition, row and period. Separately, the BLS archive explicitly records nonpublication of the October 2025 issue. Its numeric claim stays on hold. |

The BLS control asks what the October issue itself published. The archive's December 4, 2026 modification date makes it a retrospective check. It is evaluated separately from the earlier edition pairs. A later release could still report a figure for that reference month. [BLS archive](https://www.bls.gov/bls/news-release/empsit.htm)

## From a changed cell to a sentence

Both methods resolve table cells by publisher, series, population, unit, adjustment, measure definition and period. Each citation separately retains its edition, row and period column. A fixed historical question resolves to its original edition on both reads. Full recalculation evaluates every calculation afresh on the later snapshot. Selective recalculation checks each distinct input, records the removal and addition of observed values, and recomputes the calculations that use changed inputs. Both evaluate every sentence and refresh its current source location. The archive control retains its explicit nonpublication reason.

Three controls illustrate the rejection criterion. Carrying every previous answer misses five revisions and three new holds. Comparing headline numbers without checking the population reports a spurious 0.0 percentage-point revision. Calling a cell that leaves a table window a withdrawal produces two unsupported withdrawals. A false carry excludes that rule from automatic-update consideration. All three controls fail their respective checks.

DBSP §4 supplies the signed update representation and §8 describes the implementation. Connecting an input change to a sentence and checking population comparability are work this example supplies. Nominal Adapton motivates stable names and checking consistency against a fresh evaluation. Its proof applies to its own calculus. Amsterdamer, Deutch and Tannen show in §3 and Table 3 that a difference axiom fails for some provenance semirings. Recording which edition and query failed to return a value is the editorial rule tested here. [DBSP](https://docs.feldera.com/vldb23.pdf) · [Incremental Computation with Names](https://arxiv.org/abs/1503.07792) · [On the Limitations of Provenance for Queries With Difference](https://www.usenix.org/legacy/event/tapp11/tech/final_files/Amsterdamer.pdf)

## What the comparison cost

| Observed phase | Full recalculation | Change tracking |
| --- | ---: | ---: |
| Five public files staged in parallel and matched by digest, timed replay | 7.194 s | Same shared input |
| Source acquisition, extraction and verification after staging, including the May 2020 pair | 269.7 s | Same shared input |
| Initial calculations and any dependency map, median | 35.8 µs | 41.5 µs |
| Updating current calculations, judgments and locations, median | 42.3 µs | 50.0 µs |
| One replay including JSON decoding, the two preceding phases and preparation of the successor packet, median | 127.0 µs | 179.1 µs |
| Fresh AI successor reading all 14 questions, checking two questions against the original releases and saving decisions | 64.139 s | 60.296 s |
| Sum of measured source preparation, one complete replay and successor check | **341.0 s** | **337.2 s** |
| Reference-matched successor answers and actions | 14/14 | 14/14 |

The sum counts the shared input preparation once per alternative. The source preparer started with five staged files, so the staging cost is a separately timed replay. The two successors each received the prior answers, the same seven source records and equal access to the originals. One additionally received a list of changed and reusable inputs, with old and new source values. Both checked BLS May and June in the two 2024 tables and the Eurostat headline membership in the original releases. They worked in separate fresh AI sessions, one per method. Their 3.8-second difference is a single observation confounded with reader variation. The controlled comparison measures preparation and rechecking for this packet. Literature search, study design, software authoring and human maintenance time have no arm-specific measurement. [Individual successor decisions](reader-decisions.tsv)

The Python timings come from 1,000 paired replays on Linux with Python 3.12.16, alternating which arm ran first. Each replay decoded identical in-memory JSON. The shared source preparation was measured separately. A third AI reader labeled the raw publications without access to the implementation or the prepared inputs. It spent 34.9 seconds on the main cases and 18.3 seconds on the formal correction, before transcription. The implementer had access to the source labels while finishing the program. The cases were chosen for known contrasts and depend on a reviewer encoding the published definition and membership correctly. [Independent reference](reference.csv)

## Replay

From the repository root, Python 3.10 or newer can run the offline comparison with its standard library.

```sh
python3 -B examples/conditional-evidence-review/release-editions/trial.py
python3 -B examples/conditional-evidence-review/release-editions/trial.py --trace
python3 -B examples/conditional-evidence-review/release-editions/trial.py --timing 1000
```

The default comparison verifies both methods against the reference and prints the three failure controls. The trace joins before-and-after occurrences to calculations and sentence IDs. Use `--packet full` or `--packet selective` to reproduce the successor material. To check the transcription, download a source using its recorded URL and compare its digest. HTML table `ces_table1` or the original BLS PDF p. 31 contains the payroll levels. Eurostat PDF p. 3 defines the geography and denominator, and p. 4 contains the rates. A changed archive page can be inspected through its dated table and exact cell coordinates.
