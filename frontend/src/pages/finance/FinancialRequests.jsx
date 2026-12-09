import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CalendarDays,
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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/shared/PageHeader";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { StatCard } from "@/components/shared/StatCard";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { reloadDataset } from "@/lib/api/session";
import { financialRequestsApi } from "@/lib/api/modules/financialRequests";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { employeeRecords } from "@/pages/employees/employeeData";
import { REQUEST_TYPES, normaliseStatus } from "@/pages/employees/requestsHub";
import { useRequestRows } from "@/pages/employees/sections/RequestsHub";
import AddRequestDialog from "@/pages/employees/sections/AddRequestDialog";
import RequestWorkflowDialog from "@/pages/employees/sections/RequestWorkflowDialog";
import { longDate, useLoad } from "@/pages/banking/shared";
import { COURT_KINDS, STAGES, ageTone, cardTotals, daysSince, withIcons } from "./financialRequestsData";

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

/** "EMP-0142 | Ahmed Al Balushi", or the name alone where there is no number. */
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

function requestColumn(court) {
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
          <p className="font-bold text-primary">{value}</p>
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
const courtColumns = (full) => [
  requestColumn(true),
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

/** The list the page opens on: the court payments (sheet 1). */
const COURT_VIEW = { court: "court" };
const isCourtView = (filters) => Object.keys(filters).length === 1 && filters.court === "court";

/* ------------------------------------------------------------ date range */

const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

/** The Date Range choices; This Month first, as the client's sheet shows it. */
const RANGES = [
  { key: "month", label: "This Month", span: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)] },
  { key: "lastMonth", label: "Last Month", span: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)] },
  { key: "quarter", label: "Last 3 Months", span: (t) => [new Date(t.getFullYear(), t.getMonth() - 2, 1), new Date(t.getFullYear(), t.getMonth() + 1, 0)] },
  { key: "year", label: "This Year", span: (t) => [new Date(t.getFullYear(), 0, 1), new Date(t.getFullYear(), 11, 31)] },
  { key: "all", label: "All Dates", span: () => null },
];

const rangeOf = (key) => {
  const span = (RANGES.find((one) => one.key === key) || RANGES[0]).span(new Date());
  return span ? span.map(iso) : null;
};

/** "01 Dec 2026 – 31 Dec 2026", or "All Dates". */
const rangeLabel = (key) => {
  const span = rangeOf(key);
  return span ? longDate(span[0]) + " – " + longDate(span[1]) : "All Dates";
};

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

/** A toolbar dropdown with its name over it, as the sheet draws Request Type, Status, Branch and Date Range. */
function LabelledSelect({ label, value, onChange, options, icon: Icon, display, className }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute -top-[19px] start-0.5 whitespace-nowrap text-xs font-medium text-primary/80">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className={cn("h-[42px] w-auto min-w-28 gap-2 text-sm", className)} aria-label={label}>
          {Icon && <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />}
          {display ? <span className="truncate">{display}</span> : <SelectValue />}
        </SelectTrigger>
        <SelectContent>
          {options.map((one) => (
            <SelectItem key={one.value} value={one.value}>
              {one.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export default function FinancialRequests() {
  const navigate = useNavigate();
  const list = useLoad(() => financialRequestsApi.list(), []);
  // The page opens on Court Expenses, as the client's sheet 1 draws it.
  const [filters, setFilters] = useState(COURT_VIEW);
  const [dates, setDates] = useState("month");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [open, setOpen] = useState(null); // an employee's request, in its workflow window
  const [asking, setAsking] = useState(false);

  // Smart Request asks for the person signed in, as + Create does.
  const me = employeeRecords.find((one) => one.id === CURRENT_USER.employeeId) || null;
  const { rows: myHistory } = useRequestRows(me);
  const acts = Boolean(CURRENT_USER.permissions?.manage || CURRENT_USER.permissions?.decide || CURRENT_USER.permissions?.pay);

  // Every source, sorted newest first and counted, on the server.
  const allRows = useMemo(() => withIcons(list.data?.data), [list.data]);
  // The Date Range narrows the cards and the table alike.
  const span = rangeOf(dates);
  const rows = span ? allRows.filter((row) => row.requestDate >= span[0] && row.requestDate <= span[1]) : allRows;
  const totals = list.data ? totalsOf(rows) : cardTotals(null);

  const types = [...new Set(rows.map((row) => row.typeLabel))].sort();
  const branches = [...new Set(rows.map((row) => row.branch).filter(Boolean))].sort();
  const FIELDS = [
    { key: "stage", label: "Stage", icon: Layers, type: "radio", options: STAGE_FILTER },
    { key: "court", label: "Court Expenses", icon: Gavel, type: "radio", options: COURT_FILTER },
    { key: "type", label: "Request Type", icon: Tags, type: "checkbox", options: types.map((one) => ({ value: one, label: one })) },
    { key: "branch", label: "Branch", icon: MapPin, type: "checkbox", options: branches.map((one) => ({ value: one, label: one })) },
  ];

  const narrow = (next) => {
    setFilters(Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined && value !== "all" && !(Array.isArray(value) && !value.length))));
    setPage(1);
  };
  const one = (key) => (filters[key]?.length === 1 ? filters[key][0] : "all");
  const setOne = (key, value) => narrow({ ...filters, [key]: value === "all" ? undefined : [value] });
  // A card narrows to itself; pressed again it lets go.
  const pick = (key, value) => narrow(filters[key] === value && Object.keys(filters).length === 1 ? {} : { [key]: value });
  const isOnly = (key, value) => filters[key] === value && Object.keys(filters).length === 1;

  const shown = rows.filter(
    (row) =>
      inStage(row, filters.stage) &&
      inCourt(row, filters.court) &&
      (!filters.type?.length || filters.type.includes(row.typeLabel)) &&
      (!filters.branch?.length || filters.branch.includes(row.branch))
  );

  // Which of the client's tables the list is read in: Processed Requests
  // with its disbursements and stage; Court Expenses (sheet 1); Accounting
  // Review with what administration approved and who approved it; else the
  // list as requests are read while they wait.
  const processed = ["approved", "rejected", "processed"].includes(filters.stage);
  const court = filters.court && filters.court !== "all";
  const decided = filters.stage === "accounting";
  const columns = processed
    ? courtColumns(true)
    : court
      ? courtColumns(false)
      : [requestColumn(false), typeColumn, amountColumn(decided), decided ? approvedByColumn : requestedByColumn];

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
    <div className="space-y-4 sm:space-y-6">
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
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Gavel}
          tone="purple"
          label="Court Expenses"
          description="Court fees and litigation expenses"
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
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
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
            searchClassName="w-full sm:w-auto lg:w-auto sm:min-w-[13rem] sm:max-w-[30rem] sm:flex-1"
            toolbarClassName="pt-8"
            enableColumnSearch={false}
            onRowClick={openRow}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            appliedFilters={isCourtView(filters) ? [] : filterChips(FIELDS, filters)}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
            filters={
              <>
                <LabelledSelect
                  label="Request Type"
                  value={one("type")}
                  onChange={(value) => setOne("type", value)}
                  options={[{ value: "all", label: "All Types" }, ...types.map((type) => ({ value: type, label: type }))]}
                />
                <LabelledSelect
                  label="Status"
                  value={filters.stage || "all"}
                  onChange={(value) => narrow({ ...filters, stage: value })}
                  options={[
                    { value: "all", label: "All Statuses" },
                    { value: "administration", label: STAGES.administration },
                    { value: "accounting", label: STAGES.accounting },
                    { value: "approved", label: STAGES.approved },
                    { value: "rejected", label: STAGES.rejected },
                    ...(filters.stage === "processed" ? [{ value: "processed", label: "Processed Requests" }] : []),
                  ]}
                />
                <LabelledSelect
                  label="Branch"
                  value={one("branch")}
                  onChange={(value) => setOne("branch", value)}
                  options={[{ value: "all", label: "All Branches" }, ...branches.map((branch) => ({ value: branch, label: branch }))]}
                />
                <LabelledSelect
                  label="Date Range"
                  icon={CalendarDays}
                  value={dates}
                  display={rangeLabel(dates)}
                  onChange={(value) => {
                    setDates(value);
                    setPage(1);
                  }}
                  options={RANGES.map((range) => ({ value: range.key, label: range.label }))}
                />
                {/* The court list the page opens on is not counted as a filter chosen. */}
                <FilterPanel fields={FIELDS} value={isCourtView(filters) ? {} : filters} onChange={narrow} label="More Filters" />
              </>
            }
          />
        </CardContent>
      </Card>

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
