import { test } from "node:test";
import assert from "node:assert/strict";
import { ga4SourceRegex, ga4Instructions } from "../src/ga4.ts";
import { sources } from "../src/sources.ts";

const matchesAny = (patterns: string[], value: string) => patterns.some((p) => new RegExp(p).test(value));

test("one anchored pattern by default", () => {
  const { patterns } = ga4SourceRegex();
  assert.equal(patterns.length, 1);
  assert.match(patterns[0]!, /^\^.*\$$/);
});

test("matches every host-only rule and its subdomains", () => {
  const { patterns } = ga4SourceRegex();
  for (const s of sources) {
    for (const r of s.referrers) {
      if (r.pathPrefix) continue;
      assert.ok(matchesAny(patterns, r.host), r.host);
      assert.ok(matchesAny(patterns, `www.${r.host}`), `www.${r.host}`);
    }
    for (const u of s.utmSources) assert.ok(matchesAny(patterns, u), u);
  }
});

test("does not match ordinary sources or lookalikes", () => {
  const { patterns } = ga4SourceRegex();
  for (const v of ["google", "google.com", "bing.com", "x.com", "(direct)", "newsletter", "notchatgpt.com", "chatgpt.com.evil.example", "huggingface.co"]) {
    assert.ok(!matchesAny(patterns, v), v);
  }
});

test("reports path rules it cannot express", () => {
  const { skipped } = ga4SourceRegex();
  assert.deepEqual(skipped.map((s) => s.id).sort(), ["copilot", "huggingchat"]);
});

test("splits into patterns under maxLength that together match the same set", () => {
  const whole = ga4SourceRegex().patterns;
  const { patterns } = ga4SourceRegex({ maxLength: 100 });
  assert.ok(patterns.length > 1);
  for (const p of patterns) assert.ok(p.length <= 100, `${p.length}: ${p}`);
  for (const v of ["chatgpt.com", "www.perplexity.ai", "poe.com", "chat.qwen.ai", "google.com"]) {
    assert.equal(matchesAny(patterns, v), matchesAny(whole, v), v);
  }
});

test("rejects a maxLength too short for one entry", () => {
  assert.throws(() => ga4SourceRegex({ maxLength: 10 }), RangeError);
});

test("instructions include the pattern and the ordering warning", () => {
  const text = ga4Instructions();
  assert.ok(text.includes(ga4SourceRegex().patterns[0]!));
  assert.match(text, /ABOVE "Referral"/);
});
