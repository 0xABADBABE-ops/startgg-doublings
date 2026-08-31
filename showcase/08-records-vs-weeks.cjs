#!/usr/bin/env node
/*
 * 08 - count award records per player against weeks played, for the whole top 25.
 *
 * RUN:   node 08-records-vs-weeks.cjs   (no key needed)
 * EXPECT: a table. Stack: 17 records. Everyone who skipped week 22: clean.
 *         Some others show +1/+2/+3 - but those are players known to change tags
 *         mid-season, so their extra records can be hidden placements, not duplicates.
 *         Only Stack's count is backed by a full-roster absence proof (script 04).
 * WHY:   this narrows "the league paid someone double" down to a specific player
 *        before the ID-timeline step names the exact records.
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

// weeks-with-placement counts from scripts 02/03/04 (name-match based, so approximate
// for everyone except Stack, whose absent weeks were verified at full roster depth)
const KNOWN_WEEKS = {
	Stack: 16,
	Pieofsteve: 14,
	Nino: 11,
	Keebe: 9,
	Crescent: 16,
	Hvide300: 13,
	Rostle: 6,
	shadoe: 5,
	Hoey: 13,
	Kaneandtrench: 3,
};

async function main() {
	const r = await gql(
		`query($slug:String!){
    league(slug:$slug){
      standings(query:{perPage:25,page:1}){
        nodes {
          placement
          entrant { id name }
          totalPoints
          points { __typename }
          metadata
        }
      }
    }
  }`,
		{ slug: "league/iron-fist-league-2-1" },
	);

	const nodes = r.data?.league?.standings?.nodes || [];
	console.log(`${"player".padEnd(18) + "total".padStart(6)}  records  knownWeeks  delta`);
	for (const n of nodes) {
		const name = (n.entrant?.name || "?").replace(/^[^|]*\|\s*/, "");
		const recCount = Array.isArray(n.points) ? n.points.length : -1;
		const contribCount = n.metadata?.pointContributions
			? Object.keys(n.metadata.pointContributions).length
			: -1;
		const key = Object.keys(KNOWN_WEEKS).find((k) => name.startsWith(k));
		const known = key ? KNOWN_WEEKS[key] : null;
		const delta = known !== null ? contribCount - known : null;
		console.log(
			name.padEnd(18) +
				String(n.totalPoints).padStart(6) +
				"  " +
				String(recCount).padStart(7) +
				"  " +
				String(contribCount).padStart(9) +
				"  " +
				String(known ?? "-").padStart(6) +
				"  " +
				(delta === null ? "?" : delta > 0 ? `+${delta}` : delta),
		);
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
