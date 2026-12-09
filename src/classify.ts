import { sources as defaultSources, type AiSource } from "./sources.ts";

export interface ClassifyInput {
  /** The referrer: a full URL (`document.referrer`, a log line's Referer) or a bare host (a GA4 "session source" value). */
  referrer?: string | null;
  /** The landing page URL. Its `utm_source` query parameter is checked. */
  url?: string | URL | null;
  /** An explicit `utm_source` value. Takes precedence over the one in `url`. */
  utmSource?: string | null;
}

export interface Match {
  source: AiSource;
  /** Which signal identified the visit. */
  via: "utm_source" | "referrer";
}

export interface ClassifyOptions {
  /** Use a different source list, e.g. `[...sources, myInternalBot]`. */
  sources?: readonly AiSource[];
}

/**
 * Identify which AI assistant, if any, sent a visit.
 * `utm_source` is checked first because it survives when apps strip the referrer.
 */
export function classify(input: ClassifyInput, options: ClassifyOptions = {}): Match | null {
  const list = options.sources ?? defaultSources;

  const utm = normalise(input.utmSource ?? utmFromUrl(input.url));
  if (utm) {
    const source = matchUtmSource(utm, list);
    if (source) return { source, via: "utm_source" };
  }

  if (input.referrer) {
    const source = matchReferrer(input.referrer, list);
    if (source) return { source, via: "referrer" };
  }

  return null;
}

/** Match a `utm_source` value. Accepts the assistant's own value or one of its hostnames (manual tagging). */
export function matchUtmSource(value: string, list: readonly AiSource[] = defaultSources): AiSource | null {
  const v = normalise(value);
  if (!v) return null;
  for (const s of list) {
    if (s.utmSources.includes(v)) return s;
  }
  for (const s of list) {
    if (s.referrers.some((r) => !r.pathPrefix && r.host === stripWww(v))) return s;
  }
  return null;
}

/** Match a referrer given as a full URL or as a bare hostname. */
export function matchReferrer(referrer: string, list: readonly AiSource[] = defaultSources): AiSource | null {
  const parsed = parseReferrer(referrer);
  if (!parsed) return null;
  for (const s of list) {
    for (const r of s.referrers) {
      if (!hostMatches(parsed.host, r.host)) continue;
      if (r.pathPrefix && !pathMatches(parsed.path, r.pathPrefix)) continue;
      return s;
    }
  }
  return null;
}

function hostMatches(host: string, rule: string): boolean {
  return host === rule || host.endsWith(`.${rule}`);
}

function pathMatches(path: string | null, prefix: string): boolean {
  if (path === null) return false;
  return path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`) || path.startsWith(`${prefix}?`);
}

function parseReferrer(raw: string): { host: string; path: string | null } | null {
  const value = raw.trim();
  if (!value || value === "-") return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    try {
      const u = new URL(value);
      if (!u.hostname) return null;
      return { host: u.hostname.toLowerCase().replace(/\.$/, ""), path: u.pathname };
    } catch {
      return null;
    }
  }
  // Bare host, optionally with a path: "chatgpt.com", "bing.com/chat".
  const slash = value.indexOf("/");
  const host = (slash === -1 ? value : value.slice(0, slash)).toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  return { host, path: slash === -1 ? null : value.slice(slash) };
}

function utmFromUrl(url: string | URL | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = typeof url === "string" ? new URL(url, "https://example.invalid") : url;
    return u.searchParams.get("utm_source");
  } catch {
    return null;
  }
}

function normalise(value: string | null | undefined): string | null {
  const v = value?.trim().toLowerCase();
  return v ? v : null;
}

function stripWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host;
}
