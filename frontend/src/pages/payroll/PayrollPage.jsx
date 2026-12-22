import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeftRight,
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  CircleCheck,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  HandCoins,
  History,
  Info,
  Lock,
  MapPin,
  MinusCircle,
  Paperclip,
  PauseCircle,
  Send,
  ShieldCheck,
  Undo2,
  Unlock,
  Users,
  Wallet,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import DateField from "@/components/shared/DateField";
import FileDrop from "@/components/shared/FileDrop";
import PaperDownload from "@/components/shared/PaperDownload";
import StageTracker from "@/components/shared/StageTracker";
import FilterPanel from "@/components/shared/FilterPanel";
import MonthPicker from "@/components/shared/MonthPicker";
import PageHeader from "@/components/shared/PageHeader";
import ViewLink from "@/components/shared/ViewLink";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { LoadError } from "@/components/shared/TableStates";
import { checkRequired, Field, FORM_DIALOG, FormGrid } from "@/components/shared/formFields";
import { payrollApi } from "@/lib/api/modules/payroll";
import PayrollIntelligence from "./PayrollIntelligence";
import { firmAccounts } from "@/lib/api/modules/clients";
import { attempt, notify } from "@/lib/api/notice";
import { can } from "@/lib/access";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { branchByName, useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";

/**
 * Finance > Payroll: the month's salary for everybody, in one table - what
 * each person earns, what comes off, and what they are paid.
 *
 * Every figure comes from the server, worked out from the records SADEED
 * already holds (the employee's salary and allowances, loans, advances,
 * leave and penalties). A month goes Draft (calculated, recalculated at will)
 * -> Pending Approval (submitted; SADEED does it itself on the 24th and tells
 * management) -> Approved (locked; amendments are approved again) ->
 * Partially Paid / Paid (the bank transfer recorded, all at once or a few at a
 * time; a salary can be held with a reason). The buttons and the fifth card
 * follow the stage and what the person may do.
 *
 * Permissions: System Permissions > Finance > Payroll Run (`salaries`).
 */

const isAdmin = () => CURRENT_USER.role === "admin";
const mayView = () => isAdmin() || can("salaries.view", "salaries.create", "salaries.approve", "salaries.pay");
const mayCalculate = () => isAdmin() || can("salaries.create");
const mayApprove = () => isAdmin() || can("salaries.approve");
const mayPay = () => isAdmin() || can("salaries.pay");
/** Holding a salary is its own permission, apart from paying (Part V 15.3). */
const mayHold = () => isAdmin() || can("salaryHolds.edit");
// Part V 19.17: correcting and exporting are permissions of their own.
const mayCorrect = () => isAdmin() || can("payrollCorrections.edit");
const mayExport = () => isAdmin() || can("payrollExports.view");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_OPTIONS = MONTHS.map((label, i) => ({ value: String(i + 1).padStart(2, "0"), label }));
const SHORT = MONTHS.map((m) => m.slice(0, 3));

const pad = (n) => String(n).padStart(2, "0");
const thisMonth = () => {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1);
};
const todayIso = () => {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
};
/** "05 Oct 2026". */
const longDate = (iso) => (iso ? iso.slice(8, 10) + " " + SHORT[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4) : "-");
/** "05 Oct 2026, 10:24 AM". */
const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
    : "-";

/** Where a month stands, and the colours it wears. */
const STATUS = {
  "Not Calculated": { tone: "slate", chip: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
  Draft: { tone: "amber", chip: "bg-amber-100 text-amber-900", dot: "bg-amber-500" },
  "Pending Approval": { tone: "orange", chip: "bg-orange-100 text-orange-900", dot: "bg-orange-500" },
  Approved: { tone: "blue", chip: "bg-blue-100 text-blue-900", dot: "bg-blue-600" },
  "Partially Paid": { tone: "purple", chip: "bg-violet-100 text-violet-900", dot: "bg-violet-600" },
  Paid: { tone: "green", chip: "bg-emerald-100 text-emerald-900", dot: "bg-emerald-600" },
};

function StatusChip({ status }) {
  const look = STATUS[status] || STATUS["Not Calculated"];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", look.chip)}>
      <span className={cn("size-1.5 rounded-full", look.dot)} aria-hidden="true" />
      {status}
    </span>
  );
}

/** The allowances on an employee record, in the Salary tab's order. */
const ALLOWANCES = [
  { key: "housing", label: "Housing Allowance" },
  { key: "transport", label: "Transportation Allowance" },
  { key: "special", label: "Special Allowance" },
  { key: "phoneAllowance", label: "Phone Allowance" },
  { key: "electricity", label: "Electricity Allowance" },
  { key: "water", label: "Water Allowance" },
];

/** What comes off, and where each figure comes from. */
const DEDUCTIONS = [
  { key: "loan", label: "Loan Installment", source: "Installments of paid-out loans falling due this month" },
  { key: "advance", label: "Salary Advance", source: "Granted advances to be deducted from this month" },
  { key: "sickLeave", label: "Sick Leave (Reduced Pay)", source: "Approved sick leave past the 21 full-pay days of the year" },
  { key: "unpaidLeave", label: "Unpaid Leave", source: "Approved unpaid leave days" },
  { key: "penalties", label: "Penalties", source: "Financial deductions decided on violations this month" },
  { key: "otherDeduction", label: "Other Deduction", source: "Other Deduction on the employee record" },
];

/** A money cell: three decimals, a dash for nothing. */
const Amount = ({ value, strong, className }) =>
  Number(value) ? (
    <span className={cn("numeric-value whitespace-nowrap", strong && "font-semibold text-primary", className, Number(value) < 0 && "text-red-600")}>
      {amountValue(value)}
    </span>
  ) : (
    <span className="text-muted-foreground">-</span>
  );

const moneyColumn = (key, header, extra = {}) => ({
  key,
  header,
  align: "end",
  exportValue: (row) => amountValue(row[key]),
  render: (v) => <Amount value={v} />,
  ...extra,
});

/** Loads one month, starting over (and showing it is) whenever the month changes. */
function useMonth(month) {
  const [state, setState] = useState({ data: null, status: "loading", month });
  const load = useCallback(async () => {
    try {
      const data = await payrollApi.month(month);
      setState({ data, status: "ready", month });
    } catch {
      setState((prev) => ({ ...prev, status: "failed", month }));
    }
  }, [month]);
  useEffect(() => {
    let live = true;
    payrollApi
      .month(month)
      .then((data) => live && setState({ data, status: "ready", month }))
      .catch(() => live && setState({ data: null, status: "failed", month }));
    return () => {
      live = false;
    };
  }, [month]);
  const current = state.month === month;
  return {
    data: current ? state.data : null,
    status: current ? state.status : "loading",
    reload: load,
    replace: (data) => setState({ data, status: "ready", month }),
  };
}

export default function PayrollPage() {
  // A notice opens the month it is about (?month=YYYY-MM).
  const [query] = useSearchParams();
  // A dashboard link with a period only (Part III 10.2) opens the last month
  // of it that has begun: the page shows one month at a time.
  const lastOfRange = /^\d{4}-\d{2}/.test(query.get("to") || "") ? query.get("to").slice(0, 7) : null;
  const asked = /^\d{4}-\d{2}$/.test(query.get("month") || "")
    ? query.get("month")
    : lastOfRange && (lastOfRange < thisMonth() ? lastOfRange : thisMonth());
  const [month, setMonth] = useState(() => asked || thisMonth());
  const [lastAsked, setLastAsked] = useState(asked);
  if (asked !== lastAsked) {
    setLastAsked(asked);
    if (asked) setMonth(asked);
  }
  const payroll = useMonth(month);
  const data = payroll.data;
  const status = data?.status || "Not Calculated";
  const lines = useMemo(() => data?.lines || [], [data]);

  const { branches } = useFirm();
  const [filters, setFilters] = useSavedFilters("payroll", {}, {
    // What a dashboard link may narrow the month by (Part III 10.2); a branch
    // comes by number but the lines carry its name.
    lists: ["department", "branch"],
    map: { branch: branchByName(branches) },
    mapDeps: branches,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [viewing, setViewing] = useState(null);
  // "calculate" | "submit" | "approve" | "return" | "reopen" | "pay" | "hold"
  const [confirm, setConfirm] = useState(null);
  const [holding, setHolding] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const fields = useMemo(() => {
    const options = (key) => [...new Set(lines.map((l) => l[key]).filter(Boolean))].sort().map((v) => ({ value: v, label: v }));
    return [
      { key: "department", label: "Department", icon: Building2, type: "checkbox", options: options("department") },
      { key: "branch", label: "Branch", icon: MapPin, type: "checkbox", options: options("branch") },
    ];
  }, [lines]);
  const rows = lines.filter(
    (l) => (!filters.department?.length || filters.department.includes(l.department)) && (!filters.branch?.length || filters.branch.includes(l.branch))
  );
  const total = (key) => rows.reduce((sum, r) => sum + Number(r[key] || 0), 0);

  if (!mayView()) {
    return (
      <Card className="p-10 text-center text-primary">
        <p className="text-lg font-semibold">Payroll</p>
        <p className="mt-1 text-sm text-muted-foreground">You do not have access to the payroll. Ask management for Payroll Run in System Permissions.</p>
      </Card>
    );
  }

  const open = (what, line = null) => {
    setReason("");
    setHolding(line);
    setConfirm(what);
  };

  const DONE = {
    calculate: (saved) => "The " + saved.label + " payroll is calculated as a draft.",
    submit: (saved) => "The " + saved.label + " payroll is submitted. Management has been notified to review and approve it.",
    approve: (saved) => "The " + saved.label + " payroll is approved. Its figures are now locked.",
    return: (saved) => "The " + saved.label + " payroll is returned for revision.",
    reopen: (saved) => "The " + saved.label + " payroll is unlocked for amendment. It needs approval again.",
    hold: () => "The salary is on hold and will be left out of payment.",
    release: () => "The salary is released and can be paid.",
  };

  const run = async (what = confirm, line = holding) => {
    if (["return", "reopen", "hold"].includes(what) && !reason.trim()) {
      notify("A reason is required.");
      return;
    }
    setBusy(true);
    const call = {
      calculate: () => payrollApi.calculate(month),
      submit: () => payrollApi.submit(month),
      approve: () => payrollApi.approve(month),
      return: () => payrollApi.sendBack(month, reason.trim()),
      reopen: () => payrollApi.reopen(month, reason.trim()),
      hold: () => payrollApi.hold(month, line.id, reason.trim()),
      release: () => payrollApi.release(month, line.id),
    }[what];
    const saved = await attempt(call);
    setBusy(false);
    if (saved) {
      payroll.replace(saved);
      notify(DONE[what](saved), "success");
      setConfirm(null);
    }
  };

  // The buttons follow the stage the month is at and what the person may do.
  const actions = [];
  if ((status === "Not Calculated" || status === "Draft") && mayCalculate()) {
    actions.push(
      <Button key="calc" variant={status === "Draft" ? "outline" : "navy"} onClick={() => open("calculate")} disabled={!data}>
        <Calculator className="me-2 size-4" aria-hidden="true" />
        {status === "Draft" ? "Recalculate" : "Calculate Payroll"}
      </Button>
    );
  }
  if (status === "Draft" && mayCalculate()) {
    actions.push(
      <Button key="submit" variant="navy" onClick={() => open("submit")}>
        <Send className="me-2 size-4" aria-hidden="true" />
        Submit for Approval
      </Button>
    );
  }
  if (status === "Pending Approval" && mayApprove()) {
    actions.push(
      <Button key="return" variant="outline" onClick={() => open("return")}>
        <Undo2 className="me-2 size-4" aria-hidden="true" />
        Return
      </Button>,
      <Button key="approve" variant="navy" onClick={() => open("approve")}>
        <ClipboardCheck className="me-2 size-4" aria-hidden="true" />
        Approve
      </Button>
    );
  }
  // Amended only before anything is paid from it.
  if (status === "Approved" && mayCorrect() && !lines.some((line) => line.salaryNo)) {
    actions.push(
      <Button key="reopen" variant="outline" onClick={() => open("reopen")}>
        <Unlock className="me-2 size-4" aria-hidden="true" />
        Amend
      </Button>
    );
  }
  if ((status === "Approved" || status === "Partially Paid") && mayPay() && data?.payment?.toPay > 0) {
    actions.push(
      <Button key="pay" variant="navy" onClick={() => open("pay")}>
        <BadgeCheck className="me-2 size-4" aria-hidden="true" />
        Record Payment
      </Button>
    );
  }

  // The fifth card: where the month stands, and what happens next.
  const pay = data?.payment;
  const cardValue = status === "Not Calculated" ? "Preview" : status;
  const cardNote = {
    "Not Calculated": "Not calculated yet",
    Draft: data?.returnReason ? "Returned - revise and submit again" : "Ready to submit for approval",
    "Pending Approval": "Waiting for management's approval",
    Approved: "Locked · ready for payment",
    "Partially Paid": pay ? pay.paid + " paid · " + pay.toPay + " to pay" + (pay.held ? " · " + pay.held + " held" : "") : "",
    Paid: data?.paidOn ? "Fully paid · " + longDate(data.paidOn) : "Fully paid",
  }[status];
  const audit = [
    data?.calculatedAt && "Calculated " + dateTime(data.calculatedAt) + (data.calculatedBy ? " by " + data.calculatedBy : ""),
    data?.submittedAt && status !== "Draft" && "Submitted " + dateTime(data.submittedAt) + (data.submittedBy ? " by " + data.submittedBy : ""),
    data?.approvedAt && "Approved " + dateTime(data.approvedAt) + (data.approvedBy ? " by " + data.approvedBy : ""),
    data?.paidOn && "Last payment " + longDate(data.paidOn) + (data.paidBy ? " by " + data.paidBy : ""),
  ].filter(Boolean);

  const canHold = (status === "Approved" || status === "Partially Paid") && mayHold();
  const prev = data?.previous;

  const columns = [
    {
      key: "name",
      header: "Employee",
      hideable: false,
      exportValue: (row) => row.name + " (" + row.empNo + ")",
      render: (v, row) => (
        <span className="leading-tight">
          <span className="block whitespace-nowrap font-semibold text-primary">{v}</span>
          <span className="block text-xs text-muted-foreground">
            {row.empNo}
            {row.occupation ? " · " + row.occupation : ""}
          </span>
        </span>
      ),
    },
    { key: "department", header: "Department" },
    { key: "branch", header: "Branch" },
    {
      key: "daysWorked",
      header: "Days Paid",
      align: "end",
      exportValue: (row) => row.daysWorked + " / " + row.daysInMonth,
      render: (v, row) => (
        <span className={cn("numeric-value whitespace-nowrap", v < row.daysInMonth && "font-semibold text-amber-700")}>
          {v} / {row.daysInMonth}
        </span>
      ),
    },
    moneyColumn("basic", "Basic Salary"),
    moneyColumn("housing", "Housing"),
    moneyColumn("transport", "Transportation"),
    moneyColumn("special", "Special"),
    moneyColumn("phoneAllowance", "Phone", { hidden: true }),
    moneyColumn("electricity", "Electricity", { hidden: true }),
    moneyColumn("water", "Water", { hidden: true }),
    moneyColumn("gross", "Gross Salary", { render: (v) => <Amount value={v} strong /> }),
    moneyColumn("loan", "Loan"),
    moneyColumn("advance", "Advance"),
    moneyColumn("sickLeave", "Sick Leave"),
    moneyColumn("unpaidLeave", "Unpaid Leave"),
    moneyColumn("penalties", "Penalties"),
    moneyColumn("otherDeduction", "Other Deduction"),
    moneyColumn("deductions", "Total Deductions", { render: (v) => <Amount value={v} strong /> }),
    // Money in the table's own ink: green and red are kept for statuses.
    moneyColumn("net", "Net Pay", { render: (v) => <Amount value={v} strong /> }),
    {
      key: "netChange",
      header: prev ? "vs " + prev.label.split(" ")[0] : "vs Last Month",
      align: "end",
      sort: "number",
      exportValue: (row) => (row.netChange == null ? "" : amountValue(row.netChange)),
      render: (v, row) =>
        v == null ? (
          <span className="text-xs text-muted-foreground">{row.changeReasons?.[0] || "-"}</span>
        ) : Math.abs(v) < 0.001 ? (
          <span className="text-xs text-muted-foreground">No change</span>
        ) : (
          <span className="leading-tight" title={row.changeReasons?.join(", ")}>
            <span className={cn("numeric-value block whitespace-nowrap font-semibold", v > 0 ? "text-emerald-700" : "text-red-600")}>
              {v > 0 ? "+" : ""}
              {amountValue(v)}
            </span>
            {row.changeReasons?.length > 0 && <span className="block text-xs text-muted-foreground">{row.changeReasons.join(", ")}</span>}
          </span>
        ),
    },
    {
      key: "payment",
      header: "Payment",
      sort: false,
      exportValue: (row) => paymentWord(row),
      render: (_, row) => <PaymentCell row={row} payrollStatus={status} />,
    },
    {
      key: "actions",
      header: "Actions",
      sort: false,
      render: (_, row) => (
        <span className="flex items-center gap-3 whitespace-nowrap">
          <ViewLink className="whitespace-nowrap" onClick={() => setViewing(row)}>
            View Details
          </ViewLink>
          {canHold && !row.salaryNo && !row.separateSalary && (
            <button
              type="button"
              onClick={() => (row.held ? run("release", row) : open("hold", row))}
              className={cn(
                "text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                row.held ? "text-emerald-700" : "text-amber-700"
              )}
            >
              {row.held ? "Release" : "Hold"}
            </button>
          )}
        </span>
      ),
    },
  ];

  const loading = payroll.status === "loading";
  const label = MONTHS[Number(month.slice(5, 7)) - 1] + " " + month.slice(0, 4);
  const checks = data?.checks || [];
  const criticalErrors = checks.filter((c) => c.level === "error");

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Banknote}
        title="Payroll"
        note="Monthly salary for everyone: earnings, deductions and net pay, worked out from SADEED's records."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="w-52">
              <MonthPicker
                id="payroll-month"
                month={month.slice(5, 7)}
                year={month.slice(0, 4)}
                months={MONTH_OPTIONS}
                onChange={({ month: m, year }) => {
                  setMonth(year + "-" + m);
                  setPage(1);
                }}
              />
            </div>
            {actions}
          </div>
        }
      />

      {payroll.status === "failed" ? (
        <Card className="p-6">
          <LoadError label={"the " + label + " payroll"} onRetry={payroll.reload} />
        </Card>
      ) : (
        <div className="space-y-4">
          <StatCards count={5}>
            <StatCard compact icon={Users} tone="blue" label="Employees in Payroll" value={rows.length} status={payroll.status} />
            <StatCard compact icon={Wallet} tone="purple" label="Total Gross (OMR)" value={amountValue(total("gross"))} status={payroll.status} />
            <StatCard compact icon={MinusCircle} tone="red" label="Total Deductions (OMR)" value={amountValue(total("deductions"))} status={payroll.status} />
            <StatCard compact icon={HandCoins} tone="green" label="Total Net Pay (OMR)" value={amountValue(total("net"))} status={payroll.status} />
            <StatCard
              compact
              icon={status === "Paid" ? CircleCheck : status === "Pending Approval" ? Clock3 : status === "Approved" ? Lock : CircleDollarSign}
              tone={STATUS[status]?.tone || "slate"}
              label={"Status · " + label}
              value={loading ? "" : cardValue}
              status={payroll.status}
              note={cardNote ? { text: cardNote, icon: status === "Paid" || status === "Approved" ? "check" : "dot" } : undefined}
            />
          </StatCards>

          {/* Part V 19.18: the whole workflow, and where this month stands in it. */}
          {!loading && data?.workflow && (
            <section aria-label="Payroll workflow" className="rounded-[10px] border border-container-border bg-card px-4 py-4">
              <StageTracker steps={data.workflow} />
            </section>
          )}

          {!loading && audit.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary">
              <StatusChip status={status} />
              {audit.map((line, i) => (
                <span key={i} className={cn(i > 0 && "border-s border-container-border ps-3")}>
                  {line}
                </span>
              ))}
              {/* What it was approved on is kept, and checked (Part V 19.5). */}
              {data?.snapshot && (
                <span
                  className={cn(
                    "flex items-center gap-1 border-s border-container-border ps-3 font-medium",
                    data.snapshot.intact ? "text-emerald-700" : "text-red-600"
                  )}
                  title={"Employee details, totals and rules (version " + (data.snapshot.rules?.version || "-") + ") kept at approval"}
                >
                  {data.snapshot.intact ? (
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  ) : (
                    <TriangleAlert className="size-4" aria-hidden="true" />
                  )}
                  {data.snapshot.intact ? "Approved record kept · figures unchanged" : "A figure has changed since approval"}
                </span>
              )}
              {data?.history?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((now) => !now)}
                  aria-expanded={showHistory}
                  className="ms-auto inline-flex items-center gap-1.5 text-sm font-semibold text-record-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <History className="size-4" aria-hidden="true" />
                  {showHistory ? "Hide History" : "History (" + data.history.length + ")"}
                </button>
              )}
            </div>
          )}

          {!loading && showHistory && <PayrollHistory events={data?.history || []} />}

          {!loading && status === "Draft" && data?.returnReason && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              <Undo2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold">Returned for revision</span>
                {data.returnedBy ? " by " + data.returnedBy : ""}
                {data.returnedAt ? " on " + dateTime(data.returnedAt) : ""}: {data.returnReason}
              </span>
            </p>
          )}

          {!loading && status === "Not Calculated" && lines.length > 0 && (
            <p className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-primary">
              <Info className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" />
              This is a preview from today's records. Calculate the payroll to save it as a draft, then submit it for approval. On the 24th SADEED
              puts the month up for approval itself and notifies management.
            </p>
          )}

          {!loading && data?.outstandingEarlier?.length > 0 && (
            <OwedFromEarlier items={data.outstandingEarlier} onOpen={setMonth} />
          )}

          {!loading && lines.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-2">
              <PayrollChecks checks={checks} />
              <Comparison data={data} rows={lines} />
            </div>
          )}

          {!loading && lines.length > 0 && (
            <PayrollIntelligence month={month} version={(data?.status || "") + (data?.calculatedAt || "") + (data?.paidAt || "")} />
          )}

          <DataTable
            columns={columns}
            data={rows}
            keepOrder
            itemLabel="employees"
            tableId="payroll"
            exportFileName={"payroll-" + month + ".csv"}
            showExport={mayExport()}
            onExport={async ({ scope, rows }) => {
              // Every export is on the payroll's record first; no record, no file.
              try {
                await payrollApi.exported(month, scope, rows);
                payroll.reload();
                return true;
              } catch (e) {
                notify(e.message || "The export could not be recorded, so no file was made.");
                return false;
              }
            }}
            isLoading={loading}
            searchPlaceholder="Search by employee, number, department or branch..."
            filters={<FilterPanel fields={fields} value={filters} onChange={setFilters} />}
            appliedFilters={filterChips(fields, filters)}
            onRemoveFilter={(chip) => setFilters(withoutChip(filters, chip))}
            onClearFilters={() => setFilters({})}
            enableColumnSearch={false}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      <PayslipDialog line={viewing} monthLabel={data?.label || label} payrollStatus={status} onClose={() => setViewing(null)} />

      <RecordPaymentDialog
        open={confirm === "pay"}
        month={month}
        label={label}
        lines={lines}
        onClose={() => setConfirm(null)}
        onPaid={(saved) => {
          payroll.replace(saved);
          setConfirm(null);
        }}
      />

      <Dialog open={Boolean(confirm) && confirm !== "pay"} onOpenChange={(next) => !next && !busy && setConfirm(null)}>
        <DialogContent className="max-w-xl p-0">
          <DialogHeader>
            <DialogTitle>
              {
                {
                  calculate: status === "Draft" ? "Recalculate Payroll" : "Calculate Payroll",
                  submit: "Submit Payroll for Approval",
                  approve: "Approve Payroll",
                  return: "Return Payroll for Revision",
                  reopen: "Amend Approved Payroll",
                  hold: "Hold Salary",
                }[confirm]
              }
            </DialogTitle>
            <DialogDescription>{confirm === "hold" && holding ? holding.name + " · " + label : label}</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 px-6 pb-6">
            <div className="text-sm text-primary">
              {confirm === "calculate" &&
                (status === "Draft"
                  ? "The draft will be worked out again from today's records - salaries, allowances, loans, advances, leave and penalties. The figures shown now will be replaced."
                  : "The payroll will be worked out from today's records and saved as a draft. It can be recalculated until it is submitted.")}
              {confirm === "submit" && (
                <>
                  The payroll goes to management for approval, and they are notified to review it.
                  {checks.some((c) => c.level === "error") && (
                    <span className="mt-3 block rounded-lg bg-red-50 px-3 py-2 text-red-800">
                      {checks.filter((c) => c.level === "error").length} critical error(s) in Payroll Checks - it cannot be approved until they are fixed.
                    </span>
                  )}
                  <SummaryLine data={data} />
                </>
              )}
              {confirm === "approve" &&
                (criticalErrors.length ? (
                  // Part V 14.1: critical errors stop approval; warnings do not.
                  <span className="block rounded-lg bg-red-50 px-3 py-2 text-red-800">
                    {criticalErrors.length} critical error(s) must be fixed before this payroll can be approved. Return it so they can be corrected.
                    <span className="mt-2 block space-y-1">
                      {criticalErrors.slice(0, 5).map((c, i) => (
                        <span key={i} className="block">
                          <strong>{c.name}:</strong> {c.text}
                        </span>
                      ))}
                    </span>
                  </span>
                ) : (
                  <>
                    Approving locks the figures and records your name, the date and the time. Any amendment before payment needs approval again.
                    <SummaryLine data={data} />
                  </>
                ))}
              {confirm === "return" && "The payroll goes back to draft for revision. Say what needs to change - the accountant is notified."}
              {confirm === "reopen" && "The payroll goes back to draft so it can be amended and recalculated. It has to be approved again before it is paid."}
              {confirm === "hold" &&
                "This salary is left out of payment until it is released. A reason is required, and the decision must respect the applicable labour law."}
            </div>
            {["return", "reopen", "hold"].includes(confirm) && (
              <Field id="payroll-reason" label="Reason" required>
                <textarea
                  id="payroll-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-primary"
                  placeholder="Write the reason"
                />
              </Field>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="cancel" onClick={() => setConfirm(null)} disabled={busy}>
                Cancel
              </Button>
              <Button
                variant={confirm === "return" || confirm === "hold" ? "destructive" : "navy"}
                onClick={() => run()}
                disabled={busy || (confirm === "approve" && criticalErrors.length > 0)}
              >
                {
                  {
                    calculate: status === "Draft" ? "Recalculate" : "Calculate",
                    submit: "Submit for Approval",
                    approve: "Approve Payroll",
                    return: "Return Payroll",
                    reopen: "Unlock for Amendment",
                    hold: "Hold Salary",
                  }[confirm]
                }
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** What has happened to the payroll, newest first. */
function PayrollHistory({ events }) {
  return (
    <section aria-label="Payroll history" className="rounded-[10px] border border-container-border bg-card p-4">
      <h3 className="mb-3 text-sm font-bold text-primary">Payroll History</h3>
      <ol className="space-y-2.5">
        {events.map((event, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-semibold text-primary">{event.action}</span>
            <span className="text-xs text-muted-foreground">
              {dateTime(event.at)} · {event.by}
            </span>
            {event.note && <span className="w-full text-xs text-primary/80">{event.note}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const CHECK_LOOK = {
  error: { icon: AlertTriangle, ink: "text-red-700", dot: "bg-red-600" },
  warning: { icon: AlertTriangle, ink: "text-amber-700", dot: "bg-amber-500" },
  info: { icon: Info, ink: "text-blue-700", dot: "bg-blue-600" },
};

/** Missing bank details, people who left, unusual deductions, salaries already paid, big changes. */
/**
 * Salaries from earlier approved months still unpaid - held, or not yet paid -
 * including people who have since left (Part V 14.3). They are paid from their
 * own month, so each opens it.
 */
function OwedFromEarlier({ items, onOpen }) {
  const total = items.reduce((sum, item) => sum + item.net, 0);
  return (
    <section aria-label="Owed from earlier months" className="rounded-[10px] border border-amber-300 bg-amber-50/60 p-4">
      <div className="mb-3 flex items-center gap-2">
        <TriangleAlert className="size-5 text-amber-600" aria-hidden="true" />
        <h3 className="text-sm font-bold text-primary">Owed from Earlier Months</h3>
        <span className="text-xs text-muted-foreground">
          {items.length} salar{items.length === 1 ? "y" : "ies"} · {money(total)} still to pay
        </span>
      </div>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.lineId} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="font-semibold text-primary">{item.name}</span>
            <span className="text-muted-foreground">{item.label}</span>
            <span className="font-semibold">{money(item.net)}</span>
            {item.left && <span className="rounded bg-muted px-1.5 py-0.5 text-xs">Has left</span>}
            <span className="text-amber-800">
              {item.held ? "Held" + (item.holdReason ? ": " + item.holdReason : "") + (item.heldBy ? " (" + item.heldBy + ")" : "") : "Not yet paid"}
            </span>
            <button type="button" onClick={() => onOpen(item.month)} className="ms-auto text-sm font-semibold text-record-link hover:underline">
              Open {item.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PayrollChecks({ checks }) {
  const [all, setAll] = useState(false);
  const shown = all ? checks : checks.slice(0, 5);
  const errors = checks.filter((c) => c.level === "error").length;
  return (
    <section aria-label="Payroll checks" className="rounded-[10px] border border-container-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <ShieldCheck className={cn("size-5", checks.length ? "text-amber-600" : "text-emerald-600")} aria-hidden="true" />
        <h3 className="text-sm font-bold text-primary">Payroll Checks</h3>
        <span className="text-xs text-muted-foreground">
          {checks.length ? checks.length + " to review" + (errors ? " · " + errors + " must be fixed" : "") : "Nothing to review"}
        </span>
        {checks.length > 5 && (
          <button type="button" onClick={() => setAll((now) => !now)} className="ms-auto text-sm font-semibold text-record-link hover:underline">
            {all ? "Show Less" : "View All"}
          </button>
        )}
      </div>
      {checks.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Bank details, employment status, deductions, earlier payments and the change from last month all look right.
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((check, i) => {
            const look = CHECK_LOOK[check.level] || CHECK_LOOK.info;
            return (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", look.dot)} />
                <span>
                  <span className="font-semibold text-primary">{check.name}: </span>
                  <span className={look.ink}>{check.text}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** This month beside last month: the totals, and what moved. */
function Comparison({ data, rows }) {
  const prev = data?.previous;
  if (!prev) return null;
  const now = data.totals;
  const items = [
    ["Employees", now.employees, prev.employees, false],
    ["Gross", now.gross, prev.gross, true],
    ["Allowances", now.allowances, prev.allowances, true],
    ["Deductions", now.deductions, prev.deductions, true],
    ["Net Pay", now.net, prev.net, true],
  ];
  const changed = rows.filter((row) => row.netChange != null && Math.abs(row.netChange) >= 0.001).length;
  return (
    <section aria-label="Compared with last month" className="rounded-[10px] border border-container-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2">
        <ArrowLeftRight className="size-5 text-blue-600" aria-hidden="true" />
        <h3 className="text-sm font-bold text-primary">Compared with {prev.label}</h3>
        {prev.exists && <span className="text-xs text-muted-foreground">{changed} employee(s) with a different net pay</span>}
      </div>
      {prev.exists ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {items.map(([name, a, b, isMoney]) => {
            const diff = Number(a) - Number(b);
            return (
              <div key={name} className="rounded-lg bg-muted/30 p-3">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="numeric-value font-semibold text-primary">{isMoney ? amountValue(a) : a}</dd>
                <dd className={cn("numeric-value text-xs", Math.abs(diff) < 0.001 ? "text-muted-foreground" : diff > 0 ? "text-emerald-700" : "text-red-600")}>
                  {Math.abs(diff) < 0.001 ? "No change" : (diff > 0 ? "+" : "") + (isMoney ? amountValue(diff) : diff)}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">There is no saved payroll for {prev.label} to compare with.</p>
      )}
      {prev.exists && (prev.joined?.length > 0 || prev.left?.length > 0) && (
        <p className="mt-3 text-xs text-muted-foreground">
          {prev.joined?.length > 0 && <>New this month: <span className="text-primary">{prev.joined.join(", ")}</span>. </>}
          {prev.left?.length > 0 && <>Not in this month: <span className="text-primary">{prev.left.join(", ")}</span>.</>}
        </p>
      )}
    </section>
  );
}

const paymentWord = (row) =>
  row.separateSalary
    ? "Paid separately"
    : row.salaryNo
      ? "Paid " + longDate(row.paidOn) + (row.paymentReference ? " · " + row.paymentReference : "")
      : row.held
        ? "Held: " + row.holdReason
        : "Unpaid";

/** One salary's payment: paid (when, from which account, the reference), held (why), or still to pay. */
function PaymentCell({ row, payrollStatus }) {
  if (row.separateSalary) return <span className="text-xs text-muted-foreground">Paid separately</span>;
  if (row.salaryNo) {
    return (
      <span className="leading-tight">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-emerald-700">
          <CircleCheck className="size-4" aria-hidden="true" />
          Paid {longDate(row.paidOn)}
        </span>
        <span className="block text-xs text-muted-foreground">{[row.bankAccount, row.paymentReference].filter(Boolean).join(" · ")}</span>
        {/* Recorded until the bank statement shows the transfer (Part V 19). */}
        {row.bankStatus && (
          <span
            className={cn("block text-xs font-medium", row.bankStatus === "Reconciled" ? "text-emerald-700" : "text-amber-700")}
            title={row.bankStatus === "Reconciled" ? "Matched to the bank statement" : "Not yet matched to a bank statement"}
          >
            {row.bankStatus === "Reconciled" ? "Reconciled with bank" : "Recorded · not yet reconciled"}
          </span>
        )}
        {row.hasDocument && mayExport() && (
          <PaperDownload paper={{ downloadPath: payrollApi.documentPath(row.id), fileName: "payment-" + row.salaryNo }} label="payment document" />
        )}
      </span>
    );
  }
  if (row.held) {
    return (
      <span className="leading-tight" title={row.holdReason}>
        <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-amber-700">
          <PauseCircle className="size-4" aria-hidden="true" />
          On Hold
        </span>
        <span className="block max-w-56 truncate text-xs text-muted-foreground">{row.holdReason}</span>
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap text-sm text-muted-foreground">
      {payrollStatus === "Approved" || payrollStatus === "Partially Paid" ? "To pay" : "Unpaid"}
    </span>
  );
}

/**
 * Recording the bank transfer already made: the date, the account it went
 * from, the reference and the bank's document - for every salary still to
 * pay, or only the ones ticked.
 */
function RecordPaymentDialog({ open, month, label, lines, onClose, onPaid }) {
  const payable = lines.filter((row) => !row.salaryNo && !row.separateSalary && !row.held);
  const [accounts, setAccounts] = useState([]);
  const [paidOn, setPaidOn] = useState(todayIso);
  const [accountId, setAccountId] = useState("");
  const [reference, setReference] = useState("");
  const [document, setDocument] = useState(null);
  const [chosen, setChosen] = useState(null); // null: all
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);

  // Each opening starts clean, with every salary to pay ticked.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setPaidOn(todayIso());
      setReference("");
      setDocument(null);
      setChosen(null);
    }
  }

  useEffect(() => {
    if (!open || accounts.length) return;
    let live = true;
    firmAccounts()
      .then((list) => live && setAccounts(list || []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, accounts.length]);

  const ticked = chosen ?? payable.map((row) => row.id);
  const sum = payable.filter((row) => ticked.includes(row.id)).reduce((acc, row) => acc + Number(row.net || 0), 0);
  const toggle = (id) => setChosen(ticked.includes(id) ? ticked.filter((one) => one !== id) : [...ticked, id]);
  const everyone = ticked.length === payable.length;

  const save = async () => {
    if (!checkRequired(window.document.getElementById("payroll-pay-form"))) return;
    if (!ticked.length) {
      notify("Tick at least one salary to pay.");
      return;
    }
    setBusy(true);
    const saved = await attempt(() =>
      payrollApi.pay(month, {
        paidOn,
        bankAccountId: Number(accountId),
        reference: reference.trim(),
        ...(everyone ? {} : { lineIds: ticked }),
        ...(document ? { document } : {}),
      })
    );
    setBusy(false);
    if (saved) {
      notify(
        ticked.length + (ticked.length === 1 ? " salary" : " salaries") + " recorded as paid. The employees have been notified that their salary was deposited.",
        "success"
      );
      onPaid(saved);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className={cn(FORM_DIALOG, "max-h-[92vh] overflow-y-auto p-0")}>
        <DialogHeader>
          <DialogTitle>Record Payment</DialogTitle>
          <DialogDescription>{label} · after the bank transfer has been made</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 pb-6">
          <FormGrid id="payroll-pay-form">
            <Field id="payrollPaidOn" label="Payment Date" required>
              <DateField id="payrollPaidOn" required value={paidOn} max={todayIso()} onChange={(e) => setPaidOn(e.target.value)} />
            </Field>
            <Field id="payrollAccount" label="Paid From (Bank Account)" required>
              <select
                id="payrollAccount"
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-primary"
              >
                <option value="">Select bank account</option>
                {accounts.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.bankName} - {one.accountNumber}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="payrollReference" label="Transfer Reference" required>
              <input
                id="payrollReference"
                required
                value={reference}
                maxLength={80}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Bank reference"
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-primary"
              />
            </Field>
            <Field id="payrollDocument" label="Supporting Document">
              {document ? (
                <span className="flex h-10 items-center gap-2 rounded-md border border-input px-3 text-sm text-primary">
                  <Paperclip className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 truncate">{document.name}</span>
                  <button type="button" onClick={() => setDocument(null)} className="ms-auto text-xs font-semibold text-red-700 hover:underline">
                    Remove
                  </button>
                </span>
              ) : (
                <FileDrop
                  label="Attach the bank's transfer document"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onFiles={([file]) => setDocument(file)}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground hover:bg-muted/40"
                >
                  <Paperclip className="size-4" aria-hidden="true" />
                  Attach document
                </FileDrop>
              )}
            </Field>
          </FormGrid>

          <section aria-label="Salaries to pay" className="rounded-xl border border-container-border">
            <div className="flex flex-wrap items-center gap-3 border-b border-container-border px-4 py-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-primary">
                <input
                  type="checkbox"
                  checked={everyone}
                  onChange={() => setChosen(everyone ? [] : payable.map((row) => row.id))}
                  className="size-4 accent-[#354F6B]"
                />
                All salaries to pay ({payable.length})
              </label>
              <span className="ms-auto text-sm text-primary">
                {ticked.length} selected · <span className="numeric-value font-semibold">{money(sum)}</span>
              </span>
            </div>
            <ul className="max-h-64 divide-y divide-container-border overflow-y-auto">
              {payable.map((row) => (
                <li key={row.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-muted/30">
                    <input type="checkbox" checked={ticked.includes(row.id)} onChange={() => toggle(row.id)} className="size-4 accent-[#354F6B]" />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-primary">{row.name}</span>
                      <span className="ms-2 text-xs text-muted-foreground">{row.empNo}</span>
                    </span>
                    <span className="numeric-value text-primary">{amountValue(row.net)}</span>
                  </label>
                </li>
              ))}
            </ul>
            {lines.some((row) => row.held) && (
              <p className="border-t border-container-border px-4 py-2 text-xs text-amber-800">
                Salaries on hold are left out until they are released.
              </p>
            )}
          </section>

          <p className="text-xs text-muted-foreground">
            Each salary becomes the employee's salary for {label} - in their Salaries tab and payslip, and in the bank account's transactions - and the
            employee is notified that it was deposited.
          </p>

          <div className="flex justify-end gap-2">
            <Button variant="cancel" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="navy" onClick={save} disabled={busy || !ticked.length}>
              {busy ? "Recording…" : "Record Payment"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SummaryLine({ data }) {
  if (!data) return null;
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-container-border bg-muted/30 p-4 sm:grid-cols-4">
      {[
        ["Employees", data.totals.employees],
        ["Gross", money(data.totals.gross)],
        ["Deductions", money(data.totals.deductions)],
        ["Net Pay", money(data.totals.net)],
      ].map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="numeric-value font-semibold text-primary">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ------------------------------------------------------------- payslip */

const range = (from, to) => (from === to ? longDate(from) : longDate(from) + " – " + longDate(to));

/** The lines under a deduction: what it is made of. */
function deductionItems(line, key) {
  const d = line.details || {};
  switch (key) {
    case "loan":
      return (d.loans || []).map((i) => ({ text: i.requestNo + " · installment due " + longDate(i.due), amount: i.amount }));
    case "advance":
      return (d.advances || []).map((i) => ({ text: i.requestNo, amount: i.amount }));
    case "sickLeave":
      return (d.sickLeave || []).map((i) => ({
        text:
          i.leaveNo + " · " + range(i.from, i.to) + " · " +
          i.bands.map((b) => b.days + (b.days === 1 ? " day" : " days") + " at " + b.payPercent + "% pay").join(", "),
        amount: i.amount,
      }));
    case "unpaidLeave":
      return (d.unpaidLeave || []).map((i) => ({ text: i.leaveNo + " · " + range(i.from, i.to) + " · " + i.days + (i.days === 1 ? " day" : " days"), amount: i.amount }));
    case "penalties":
      return (d.penalties || []).map((i) => ({
        text: (i.violationNo || "Violation") + " · " + i.type + " · " + longDate(i.penaltyDate) + (i.modifiedOnAppeal ? " (as modified on appeal)" : ""),
        amount: i.amount,
      }));
    default:
      return [];
  }
}

function PayslipRow({ label, value, note, items = [], strong }) {
  return (
    <div className={cn("border-b border-container-border py-2.5 last:border-0", strong && "border-t-2 border-t-primary/20")}>
      <div className="flex items-baseline justify-between gap-4">
        <span className={cn("text-sm text-primary", strong && "font-bold")}>{label}</span>
        <span className={cn("numeric-value whitespace-nowrap text-sm text-primary", strong && "font-bold")}>{amountValue(value)}</span>
      </div>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
      {items.map((item, i) => (
        <div key={i} className="mt-1 flex items-baseline justify-between gap-4 ps-3 text-xs text-muted-foreground">
          <span>{item.text}</span>
          <span className="numeric-value whitespace-nowrap">{amountValue(item.amount)}</span>
        </div>
      ))}
    </div>
  );
}

function PayslipDialog({ line, monthLabel, payrollStatus, onClose }) {
  const d = line?.details || {};
  const separate = line?.separateSalary;
  const partial = line && line.daysWorked < line.daysInMonth;

  return (
    <Dialog open={Boolean(line)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn(FORM_DIALOG, "p-0")}>
        {line && (
          <>
            <DialogHeader>
              <DialogTitle>Payslip · {line.name}</DialogTitle>
              <DialogDescription>
                {monthLabel} · {line.empNo} · {[line.department, line.branch].filter(Boolean).join(" · ")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-5 px-6 pb-6">
              <div className="flex flex-wrap items-center gap-3 text-sm text-primary">
                <StatusChip status={payrollStatus} />
                {line.salaryNo && <span>Paid in this payroll as {line.salaryNo}.</span>}
                <span className="text-muted-foreground">
                  Paid for {line.daysWorked} of {line.daysInMonth} days
                  {partial && d.joinedInMonth ? " · joined " + longDate(d.from) : ""}
                  {partial && d.leftInMonth ? " · last working day " + longDate(d.to) : ""}
                </span>
              </div>

              {separate && (
                <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {separate.status === "Transferred"
                    ? "This month's salary was paid on its own as " + separate.reference + (separate.paymentDate ? " on " + longDate(separate.paymentDate) : "") + ". The payroll shows it as paid and does not pay it again."
                    : "This month's salary was prepared on its own as " + separate.reference + " and is transferred from the employee's Salaries tab, not from this payroll."}
                </p>
              )}

              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-xl border border-container-border p-4">
                  <h3 className="mb-1 text-base font-bold text-primary">Earnings</h3>
                  <PayslipRow
                    label="Basic Salary"
                    value={line.basic}
                    note={partial && d.monthlyBasic ? "Monthly " + money(d.monthlyBasic) + ", for " + line.daysWorked + " of " + line.daysInMonth + " days" : null}
                  />
                  {separate ? (
                    <PayslipRow label="Allowances" value={line.allowances} />
                  ) : (
                    ALLOWANCES.filter((a) => Number(line[a.key])).map((a) => <PayslipRow key={a.key} label={a.label} value={line[a.key]} />)
                  )}
                  <PayslipRow label="Gross Salary" value={line.gross} strong />
                </section>

                <section className="rounded-xl border border-container-border p-4">
                  <h3 className="mb-1 text-base font-bold text-primary">Deductions</h3>
                  {DEDUCTIONS.filter((x) => Number(line[x.key])).map((x) => (
                    <PayslipRow
                      key={x.key}
                      label={separate && x.key === "otherDeduction" ? "Administrative Deduction" : x.label}
                      value={line[x.key]}
                      note={separate ? (x.key === "otherDeduction" ? separate.otherReason : null) : x.source}
                      items={deductionItems(line, x.key)}
                    />
                  ))}
                  {!Number(line.deductions) && <p className="py-2.5 text-sm text-muted-foreground">Nothing comes off this month.</p>}
                  <PayslipRow label="Total Deductions" value={line.deductions} strong />
                  {(Number(line.sickLeave) > 0 || Number(line.unpaidLeave) > 0) && d.dailyRate && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      A day's pay: monthly gross {money(d.monthlyGross)} ÷ {line.daysInMonth} days = {money(d.dailyRate)}.
                    </p>
                  )}
                </section>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-primary px-5 py-4 text-white">
                <span className="text-base font-semibold">Net Pay</span>
                <span className={cn("numeric-value text-2xl font-bold", Number(line.net) < 0 && "text-red-200")}>{money(line.net)}</span>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
