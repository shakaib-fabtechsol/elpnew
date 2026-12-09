import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  CircleCheck,
  CircleDollarSign,
  ClipboardCheck,
  HandCoins,
  Info,
  MapPin,
  MinusCircle,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import DateField from "@/components/shared/DateField";
import FilterPanel from "@/components/shared/FilterPanel";
import MonthPicker from "@/components/shared/MonthPicker";
import PageHeader from "@/components/shared/PageHeader";
import ViewLink from "@/components/shared/ViewLink";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { LoadError } from "@/components/shared/TableStates";
import { checkRequired, Field, FORM_DIALOG, FormGrid } from "@/components/shared/formFields";
import { payrollApi } from "@/lib/api/modules/payroll";
import { attempt, notify } from "@/lib/api/notice";
import { can } from "@/lib/access";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * Finance > Payroll: the month's salary for everybody, in one table - what
 * each person earns, what comes off, and what they are paid.
 *
 * Every figure comes from the server, worked out from the records SADEED
 * already holds (the employee's salary and allowances, loans, advances,
 * leave and penalties). A month goes Draft (calculated, recalculated at will)
 * -> Approved (by management; locked) -> Paid (on a date).
 *
 * Permissions: System Permissions > Finance > Payroll Run (`salaries`).
 */

const isAdmin = () => CURRENT_USER.role === "admin";
const mayView = () => isAdmin() || can("salaries.view", "salaries.create", "salaries.approve", "salaries.pay");
const mayCalculate = () => isAdmin() || can("salaries.create");
const mayApprove = () => isAdmin() || can("salaries.approve");
const mayPay = () => isAdmin() || can("salaries.pay");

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
  Approved: { tone: "blue", chip: "bg-blue-100 text-blue-900", dot: "bg-blue-600" },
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
  const [month, setMonth] = useState(thisMonth);
  const payroll = useMonth(month);
  const data = payroll.data;
  const status = data?.status || "Not Calculated";
  const lines = useMemo(() => data?.lines || [], [data]);

  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [viewing, setViewing] = useState(null);
  const [confirm, setConfirm] = useState(null); // "calculate" | "approve" | "pay"
  const [paidOn, setPaidOn] = useState(todayIso);
  const [busy, setBusy] = useState(false);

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

  const run = async () => {
    if (confirm === "pay" && !checkRequired(document.getElementById("payroll-pay-form"))) return;
    setBusy(true);
    const call = {
      calculate: () => payrollApi.calculate(month),
      approve: () => payrollApi.approve(month),
      pay: () => payrollApi.pay(month, paidOn),
    }[confirm];
    const saved = await attempt(call);
    setBusy(false);
    if (saved) {
      payroll.replace(saved);
      notify(
        {
          calculate: "The " + saved.label + " payroll is calculated as a draft.",
          approve: "The " + saved.label + " payroll is approved. Its figures are now locked.",
          pay: "The " + saved.label + " payroll is marked as paid.",
        }[confirm],
        "success"
      );
      setConfirm(null);
    }
  };

  const actions = [];
  if ((status === "Not Calculated" || status === "Draft") && mayCalculate()) {
    actions.push(
      <Button key="calc" variant={status === "Draft" ? "outline" : "navy"} onClick={() => setConfirm("calculate")} disabled={!data}>
        <Calculator className="me-2 size-4" aria-hidden="true" />
        {status === "Draft" ? "Recalculate" : "Calculate Payroll"}
      </Button>
    );
  }
  if (status === "Draft" && mayApprove()) {
    actions.push(
      <Button key="approve" variant="navy" onClick={() => setConfirm("approve")}>
        <ClipboardCheck className="me-2 size-4" aria-hidden="true" />
        Approve
      </Button>
    );
  }
  if (status === "Approved" && mayPay()) {
    actions.push(
      <Button
        key="pay"
        variant="navy"
        onClick={() => {
          setPaidOn(todayIso());
          setConfirm("pay");
        }}
      >
        <BadgeCheck className="me-2 size-4" aria-hidden="true" />
        Mark as Paid
      </Button>
    );
  }

  // The card says where the month stands; the line under the cards says who
  // moved it there, and when.
  const cardValue = status === "Not Calculated" ? "Preview" : status;
  const cardNote = {
    "Not Calculated": "Not calculated yet",
    Draft: "Can be recalculated",
    Approved: "Figures locked",
    Paid: data?.paidOn ? "Paid " + longDate(data.paidOn) : "",
  }[status];
  const audit = [
    data?.calculatedAt && "Calculated " + dateTime(data.calculatedAt) + (data.calculatedBy ? " by " + data.calculatedBy : ""),
    data?.approvedAt && "Approved " + dateTime(data.approvedAt) + (data.approvedBy ? " by " + data.approvedBy : ""),
    data?.paidOn && "Paid on " + longDate(data.paidOn) + (data.paidBy ? " by " + data.paidBy : "") + (data.paidAt ? " (marked " + dateTime(data.paidAt) + ")" : ""),
  ].filter(Boolean);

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
      align: "center",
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
    moneyColumn("deductions", "Total Deductions", { render: (v) => <Amount value={v} strong className="text-red-700" /> }),
    moneyColumn("net", "Net Pay", { render: (v) => <Amount value={v} strong className="text-emerald-800" /> }),
    {
      key: "actions",
      header: "Actions",
      sort: false,
      render: (_, row) => <ViewLink className="whitespace-nowrap" onClick={() => setViewing(row)}>
          View Details
        </ViewLink>,
    },
  ];

  const loading = payroll.status === "loading";
  const label = MONTHS[Number(month.slice(5, 7)) - 1] + " " + month.slice(0, 4);

  return (
    <>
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
        <Card>
          <CardContent className="space-y-4 p-4 sm:space-y-6 sm:p-6">
            <StatCards count={5}>
              <StatCard compact icon={Users} tone="blue" label="Employees in Payroll" value={rows.length} status={payroll.status} />
              <StatCard compact icon={Wallet} tone="purple" label="Total Gross (OMR)" value={amountValue(total("gross"))} status={payroll.status} />
              <StatCard compact icon={MinusCircle} tone="red" label="Total Deductions (OMR)" value={amountValue(total("deductions"))} status={payroll.status} />
              <StatCard compact icon={HandCoins} tone="green" label="Total Net Pay (OMR)" value={amountValue(total("net"))} status={payroll.status} />
              <StatCard
                compact
                icon={status === "Paid" ? CircleCheck : CircleDollarSign}
                tone={STATUS[status]?.tone || "slate"}
                label={"Status · " + label}
                value={loading ? "" : cardValue}
                status={payroll.status}
                note={cardNote ? { text: cardNote, icon: status === "Paid" || status === "Approved" ? "check" : "dot" } : undefined}
              />
            </StatCards>

            {!loading && audit.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary">
                <StatusChip status={status} />
                {audit.map((line, i) => (
                  <span key={i} className={cn(i > 0 && "border-s border-container-border ps-3")}>
                    {line}
                  </span>
                ))}
              </p>
            )}

            {!loading && status === "Not Calculated" && lines.length > 0 && (
              <p className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-primary">
                <Info className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" />
                This is a preview from today's records. Calculate the payroll to save it as a draft for approval.
              </p>
            )}

            <DataTable
              columns={columns}
              data={rows}
              keepOrder
              itemLabel="employees"
              tableId="payroll"
              exportFileName={"payroll-" + month + ".csv"}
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
          </CardContent>
        </Card>
      )}

      <PayslipDialog line={viewing} monthLabel={data?.label || label} payrollStatus={status} onClose={() => setViewing(null)} />

      <Dialog open={Boolean(confirm)} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <DialogContent className={cn(confirm === "pay" ? FORM_DIALOG : "max-w-xl", "p-0")}>
          <DialogHeader>
            <DialogTitle>
              {{ calculate: status === "Draft" ? "Recalculate Payroll" : "Calculate Payroll", approve: "Approve Payroll", pay: "Mark Payroll as Paid" }[confirm]}
            </DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 px-6 pb-6">
            <div className="text-sm text-primary">
              {confirm === "calculate" &&
                (status === "Draft"
                  ? "The draft will be worked out again from today's records - salaries, allowances, loans, advances, leave and penalties. The figures shown now will be replaced."
                  : "The payroll will be worked out from today's records and saved as a draft. It can be recalculated until it is approved.")}
              {confirm === "approve" && (
                <>
                  Approving locks the figures: the payroll can no longer be recalculated, and the month's salaries are paid from it.
                  <SummaryLine data={data} />
                </>
              )}
              {confirm === "pay" && (
                <>
                  Each employee's line becomes their salary for {label}: loan installments are recorded as repaid and advances as deducted.
                  Salaries already paid on their own are left as they are.
                  <SummaryLine data={data} />
                </>
              )}
            </div>
            {confirm === "pay" && (
              <FormGrid id="payroll-pay-form">
                <Field id="payrollPaidOn" label="Paid Date" required>
                  <DateField id="payrollPaidOn" required value={paidOn} max={todayIso()} onChange={(e) => setPaidOn(e.target.value)} />
                </Field>
              </FormGrid>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="cancel" onClick={() => setConfirm(null)} disabled={busy}>
                Cancel
              </Button>
              <Button variant="navy" onClick={run} disabled={busy}>
                {{ calculate: status === "Draft" ? "Recalculate" : "Calculate", approve: "Approve Payroll", pay: "Mark as Paid" }[confirm]}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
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
