#!/usr/bin/env node
/*
 * 03 - widen the lens: placements of the whole top 10 across all 22 weeks.
 *
 * RUN:   node 03-player-matrix.cjs   (needs STARTGG_API_KEY, takes ~2 min, rate-limit paced)
 * EXPECT: a placement matrix. Note the name matching is deliberately loose (players change
 *         sponsor prefixes mid-season), so totals reconstructed from this will NOT sum
 *         exactly - that noise is why step 11 stops relying on names for anything critical.
 * WHY:   before concluding "one player got extra", check whether everyone did.
 *        The matrix is what makes the later per-player record counts interpretable.
 */
const fs = require('fs');
const path = require('path');

const key = process.env.STARTGG_API_KEY
  || [path.join(__dirname, '..', '.env'), path.join(__dirname, '.env')]
    .map(p => { try { return (fs.readFileSync(p, 'utf8').match(/STARTGG_API_KEY=(.+)/) || [])[1]; } catch { return null; } })
    .find(Boolean)?.trim();

const EVENTS = [
  [1591745, 'W1'], [1601698, 'W2'], [1605500, 'W3'], [1613408, 'W4'],
  [1618213, 'W5'], [1623041, 'W6'], [1627860, 'W7'], [1632229, 'W8'],
  [1636836, 'W9'], [1639297, 'W10'], [1644457, 'W11'], [1649651, 'W12'],
  [1654546, 'W13'], [1658290, 'W14'], [1662909, 'W15'], [1669536, 'W16'],
  [1672895, 'W17'], [1675888, 'W18'], [1682904, 'W19'], [1687294, 'W20'],
  [1692009, 'W21'], [1696194, 'W22'],
];

// leaderboard totals as shown on the league standings page (2026-08-31)
const PLAYERS = [
  ['Stack', 10320, /stack/i],
  ['Pieofsteve', 5620, /pieofsteve/i],
  ['Nino', 5050, /\bnino\b/i],
  ['Keebe', 3900, /keebe/i],
  ['Crescent', 2790, /crescent/i],
  ['Hvide300', 2630, /hvide/i],
  ['Rostle', 2410, /rostle/i],
  ['shadoe', 2390, /shadoe/i],
  ['Hoey', 1680, /hoey/i],
  ['Kaneandtrench', 1600, /kane/i],
];

const Q = `query($eventId:ID!){ event(id:$eventId){
  standings(query:{perPage:48,page:1}){ nodes { placement entrant{ id name } } } } }`;

async function gql(query, variables) {
  const res = await fetch('https://api.start.gg/gql/alpha', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function main() {
  const matrix = {};
  for (const [name] of PLAYERS) matrix[name] = {};

  for (let i = 0; i < EVENTS.length; i += 8) {
    const chunk = EVENTS.slice(i, i + 8);
    await Promise.all(chunk.map(async ([id, wk]) => {
      try {
        const d = await gql(Q, { eventId: String(id) });
        const nodes = d?.event?.standings?.nodes || [];
        for (const [name, , rx] of PLAYERS) {
          const hit = nodes.find(n => rx.test(n.entrant.name || ''));
          if (hit) matrix[name][wk] = hit.placement;
        }
      } catch (e) {
        console.error(`${wk} ERROR ${e.message.slice(0, 60)}`);
      }
    }));
    if (i + 8 < EVENTS.length) await new Promise(r => setTimeout(r, 8000));
  }

  const weeks = EVENTS.map(e => e[1]);
  console.log('player'.padEnd(16) + 'total'.padStart(6) + '  ' + weeks.join(' ').replace(/W/g, ''));
  for (const [name, total] of PLAYERS) {
    let row = name.padEnd(16) + String(total).padStart(6) + '  ';
    for (const wk of weeks) {
      const p = matrix[name][wk];
      row += (p === undefined ? '.' : String(p)).padEnd(2);
    }
    console.log(row);
  }
}
main().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
