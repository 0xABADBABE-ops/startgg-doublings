#!/usr/bin/env node
/*
 * 04 - absence proof. The six weeks where the player seems missing: really missing,
 *      or hiding below rank 48? Scan FULL rosters, both pages, all 97-105 entrants.
 *
 * RUN:   node 04-missing-weeks.cjs   (needs STARTGG_API_KEY)
 * EXPECT: scanned = full roster size, "absent" on all six weeks (W3, W4, W5, W8, W11, W20).
 * WHY:   later steps count each player's award records (17 for Stack) against the weeks
 *        they played (16). That arithmetic is only valid if the missing weeks are truly
 *        missing, not a deep placement the first scan missed. This closes that hole.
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

const MISSING = [
	[1605500, "Week 3"],
	[1613408, "Week 4"],
	[1618213, "Week 5"],
	[1632229, "Week 8"],
	[1644457, "Week 11"],
	[1687294, "Week 20"],
];

async function gql(query, variables = {}) {
	const res = await fetch("https://api.start.gg/gql/alpha", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${key}`,
		},
		body: JSON.stringify({ query, variables }),
	});
	const json = await res.json();
	if (json.errors) return { _errors: json.errors.map((e) => e.message) };
	return json.data;
}

async function main() {
	for (const [id, name] of MISSING) {
		let found = null,
			scanned = 0,
			errors = [];
		for (const page of [1, 2]) {
			const d = await gql(
				`query($id:ID!,$page:Int!){
        event(id:$id){ standings(query:{perPage:50,page:$page}){
          nodes { placement entrant { id name } } } } }`,
				{ id: String(id), page },
			);
			if (d._errors) {
				errors = d._errors;
				break;
			}
			const nodes = d?.event?.standings?.nodes || [];
			scanned += nodes.length;
			const hit = nodes.find((n) => /stack/i.test(n.entrant.name || ""));
			if (hit) {
				found = hit;
				break;
			}
			if (nodes.length < 50) break;
			await new Promise((r) => setTimeout(r, 2000));
		}
		console.log(
			`${name} | scanned=${scanned} | ${found ? `placement=${found.placement}` : "absent"}${errors.length ? ` | errors: ${errors.join("; ").slice(0, 100)}` : ""}`,
		);
		await new Promise((r) => setTimeout(r, 2000));
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
