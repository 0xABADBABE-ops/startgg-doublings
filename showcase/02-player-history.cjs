#!/usr/bin/env node
/*
 * 02 - one player's whole season. Where did Stack place, week by week?
 *
 * RUN:   node 02-player-history.cjs   (needs STARTGG_API_KEY)
 * EXPECT: 16 weeks with a placement (seven 1sts), 6 weeks absent (W3, W4, W5,
 * W8, W11, W20).
 * WHY:   the +2000 claim needs a baseline. Seven 1sts at a flat
 * 1000 would be 7000 of his 10320 total - if week 22 paid once, his total
 * should sit at 9320. It doesn't.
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

const EVENTS = [
	[1591745, "Week 1", 65],
	[1601698, "Week 2", 68],
	[1605500, "Week 3", 60],
	[1613408, "Week 4", 55],
	[1618213, "Week 5", 61],
	[1623041, "Week 6", 71],
	[1627860, "Week 7", 54],
	[1632229, "Week 8", 49],
	[1636836, "Week 9", 47],
	[1639297, "Week 10", 57],
	[1644457, "Week 11", 58],
	[1649651, "Week 12", 85],
	[1654546, "Week 13", 74],
	[1658290, "Week 14", 92],
	[1662909, "Week 15", 76],
	[1669536, "Week 16", 77],
	[1672895, "Week 17", 92],
	[1675888, "Week 18", 105],
	[1682904, "Week 19", 105],
	[1687294, "Week 20", 67],
	[1692009, "Week 21", 89],
	[1696194, "Week 22", 97],
];

const Q = `query($eventId:ID!){ event(id:$eventId){
  standings(query:{perPage:48,page:1}){ nodes { placement entrant{ id name } } } } }`;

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
	if (json.errors) throw new Error(JSON.stringify(json.errors));
	return json.data;
}

async function main() {
	for (let i = 0; i < EVENTS.length; i += 8) {
		const chunk = EVENTS.slice(i, i + 8);
		const results = await Promise.all(
			chunk.map(async ([id, name, entrants]) => {
				try {
					const d = await gql(Q, { eventId: String(id) });
					const nodes = d?.event?.standings?.nodes || [];
					const mine = nodes.find((n) => /stack/i.test(n.entrant.name || ""));
					return `${name} | ${entrants} entrants | ${
						mine ? `placement=${mine.placement}` : "NOT FOUND"
					}`;
				} catch (e) {
					return `${name} | ERROR ${e.message.slice(0, 80)}`;
				}
			}),
		);
		results.forEach((r) => {
			console.log(r);
		});
		if (i + 8 < EVENTS.length) await new Promise((r) => setTimeout(r, 8000));
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
