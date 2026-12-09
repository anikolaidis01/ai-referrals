import { classify, type ClassifyOptions } from "./classify.ts";

export interface LogEntry {
  /** Request target, e.g. "/pricing?utm_source=chatgpt.com". */
  url: string;
  /** Referer header value, or null when absent ("-"). */
  referrer: string | null;
  status: number;
}

// Apache/Nginx "combined" format:
// 1.2.3.4 - - [09/Dec/2026:10:00:00 +0000] "GET /path HTTP/1.1" 200 512 "https://chatgpt.com/" "Mozilla/5.0 ..."
const COMBINED = /^\S+ \S+ \S+ \[[^\]]*\] "(?:[A-Z]+ )?((?:[^"\\ ]|\\.)*)(?: [^"]*)?" (\d{3}) \S+ "((?:[^"\\]|\\.)*)"/;

/** Parse one combined-format log line. Returns null for lines in another format. */
export function parseCombinedLine(line: string): LogEntry | null {
  const m = COMBINED.exec(line);
  if (!m) return null;
  const referrer = unescape(m[3]!);
  return { url: unescape(m[1]!), status: Number(m[2]), referrer: referrer && referrer !== "-" ? referrer : null };
}

export interface LogSummary {
  /** Lines read. */
  lines: number;
  /** Lines that were not combined-format and were skipped. */
  unparsed: number;
  /** Requests attributed to an AI assistant. */
  aiRequests: number;
  /** Per assistant: request count and the most common landing paths. */
  bySource: { id: string; name: string; requests: number; topPaths: { path: string; requests: number }[] }[];
}

export interface SummariseOptions extends ClassifyOptions {
  /** How many landing paths to keep per source. Default 5. */
  topPaths?: number;
  /** Count only successful page requests (2xx/3xx). Default true. */
  successOnly?: boolean;
}

/** Summarise AI-referred requests from combined-format log lines. */
export async function summariseLog(lines: Iterable<string> | AsyncIterable<string>, options: SummariseOptions = {}): Promise<LogSummary> {
  const { topPaths = 5, successOnly = true } = options;
  const counts = new Map<string, { name: string; requests: number; paths: Map<string, number> }>();
  let total = 0;
  let unparsed = 0;
  let ai = 0;

  for await (const line of lines) {
    if (!line.trim()) continue;
    total++;
    const entry = parseCombinedLine(line);
    if (!entry) {
      unparsed++;
      continue;
    }
    if (successOnly && (entry.status < 200 || entry.status >= 400)) continue;
    const match = classify({ referrer: entry.referrer, url: entry.url }, options);
    if (!match) continue;
    ai++;
    const bucket = counts.get(match.source.id) ?? { name: match.source.name, requests: 0, paths: new Map<string, number>() };
    bucket.requests++;
    const path = entry.url.split("?")[0] || "/";
    bucket.paths.set(path, (bucket.paths.get(path) ?? 0) + 1);
    counts.set(match.source.id, bucket);
  }

  const bySource = [...counts.entries()]
    .map(([id, b]) => ({
      id,
      name: b.name,
      requests: b.requests,
      topPaths: [...b.paths.entries()]
        .sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0]))
        .slice(0, topPaths)
        .map(([path, requests]) => ({ path, requests })),
    }))
    .sort((a, z) => z.requests - a.requests || a.id.localeCompare(z.id));

  return { lines: total, unparsed, aiRequests: ai, bySource };
}

function unescape(value: string): string {
  return value.replace(/\\(.)/g, "$1");
}
