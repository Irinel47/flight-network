// Node script — run once with `node scripts/wrangle.js`
// Downloads OpenFlights airports + routes, keeps the top 500 airports
// by connection count, saves nodes+links to src/network-data.json

import fs from "fs";

const AIRPORTS_URL =
  "https://raw.githubusercontent.com/jpatokal/openflights/master/data/airports.dat";
const ROUTES_URL =
  "https://raw.githubusercontent.com/jpatokal/openflights/master/data/routes.dat";
const TOP_N = 1000;

// airports.dat columns:
// 0 id, 1 name, 2 city, 3 country, 4 IATA, 5 ICAO, 6 lat, 7 lon, ...
// routes.dat columns:
// 0 airline, 1 airlineId, 2 srcIATA, 3 srcId, 4 dstIATA, 5 dstId, ...

function parseCsvLine(line) {
  // simple CSV parser: handles quoted fields with commas
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}`);
  return res.text();
}

async function main() {
  console.log("Downloading airports.dat...");
  const airportsRaw = await fetchText(AIRPORTS_URL);

  console.log("Downloading routes.dat...");
  const routesRaw = await fetchText(ROUTES_URL);

  // Parse airports, index by IATA code
  const airports = {};
  for (const line of airportsRaw.split("\n")) {
    if (!line.trim()) continue;
    const cols = parseCsvLine(line);
    const iata = cols[4]?.replace(/"/g, "");
    if (!iata || iata === "\\N" || iata.length !== 3) continue;
    airports[iata] = {
      id: iata,
      name: cols[1]?.replace(/"/g, ""),
      city: cols[2]?.replace(/"/g, ""),
      country: cols[3]?.replace(/"/g, ""),
      lat: parseFloat(cols[6]),
      lon: parseFloat(cols[7]),
    };
  }
  console.log(`Parsed ${Object.keys(airports).length} airports.`);

  // Parse routes, count connections per airport
  const connectionCount = {};
  const rawRoutes = [];
  for (const line of routesRaw.split("\n")) {
    if (!line.trim()) continue;
    const cols = parseCsvLine(line);
    const src = cols[2];
    const dst = cols[4];
    if (!src || !dst || src === "\\N" || dst === "\\N") continue;
    if (!airports[src] || !airports[dst]) continue;
    rawRoutes.push({ source: src, target: dst });
    connectionCount[src] = (connectionCount[src] || 0) + 1;
    connectionCount[dst] = (connectionCount[dst] || 0) + 1;
  }
  console.log(`Parsed ${rawRoutes.length} valid routes.`);

  // Pick top N airports by connection count
  const topAirports = Object.entries(connectionCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_N)
    .map(([iata]) => iata);
  const topSet = new Set(topAirports);

  const nodes = topAirports.map((iata) => ({
    ...airports[iata],
    connections: connectionCount[iata],
  }));

  // Keep only routes where both endpoints are in the top set, dedupe
  const seen = new Set();
  const links = [];
  for (const r of rawRoutes) {
    if (!topSet.has(r.source) || !topSet.has(r.target)) continue;
    const key =
      r.source < r.target
        ? `${r.source}-${r.target}`
        : `${r.target}-${r.source}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(r);
  }

  console.log(`Final: ${nodes.length} nodes, ${links.length} links.`);

  fs.writeFileSync(
    "src/network-data.json",
    JSON.stringify({ nodes, links }, null, 2),
  );
  console.log("Wrote src/network-data.json ✓");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
