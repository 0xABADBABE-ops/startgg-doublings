#!/usr/bin/env node
/*
 * 09 - name the records. Award ids are allocated roughly chronologically, so the most
 *      recent weekly batch forms a narrow id band. Everyone who played that week should
 *      hold exactly ONE id in the band. Count them.
 *
 * RUN:   node 09-duplicate-batch.cjs   (no key needed)
 * EXPECT: week 22's band is 3218363-3218556. Every sampled week-22 participant holds TWO
 *         ids exactly 97 apart (Stack 3218363/3218460, Rostle 3218364/3218461, ...).
 *         Players who skipped week 22 hold zero. 97 = the event's entrant count, i.e. the
 *         whole event was awarded, then awarded again.
 * WHY:   this converts "a count is off by one" into named, collatable evidence:
 *         two concrete record ids per player, plus the exact batch ranges for support.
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
	const r = await gql(
		`query($slug:String!){
    league(slug:$slug){
      standings(query:{perPage:25,page:1}){
        nodes { entrant { name } metadata }
      }
    }
  }`,
		{ slug: "league/iron-fist-league-2-1" },
	);
	const nodes = r.data?.league?.standings?.nodes || [];
	const all = [];
	for (const n of nodes) {
		const name = (n.entrant?.name || "?").replace(/^[^|]*\|\s*/, "");
		const ids = Object.keys(n.metadata?.pointContributions || {})
			.map(Number)
			.sort((a, b) => b - a);
		all.push({ name, ids });
		console.log(`${name.padEnd(18)}ids(desc): ${ids.slice(0, 5).join(", ")}`);
	}
	const flat = all.flatMap((p) => p.ids).sort((a, b) => b - a);
	const min = flat.slice(0, 30)[29];
	console.log(`\nW22 candidate band: ids >= ${min}`);
	for (const p of all) {
		const inBand = p.ids.filter((i) => i >= min);
		if (inBand.length !== 1) {
			console.log(`${p.name}: ${inBand.length} ids in band -> ${inBand.join(", ")}`);
		}
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
