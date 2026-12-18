import { amountValue, CURRENCY } from "@/lib/money";

/** A figure as the dashboard writes it: "1,250.500 OMR", "12.5%", "148". */
export function formatValue(value, format) {
  if (value === null || value === undefined || value === "") return "–";
  const n = Number(value);
  if (format === "money") return amountValue(n) + " " + CURRENCY;
  if (format === "percent") return (Math.round(n * 10) / 10).toLocaleString("en-US") + "%";
  if (typeof value === "number" || !Number.isNaN(n)) return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  return String(value);
}

// Figures where less is better: a rise is shown in red, a fall in green.
const LOWER_IS_BETTER = /expense|overdue|outstanding|pending|missing|expired|unreconciled|inactive|liabilit|withdraw|default|leave/i;

/**
 * The change from the previous period (Part III 10.4): the difference, the
 * percentage where the previous figure was not zero, and whether it is good
 * news. Only "period" figures have one; a balance is as of today.
 */
export function changeOf(kpi) {
  if (kpi.kind !== "period" || kpi.previous === null || kpi.previous === undefined) return null;
  const now = Number(kpi.value) || 0;
  const before = Number(kpi.previous) || 0;
  const diff = now - before;
  const pct = before ? (diff / Math.abs(before)) * 100 : null;
  const better = LOWER_IS_BETTER.test(kpi.key + " " + kpi.label) ? diff < 0 : diff > 0;
  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
  const amount = formatValue(Math.abs(diff), kpi.format);
  return {
    diff,
    text: diff === 0 ? "No change" : sign + amount + (pct === null ? "" : " (" + sign + Math.abs(Math.round(pct * 10) / 10) + "%)"),
    tone: diff === 0 ? "neutral" : better ? "good" : "bad",
    previous: formatValue(before, kpi.format),
  };
}

/** "/clients?status=Active&from=..." for a {to, query} link, with the dashboard's own filters where the link takes them. */
export function hrefOf(link) {
  if (!link?.to) return null;
  const params = new URLSearchParams();
  Object.entries(link.query || {}).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "") return;
    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  });
  const q = params.toString();
  return link.to + (q ? "?" + q : "");
}
