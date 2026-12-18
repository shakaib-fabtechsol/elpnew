import { useEffect, useMemo, useState } from "react";
import { FileDown, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ExcelIcon from "@/components/shared/ExcelIcon";
import { LoadError } from "@/components/shared/TableStates";
import { fetchAll } from "@/lib/api/client";
import { dashboardApi } from "@/lib/api/modules/dashboard";
import { notify } from "@/lib/api/notice";
import { DEPARTMENTS } from "@/lib/constants";
import { firmDisplayName, useFirm } from "@/lib/firm/context";
import { useLanguage } from "@/lib/language/context";
import { useSavedFilters } from "@/lib/preferences";
import { useAssets } from "@/lib/assets/context";
import { useLeases } from "@/lib/leases/context";
import { useTaxes } from "@/lib/taxes/context";
import { cn } from "@/lib/utils";
import { useFirmLogoUrl } from "@/components/shared/SidebarLogos";
import { DASHBOARD_CATEGORIES, DEFAULT_CATEGORY, TONE } from "./categories";
import CategoryView from "./CategoryView";
import { exportExcel, exportPdf } from "./exportReport";
import { PERIODS, periodRange, rangeLabel } from "./period";
import { SAMPLE_CATEGORIES, buildSampleCategory } from "./sampleCategories";

/**
 * The Firm Dashboard (Part III): management's view of the firm's legal,
 * administrative and financial performance.
 *
 * Ten category cards in two rows of five, Cases chosen by default; only the
 * chosen category is shown under them. The filters (branch, period, and
 * client, department or employee where the category uses them) apply to
 * every figure, chart, table and export of that category alike, and every
 * period figure is compared with the period before (10.3, 10.4).
 */
const ALL = "all";
const INITIAL = { branch: ALL, period: "quarter", from: "", to: "", client: ALL, department: ALL, employee: ALL };

export default function FirmDashboard() {
  const { branches = [], firmInfo } = useFirm();
  const { language } = useLanguage();
  // The records the sample-data modules hold in this session, so what was
  // added on their pages counts on the dashboard too.
  const { assets } = useAssets();
  const { leases } = useLeases();
  const taxes = useTaxes();
  const logo = useFirmLogoUrl();
  const [filters, setFilters] = useSavedFilters("firm-dashboard", INITIAL);
  const f = { ...INITIAL, ...filters };
  const [selected, setSelected] = useState(DEFAULT_CATEGORY);
  const [allowed, setAllowed] = useState(null);
  const [state, setState] = useState({ status: "loading", data: null });
  const [attempt, setAttempt] = useState(0);
  const [people, setPeople] = useState({ clients: [], employees: [] });

  const category = DASHBOARD_CATEGORIES.find((c) => c.key === selected) || DASHBOARD_CATEGORIES[0];
  const range = useMemo(() => periodRange(f.period, f.from, f.to), [f.period, f.from, f.to]);
  const customIncomplete = f.period === "custom" && (!f.from || !f.to || f.to < f.from);

  // Which server categories this user may open (financial, payroll and
  // confidential figures follow System Permissions, 10.8).
  useEffect(() => {
    dashboardApi
      .categories()
      .then((list) => setAllowed(Object.fromEntries(list.map((c) => [c.key, c]))))
      .catch(() => setAllowed({}));
  }, []);

  const meta = category.source === "server" ? allowed?.[category.key] : SAMPLE_CATEGORIES[category.key];
  const uses = (name) => (meta?.filters || []).includes(name);
  const locked = category.source === "server" && allowed && (!allowed[category.key] || allowed[category.key].allowed === false);

  // The lists the Client and Employee filters choose from, read once when first needed.
  const needsPeople = uses("client") || uses("employee");
  useEffect(() => {
    if (!needsPeople || people.loaded) return;
    Promise.all([fetchAll("clients").catch(() => []), fetchAll("employees").catch(() => [])]).then(([clients, employees]) =>
      setPeople({ loaded: true, clients, employees })
    );
  }, [needsPeople, people.loaded]);

  const branch = f.branch === ALL ? null : branches.find((b) => String(b.id) === String(f.branch)) || null;

  useEffect(() => {
    if (customIncomplete || (category.source === "server" && (allowed === null || locked))) return undefined;
    let live = true;
    const pick = (name, value) => (uses(name) && value !== ALL ? value : undefined);
    if (category.source === "sample") {
      const clientId = pick("client", f.client);
      const client = clientId ? people.clients.find((c) => String(c.id) === String(clientId)) : null;
      const data = buildSampleCategory(
        category.key,
        {
          branch: pick("branch", f.branch) ? branch : null,
          ...range,
          // The sample records name their clients rather than number them.
          client: client ? { id: client.id, name: client.nameEn || client.name } : null,
          department: pick("department", f.department),
          employee: pick("employee", f.employee),
        },
        { assets, leases, vatFilings: taxes.vatFilings, incomeTaxReturns: taxes.incomeTaxReturns }
      );
      setState({
        status: "ready",
        data: {
          ...data,
          title: category.title,
          applied: { ...range, label: rangeLabel(range.from, range.to), previous: { label: rangeLabel(range.previousFrom, range.previousTo) }, branch },
          insights: { engine: "rules", items: data.findings || [] },
          generatedAt: new Date().toISOString(),
        },
      });
      return undefined;
    }
    setState((s) => ({ status: "loading", data: s.data?.category === category.key ? s.data : null }));
    dashboardApi
      .category(category.key, {
        period: f.period,
        from: f.period === "custom" ? f.from : undefined,
        to: f.period === "custom" ? f.to : undefined,
        branch: pick("branch", f.branch),
        client: pick("client", f.client),
        department: pick("department", f.department),
        employee: pick("employee", f.employee),
      })
      .then((data) => live && setState({ status: "ready", data }))
      .catch(() => live && setState({ status: "failed", data: null }));
    return () => {
      live = false;
    };
    // The filters' values, the category and a retry decide it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category.key, allowed, locked, customIncomplete, f.branch, f.period, f.from, f.to, f.client, f.department, f.employee, attempt, assets, leases, taxes, people.clients]);

  const set = (name, value) => setFilters((prev) => ({ ...INITIAL, ...prev, [name]: value }));

  const report = () => ({
    firmName: firmDisplayName(firmInfo, language) || firmInfo?.nameEn || "SADEED",
    logo,
    category: category.title,
    data: state.data,
    filterLines: [
      "Branch: " + (branch ? branch.name : "All Branches"),
      "Period: " + rangeLabel(range.from, range.to) + " (compared with " + rangeLabel(range.previousFrom, range.previousTo) + ")",
      uses("client") && f.client !== ALL ? "Client: " + (people.clients.find((c) => String(c.id) === String(f.client))?.nameEn || f.client) : null,
      uses("department") && f.department !== ALL ? "Department: " + f.department : null,
      uses("employee") && f.employee !== ALL ? "Employee: " + (people.employees.find((e) => String(e.id) === String(f.employee))?.name || f.employee) : null,
    ].filter(Boolean),
  });

  const runExport = async (kind) => {
    try {
      if (kind === "pdf") await exportPdf(report());
      else exportExcel(report());
    } catch {
      notify("The report could not be made. Please try again.", "error");
    }
  };

  const ready = state.status === "ready" && state.data;

  return (
    <div className="space-y-5">
      {/* Filters (10.3): branch and period always; client, department and
          employee only where the chosen category is worked out by them. */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-container-border bg-card p-3">
        <FilterSelect id="dash-branch" label="Branch" value={String(f.branch)} onChange={(v) => set("branch", v)} disabled={!uses("branch")}>
          <SelectItem value={ALL}>All Branches</SelectItem>
          {branches.map((b) => (
            <SelectItem key={b.id} value={String(b.id)}>
              {b.name}
            </SelectItem>
          ))}
        </FilterSelect>
        <FilterSelect id="dash-period" label="Period" value={f.period} onChange={(v) => set("period", v)}>
          {PERIODS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </FilterSelect>
        {f.period === "custom" && (
          <>
            <div className="flex min-w-[150px] flex-col gap-1">
              <Label htmlFor="dash-from" className="text-xs font-semibold text-muted-foreground">From</Label>
              <Input id="dash-from" type="date" value={f.from} onChange={(e) => set("from", e.target.value)} className="h-10" />
            </div>
            <div className="flex min-w-[150px] flex-col gap-1">
              <Label htmlFor="dash-to" className="text-xs font-semibold text-muted-foreground">To</Label>
              <Input id="dash-to" type="date" value={f.to} min={f.from || undefined} onChange={(e) => set("to", e.target.value)} className="h-10" />
            </div>
          </>
        )}
        {uses("client") && (
          <FilterSelect id="dash-client" label="Client" value={String(f.client)} onChange={(v) => set("client", v)}>
            <SelectItem value={ALL}>All Clients</SelectItem>
            {people.clients.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.nameEn || c.name || c.clientNo}
              </SelectItem>
            ))}
          </FilterSelect>
        )}
        {uses("department") && (
          <FilterSelect id="dash-department" label="Department" value={String(f.department)} onChange={(v) => set("department", v)}>
            <SelectItem value={ALL}>All Departments</SelectItem>
            {DEPARTMENTS.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </FilterSelect>
        )}
        {uses("employee") && (
          <FilterSelect id="dash-employee" label="Employee" value={String(f.employee)} onChange={(v) => set("employee", v)}>
            <SelectItem value={ALL}>All Employees</SelectItem>
            {people.employees.map((e) => (
              <SelectItem key={e.id} value={String(e.id)}>
                {e.name}
              </SelectItem>
            ))}
          </FilterSelect>
        )}
        <div className="ms-auto flex gap-2">
          <Button type="button" variant="outline" onClick={() => runExport("pdf")} disabled={!ready}>
            <FileDown className="me-1.5 size-4" aria-hidden="true" />
            PDF
          </Button>
          <Button type="button" variant="outline" onClick={() => runExport("excel")} disabled={!ready}>
            <ExcelIcon className="me-1.5 size-4" />
            Excel
          </Button>
        </div>
      </div>

      {/* The ten categories (10): two rows of five; only the chosen one shows below. */}
      <div role="tablist" aria-label="Dashboard categories" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {DASHBOARD_CATEGORIES.map((c) => {
          const on = c.key === category.key;
          const tone = TONE[c.tone];
          const Icon = c.icon;
          const closed = c.source === "server" && allowed && allowed[c.key]?.allowed === false;
          return (
            <button
              key={c.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSelected(c.key)}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? cn(tone.tint, "border-primary shadow-sm ring-1", tone.ring) : "border-container-border bg-card hover:bg-slate-50"
              )}
            >
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", on ? "bg-white" : tone.tint, tone.ink)}>
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-bold text-primary">
                  {c.title}
                  {closed && <Lock className="size-3.5 text-muted-foreground" aria-label="Not open to you" />}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{c.note}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" aria-label={category.title} className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-primary">{category.title}</h2>
          {!customIncomplete && (
            <p className="text-xs text-muted-foreground">
              Balances as of today · Activity {rangeLabel(range.from, range.to)}, compared with {rangeLabel(range.previousFrom, range.previousTo)}
              {branch ? " · " + branch.name : " · All Branches"}
            </p>
          )}
        </div>
        {customIncomplete ? (
          <p className="rounded-xl border border-container-border bg-card py-10 text-center text-sm text-muted-foreground">
            Choose the start and end dates of the period.
          </p>
        ) : locked ? (
          <p className="flex items-center justify-center gap-2 rounded-xl border border-container-border bg-card py-10 text-center text-sm text-muted-foreground">
            <Lock className="size-4" aria-hidden="true" />
            This part of the dashboard is not open to you. Access follows System Permissions.
          </p>
        ) : state.status === "failed" ? (
          <div className="rounded-xl border border-container-border bg-card">
            <LoadError label={category.title.toLowerCase() + " figures"} onRetry={() => setAttempt((n) => n + 1)} />
          </div>
        ) : ready ? (
          <div className={cn(state.status === "loading" && "opacity-60 transition-opacity")}>
            <CategoryView data={state.data} tone={category.tone} />
          </div>
        ) : (
          <Skeleton />
        )}
      </div>
    </div>
  );
}

function FilterSelect({ id, label, value, onChange, disabled, children }) {
  return (
    <div className="flex min-w-[170px] flex-1 flex-col gap-1 sm:flex-none">
      <Label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="h-10">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

/** The standard loading state: the category's shape, greyed, while its figures come. */
function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading figures">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-64 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
