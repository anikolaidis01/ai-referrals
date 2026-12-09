#!/usr/bin/env node
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { classify } from "./classify.ts";
import { ga4Instructions, ga4SourceRegex } from "./ga4.ts";
import { summariseLog } from "./logs.ts";
import { buildSnippet } from "./snippet.ts";
import { sources } from "./sources.ts";

const HELP = `ai-referrals — detect visitors who arrive from AI assistants

Usage:
  ai-referrals list [--json]                  List known AI sources
  ai-referrals classify <referrer|url>...     Classify referrers, hosts or landing URLs
  ai-referrals ga4 [--max-length N] [--json]  GA4 channel-group regex and setup steps
  ai-referrals snippet                        Print the browser snippet
  ai-referrals logs [file...] [--json]        Summarise AI referrals in combined-format
                                              access logs (reads stdin without files)
`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      "max-length": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, ...rest] = positionals;
  const out = (v: unknown) => process.stdout.write((typeof v === "string" ? v : JSON.stringify(v, null, 2)) + "\n");

  if (values.help || !command) {
    out(HELP);
    return command || values.help ? 0 : 1;
  }

  switch (command) {
    case "list": {
      if (values.json) return out(sources), 0;
      for (const s of sources) {
        const hosts = s.referrers.map((r) => r.host + (r.pathPrefix ?? "")).join(", ");
        const utm = s.utmSources.length ? `  utm_source: ${s.utmSources.join(", ")}` : "";
        out(`${s.id.padEnd(12)} ${s.name.padEnd(18)} ${hosts}${utm}`);
      }
      return 0;
    }
    case "classify": {
      if (!rest.length) throw new UsageError("classify needs at least one referrer, host or URL");
      const results = rest.map((input) => {
        const m = /[?&]utm_source=/.test(input) ? classify({ url: input }) : classify({ referrer: input });
        return { input, source: m?.source.id ?? null, via: m?.via ?? null };
      });
      if (values.json) return out(results), 0;
      for (const r of results) out(`${r.input}\t${r.source ? `${r.source} (${r.via})` : "-"}`);
      return results.every((r) => r.source) ? 0 : 2;
    }
    case "ga4": {
      const raw = values["max-length"];
      const maxLength = raw === undefined ? undefined : Number(raw);
      if (maxLength !== undefined && (!Number.isInteger(maxLength) || maxLength <= 0)) throw new UsageError("--max-length must be a positive integer");
      const result = ga4SourceRegex({ maxLength });
      out(values.json ? result : ga4Instructions(result));
      return 0;
    }
    case "snippet":
      process.stdout.write(buildSnippet());
      return 0;
    case "logs": {
      const summary = await summariseLog(readLines(rest));
      if (values.json) return out(summary), 0;
      out(`${summary.aiRequests} AI-referred requests in ${summary.lines} lines${summary.unparsed ? ` (${summary.unparsed} not in combined format, skipped)` : ""}`);
      for (const s of summary.bySource) {
        out(`\n${s.name} — ${s.requests}`);
        for (const p of s.topPaths) out(`  ${String(p.requests).padStart(6)}  ${p.path}`);
      }
      return 0;
    }
    default:
      throw new UsageError(`unknown command: ${command}`);
  }
}

async function* readLines(files: string[]): AsyncGenerator<string> {
  const streams = files.length ? files.map((f) => createReadStream(f)) : [process.stdin];
  for (const input of streams) {
    for await (const line of createInterface({ input, crlfDelay: Infinity })) yield line;
  }
}

class UsageError extends Error {}

main(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (err: unknown) => {
    process.stderr.write(`ai-referrals: ${err instanceof Error ? err.message : String(err)}\n`);
    if (err instanceof UsageError) process.stderr.write(`\n${HELP}`);
    process.exitCode = 1;
  },
);
