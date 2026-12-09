import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CircleCheck,
  Clock,
  CloudUpload,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Info,
  Landmark,
  Layers,
  ListChecks,
  Loader2,
  ArrowLeftRight,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import DateField from "@/components/shared/DateField";
import FileDrop from "@/components/shared/FileDrop";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { Field, FormGrid, FormCell, FORM_DIALOG } from "@/components/shared/formFields";
import { bankingApi } from "@/lib/api/modules/banking";
import { downloadDocument } from "@/lib/api/modules/documents";
import { notify, notifyError } from "@/lib/api/notice";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { AccountCell, dateTime, longDate, mayCreate, monthLabel, SignedAmount, useLoad } from "./shared";
import { STATUS_LOOK } from "./BankTransactions";

const STEPS = [
  { icon: CloudUpload, title: "Import Bank Statement", note: "Upload the official statement (PDF/Excel).", tone: "bg-blue-50 text-blue-600" },
  { icon: FileText, title: "Extract Statement Data", note: "AI reads the statement and extracts transactions and details.", tone: "bg-blue-50 text-blue-600" },
  { icon: ArrowLeftRight, title: "Automatic Matching", note: "Compares extracted transactions with SADEED records.", tone: "bg-blue-50 text-blue-600" },
  { icon: AlertTriangle, title: "Review Exceptions", note: "Review only unmatched or suspicious transactions.", tone: "bg-red-50 text-red-600" },
];

/** The statement's own state, and the outcome of reviewing it. */
const reviewOf = (s) =>
  s.status === "Processing"
    ? "progress"
    : s.status === "Failed"
      ? "failed"
      : s.review && s.review.requiringReview > 0
        ? "review"
        : "matched";

const STATUS_PILL = {
  Processed: ["bg-emerald-50 text-emerald-700", CircleCheck],
  Processing: ["bg-blue-50 text-blue-700", Loader2],
  Failed: ["bg-red-50 text-red-700", XCircle],
};

const FIELDS = [
  {
    key: "review",
    label: "Review Status",
    icon: ListChecks,
    type: "radio",
    options: [
      { value: "all", label: "All" },
      { value: "matched", label: "Matched" },
      { value: "review", label: "Needs Review" },
      { value: "progress", label: "In Progress" },
      { value: "failed", label: "Failed" },
    ],
  },
];

const fileSize = (bytes) => (bytes ? (bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB") : "");

/** Import Bank Statement: the account, the file, and the period where the file does not say. */
function ImportDialog({ open, onOpenChange, accounts, onImported }) {
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState(null);
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setAccountId("");
    setFile(null);
    setPeriodFrom("");
    setPeriodTo("");
    setError("");
  };

  const submit = async () => {
    if (!accountId || !file) {
      setError(!accountId ? "Choose the bank account the statement is for." : "Choose the statement file.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await bankingApi.importStatement({ accountId: Number(accountId), file, periodFrom, periodTo });
      notify(
        "Statement imported: " + saved.lineCount + " transactions extracted, " + (saved.review?.matched ?? 0) + " matched automatically.",
        "success"
      );
      reset();
      onImported(saved);
    } catch (e) {
      const first = Object.values(e.errors || {})[0];
      if (first) setError([].concat(first)[0]);
      else notifyError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className={cn("p-0", FORM_DIALOG)}>
        <DialogHeader>
          <DialogTitle>Import Bank Statement</DialogTitle>
          <DialogDescription>Upload the bank&apos;s statement (PDF or Excel). Its transactions are extracted and matched automatically.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 pb-6">
          <FormGrid>
            <Field id="importAccount" label="Bank Account" required>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger id="importAccount">
                  <SelectValue placeholder="Select bank account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.bankName} – {a.accountNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <FormCell span={4}>
              <FileDrop
                accept=".pdf,.xlsx,.csv"
                onFiles={([picked]) => setFile(picked)}
                label="Choose the statement file"
                className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed border-container-border bg-[#F8FAFC] px-4 py-8 text-center transition-colors hover:border-primary/50"
              >
                <CloudUpload className="size-8 text-primary" aria-hidden="true" />
                {file ? (
                  <span className="font-semibold text-primary">
                    {file.name} <span className="font-normal text-muted-foreground">({fileSize(file.size)})</span>
                  </span>
                ) : (
                  <span className="font-semibold text-primary">Drop the statement here, or click to choose</span>
                )}
                <span className="text-xs text-muted-foreground">PDF, Excel (.xlsx) or CSV, up to 20 MB</span>
              </FileDrop>
            </FormCell>

            <Field id="importFrom" label="Statement Period From" note="Leave empty to read it from the statement">
              <DateField id="importFrom" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} />
            </Field>
            <Field id="importTo" label="Statement Period To">
              <DateField id="importTo" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} />
            </Field>
          </FormGrid>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="cancel" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="navy" onClick={submit} disabled={busy}>
              {busy ? <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" /> : <CloudUpload className="me-2 size-4" aria-hidden="true" />}
              {busy ? "Extracting & Matching..." : "Import Statement"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const METHOD = { excel: "Excel, read directly", csv: "CSV, read directly", "pdf-text": "PDF text", ai: "AI extraction" };

/** View Statement and the AI report: one statement, read from the server. */
function StatementDialog({ target, account, onClose }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!target) return undefined;
    let live = true;
    bankingApi
      .statement(target.id)
      .then((s) => live && setData(s))
      .catch(() => live && setData({ error: true }));
    return () => {
      live = false;
    };
  }, [target]);
  const s = data && !data.error && data.id === target?.id ? data : null;
  const report = target?.mode === "report";
  const counts = s?.lines.reduce((m, l) => ({ ...m, [l.status]: (m[l.status] || 0) + 1 }), {}) || {};

  return (
    <Dialog open={Boolean(target)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader>
          <DialogTitle>{report ? "AI Report" : "View Statement"}</DialogTitle>
          <DialogDescription>
            {account ? account.bankName + " – A/C " + account.accountNumber : ""}
            {target ? " · " + longDate(target.periodFrom) + " – " + longDate(target.periodTo) : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-6 pb-6">
          {!s ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{data?.error ? "The statement could not be loaded." : "Loading..."}</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 rounded-lg border border-container-border bg-[#F8FAFC] p-4 text-sm sm:grid-cols-4">
                {[
                  ["Original File", s.fileName],
                  ["Read As", METHOD[s.extractionMethod] || "-"],
                  ["Imported", dateTime(s.importedAt) + (s.importedBy ? " by " + s.importedBy : "")],
                  ["Transactions", s.lineCount],
                  ["Opening Balance", s.openingBalance === null ? "-" : money(s.openingBalance)],
                  ["Closing Balance", s.review?.bankBalance == null ? "-" : money(s.review.bankBalance)],
                  ["SADEED Balance", s.review ? money(s.review.sadeedBalance) : "-"],
                  ["Difference", s.review?.difference == null ? "-" : money(s.review.difference)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-semibold text-primary">{value}</dd>
                  </div>
                ))}
              </dl>

              {report ? (
                <div className="space-y-3 text-sm">
                  <p className="font-semibold text-primary">Matching Result</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {Object.entries(STATUS_LOOK)
                      .filter(([key]) => key !== "not_in_statement")
                      .map(([key, look]) => (
                        <div key={key} className={cn("flex items-center justify-between rounded-md px-3 py-2", look.pill)}>
                          <span>{look.label}</span>
                          <span className="font-bold">{counts[key] || 0}</span>
                        </div>
                      ))}
                  </div>
                  <p className="font-semibold text-primary">Activity</p>
                  <ul className="space-y-1.5">
                    {s.events.map((e, i) => (
                      <li key={i} className="flex gap-2">
                        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary/60" aria-hidden="true" />
                        <span>
                          {e.note} <span className="text-xs text-muted-foreground">({dateTime(e.at)}{e.by ? ", " + e.by : ""})</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {s.failureReason && <p className="text-red-700">{s.failureReason}</p>}
                </div>
              ) : (
                <div className="max-h-[50vh] overflow-auto rounded-lg border border-container-border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-[#F1F5F9] text-start text-xs text-primary">
                      <tr>
                        {["Date", "Description", "Reference", "Amount", "Balance", "Matching"].map((h) => (
                          <th key={h} className="p-2 text-start font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.lines.map((l) => (
                        <tr key={l.id} className="border-t border-container-border">
                          <td className="whitespace-nowrap p-2">{longDate(l.date)}</td>
                          <td className="p-2">{l.description}</td>
                          <td className="p-2">{l.reference || "-"}</td>
                          <td className="p-2 text-end">
                            <SignedAmount value={l.amount} />
                          </td>
                          <td className="numeric-value p-2 text-end">{l.balance === null ? "-" : amountValue(l.balance)}</td>
                          <td className="p-2">{STATUS_LOOK[l.status]?.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Bank Statements (Banking sheet 7): import, the history of imports, and their outcome. */
export default function BankStatements({ accounts }) {
  const navigate = useNavigate();
  const statements = useLoad(() => bankingApi.statements(), []);
  const [importing, setImporting] = useState(false);
  const [card, setCard] = useState("all");
  const [period, setPeriod] = useState("all");
  const [account, setAccount] = useState("all");
  const [status, setStatus] = useState("all");
  const [filters, setFilters] = useState({});
  const [open, setOpen] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const byId = (id) => accounts.find((a) => a.id === Number(id));
  const all = statements.data || [];
  const months = [...new Set(all.map((s) => s.periodTo.slice(0, 7)))].sort().reverse();

  const counts = {
    all: all.length,
    Processed: all.filter((s) => s.status === "Processed").length,
    Processing: all.filter((s) => s.status === "Processing").length,
    review: all.filter((s) => reviewOf(s) === "review").length,
  };

  const rows = all
    .filter((s) => card === "all" || (card === "review" ? reviewOf(s) === "review" : s.status === card))
    .filter((s) => period === "all" || s.periodFrom.slice(0, 7) <= period && s.periodTo.slice(0, 7) >= period)
    .filter((s) => account === "all" || String(s.accountId) === account)
    .filter((s) => status === "all" || s.status === status)
    .filter((s) => !filters.review || filters.review === "all" || reviewOf(s) === filters.review)
    .map((s) => ({ ...s, bankName: byId(s.accountId)?.bankName, accountNumber: byId(s.accountId)?.accountNumber }));

  const pickCard = (key) => {
    setCard((was) => (was === key ? "all" : key));
    setPage(1);
  };

  const columns = [
    {
      key: "bankName",
      header: "Bank Account",
      hideable: false,
      exportValue: (row) => row.bankName + " " + row.accountNumber,
      render: (_, row) => <AccountCell account={byId(row.accountId)} />,
    },
    {
      key: "periodFrom",
      header: "Statement Period",
      exportValue: (row) => longDate(row.periodFrom) + " – " + longDate(row.periodTo),
      render: (_, row) => <span className="whitespace-nowrap">{longDate(row.periodFrom) + " – " + longDate(row.periodTo)}</span>,
    },
    {
      key: "importedAt",
      header: "Import Date",
      exportValue: (row) => dateTime(row.importedAt),
      render: (v) => {
        const [day, time] = dateTime(v).split(", ");
        return (
          <span className="whitespace-nowrap leading-tight">
            <span className="block">{day}</span>
            <span className="block text-xs text-muted-foreground">{time}</span>
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Statement Status",
      render: (v) => {
        const [look, Icon] = STATUS_PILL[v] || STATUS_PILL.Processing;
        return (
          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold", look)}>
            <Icon className={cn("size-3.5", v === "Processing" && "animate-spin")} aria-hidden="true" />
            {v}
          </span>
        );
      },
    },
    {
      key: "fileName",
      header: "Original File",
      render: (v, row) => {
        const Icon = /\.pdf$/i.test(v || "") ? FileText : FileSpreadsheet;
        return (
          <span className="flex items-center gap-2">
            <Icon className={cn("size-6 shrink-0", /\.pdf$/i.test(v || "") ? "text-red-600" : "text-emerald-700")} strokeWidth={1.5} aria-hidden="true" />
            <span className="leading-tight">
              <span className="block font-medium text-primary">{v}</span>
              <span className="block text-xs text-muted-foreground">{fileSize(row.fileSize)}</span>
            </span>
          </span>
        );
      },
    },
    {
      key: "review",
      header: "Review Status",
      sort: false,
      exportValue: (row) =>
        ({ matched: "Matched", review: "Needs Review", progress: "In Progress", failed: "Failed" })[reviewOf(row)],
      render: (_, row) => {
        const state = reviewOf(row);
        if (state === "matched")
          return (
            <span className="inline-flex items-start gap-1.5 whitespace-nowrap rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <CircleCheck className="size-3.5" aria-hidden="true" />
              <span>
                Matched
                <span className="block font-normal">({row.review.matched} / {row.review.total})</span>
              </span>
            </span>
          );
        if (state === "review")
          return (
            <span className="inline-flex items-start gap-1.5 whitespace-nowrap rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              <span>
                Needs Review
                <span className="block font-normal">({row.review.requiringReview} items)</span>
              </span>
            </span>
          );
        if (state === "failed")
          return (
            <span className="text-xs text-red-700" title={row.failureReason}>
              {row.failureReason || "Could not be read"}
            </span>
          );
        return (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            In Progress
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      sort: false,
      render: (_, row) => {
        const done = row.status === "Processed";
        return (
          <span className="flex items-center gap-1.5">
            <Button type="button" variant="outline" size="icon" title="View Statement" onClick={() => setOpen({ ...row, mode: "view" })} disabled={!done}>
              <Eye className="size-4" aria-hidden="true" />
              <span className="sr-only">View Statement</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Download Original"
              disabled={!row.filePath}
              onClick={() => downloadDocument({ downloadPath: row.filePath, fileName: row.fileName })}
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="sr-only">Download Original</span>
            </Button>
            <Button type="button" variant="outline" size="icon" title="View AI Report" onClick={() => setOpen({ ...row, mode: "report" })} disabled={!done}>
              <Sparkles className="size-4" aria-hidden="true" />
              <span className="sr-only">View AI Report</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!done}
              onClick={() => navigate("/banking/transactions?statement=" + row.id)}
            >
              Transactions
              <ArrowRight className="ms-1 size-4 rtl:rotate-180" aria-hidden="true" />
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        icon={FileText}
        title="Bank Statements"
        crumb="Bank Statements"
        note="Import bank statements, extract the data, automatically match transactions, and review exceptions."
        action={
          mayCreate() && (
            <Button variant="navy" onClick={() => setImporting(true)}>
              <CloudUpload className="me-2 size-4" aria-hidden="true" />
              Import Bank Statement
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:space-y-6 sm:p-6">
          {/* How it works - a guide, not a process of its own. */}
          <ol className="grid gap-3 rounded-xl border border-container-border bg-[#F8FAFC] p-4 md:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex items-start gap-3">
                <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", step.tone)}>
                  <step.icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-primary">{step.title}</span>
                  <span className="block text-xs text-muted-foreground">{step.note}</span>
                </span>
                {i < STEPS.length - 1 && <ArrowRight className="mt-3 hidden size-4 shrink-0 text-primary/50 md:block rtl:rotate-180" aria-hidden="true" />}
              </li>
            ))}
          </ol>

          <StatCards count={4}>
            <StatCard compact icon={Landmark} tone="blue" label="Total Statements" value={counts.all} status={statements.status} onClick={() => pickCard("all")} active={card === "all"} />
            <StatCard compact icon={CircleCheck} tone="green" label="Processed" value={counts.Processed} status={statements.status} onClick={() => pickCard("Processed")} active={card === "Processed"} />
            <StatCard compact icon={Clock} tone="orange" label="Processing" value={counts.Processing} status={statements.status} onClick={() => pickCard("Processing")} active={card === "Processing"} />
            <StatCard compact icon={AlertTriangle} tone="red" label="Needs Review" value={counts.review} status={statements.status} onClick={() => pickCard("review")} active={card === "review"} />
          </StatCards>

          <DataTable
            columns={columns}
            data={rows}
            keepOrder
            itemLabel="statements"
            exportFileName="bank-statements.csv"
            isLoading={statements.status === "loading"}
            loadError={statements.status === "failed" ? "The statements could not be loaded." : null}
            onRetry={statements.reload}
            searchPlaceholder="Search by bank account, statement name, or period..."
            enableColumnSearch={false}
            showColumns={false}
            searchClassName="lg:w-72"
            filters={
              <>
                <Select value={period} onValueChange={setPeriod}>
                  <SelectTrigger className="h-9 w-auto gap-2" aria-label="Period">
                    <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Periods</SelectItem>
                    {months.map((m) => (
                      <SelectItem key={m} value={m}>
                        {monthLabel(m)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={account} onValueChange={setAccount}>
                  <SelectTrigger className="h-9 w-auto gap-2" aria-label="Bank account">
                    <Landmark className="size-4 text-primary" aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Bank Accounts</SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.bankName} – {a.accountNumber}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="h-9 w-auto gap-2" aria-label="Statement status">
                    <Layers className="size-4 text-primary" aria-hidden="true" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {["Processed", "Processing", "Failed"].map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FilterPanel fields={FIELDS} value={filters} onChange={setFilters} />
              </>
            }
            appliedFilters={filterChips(FIELDS, filters)}
            onRemoveFilter={(chip) => setFilters(withoutChip(filters, chip))}
            onClearFilters={() => setFilters({})}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />

          <p className="flex items-start gap-3 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-primary">
            <Info className="mt-0.5 size-5 shrink-0 text-blue-600" aria-hidden="true" />
            <span>
              <strong>Important:</strong> AI extracts and analyzes the bank statement data. The system preserves the original file, prevents
              duplicate imports (same account and period), and never changes or creates financial records automatically. All transactions are
              matched and reviewed in Bank Transactions.
            </span>
          </p>
        </CardContent>
      </Card>

      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        accounts={accounts}
        onImported={() => {
          setImporting(false);
          statements.reload();
        }}
      />
      <StatementDialog target={open} account={open && byId(open.accountId)} onClose={() => setOpen(null)} />
    </>
  );
}
