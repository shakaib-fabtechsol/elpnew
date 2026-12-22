import { useState } from "react";
import {
  AlertTriangle,
  Ban,
  CircleCheck,
  Clock3,
  Coins,
  Files,
  FileText,
  FileWarning,
  Receipt,
  Scale,
  Tags,
  UserRound,
  CalendarRange,
  Hourglass,
  Layers,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { api } from "@/lib/api/client";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { longDate, useLoad } from "@/pages/banking/shared";
import { useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";
import ChangeHistory from "@/components/shared/ChangeHistory";

/**
 * Finance > Invoices: the firm's invoices to its clients.
 *
 * Five cards - Unpaid, Partially Paid, Paid, Cancelled, All - and each shows
 * the table with the columns that matter for it: what has been paid and what
 * is still owed while an invoice is open, the day it was paid once it is,
 * who cancelled it and why once it is cancelled. Columns that repeat what is
 * already on the row start hidden and can be turned on from Columns.
 *
 * An open invoice (unpaid or part paid) shows under its number the client's
 * payment terms, its due date and whether it is within the payment period or
 * overdue - by how many days, in red. The server counts them each day.
 */

const VIEWS = [
  { key: "Unpaid", label: "Unpaid Invoices", icon: FileWarning, tone: "red" },
  { key: "Partially Paid", label: "Partially Paid", icon: Coins, tone: "orange" },
  { key: "Paid", label: "Paid Invoices", icon: CircleCheck, tone: "green" },
  { key: "Cancelled", label: "Cancelled Invoices", icon: Ban, tone: "slate" },
  { key: "all", label: "All Invoices", icon: Files, tone: "blue" },
];

const open = (row) => row.status === "Unpaid" || row.status === "Partially Paid";
const num = (value) => Number(value || 0);
const days = (n) => n + (n === 1 ? " day" : " days");

/** "Primary Case" from the stage the invoice was raised at. */
const caseOf = (row) => (row.stage ? row.stage + " Case" : "—");

function Lines({ children }) {
  return <div className="space-y-0.5 text-xs text-muted-foreground">{children}</div>;
}

/** Where an open invoice stands against its due date: within the period, or overdue in red. */
function Standing({ row, pill = false }) {
  if (row.status === "Paid") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 font-semibold text-emerald-700", pill && "rounded-full bg-emerald-50 px-2.5 py-1 text-xs")}>
        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        {row.paidAt ? "Paid on " + longDate(row.paidAt) : "Paid"}
      </span>
    );
  }
  if (row.status === "Cancelled") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 font-semibold text-slate-600", pill && "rounded-full bg-slate-100 px-2.5 py-1 text-xs")}>
        <Ban className="size-4 shrink-0" aria-hidden="true" />
        {row.cancelledAt ? "Cancelled on " + longDate(row.cancelledAt) : "Cancelled"}
      </span>
    );
  }
  if (row.overdueDays == null) return <span className="text-muted-foreground">—</span>;
  const late = row.overdueDays > 0;
  const Icon = late ? AlertTriangle : Clock3;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-semibold",
        late ? "text-red-600" : "text-amber-700",
        pill && (late ? "rounded-full bg-red-50 px-2.5 py-1 text-xs" : "rounded-full bg-amber-50 px-2.5 py-1 text-xs")
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {late ? "Overdue (" + days(row.overdueDays) + ")" : "Normal (" + days(row.daysLeft ?? 0) + " left)"}
    </span>
  );
}

/** The line under an open invoice's number: within the period (green) or overdue by so many days (red). */
function PeriodLine({ row }) {
  if (!open(row) || row.overdueDays == null) return null;
  const late = row.overdueDays > 0;
  return (
    <p className={cn("flex items-center gap-1.5 text-xs font-semibold", late ? "text-red-600" : "text-emerald-700")}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", late ? "bg-red-600" : "bg-emerald-600")} />
      {late ? "Overdue by " + days(row.overdueDays) : "Within Payment Period"}
    </p>
  );
}

function buildColumns(view, onOpen) {
  const all = view === "all";
  const owed = view === "Unpaid" || view === "Partially Paid";
  const columns = [
    {
      key: "invoiceNo",
      header: "Invoice No.",
      width: "17%",
      align: "start",
      sort: "text",
      hideable: false,
      exportValue: (row) => row.invoiceNo,
      render: (value, row) => (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onOpen(row)}
            className="numeric-value font-semibold text-record-link hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {value}
          </button>
          <Lines>
            <p>Issued: {longDate(row.invoiceDate)}</p>
            <p>Updated: {longDate(row.updatedAt)}</p>
            {row.status === "Cancelled" && <p>Cancelled: {longDate(row.cancelledAt)}</p>}
            {open(row) && (
              <>
                <p>Payment Terms: {row.paymentTerms != null ? days(row.paymentTerms) : "Not set"}</p>
                {row.dueDate && <p>Due Date: {longDate(row.dueDate)}</p>}
              </>
            )}
          </Lines>
          <PeriodLine row={row} />
        </div>
      ),
    },
    {
      key: "clientName",
      header: "Client & Case",
      width: "20%",
      align: "start",
      sort: "text",
      exportValue: (row) => [row.fileNo, row.clientName, row.opponent && "Opponent: " + row.opponent].filter(Boolean).join(" · "),
      render: (value, row) => (
        <div className="space-y-0.5 text-sm">
          <p className="numeric-value font-semibold text-primary">{row.fileNo || "—"}</p>
          <p className="text-primary">{value || "—"}</p>
          {row.opponent && (
            <p className="text-xs text-muted-foreground">
              <span className="italic">Opponent:</span> {row.opponent}
            </p>
          )}
          {row.clientRef && (
            <p className="text-xs text-muted-foreground">
              <span className="italic">Ref:</span> <span className="numeric-value font-semibold">{row.clientRef}</span>
            </p>
          )}
        </div>
      ),
    },
    {
      key: "description",
      header: "Invoice Details",
      width: "17%",
      align: "start",
      sort: "text",
      exportValue: (row) => [caseOf(row), row.description].join(" · "),
      render: (value, row) => (
        <div className="space-y-1 text-sm text-primary">
          <p className="flex items-center gap-2 font-semibold">
            <Scale className="size-4 shrink-0 text-primary/70" aria-hidden="true" />
            {caseOf(row)}
          </p>
          <p className="flex items-center gap-2">
            <Receipt className="size-4 shrink-0 text-primary/70" aria-hidden="true" />
            {value}
          </p>
          <button
            type="button"
            onClick={() => onOpen(row)}
            className="flex items-center gap-2 text-record-link hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FileText className="size-4 shrink-0" aria-hidden="true" />
            View Invoice
          </button>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Invoice Amount (OMR)",
      width: "13%",
      align: "end",
      sort: "money",
      exportValue: (row) => num(row.amount).toFixed(3),
      render: (value) => <span className="numeric-value text-base font-bold text-primary">{money(value)}</span>,
    },
  ];

  if (owed || all || view === "Paid") {
    columns.push({
      key: "paid",
      header: "Payment Details (OMR)",
      width: "15%",
      align: "start",
      sort: "money",
      // An unpaid invoice has nothing paid on it yet: there only on request.
      hidden: view === "Unpaid",
      exportValue: (row) => "Paid " + num(row.paid).toFixed(3) + (num(row.unpaid) > 0 ? " · Outstanding " + num(row.unpaid).toFixed(3) : ""),
      render: (value, row) =>
        row.status === "Cancelled" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-sm text-primary">
            <dt className="text-muted-foreground">Paid:</dt>
            <dd className="numeric-value">{money(value)}</dd>
            {num(row.unpaid) > 0 && (
              <>
                <dt className="text-muted-foreground">Outstanding:</dt>
                <dd className="numeric-value font-semibold">{money(row.unpaid)}</dd>
              </>
            )}
          </dl>
        ),
    });
  }

  if (owed || all) {
    columns.push({
      key: "overdueDays",
      header: all ? "Status" : "Days Due",
      width: "15%",
      align: "start",
      sort: "number",
      exportValue: (row) =>
        row.status === "Paid"
          ? "Paid on " + longDate(row.paidAt)
          : row.status === "Cancelled"
            ? "Cancelled"
            : row.overdueDays > 0
              ? "Overdue (" + days(row.overdueDays) + ")"
              : "Normal (" + days(row.daysLeft ?? 0) + " left)",
      render: (value, row) => <Standing row={row} pill />,
    });
  }

  if (view === "Paid") {
    columns.push({
      key: "paidAt",
      header: "Payment Date",
      width: "15%",
      align: "start",
      sort: "date",
      exportValue: (row) => longDate(row.paidAt),
      render: (value, row) => <Standing row={row} pill />,
    });
  }

  if (view === "Cancelled") {
    columns.push(
      {
        key: "cancelledBy",
        header: "Cancelled By",
        width: "16%",
        align: "start",
        sort: "text",
        exportValue: (row) => [row.cancelledBy, row.cancelledByRole].filter(Boolean).join(" · "),
        render: (value, row) => (
          <div className="flex items-start gap-2.5">
            <UserRound className="mt-0.5 size-5 shrink-0 text-primary/60" aria-hidden="true" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-primary">{value || "—"}</p>
              {row.cancelledByRole && <p className="text-xs text-record-link">{row.cancelledByRole}</p>}
            </div>
          </div>
        ),
      },
      {
        key: "cancellationReason",
        header: "Cancellation Reason",
        width: "16%",
        align: "start",
        sort: "text",
        render: (value) =>
          value ? (
            <span className="inline-block rounded-lg bg-slate-100 px-3 py-1.5 text-sm text-primary">{value}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      }
    );
  }

  return columns;
}

const asOptions = (names) => names.map((name) => ({ value: name, label: name }));

/** The statuses an invoice can have, as the cards name them. */
const STATUSES = ["Unpaid", "Partially Paid", "Paid", "Cancelled"];

/**
 * Days past the due date, in the bands the client set (Part IV 13.10) and the
 * Firm Dashboard's ageing chart links with: Not Yet Due | 1–30 | 31–60 |
 * 61–90 | Over 90 Days.
 */
const AGEING = [
  { value: "not-due", label: "Not Yet Due", min: -Infinity, max: 0 },
  { value: "1-30", label: "1–30 Days", min: 1, max: 30 },
  { value: "31-60", label: "31–60 Days", min: 31, max: 60 },
  { value: "61-90", label: "61–90 Days", min: 61, max: 90 },
  { value: "90+", label: "Over 90 Days", min: 91, max: Infinity },
];

/** "Pending" and "Outstanding", as older links say it, are the invoices not fully paid. */
const statusAlias = (value) =>
  ({ pending: "Unpaid,Partially Paid", outstanding: "Unpaid,Partially Paid" })[value.toLowerCase()] || value;

function matches(row, filters) {
  if (filters.client?.length && !filters.client.includes(row.clientName)) return false;
  if (filters.stage?.length && !filters.stage.includes(row.stage)) return false;
  if (filters.status?.length && !filters.status.flatMap((one) => statusAlias(one).split(",")).includes(row.status)) return false;
  if (filters.branch && filters.branch !== "all" && String(row.branchId ?? "") !== String(filters.branch)) return false;
  if (filters.dates?.from && !(row.invoiceDate && row.invoiceDate >= filters.dates.from)) return false;
  if (filters.dates?.to && !(row.invoiceDate && row.invoiceDate <= filters.dates.to)) return false;
  if (filters.period === "overdue" && !(row.overdueDays > 0)) return false;
  if (filters.period === "within" && row.overdueDays !== 0) return false;
  if (filters.ageing && filters.ageing !== "all") {
    // Ageing is of what is still owed: a paid or cancelled invoice is in no band.
    if (!open(row)) return false;
    const band = AGEING.find((one) => one.value === filters.ageing);
    const days = Number(row.overdueDays || 0);
    if (band && !(days >= band.min && days <= band.max)) return false;
  }
  return true;
}

export default function InvoicesList() {
  const list = useLoad(() => api("invoices"));
  const rows = list.data?.data || [];
  const reasons = list.data?.meta?.reasons || [];
  const [view, setView] = useState("all");
  const { branches } = useFirm();
  const [filters, setFilters] = useSavedFilters("invoices", {}, {
    // What a dashboard link may narrow the list by (Part III 10.2): from/to
    // fill Invoice Date, status takes a list ("Pending" still works).
    keys: ["period", "ageing", "branch"],
    lists: ["client", "stage", "status"],
    dates: "dates",
    // A "+" left unescaped in a link arrives as a space, trimmed away.
    // Older links: "90" and the band that once held both not yet due and 1–30.
    map: { ageing: (value) => (value === "90" ? "90+" : value === "0-30" ? "1-30" : value) },
  });
  // ?invoice=<number> opens that invoice once the list has it (Part III 10.2).
  const [askedInvoice, setAskedInvoice] = useState(() => new URLSearchParams(window.location.search).get("invoice"));
  if (askedInvoice && list.status !== "loading") {
    setAskedInvoice(null);
    const found = rows.find((row) => String(row.invoiceNo) === askedInvoice);
    if (found) setViewing(found);
  }
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [viewing, setViewing] = useState(null);

  const narrow = (next) => {
    setFilters(next);
    setPage(1);
  };
  const choose = (key) => {
    setView(current === key ? "all" : key);
    setPage(1);
  };

  // Part IV 12: the Partially Paid card is there only while such invoices
  // exist - counted on every invoice, so a search or a filter never hides
  // it - and if it was the one selected, Paid Invoices takes its place.
  const hasPartial = list.status === "loading" || rows.some((row) => row.status === "Partially Paid");
  const views = VIEWS.filter((card) => card.key !== "Partially Paid" || hasPartial);
  const current = view === "Partially Paid" && !hasPartial ? "Paid" : view;
  // Part IV 13.6: All Invoices leaves the cancelled ones out.
  const ofView = (key) =>
    key === "all" ? rows.filter((row) => row.status !== "Cancelled") : rows.filter((row) => row.status === key);

  const inView = ofView(current);
  const shown = inView.filter((row) => matches(row, filters));

  const total = (key) => {
    const set = ofView(key);
    // What is still owed on a part-paid invoice; the face value otherwise.
    const sum = set.reduce((acc, row) => acc + (key === "Partially Paid" ? num(row.unpaid) : num(row.amount)), 0);
    return { count: set.length, sum };
  };

  const FIELDS = [
    { key: "status", label: "Status", icon: Layers, type: "checkbox", options: asOptions(STATUSES) },
    { key: "client", label: "Client", icon: UserRound, type: "checkbox", options: asOptions([...new Set(rows.map((row) => row.clientName).filter(Boolean))].sort()) },
    { key: "stage", label: "Case Stage", icon: Tags, type: "checkbox", options: asOptions([...new Set(rows.map((row) => row.stage).filter(Boolean))]) },
    {
      key: "period",
      label: "Payment Period",
      icon: Clock3,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "within", label: "Within Payment Period" },
        { value: "overdue", label: "Overdue" },
      ],
    },
    {
      key: "ageing",
      label: "Days Past Due",
      icon: Hourglass,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...AGEING.map(({ value, label }) => ({ value, label }))],
    },
    {
      key: "branch",
      label: "Branch",
      icon: MapPin,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...branches.map((branch) => ({ value: String(branch.id), label: branch.name }))],
    },
    { key: "dates", label: "Invoice Date", icon: CalendarRange, type: "dates", wide: true },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={Receipt} title="Invoices" note="Manage billing and invoices." />

      <StatCards>
        {views.map((card) => {
          const { count, sum } = total(card.key);
          return (
            <StatCard
              key={card.key}
              icon={card.icon}
              tone={card.tone}
              label={card.label}
              value={count.toLocaleString("en-US")}
              note={{ text: money(sum) + (card.key === "Partially Paid" ? " outstanding" : "") }}
              onClick={() => choose(card.key)}
              active={current === card.key}
              status={list.status === "loading" ? "loading" : list.status === "failed" ? "failed" : undefined}
            />
          );
        })}
      </StatCards>

      <DataTable
        // Each card keeps its own columns, and what was turned on or off in it.
        key={current}
        columns={buildColumns(current, setViewing)}
        data={shown}
        keepOrder
        tableId={"invoices-" + current.toLowerCase().replace(/\s+/g, "-")}
        itemLabel="invoices"
        exportFileName="invoices.csv"
        isLoading={list.status === "loading"}
        loadError={list.status === "failed" ? "The invoices could not be loaded." : null}
        onRetry={list.reload}
        searchPlaceholder="Search invoices..."
        enableColumnSearch={false}
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        appliedFilters={filterChips(FIELDS, filters)}
        onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
        onClearFilters={() => narrow({})}
        filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
      />

      <InvoiceDialog
        invoice={viewing}
        reasons={reasons}
        onClose={() => setViewing(null)}
        onCancelled={() => {
          setViewing(null);
          list.reload();
        }}
      />
    </div>
  );
}

/** One invoice, read only; management can cancel one nothing has been paid on. */
function InvoiceDialog({ invoice, reasons, onClose, onCancelled }) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canCancel = CURRENT_USER.role === "admin" && invoice && invoice.status === "Unpaid";

  const reset = () => {
    setCancelling(false);
    setReason("");
    setNote("");
    setError("");
  };

  const cancel = async () => {
    setBusy(true);
    setError("");
    try {
      await api("invoices/" + invoice.id + "/cancel", { method: "POST", body: { reason, note } });
      reset();
      onCancelled();
    } catch (err) {
      setError(err?.message || "The invoice could not be cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const facts = invoice
    ? [
        ["Invoice No.", invoice.invoiceNo],
        ["Client", invoice.clientName],
        ["Case File", invoice.fileNo],
        ["Opponent", invoice.opponent],
        ["Case Stage", caseOf(invoice)],
        ["Description", invoice.description],
        ["Invoice Date", longDate(invoice.invoiceDate)],
        ["Payment Terms", invoice.paymentTerms != null ? days(invoice.paymentTerms) : "Not set"],
        ["Due Date", invoice.dueDate ? longDate(invoice.dueDate) : "—"],
        ["Invoice Amount", money(invoice.amount)],
        ["Paid", money(invoice.paid)],
        ["Outstanding", money(invoice.unpaid)],
      ]
    : [];

  return (
    <Dialog
      open={Boolean(invoice)}
      onOpenChange={(next) => {
        if (!next) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-3xl gap-0 overflow-y-auto p-0">
        {invoice && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 text-lg font-bold">
                <Receipt className="size-5" aria-hidden="true" />
                Invoice <span className="numeric-value">{invoice.invoiceNo}</span>
              </DialogTitle>
              <DialogDescription>{invoice.clientName}</DialogDescription>
            </DialogHeader>
            <div className="space-y-5 p-6">
              <p className="text-sm">
                <Standing row={invoice} pill />
              </p>
              <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-container-border bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {facts.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 break-words text-sm font-semibold text-primary">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
              {invoice.status === "Cancelled" && (
                <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-primary">
                  Cancelled by <span className="font-semibold">{invoice.cancelledBy}</span>
                  {invoice.cancelledByRole && " (" + invoice.cancelledByRole + ")"} on {longDate(invoice.cancelledAt)} ·{" "}
                  {invoice.cancellationReason}
                </p>
              )}
              {/* The invoice's audit history (Part IV 13.6, 13.18): payments,
                  cancellation and any other change, by whom and when. */}
              {!cancelling && (
                <ChangeHistory
                  key={invoice.id}
                  load={async () => (await api("invoices/" + invoice.id + "/history")).data}
                  note="Every change made to this invoice, newest first"
                />
              )}
              {cancelling && (
                <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-4">
                  <label className="block text-sm font-semibold text-primary" htmlFor="cancel-reason">
                    Cancellation Reason<span className="text-red-600">*</span>
                  </label>
                  <select
                    id="cancel-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-primary sm:w-72"
                  >
                    <option value="">Please select</option>
                    {reasons.map((one) => (
                      <option key={one} value={one}>
                        {one}
                      </option>
                    ))}
                  </select>
                  {reason === "Other" && (
                    <input
                      aria-label="Other reason"
                      value={note}
                      maxLength={160}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Say why"
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-primary"
                    />
                  )}
                  {error && <p className="text-sm text-red-700">{error}</p>}
                </div>
              )}
            </div>
            {canCancel && (
              <DialogFooter className="border-t border-container-border px-6 py-4">
                {cancelling ? (
                  <>
                    <Button type="button" variant="outline" onClick={reset} disabled={busy}>
                      Back
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={cancel}
                      disabled={busy || !reason || (reason === "Other" && !note.trim())}
                    >
                      {busy ? "Cancelling…" : "Cancel Invoice"}
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="destructive" onClick={() => setCancelling(true)}>
                    <Ban aria-hidden="true" />
                    Cancel Invoice
                  </Button>
                )}
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
