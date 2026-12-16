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
Run from a separate output directory. These commands invoke local Wrangler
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
| Account | 13 / 13 | 713 / 0 | 6.7 | 14 / 14 | 617 / 0 | 7.7 |
| Project list | 8 / 8 | 367 / 0 | 5.0 | 8 / 8 | 560 / 0 | 4.5 |
| Owned and latest | 9 / 9 | 603 / 0 | 5.5 | 10 / 10 | 574 / 0 | 5.6 |
| First work page | 16 / 16 | 473 / 0 | 8.9 | 18 / 18 | 720 / 0 | 9.5 |
| Full listing | 41 / 41 | 1,478 / 0 | 25.4 | 47 / 47 | 2,471 / 0 | 26.0 |
| Create project | 10 / 13 | 441.5 / 9 | 13.0 | 10 / 13 | 865.5 / 15 | 12.9 |
| Create work | 14 / 15 | 631 / 6 | 10.8 | 14 / 15 | 1,712 / 12 | 11.8 |
| Edit work | 15 / 15 | 604 / 3 | 13.0 | 15 / 15 | 1,187 / 6 | 12.6 |
| Archive work | — | — | — | 6 / 6 | 407 / 2 | 4.4 |
| Reactivate work | — | — | — | 6 / 6 | 419 / 2 | 3.7 |
| Archive project | — | — | — | 6 / 6 | 415 / 1 | 4.8 |
| Reactivate project | — | — | — | 6 / 6 | 430 / 1 | 4.5 |

The summary SQL that includes recent activity read 176 rows on the
control and 24 on the new version. It covers continuation details as well
as the most recent work. The script checks both references after every
edit. Reading usage, validating inventory and recording lifecycle state add
work, especially on writes. The new project list returned 1,355 bytes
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
| 2 / 13 | 93,515 | 495,616 | 1.31 | 617 | 560 | 720 | 1,187 | 2,471 |
| 5 / 64 | 435,590 | 1,028,096 | 1.50 | 869 | 794 | 938 | 1,343 | 10,426 |
| 10 members at 5 / 64 | 4,355,900 | 7,077,888 | 1.54 | 882 | 807 | 950 | 1,350 | 10,576 |
| 5 / 64 and archives | 1,265,786 | 2,301,952 | 1.52 | 1,187 | 1,100 | 1,228 | 1,633 | 31,032 |
| 10 / 128 | 871,218 | 1,712,128 | 1.54 | 1,227 | 1,122 | 1,234 | 1,558 | 26,923 |
| 20 / 256 | 1,742,544 | 3,059,712 | 1.54 | 1,941 | 1,776 | 1,830 | 1,984 | 81,237 |
| Notes only | 164,294 | 708,608 | 2.04 | 869 | 794 | 918 | 1,337 | 10,299 |
| 192 erased | 435,590 | 1,126,400 | 1.73 | 1,253 | 1,178 | 1,375 | 1,727 | 15,260 |
| 256 KiB files | 16,950,790 | 17,547,264 | 1.01 | 869 | 794 | 938 | 1,343 | 10,426 |
| 6 MiB exchanges | 34,012,022 | 34,721,792 | 1.01 | 875 | 794 | 938 | 1,343 | 10,450 |
| 64 grants | 479,999 | 1,163,264 | 1.65 | 1,012 | 936 | 1,080 | 1,471 | 12,136 |

- The 5 / 64 case took 12 requests, 165 D1 calls and 74.8 ms to list every work.
  With ten concurrent members the median time rose to 537.8 ms. Median account
  and edit times rose from 6.2 and 11.3 ms to 43.4 and 69.2 ms respectively.
  Setup for all ten used 1,330 project and work API requests, 1,254,895
  reads and 8,400 writes, excluding login and enrollment.
- At 20 / 256 the full listing took 46 requests, 644 calls and 302.8 ms. The response
  bodies totaled 177,517 bytes. Archiving and reactivating the busy project
  read 1,046 and 1,376 rows respectively and wrote one row each. The account
  took 14 calls, including a 240-row summary query. Prefer the account or a
  selected page over repeated full listings. Each page recomputes usage from
  compact metadata, so cost grows with both page count and history.
- Erasure kept the same live content as the ordinary case. Markers and other
  retained state left a 98,304-byte difference in database size. Setup,
  including erasures, read 655,122 rows and wrote 5,064. The 64 grants left
  34,816 disclosure bytes including revoked records.
- Each 6 MiB exchange took a median 136.4 ms and 75 written rows. This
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

### Traffic and retention sensitivity

For a planning day per member, use ten account overviews, ten project lists,
20 visits to the first work page, ten edits, two work archives, one
reactivation and one new work. Multiply the mean rows per operation in the
concurrent case by those counts. Include the ticket for each edit or new
work. This gives 65 API requests, about 52,732 rows read and 78 rows
written. The last column adds 24 full listings per member. Only the ten-member
workload was exercised concurrently. Larger numbers assume the same
per-member cost and traffic mix. Historical growth and contention can
increase both cost and latency.

| Members | Requests/day | Rows read/day | Rows written/day | Rows read/day with hourly listing |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 650 | 527,321 | 780 | 3,061,673 |
| 25 | 1,625 | 1,318,302 | 1,950 | 7,654,182 |
| 50 | 3,250 | 2,636,604 | 3,900 | 15,308,364 |
| 100 | 6,500 | 5,273,209 | 7,800 | 30,616,729 |

At 100 members this mix without hourly listings would use 195,000 requests,
about 158 million reads and 234,000 writes per 30 days. Assuming 5 ms of
Worker CPU per request gives 975,000 CPU ms. These volumes fit the included
paid meters. The CPU assumption needs hosted measurement, especially for
large files. Local elapsed time cannot establish compliance with the Free
CPU limit. At ten members, even one day matching the erasure setup for
everyone projects 6.55 million reads. The 24-hour creation limits reduce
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
