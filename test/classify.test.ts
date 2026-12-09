import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, matchReferrer, matchUtmSource, sources, type AiSource } from "../src/index.ts";

const id = (m: ReturnType<typeof classify>) => (m ? `${m.source.id}:${m.via}` : null);

test("matches full referrer URLs", () => {
  assert.equal(id(classify({ referrer: "https://chatgpt.com/" })), "chatgpt:referrer");
  assert.equal(id(classify({ referrer: "https://chat.openai.com/c/abc" })), "chatgpt:referrer");
  assert.equal(id(classify({ referrer: "https://www.perplexity.ai/search?q=x" })), "perplexity:referrer");
  assert.equal(id(classify({ referrer: "https://claude.ai/" })), "claude:referrer");
  assert.equal(id(classify({ referrer: "https://gemini.google.com/app" })), "gemini:referrer");
  assert.equal(id(classify({ referrer: "https://copilot.microsoft.com/" })), "copilot:referrer");
});

test("matches bare hosts as found in GA4 session source", () => {
  assert.equal(matchReferrer("chatgpt.com")?.id, "chatgpt");
  assert.equal(matchReferrer("perplexity.ai")?.id, "perplexity");
  assert.equal(matchReferrer("CHAT.DEEPSEEK.COM")?.id, "deepseek");
});

test("prefers utm_source over referrer", () => {
  const m = classify({ referrer: "https://claude.ai/", url: "https://example.com/?utm_source=chatgpt.com" });
  assert.equal(id(m), "chatgpt:utm_source");
});

test("reads utm_source from relative and absolute URLs", () => {
  assert.equal(id(classify({ url: "/pricing?utm_source=chatgpt.com&utm_medium=referral" })), "chatgpt:utm_source");
  assert.equal(id(classify({ url: new URL("https://example.com/?utm_source=ChatGPT.com") })), "chatgpt:utm_source");
  assert.equal(id(classify({ utmSource: " chatgpt.com " })), "chatgpt:utm_source");
});

test("accepts manual utm tagging with an assistant hostname", () => {
  assert.equal(matchUtmSource("perplexity.ai")?.id, "perplexity");
  assert.equal(matchUtmSource("www.perplexity.ai")?.id, "perplexity");
  assert.equal(matchUtmSource("newsletter"), null);
});

test("falls back to referrer when utm_source is unrelated", () => {
  assert.equal(id(classify({ url: "/?utm_source=newsletter", referrer: "https://claude.ai/" })), "claude:referrer");
});

test("does not match lookalike or shared hosts", () => {
  for (const ref of [
    "https://notchatgpt.com/",
    "https://chatgpt.com.evil.example/",
    "https://www.google.com/",
    "https://www.bing.com/search?q=x",
    "https://x.com/home",
    "https://huggingface.co/models",
    "https://example.com/",
    "android-app://com.google.android.gm/",
    "-",
    "",
    "not a url at all",
  ]) {
    assert.equal(classify({ referrer: ref }), null, ref);
  }
});

test("path rules need the path to be present", () => {
  assert.equal(matchReferrer("https://www.bing.com/chat?q=x")?.id, "copilot");
  assert.equal(matchReferrer("https://www.bing.com/chatter"), null);
  assert.equal(matchReferrer("https://huggingface.co/chat/conversation/123")?.id, "huggingchat");
  assert.equal(matchReferrer("huggingface.co/chat")?.id, "huggingchat");
  assert.equal(matchReferrer("huggingface.co"), null, "origin-only referrer cannot be attributed");
});

test("returns null when nothing is given", () => {
  assert.equal(classify({}), null);
  assert.equal(classify({ referrer: null, url: null, utmSource: null }), null);
});

test("supports a custom source list", () => {
  const internal: AiSource = { id: "acme-bot", name: "Acme Bot", vendor: "Acme", kind: "assistant", referrers: [{ host: "bot.acme.test" }], utmSources: ["acme-bot"] };
  const list = [...sources, internal];
  assert.equal(classify({ referrer: "https://bot.acme.test/" }, { sources: list })?.source.id, "acme-bot");
  assert.equal(classify({ utmSource: "acme-bot" }, { sources: list })?.source.id, "acme-bot");
  assert.equal(classify({ referrer: "https://bot.acme.test/" }), null);
});
