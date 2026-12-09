# ai-referrals

**See which visitors came from ChatGPT, Perplexity, Claude, Gemini, Copilot and other AI assistants.**

GA4 does not recognise AI assistants as a channel: their visits end up in *Referral*, *Direct* or *Unassigned*. The usual fix is a copy-pasted regex from a blog post, and every post has a different list.

`ai-referrals` treats the list as the product. It is a versioned, tested dataset of AI referrer hosts and `utm_source` values, plus small tools that use it:

| You want to… | Use |
| --- | --- |
| Add an "AI assistants" channel to GA4 reports | `ai-referrals ga4` |
| Send an `ai_referral` event to GA4 / GTM from the browser | the snippet |
| Count AI visits in Nginx/Apache access logs, including visitors your JS analytics miss | `ai-referrals logs access.log` |
| Classify referrers in your own code (Node, edge functions, ETL) | `classify()` |
| Use the raw data in another language | `ai-referrals/sources.json` |

## Install

It installs straight from GitHub and builds itself on install. It needs Node 20 or later and has no runtime dependencies.

```sh
# run once, without installing
npx github:anikolaidis01/ai-referrals ga4

# or install the command globally
npm install -g github:anikolaidis01/ai-referrals
ai-referrals ga4
```

## Quick start: GA4 channel group (no code on your site)

```sh
ai-referrals ga4
```

This prints an anchored regex for the **Source** / **Session source** condition and the steps to add it as a custom channel group. Put the new channel **above** Referral and Organic Search. Custom channel groups are generally reported to apply to past data as well, so you may also see AI traffic you have already received.

If GA4 rejects the pattern as too long, split it into several conditions joined with OR:

```sh
ai-referrals ga4 --max-length 100
```

## Browser snippet (GA4 via GTM)

```sh
ai-referrals snippet > ai-referrals.js
```

Load it on every page, either inline before your GTM container or as a GTM *Custom HTML* tag on *All Pages* (wrap it in `<script>…</script>` there). It writes to the dataLayer, which GTM reads; a gtag.js-only site without GTM will not pick the event up yet. When a visit lands from an AI assistant, it pushes:

```js
{ event: "ai_referral", ai_source_id: "perplexity", ai_source_name: "Perplexity", ai_match: "referrer" }
```

It also sets `window.aiReferral` to `{ id, name, via }`, or to `null` for other visits.

**Consent:** the snippet sets no cookies, uses no storage and makes no network requests. It only reads `document.referrer` and the page URL and writes to the dataLayer. Your GA4 Consent Mode / GTM consent settings still decide what gets sent.

In GTM:

1. Create Data Layer Variables for `ai_source_id`, `ai_source_name` and `ai_match`.
2. Create a trigger of type *Custom Event* with the event name `ai_referral`.
3. Create a *GA4 Event* tag on that trigger, named `ai_referral`, with those three variables as event parameters.
4. In GA4, register `ai_source_id` (and the others, if you want them) as event-scoped custom dimensions.

You can change the dataLayer or event name by setting `window.aiReferralsConfig = { dataLayerName, eventName }` before the snippet runs.

## Access logs

```sh
ai-referrals logs /var/log/nginx/access.log
zcat access.log.*.gz | ai-referrals logs --json
```

This reads the standard *combined* log format and reports AI-referred requests per assistant with their top landing pages. Only 2xx/3xx responses are counted. Logs include visitors who declined analytics consent or block scripts, so this gives a second figure to compare with GA4.

## Library

```sh
npm install github:anikolaidis01/ai-referrals
```

```ts
import { classify, sources } from "ai-referrals";

classify({ referrer: req.headers.referer, url: req.url });
// → { source: { id: "chatgpt", name: "ChatGPT", ... }, via: "utm_source" } | null

classify({ referrer: "perplexity.ai" });          // bare hosts work too (GA4 exports)
classify({ referrer: "https://bot.acme.test/" }, { sources: [...sources, myInternalAssistant] });
```

`utm_source` is checked before the referrer because it survives when an app strips the referrer.

## What it cannot see (read this)

Any AI-traffic tool has these limits. This one states them instead of hiding them:

- **AI apps that strip the referrer** (desktop and mobile apps, some in-app browsers) arrive as *Direct*. They are only attributable when the assistant adds a `utm_source`, as ChatGPT search does with `utm_source=chatgpt.com`.
- **Google AI Overviews / AI Mode** send `google.com` as the referrer and look the same as organic search.
- **Grok inside X** sends `x.com` and looks the same as social traffic.
- **Path-based rules** (`huggingface.co/chat`, legacy `bing.com/chat`) need the full referrer URL. Modern browsers usually send only the origin, so these rarely match in practice. They are kept for cases where the full URL is available.
- **AI crawlers** (GPTBot, ClaudeBot, PerplexityBot…) fetching your pages are not visitors and are not counted here.

The dataset only includes hosts that unambiguously belong to an AI assistant. Shared hosts such as `google.com`, `bing.com` and `x.com` are rejected by the test suite unless they are restricted by path.

## Supported sources

<!-- Kept in sync with src/sources.ts by test/readme.test.ts -->

| id | Assistant | Hosts | utm_source |
| --- | --- | --- | --- |
| `chatgpt` | ChatGPT | chatgpt.com, chat.openai.com | chatgpt.com |
| `perplexity` | Perplexity | perplexity.ai | |
| `claude` | Claude | claude.ai | |
| `gemini` | Gemini | gemini.google.com, bard.google.com | |
| `copilot` | Microsoft Copilot | copilot.microsoft.com, bing.com/chat | |
| `deepseek` | DeepSeek | chat.deepseek.com | |
| `grok` | Grok | grok.com | |
| `mistral` | Le Chat | chat.mistral.ai | |
| `meta-ai` | Meta AI | meta.ai | |
| `qwen` | Qwen Chat | chat.qwen.ai | |
| `you` | You.com | you.com | |
| `phind` | Phind | phind.com | |
| `poe` | Poe | poe.com | |
| `huggingchat` | HuggingChat | huggingface.co/chat | |

## Related projects

Other tools in this area take different approaches:

- [Loamly](https://github.com/loamly/loamly) is a tracker with its own detection signals.
- [Upstash Agent Analytics](https://github.com/upstash/agent-analytics) records AI crawler and assistant visits in Upstash.
- `@spyglasses/sdk` and `@apideck/agent-analytics` detect bots and referrers inside an app or middleware.

`ai-referrals` is narrower. It has no service and no runtime dependencies, and it works with the GA4 / GTM setup you already have: a dataset, a regex, a snippet and a log reader.

## Contributing a source

Seen an AI assistant in your referrers that is not listed, or a hostname that has changed? [Open an issue](../../issues/new?template=new-ai-source.yml) with what the visit looked like, or send a PR:

1. Add an entry to [`src/sources.ts`](src/sources.ts). The rules for entries are at the top of the file.
2. Add a case to `test/classify.test.ts`.
3. Run `npm test`. The dataset tests reject malformed hosts, overlapping rules and shared hosts without a path.

Development needs Node 22.18 or later (tests run TypeScript directly). The published package runs on Node 20 or later.

```sh
npm install
npm test
npm run build
```

## License

MIT
