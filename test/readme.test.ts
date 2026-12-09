import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sources } from "../src/sources.ts";

/** The README's "Supported sources" table must list exactly what the dataset contains. */
test("README source table matches the dataset", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const section = readme.split("## Supported sources")[1]?.split("\n## ")[0];
  assert.ok(section, "README has no 'Supported sources' section");

  const rows = section
    .split("\n")
    .filter((l) => l.startsWith("| `"))
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

  const expected = sources.map((s) => [
    `\`${s.id}\``,
    s.name,
    s.referrers.map((r) => r.host + (r.pathPrefix ?? "")).join(", "),
    s.utmSources.join(", "),
  ]);

  assert.deepEqual(rows, expected);
});
