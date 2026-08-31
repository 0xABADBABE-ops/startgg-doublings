# startgg-doublings

A start.gg league paid its weekly points twice. Here is the proof, the scripts that found
it, and the paperwork to get it fixed.

My league: Iron Fist League 2 (id 896839) - a Tekken 8 online weekly series, 22 events,
April to September 2026, 568 players on the leaderboard. After week 22 (2026-08-30) the
winner gained +2000 points instead of +1000. Not a display bug, and not one player: the
award job ran twice for that event. All 97 participants hold two identical award records.
Weeks 1-21 are clean.

![codegraph-files-files-graph.png](https://github.com/0xABADBABE-ops/startgg-doublings/blob/master/codegraph-files-files-graph.png)

## The short version

- Week 22 (event 1696194, 97 entrants) was awarded twice. Two consecutive record batches,
  ids 3218363-3218459 and 3218460-3218556, 97 records each.
- Every week-22 participant holds two records 97 ids apart. Example: Stack
  3218363/3218460 - that is the +2000.
- Weeks 1-21: one record per participant, clean. Full-season audit, 1648 records, 568 players.
- No custom points table is configured anywhere (`pointStructures` empty at league and
  event level), so start.gg's default formula decided every amount: 1st 1000, 2nd 600,
  3rd 400, ... 97th+ 10. Entrant count changes nothing.
- Corrected leaderboard after removing one duplicate batch: Stack 9320 and still #1.
  Full table in AUDIT.md.

## What is in here

- `AUDIT.md` - the full write-up: evidence chain, reconstructed points table, corrected
  standings, caveats, and the support ticket text.
- `showcase/` - eleven scripts in story order, each answering one question. `showcase/README.md`
  explains what to run, what to expect, why the step exists, and two dead ends I hit first.
- `DISCORD-POST.md` - the short post for the start.gg Discord.

## Running it

Node 18+, zero dependencies. Copy `.env.example` to `.env` and put your start.gg developer
key in it (scripts 01-04 and 11 need it). Scripts 05-10 talk to the website's own endpoint
the same way your browser does - unauthenticated, read-only - and run without any key.

```
cd showcase
node 01-week22-standings.cjs
```

Run them in order. They are numbered in the order the investigation actually went, and
each one's header says what question it answers.

## Why everything is read-only

Two reasons. The practical one: league points are competitive state for 568 players, and
"fix it myself" against a live scoring system is how you turn one bug into two. The other
one: the last time I published a write-up like this, a start.gg dev treated it as
trespassing and said so loudly. So this repo stays strictly on the public side of the
fence - the same unauthenticated endpoints your browser uses, plus my own developer key
reading my own league. Nothing written, nothing deleted, nothing probed behind auth. The
data speaks for itself, and whoever picks this up can re-run every step before touching
production.

## Misc findings while in there

- `start.gg/league/iron-fist-league-5` is an alias that resolves to this same league
  (id 896839). There is no separate IFL5 page.
- Week 20's award batch was created _after_ week 21's - that week got finalized late.
  So mid-season re-runs of the award job were already a thing before week 22 got one.
- The league admin UI has no points configuration section at all (Details, Permissions,
  Publishing, Requests - that's it), and the league-level event-setup page answers
  "Permission Required" even to the league owner. Custom point structures and any
  dedup both go through start.gg staff.
- The official standings export (`/api-proxy/league/896839/standingsExport`, admin
  login required) gives totals only - redacted snapshot at
  `data/standings-export-2026-08-31-redacted.csv` (the full version with player user
  ids is kept out of git; support gets it with the ticket). The per-event duplicate
  records are only visible via the GraphQL reads in `showcase/`.
