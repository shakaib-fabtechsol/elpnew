import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  CircleCheck,
  Coins,
  Database,
  Info,
  Landmark,
  LayoutGrid,
  LineChart,
  Wallet,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { Bone } from "@/components/shared/TableStates";
import { LoadError } from "@/components/shared/TableStates";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { bankingApi } from "@/lib/api/modules/banking";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { dateTime, monthLabel, useLoad } from "./shared";

/** This month and the eleven before it, as the period picker offers them. */
function monthOptions() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const name = monthLabel(ym);
    return { value: ym, label: i === 0 ? "This Month (" + name + ")" : i === 1 ? "Last Month (" + name + ")" : name };
  });
}

/** How comfortably income covers operating expenses. */
const coverageOf = (ratio) =>
  ratio === null
    ? { label: "No Expenses Recorded", tone: "slate" }
    : ratio >= 120
      ? { label: "Healthy Coverage", tone: "green" }
      : ratio >= 100
        ? { label: "Tight Coverage", tone: "amber" }
        : { label: "Low Coverage", tone: "red" };

const PILL = {
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
  slate: "bg-slate-100 text-slate-600",
};
const BAR = { green: "bg-emerald-600", amber: "bg-amber-500", red: "bg-red-600", slate: "bg-slate-400" };

/** The chart's two series, in the sheet's colours: navy income, light blue expenses. */
const SERIES = [
  { key: "income", label: "Income", color: "#1E3A5F" },
  { key: "expenses", label: "Expenses", color: "#93C5EC" },
];

/** Round steps for the value axis. */
function axisTicks(max) {
  const raw = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
  return Array.from({ length: 5 }, (_, i) => i * step);
}

/** Income against expenses, month by month: grouped bars or two lines, one axis. */
function IncomeExpensesChart({ rows, mode }) {
  const [hover, setHover] = useState(null);
  const width = 760;
  const height = 240;
  const pad = { top: 16, right: 12, bottom: 28, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const ticks = axisTicks(Math.max(...rows.flatMap((r) => [r.income, r.expenses]), 0));
  const top = ticks[ticks.length - 1];
  const y = (v) => pad.top + plotH - (v / top) * plotH;
  const band = plotW / rows.length;
  const barW = Math.min(40, band / 3);
  const cx = (i) => pad.left + band * i + band / 2;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Income and expenses by month">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#E2E8F0" strokeWidth="1" />
            <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">
              {amountValue(t, 0)}
            </text>
          </g>
        ))}
        {rows.map((row, i) => (
          <g key={row.month} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill={hover === i ? "#EDF5FC" : "transparent"} />
            {mode === "bar" &&
              SERIES.map((s, k) => {
                const value = row[s.key];
                const x = cx(i) - barW - 1 + k * (barW + 2);
                const h = Math.max(plotH - (y(value) - pad.top), value ? 2 : 0);
                return (
                  <g key={s.key}>
                    <rect x={x} y={y(value)} width={barW} height={h} rx="4" fill={s.color} />
                    {value > 0 && (
                      <text x={x + barW / 2} y={y(value) - 4} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                        {amountValue(value, 0)}
                      </text>
                    )}
                  </g>
                );
              })}
            <text x={cx(i)} y={height - 8} textAnchor="middle" className="fill-slate-600 text-[12px] font-medium">
              {monthLabel(row.month)}
            </text>
          </g>
        ))}
        {mode === "line" &&
          SERIES.map((s) => (
            <g key={s.key}>
              <polyline
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                points={rows.map((r, i) => cx(i) + "," + y(r[s.key])).join(" ")}
              />
              {rows.map((r, i) => (
                <circle key={i} cx={cx(i)} cy={y(r[s.key])} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />
              ))}
            </g>
          ))}
        <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} stroke="#94A3B8" strokeWidth="1" />
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-md border border-container-border bg-white px-3 py-2 text-xs shadow-md"
          style={{ left: (cx(hover) / width) * 100 + "%" }}
        >
          <p className="mb-1 font-semibold text-primary">{monthLabel(rows[hover].month)}</p>
          {SERIES.map((s) => (
            <p key={s.key} className="flex items-center gap-2 whitespace-nowrap">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.label}: <span className="font-semibold">{money(rows[hover][s.key])}</span>
            </p>
          ))}
        </div>
      )}
      <div className="mt-2 flex justify-center gap-6 text-sm text-primary">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-2">
            <span className="size-3 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function BankingDashboard() {
  const navigate = useNavigate();
  const months = useMemo(() => monthOptions(), []);
  const [month, setMonth] = useState(months[0].value);
  const [span, setSpan] = useState("6");
  const [mode, setMode] = useState("bar");
  const { data, status, reload } = useLoad(() => bankingApi.dashboard(month, span), [month, span]);
  const loading = status === "loading" && !data;
  const isThisMonth = month === months[0].value;
  const coverage = coverageOf(data?.coverage ?? null);

  return (
    <>
      <PageHeader
        icon={LayoutGrid}
        title="Banking Dashboard"
        note="Financial overview, bank balances and key indicators for the law firm."
        action={
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="h-10 w-56 bg-white" aria-label="Period">
              <CalendarDays className="size-4 text-primary" aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {status === "failed" && !data ? (
        <Card className="p-6">
          <LoadError label="the banking figures" onRetry={reload} />
        </Card>
      ) : (
        <>
          <StatCards count={5}>
            <StatCard
              compact
              icon={Landmark}
              tone="blue"
              label="Total Bank Balance (OMR)"
              value={data ? amountValue(data.balance.total) : ""}
              status={loading ? "loading" : "ready"}
              onClick={() => navigate("/banking/accounts")}
              tiles={
                data && [
                  { label: "Firm Funds (Operating)", value: amountValue(data.balance.firm) },
                  { label: "Client Funds (Held)", value: amountValue(data.balance.client) },
                ]
              }
              note={data && { text: data.balance.accounts + " Bank Accounts", tone: "blue" }}
            />
            <StatCard
              compact
              icon={ArrowDown}
              tone="green"
              label={(isThisMonth ? "Income This Month" : "Income " + monthLabel(month)) + " (OMR)"}
              value={data ? amountValue(data.income) : ""}
              status={loading ? "loading" : "ready"}
              onClick={() => navigate("/banking/transactions")}
            />
            <StatCard
              compact
              icon={ArrowUp}
              tone="red"
              label={(isThisMonth ? "Expenses This Month" : "Expenses " + monthLabel(month)) + " (OMR)"}
              value={data ? amountValue(data.expenses) : ""}
              status={loading ? "loading" : "ready"}
              onClick={() => navigate("/banking/transactions")}
            />
            <StatCard
              compact
              icon={Database}
              tone="purple"
              label="Net Operating Cash Flow (OMR)"
              value={data ? amountValue(data.net) : ""}
              status={loading ? "loading" : "ready"}
              note={{ text: "Income – Expenses", tone: "purple" }}
            />
            <StatCard
              compact
              icon={CircleCheck}
              tone="amber"
              label="Reconciliation Status"
              value={data ? data.reconciliation.reconciled + " of " + data.reconciliation.accounts : ""}
              status={loading ? "loading" : "ready"}
              onClick={() => navigate("/banking/transactions")}
              note={
                data && {
                  text: data.reconciliation.attention + " Requires Attention",
                  tone: data.reconciliation.attention ? "red" : "green",
                }
              }
            />
          </StatCards>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="flex flex-col gap-4 rounded-xl border-container-border p-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="flex items-center gap-2 text-lg font-bold text-primary">
                  Operating Coverage Ratio
                  <Info className="size-4 text-primary/60" aria-label="Income divided by operating expenses for the period" />
                </p>
                {loading ? (
                  <Bone className="h-10 w-28" />
                ) : (
                  <p className={cn("text-4xl font-bold", data?.coverage === null ? "text-primary" : coverage.tone === "green" ? "text-emerald-700" : coverage.tone === "amber" ? "text-amber-600" : "text-red-600")}>
                    {data?.coverage === null ? "–" : Math.round(data.coverage) + "%"}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">Income ÷ Operating Expenses</p>
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold", PILL[coverage.tone])}>
                  <CircleCheck className="size-4" aria-hidden="true" />
                  {coverage.label}
                </span>
              </div>
              <div className="flex-1 space-y-3 border-container-border sm:border-s sm:ps-5">
                {[
                  ["Income", data?.income],
                  ["Expenses", data?.expenses],
                ].map(([label, value]) => (
                  <p key={label} className="flex items-center gap-2 text-sm">
                    <Coins className="size-4 text-primary/70" aria-hidden="true" />
                    <span className="w-20 text-muted-foreground">{label}:</span>
                    <span className="font-semibold text-primary">{value === undefined ? "–" : money(value)}</span>
                  </p>
                ))}
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div
                    className={cn("h-full rounded-full", BAR[coverage.tone])}
                    style={{ width: Math.min(100, ((data?.coverage || 0) / 180) * 100) + "%" }}
                  />
                </div>
              </div>
            </Card>

            <Card className="flex flex-col gap-4 rounded-xl border-container-border p-5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="flex items-center gap-2 text-lg font-bold text-primary">
                  Cash Runway
                  <Info className="size-4 text-primary/60" aria-label="Available firm funds divided by average monthly operating expenses" />
                </p>
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <CalendarDays className="size-6" aria-hidden="true" />
                  </span>
                  {loading ? (
                    <Bone className="h-9 w-32" />
                  ) : (
                    <p className="text-3xl font-bold text-primary">
                      {data?.runway.months === null ? "–" : data.runway.months.toFixed(2) + " Months"}
                    </p>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Based on available firm funds and average monthly operating expenses.
                </p>
              </div>
              <div className="flex-1 space-y-3 border-container-border text-sm sm:border-s sm:ps-5">
                <p className="flex items-start gap-2">
                  <Wallet className="mt-0.5 size-4 shrink-0 text-primary/70" aria-hidden="true" />
                  <span>
                    <span className="block text-muted-foreground">Available Operating Cash (Firm Funds):</span>
                    <span className="font-semibold text-primary">{data ? money(data.runway.firmFunds) : "–"}</span>
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <Database className="mt-0.5 size-4 shrink-0 text-primary/70" aria-hidden="true" />
                  <span>
                    <span className="block text-muted-foreground">Average Monthly Expenses:</span>
                    <span className="font-semibold text-primary">{data ? money(data.runway.averageExpenses) : "–"}</span>
                  </span>
                </p>
              </div>
            </Card>
          </div>

          <Card className="rounded-xl border-container-border p-5">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold text-primary">Income vs. Expenses</p>
                <p className="text-sm text-muted-foreground">
                  Last {span} Months ({"OMR"}) <span className="px-2 text-container-border">|</span> Excludes court fees &amp; recoverable expenses
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Select value={span} onValueChange={setSpan}>
                  <SelectTrigger className="h-9 w-36 bg-white" aria-label="Months shown">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["3", "6", "12"].map((n) => (
                      <SelectItem key={n} value={n}>
                        Last {n} Months
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex overflow-hidden rounded-md border border-container-border" role="group" aria-label="Chart type">
                  {[
                    ["bar", BarChart3, "Bar chart"],
                    ["line", LineChart, "Line chart"],
                  ].map((spec) => {
                    const [key, Icon, label] = spec;
                    return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={mode === key}
                      title={label}
                      onClick={() => setMode(key)}
                      className={cn("flex h-9 w-11 items-center justify-center", mode === key ? "bg-primary text-primary-foreground" : "bg-white text-primary hover:bg-menu-hover")}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      <span className="sr-only">{label}</span>
                    </button>
                    );
                  })}
                </div>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <CalendarDays className="size-4" aria-hidden="true" />
                  Updated: {data ? dateTime(data.updatedAt) : "–"}
                </p>
              </div>
            </div>
            {loading ? <Bone className="h-60 w-full" /> : data && <IncomeExpensesChart rows={data.chart} mode={mode} />}
          </Card>
        </>
      )}
    </>
  );
}
