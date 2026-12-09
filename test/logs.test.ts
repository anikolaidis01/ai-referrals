import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseCombinedLine, summariseLog } from "../src/logs.ts";

const line = (path: string, referrer: string, status = 200) =>
  `203.0.113.7 - - [09/Dec/2026:10:00:00 +0000] "GET ${path} HTTP/1.1" ${status} 512 "${referrer}" "Mozilla/5.0 (X11; Linux x86_64)"`;

const SAMPLE = [
  line("/pricing", "https://chatgpt.com/"),
  line("/pricing?utm_source=chatgpt.com", "-"),
  line("/blog/post", "https://www.perplexity.ai/search?q=x"),
  line("/pricing", "https://claude.ai/"),
  line("/", "https://www.google.com/"),
  line("/missing", "https://chatgpt.com/", 404),
  line("/docs", "https://huggingface.co/chat/conversation/1"),
  "this is not a log line",
  "",
];

test("parses combined-format lines", () => {
  assert.deepEqual(parseCombinedLine(line("/a?b=1", "https://claude.ai/")), { url: "/a?b=1", status: 200, referrer: "https://claude.ai/" });
  assert.deepEqual(parseCombinedLine(line("/", "-")), { url: "/", status: 200, referrer: null });
  assert.equal(parseCombinedLine("garbage"), null);
});

test("handles escaped quotes in the referrer", () => {
  const l = `1.1.1.1 - - [09/Dec/2026:10:00:00 +0000] "GET / HTTP/1.1" 200 1 "https://claude.ai/?q=\\"x\\"" "ua"`;
  assert.equal(parseCombinedLine(l)?.referrer, 'https://claude.ai/?q="x"');
});

test("summarises AI referrals by source and landing path", async () => {
  const s = await summariseLog(SAMPLE);
  assert.equal(s.lines, 8);
  assert.equal(s.unparsed, 1);
  assert.equal(s.aiRequests, 5);
  assert.deepEqual(
    s.bySource.map((b) => [b.id, b.requests]),
    [["chatgpt", 2], ["claude", 1], ["huggingchat", 1], ["perplexity", 1]],
  );
  assert.deepEqual(s.bySource[0]!.topPaths, [{ path: "/pricing", requests: 2 }]);
});

test("can include error responses", async () => {
  const s = await summariseLog(SAMPLE, { successOnly: false });
  assert.equal(s.bySource.find((b) => b.id === "chatgpt")?.requests, 3);
});

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const run = (args: string[], input?: string) => spawnSync(process.execPath, [cli, ...args], { input, encoding: "utf8" });

test("cli: logs reads stdin", () => {
  const r = run(["logs", "--json"], SAMPLE.join("\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).aiRequests, 5);
});

test("cli: classify exits 2 when something is not AI traffic", () => {
  const ok = run(["classify", "chatgpt.com", "https://example.com/?utm_source=perplexity.ai"]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /chatgpt \(referrer\)/);
  assert.match(ok.stdout, /perplexity \(utm_source\)/);
  assert.equal(run(["classify", "google.com"]).status, 2);
});

test("cli: ga4, list, snippet and errors", () => {
  assert.match(execFileSync(process.execPath, [cli, "ga4"], { encoding: "utf8" }), /Source \(session source\)/);
  assert.match(execFileSync(process.execPath, [cli, "list"], { encoding: "utf8" }), /^chatgpt/m);
  assert.match(execFileSync(process.execPath, [cli, "snippet"], { encoding: "utf8" }), /ai_referral/);
  assert.equal(run(["ga4", "--max-length", "abc"]).status, 1);
  assert.equal(run(["nope"]).status, 1);
  assert.equal(run([]).status, 1);
});
