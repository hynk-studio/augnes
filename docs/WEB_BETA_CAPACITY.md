# Capacity planning for the public Web beta

Keep the initial ceiling of ten requester memberships. Confirm the actual
Cloudflare plan, remaining account allowances, physical database size and
recovery capacity before selecting a [policy](../apps/web_planning/drizzle/0022_beta_lifecycle.sql).
Changing an Augnes profile only changes admission inside the application.
It cannot enlarge the database. New enrollment can remain paused while the
operator measures existing use.

## What consumes space

The member meter includes archived and active content. Each saved revision
costs its full UTF-8 envelope. A file body costs its stored size once per
work and digest, including the encoded bytes of large file parts. A later
reference adds only the new envelope. The same file in another work has a
separate stored body. Four 6 MiB exchange files therefore occupy 32 MiB of
base64 parts, plus their envelopes. Disclosure records also consume space.
The 1 MiB allowance for qualifying completion writes sits **inside** each
default profile. It cannot cover an arbitrary multi-file return. Keep the
[per-work limits](../apps/web_planning/README.md#ask-for-work-on-files-and-collect-the-return)
in mind when requesting a large return. At five active projects and 64
additional works, a member can have 69 active works. A 1 MiB ordinary file
history on each would exceed the entire Free content allowance. Check
remaining space before inviting someone to contribute.

Track D1 size independently. Tables, indexes, retained grant records,
creation history, tombstones, policy data and unrelated workspaces all need
space. Empty tables and partially filled pages also cost space. Erasure
can release logical bytes while allocated pages remain in the database.
Archiving returns active slots and keeps the content. Neither operation
promises an immediate drop in the physical size reported by the host.

## Reproduce the measurement

Use isolated checkouts with the root and `apps/web_planning` dependencies
installed from their lockfiles. Set `CANDIDATE` and `CONTROL` to their
absolute roots. The control is the parent release at
[`bdf6328b`](https://github.com/hynk-studio/augnes/commit/bdf6328b13c94ec369ffbe5e51ee13b189b86e90).
The measured candidate is [`b5a11c64`](https://github.com/hynk-studio/augnes/commit/b5a11c64be934c50077e1a61791127ff48850299).
Use that tree to reproduce the measured routes. Later presentation changes
are outside this timing sample. Run from a separate output directory. These commands invoke local Wrangler
migrations and dispose of each fixture.

```sh
(cd "$CONTROL" && node "$CANDIDATE/scripts/measure-web-planning-lifecycle.mjs") > control.json
(cd "$CANDIDATE" && node scripts/measure-web-planning-lifecycle.mjs) > candidate.json
```

The [measurement script](../scripts/measure-web-planning-lifecycle.mjs)
loads the recipient Worker from the current directory. A local identity
provider signs synthetic users in. A request-scoped test adapter counts
D1 binding calls and SQL statements, using `all()` to recover the first row
and metadata for `first()`. It collects [D1 result metadata](https://developers.cloudflare.com/d1/worker-api/return-object/)
and counts response body bytes. The JSON includes source fingerprints,
sample sizes, means, medians, minima and maxima.

Each scenario starts with a fresh local D1. Every project has its own
initial work. All additional active works sit in one project, each with
a 4 KiB attachment unless specified. The control uses its assigned second
project and supports only the small case. The two larger member profiles
are synthetic overrides. All ten members of the concurrent case share one
database and start each operation together. The script reads every page
once per member, then runs five rounds. Each round edits the same additional
work. It checks both the latest activity and the designated continuation,
archives and reactivates the work, then does the same with the project.
The control has no archive operations.

The observations cover local workerd and Miniflare with Node 24.22.1 and
Wrangler 4.126.0 on macOS arm64. Wall time includes loopback dispatch,
instrumentation and response reading. Hosted network latency, billed CPU,
real authentication delivery and production concurrency remain unmeasured.
Request keys, ordering and machine load can change individual readings.
These short repeated observations support sizing and regression diagnosis.

## Local results

### Matched control

The two-project case starts with 15 works and 93,515 content bytes on both
versions. Each cell shows a median. Calls count D1 binding requests. SQL
counts statements. Reads and writes count rows. Creating or editing a work
includes both the ticket and the save. The full listing includes the project
list and every work page, four HTTP requests in this case. The archive and
reactivation rows each cover the mutation only. The JSON reports refresh
costs separately. Dashes identify actions unavailable on the control.

| Operation | Old calls / SQL | Old reads / writes | Old ms | New calls / SQL | New reads / writes | New ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Account | 13 / 13 | 713 / 0 | 6.0 | 14 / 14 | 633 / 0 | 7.7 |
| Project list | 8 / 8 | 367 / 0 | 4.4 | 8 / 8 | 576 / 0 | 5.0 |
| Owned and latest | 9 / 9 | 603 / 0 | 5.1 | 10 / 10 | 590 / 0 | 6.0 |
| First work page | 16 / 16 | 467 / 0 | 8.1 | 18 / 18 | 888 / 0 | 8.8 |
| Full listing | 41 / 41 | 1,478 / 0 | 25.4 | 47 / 47 | 2,754 / 0 | 31.8 |
| Create project | 10 / 13 | 442 / 9 | 12.1 | 10 / 13 | 887.5 / 15 | 13.6 |
| Create work | 14 / 15 | 631 / 6 | 11.3 | 14 / 15 | 1,762 / 12 | 12.6 |
| Edit work | 15 / 15 | 598 / 3 | 13.0 | 15 / 15 | 1,231 / 6 | 13.3 |
| Archive work | — | — | — | 6 / 6 | 427 / 2 | 4.5 |
| Reactivate work | — | — | — | 6 / 6 | 439 / 2 | 4.3 |
| Archive project | — | — | — | 6 / 6 | 428 / 1 | 4.3 |
| Reactivate project | — | — | — | 6 / 6 | 443 / 1 | 5.4 |

The summary SQL that includes recent activity read 176 rows on the
control and 26 on the new version. It covers continuation details as well
as the most recent work. The script checks both references after every
edit. Reading usage, validating inventory and recording lifecycle state add
work, especially on writes. Combining repeated catalog checks reduces
that cost. In the ten-member workload the account read 904 rows and an
edit read 1,397 rows. Before combining the checks, the same workload at
[`6ccd2695`](https://github.com/hynk-studio/augnes/commit/6ccd2695476fa41e34709a29e627d1b1bd848ce2)
read 1,136 and 1,968 respectively. Those observations include all changes
between the two snapshots. The new project list returned 1,355 bytes
compared with 537 on the control. Both versions added 2,388 bytes per edit
while reusing the original attachment.

### Growth and concurrent use

The first column shows active projects / additional active works. Variants
use 5 / 64. The archive case adds two archived projects with 65 works each.
The erasure case creates and erases 192 works before adding the 64 live ones.
The grant case issues 64 grants on another project of the same member,
revokes the first 48 and leaves 16 active.

Sizes include all members immediately after setup. The factor divides
database growth since empty by content bytes. The empty database used
274,432 bytes on the control and 372,736 here. The last five columns show
**median rows read per member**. Page is the first work page in the busy
project. The last column includes the project list and every work page,
even archives.

| Portfolio | Content bytes | Database bytes | Factor | Account | Projects | Page | Edit | All pages |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 / 13 | 93,515 | 495,616 | 1.31 | 633 | 576 | 888 | 1,231 | 2,754 |
| 5 / 64 | 435,590 | 1,028,096 | 1.50 | 891 | 816 | 1,120 | 1,390 | 11,733 |
| 10 members at 5 / 64 | 4,355,900 | 7,073,792 | 1.54 | 904 | 829 | 1,124 | 1,397 | 11,883 |
| 5 / 64 and archives | 1,265,786 | 2,310,144 | 1.53 | 1,213 | 1,126 | 1,406 | 1,684 | 34,679 |
| 10 / 128 | 871,218 | 1,703,936 | 1.53 | 1,259 | 1,154 | 1,415 | 1,615 | 29,659 |
| 20 / 256 | 1,742,544 | 3,055,616 | 1.54 | 1,993 | 1,828 | 2,019 | 2,061 | 87,138 |
| Notes only | 164,294 | 708,608 | 2.04 | 891 | 816 | 1,092 | 1,384 | 11,606 |
| 192 erased | 435,590 | 1,126,400 | 1.73 | 1,275 | 1,200 | 1,542 | 1,774 | 16,474 |
| 256 KiB files | 16,950,790 | 17,547,264 | 1.01 | 891 | 816 | 1,120 | 1,390 | 11,733 |
| 6 MiB exchanges | 34,012,022 | 34,721,792 | 1.01 | 897 | 816 | 1,110 | 1,390 | 11,757 |
| 64 grants | 479,999 | 1,163,264 | 1.65 | 1,035 | 958 | 1,243 | 1,518 | 13,373 |

- The 5 / 64 case took 12 requests, 165 D1 calls and 75.5 ms to list every work.
  With ten concurrent members the median time rose to 646.0 ms. Median account
  and edit times rose from 7.1 and 11.7 ms to 55.5 and 83.8 ms respectively.
  Setup for all ten used 1,330 project and work API requests, 1,286,822
  reads and 8,400 writes, excluding login and enrollment.
- At 20 / 256 the full listing took 46 requests, 644 calls and 354.6 ms. The response
  bodies totaled 180,307 bytes. Archiving and reactivating the busy project
  read 1,078 and 1,408 rows respectively and wrote one row each. The account
  took 14 calls, including a 260-row summary query. Prefer the account or a
  selected page over repeated full listings. Each page recomputes usage from
  compact metadata, so cost grows with both page count and history.
- Erasure kept the same live content as the ordinary case. Markers and other
  retained state left a 98,304-byte difference in database size. Setup,
  including erasures, read 670,528 rows and wrote 5,064. The 64 grants left
  34,816 disclosure bytes including revoked records.
- Each 6 MiB exchange took a median 201.1 ms and 75 written rows. This
  fixture uses the paid profile. Stored parts totaled 33,554,432 bytes.
  Editing a separate ordinary work left all parts and bodies unchanged.
  The script reconciles the member totals to the source tables at setup
  and after the rounds.

## Cloudflare allowances and planning assumptions

Checked on 2026-12-17 KST against the official [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/),
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
The estimates use decimal MB and GB for provider limits, binary MiB for
Augnes, a 30-day month, one account and no unrelated traffic.

| Resource | Workers Free | Workers Paid, Standard |
| --- | --- | --- |
| Worker requests | 100,000/day | 10 million/month, then $0.30/million |
| Worker CPU | 10 ms/request | 30 million ms/month, then $0.02/million ms |
| D1 rows read | 5 million/day | 25 billion/month, then $0.001/million |
| D1 rows written | 100,000/day | 50 million/month, then $1/million |
| D1 storage | 500 MB/database, 5 GB/account | 10 GB/database, 5 GB included per account, then $0.75/GB-month |
| D1 calls per Worker invocation | 50 | 1,000 |
| Time Travel on supported databases | 7 days | 30 days |

The paid account starts at $5/month. Add only the overage for each meter.
At 10 million additional requests, each requiring 5 ms of CPU beyond the
included allowances, the additional Workers charge would be $4. D1 scans
count rows inspected, even if the response is small. Indexed writes add
rows. One D1 batch counts as a single call and can contain several SQL
statements. The application also budgets statements separately. A single
database serializes queries. Watch queueing, latency and errors as well as
the bill.

## Membership scenarios

At full use, sum the content ceilings of all members, including exceptions.
The following stress cases allow 50% extra for all other physical storage.
This is a sensitivity assumption. Many tiny records, accumulating indexes or
other workspaces can require more. The dollar column models paid hosting
with the 128 MiB policy, storage held throughout the month and all other
meters within the included allowances.

| Members | 24 MiB each, GB | With 50% extra, GB | 128 MiB each, GB | With 50% extra, GB | Paid USD/month | Single database decision |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 10 | 0.252 | 0.377 | 1.342 | 2.013 | 5.00 | Check actual headroom on Free. Paid leaves substantial space in this case. |
| 25 | 0.629 | 0.944 | 3.355 | 5.033 | 5.02 | Free cannot hold the content alone. Validate Paid before expanding. |
| 50 | 1.258 | 1.887 | 6.711 | 10.066 | 8.80 | Paid exceeds one database with this overhead. Reduce allocations or partition first. |
| 100 | 2.517 | 3.775 | 13.422 | 20.133 | 16.35 | Even the paid content alone requires a different allocation or storage layout. |

Prices for oversized cases assume feasible partitioning and show the
storage arithmetic only. An operator would still need a routing, identity,
atomicity, backup and restore design. At 10 × 24 MiB, doubling the content
for overhead already gives 503 MB. For a paid database at 50 × 128 MiB,
the margin for all other storage is about 49% of the content before any
safety margin. A 512 MiB exception alone exceeds a Free database.

The original [beta budget](https://github.com/hynk-studio/augnes/issues/1814)
assumed a Free start and KRW 50,000 per month as a planning ceiling.
Reusing the [hosting study](https://github.com/hynk-studio/augnes/issues/1710)
assumption of KRW 1,500 per USD with a 10% tax and currency allowance
puts the four paid estimates at about KRW 8,250, 8,290, 14,520 and 26,980.
This excludes email, monitoring and other services. The study's earlier
20-row-per-request illustration is too low for this portfolio mix. Model
the observed operation counts separately from the price assumptions.

### Traffic and retention sensitivity

For a planning day per member, use ten account overviews, ten project lists,
20 visits to the first work page, ten edits, two work archives, one
reactivation and one new work. Multiply the mean rows per operation in the
concurrent case by those counts. Include the ticket for each edit or new
work. This gives 65 API requests, about 57,260 rows read and 78 rows
written. The last column adds 24 full listings per member. Only the ten-member
workload was exercised concurrently. Larger numbers assume the same
per-member cost and traffic mix. Historical growth and contention can
increase both cost and latency.

| Members | Requests/day | Rows read/day | Rows written/day | Rows read/day with hourly listing |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 650 | 572,601 | 780 | 3,420,921 |
| 25 | 1,625 | 1,431,502 | 1,950 | 8,552,302 |
| 50 | 3,250 | 2,863,005 | 3,900 | 17,104,605 |
| 100 | 6,500 | 5,726,009 | 7,800 | 34,209,209 |

At 100 members this mix without hourly listings would use 195,000 requests,
about 172 million reads and 234,000 writes per 30 days. Assuming 5 ms of
Worker CPU per request gives 975,000 CPU ms. These volumes fit the included
paid meters. The CPU assumption needs hosted measurement, especially for
large files. Local elapsed time cannot establish compliance with the Free
CPU limit. At ten members, even one day matching the erasure setup for
everyone projects 6.71 million reads. The 24-hour creation limits reduce
churn but cannot guarantee uninterrupted service on Free.

For a retention example, allow 7 KiB for a new small work and 2,388 bytes
per additional revision. One new work plus ten edits daily adds about
0.89 MiB per 30 days. Attaching a fresh 256 KiB file to each new work
brings growth to about 8.3 MiB per month. Shared returns,
disclosures and larger envelopes can raise this further. With a 1 MiB
completion reserve, the two defaults leave 23 MiB and 127 MiB for ordinary
growth from empty. The paid candidate gives more time to preserve evidence
at ten members. Free needs close observation even at that size. Review
actual growth before promising retention or larger invitations.

## Before changing admission

- Check the account's actual bill and separate Workers, D1, authentication,
  email, monitoring, domain, backup and support costs. Prices above cover
  Workers and D1 only. Recheck prices, currency and applicable taxes.
- Measure peak daily reads and writes, per-request CPU, response errors,
  database growth, residual capacity after migrations and outstanding
  returns. Include both Workers, public reads, participants, automated
  clients and maintenance. Count one member across all supported clients.
- Use [D1 metrics](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics)
  to estimate days to the physical limit from recent peak growth. Leave
  time for intervention and room for outstanding writes. Pause new intake
  early when the forecast no longer covers that window. A daily Free
  limit can interrupt **reads as well as writes** until 00:00 UTC.
- Rehearse an isolated restore with the current ledger and large files.
  [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
  has a finite window. A SQL import file can be at most 5 GB and an
  individual statement at most 100,000 bytes. A single exported BLOB
  literal or base64 part can exceed that statement limit. Use
  [bound values](https://developers.cloudflare.com/d1/best-practices/import-export-data/#resolve-statement-too-long-error)
  and verify retained bytes, ownership, decisions and usage before serving
  a restored copy.
