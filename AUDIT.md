# AUDIT - Iron Fist League 2, Week 22 double award

Date of audit: 2026-08-31. League: Iron Fist League 2 (id 896839), 22 weekly events,
Apr 5 - Sep 21 2026, 568 ranked entrants. All data read via start.gg APIs (public
developer API + the website's unauthenticated read endpoint). Nothing was written,
modified or deleted anywhere. Repro scripts: `showcase/`, run in order.

## Question

After week 22 (2026-08-30) the leaderboard's top player gained +2000 points where a 1st
place should pay +1000. Was it a display bug, one bad record, or something broader?

## Answer

The week-22 league-points job ran twice. Every one of the 97 participants holds two
identical award records. Weeks 1-21 are clean. Removing one duplicate batch fixes the
entire season in one operation.

## Evidence chain

1. **The result is real.** Event 1696194 "Tekken 8 Double Elimination Bracket", 97
   entrants, state COMPLETED. Entrant 24545017 "INGAGE | Stack" at placement 1, seven
   sets won, none lost, no DQs.
2. **The profile card shows one award, the total holds two.** The entrant card renders
   "+1000 points" (a single record), while the league total 10320 contains week 22 twice.
   The doubling is only visible in the total - which is why it was noticed late.
3. **Record counts vs weeks played.** Stack: 17 award records, 16 played weeks. The six
   "missing" weeks were verified absent at full roster depth (all 97-105 entrants, both
   pages), so 16 is exact.
4. **The duplicate batch, named.** Award ids are allocated roughly chronologically.
   Week 22 produced two consecutive batches: 3218363-3218459 (97 records = 97 entrants)
   and 3218460-3218556 (another 97). Every sampled week-22 participant holds exactly two
   ids 97 apart; players absent from week 22 hold none. Week 21's batch
   (3216703-3216769) shows no duplication.
5. **Full-season sweep.** Clustering all 1648 award records of all 568 ranked players by
   id proximity yields 22 weekly batches; 21 are clean (size == distinct players), the
   week-22 cluster holds 194 records for 97 players. Blast radius: exactly one event.

## The points table (reconstructed, then confirmed)

No `pointStructures` are configured on the league (standing group 3981934) or on any
event (e.g. 4250899, `isDefault: true`) - so start.gg's default formula decides every
payout. Reconstructed from 242 players holding exactly one award record (their total is
by definition one table cell): 94 cells observed, zero conflicts, and a forward check on
73 two-record players reproduced every total exactly (73/73).

| placement | 1 | 2 | 3 | 4 | 5-6 | 7-8 | 9-12 | 13-16 | 17-24 | 25-32 | 33-48 | 49-64 | 65-96 | 97-128 | default |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| points | 1000 | 600 | 400 | 250 | 150 | 100 | 80 | 70 | 60 | 50 | 40 | 30 | 20 | 10 | 0 |

The league owner has since confirmed this as the **exact** table (including the 97-128
tier and a default of 0 for deeper/no-score placements). The reconstruction had matched
it cell for cell; only the 97+ upper bound and the default row were outside the observed
data. Entrant count is irrelevant: 1st pays 1000 in a 47-player week and in a 105-player
week. The "up to 1000 pts/week" line on the league homepage is copy, not configuration.

Consequence for the dispute: any 1st place pays flat 1000, and had week 22 run once,
Stack's season total would read 9320.

## Admin-side access (checked 2026-08-31)

- `https://www.start.gg/api-proxy/league/896839/standingsExport` - the official standings
  export. Requires a logged-in admin session (unauthenticated returns 403 "Login is
  required"). The export contains the current leaderboard - rank, league entrant id,
  name, total points, user discriminator, unverified points (0 everywhere) - but **no
  per-event breakdown**, so the duplicate records remain GraphQL-side evidence. Totals
  in the export match this audit exactly (10320 / 5620 / 5050 / ...). Two copies live in
  `data/`: the full one (with user discriminators - support's eyes only, excluded from
  git) and `standings-export-2026-08-31-redacted.csv` for the public repo. Attach the
  full one to the ticket as the to-be-fixed state snapshot.
- `https://www.start.gg/admin/league/iron-fist-league-2-1/event-setup` - exists but
  renders **"Permission Required - Please contact an administrator"** even for the
  league owner. So league-level event linking and (presumably) point-structure
  configuration sit behind permissions the TO does not hold. This closes the "did you
  look in the admin panel?" question: there is nothing the owner can click to fix this;
  start.gg staff action is required both for the dedup and, if wanted, for enabling a
  custom points table.

## Corrected week-22 standings

Every one of the 97 doubled players was name-joined to their week-22 placement (0
misses); the correction subtracts one duplicate award. Since the table does not depend
on entrant count, the values are exact despite using other weeks' cells.

| player | current total | week-22 award | corrected |
|---|---|---|---|
| INAGE \| Stack | 10320 | 1000 (1st) | **9320** |
| M.E.N \| Crescent | 2790 | 20 (65th) | 2770 |
| Toxic DK \| Hvide300 | 2630 | 50 (25th) | 2580 |
| Gaer Gaeaf | 1390 | 60 (17th) | 1330 |
| Blue Fazer | 1370 | 60 (17th) | 1310 |
| Maouned | 1350 | 40 (33rd) | 1310 |
| adelante | 1350 | 70 (13th) | 1280 |
| AOE \| Kestaro | 1350 | 100 (7th) | 1250 |
| CorpseNightDemon | 1140 | 20 (65th) | 1120 |
| Siphonia | 1110 | 20 (65th) | 1090 |
| PBRD \| Ropesu | 790 | 40 (33rd) | 750 |
| LaviMyskiaVT | 720 | 30 (49th) | 690 |
| Tiger Mask | 720 | 40 (33rd) | 680 |
| KNT \| AliiDC | 750 | 80 (9th) | 670 |
| Rõnin | 1050 | 400 (3rd) | 650 |
| Bikergab | 670 | 50 (25th) | 620 |
| MEZZO \| Sentenza | 560 | 40 (33rd) | 520 |

Remaining 80 doubled players follow the same rule (full list reproducible with
`showcase/11-default-formula-and-fix.cjs`). Stack remains #1 after correction
(9320 vs 5620 for Pieofsteve, who did not play week 22 and is unaffected).

## Caveats

- Per-record *values* are not exposed by any API (the `points` array serializes as empty
  objects and `eventStandingPoints` returns null on league containers). Values here come
  from the reconstructed table, which is exact per the 73/73 check.
- Name-based joins are vulnerable to tag changes; they were only used where a name
  matched exactly one event (single-record players) or for the week-22 join, which
  matched all 97 players with zero ambiguity.
- Cluster-to-week mapping used majority votes from single-event players. It reproduced
  weeks 1-19 in order, then mapped cluster 3215553-3215635 to W21 and 3216703-3216769 to
  W20 - i.e. week 20 was finalized after week 21. That out-of-order run is a plausible
  precedent for how week 22 ended up running twice; confirming the exact trigger needs
  start.gg's side.

## Requested fix (support ticket text)

> Subject: Duplicate league points - Iron Fist League 2, Week 22 only (all 97 participants)
>
> Week 22 (tournament 946786, event 1696194, 97 entrants, completed 2026-08-30) had its
> league points awarded twice. All other weeks (1-21) audited clean. Every week-22
> participant holds two StandingPoints records from two consecutive allocation batches:
> ids 3218363-3218459 and 3218460-3218556 (97 + 97). Example: "INGAGE | Stack" (user
> a4f424cb, league standing row 92527304) holds duplicates 3218363 and 3218460 for the
> same event and gained +2000 instead of +1000.
> Please delete one duplicate batch (e.g. 3218460-3218556) and recompute league standings
> totals. League: Iron Fist League 2, id 896839, standing group 3981934.
>
> Attached: official standings export (current, pre-fix state) and a repo with repro
> scripts - every number above can be re-derived read-only in a few minutes.

## Appendix - endpoints used

- `https://api.start.gg/gql/alpha` with `Authorization: Bearer <developer key>`. Note the
  documented `.../gql/aw/v2` returns HTTP 400 for everything we tried.
- `https://www.start.gg/api/-/gql` with header `client-version: 20`, unauthenticated -
  the website's own endpoint. Supports introspection; exposes `standing(id)`,
  `standingGroup(containerType, containerId)`, `league(slug) { standingGroup {
  pointStructures } }` and `Standing.metadata.pointContributions`. Read-only throughout.
