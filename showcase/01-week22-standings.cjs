#!/usr/bin/env node
/*
 * 01 - the starting point: what does week 22 actually look like on record?
 * Pulls the tournament's events and top standings, plus the league schedule.
 *
 * RUN:   node 01-week22-standings.cjs   (needs STARTGG_API_KEY, see ../.env.example)
 * EXPECT: event 1696194 "Tekken 8 Double Elimination Bracket", 97 entrants, COMPLETED,
 *         Stack (entrant 24545017) at placement 1. Then the full 22-event league schedule.
 * WHY:   before claiming any bug you write down what the system says happened.
 *        Placement 1 of 97 is the fact every later step builds on.
 *
 * Gotcha baked in below: the public docs point at /gql/aw/v2 which 400s on everything.
 * The endpoint that actually works is /gql/alpha.
 */
const fs = require("node:fs");
const path = require("node:path");

const key =
	process.env.STARTGG_API_KEY ||
	[path.join(__dirname, "..", ".env"), path.join(__dirname, ".env")]
		.map((p) => {
			try {
				return (fs.readFileSync(p, "utf8").match(/STARTGG_API_KEY=(.+)/) || [])[1];
			} catch {
				return null;
			}
		})
		.find(Boolean)
		?.trim();
if (!key) {
	console.log("no STARTGG_API_KEY (env var or .env)");
	process.exit(1);
}

async function gql(query, variables) {
	const res = await fetch("https://api.start.gg/gql/alpha", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${key}`,
		},
		body: JSON.stringify({ query, variables }),
	});
	const json = await res.json();
	if (json.errors) return { _http: res.status, _errors: json.errors.map((e) => e.message) };
	return json.data;
}

const T = `query($slug:String!){ tournament(slug:$slug){ id name
  events { id name slug numEntrants state
    standings(query:{perPage:12,page:1}){ nodes { placement entrant{ id name } } } } } }`;

const L = `query($slug:String!){ league(slug:$slug){ id name
  events(query:{perPage:40,page:1}){ pageInfo{ total totalPages }
    nodes { id name slug numEntrants state
      tournament { id name slug startAt } } } } }`;

async function main() {
	const t = await gql(T, { slug: "iron-fist-league-2-week-22" });
	console.log("== TOURNAMENT week-22 ==");
	console.log(JSON.stringify(t, null, 1).slice(0, 3000));

	const l = await gql(L, { slug: "league/iron-fist-league-2-1" });
	console.log("\n== LEAGUE SCHEDULE ==");
	for (const ev of (l.league?.events?.nodes || []).sort(
		(a, b) => (a.tournament?.startAt || 0) - (b.tournament?.startAt || 0),
	)) {
		console.log(
			`${ev.tournament?.name} | ${ev.name} | entrants=${ev.numEntrants} | eventId=${ev.id}`,
		);
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
