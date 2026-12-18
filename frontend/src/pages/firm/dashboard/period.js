/**
 * The dashboard's period, worked out exactly as the server does
 * (DashboardFilters.php): the current month, quarter or year, or a custom
 * range, and the period of the same kind just before it for comparisons.
 * Used for the labels and for the categories drawn from sample data.
 */

const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const at = (y, m, d) => new Date(y, m, d);
const parse = (s) => {
  const [y, m, d] = String(s).split("-").map(Number);
  return at(y, m - 1, d);
};

export const PERIODS = [
  { value: "month", label: "This Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

export function periodRange(period, customFrom, customTo, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  let from;
  let to;
  let prevFrom;
  let prevTo;
  if (period === "month") {
    from = at(y, m, 1);
    to = at(y, m + 1, 0);
    prevFrom = at(y, m - 1, 1);
    prevTo = at(y, m, 0);
  } else if (period === "year") {
    from = at(y, 0, 1);
    to = at(y, 11, 31);
    prevFrom = at(y - 1, 0, 1);
    prevTo = at(y - 1, 11, 31);
  } else if (period === "custom" && customFrom && customTo) {
    from = parse(customFrom);
    to = parse(customTo);
    const days = Math.round((to - from) / 86400000) + 1;
    prevTo = at(from.getFullYear(), from.getMonth(), from.getDate() - 1);
    prevFrom = at(prevTo.getFullYear(), prevTo.getMonth(), prevTo.getDate() - days + 1);
  } else {
    const q = Math.floor(m / 3) * 3;
    from = at(y, q, 1);
    to = at(y, q + 3, 0);
    prevFrom = at(y, q - 3, 1);
    prevTo = at(y, q, 0);
  }
  const todayStart = at(y, m, today.getDate());
  const asOf = to < todayStart ? to : todayStart;
  return { from: iso(from), to: iso(to), previousFrom: iso(prevFrom), previousTo: iso(prevTo), asOf: iso(asOf) };
}

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "01 Oct 2026" */
export const longDate = (s) => {
  if (!s) return "";
  const d = parse(s);
  return String(d.getDate()).padStart(2, "0") + " " + SHORT[d.getMonth()] + " " + d.getFullYear();
};

export const rangeLabel = (from, to) => longDate(from) + " – " + longDate(to);
