import { sources as defaultSources, type AiSource } from "./sources.ts";

export interface Ga4RegexOptions {
  sources?: readonly AiSource[];
  /**
   * Split the pattern into several regexes no longer than this, to OR together as separate
   * conditions, if GA4 rejects one long pattern. Default: one regex.
   */
  maxLength?: number;
}

export interface Ga4RegexResult {
  /** One or more RE2-compatible patterns for "Session source matches regex". OR them together. */
  patterns: string[];
  /** Rules that cannot be expressed on session source (it holds only the host, never the path). */
  skipped: { id: string; rule: string }[];
}

/**
 * Build regexes for a GA4 custom channel group ("Session source" matches regex).
 * Patterns are anchored and match a host or any of its subdomains, so they behave the same
 * whether GA4 applies them as a full or partial match.
 */
export function ga4SourceRegex(options: Ga4RegexOptions = {}): Ga4RegexResult {
  const list = options.sources ?? defaultSources;
  const values = new Set<string>();
  const skipped: Ga4RegexResult["skipped"] = [];

  for (const s of list) {
    for (const r of s.referrers) {
      if (r.pathPrefix) skipped.push({ id: s.id, rule: `${r.host}${r.pathPrefix}` });
      else values.add(r.host);
    }
    for (const u of s.utmSources) values.add(u);
  }

  const alternatives = [...values].sort().map(escapeRegex);
  const wrap = (alts: string[]) => `^(.*\\.)?(${alts.join("|")})$`;

  const max = options.maxLength;
  if (!max) return { patterns: [wrap(alternatives)], skipped };

  const patterns: string[] = [];
  let current: string[] = [];
  for (const alt of alternatives) {
    const next = [...current, alt];
    if (current.length > 0 && wrap(next).length > max) {
      patterns.push(wrap(current));
      current = [alt];
    } else {
      current = next;
    }
  }
  if (current.length) patterns.push(wrap(current));
  const tooLong = patterns.find((p) => p.length > max);
  if (tooLong) throw new RangeError(`maxLength ${max} is shorter than a single entry: ${tooLong}`);
  return { patterns, skipped };
}

/** Step-by-step GA4 setup text for the generated regex. */
export function ga4Instructions(result: Ga4RegexResult = ga4SourceRegex()): string {
  const lines = [
    "GA4 → Admin → Data display → Channel groups → Create new channel group",
    "  1. Add a channel named \"AI assistants\".",
    "  2. Condition: Session source  matches regex  (one condition per pattern, joined with OR):",
    ...result.patterns.map((p) => `       ${p}`),
    "  3. Drag \"AI assistants\" ABOVE \"Referral\" and \"Organic Search\" (rules are evaluated top-down).",
    "  4. Save. The group applies to historical data too; use it in Reports → Acquisition → Traffic acquisition.",
  ];
  if (result.skipped.length) {
    lines.push("", "Not expressible on session source (host only); they match only when the full referrer URL is available (snippet, logs):");
    for (const s of result.skipped) lines.push(`  - ${s.id}: ${s.rule}`);
  }
  return lines.join("\n");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
