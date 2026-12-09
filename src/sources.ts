/**
 * The dataset: AI assistants that send visitors to websites, and how to recognise them.
 *
 * Rules for entries (enforced by test/sources.test.ts):
 * - `id` is lowercase kebab-case and unique.
 * - `referrers[].host` is a bare lowercase hostname (no scheme, port or path). A host matches
 *   itself and any subdomain of itself, so list the registrable domain unless a subdomain is
 *   what identifies the assistant (e.g. `gemini.google.com`, never `google.com`).
 * - Use `pathPrefix` only when the host is shared with non-AI traffic (e.g. huggingface.co/chat).
 *   Browsers usually send only the origin as referrer (strict-origin-when-cross-origin), so
 *   path-based entries match only when a full referrer URL is available (older browsers,
 *   sites with a permissive Referrer-Policy, or a referrer passed along by other means).
 * - `utmSources` are lowercase `utm_source` values the assistant itself appends to outbound links.
 * - Never add a host that also carries ordinary search or social traffic (google.com, bing.com,
 *   x.com): it would misclassify non-AI visits. Document such blind spots in README instead.
 */

export type AiSourceKind = "assistant" | "answer-engine" | "aggregator";

export interface ReferrerRule {
  /** Bare lowercase hostname. Matches itself and its subdomains. */
  host: string;
  /** Optional path prefix (starting with "/"), for hosts shared with non-AI traffic. */
  pathPrefix?: string;
}

export interface AiSource {
  /** Stable identifier, lowercase kebab-case. Safe to use as an analytics dimension value. */
  id: string;
  /** Human-readable product name. */
  name: string;
  /** Company that operates it. */
  vendor: string;
  kind: AiSourceKind;
  referrers: ReferrerRule[];
  /** `utm_source` values the product appends to links it shows. Lowercase. */
  utmSources: string[];
  notes?: string;
}

export const sources: readonly AiSource[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    vendor: "OpenAI",
    kind: "assistant",
    referrers: [{ host: "chatgpt.com" }, { host: "chat.openai.com" }],
    utmSources: ["chatgpt.com"],
    notes: "ChatGPT search appends utm_source=chatgpt.com to cited links. Visits from the mobile/desktop apps often carry no referrer and rely on that UTM.",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    vendor: "Perplexity AI",
    kind: "answer-engine",
    referrers: [{ host: "perplexity.ai" }],
    utmSources: [],
    notes: "Perplexity does not add its own utm_source; it is identified by referrer only, and app traffic without a referrer lands in Direct. Its Comet browser looks the same.",
  },
  {
    id: "claude",
    name: "Claude",
    vendor: "Anthropic",
    kind: "assistant",
    referrers: [{ host: "claude.ai" }],
    utmSources: [],
  },
  {
    id: "gemini",
    name: "Gemini",
    vendor: "Google",
    kind: "assistant",
    referrers: [{ host: "gemini.google.com" }, { host: "bard.google.com" }],
    utmSources: [],
    notes: "Google AI Overviews and AI Mode send google.com as referrer and cannot be told apart from organic search.",
  },
  {
    id: "copilot",
    name: "Microsoft Copilot",
    vendor: "Microsoft",
    kind: "assistant",
    referrers: [{ host: "copilot.microsoft.com" }, { host: "bing.com", pathPrefix: "/chat" }],
    utmSources: [],
    notes: "bing.com/chat is the legacy Bing Chat URL and only matches when the full referrer URL is available.",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    vendor: "DeepSeek",
    kind: "assistant",
    referrers: [{ host: "chat.deepseek.com" }],
    utmSources: [],
  },
  {
    id: "grok",
    name: "Grok",
    vendor: "xAI",
    kind: "assistant",
    referrers: [{ host: "grok.com" }],
    utmSources: [],
    notes: "Grok inside x.com sends x.com as referrer and cannot be told apart from X/Twitter.",
  },
  {
    id: "mistral",
    name: "Le Chat",
    vendor: "Mistral AI",
    kind: "assistant",
    referrers: [{ host: "chat.mistral.ai" }],
    utmSources: [],
  },
  {
    id: "meta-ai",
    name: "Meta AI",
    vendor: "Meta",
    kind: "assistant",
    referrers: [{ host: "meta.ai" }],
    utmSources: [],
  },
  {
    id: "qwen",
    name: "Qwen Chat",
    vendor: "Alibaba",
    kind: "assistant",
    referrers: [{ host: "chat.qwen.ai" }],
    utmSources: [],
  },
  {
    id: "you",
    name: "You.com",
    vendor: "You.com",
    kind: "answer-engine",
    referrers: [{ host: "you.com" }],
    utmSources: [],
  },
  {
    id: "phind",
    name: "Phind",
    vendor: "Phind",
    kind: "answer-engine",
    referrers: [{ host: "phind.com" }],
    utmSources: [],
  },
  {
    id: "poe",
    name: "Poe",
    vendor: "Quora",
    kind: "aggregator",
    referrers: [{ host: "poe.com" }],
    utmSources: [],
  },
  {
    id: "huggingchat",
    name: "HuggingChat",
    vendor: "Hugging Face",
    kind: "aggregator",
    referrers: [{ host: "huggingface.co", pathPrefix: "/chat" }],
    utmSources: [],
    notes: "huggingface.co is shared with non-chat pages, so this only matches when the full referrer URL is available.",
  },
];
