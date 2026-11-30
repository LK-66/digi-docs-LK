// Rigenera netlify/lib/seed-data.mjs a partire dai file in seed_html/.
// Da usare solo se si cambiano le dashboard iniziali: `node scripts/build-seed.mjs`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = new URL("../seed_html/", import.meta.url);
const out = {};
for (const f of readdirSync(dir).filter((n) => n.endsWith(".html")).sort()) {
  out[f] = readFileSync(new URL(f, dir)).toString("base64");
}
writeFileSync(new URL("../netlify/lib/seed-data.mjs", import.meta.url),
  "// File generato da scripts/build-seed.mjs: le dashboard iniziali (in base64).\nexport default " + JSON.stringify(out, null, 0) + ";\n");
console.log("seed-data.mjs:", Object.keys(out).join(", "));
