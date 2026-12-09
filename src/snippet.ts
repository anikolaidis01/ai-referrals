import { sources as defaultSources, type AiSource } from "./sources.ts";

/**
 * Build the browser snippet: a dependency-free script that, on a landing from an AI assistant,
 * pushes one event to the dataLayer (`{ event: "ai_referral", ai_source_id, ai_source_name, ai_match }`)
 * and exposes the result as `window.aiReferral`.
 *
 * Consent: the snippet sets no cookies, uses no storage and makes no network requests. It only
 * reads `document.referrer` and the page URL and writes to the dataLayer, so whatever consumes
 * the dataLayer (GA4 with Consent Mode, GTM consent checks) stays in charge of consent.
 *
 * Options, read from `window.aiReferralsConfig` before the snippet runs:
 *   dataLayerName (default "dataLayer"), eventName (default "ai_referral").
 */
export function buildSnippet(list: readonly AiSource[] = defaultSources): string {
  // Compact table: [id, name, [[host, pathPrefix|""], ...], [utm, ...]]
  const table = list.map((s) => [s.id, s.name, s.referrers.map((r) => [r.host, r.pathPrefix ?? ""]), s.utmSources]);
  return `/*! ai-referrals | MIT | sets no cookies, uses no storage, makes no requests */
(function (w, d) {
  "use strict";
  var S = ${JSON.stringify(table)};
  var cfg = w.aiReferralsConfig || {};
  function hostIs(h, r) { return h === r || h.slice(-(r.length + 1)) === "." + r; }
  function pathIs(p, pre) { return p === pre || p.indexOf(pre + "/") === 0 || p.indexOf(pre + "?") === 0; }
  function find(utm, host, path) {
    var i, j, s, u = (utm || "").replace(/^\\s+|\\s+$/g, "").toLowerCase();
    if (u) {
      for (i = 0; i < S.length; i++) if (S[i][3].indexOf(u) !== -1) return [S[i], "utm_source"];
      var uh = u.indexOf("www.") === 0 ? u.slice(4) : u;
      for (i = 0; i < S.length; i++) for (j = 0; j < S[i][2].length; j++) if (!S[i][2][j][1] && S[i][2][j][0] === uh) return [S[i], "utm_source"];
    }
    if (host) {
      for (i = 0; i < S.length; i++) {
        s = S[i];
        for (j = 0; j < s[2].length; j++) {
          if (!hostIs(host, s[2][j][0])) continue;
          if (s[2][j][1] && !pathIs(path, s[2][j][1])) continue;
          return [s, "referrer"];
        }
      }
    }
    return null;
  }
  var utm = null, host = "", path = "";
  try { utm = new URL(w.location.href).searchParams.get("utm_source"); } catch (e) {}
  try {
    if (d.referrer) {
      var r = new URL(d.referrer);
      if (r.hostname !== w.location.hostname) { host = r.hostname.toLowerCase(); path = r.pathname; }
    }
  } catch (e) {}
  var m = find(utm, host, path);
  w.aiReferral = m ? { id: m[0][0], name: m[0][1], via: m[1] } : null;
  if (!m) return;
  var dl = (w[cfg.dataLayerName || "dataLayer"] = w[cfg.dataLayerName || "dataLayer"] || []);
  dl.push({ event: cfg.eventName || "ai_referral", ai_source_id: m[0][0], ai_source_name: m[0][1], ai_match: m[1] });
})(window, document);
`;
}
