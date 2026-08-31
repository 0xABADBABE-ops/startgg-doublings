#!/usr/bin/env node
/*
 * 10 - the whole-season sweep. Fetch all 568 ranked players, pool all award
 * record ids, cluster them by id proximity (weekly batches), and flag any batch
 * where players hold more than one record.
 *
 * RUN:   node 10-full-season-audit.cjs   (no key needed, ~30s)
 * EXPECT: 22 clusters. Weeks 1-21: cluster size == player count, no flags.
 *         The last cluster (3218363-3218556) holds 194 records for 97 players -
 *         every single week-22 participant holds exactly two. That is the whole
 * bug, sized in one line. WHY:   before asking support to touch anything, prove
 * the blast radius. "One event double-awarded, everything else clean" is a
 * five-minute fix. Anything broader would be a different conversation.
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

const GAP = 500; // ids within one batch are ~1-3 apart; a re-run batch sits
// ~97 away; weeks sit ~1000+ apart

function scaledBar(value, maximum, width = 40) {
	const length = Math.max(1, Math.round((value / maximum) * width));
	return "#".repeat(length);
}

async function main() {
	const players = [];
	for (let page = 1; page <= 6; page++) {
		const r = await gql(
			`query($slug:String!,$page:Int!){
      league(slug:$slug){
        standings(query:{perPage:100,page:$page}){
          nodes { entrant { name } totalPoints metadata }
        }
      }
    }`,
			{ slug: "league/iron-fist-league-2-1", page },
		);
		const nodes = r.data?.league?.standings?.nodes || [];
		if (!nodes.length) break;
		for (const n of nodes) {
			const ids = Object.keys(n.metadata?.pointContributions || {}).map(Number);
			players.push({ name: n.entrant?.name, total: n.totalPoints, ids });
		}
		if (nodes.length < 100) break;
		await new Promise((r) => setTimeout(r, 1500));
	}
	console.log(`players fetched: ${players.length}`);

	const holders = new Map();
	for (const p of players)
		for (const id of p.ids) {
			if (!holders.has(id)) holders.set(id, new Set());
			holders.get(id).add(p.name);
		}
	const sorted = [...holders.keys()].sort((a, b) => a - b);
	console.log(`total distinct award records: ${sorted.length}`);

	const clusters = [];
	let cur = [sorted[0]];
	for (let i = 1; i < sorted.length; i++) {
		if (sorted[i] - sorted[i - 1] <= GAP) cur.push(sorted[i]);
		else {
			clusters.push(cur);
			cur = [sorted[i]];
		}
	}
	clusters.push(cur);

	console.log(`\nclusters (gap<=${GAP}):`);
	console.log(`${"range".padEnd(28) + "records".padStart(8)}  players  suspicious`);
	const clusterSummaries = [];
	for (const c of clusters) {
		const countMap = new Map();
		for (const id of c)
			for (const name of holders.get(id)) {
				countMap.set(name, (countMap.get(name) || 0) + 1);
			}
		const dupes = [...countMap.entries()].filter(([, n]) => n >= 2);
		const flag = dupes.length > 0 ? `YES (${dupes.length} players with 2+ records)` : "";
		clusterSummaries.push({
			range: `${c[0]}-${c[c.length - 1]}`,
			records: c.length,
			players: countMap.size,
		});
		console.log(
			`${c[0]}-${c[c.length - 1]}`.padEnd(28) +
				String(c.length).padStart(8) +
				"  " +
				String(countMap.size).padStart(7) +
				"  " +
				flag,
		);
		if (dupes.length > 0 && dupes.length <= 12) {
			for (const [name, n] of dupes.slice(0, 12)) console.log(`    ${name}: ${n} records`);
		}
	}

	const maximumRecords = Math.max(...clusterSummaries.map((cluster) => cluster.records));
	console.log("\n== RECORDS VS PLAYERS BY AWARD BATCH ==");
	console.log("# records  + players  (each bar is scaled to the largest batch)");
	for (const cluster of clusterSummaries) {
		console.log(
			`${cluster.range}  #${scaledBar(cluster.records, maximumRecords)} ${String(
				cluster.records,
			).padStart(3)}  +${scaledBar(cluster.players, maximumRecords)} ${String(
				cluster.players,
			).padStart(3)}`,
		);
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
