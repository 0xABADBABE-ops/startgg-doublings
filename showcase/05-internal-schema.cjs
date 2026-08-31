#!/usr/bin/env node
/*
 * 05 - map the terrain. The public schema (api.start.gg) hides league points completely.
 *      The website's own endpoint does not. Introspect it and list the interesting types.
 *
 * RUN:   node 05-internal-schema.cjs   (no key needed)
 * EXPECT: a list of candidate types. The two that matter:
 *         StandingPoints  - id, quantity, isManual, isVerified, sourceType, description
 *         PointMapping    - config, field, rangeDSL, type  (a configured points table)
 * WHY:   you cannot argue about a scoring system you cannot see. This is the same
 *        introspection any browser session can run - no auth, no docs, no guessing.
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
	const r = await gql(`{ __schema { types { name kind } } }`);
	if (!r.data?.__schema) {
		console.log("introspection failed", JSON.stringify(r).slice(0, 400));
		return;
	}
	const names = r.data.__schema.types.map((t) => t.name);
	const interesting = names.filter((n) => /point|award|standing|league/i.test(n));
	console.log("candidate types:", interesting.join(", "));

	for (const n of interesting.slice(0, 30)) {
		const res = await gql(`query($n:String!){ __type(name:$n){ name kind fields { name } } }`, {
			n,
		});
		const t = res.data?.__type;
		if (t?.fields) console.log(`${t.name} (${t.kind}): ${t.fields.map((f) => f.name).join(", ")}`);
	}
}
main().catch((e) => {
	console.error("FAILED:", e.message);
	process.exit(1);
});
