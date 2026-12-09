// Emits the non-JS artifacts into dist/: the dataset as JSON and the browser snippet.
// Runs after tsc and reads the compiled output, so it works on any supported Node (>= 20)
// without TypeScript type stripping. It also runs on `npm install github:...` via "prepare".
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { sources } from "../dist/sources.js";
import { buildSnippet } from "../dist/snippet.js";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const out = new URL("../dist/", import.meta.url);
mkdirSync(out, { recursive: true });

writeFileSync(new URL("sources.json", out), JSON.stringify({ version: pkg.version, sources }, null, 2) + "\n");
writeFileSync(new URL("ai-referrals.snippet.js", out), buildSnippet());

// tsc rewrites "./x.ts" to "./x.js" in emitted JS but not in .d.ts files; fix those for consumers.
for (const file of readdirSync(out).filter((f) => f.endsWith(".d.ts"))) {
  const url = new URL(file, out);
  const text = readFileSync(url, "utf8");
  writeFileSync(url, text.replace(/(from\s+["']\.{1,2}\/[^"']+)\.ts(["'])/g, "$1.js$2"));
}

console.log(`dist/sources.json (${sources.length} sources) and dist/ai-referrals.snippet.js written`);
