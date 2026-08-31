#!/usr/bin/env node
/*
 * 12 - reconstruct start.gg's default league-points table from clean weeks,
 *      then compute what corrected (deduplicated) Week 22 standings look like.
 *
 * Read-only. Uses:
 *   - api.start.gg/gql/alpha  (needs STARTGG_API_KEY: env var or .env next to
 * repo root)
 *   - www.start.gg/api/-/gql  (unauthenticated, same endpoint the website uses)
 *
 * Method:
 *   1. pull full standings for all 22 events (placement per entrant name)
 *   2. pull all league standing rows (568 players: totals + contribution record
 * ids)
 *   3. cluster all 1648 record ids by id proximity (weekly award batches)
 *   4. players with exactly ONE record played exactly one paid week:
 *      their total IS the award for (entrantCount, placement) -> table cell
 *   5. W22 correction: every W22 player holds two identical records; subtract
 * one
 */
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");

function loadKey() {
	if (process.env.STARTGG_API_KEY) return process.env.STARTGG_API_KEY;
	for (const p of [path.join(__dirname, "..", ".env"), path.join(__dirname, ".env")]) {
		try {
			const m = fs.readFileSync(p, "utf8").match(/STARTGG_API_KEY=(.+)/);
			if (m) return m[1].trim();
		} catch {}
	}
	return null;
}

function post(hostname, apiPath, headers, body) {
	return new Promise((resolve, reject) => {
		const req = https.request(
			{
				hostname,
				path: apiPath,
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...headers,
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

const key = loadKey();
const unwrap = async (p) => {
	const j = await p;
	if (j.errors) return { _errors: j.errors.map((e) => e.message) };
	return j.data ?? j;
};
const gqlAlpha = (query, variables = {}) => {
	if (!key) return Promise.resolve({ _nokey: true });
	return unwrap(
		post(
			"api.start.gg",
			"/gql/alpha",
			{ Authorization: `Bearer ${key}` },
			JSON.stringify({ query, variables }),
		),
	);
};
const gqlInternal = (query, variables = {}) =>
	unwrap(
		post(
			"www.start.gg",
			"/api/-/gql",
			{ "client-version": "20" },
			JSON.stringify({ query, variables }),
		),
	);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

// eventId, numEntrants, label (season order)
const WEEKS = [
	[1591745, 65, "W1"],
	[1601698, 68, "W2"],
	[1605500, 60, "W3"],
	[1613408, 55, "W4"],
	[1618213, 61, "W5"],
	[1623041, 71, "W6"],
	[1627860, 54, "W7"],
	[1632229, 49, "W8"],
	[1636836, 47, "W9"],
	[1639297, 57, "W10"],
	[1644457, 58, "W11"],
	[1649651, 85, "W12"],
	[1654546, 74, "W13"],
	[1658290, 92, "W14"],
	[1662909, 76, "W15"],
	[1669536, 77, "W16"],
	[1672895, 92, "W17"],
	[1675888, 105, "W18"],
	[1682904, 105, "W19"],
	[1687294, 67, "W20"],
	[1692009, 89, "W21"],
	[1696194, 97, "W22"],
];
const W22 = WEEKS.length - 1;

async function main() {
	console.error(
		`api key: ${
			key
				? `${key.slice(0, 4)}...${key.slice(-4)} (len ${key.length})`
				: "MISSING - alpha queries will fail"
		}`,
	);
	// ---- 1) full event standings per week ------------------------------------
	const weekPlacement = []; // per week: Map(normName -> placement)
	for (const [id, , label] of WEEKS) {
		const map = new Map();
		let page = 1,
			dupNames = 0;
		while (page <= 3) {
			const d = await gqlAlpha(
				`query($id:ID!,$page:Int!){
        event(id:$id){ standings(query:{perPage:50,page:$page}){
          nodes { placement entrant { name } } } } }`,
				{ id: String(id), page },
			);
			if (d._errors && page === 1) {
				console.error(`  ${label}: alpha errors -> ${d._errors.join("; ").slice(0, 200)}`);
			}
			const nodes = d?.event?.standings?.nodes || [];
			for (const n of nodes) {
				const k = norm(n.entrant?.name);
				if (map.has(k)) dupNames++;
				else map.set(k, n.placement);
			}
			if (nodes.length < 50) break;
			page++;
			await sleep(1200);
		}
		weekPlacement.push(map);
		console.error(
			`  ${label}: ${map.size} named placements${
				dupNames ? ` (${dupNames} dup names skipped)` : ""
			}`,
		);
		await sleep(1200);
	}

	// ---- 2) all league standing rows ------------------------------------------
	const players = [];
	for (let page = 1; page <= 6; page++) {
		const r = await gqlInternal(
			`query($slug:String!,$page:Int!){
      league(slug:$slug){ standings(query:{perPage:100,page:$page}){
        nodes { entrant { name } totalPoints metadata } } } }`,
			{ slug: "league/iron-fist-league-2-1", page },
		);
		const nodes = r.league?.standings?.nodes || [];
		if (!nodes.length) {
			console.error(`  league page ${page}: empty -> ${JSON.stringify(r).slice(0, 250)}`);
			break;
		}
		for (const n of nodes) {
			players.push({
				name: n.entrant?.name || "?",
				total: n.totalPoints,
				ids: Object.keys(n.metadata?.pointContributions || {}).map(Number),
			});
		}
		if (nodes.length < 100) break;
		await sleep(1200);
	}
	console.error(`league rows: ${players.length}`);

	// ---- 3) cluster record ids into weekly batches ----------------------------
	const holders = new Map();
	for (const p of players)
		for (const id of p.ids) {
			if (!holders.has(id)) holders.set(id, new Set());
			holders.get(id).add(p.name);
		}
	const sorted = [...holders.keys()].sort((a, b) => a - b);
	const clusters = [];
	let cur = [sorted[0]];
	for (let i = 1; i < sorted.length; i++) {
		if (sorted[i] - sorted[i - 1] <= 500) cur.push(sorted[i]);
		else {
			clusters.push(cur);
			cur = [sorted[i]];
		}
	}
	clusters.push(cur);
	const idCluster = new Map();
	clusters.forEach((cluster, clusterIndex) => {
		cluster.forEach((id) => {
			idCluster.set(id, clusterIndex);
		});
	});

	// ---- 4) table cells from single-record players ----------------------------
	const cells = new Map(); // "entrants|placement" -> Map(value -> count)
	const cellWitness = new Map(); // key -> example player
	const clusterWeekVotes = clusters.map(() => new Map()); // clusterIdx -> Map(weekIdx -> votes)
	let singles = 0,
		matched = 0,
		ambiguous = 0;

	for (const p of players) {
		if (p.ids.length !== 1) continue;
		singles++;
		const hits = [];
		WEEKS.forEach(([, , label], wi) => {
			const pl = weekPlacement[wi].get(norm(p.name));
			if (pl !== undefined) hits.push({ wi, label, pl });
		});
		if (hits.length !== 1) {
			ambiguous++;
			continue;
		}
		matched++;
		const { wi, label, pl } = hits[0];
		const E = WEEKS[wi][1];
		const k = `${E}|${pl}`;
		if (!cells.has(k)) cells.set(k, new Map());
		const vals = cells.get(k);
		vals.set(p.total, (vals.get(p.total) || 0) + 1);
		if (!cellWitness.has(k)) cellWitness.set(k, `${p.name} (${label})`);
		clusterWeekVotes[idCluster.get(p.ids[0])].set(
			wi,
			(clusterWeekVotes[idCluster.get(p.ids[0])].get(wi) || 0) + 1,
		);
	}
	console.error(
		`single-record players: ${singles}, uniquely matched: ${matched}, ambiguous: ${ambiguous}`,
	);

	const conflicts = [...cells.entries()].filter(([, v]) => v.size > 1);
	console.log(`\n== DEFAULT POINTS TABLE (from ${matched} single-event players) ==`);
	console.log(`${"entrants".padStart(8)}  ${"placement".padStart(9)}  value  witnesses`);
	const rows = [...cells.entries()]
		.map(([k, v]) => {
			const [E, pl] = k.split("|").map(Number);
			const val = [...v.entries()].sort((a, b) => b[1] - a[1])[0][0];
			return { E, pl, val, conflicted: v.size > 1 };
		})
		.sort((a, b) => b.E - a.E || a.pl - b.pl);
	for (const r of rows) {
		console.log(
			`${String(r.E).padStart(8)}  ${String(r.pl).padStart(9)}  ${String(r.val).padStart(
				5,
			)}${r.conflicted ? "  <-- conflicting values" : ""}`,
		);
	}
	console.log(`cells: ${cells.size}, conflicts: ${conflicts.length}`);

	// ---- 5) cluster -> week mapping (majority vote)
	// ----------------------------
	console.log("\n== CLUSTER -> WEEK (from single-event players) ==");
	clusters.forEach((c, ci) => {
		const votes = clusterWeekVotes[ci];
		const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
		const dupPlayers = new Map();
		for (const id of c)
			for (const name of holders.get(id)) dupPlayers.set(name, (dupPlayers.get(name) || 0) + 1);
		const doubled = [...dupPlayers.values()].filter((n) => n >= 2).length;
		const wk = best ? `${WEEKS[best[0]][2]} (${best[1]} votes)` : "no votes";
		console.log(
			`cluster#${String(ci + 1).padStart(2)} ${c[0]}-${c[c.length - 1]} n=${String(
				c.length,
			).padStart(3)} -> ${wk}${doubled ? `  [${doubled} players with 2+ records]` : ""}`,
		);
	});

	// ---- 6) value lookup helper (exact cell, else nearest entrant count)
	// -------
	const lookup = (E, pl) => {
		const direct = cells.get(`${E}|${pl}`);
		if (direct)
			return {
				val: [...direct.entries()].sort((a, b) => b[1] - a[1])[0][0],
				exact: true,
			};
		for (let d = 1; d <= 12; d++) {
			const near = cells.get(`${E + d}|${pl}`) || cells.get(`${E - d}|${pl}`);
			if (near)
				return {
					val: [...near.entries()].sort((a, b) => b[1] - a[1])[0][0],
					exact: false,
				};
		}
		if (pl === 1) return { val: 1000, exact: false }; // user-confirmed W22 1st place = 1000
		return null;
	};

	// ---- 7) corrected W22 standings
	// --------------------------------------------
	const w22map = weekPlacement[W22];
	const corrections = [];
	let unknown = 0;
	for (const p of players) {
		const inW22 = p.ids.filter((id) => idCluster.get(id) === clusters.length - 1).length;
		if (inW22 < 2) continue;
		const pl = w22map.get(norm(p.name));
		if (pl === undefined) {
			unknown++;
			corrections.push({
				name: p.name,
				total: p.total,
				award: null,
				corrected: null,
			});
			continue;
		}
		const lk = lookup(97, pl);
		const award = lk ? lk.val : null;
		corrections.push({
			name: p.name,
			total: p.total,
			award,
			corrected: award === null ? null : p.total - award,
			exact: lk ? lk.exact : false,
		});
	}
	corrections.sort((a, b) => (b.corrected ?? -1) - (a.corrected ?? -1));
	console.log(`\n== CORRECTED W22 STANDINGS (subtract one duplicate award) ==`);
	console.log(`(placing list: ${corrections.length} doubled players, ${unknown} name-unmatched)`);
	console.log(
		`${"player".padEnd(26)} ${"now".padStart(6)}  ${"-award".padStart(6)}  ${"corrected".padStart(
			9,
		)}  exact`,
	);
	for (const c of corrections.slice(0, 20)) {
		console.log(
			`${c.name.padEnd(26)} ${String(c.total).padStart(6)}  ${
				c.award === null ? "   ?" : String(c.award).padStart(6)
			}  ${String(c.corrected ?? "?").padStart(9)}  ${
				c.exact ? "yes" : c.award === null ? "?" : "est"
			}`,
		);
	}
	const awardCounts = new Map();
	for (const correction of corrections) {
		if (correction.award === null) continue;
		awardCounts.set(correction.award, (awardCounts.get(correction.award) || 0) + 1);
	}
	const maximumAwardCount = Math.max(...awardCounts.values());
	console.log("\n== DUPLICATE POINTS TO REMOVE ==");
	console.log("award  players  distribution");
	for (const [award, count] of [...awardCounts.entries()].sort((a, b) => b[0] - a[0])) {
		console.log(
			`${String(award).padStart(5)}  ${String(count).padStart(7)}  ${"#".repeat(
				Math.max(1, Math.round((count / maximumAwardCount) * 40)),
			)}`,
		);
	}

	// ---- 8) sanity: predict totals of 2-record players
	// --------------------------
	let fit = 0,
		tried = 0;
	for (const p of players) {
		if (p.ids.length !== 2) continue;
		const wis = p.ids.map((id) => {
			const votes = clusterWeekVotes[idCluster.get(id)];
			const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
			return best ? best[0] : null;
		});
		if (wis.some((w) => w === null) || new Set(wis).size !== 2) continue;
		const placements = wis.map((w) => weekPlacement[w].get(norm(p.name)));
		if (placements.some((pl) => pl === undefined)) continue;
		const vals = wis.map((w, i) => lookup(WEEKS[w][1], placements[i]));
		if (vals.some((v) => !v)) continue;
		tried++;
		if (vals.reduce((s, v) => s + v.val, 0) === p.total) fit++;
	}
	console.log(`\nsanity: 2-record players predicted vs actual: ${fit}/${tried} exact`);
}

main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
