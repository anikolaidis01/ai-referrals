import { test } from "node:test";
import assert from "node:assert/strict";
import { sources } from "../src/sources.ts";

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Hosts that carry ordinary search/social traffic. Matching them without a path would misclassify. */
const SHARED_HOSTS = ["google.com", "bing.com", "x.com", "twitter.com", "facebook.com", "linkedin.com", "reddit.com", "duckduckgo.com", "yahoo.com", "baidu.com", "yandex.ru", "huggingface.co"];

test("ids are unique kebab-case", () => {
  const seen = new Set<string>();
  for (const s of sources) {
    assert.match(s.id, ID, `bad id: ${s.id}`);
    assert.ok(!seen.has(s.id), `duplicate id: ${s.id}`);
    seen.add(s.id);
  }
});

test("every source has a name, vendor and at least one way to match", () => {
  for (const s of sources) {
    assert.ok(s.name.trim(), `${s.id}: empty name`);
    assert.ok(s.vendor.trim(), `${s.id}: empty vendor`);
    assert.ok(s.referrers.length + s.utmSources.length > 0, `${s.id}: no referrers or utmSources`);
  }
});

test("referrer hosts are bare lowercase hostnames", () => {
  for (const s of sources) {
    for (const r of s.referrers) {
      assert.match(r.host, HOST, `${s.id}: bad host ${r.host}`);
      if (r.pathPrefix !== undefined) {
        assert.ok(r.pathPrefix.startsWith("/") && r.pathPrefix.length > 1, `${s.id}: bad pathPrefix ${r.pathPrefix}`);
      }
    }
  }
});

test("shared search/social hosts are only used with a path prefix", () => {
  for (const s of sources) {
    for (const r of s.referrers) {
      const shared = SHARED_HOSTS.some((h) => r.host === h || r.host.endsWith(`.${h}`)) && !r.host.match(/^(gemini|bard|copilot)\./);
      if (shared) assert.ok(r.pathPrefix, `${s.id}: ${r.host} is shared with non-AI traffic and needs a pathPrefix`);
    }
  }
});

test("no host rule overlaps another source's host rule", () => {
  const rules = sources.flatMap((s) => s.referrers.filter((r) => !r.pathPrefix).map((r) => ({ id: s.id, host: r.host })));
  for (const a of rules) {
    for (const b of rules) {
      if (a.id === b.id) continue;
      const overlap = a.host === b.host || a.host.endsWith(`.${b.host}`);
      assert.ok(!overlap, `${a.id} (${a.host}) overlaps ${b.id} (${b.host})`);
    }
  }
});

test("utm sources are lowercase, trimmed and unique across sources", () => {
  const seen = new Map<string, string>();
  for (const s of sources) {
    for (const u of s.utmSources) {
      assert.equal(u, u.trim().toLowerCase(), `${s.id}: utm_source must be lowercase and trimmed: ${u}`);
      assert.ok(!seen.has(u), `utm_source ${u} used by both ${seen.get(u)} and ${s.id}`);
      seen.set(u, s.id);
    }
  }
});
