#!/usr/bin/env node
/*
 * 07 - follow the points. League standing rows carry totalPoints plus metadata with
 *      pointContributions: one entry per award record, keyed by record id.
 *
 * RUN:   node 07-league-standing-points.cjs   (no key needed)
 * EXPECT: top 3 rows with totals (10320 / 5620 / 5050) and, for the leader, SEVENTEEN
 *         contribution ids - against sixteen played weeks. That mismatch is the thread
 *         to pull. Note: per-record VALUES stay opaque over the API (the `points` array
 *         serializes as empty objects); only the count is exposed. Also try the second
 *         query for a single standing row - same wall.
 * WHY:   if award records are per-event, a player who played 16 weeks should hold 16
 *        records. Seventeen means one event paid him twice.
 */
const https = require("node:https");

function gql(query, variables = {}) {
	return new Promise((resolve, reject) => {
		const body = JSON.stringify({ query, variables });
		const req = https.request(
			{
				hostname: "www.start.gg",
				path: "/api/-/gql",
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"client-version": "20",
					"Content-Length": Buffer.byteLength(body),
				},
			},
			(res) => {
				let b = "";
				res.on("data", (c) => (b += c));
				res.on("end", () => {
					try {
						resolve(JSON.parse(b));
					} catch {
						resolve({ raw: b.slice(0, 400) });
					}
				});
			},
		);
		req.on("error", reject);
		req.write(body);
		req.end();
	});
}

async function main() {
	// all standing rows (paginated), print record counts vs totals for the top of the board
	for (let page = 1; page <= 2; page++) {
		const r = await gql(
			`query($slug:String!,$page:Int!){
      league(slug:$slug){
        standings(query:{perPage:25,page:$page}){
          nodes { placement entrant { name } totalPoints points { __typename } metadata }
        }
      }
    }`,
			{ slug: "league/iron-fist-league-2-1", page },
		);
		const nodes = r.data?.league?.standings?.nodes || [];
		for (const n of nodes) {
			const recs = Array.isArray(n.points) ? n.points.length : -1;
			const contribs = n.metadata?.pointContributions
				? Object.keys(n.metadata.pointContributions).length
				: -1;
			console.log(
				`${String(n.placement).padStart(3)} ${(n.entrant?.name || "?").padEnd(24)} total=${String(n.totalPoints).padStart(6)} records=${recs} contributions=${contribs}`,
			);
		}
	}

	// single standing row: values are opaque here too
	const s = await gql(
		`query($id:ID!){
    standing(id:$id){
      placement
      entrant { name }
      totalPoints
      points
      eventStandingPoints { id quantity isManual sourceType description }
    }
  }`,
		{ id: "92527304" },
	);
	console.log("\n== standing 92527304 (leader) ==");
	console.log(JSON.stringify(s.data ?? s, null, 1).slice(0, 2000));
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
