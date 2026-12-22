import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, CalendarDays, Download, Eye, Repeat, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import DateField from "@/components/shared/DateField";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { Attach, checkRequired, Field } from "@/components/shared/formFields";
import { bankingApi } from "@/lib/api/modules/banking";
import { attempt, notify } from "@/lib/api/notice";
import { downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { amountInWords } from "@/lib/amountInWords";
import { amountValue, CURRENCY } from "@/lib/money";
import { AccountCell, longDate, mayCreate, todayIso, useLoad } from "./shared";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { useSavedFilters } from "@/lib/preferences";

const EMPTY = () => ({ transferDate: todayIso(), fromAccountId: "", toAccountId: "", amount: "", reference: "" });

/** The view and download pair at the end of a row, for its attached proof. */
export function FileActions({ path, name }) {
  const paper = { downloadPath: path, fileName: name };
  return (
    <span className="flex items-center gap-2">
      {[
        [Eye, "View", () => viewDocument(paper)],
        [Download, "Download", () => downloadDocument(paper)],
      ].map((spec) => {
        const [Icon, label, act] = spec;
        return (
        <Button
          key={label}
          type="button"
          variant="outline"
          size="icon"
          disabled={!path}
          title={path ? label + " " + name : "No file attached"}
          onClick={(e) => {
            e.stopPropagation();
            act();
          }}
        >
          <Icon className="size-4" aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </Button>
        );
      })}
    </span>
  );
}

/** Account Transfers (Banking sheet 5): money moved between the firm's own accounts. */
export default function AccountTransfers({ accounts, reloadAccounts }) {
  const transfers = useLoad(() => bankingApi.transfers(), []);
  const [draft, setDraft] = useState(EMPTY);
  const [proof, setProof] = useState(null);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [filters, setFilters] = useSavedFilters("account-transfers", {});
  const formRef = useRef(null);

  // The table's Filters (Part I 3.3): either account, and the transfer date.
  const accountOptions = [{ value: "all", label: "All" }, ...accounts.map((a) => ({ value: String(a.id), label: a.bankName + " – " + a.accountNumber }))];
  const fields = [
    { key: "from", label: "From Account", icon: ArrowUpFromLine, type: "radio", options: accountOptions },
    { key: "to", label: "To Account", icon: ArrowDownToLine, type: "radio", options: accountOptions },
    { key: "date", label: "Transfer Date", icon: CalendarDays, type: "dates", wide: true },
  ];
  const is = (value, wanted) => !wanted || wanted === "all" || String(value) === wanted;
  const rows = (transfers.data || []).filter(
    (t) =>
      is(t.fromAccountId, filters.from) &&
      is(t.toAccountId, filters.to) &&
      (!filters.date?.from || (t.transferDate || "") >= filters.date.from) &&
      (!filters.date?.to || (t.transferDate || "").slice(0, 10) <= filters.date.to)
  );
  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const byId = (id) => accounts.find((a) => a.id === Number(id));
  const active = accounts.filter((a) => a.active);

  const save = async () => {
    if (!checkRequired(formRef.current)) return;
    if (draft.fromAccountId === draft.toAccountId) {
      notify("Money cannot be transferred to the account it comes from. Choose another account.");
      return;
    }
    setSaving(true);
    const saved = await attempt(() =>
      bankingApi.addTransfer({ ...draft, amount: Number(draft.amount), proof: proof || undefined })
    );
    setSaving(false);
    if (saved) {
      notify("Transfer " + saved.transferNo + " saved.", "success");
      setDraft(EMPTY());
      setProof(null);
      transfers.reload();
      reloadAccounts();
    }
  };

  const columns = [
    { key: "transferDate", header: "Transfer Date", render: (v) => <span className="whitespace-nowrap">{longDate(v)}</span> },
    {
      key: "transferNo",
      header: "Reference Number",
      hideable: false,
      render: (v, row) => (
        <span className="leading-tight">
          <span className="block font-semibold text-primary">{v}</span>
          {row.reference && <span className="block text-xs text-muted-foreground">{row.reference}</span>}
        </span>
      ),
    },
    {
      key: "fromAccountId",
      header: "Transfer From",
      exportValue: (row) => byId(row.fromAccountId)?.bankName + " " + byId(row.fromAccountId)?.accountNumber,
      render: (v) => <AccountCell account={byId(v)} />,
    },
    {
      key: "toAccountId",
      header: "Transfer To",
      exportValue: (row) => byId(row.toAccountId)?.bankName + " " + byId(row.toAccountId)?.accountNumber,
      render: (v) => <AccountCell account={byId(v)} />,
    },
    {
      key: "amount",
      header: "Amount (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.amount),
      render: (v) => <span className="numeric-value font-bold text-emerald-700">{amountValue(v)}</span>,
    },
    { key: "actions", header: "Actions", sort: false, render: (_, row) => <FileActions path={row.proofPath} name={row.proofName} /> },
  ];

  return (
    <>
      <PageHeader
        icon={Repeat}
        title="Account Transfers"
        crumb="Account Transfers"
        note="Money moved between the firm's own bank accounts."
        action={
          mayCreate() && (
            <Button variant="navy" onClick={() => formRef.current?.querySelector("input")?.focus()}>
              <Repeat className="me-2 size-4" aria-hidden="true" />
              Account Transfers
            </Button>
          )
        }
      />

      {mayCreate() && (
        <Card>
          <CardContent ref={formRef} className="space-y-5 p-4 sm:p-6">
            <p className="border-s-4 border-primary ps-3 text-lg font-bold text-primary">Transfer Between Accounts</p>
            <div className="form-grid">
              <Field id="transferDate" label="Transfer Date" required>
                <DateField id="transferDate" required value={draft.transferDate} max={todayIso()} onChange={(e) => set("transferDate", e.target.value)} />
              </Field>
              <Field id="transferFrom" label="Transfer From" required>
                <Select value={draft.fromAccountId} onValueChange={(v) => set("fromAccountId", v)}>
                  <SelectTrigger id="transferFrom">
                    <SelectValue placeholder="Select source account" />
                  </SelectTrigger>
                  <SelectContent>
                    {active.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.bankName} – {a.accountNumber}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="transferTo" label="Transfer To" required>
                <Select value={draft.toAccountId} onValueChange={(v) => set("toAccountId", v)}>
                  <SelectTrigger id="transferTo">
                    <SelectValue placeholder="Select destination account" />
                  </SelectTrigger>
                  <SelectContent>
                    {/* Never the account the money comes from. */}
                    {active
                      .filter((a) => String(a.id) !== draft.fromAccountId)
                      .map((a) => (
                        <SelectItem key={a.id} value={String(a.id)}>
                          {a.bankName} – {a.accountNumber}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="transferAmount" label="Transfer Amount" required>
                <div className="relative">
                  <Input
                    id="transferAmount"
                    type="number"
                    min="0.001"
                    step="0.001"
                    required
                    value={draft.amount}
                    onChange={(e) => set("amount", e.target.value)}
                    placeholder="Enter amount"
                    className="pe-14"
                  />
                  <span className="pointer-events-none absolute end-1 top-1/2 -translate-y-1/2 rounded bg-secondary px-2 py-1 text-xs font-semibold text-primary">
                    {CURRENCY}
                  </span>
                </div>
              </Field>
              <Field id="transferWords" label="Amount in Words (Auto-generated)">
                <Input id="transferWords" readOnly tabIndex={-1} className="bg-locked text-muted-foreground" value={amountInWords(draft.amount) || "-"} />
              </Field>
              <Field id="transferReference" label="Reference Number">
                <div className="flex gap-2">
                  <Input
                    id="transferReference"
                    value={draft.reference}
                    onChange={(e) => set("reference", e.target.value)}
                    placeholder="Enter reference number"
                  />
                  <Attach file={proof} onPick={setProof} label="transfer proof" />
                </div>
              </Field>
            </div>
            <div className="flex justify-end">
              <Button variant="navy" onClick={save} disabled={saving}>
                <Save className="me-2 size-4" aria-hidden="true" />
                Save Transfer
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <p className="border-s-4 border-primary ps-3 text-lg font-bold text-primary">Account Transfers</p>
          <DataTable
            columns={columns}
            data={rows}
            keepOrder
            itemLabel="transfers"
            exportFileName="account-transfers.csv"
            isLoading={transfers.status === "loading"}
            loadError={transfers.status === "failed" ? "The transfers could not be loaded." : null}
            onRetry={transfers.reload}
            searchPlaceholder="Search by reference number, account, or amount..."
            filters={<FilterPanel fields={fields} value={filters} onChange={(next) => { setFilters(next); setPage(1); }} />}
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
    </>
  );
}
