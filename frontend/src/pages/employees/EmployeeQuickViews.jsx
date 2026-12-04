import { useEffect, useRef, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CalendarX2,
  Clock,
  Coins,
  Download,
  Eye,
  FileText,
  Files,
  Gift,
  HandCoins,
  HeartPlus,
  Layers,
  LayoutGrid,
  RefreshCw,
  Tags,
  Upload,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import useDataset from "@/lib/api/useDataset";
import { attempt } from "@/lib/api/notice";
import { fetchAll } from "@/lib/api/client";
import { documentsApi, downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { salaryFromApi } from "@/lib/api/modules/salaries";
import { can } from "@/lib/access";
import { money, withRial, amountValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useLeaves } from "@/lib/leaves/context";
import { useAdvances } from "@/lib/advances/context";
import {
  totalAllowances,
  documentCategory,
  documentStanding,
  documentStatus,
  isVersioned,
  relatedExpiry,
  relatedNumber,
} from "./employeeData";
import { salaryHistory, MONTH_NAMES } from "./payrollData";
import {
  ABSENCE_CATEGORIES,
  ENCASHED_PAID,
  chargedYear,
  daysOf,
  leaveTypeLabel,
  leavesFor,
  remainingBalance,
  typesIn,
} from "./leaveData";
import { REQUEST_TYPES, longDate } from "./requestsHub";
import { useRequestRows } from "./sections/RequestsHub";
import {
  Figure,
  Pill,
  QuickView,
  SummaryCard,
  SummaryCards,
  WindowTable,
} from "./quickviews/parts";
import { allows, shortDate, tintOf } from "./quickviews/helpers";

/**
 * The windows the Employees table opens from a row - the salary, the leave,
 * the documents and the pending requests of the one employee whose row it
 * is - each as the client's design draws it: summary cards across the top
 * and the detailed history in the system's table under them.
 *
 * Every one reads the system's own records as they stand now - the same
 * records the employee's profile shows - so what a window says cannot differ
 * from the profile. Closing one leaves the table exactly where it was.
 *
 * What a person may see is decided by their permissions (lib/access): the
 * table offers a window only to somebody allowed to read it, and within the
 * documents window, preview and download need `employeeDocuments.view` and
 * upload or replace `employeeDocuments.create`.
 */

const THIS_YEAR = new Date().getFullYear();

/** "Nov 2026" from a month number (1-12) and a year. */
const monthLabel = (month, year) => `${MONTH_NAMES[month - 1] || ""} ${year}`.trim();

/** The figure with its currency, as the cards and tables write amounts. */
const Amount = ({ value, className }) => (
  <span className={cn("numeric-value whitespace-nowrap font-semibold text-primary", className)}>{withRial(amountValue(value))}</span>
);

/* ------------------------------------------------------------------ salary */

const MONTH_INDEX = MONTH_NAMES.reduce((map, name, index) => ({ ...map, [name]: index + 1 }), {});
const monthNumber = (name) => MONTH_INDEX[String(name || "").slice(0, 3)] || 0;

/** A transferred salary is a paid one, as the design words it. */
const salaryStatus = (status) => (status === "Transferred" ? "Paid" : status);

/**
 * The employee's salaries, with what each held back for salary advances.
 *
 * The salaries store keeps the advance inside the loan deduction; the
 * advance itself, and which advances a month took, come from the server's
 * own link (salary_advances.salary_payment_id), read here for the one
 * employee each time the window opens or the salaries are reloaded.
 */
function useSalaryPayments(employeeId, open) {
  const dataset = useDataset(["salaries"]);
  const [state, setState] = useState({ status: "loading", rows: [] });
  const [tick, setTick] = useState(0);
  // Read again whenever the salaries store moves (a salary prepared,
  // transferred or rejected elsewhere).
  const storeSize = salaryHistory.filter((one) => one.employeeId === employeeId).map((one) => one.id + one.status).join();

  useEffect(() => {
    if (!open || !employeeId) return undefined;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's own status
    setState((was) => ({ ...was, status: "loading" }));
    fetchAll("salaries", { employeeId })
      .then((rows) => {
        if (!live) return;
        setState({
          status: "ready",
          rows: rows.map((one) => ({
            ...salaryFromApi(one),
            net: Number(one.net) || 0,
            advanceDeducted: Number(one.advanceDeducted) || 0,
            advances: one.advances || [],
          })),
        });
      })
      .catch(() => live && setState({ status: "failed", rows: [] }));
    return () => {
      live = false;
    };
  }, [open, employeeId, tick, storeSize]);

  return {
    ...state,
    status: dataset.status === "loading" ? "loading" : state.status,
    retry: () => setTick((n) => n + 1),
  };
}

const SALARY_TYPES = ["Salary", "Salary Advance"];

/** The type pill: Salary in blue, Salary Advance in orange, each with its mark. */
function TypePill({ type }) {
  const advance = type === "Salary Advance";
  const Icon = advance ? Wallet : Coins;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold",
        advance ? "bg-orange-50 text-orange-700" : "bg-blue-50 text-blue-700"
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
      {type}
    </span>
  );
}

export function SalaryView({ employee, open, onOpenChange }) {
  const salaries = useSalaryPayments(employee?.id, open);
  const { advances } = useAdvances();
  if (!employee) return null;

  const basic = Number(employee.salary || 0);
  const allowances = totalAllowances(employee);

  // A salary advance appears the moment it is paid: read off the advances
  // themselves. Its month is the salary month it comes back out of - the
  // month whose salary holds it back - so the two sit together.
  const takenBy = new Map(
    salaries.rows.flatMap((salary) => salary.advances.map((advance) => [advance.id, salary]))
  );
  const advanceRows = advances
    .filter((one) => one.employeeId === employee.id && one.paidOn)
    .map((one) => {
      const month = monthNumber(one.deductMonth);
      const year = Number(one.deductYear);
      const salary = takenBy.get(one.id);
      const when = monthLabel(month, year);
      // The month's salary already went out without taking it (a record from
      // before the two were linked): said as it is, not as still to come.
      const paidWithout =
        !salary && salaries.rows.some((s) => s.month === month && s.year === year && s.status === "Transferred");
      return {
        id: "advance-" + one.id,
        type: "Salary Advance",
        month,
        year,
        monthLabel: monthLabel(month, year),
        paymentDate: one.paidOn,
        amount: Number(one.approvedAmount ?? one.amount) || 0,
        status: "Paid",
        reference: one.requestNo,
        note:
          salary && salary.status === "Transferred"
            ? `Deducted from the ${when} salary`
            : paidWithout
              ? `Not deducted from the ${when} salary`
              : `To be deducted from the ${when} salary`,
      };
    });
  const salaryRows = salaries.rows.map((one) => ({
    id: "salary-" + one.id,
    type: "Salary",
    month: one.month,
    year: one.year,
    monthLabel: monthLabel(one.month, one.year),
    paymentDate: one.paymentDate,
    // What was paid: the month's pay less what it held back - the advance
    // among it, so an advance already paid out is not counted twice.
    amount: one.net,
    status: salaryStatus(one.status),
    reference: one.salaryNo || one.requestNo,
    note: one.advanceDeducted
      ? `Less salary advance ${one.advances.map((a) => a.requestNo).join(", ")}: ${money(one.advanceDeducted)}`
      : "",
  }));
  // Newest month first; in a month, the latest payment first, and a salary
  // still waiting (no date yet) above what has gone out.
  const rows = [...salaryRows, ...advanceRows].sort(
    (a, b) =>
      b.year * 12 + b.month - (a.year * 12 + a.month) ||
      String(b.paymentDate || "9999").localeCompare(String(a.paymentDate || "9999"))
  );
  const years = [...new Set(rows.map((row) => String(row.year)))].sort().reverse();

  const fields = [
    { key: "type", label: "Type", icon: Tags, type: "checkbox", options: SALARY_TYPES.map((t) => ({ value: t, label: t })) },
    {
      key: "status",
      label: "Status",
      icon: Layers,
      type: "checkbox",
      options: [...new Set(rows.map((row) => row.status))].map((s) => ({ value: s, label: s })),
    },
    { key: "year", label: "Year", icon: CalendarDays, type: "radio", options: [{ value: "all", label: "All" }, ...years.map((y) => ({ value: y, label: y }))] },
  ];
  const matches = (row, f) => allows(f.type, row.type) && allows(f.status, row.status) && allows(f.year, String(row.year));

  const columns = [
    {
      key: "monthLabel",
      header: "Payment Month",
      align: "start",
      sort: "date",
      sortValue: (row) => `${row.year}-${String(row.month).padStart(2, "0")}-01`,
      render: (value) => <span className="whitespace-nowrap">{value}</span>,
    },
    {
      key: "paymentDate",
      header: "Payment Date",
      align: "center",
      sort: "date",
      exportValue: (row) => shortDate(row.paymentDate),
      render: (value) => shortDate(value),
    },
    {
      key: "type",
      header: "Type",
      sort: "text",
      exportValue: (row) => [row.type, row.reference].filter(Boolean).join(" · "),
      render: (value) => <TypePill type={value} />,
    },
    {
      key: "amount",
      header: "Amount",
      align: "end",
      sort: "money",
      exportValue: (row) => [money(row.amount), row.note].filter(Boolean).join(" · "),
      render: (value, row) => (
        <div className="space-y-0.5">
          <Amount value={value} />
          {row.note && <p className="text-xs text-muted-foreground">{row.note}</p>}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sort: "status",
      sortOrder: ["Pending", "Paid", "Rejected"],
      render: (value) => <Pill mark={value === "Paid" ? "check" : undefined}>{value}</Pill>,
    },
  ];

  return (
    <QuickView open={open} onOpenChange={onOpenChange} icon={Wallet} title="Salary Details" employee={employee}>
      <SummaryCards>
        <SummaryCard icon={Coins} tone="blue" label="Basic Salary" value={withRial(amountValue(basic))} />
        <SummaryCard icon={Gift} tone="green" label="Total Allowances" value={withRial(amountValue(allowances))} />
        <SummaryCard icon={HandCoins} tone="purple" label="Gross Salary" value={withRial(amountValue(basic + allowances))} />
      </SummaryCards>

      <h3 className="-mb-2 text-lg font-bold text-primary">Salary Payment History</h3>
      <WindowTable
        columns={columns}
        rows={rows}
        fields={fields}
        matches={matches}
        isLoading={salaries.status === "loading"}
        loadError={salaries.status === "failed"}
        onRetry={salaries.retry}
        searchPlaceholder="Search payments by month, date, or type..."
        exportFileName={`salary-payments-${employee.empNo || employee.id}.csv`}
        itemLabel="payments"
      />
    </QuickView>
  );
}

/* ------------------------------------------------------------------- leave */

/**
 * Sick leave under Oman's Labour Law: up to 182 days in a year, paid in bands
 * - the first 21 days in full, then 75%, 50% and 35% of the wage.
 */
const SICK_FULL_PAY_DAYS = 21;
const SICK_BANDS = [
  ["Days 1 – 21", "100%"],
  ["Days 22 – 35", "75%"],
  ["Days 36 – 70", "50%"],
  ["Days 71 – 182", "35%"],
];
const SPECIAL_TYPES = typesIn("Special Leave").map((type) => type.name);
const ALL_LEAVE_TYPES = ABSENCE_CATEGORIES.flatMap((category) => category.types.map((type) => type.name));

/** Approved days of the given types charged to one year. */
const usedDays = (history, types, year) =>
  history
    .filter(
      (leave) =>
        types.includes(leave.type) &&
        chargedYear(leave) === String(year) &&
        (leave.status === "Approved" || leave.status === ENCASHED_PAID)
    )
    .reduce((sum, leave) => sum + daysOf(leave), 0);

/** A small figure with its label over it and "days" under it. */
function DaysFigure({ label, value, status, big = false, labelClass }) {
  return (
    <div className="flex flex-1 flex-col items-center px-2 text-center">
      <span className={cn("text-sm leading-tight text-primary/80", labelClass)}>{label}</span>
      <Figure status={status} className={cn("text-primary", big ? "mt-1 text-[32px]" : "text-2xl")}>
        {value}
      </Figure>
      <span className="text-sm text-primary/70">days</span>
    </div>
  );
}

/** A leave card: the icon in its tile, the title, and what is under it. */
function LeaveCard({ icon, tone, title, children, className }) {
  const Icon = icon;
  const tint = tintOf(tone);
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-xl border p-4", tint.card, className)}>
      <div className="flex items-center gap-3">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tint.tile)}>
          <Icon className={cn("size-6", tint.icon)} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="text-lg font-bold leading-tight text-primary">{title}</p>
      </div>
      {children}
    </div>
  );
}

export function LeaveView({ employee, open, onOpenChange }) {
  const { leaves } = useLeaves();
  const dataset = useDataset(["leaves"]);
  const history = employee ? leavesFor(leaves, employee.name) : [];
  if (!employee) return null;

  // This year's annual leave: given, used by approved leave, and left -
  // counted off the requests themselves, so every movement shows at once.
  const annual = remainingBalance(leaves, employee.name, "Annual Leave", String(THIS_YEAR));
  const sickUsed = usedDays(history, ["Sick Leave"], THIS_YEAR);
  const specialUsed = usedDays(history, SPECIAL_TYPES, THIS_YEAR);
  // The leave rules carry nothing over: whatever last year left unused
  // expired with it (leaveData.remainingBalance), so nothing is brought
  // forward into this year.
  const carriedOver = 0;
  const status = dataset.status;

  const rows = [...history]
    .sort((a, b) => String(b.from || "").localeCompare(String(a.from || "")))
    .map((leave) => ({ ...leave, typeLabel: leaveTypeLabel(leave), days: daysOf(leave) }));
  const years = [...new Set(rows.map((row) => chargedYear(row)).filter(Boolean))].sort().reverse();
  const statuses = [...new Set(rows.map((row) => row.status))];

  const fields = [
    {
      key: "type",
      label: "Leave Type",
      icon: Tags,
      type: "checkbox",
      options: ALL_LEAVE_TYPES.filter((type) => rows.some((row) => row.type === type)).map((t) => ({ value: t, label: t })),
    },
    { key: "status", label: "Approval Status", icon: Layers, type: "checkbox", options: statuses.map((s) => ({ value: s, label: s })) },
    { key: "year", label: "Year", icon: CalendarDays, type: "radio", options: [{ value: "all", label: "All" }, ...years.map((y) => ({ value: y, label: y }))] },
  ];
  const matches = (row, f) => allows(f.type, row.type) && allows(f.status, row.status) && allows(f.year, chargedYear(row));

  const columns = [
    { key: "typeLabel", header: "Leave Type", sort: "text" },
    { key: "from", header: "Start Date", align: "end", sort: "date", exportValue: (row) => shortDate(row.from), render: (value) => shortDate(value) },
    { key: "to", header: "End Date", align: "end", sort: "date", exportValue: (row) => shortDate(row.to), render: (value) => shortDate(value) },
    { key: "days", header: "Days", align: "end", sort: "number", render: (value) => <span className="numeric-value">{value}</span> },
    {
      key: "status",
      header: "Approval Status",
      sort: "status",
      sortOrder: ["Pending", "Approved", ENCASHED_PAID, "Rejected"],
      render: (value) => <Pill>{value}</Pill>,
    },
  ];

  return (
    <QuickView open={open} onOpenChange={onOpenChange} icon={CalendarDays} title="Leave Details" employee={employee} width={1240}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_0.8fr_0.8fr]">
        <LeaveCard icon={CalendarRange} tone="blue" title={`Annual Leave (${THIS_YEAR})`}>
          <div className="flex divide-x divide-blue-200/70 rtl:divide-x-reverse">
            <DaysFigure label="Entitlement" value={annual?.allowance ?? "–"} status={status} big />
            <DaysFigure label="Used" value={annual?.used ?? "–"} status={status} big />
            <DaysFigure label="Remaining" value={annual?.remaining ?? "–"} status={status} big />
          </div>
        </LeaveCard>

        <LeaveCard icon={HeartPlus} tone="green" title="Sick Leave">
          {/* Three figures on one line: each label sits in a box two lines
              high, so the numbers below them line up whatever the wrapping. */}
          <div className="grid grid-cols-3 divide-x divide-emerald-200/70 rtl:divide-x-reverse">
            {[
              { label: "Used", value: sickUsed, days: true, live: true },
              { label: "Full-pay\nallowance", value: SICK_FULL_PAY_DAYS, days: true },
              { label: "Reduced pay\nfrom day", value: SICK_FULL_PAY_DAYS + 1 },
            ].map((item) => (
              <div key={item.label} className="flex flex-col items-center px-2 text-center">
                <span className="flex h-8 items-end justify-center whitespace-pre-line text-xs leading-4 text-primary/80">{item.label}</span>
                <Figure status={item.live ? status : undefined} className="text-2xl text-primary">
                  {item.value}
                </Figure>
                <span className={cn("text-xs text-primary/70", !item.days && "invisible")}>days</span>
              </div>
            ))}
          </div>
          <div className="mt-auto grid grid-cols-4 divide-x divide-emerald-200/70 rounded-lg border border-emerald-200/70 bg-emerald-50/80 py-2 rtl:divide-x-reverse">
            {SICK_BANDS.map(([days, pay]) => (
              <div key={days} className="px-1 text-center">
                <p className="whitespace-nowrap text-[11px] leading-4 text-primary/80">{days}</p>
                <p className="numeric-value text-base font-bold text-emerald-700">{pay}</p>
              </div>
            ))}
          </div>
        </LeaveCard>

        <LeaveCard icon={LayoutGrid} tone="purple" title="Special Leave">
          <DaysFigure label="Used" value={specialUsed} status={status} big />
        </LeaveCard>

        <LeaveCard icon={RefreshCw} tone="orange" title="Carryover Leave">
          <DaysFigure label={`From ${THIS_YEAR - 1}`} value={carriedOver} status={status} big />
        </LeaveCard>
      </div>

      <WindowTable
        columns={columns}
        rows={rows}
        fields={fields}
        matches={matches}
        dataset={dataset}
        searchPlaceholder="Search leave by type, date or status..."
        exportFileName={`leave-${employee.empNo || employee.id}.csv`}
        itemLabel="leave records"
      />
    </QuickView>
  );
}

/* --------------------------------------------------------------- documents */

/** "Expiring Soon" on the card: papers that lapse within the next 30 days. */
const EXPIRING_WITHIN_DAYS = 30;
const daysUntil = (iso) => {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(String(iso).slice(0, 10) + "T00:00:00") - today) / 86400000);
};

/** The square outlined icon button the design's Actions column draws. */
function IconAction({ icon, label, onClick, disabled }) {
  const Icon = icon;
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-9 rounded-lg text-primary"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );
}

/** The file picker behind Upload and Replace: one paper of one type. */
function FileAction({ label, icon, onFile, busy }) {
  const input = useRef(null);
  return (
    <>
      <IconAction icon={icon} label={label} disabled={busy} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}

export function DocumentsView({ employee, open, onOpenChange, onChanged }) {
  const dataset = useDataset(["employee documents"]);
  const [busyType, setBusyType] = useState("");
  // Bumped after an upload, so the window reads the file again.
  const [, setTick] = useState(0);
  if (!employee) return null;

  const standing = documentStanding(employee);
  const mayRead = can("employeeDocuments.view");
  const mayFile = can("employeeDocuments.create");

  // Every paper on file, and a line for each required one that is not.
  const rows = [
    ...standing.current.map((paper) => ({
      id: "doc-" + paper.id,
      paper,
      type: paper.type,
      number: paper.number || "",
      category: documentCategory(paper.type),
      uploadedAt: paper.uploadedAt ? String(paper.uploadedAt).slice(0, 10) : "",
      expiry: paper.expiry || "",
      status: documentStatus(paper, standing.papers),
    })),
    ...standing.missing.map((type) => ({
      id: "missing-" + type,
      type,
      number: "",
      category: documentCategory(type),
      uploadedAt: "",
      expiry: "",
      status: "Missing",
    })),
  ];
  const expiringSoon = standing.current.filter((paper) => {
    const days = daysUntil(paper.expiry);
    return days !== null && days >= 0 && days <= EXPIRING_WITHIN_DAYS;
  }).length;

  const fields = [
    {
      key: "category",
      label: "Type",
      icon: Tags,
      type: "checkbox",
      options: [...new Set(rows.map((row) => row.category))].map((c) => ({ value: c, label: c })),
    },
    {
      key: "status",
      label: "Status",
      icon: Layers,
      type: "checkbox",
      options: [...new Set(rows.map((row) => row.status))].map((s) => ({ value: s, label: s })),
    },
  ];
  const matches = (row, f) => allows(f.category, row.category) && allows(f.status, row.status);

  /** Files a copy of one type: a missing paper, or a new version of one on file. */
  const file = async (type, upload) => {
    setBusyType(type);
    const saved = await attempt(() =>
      documentsApi.upload(employee.id, {
        type,
        file: upload,
        number: relatedNumber(type, employee),
        expiry: relatedExpiry(type, employee),
      })
    );
    setBusyType("");
    if (saved) {
      setTick((n) => n + 1);
      onChanged?.();
    }
  };

  const columns = [
    {
      key: "type",
      header: "Document",
      sort: "text",
      exportValue: (row) => [row.type, row.number].filter(Boolean).join(" · "),
      render: (value, row) => (
        <>
          <p className="font-semibold text-primary">{value}</p>
          {row.number && <p className="numeric-value text-xs text-blue-700">{row.number}</p>}
        </>
      ),
    },
    { key: "category", header: "Type", sort: "text" },
    { key: "uploadedAt", header: "Upload Date", align: "center", sort: "date", exportValue: (row) => shortDate(row.uploadedAt), render: (value) => shortDate(value) },
    { key: "expiry", header: "Expiry Date", align: "center", sort: "date", exportValue: (row) => shortDate(row.expiry), render: (value) => shortDate(value) },
    {
      key: "status",
      header: "Status",
      sort: "status",
      sortOrder: ["Expired", "Missing", "Expiring Soon", "Active"],
      render: (value) => <Pill>{value}</Pill>,
    },
    {
      key: "actions",
      header: "Actions",
      sort: false,
      exportValue: () => "",
      render: (_, row) => (
        <div className="flex flex-wrap gap-2">
          {row.paper && mayRead && row.paper.downloadPath && (
            <>
              <IconAction icon={Eye} label={`View ${row.type}`} onClick={() => viewDocument(row.paper)} />
              <IconAction icon={Download} label={`Download ${row.type}`} onClick={() => downloadDocument(row.paper)} />
            </>
          )}
          {/* A missing paper is uploaded; a paper held one at a time is
              replaced (the old one is kept, archived). For those allowed to
              file papers. */}
          {mayFile && !row.paper && (
            <FileAction label={`Upload ${row.type}`} icon={Upload} busy={busyType === row.type} onFile={(f) => file(row.type, f)} />
          )}
          {mayFile && row.paper && isVersioned(row.type) && (
            <FileAction label={`Replace ${row.type}`} icon={RefreshCw} busy={busyType === row.type} onFile={(f) => file(row.type, f)} />
          )}
        </div>
      ),
    },
  ];

  return (
    <QuickView open={open} onOpenChange={onOpenChange} icon={FileText} title="Employee Documents" employee={employee}>
      <SummaryCards>
        <SummaryCard icon={Files} tone="blue" label="Total Documents" value={standing.current.length} status={dataset.status} />
        <SummaryCard
          icon={CalendarClock}
          tone="orange"
          label="Expiring Soon"
          note={`Within ${EXPIRING_WITHIN_DAYS} days`}
          value={expiringSoon}
          status={dataset.status}
          figureAtEnd
          toneFigure
        />
        <SummaryCard icon={CalendarX2} tone="red" label="Expired Documents" value={standing.expired.length} status={dataset.status} figureAtEnd toneFigure />
      </SummaryCards>

      <p className="-my-1 flex items-center gap-2 text-sm text-primary/70">
        Standing: <Pill>{standing.status}</Pill>
      </p>

      <WindowTable
        columns={columns}
        rows={rows}
        fields={fields}
        matches={matches}
        dataset={dataset}
        searchPlaceholder="Search documents by name or type..."
        exportFileName={`documents-${employee.empNo || employee.id}.csv`}
        itemLabel="documents"
      />
    </QuickView>
  );
}

/* --------------------------------------------------------- pending requests */

/**
 * Still waiting - the same reading the Employees table's Pending Requests
 * column counts by, so the count there and the rows here are the same ones.
 */
const WAITING = /pending|awaiting|returned|under review/i;
const isWaiting = (row) => row.source !== "commission" && WAITING.test(String(row.record?.status));

/** Whole days since the request was submitted (its date has no time). */
const waitedDays = (date) => {
  const days = daysUntil(date);
  return days === null ? null : -days;
};

/** The three cards: how long the requests have been waiting. */
const WAIT_BANDS = [
  { key: "day", label: "Pending < 1 Day", tone: "green", test: (days) => days !== null && days < 1 },
  { key: "48h", label: "Pending < 48 Hours", tone: "orange", test: (days) => days === 1 },
  { key: "3d", label: "Pending < 3 Days", tone: "purple", test: (days) => days === 2 },
];

export function RequestsView({ employee, open, onOpenChange }) {
  const { rows: all, dataset } = useRequestRows(employee || { id: null, name: "" });
  if (!employee) return null;

  const rows = all.filter(isWaiting).map((row) => ({
    ...row,
    waited: waitedDays(row.date),
    amount: row.amount,
  }));
  const count = (band) => rows.filter((row) => band.test(row.waited)).length;

  const fields = [
    {
      key: "type",
      label: "Request Type",
      icon: Tags,
      type: "checkbox",
      options: Object.entries(REQUEST_TYPES)
        .filter(([key]) => rows.some((row) => row.type === key))
        .map(([key, type]) => ({ value: key, label: type.label })),
    },
    {
      key: "waiting",
      label: "Waiting",
      icon: Clock,
      type: "radio",
      options: [{ value: "all", label: "Any time" }, ...WAIT_BANDS.map((band) => ({ value: band.key, label: band.label }))],
    },
  ];
  const matches = (row, f) =>
    allows(f.type, row.type) &&
    (!f.waiting || f.waiting === "all" || WAIT_BANDS.find((band) => band.key === f.waiting)?.test(row.waited));

  const columns = [
    { key: "number", header: "Request No.", sort: "text", render: (value) => <span className="numeric-value whitespace-nowrap font-semibold text-primary">{value || "—"}</span> },
    {
      key: "typeLabel",
      header: "Request",
      sort: "text",
      exportValue: (row) => [row.typeLabel, row.summary].filter(Boolean).join(" · "),
      render: (value, row) => {
        const Icon = REQUEST_TYPES[row.type]?.icon || Layers;
        return (
          <div className="flex items-start gap-2.5">
            <Icon className="mt-0.5 size-[18px] shrink-0 text-primary/70" strokeWidth={1.6} aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold text-primary">{value}</p>
              {row.summary && <p className="line-clamp-1 text-xs text-primary/60">{row.summary}</p>}
            </div>
          </div>
        );
      },
    },
    { key: "date", header: "Submitted Date", align: "center", sort: "date", exportValue: (row) => longDate(row.date), render: (value) => <span className="whitespace-nowrap">{longDate(value) || "—"}</span> },
    {
      key: "amount",
      header: "Amount",
      align: "end",
      sort: "money",
      exportValue: (row) => (row.amount == null ? "" : money(row.amount)),
      render: (value) => (value == null ? <span className="text-muted-foreground">—</span> : <Amount value={value} />),
    },
    {
      key: "status",
      header: "Status",
      sort: "status",
      sortOrder: ["Pending", "On Hold"],
      exportValue: (row) => row.statusLabel,
      render: (value) => <Pill mark="dot">{value}</Pill>,
    },
  ];

  return (
    <QuickView open={open} onOpenChange={onOpenChange} icon={FileText} title="Pending Requests" employee={employee}>
      <SummaryCards>
        {WAIT_BANDS.map((band) => (
          <SummaryCard key={band.key} icon={Clock} tone={band.tone} label={band.label} value={count(band)} status={dataset.status} toneFigure />
        ))}
      </SummaryCards>

      <WindowTable
        columns={columns}
        rows={rows}
        fields={fields}
        matches={matches}
        dataset={dataset}
        searchPlaceholder="Search requests by number, type, or description..."
        exportFileName={`pending-requests-${employee.empNo || employee.id}.csv`}
        itemLabel="pending requests"
      />
    </QuickView>
  );
}
