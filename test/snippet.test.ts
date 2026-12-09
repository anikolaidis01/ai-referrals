import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { buildSnippet } from "../src/snippet.ts";

interface Run {
  dataLayer: unknown[] | undefined;
  aiReferral: unknown;
  custom?: unknown[];
}

function run(href: string, referrer: string, config?: Record<string, string>): Run {
  const window: Record<string, unknown> = { location: { href, hostname: new URL(href).hostname } };
  if (config) window.aiReferralsConfig = config;
  const document = {
    referrer,
    get cookie(): string { throw new Error("snippet must not read cookies"); },
    set cookie(_v: string) { throw new Error("snippet must not write cookies"); },
  };
  const context = vm.createContext({ window, document, URL });
  vm.runInContext(buildSnippet(), context);
  // Objects created inside the vm have that realm's prototypes; copy them for deepEqual.
  const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  return { dataLayer: plain(window.dataLayer as unknown[] | undefined), aiReferral: plain(window.aiReferral), custom: plain(window.myLayer as unknown[] | undefined) };
}

test("pushes one event for an AI referrer", () => {
  const r = run("https://site.test/page", "https://www.perplexity.ai/");
  assert.deepEqual(r.dataLayer, [{ event: "ai_referral", ai_source_id: "perplexity", ai_source_name: "Perplexity", ai_match: "referrer" }]);
  assert.deepEqual(r.aiReferral, { id: "perplexity", name: "Perplexity", via: "referrer" });
});

test("detects utm_source when there is no referrer", () => {
  const r = run("https://site.test/?utm_source=chatgpt.com", "");
  assert.equal((r.aiReferral as { id: string }).id, "chatgpt");
  assert.equal((r.dataLayer?.[0] as { ai_match: string }).ai_match, "utm_source");
});

test("does nothing for other traffic and leaves the dataLayer untouched", () => {
  for (const ref of ["", "https://www.google.com/", "https://site.test/other", "https://notclaude.ai/"]) {
    const r = run("https://site.test/", ref);
    assert.equal(r.dataLayer, undefined, ref);
    assert.equal(r.aiReferral, null, ref);
  }
});

test("ignores internal navigation even from an assistant's own site", () => {
  const r = run("https://chatgpt.com/page", "https://chatgpt.com/");
  assert.equal(r.aiReferral, null);
});

test("path rules need the path, which browsers usually strip", () => {
  assert.equal((run("https://site.test/", "https://huggingface.co/chat/x").aiReferral as { id: string }).id, "huggingchat");
  assert.equal(run("https://site.test/", "https://huggingface.co/").aiReferral, null);
});

test("honours custom dataLayer and event names", () => {
  const r = run("https://site.test/", "https://claude.ai/", { dataLayerName: "myLayer", eventName: "came_from_ai" });
  assert.equal(r.dataLayer, undefined);
  assert.equal((r.custom?.[0] as { event: string }).event, "came_from_ai");
});

test("is plain ES5-compatible syntax with no imports", () => {
  const src = buildSnippet();
  assert.ok(!/\b(import|export|const|let|=>)\b/.test(src.replace(/\/\*[\s\S]*?\*\//, "")));
});
