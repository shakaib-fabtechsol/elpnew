import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  CalendarRange,
  CircleCheck,
  CircleX,
  Clock,
  Coins,
  FileText,
  Gavel,
  Landmark,
  MapPin,
  MessageSquare,
  Plus,
  Scale,
  Tags,
  User,
  Users,
  Calculator,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/shared/PageHeader";
import FinancialRequestStages from "./FinancialRequestStages";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { reloadDataset } from "@/lib/api/session";
import { financialRequestsApi } from "@/lib/api/modules/financialRequests";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { can } from "@/lib/access";
import { employeeRecords } from "@/pages/employees/employeeData";
import { REQUEST_TYPES, normaliseStatus } from "@/pages/employees/requestsHub";
import { useRequestRows } from "@/pages/employees/sections/RequestsHub";
import AddRequestDialog from "@/pages/employees/sections/AddRequestDialog";
import RequestWorkflowDialog from "@/pages/employees/sections/RequestWorkflowDialog";
import { longDate, useLoad } from "@/pages/banking/shared";
import { COURT_KINDS, STAGES, ageTone, cardTotals, daysSince, withIcons } from "./financialRequestsData";
import { branchByName, useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";

/**
 * Finance > Financial Requests (the client's sheet): every request for money
 * in one list - what waits on management (Administration Approval), what
 * management approved and accounting has still to pay (Accounting Actions),
 * the court payments made on cases (Court Expenses), and what is done
 * (Processed: approved and paid, or rejected).
 *
 * The cards are filters. A request opens on the screen its own kind has
 * always had - an employee's request in its workflow window, a payment
 * request or a court payment on its own page - so it is decided and paid
 * where it always was. Smart Request is the same Add Request window as
 * + Create's.
 */

const AGE_CHIP = {
  blue: "bg-blue-50 text-blue-700",
  orange: "bg-orange-50 text-orange-700",
  red: "bg-red-50 text-red-700",
};

/** "From 4 Days", in the colour of how long it has waited. */
function AgeChip({ days }) {
  if (days == null) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", AGE_CHIP[ageTone(days)])}>
      <CalendarDays className="size-3.5" aria-hidden="true" />
      From {days} {days === 1 ? "Day" : "Days"}
    </span>
  );
}

/** "EMP0142 | Ahmed Al Balushi", or the name alone where there is no number. */
const personLine = (employee, name) =>
  [employee?.empNo, name ?? employee?.name].filter(Boolean).join(" | ");

/** The icon a request type is drawn with. */
const iconOf = (row) => row.icon || REQUEST_TYPES[row.type]?.icon || FileText;

/** The stage chip of the court payments' table (Current Stage). */
const STAGE_CHIP = {
  administration: { label: "Pending Approval", icon: Users, className: "bg-blue-50 text-blue-700" },
  accounting: { label: "Accounting Review", icon: Calculator, className: "bg-orange-50 text-orange-700" },
  approved: { label: "Processed", icon: CircleCheck, className: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Rejected", icon: CircleX, className: "bg-red-50 text-red-700" },
};

const BRANCH_CHIP = ["bg-blue-50 text-blue-700", "bg-emerald-50 text-emerald-700", "bg-violet-50 text-violet-700"];

/* --------------------------------------------------------------- columns */

function requestColumn(court, onView) {
  return {
    key: "number",
    header: court ? "Request No." : "Request No. / Beneficiary",
    width: court ? "14%" : "32%",
    hideable: false,
    sort: "text",
    exportValue: (row) => [row.number, personLine(row.employee, court ? undefined : row.beneficiary), row.requestDate].filter(Boolean).join(" - "),
    render: (value, row) => (
      <div className="flex items-center gap-3">
        <FileText className="size-6 shrink-0 text-primary/60" strokeWidth={1.5} aria-hidden="true" />
        <div className="min-w-0 space-y-0.5 leading-tight">
          {/* The request number opens where the request stands (its stages),
              in a pop-up - never a page of its own. */}
          {value && onView ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onView(row);
              }}
              title="See the request's stages"
              className="numeric-value font-bold text-record-link hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {value}
            </button>
          ) : (
            <p className="font-bold text-primary">{value}</p>
          )}
          {court ? (
            <>
              <p className="text-xs text-primary/80">{personLine(row.employee)}</p>
              {row.branch && (
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", BRANCH_CHIP[row.branch.length % BRANCH_CHIP.length])}>
                  <MapPin className="size-3" aria-hidden="true" />
                  {row.branch}
                </span>
              )}
            </>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-xs text-primary/80">
                <User className="size-3.5 shrink-0" aria-hidden="true" />
                {personLine(row.source === "invoice" || row.beneficiary !== row.employee?.name ? null : row.employee, row.beneficiary)}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-primary/80">
                <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                Request Date: {longDate(row.requestDate)}
              </p>
            </>
          )}
        </div>
        {!court && (
          <span className="ms-auto">
            <AgeChip days={daysSince(row.requestDate)} />
          </span>
        )}
      </div>
    ),
  };
}

const typeColumn = {
  key: "typeLabel",
  header: "Request Type",
  width: "28%",
  sort: "text",
  exportValue: (row) => row.typeLabel + (row.description ? " - " + row.description : ""),
  render: (value, row) => {
    const Icon = iconOf(row);
    return (
      <div className="flex items-center gap-3">
        <Icon className="size-6 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
        <div className="min-w-0 leading-tight">
          <p className="font-bold text-primary">{value}</p>
          {row.description && (
            <p className="flex items-start gap-1.5 text-xs text-primary/80">
              <MessageSquare className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2">{row.description}</span>
            </p>
          )}
        </div>
      </div>
    );
  },
};

/** Amount: what was asked for - or, once decided, what was approved over it. */
function amountColumn(decided) {
  return {
    key: "requestedAmount",
    header: "Amount",
    width: decided ? "18%" : "14%",
    sort: "number",
    sortValue: (row) => (decided ? row.approvedAmount ?? row.requestedAmount : row.requestedAmount),
    exportValue: (row) => (decided && row.approvedAmount != null ? row.approvedAmount : row.requestedAmount),
    render: (value, row) => {
      if (!decided) return <span className="numeric-value whitespace-nowrap text-base font-bold text-blue-700">{money(value)}</span>;
      if (row.stage === "rejected") {
        return (
          <div className="inline-flex flex-col rounded-lg bg-red-50 px-3 py-1.5 leading-tight">
            <span className="flex items-center gap-1.5 whitespace-nowrap font-bold text-red-700">
              <CircleX className="size-4" aria-hidden="true" />
              Rejected
            </span>
            <span className="whitespace-nowrap text-xs text-primary/70">Requested: {money(value)}</span>
          </div>
        );
      }
      return (
        <div className="inline-flex flex-col rounded-lg bg-emerald-50 px-3 py-1.5 leading-tight">
          <span className="flex items-center gap-1.5 whitespace-nowrap font-bold text-emerald-700">
            <CircleCheck className="size-4" aria-hidden="true" />
            Approved: {money(row.approvedAmount)}
          </span>
          <span className="whitespace-nowrap text-xs text-primary/70">Requested: {money(value)}</span>
          {/* Paid kept apart, with what is left of the approved (Part IV 13.12). */}
          {row.paidAmount > 0 && row.paidAmount < row.approvedAmount - 0.0005 && (
            <span className="whitespace-nowrap text-xs text-primary/70">
              Paid: {money(row.paidAmount)} · Remaining: {money(row.approvedAmount - row.paidAmount)}
            </span>
          )}
        </div>
      );
    },
  };
}

// The client's note on the sheet: hidden until it is turned on from Columns.
const requestedByColumn = {
  key: "requestedBy",
  header: "Requested By",
  hidden: true,
  sort: "text",
  sortValue: (row) => row.employee?.name || "",
  exportValue: (row) => personLine(row.employee) + (row.employee?.department ? " - " + row.employee.department : ""),
  render: (_, row) => (
    <div className="flex items-center gap-3">
      <User className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0 leading-tight">
        <p className="font-semibold text-primary">{personLine(row.employee)}</p>
        {row.employee?.department && <p className="text-sm text-primary/75">{row.employee.department}</p>}
      </div>
    </div>
  ),
};

const approvedByColumn = {
  key: "approvedBy",
  header: "Approved by Administration",
  sort: "date",
  sortValue: (row) => row.approvedAt || null,
  exportValue: (row) => [row.approvedBy, row.approvedAt].filter(Boolean).join(" - "),
  render: (value, row) => {
    const rejected = row.stage === "rejected";
    const days = daysSince(row.approvedAt);
    return (
      <div className="flex items-start gap-2.5">
        {rejected ? (
          <CircleX className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden="true" />
        ) : (
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        )}
        <div className="min-w-0 leading-tight">
          <p className="text-xs text-primary/75">{rejected ? "Rejected by" : "Approved by"}</p>
          <p className="font-semibold text-primary">{value || "-"}</p>
          {row.approvedAt && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-primary/80">
              <span className="flex items-center gap-1">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                {longDate(row.approvedAt)}
              </span>
              <span aria-hidden="true" className="text-primary/30">|</span>
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden="true" />
                From {days} {days === 1 ? "Day" : "Days"}
              </span>
            </p>
          )}
        </div>
      </div>
    );
  },
};

/**
 * The client's two court-payment tables.
 *
 * Court Expenses (sheet 1, the list the page opens on): Request No.,
 * Expense Type, Beneficiary, Case Details, Amount (OMR).
 *
 * Processed Requests (the sheet's arrow from that card): the same with
 * Disbursement Details, what was requested and disbursed, and Current Stage.
 * A processed request that is not a court payment shows its own type and
 * leaves the case empty.
 */
const courtColumns = (full, onView) => [
  requestColumn(true, onView),
  {
    key: "typeLabel",
    header: "Expense Type",
    sort: "text",
    render: (value, row) => {
      const Icon = COURT_KINDS[row.court?.kind]?.icon || iconOf(row);
      return (
        <span className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold", row.court?.kind === "litigation" ? "bg-violet-50 text-violet-800" : "bg-blue-50 text-blue-800")}>
          <Icon className="size-4" aria-hidden="true" />
          {value}
        </span>
      );
    },
  },
  {
    key: "beneficiary",
    header: full ? "Beneficiary / Service Provider" : "Beneficiary",
    sort: "text",
    exportValue: (row) => [row.beneficiary, row.feeKind].filter(Boolean).join(" - "),
    render: (value, row) => {
      // A court is paid as an institution, a litigation expense to a person.
      const Who = row.court?.kind === "courtFee" ? Landmark : row.source === "paymentRequest" ? Building2 : User;
      const under = row.feeKind || (row.source === "court" ? "" : row.description);
      return (
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-primary/70">
          <Who className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="font-bold text-primary">{value || "-"}</p>
          {under && (
            <p className="flex items-center gap-1.5 text-xs text-primary/80">
              <Coins className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="line-clamp-1">{under}</span>
            </p>
          )}
        </div>
      </div>
      );
    },
  },
  {
    key: "disbursement",
    header: "Disbursement Details",
    sort: false,
    exportValue: (row) =>
      row.disbursement ? [row.disbursement.bank, row.disbursement.accountNo, row.disbursement.date].filter(Boolean).join(" - ") : "",
    render: (value) =>
      value ? (
        <div className="space-y-1 text-xs leading-tight text-primary">
          <p className="flex flex-wrap items-center gap-x-2">
            <Building2 className="size-3.5" aria-hidden="true" />
            <span><span className="font-semibold">Bank:</span> {value.bank || value.method || "-"}</span>
            {value.accountNo && (
              <>
                <span aria-hidden="true" className="text-primary/30">|</span>
                <span><span className="font-semibold">Acc. No.:</span> {value.accountNo}</span>
              </>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span><span className="font-semibold">Disbursed:</span> {longDate(value.date)}</span>
            <span aria-hidden="true" className="text-primary/30">|</span>
            <span className="font-semibold text-blue-700">
              <FileText className="me-1 inline size-3.5" aria-hidden="true" />
              View Disbursement
            </span>
          </p>
        </div>
      ) : (
        <span className="text-xs text-muted-foreground">Not disbursed yet</span>
      ),
  },
  {
    key: "court",
    header: full ? "Case / Matter Details" : "Case Details",
    sort: false,
    exportValue: (row) =>
      row.court ? [row.court.level, row.court.fileNo, row.court.client, row.court.opponent].filter(Boolean).join(" - ") : "",
    render: (value) =>
      value ? (
        <div className="space-y-1 text-xs leading-tight text-primary">
          <p className="flex flex-wrap items-center gap-x-2">
            <Scale className="size-3.5" aria-hidden="true" />
            {value.level && (
              <span className={cn("rounded-full px-2 py-0.5 font-semibold", value.level === "Appeal" ? "bg-violet-50 text-violet-700" : "bg-blue-50 text-blue-700")}>
                {value.level}
              </span>
            )}
            {value.fileNo && (
              <>
                <span aria-hidden="true" className="text-primary/30">|</span>
                <span><span className="font-semibold">File No.:</span> {value.fileNo}</span>
              </>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2">
            <User className="size-3.5" aria-hidden="true" />
            <span><span className="font-semibold">Client:</span> {value.client || "-"}</span>
            <span aria-hidden="true" className="text-primary/30">|</span>
            <span><span className="font-semibold">Opponent:</span> {value.opponent || "-"}</span>
          </p>
        </div>
      ) : null,
  },
  {
    key: "requestedAmount",
    header: "Amount (OMR)",
    sort: "number",
    render: (value, row) =>
      full ? (
        <div className="space-y-1 text-sm leading-tight">
          <p className="flex justify-between gap-2 whitespace-nowrap">
            <span className="text-primary/75">Requested:</span>
            <span className="numeric-value font-bold text-primary">{amountValue(value)}</span>
          </p>
          {row.disbursement && (
            <p className="flex justify-between gap-2 whitespace-nowrap rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
              <span>Disbursed:</span>
              <span className="numeric-value font-bold">{amountValue(row.approvedAmount ?? value)}</span>
            </p>
          )}
        </div>
      ) : (
        <span className="numeric-value whitespace-nowrap text-lg font-bold text-primary">{amountValue(value)}</span>
      ),
  },
  {
    key: "stage",
    header: "Current Stage",
    sort: "text",
    exportValue: (row) => STAGE_CHIP[row.stage]?.label,
    render: (value) => {
      const chip = STAGE_CHIP[value] || STAGE_CHIP.administration;
      return (
        <span className={cn("inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold", chip.className)}>
          <chip.icon className="size-4" aria-hidden="true" />
          {chip.label}
        </span>
      );
    },
  },
].filter((column) => full || (column.key !== "disbursement" && column.key !== "stage"));

/* --------------------------------------------------------------- filters */

const STAGE_FILTER = [
  { value: "all", label: "All" },
  { value: "administration", label: STAGES.administration },
  { value: "accounting", label: STAGES.accounting },
  { value: "processed", label: "Processed Requests" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const COURT_FILTER = [
  { value: "all", label: "All" },
  { value: "court", label: "All Court Expenses" },
  { value: "courtFee", label: "Court Fees" },
  { value: "litigation", label: "Litigation Expenses" },
];

const inStage = (row, stage) =>
  !stage || stage === "all" || (stage === "processed" ? row.stage === "approved" || row.stage === "rejected" : row.stage === stage);

const inCourt = (row, court) =>
  !court || court === "all" || (row.source === "court" && (court === "court" || row.court?.kind === court));

/** The list the page opens on: this month's court payments (sheet 1). */
const OPENING = { court: "court", period: "month" };

/* ------------------------------------------------------------ date range */

const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

const monthsBack = (count) => (t) => [new Date(t.getFullYear(), t.getMonth() - (count - 1), 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)];

/** The Period choices, in the client's words and order (10 Dec 2026). */
const PERIODS = [
  { key: "month", label: "This Month", span: monthsBack(1) },
  { key: "lastMonth", label: "Last Month", span: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)] },
  { key: "3", label: "Last 3 Months", span: monthsBack(3) },
  { key: "6", label: "Last 6 Months", span: monthsBack(6) },
  { key: "9", label: "Last 9 Months", span: monthsBack(9) },
  { key: "12", label: "Last 12 Months", span: monthsBack(12) },
  { key: "year", label: "This Year", span: (t) => [new Date(t.getFullYear(), 0, 1), new Date(t.getFullYear(), 11, 31)] },
];

/**
 * The dates the list is narrowed to: a Custom Date Range when one is set,
 * else the Period; null for all dates. The two never apply together.
 */
const spanOf = (filters) => {
  if (filters.dates?.from || filters.dates?.to) return [filters.dates.from || "0000-01-01", filters.dates.to || "9999-12-31"];
  const period = PERIODS.find((one) => one.key === filters.period);
  return period ? period.span(new Date()).map(iso) : null;
};

/** "01 Dec 2026 – 31 Dec 2026", "From 01 Dec 2026", "Until 31 Dec 2026". */
const datesLabel = ({ from, to } = {}) =>
  from && to ? longDate(from) + " – " + longDate(to) : from ? "From " + longDate(from) : "Until " + longDate(to);

/** The Payee Types, as the client listed them. */
const PAYEE_TYPES = ["Government Entities", "Suppliers", "Service Providers", "Other Entities", "Individuals"];

/**
 * The cards' figures for the requests in the chosen dates, counted the way
 * the server counts them: what was asked while it waits or was refused, what
 * was granted once approved.
 */
function totalsOf(rows) {
  const sum = (set, field) => Math.round(set.reduce((total, row) => total + Number(row[field] ?? row.requestedAmount ?? 0), 0) * 1000) / 1000;
  const figure = (stage, field) => {
    const set = rows.filter((row) => row.stage === stage);
    return { count: set.length, amount: sum(set, field) };
  };
  const courtSet = rows.filter((row) => row.source === "court");
  const courtFigure = (set) => ({ count: set.length, amount: sum(set, "requestedAmount") });
  return {
    administration: figure("administration", "requestedAmount"),
    accounting: figure("accounting", "approvedAmount"),
    approved: figure("approved", "approvedAmount"),
    rejected: figure("rejected", "requestedAmount"),
    court: {
      ...courtFigure(courtSet),
      courtFee: courtFigure(courtSet.filter((row) => row.court?.kind === "courtFee")),
      litigation: courtFigure(courtSet.filter((row) => row.court?.kind === "litigation")),
    },
  };
}

/* ------------------------------------------------------------------ page */

export default function FinancialRequests() {
  const navigate = useNavigate();
  const list = useLoad(() => financialRequestsApi.list(), []);
  // The page opens on this month's Court Expenses, as the client's sheet 1 draws it.
  const { branches: firmBranches } = useFirm();
  const [filters, setFilters] = useSavedFilters("financial-requests", OPENING, {
    // What a dashboard link may narrow the list by (Part III 10.2); from/to
    // fill the Custom Date Range, and a branch comes by number but is
    // filtered by name.
    keys: ["stage", "court", "payeeType", "payeeName", "period"],
    lists: ["type", "branch"],
    dates: "dates",
    map: { branch: branchByName(firmBranches) },
    mapDeps: firmBranches,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [open, setOpen] = useState(null); // an employee's request, in its workflow window
  // A request whose number was clicked: its stages, in a pop-up.
  const [viewing, setViewing] = useState(null);
  const [asking, setAsking] = useState(false);

  // Smart Request asks for the person signed in, as + Create does.
  const me = employeeRecords.find((one) => one.id === CURRENT_USER.employeeId) || null;
  const { rows: myHistory } = useRequestRows(me);
  const acts = Boolean(CURRENT_USER.permissions?.manage || CURRENT_USER.permissions?.decide || CURRENT_USER.permissions?.pay);
  // Part IV 11.4: Open Request only where it leads somewhere this person may
  // go - the page a court fee or payment request lives on, a request they
  // decide or pay, or their own. The server refuses the rest in any case.
  const mayOpen = (row) => {
    if (row.link) {
      if (row.link.startsWith("/court-fee")) return can("courtFees.view");
      if (row.link.startsWith("/expenses")) return can("expenses.view");
      return can("paymentRequests.view");
    }
    return acts || (row.employee?.id != null && row.employee.id === CURRENT_USER.employeeId);
  };

  // Every source, sorted newest first and counted, on the server.
  const allRows = useMemo(() => withIcons(list.data?.data), [list.data]);
  // The Period or Custom Date Range narrows the cards and the table alike.
  const span = spanOf(filters);
  const rows = span ? allRows.filter((row) => row.requestDate >= span[0] && row.requestDate <= span[1]) : allRows;
  const totals = list.data ? totalsOf(rows) : cardTotals(null);

  const types = [...new Set(allRows.map((row) => row.typeLabel))].sort();
  const branches = [...new Set(allRows.map((row) => row.branch).filter(Boolean))].sort();
  // The names registered under each Payee Type (the server's list).
  const payees = list.data?.payees || {};
  const asOptions = (names) => names.map((name) => ({ value: name, label: name }));
  // Everything that narrows the list is in here - the toolbar stays the
  // standard one (the client, 10 Dec 2026).
  const FIELDS = [
    { key: "stage", label: "Status", icon: Layers, type: "radio", options: STAGE_FILTER },
    { key: "court", label: "Court Expenses", icon: Gavel, type: "radio", options: COURT_FILTER },
    { key: "type", label: "Request Type", icon: Tags, type: "checkbox", options: asOptions(types) },
    { key: "branch", label: "Branch", icon: MapPin, type: "checkbox", options: asOptions(branches) },
    {
      key: "payeeType",
      label: "Payee Type",
      icon: Building2,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...asOptions(PAYEE_TYPES)],
      clears: ["payeeName"],
    },
    {
      key: "payeeName",
      label: "Payee Name",
      icon: User,
      type: "search",
      allLabel: "All Payees",
      searchPlaceholder: "Search names...",
      // The names under the Payee Type chosen beside it; every name while none is.
      options: (draft) =>
        asOptions(
          draft.payeeType
            ? payees[draft.payeeType] || []
            : [...new Set(Object.values(payees).flat())].sort((a, b) => a.localeCompare(b))
        ),
    },
    {
      key: "period",
      label: "Period",
      icon: CalendarDays,
      type: "radio",
      options: [...PERIODS.map((one) => ({ value: one.key, label: one.label })), { value: "all", label: "All Dates" }],
      clears: ["dates"],
    },
    { key: "dates", label: "Custom Date Range", icon: CalendarRange, type: "dates", say: datesLabel, clears: ["period"], wide: true },
  ];
  const DATE_KEYS = ["period", "dates"];

  const narrow = (next) => {
    setFilters(Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== "all" && !(Array.isArray(value) && !value.length))));
    setPage(1);
  };
  // A card narrows to itself, within the dates chosen; pressed again it lets go.
  const datesOf = () => Object.fromEntries(DATE_KEYS.filter((key) => filters[key]).map((key) => [key, filters[key]]));
  const isOnly = (key, value) =>
    filters[key] === value && Object.keys(filters).filter((one) => !DATE_KEYS.includes(one)).length === 1;
  const pick = (key, value) => narrow(isOnly(key, value) ? datesOf() : { ...datesOf(), [key]: value });

  const shown = rows.filter(
    (row) =>
      inStage(row, filters.stage) &&
      inCourt(row, filters.court) &&
      (!filters.type?.length || filters.type.includes(row.typeLabel)) &&
      (!filters.branch?.length || filters.branch.includes(row.branch)) &&
      (!filters.payeeType || row.payee?.type === filters.payeeType) &&
      (!filters.payeeName || row.payee?.name === filters.payeeName)
  );

  // Which of the client's tables the list is read in: Processed Requests
  // with its disbursements and stage; Court Expenses (sheet 1); Accounting
  // Review with what administration approved and who approved it; else the
  // list as requests are read while they wait.
  const processed = ["approved", "rejected", "processed"].includes(filters.stage);
  const court = filters.court && filters.court !== "all";
  const decided = filters.stage === "accounting";
  const columns = processed
    ? courtColumns(true, setViewing)
    : court
      ? courtColumns(false, setViewing)
      : [requestColumn(false, setViewing), typeColumn, amountColumn(decided), decided ? approvedByColumn : requestedByColumn];

  const openRow = (row) => {
    if (row.link) {
      navigate(row.link);
      return;
    }
    if (acts) {
      const type = REQUEST_TYPES[row.type] ? row.type : "medical";
      setOpen({
        source: row.source,
        recordId: row.recordId,
        employeeId: row.employee?.id ?? null,
        employee: row.employee?.name || "",
        record: { id: row.recordId, kind: row.type },
        type,
        typeLabel: row.typeLabel,
        number: row.number,
        status: normaliseStatus(row.statusLabel),
        statusLabel: row.statusLabel,
        category: "",
        dataset: REQUEST_TYPES[type]?.dataset,
      });
      return;
    }
    navigate("/my-profile", { state: { section: "requests" } });
  };

  const amount = (figure) => money(figure?.amount || 0);
  // A breakdown tile: the count, and what it comes to under it.
  const tileFigure = (figure) => (
    <span className="flex flex-col items-center leading-tight">
      <span>{figure.count.toLocaleString("en-US")}</span>
      <span className="text-xs">{amount(figure)}</span>
    </span>
  );
  const status = list.status === "loading" ? "loading" : list.status === "failed" ? "failed" : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Coins}
        title="Financial Requests"
        note="Review, process and track all financial requests."
        action={
          me && (
            <Button variant="navy" onClick={() => setAsking(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Request
            </Button>
          )
        }
      />

      {/* The client's sheet: Court Expenses first, then Pending Approval,
          Accounting Review and Processed Requests - all one size, and Court
          Expenses with its total beside the count (the client, 10 Dec). */}
      <StatCards>
        <StatCard
          icon={Gavel}
          tone="purple"
          label="Court Expenses"
          // The total up beside the count, not in a strip under it, so the
          // card stays short (the client, 10 Dec; as the sheet draws it).
          value={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {totals.court.count.toLocaleString("en-US")}
              <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-sm font-semibold text-violet-700">{amount(totals.court)}</span>
            </span>
          }
          tiles={[
            {
              label: "Court Fees",
              value: tileFigure(totals.court.courtFee),
              onClick: () => pick("court", "courtFee"),
              active: isOnly("court", "courtFee"),
            },
            {
              label: "Litigation Expenses",
              value: tileFigure(totals.court.litigation),
              onClick: () => pick("court", "litigation"),
              active: isOnly("court", "litigation"),
            },
          ]}
          onClick={() => pick("court", "court")}
          active={isOnly("court", "court")}
          status={status}
        />
        <StatCard
          icon={Users}
          tone="blue"
          label={STAGES.administration}
          value={totals.administration.count}
          note={{ text: amount(totals.administration) }}
          onClick={() => pick("stage", "administration")}
          active={isOnly("stage", "administration")}
          status={status}
        />
        <StatCard
          icon={Calculator}
          tone="orange"
          label={STAGES.accounting}
          value={totals.accounting.count}
          note={{ text: amount(totals.accounting) }}
          onClick={() => pick("stage", "accounting")}
          active={isOnly("stage", "accounting")}
          status={status}
        />
        <StatCard
          icon={CircleCheck}
          tone="green"
          label="Processed Requests"
          value={totals.approved.count + totals.rejected.count}
          tiles={[
            {
              label: "Approved",
              value: tileFigure(totals.approved),
              tone: "green",
              onClick: () => pick("stage", "approved"),
              active: isOnly("stage", "approved"),
            },
            {
              label: "Rejected",
              value: tileFigure(totals.rejected),
              tone: "red",
              onClick: () => pick("stage", "rejected"),
              active: isOnly("stage", "rejected"),
            },
          ]}
          onClick={() => pick("stage", "processed")}
          active={isOnly("stage", "processed")}
          status={status}
        />
      </StatCards>

      <DataTable
            columns={columns}
            data={shown}
            keepOrder
            tableId={processed ? "financial-requests-processed" : court ? "financial-requests-court" : decided ? "financial-requests-decided" : "financial-requests"}
            itemLabel="requests"
            exportFileName="financial-requests.csv"
            isLoading={list.status === "loading"}
            loadError={list.status === "failed" ? "The financial requests could not be loaded." : null}
            onRetry={list.reload}
            searchPlaceholder="Search by request no., client, or opponent..."
            enableColumnSearch={false}
            onRowClick={(row) => (mayOpen(row) ? openRow(row) : setViewing(row))}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            appliedFilters={filterChips(FIELDS, filters)}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
            filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
          />

      <FinancialRequestStages
        row={viewing}
        onClose={() => setViewing(null)}
        onOpen={
          viewing && mayOpen(viewing)
            ? (row) => {
                setViewing(null);
                openRow(row);
              }
            : undefined
        }
      />
      <RequestWorkflowDialog
        request={open}
        onClose={() => {
          setOpen(null);
          list.reload();
        }}
      />
      {me && (
        <AddRequestDialog
          open={asking}
          onOpenChange={setAsking}
          employee={me}
          history={myHistory}
          onCreated={(result) => {
            reloadDataset(REQUEST_TYPES[result.type]?.dataset);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
