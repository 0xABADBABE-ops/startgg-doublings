#!/usr/bin/env node
/*
 * 06 - is there a configured points table? Check the league's standing group and the
 *      event-level standing group for pointStructures.
 *
 * RUN:   node 06-points-config.cjs   (no key needed)
 * EXPECT: league standing group 3981934 -> pointStructures: []
 *         event  standing group 4250899 -> pointStructures: [], isDefault: true
 * WHY:   this kills the "custom table" theory in one call. Empty pointStructures means
 *        start.gg's default formula decides every payout. The "up to 1000 pts/week" text
 *        on the league homepage is marketing copy, not configuration - nothing enforces it.
 *        Also relevant for the future: the schema HAS PointMapping/PointMappingGroup, so
 *        custom tables exist as a feature - this league just doesn't have one (and the
 *        admin UI exposes no section to add one; that part needs start.gg support).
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
						resolve({ raw: b.slice(0, 300) });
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
	// league-level standing group
	const cfg = await gql(
		`query($slug:String!){
    league(slug:$slug){
      id name
      standingGroup {
        id name isDefault
        pointStructures { id name numEvents pointMappings { id type field rangeDSL config } }
      }
    }
  }`,
		{ slug: "league/iron-fist-league-2-1" },
	);
	console.log("== LEAGUE standing group ==");
	console.log(JSON.stringify(cfg.data ?? cfg, null, 1).slice(0, 2500));

	// per-container probes
	for (const [type, id, label] of [
		["event", "1696194", "EVENT week22"],
		["tournament", "946786", "TOURNAMENT week22"],
		["league", "896839", "LEAGUE (by id)"],
	]) {
		const r = await gql(
			`query($t:String!,$id:ID!){
      standingGroup(containerType:$t, containerId:$id){
        id name isDefault
        pointStructures { id name numEvents pointMappings { id type field rangeDSL config } }
      }
    }`,
			{ t: type, id },
		);
		console.log(`\n== ${label} ==`);
		console.log(JSON.stringify(r.data ?? r, null, 1).slice(0, 1500));
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
