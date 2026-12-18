import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Info, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import Chart from "./Charts";
import { changeOf, formatValue, hrefOf } from "./format";
import { longDate } from "./period";

/**
 * One category of the Firm Dashboard, in the layout of design option A
 * (analytics grid): its figures, then its charts, then its tables beside
 * the AI insights. Whatever the category, the parts come in the same shape
 * from the server (or the module's sample data), so a later change of
 * layout touches this file only.
 */

const CHANGE_TONE = {
  good: "bg-emerald-50 text-emerald-700",
  bad: "bg-red-50 text-red-700",
  neutral: "bg-slate-100 text-slate-600",
};

function Kpi({ kpi, applied }) {
  const change = changeOf(kpi);
  const href = hrefOf(kpi.link);
  const Box = href ? Link : "div";
  return (
    <Box
      to={href || undefined}
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border border-container-border bg-card p-4 transition-colors",
        href && "hover:border-primary/40 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        kpi.tone === "bad" && "border-red-200"
      )}
    >
      <span className="flex items-start justify-between gap-2 text-xs font-semibold text-muted-foreground">
        {kpi.label}
        {href && <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />}
      </span>
      <span className={cn("numeric-value text-2xl font-bold", kpi.tone === "bad" ? "text-red-700" : "text-primary")}>
        {formatValue(kpi.value, kpi.format)}
      </span>
      {change ? (
        <span className={cn("self-start rounded-full px-2 py-0.5 text-xs font-semibold", CHANGE_TONE[change.tone])}>
          {change.text} <span className="font-normal">vs {change.previous}</span>
        </span>
      ) : null}
      <span className="text-[11px] text-muted-foreground">
        {kpi.kind === "balance" ? "Balance as of " + longDate(applied?.asOf) : "In the selected period"}
      </span>
    </Box>
  );
}

function Table({ table }) {
  const all = hrefOf(table.link);
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-container-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-primary">{table.title}</h3>
        {all && (
          <Link to={all} className="text-sm font-semibold text-record-link hover:underline">
            View all
          </Link>
        )}
      </div>
      {table.rows?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b bg-secondary/60 text-start text-primary">
                {table.columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("p-2.5 font-semibold", c.format && c.format !== "text" ? "text-end" : "text-start")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => {
                const href = hrefOf(row.link);
                return (
                  <tr key={row.id ?? i} className="border-b last:border-0">
                    {table.columns.map((c, ci) => {
                      const content = c.format ? formatValue(row[c.key], c.format) : row[c.key] ?? "–";
                      return (
                        <td key={c.key} className={cn("p-2.5", c.format && c.format !== "text" ? "numeric-value text-end" : "text-start")}>
                          {ci === 0 && href ? (
                            <Link to={href} className="font-semibold text-record-link hover:underline">
                              {content}
                            </Link>
                          ) : (
                            content
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing to show for these filters.</p>
      )}
    </section>
  );
}

const LEVEL = {
  risk: { label: "Risk", className: "bg-red-50 text-red-700" },
  attention: { label: "Attention", className: "bg-orange-50 text-orange-700" },
  watch: { label: "Watch", className: "bg-blue-50 text-blue-700" },
};

function InsightsPanel({ insights, sample }) {
  const items = insights?.items || [];
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-container-border bg-card p-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
        <Sparkles className="size-4" aria-hidden="true" />
        AI Insights
      </h3>
      {items.length ? (
        <ul className="space-y-3">
          {items.map((item, i) => {
            const level = LEVEL[item.level] || LEVEL.watch;
            const href = hrefOf(item.link);
            return (
              <li key={i} className="flex flex-col gap-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                <span className={cn("self-start rounded-full px-2 py-0.5 text-[11px] font-bold", level.className)}>{level.label}</span>
                <span className="text-sm leading-snug text-primary">{item.text}</span>
                {href && (
                  <Link to={href} className="text-xs font-semibold text-record-link hover:underline">
                    Open the records
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing needs attention for these filters.</p>
      )}
      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
        {sample
          ? "Found by fixed rules in the module's sample data."
          : insights?.note || (insights?.engine === "rules" ? "Found by fixed rules in SADEED records." : "Written by AI from SADEED records only; each links to the records it is based on.")}
      </p>
    </section>
  );
}

export default function CategoryView({ data }) {
  const { kpis = [], charts = [], tables = [], insights, applied, sample } = data;
  if (!kpis.length && !charts.length && !tables.length) {
    return <p className="rounded-xl border border-container-border bg-card py-10 text-center text-sm text-muted-foreground">No records match these filters.</p>;
  }
  return (
    <div className="space-y-4">
      {sample && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          Sample data: these figures come from the module's sample records until it keeps its records in SADEED.
        </p>
      )}
      {kpis.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {kpis.map((kpi) => (
            <Kpi key={kpi.key} kpi={kpi} applied={applied} />
          ))}
        </div>
      )}
      {charts.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {charts.map((chart) => (
            <Chart key={chart.key} chart={chart} />
          ))}
        </div>
      )}
      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {tables.map((table) => (
            <Table key={table.key} table={table} />
          ))}
        </div>
        <InsightsPanel insights={insights} sample={sample} />
      </div>
    </div>
  );
}
