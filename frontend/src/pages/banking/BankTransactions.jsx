import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  Check,
  CircleCheck,
  CircleHelp,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Landmark,
  ListChecks,
  Monitor,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/formFields";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import TabBar from "@/components/shared/TabBar";
import EmptyState from "@/components/shared/EmptyState";
import { bankingApi } from "@/lib/api/modules/banking";
import { viewDocument } from "@/lib/api/modules/documents";
import { attempt, notify } from "@/lib/api/notice";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, CURRENCY } from "@/lib/money";
import { cn } from "@/lib/utils";
import { bankShort, dateTime, longDate, mayEdit, SignedAmount, useLoad } from "./shared";

/** How each matching outcome is shown. */
export const STATUS_LOOK = {
  matched: { label: "Matched", icon: Check, pill: "bg-emerald-50 text-emerald-700" },
  missing_in_sadeed: { label: "Missing in SADEED", icon: XCircle, pill: "bg-red-50 text-red-700" },
  amount_mismatch: { label: "Amount Mismatch", icon: XCircle, pill: "bg-red-50 text-red-700" },
  possible_match: { label: "Possible Match", icon: AlertTriangle, pill: "bg-amber-50 text-amber-700" },
  unidentified: { label: "Unidentified Bank Transaction", icon: CircleHelp, pill: "bg-violet-50 text-violet-700" },
  not_in_statement: { label: "Not found in bank statement", icon: AlertTriangle, pill: "bg-orange-50 text-orange-700" },
};

const ACTION = { matched: "view", amount_mismatch: "view", possible_match: "confirm" };

const FIELDS = [
  {
    key: "status",
    label: "Matching Status",
    icon: ListChecks,
    type: "checkbox",
    options: Object.entries(STATUS_LOOK).map(([value, look]) => ({ value, label: look.label })),
  },
  {
    key: "source",
    label: "Source",
    icon: FileText,
    type: "radio",
    options: [
      { value: "all", label: "All" },
      { value: "sadeed", label: "SADEED" },
      { value: "bank", label: "Bank Statement (Extracted)" },
    ],
  },
  {
    key: "reviewed",
    label: "Review",
    icon: CircleCheck,
    type: "radio",
    options: [
      { value: "all", label: "All" },
      { value: "yes", label: "Reviewed" },
      { value: "no", label: "Not reviewed" },
    ],
  },
];

const target = (row) => (row.lineId ? { lineId: row.lineId } : { entryKey: row.entryKey });

const ACTIONS_SAID = {
  imported: "Statement imported",
  auto_matched: "Automatic matching",
  match_confirmed: "Match confirmed",
  matched_manually: "Matched manually",
  match_rejected: "Match rejected",
  note: "Note added",
  reviewed: "Marked as reviewed",
  added_to_sadeed: "Added to SADEED",
};

/** A bank line SADEED has no record of: it can be added to SADEED. */
const ADDABLE = ["missing_in_sadeed", "unidentified"];
const CATEGORIES = ["Bank Charges", "Other"];

function StatusBadge({ row }) {
  const look = STATUS_LOOK[row.status];
  const Icon = look.icon;
  return (
    <span className={cn("inline-flex min-w-0 items-start gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold", look.pill)}>
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="leading-tight">
        {look.label}
        {row.status === "amount_mismatch" && (
          <span className="block text-[10px] font-normal">
            Bank: {amountValue(Math.abs(row.bankAmount))} | SADEED: {amountValue(Math.abs(row.bookAmount))}
          </span>
        )}
        {row.status === "possible_match" && (
          <span className="block text-[10px] font-normal">
            {row.suggestedCount} suggested match{row.suggestedCount === 1 ? "" : "es"}
          </span>
        )}
        {row.reviewed && <span className="block text-[10px] font-normal">Reviewed{row.reviewed.by ? " by " + row.reviewed.by : ""}</span>}
      </span>
    </span>
  );
}

/** View Details: both sides of the item, its status, and everything done on it. */
function DetailsDialog({ row, statementId, account, onClose }) {
  const [history, setHistory] = useState(null);
  useEffect(() => {
    if (!row) return undefined;
    let live = true;
    bankingApi
      .history(statementId, target(row))
      .then((h) => live && setHistory({ id: row.id, list: h }))
      .catch(() => live && setHistory({ id: row.id, list: [] }));
    return () => {
      live = false;
    };
  }, [row, statementId]);
  const list = row && history?.id === row.id ? history.list : null;

  return (
    <Dialog open={Boolean(row)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-3xl p-0">
        <DialogHeader>
          <DialogTitle>Transaction Details</DialogTitle>
          <DialogDescription>{account ? account.bankName + " – A/C " + account.accountNumber : ""}</DialogDescription>
        </DialogHeader>
        {row && (
          <div className="space-y-4 px-6 pb-6 text-sm">
            <StatusBadge row={row} />
            {row.reason && (
              <p className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-primary">
                <Info className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  <span className="block text-xs font-semibold text-amber-800">Why it differs</span>
                  {row.reason}
                </span>
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-container-border p-3">
                <p className="mb-2 flex items-center gap-2 font-semibold text-primary">
                  <Landmark className="size-4" aria-hidden="true" /> Bank Statement (Extracted)
                </p>
                {row.bankAmount === null ? (
                  <p className="text-muted-foreground">Not found in bank statement.</p>
                ) : (
                  <dl className="space-y-1">
                    <div>
                      <dt className="text-xs text-muted-foreground">Description</dt>
                      <dd>{row.bankDescription}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Reference</dt>
                      <dd>{row.bankReference || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Amount</dt>
                      <dd>
                        <SignedAmount value={row.bankAmount} /> {CURRENCY}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
              <div className="rounded-lg border border-container-border p-3">
                <p className="mb-2 flex items-center gap-2 font-semibold text-primary">
                  <Monitor className="size-4" aria-hidden="true" /> SADEED{row.sourceKind ? " (" + row.sourceKind + ")" : ""}
                </p>
                {row.bookAmount === null ? (
                  <p className="text-muted-foreground">
                    {row.suggested
                      ? "Suggested: " + row.suggested.title + " (" + (row.suggested.reference || "-") + "), " + longDate(row.suggested.date) + ", " + amountValue(row.suggested.amount)
                      : "No SADEED record is matched to this transaction."}
                  </p>
                ) : (
                  <dl className="space-y-1">
                    <div>
                      <dt className="text-xs text-muted-foreground">Record</dt>
                      <dd>{row.title}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Details</dt>
                      <dd>{(row.details || []).join(" | ") || "-"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Amount</dt>
                      <dd>
                        <SignedAmount value={row.bookAmount} /> {CURRENCY}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
            <div>
              <p className="mb-2 font-semibold text-primary">Audit Log</p>
              {!list ? (
                <p className="text-muted-foreground">Loading...</p>
              ) : (
                <ul className="space-y-2">
                  {list.map((e, i) => (
                    <li key={i} className="rounded-md bg-[#F8FAFC] px-3 py-2">
                      <span className="font-semibold text-primary">{ACTIONS_SAID[e.action] || e.action}</span>
                      <span className="text-xs text-muted-foreground"> · {e.by} · {dateTime(e.at)}</span>
                      {e.note && <span className="block">{e.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Find Match: what this item could be matched to, the likeliest first. */
function FindMatchDialog({ row, statementId, onClose, onMatched }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    if (!row) return undefined;
    let live = true;
    bankingApi
      .candidates(statementId, target(row))
      .then((c) => live && setList({ id: row.id, items: c }))
      .catch(() => live && setList({ id: row.id, items: [] }));
    return () => {
      live = false;
    };
  }, [row, statementId]);
  const items = row && list?.id === row.id ? list.items : null;

  const choose = async (item) => {
    const lineId = row.lineId || item.lineId;
    const entryKey = row.lineId ? item.key : row.entryKey;
    const result = await attempt(() => bankingApi.match(statementId, lineId, entryKey));
    if (result) {
      notify("Matched.", "success");
      onMatched(result);
    }
  };

  return (
    <Dialog open={Boolean(row)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-3xl p-0">
        <DialogHeader>
          <DialogTitle>Find Match</DialogTitle>
          <DialogDescription>
            {row
              ? (row.lineId ? "SADEED records" : "Unmatched bank statement lines") + " of the same account for " + row.title + " (" + amountValue(row.amount) + " " + CURRENCY + ")"
              : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-auto px-6 pb-6">
          {!items ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading...</p>
          ) : items.length === 0 ? (
            <EmptyState>Nothing unmatched on this account could be matched to it.</EmptyState>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-[#F1F5F9] text-xs text-primary">
                <tr>
                  {["Date", "Details", "Amount", "Difference", ""].map((h) => (
                    <th key={h} className="p-2 text-start font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.key || item.lineId} className="border-t border-container-border hover:bg-[#EDF5FC]">
                    <td className="whitespace-nowrap p-2">{longDate(item.date)}</td>
                    <td className="p-2">
                      <span className="block font-semibold text-primary">{item.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.kind ? "SADEED (" + item.kind + ") · " : ""}
                        {item.reference || "-"}
                      </span>
                    </td>
                    <td className="p-2">
                      <SignedAmount value={item.amount} />
                    </td>
                    <td className={cn("p-2 text-xs", item.difference ? "text-red-600" : "text-emerald-700")}>
                      {item.difference ? amountValue(item.difference) : "Same amount"}
                      <span className="block text-muted-foreground">{item.days} day{item.days === 1 ? "" : "s"} apart</span>
                    </td>
                    <td className="p-2 text-end">
                      <Button size="sm" variant="navy" onClick={() => choose(item)}>
                        Match
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NoteDialog({ row, onClose, onSave }) {
  const [text, setText] = useState("");
  return (
    <Dialog
      open={Boolean(row)}
      onOpenChange={(next) => {
        if (!next) {
          setText("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-lg p-0">
        <DialogHeader>
          <DialogTitle>Add Note</DialogTitle>
          <DialogDescription>{row?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-6 pb-6">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} placeholder="What was found, and what is being done about it" />
          <div className="flex justify-end gap-2">
            <Button variant="cancel" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="navy"
              disabled={!text.trim()}
              onClick={async () => {
                const ok = await onSave(text.trim());
                if (ok) setText("");
              }}
            >
              Save Note
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Add to SADEED: the bank line, as the bank gives it, entered into SADEED -
 * as an expense (money out) or income (money in), as suggested, or the other
 * way by hand. Only the description and an expense's category can be changed.
 */
function AddToSadeedDialog({ row, account, onClose, onAdd }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const suggestion = row?.suggestion;
  const current = draft?.id === row?.id ? draft : { id: row?.id, description: row?.bankDescription || "", category: suggestion?.category || "Other" };
  const set = (key, value) => setDraft({ ...current, [key]: value });
  const add = async (kind) => {
    setBusy(true);
    await onAdd({ kind, description: current.description.trim() || undefined, category: kind === "expense" ? current.category : undefined });
    setBusy(false);
  };
  const out = row ? row.bankAmount < 0 : false;

  return (
    <Dialog open={Boolean(row)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl p-0">
        <DialogHeader>
          <DialogTitle>Add to SADEED</DialogTitle>
          <DialogDescription>Record this bank transaction in SADEED. No money moves: the bank has already moved it.</DialogDescription>
        </DialogHeader>
        {row && (
          <div className="space-y-4 px-6 pb-6 text-sm">
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-container-border p-3">
              <div>
                <dt className="text-xs text-muted-foreground">Date</dt>
                <dd className="font-semibold text-primary">{longDate(row.date)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Amount</dt>
                <dd>
                  <SignedAmount value={row.bankAmount} /> {CURRENCY}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Bank Account</dt>
                <dd className="font-semibold text-primary">{account ? bankShort(account.bankName) + " – " + account.accountNumber : "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Reference</dt>
                <dd className="font-semibold text-primary">{row.bankReference || "-"}</dd>
              </div>
            </dl>
            {suggestion && (
              <p className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-primary">
                {suggestion.ai ? <Sparkles className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" /> : <Info className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" />}
                <span>
                  <span className="block font-semibold">
                    {suggestion.ai ? "AI suggests: " : "Suggested: "}
                    {suggestion.kind === "expense" ? "Expense" + (suggestion.category ? " – " + suggestion.category : "") : "Income (Other Receipt)"}
                  </span>
                  {suggestion.reason}
                </span>
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Field id="addDescription" label="Description" required>
                <Input id="addDescription" maxLength={160} value={current.description} onChange={(e) => set("description", e.target.value)} />
              </Field>
              <Field id="addCategory" label="Expense Category">
                <Select value={current.category} onValueChange={(v) => set("category", v)}>
                  <SelectTrigger id="addCategory">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              {out
                ? "Added as income, this money out would reduce income (for example a reversed interest credit)."
                : "Added as an expense, this money in would reduce expenses (for example a refunded bank charge)."}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="cancel" onClick={onClose}>
                Cancel
              </Button>
              <Button variant={suggestion?.kind === "expense" ? "navy" : "outline"} disabled={busy || !current.description.trim()} onClick={() => add("expense")}>
                Add as Expense
              </Button>
              <Button variant={suggestion?.kind === "income" ? "navy" : "outline"} disabled={busy || !current.description.trim()} onClick={() => add("income")}>
                Add as Income
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const HOW = [
  [ArrowLeftRight, "Automatic Matching", "After a bank statement is imported, its transactions are matched with SADEED's records (invoice payments, expenses, transfers, receipts) by reference, amount and date."],
  [AlertTriangle, "Exceptions Only", "Only exceptions need you: Missing in SADEED, Not found in bank statement, Amount Mismatch, Possible Match and Unidentified transactions."],
  [CalendarDays, "Same Account, Same Closing Date", "SADEED's balance is compared with the bank's for the same account at the statement's closing date."],
  [Plus, "Add to SADEED", "A bank transaction SADEED has no record of (a bank charge, an expense paid but never entered, an unknown credit) can be added to SADEED as an expense or as income, and is matched to it."],
  [ListChecks, "Audit Log", "Every import, automatic match, confirmed or rejected match, addition to SADEED, note and review is recorded with who did it and when."],
  [Info, "Mark as Reviewed", "Only records that the item was reviewed. It does not resolve or remove any financial difference."],
];

/** Bank Transactions (Banking sheet 3): one statement reconciled against SADEED, exceptions first. */
/** A statement's period as the design writes it: "01 – 30 Nov 2026" within one month, else both dates. */
function periodLabel(from, to) {
  const a = longDate(from);
  const b = longDate(to);
  const [, aMonth, aYear] = a.split(" ");
  const [, bMonth, bYear] = b.split(" ");
  if (aMonth === bMonth && aYear === bYear) return a.split(" ")[0] + " – " + b;
  return a + " – " + b;
}

export default function BankTransactions({ accounts }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const statements = useLoad(() => bankingApi.statements(), []);
  const processed = (statements.data || []).filter((s) => s.status === "Processed");
  const asked = Number(params.get("statement")) || null;
  const statement = processed.find((s) => s.id === asked) || processed[0] || null;
  const statementId = statement?.id || null;
  const account = statement ? accounts.find((a) => a.id === statement.accountId) : null;

  const [view, setView] = useState(null);
  const [tab, setTab] = useState("all");
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [details, setDetails] = useState(null);
  const [finding, setFinding] = useState(null);
  const [noting, setNoting] = useState(null);
  const [how, setHow] = useState(false);
  const [adding, setAdding] = useState(null);

  useEffect(() => {
    if (!statementId) return undefined;
    let live = true;
    bankingApi
      .reconciliation(statementId)
      .then((d) => live && setView({ id: statementId, ...d }))
      .catch(() => live && setView({ id: statementId, failed: true }));
    return () => {
      live = false;
    };
  }, [statementId]);
  const data = view?.id === statementId && !view.failed ? view : null;

  // The AI's reading of the rows, asked after they are shown so the table
  // never waits for it; asked again whenever the rows change.
  const [ai, setAi] = useState(null);
  useEffect(() => {
    if (!data) return undefined;
    let live = true;
    bankingApi
      .explain(statementId)
      .then((reading) => live && setAi({ for: data, ...reading }))
      .catch(() => live && setAi({ for: data, engine: "rules", rows: {}, notes: ["The AI service could not be reached, so the system's own reading is shown."] }));
    return () => {
      live = false;
    };
  }, [data, statementId]);
  const reading = data && ai?.for === data ? ai : null;
  const aiRead = reading && reading.engine !== "rules" ? reading : null;
  const loading = statements.status === "loading" || (statementId && !view?.failed && !data);

  const choose = (id) => {
    setParams({ statement: String(id) });
    setPage(1);
  };
  const took = (result) => {
    if (result) setView({ id: statementId, ...result });
    return Boolean(result);
  };
  const act = async (call, said) => {
    const result = await attempt(call);
    if (result) {
      took(result);
      if (said) notify(said, "success");
    }
    return Boolean(result);
  };

  const accountsWithStatements = accounts.filter((a) => processed.some((s) => s.accountId === a.id));
  const periodsOf = processed.filter((s) => s.accountId === statement?.accountId);
  const rows = (data?.rows || [])
    .map((r) => {
      const read = aiRead?.rows?.[r.id];
      if (!read) return r;
      return {
        ...r,
        reason: read.reason || r.reason,
        suggestion: read.suggestion ? { ...read.suggestion, ai: true } : r.suggestion,
        aiRead: true,
      };
    })
    .filter((r) => tab === "all" || (tab === "matched" ? r.status === "matched" : r.status !== "matched"))
    .filter((r) => !filters.status?.length || filters.status.includes(r.status))
    .filter((r) => !filters.source || filters.source === "all" || r.source === filters.source)
    .filter((r) => !filters.reviewed || filters.reviewed === "all" || (filters.reviewed === "yes") === Boolean(r.reviewed));
  const counts = data?.summary.counts || { all: 0, matched: 0, review: 0 };
  const summary = data?.summary;
  const canEdit = mayEdit();

  const openSource = (row) => {
    if (row.source === "sadeed" && row.recordPath) navigate(row.recordPath);
    else if (statement?.filePath) viewDocument({ downloadPath: statement.filePath, fileName: statement.fileName });
  };

  const columns = [
    {
      key: "date",
      header: "Date",
      render: (v) => <span className="whitespace-nowrap">{longDate(v)}</span>,
    },
    {
      key: "title",
      header: "Transaction Details",
      hideable: false,
      exportValue: (row) => row.title + " " + (row.details || []).join(" | "),
      render: (v, row) => (
        <span className="leading-tight">
          <span className="block font-semibold text-primary">{v}</span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <FileText className="size-3 shrink-0" aria-hidden="true" />
            {(row.details || []).join("  |  ") || "-"}
          </span>
        </span>
      ),
    },
    {
      key: "account",
      header: "Bank Account",
      sort: false,
      exportValue: () => (account ? bankShort(account.bankName) + " " + account.accountNumber : ""),
      render: () =>
        account && (
          <span className="flex items-center gap-2">
            <Landmark className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
            <span className="leading-tight">
              <span className="block font-semibold text-primary">{bankShort(account.bankName)}</span>
              <span className="block whitespace-nowrap text-xs text-muted-foreground">A/C: {account.accountNumber}</span>
            </span>
          </span>
        ),
    },
    {
      key: "amount",
      header: "Amount (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.amount),
      render: (v) => <SignedAmount value={v} />,
    },
    {
      key: "source",
      header: (
        <span className="inline-flex items-center gap-1" title="Where the row comes from: SADEED's own record, or the bank's statement where SADEED has none">
          Source <Info className="size-3.5" aria-hidden="true" />
        </span>
      ),
      exportValue: (row) => (row.source === "sadeed" ? "SADEED (" + row.sourceKind + ")" : "Bank Statement (Extracted)"),
      render: (v, row) => (
        <span className="flex items-center gap-2 text-xs">
          {v === "sadeed" ? <Monitor className="size-4 shrink-0 text-primary/70" aria-hidden="true" /> : <Landmark className="size-4 shrink-0 text-primary/70" aria-hidden="true" />}
          <span className="leading-tight">
            <span className="block font-medium text-primary">{v === "sadeed" ? "SADEED" : "Bank Statement"}</span>
            <span className="block text-muted-foreground">({v === "sadeed" ? row.sourceKind : "Extracted"})</span>
          </span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Matching Status",
      exportValue: (row) => STATUS_LOOK[row.status].label,
      render: (_, row) => (
        <span className="block">
          <StatusBadge row={row} />
          {row.reason && (
            <span className="mt-1 line-clamp-2 max-w-64 text-[11px] leading-snug text-muted-foreground" title={row.reason}>
              {row.reason}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      sort: false,
      render: (_, row) => {
        const kind = ACTION[row.status] || "find";
        return (
          <span className="flex items-center gap-1.5">
            {kind === "view" && (
              <Button size="sm" variant="outline" onClick={() => setDetails(row)}>
                <Eye className="me-1.5 size-4" aria-hidden="true" />
                View Details
              </Button>
            )}
            {canEdit && ADDABLE.includes(row.status) && row.lineId && (
              <Button size="sm" variant="navy" onClick={() => setAdding(row)}>
                <Plus className="me-1.5 size-4" aria-hidden="true" />
                Add to SADEED
              </Button>
            )}
            {kind === "find" && (
              <Button size="sm" variant="outline" onClick={() => (canEdit ? setFinding(row) : setDetails(row))}>
                <Search className="me-1.5 size-4" aria-hidden="true" />
                Find Match
              </Button>
            )}
            {kind === "confirm" && (
              <Button
                size="sm"
                variant="outline"
                disabled={!canEdit}
                onClick={() => act(() => bankingApi.match(statementId, row.lineId, row.suggested.key), "Match confirmed.")}
              >
                <Check className="me-1.5 size-4" aria-hidden="true" />
                Confirm Match
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="outline" className="size-8" title="More actions">
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                  <span className="sr-only">More actions</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => openSource(row)}>
                  <ExternalLink className="me-2 size-4" aria-hidden="true" /> Open Source
                </DropdownMenuItem>
                {kind !== "view" && (
                  <DropdownMenuItem onSelect={() => setDetails(row)}>
                    <Eye className="me-2 size-4" aria-hidden="true" /> View Details
                  </DropdownMenuItem>
                )}
                {canEdit && row.lineId && (row.status === "possible_match" || row.entryKey) && (
                  <DropdownMenuItem onSelect={() => act(() => bankingApi.reject(statementId, row.lineId), "Match rejected.")}>
                    <X className="me-2 size-4 text-red-600" aria-hidden="true" /> Reject Suggested Match
                  </DropdownMenuItem>
                )}
                {canEdit && (
                  <DropdownMenuItem onSelect={() => setNoting(row)}>
                    <NotebookPen className="me-2 size-4" aria-hidden="true" /> Add Note
                  </DropdownMenuItem>
                )}
                {canEdit && !row.reviewed && (
                  <DropdownMenuItem onSelect={() => act(() => bankingApi.review(statementId, target(row)), "Marked as reviewed.")}>
                    <Check className="me-2 size-4 text-emerald-700" aria-hidden="true" /> Mark as Reviewed
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        icon={ArrowLeftRight}
        title="Bank Transactions"
        crumb="Bank Transactions"
        note="View all bank transactions, their matching status, and review items that require your attention."
        action={
          <>
            <Button variant="outline" onClick={() => setHow(true)}>
              <Info className="me-2 size-4" aria-hidden="true" />
              How It Works
            </Button>
            <Button variant="outline" onClick={() => navigate("/banking/statements")}>
              <FileText className="me-2 size-4" aria-hidden="true" />
              Bank Statements
            </Button>
          </>
        }
      />

      {statements.status === "ready" && !statement ? (
        <Card>
          <CardContent className="space-y-3 p-6 text-center">
            <EmptyState>No bank statement has been imported yet. Import one to see its transactions matched against SADEED.</EmptyState>
            <Button variant="navy" onClick={() => navigate("/banking/statements")}>
              Go to Bank Statements
              <ArrowRight className="ms-2 size-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-4 p-4 sm:space-y-5 sm:p-6">
            {/* Reconciliation Summary */}
            <div className="grid gap-4 rounded-xl border border-container-border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-lg font-bold text-primary">
                  <Landmark className="size-6" strokeWidth={1.5} aria-hidden="true" />
                  Reconciliation Summary
                </p>
                <div className="flex items-center gap-4 whitespace-nowrap text-sm">
                  <span className="leading-tight">
                    <span className="block font-bold text-primary">{account?.bankName || "-"}</span>
                    <span className="block text-xs text-muted-foreground">A/C: {account?.accountNumber || "-"}</span>
                  </span>
                  <span className="flex items-center gap-2 border-s border-container-border ps-4 leading-tight">
                    <CalendarDays className="size-5 text-primary/70" aria-hidden="true" />
                    <span>
                      <span className="block text-xs text-muted-foreground">Statement Closing Date</span>
                      <span className="block font-semibold text-primary">{summary ? longDate(summary.closingDate) : "-"}</span>
                    </span>
                  </span>
                </div>
              </div>
              {[
                ["SADEED Balance", summary?.sadeedBalance],
                ["Bank Statement Balance", summary?.bankBalance],
              ].map(([label, value]) => (
                <div key={label} className="lg:border-s lg:border-container-border lg:ps-4">
                  <p className="text-xs font-semibold text-primary/80">{label}</p>
                  <p className="numeric-value text-xl font-bold text-primary">{value == null ? "-" : amountValue(value)}</p>
                  <p className="text-xs text-muted-foreground">{CURRENCY}</p>
                </div>
              ))}
              <div className={cn("rounded-lg px-4 py-2", summary?.difference ? "bg-red-50" : "bg-emerald-50")}>
                <p className="text-xs font-semibold text-primary/80">Difference</p>
                <p className={cn("numeric-value text-xl font-bold", summary?.difference ? "text-red-600" : "text-emerald-700")}>
                  {summary?.difference == null ? "-" : amountValue(summary.difference)}
                </p>
                <p className={cn("text-xs", summary?.difference ? "text-red-600" : "text-emerald-700")}>{CURRENCY}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab("review");
                  setFilters({ reviewed: "no" });
                  setPage(1);
                }}
                className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-4 py-3 text-start transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>
                  <span className="block text-xs font-semibold text-primary/80">Items Requiring Review</span>
                  <span className="block text-xl font-bold text-amber-700">{summary ? summary.requiringReview + " Items" : "-"}</span>
                </span>
                <ArrowRight className="size-5 text-amber-700 rtl:rotate-180" aria-hidden="true" />
              </button>
              {summary?.explanation && (
                <p className="flex items-start gap-2 border-t border-container-border pt-3 text-sm text-primary lg:col-span-5">
                  <Info className={cn("mt-0.5 size-4 shrink-0", summary.difference ? "text-red-600" : "text-emerald-700")} aria-hidden="true" />
                  {summary.explanation}
                </p>
              )}
              {summary && counts.review > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-sm text-primary lg:col-span-5">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-blue-600" aria-hidden="true" />
                  {!reading ? (
                    <span className="text-muted-foreground">AI is reading the statement against SADEED…</span>
                  ) : aiRead ? (
                    <span>
                      <span className="block font-semibold">AI: where the statement and SADEED differ</span>
                      {aiRead.overview}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{reading.notes?.[0] || "The system's own reading is shown."}</span>
                  )}
                </div>
              )}
            </div>

            <TabBar
              value={tab}
              onChange={(key) => {
                setTab(key);
                setPage(1);
              }}
              options={[
                { key: "all", label: "All Transactions (" + counts.all + ")" },
                { key: "matched", label: "Matched (" + counts.matched + ")" },
                { key: "review", label: "Needs Review (" + counts.review + ")" },
              ]}
            />

            <DataTable
              columns={columns}
              data={rows}
              keepOrder
              itemLabel="transactions"
              exportFileName="bank-transactions.csv"
              isLoading={Boolean(loading)}
              loadError={view?.failed || statements.status === "failed" ? "The transactions could not be loaded." : null}
              onRetry={() => {
                setView(null);
                statements.reload();
              }}
              searchPlaceholder="Search by reference, description, amount, client, or case..."
              enableColumnSearch={false}
              showColumns={false}
              searchClassName="lg:w-44 2xl:w-56"
              filters={
                <>
                  <Select
                    value={statement ? String(statement.accountId) : ""}
                    onValueChange={(id) => {
                      const latest = processed.find((s) => s.accountId === Number(id));
                      if (latest) choose(latest.id);
                    }}
                  >
                    <SelectTrigger className="h-9 w-auto gap-2 text-[13px]" aria-label="Bank account">
                      <Landmark className="size-4 text-primary" aria-hidden="true" />
                      <SelectValue placeholder="Bank Account" />
                    </SelectTrigger>
                    <SelectContent>
                      {accountsWithStatements.map((a) => (
                        <SelectItem key={a.id} value={String(a.id)}>
                          <span className="hidden 2xl:inline">Bank Account: </span>{bankShort(a.bankName)} – {a.accountNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={statementId ? String(statementId) : ""} onValueChange={(id) => choose(id)}>
                    <SelectTrigger className="h-9 w-auto gap-2 text-[13px]" aria-label="Period">
                      <CalendarDays className="size-4 text-primary" aria-hidden="true" />
                      <SelectValue placeholder="Period" />
                    </SelectTrigger>
                    <SelectContent>
                      {periodsOf.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          <span className="hidden 2xl:inline">Period: </span>{periodLabel(s.periodFrom, s.periodTo)}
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
                The list shows all transactions for the selected bank account and period. Matched transactions require no action. Only items in{" "}
                <strong>Needs Review</strong> need your attention.
              </span>
            </p>
          </CardContent>
        </Card>
      )}

      <DetailsDialog row={details} statementId={statementId} account={account} onClose={() => setDetails(null)} />
      <FindMatchDialog
        row={finding}
        statementId={statementId}
        onClose={() => setFinding(null)}
        onMatched={(result) => {
          took(result);
          setFinding(null);
        }}
      />
      <AddToSadeedDialog
        row={adding}
        account={account}
        onClose={() => setAdding(null)}
        onAdd={async (entry) => {
          const ok = await act(
            () => bankingApi.addToSadeed(statementId, adding.lineId, entry),
            "Added to SADEED as " + (entry.kind === "expense" ? "an expense" : "income") + " and matched."
          );
          if (ok) setAdding(null);
        }}
      />
      <NoteDialog
        row={noting}
        onClose={() => setNoting(null)}
        onSave={async (text) => {
          const ok = await act(() => bankingApi.note(statementId, target(noting), text), "Note added.");
          if (ok) setNoting(null);
          return ok;
        }}
      />
      <Dialog open={how} onOpenChange={setHow}>
        <DialogContent className="max-w-xl p-0">
          <DialogHeader>
            <DialogTitle>How It Works</DialogTitle>
            <DialogDescription>Reconciling a bank statement with SADEED.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-3 px-6 pb-6 text-sm">
            {HOW.map((spec) => {
              const [Icon, title, text] = spec;
              return (
              <li key={title} className="flex gap-3">
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-primary">{title}</span>
                  {text}
                </span>
              </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
