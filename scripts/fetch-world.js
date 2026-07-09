import fs from "fs";

const URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

async function main() {
  console.log("Downloading world atlas...");
  const res = await fetch(URL);
  const json = await res.json();
  fs.writeFileSync("src/world-110m.json", JSON.stringify(json));
  console.log("Wrote src/world-110m.json ✓");
}
main();
