// Emits the non-JS artifacts into dist/: the dataset as JSON and the browser snippet.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sources } from "../src/sources.ts";
import { buildSnippet } from "../src/snippet.ts";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
const out = new URL("../dist/", import.meta.url);
mkdirSync(out, { recursive: true });

writeFileSync(new URL("sources.json", out), JSON.stringify({ version: pkg.version, sources }, null, 2) + "\n");
writeFileSync(new URL("ai-referrals.snippet.js", out), buildSnippet());
console.log(`dist/sources.json (${sources.length} sources) and dist/ai-referrals.snippet.js written`);
