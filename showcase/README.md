# Showcase - the audit, in eleven scripts

Eleven scripts, one question each, run in order. Every script is standalone (node, zero
dependencies) and read-only. Two kinds of API access are used:

- `api.start.gg/gql/alpha` - the official developer API. Needs a key: put
  `STARTGG_API_KEY=...` in a `.env` file next to the repo root (see `../.env.example`)
  or set it as an environment variable. Scripts 01-04 and 11 need this.
- `www.start.gg/api/-/gql` - the website's own endpoint, with the `client-version: 20`
  header and no authentication. This is what your browser talks to when you open
  start.gg. Read-only introspection and reads. Scripts 05-10 need nothing.

All queries here were also verified against the public developer docs' schema; the
league-points types only exist on the website endpoint, which is why both are used.

## The story

### 01 - week22-standings.cjs - "what does the record say happened?"

`node 01-week22-standings.cjs`

Event 1696194, 97 entrants, COMPLETED. Stack (entrant 24545017) at placement 1. Plus the
22-event league schedule. Establishes the baseline fact; a bug claim without the recorded
state is just a complaint.

### 02 - player-history.cjs - "where did the affected player place all season?"

Stack: 16 weeks played, seven 1sts (W7, W10, W12, W13, W14, W16, W22), two 2nds, two 4ths,
three 5ths, one 7th, one 13th. Absent W3, W4, W5, W8, W11, W20.

Why it matters: his 10320 total decomposes as roughly seven wins' worth of points plus a
week-22 contribution that is too big by half.

### 03 - player-matrix.cjs - "did anyone else get extra?"

Placement matrix for the whole top 10. Interpret with care: name matching is loose because
players change sponsor tags mid-season, so reconstructed sums drift. This step is for
direction, not proof.

### 04 - missing-weeks.cjs - "are those absences real?"

Full-roster scans (both pages, all 97-105 entrants) of the six "missing" weeks: absent,
really absent. This closes the hole in every later count: 17 award records against 16
played weeks is only meaningful if the 16 is exact.

### 05 - internal-schema.cjs - "where do league points even live?"

Introspection of the website endpoint. Two types matter:

- `StandingPoints` - id, quantity, isManual, isVerified, sourceType, description
- `PointMapping` / `PointMappingGroup` - a configured points table (rangeDSL, config)

### 06 - points-config.cjs - "is a custom table configured?"

No. League standing group `3981934`: `pointStructures: []`. Event standing group
`4250899`: `pointStructures: []`, `isDefault: true`. The default formula decides every
payout, and the "up to 1000 pts/week" line on the league homepage is copy, not config.

### 07 - league-standing-points.cjs - "can I see the award values?"

No - and that is the interesting wall. League rows expose `totalPoints`, a `points` array
that serializes as empty objects, and `metadata.pointContributions`: one entry per award
record, keyed by record id. Counts yes, values no. The leader holds **17 contribution ids
against 16 played weeks**.

### 08 - records-vs-weeks.cjs - "who has too many records?"

Top 25 by record count vs weeks played. Stack: +1. Everyone who skipped week 22: clean.
A few others show +1/+2/+3, but those are chronic tag-changers whose earlier scans are
approximate - only Stack's count is backed by a full-roster absence proof (script 04).

### 09 - duplicate-batch.cjs - "which records are the duplicates?"

Award ids are allocated roughly chronologically, so the newest weekly batch is a narrow
band. Week 22's band: `3218363-3218556`. Every sampled week-22 participant holds **two ids
exactly 97 apart** (Stack 3218363/3218460, Rostle 3218364/3218461, Rõnin 3218365/3218462,
...). 97 equals the event's entrant count: awarded once for everyone, then once more.

### 10 - full-season-audit.cjs - "how far does it go?"

the fix request small and safe.
All 568 ranked players, 1648 award records, clustered by id proximity. Result: 22 weekly
batches, weeks 1-21 clean (1 record per participant), and one merged cluster of 194 records
for 97 players - week 22, doubled, in one line. Its live terminal chart pairs records with
players for every batch, making the final 194-to-97 outlier visible immediately. This is the
blast-radius proof that makes the fix request small and safe.

Bonus forensic detail from the cluster mapping: week 20's award batch was created _after_
week 21's (cluster 3215553-3215635 maps to W21, 3216703-3216769 maps to W20). Week 20 was
finalized late that season - so mid-season re-runs of the award job were already a thing
before week 22 got run twice.

### 11 - default-formula-and-fix.cjs - "what should it have paid, and what now?"

Reconstructs the default table from 242 players who have exactly one award record (their
total _is_ one cell of the table). 94 cells, zero conflicts:

| placement | 1    | 2   | 3   | 4   | 5-6 | 7-8 | 9-12 | 13-16 | 17-24 | 25-32 | 33-48 | 49-64 | 65-96 | 97-128 | default |
| --------- | ---- | --- | --- | --- | --- | --- | ---- | ----- | ----- | ----- | ----- | ----- | ----- | ------ | ------- |
| points    | 1000 | 600 | 400 | 250 | 150 | 100 | 80   | 70    | 60    | 50    | 40    | 30    | 20    | 10     | 0       |

Since confirmed as the **exact** table by the league owner. Entrant count changes nothing - a 105-player week and a 47-player week pay 1st the same 1000. Sanity check: for every two-record player whose two weeks are known (73 players),
predicted total vs actual total matched **73/73 exactly**.

Then it computes corrected week-22 standings by subtracting one duplicate award per player
(all 97 identified, name-joined with 0 misses), plus a live distribution chart of the exact
duplicate point values being removed. Corrected top of the board:

| player               | now   | W22 award  | corrected           |
| -------------------- | ----- | ---------- | ------------------- |
| INAGE \| Stack       | 10320 | 1000 (1st) | **9320** - still #1 |
| M.E.N \| Crescent    | 2790  | 20 (65th)  | 2770                |
| Toxic DK \| Hvide300 | 2630  | 50 (25th)  | 2580                |
| PIVO \| Rostle       | 2410  | 600 (2nd)  | 1810                |
| Rõnin                | 1050  | 400 (3rd)  | 650                 |

## Dead ends, so you don't have to repeat them

- Scraping the entrant page HTML for the league card's "+1000 points": the card is
  client-rendered; the SSR payload has nothing.
- Grepping start.gg's JS bundles for the league-points query: the card's query lives in
  lazily-loaded chunks, not in the initial 39 script tags. Schema introspection got there
  faster.

## The fix

Not in this repo, deliberately. Deleting one duplicate batch (`3218460-3218556`, or either
half) and recomputing standings is a start.gg-side operation; the league admin UI has no
points section at all. The support ticket text is in `../AUDIT.md`. Everything here is
read-only and reproducible so whoever picks it up can verify every number before touching
anything.
