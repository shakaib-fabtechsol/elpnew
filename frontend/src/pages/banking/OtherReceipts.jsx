import { useState } from "react";
import { ArrowDown, Database, Landmark, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DataTable from "@/components/shared/DataTable";
import DateField from "@/components/shared/DateField";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { Attach, checkRequired, Field, FORM_DIALOG } from "@/components/shared/formFields";
import { bankingApi } from "@/lib/api/modules/banking";
import { attempt, notify } from "@/lib/api/notice";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue, CURRENCY, money } from "@/lib/money";
import { AccountCell, longDate, mayCreate, todayIso, useLoad } from "./shared";
import { FileActions } from "./AccountTransfers";

const EMPTY = () => ({ receiptDate: todayIso(), description: "", accountId: "", amount: "", reference: "" });

/** Other Receipts (Banking sheet 6): money in that is not a client paying an invoice. */
export default function OtherReceipts({ accounts, reloadAccounts }) {
  const receipts = useLoad(() => bankingApi.receipts(), []);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const byId = (id) => accounts.find((a) => a.id === Number(id));

  const fields = [
    {
      key: "account",
      label: "Credited Account",
      icon: Landmark,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...accounts.map((a) => ({ value: String(a.id), label: a.bankName + " – " + a.accountNumber }))],
    },
  ];
  const rows = (receipts.data || []).filter((r) => !filters.account || filters.account === "all" || String(r.accountId) === filters.account);
  const total = rows.reduce((sum, r) => sum + r.amount, 0);

  const save = async () => {
    if (!checkRequired()) return;
    setSaving(true);
    const saved = await attempt(() => bankingApi.addReceipt({ ...draft, amount: Number(draft.amount), attachment: file || undefined }));
    setSaving(false);
    if (saved) {
      notify("Receipt " + saved.receiptNo + " saved.", "success");
      setAdding(false);
      setDraft(EMPTY());
      setFile(null);
      receipts.reload();
      reloadAccounts();
    }
  };

  const columns = [
    { key: "receiptDate", header: "Receipt Date", render: (v) => <span className="whitespace-nowrap">{longDate(v)}</span> },
    {
      key: "description",
      header: "Description (Reference)",
      hideable: false,
      exportValue: (row) => row.description + " (" + row.receiptNo + ")",
      render: (v, row) => (
        <span className="leading-tight">
          <span className="block font-semibold text-primary">
            {v} ({row.receiptNo})
          </span>
          {row.reference && <span className="block text-xs text-muted-foreground">Ref: {row.reference}</span>}
        </span>
      ),
    },
    {
      key: "accountId",
      header: "Credited Account",
      exportValue: (row) => byId(row.accountId)?.bankName + " " + byId(row.accountId)?.accountNumber,
      render: (v) => <AccountCell account={byId(v)} />,
    },
    {
      key: "amount",
      header: "Amount (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.amount),
      render: (v) => <span className="numeric-value font-semibold text-primary">{amountValue(v)}</span>,
    },
    { key: "actions", header: "Actions", sort: false, render: (_, row) => <FileActions path={row.attachmentPath} name={row.attachmentName} /> },
  ];

  return (
    <>
      <PageHeader
        icon={Wallet}
        title="Other Receipts"
        crumb="Other Receipts"
        note="Record receipts not related to customer invoices (e.g., interest, refunds, adjustments)."
        onAdd={mayCreate() ? () => setAdding(true) : undefined}
        addVariant="navy"
        addLabel="Add Other Receipt"
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:space-y-6 sm:p-6">
          <StatCards count={2} className="max-w-3xl">
            <StatCard compact icon={Database} tone="blue" label="Total Receipts" value={rows.length} status={receipts.status} />
            <StatCard compact icon={ArrowDown} tone="green" label="Total Inflows" value={money(total)} status={receipts.status} />
          </StatCards>
          <DataTable
            columns={columns}
            data={rows}
            keepOrder
            itemLabel="other receipts"
            exportFileName="other-receipts.csv"
            isLoading={receipts.status === "loading"}
            loadError={receipts.status === "failed" ? "The receipts could not be loaded." : null}
            onRetry={receipts.reload}
            searchPlaceholder="Search by description, reference number, or amount..."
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

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className={"p-0 " + FORM_DIALOG}>
          <DialogHeader>
            <DialogTitle>Add Other Receipt</DialogTitle>
            <DialogDescription>Money received that is not a client paying an invoice.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 px-6 pb-6">
            <div className="form-grid">
              <Field id="receiptDate" label="Receipt Date" required>
                <DateField id="receiptDate" required value={draft.receiptDate} max={todayIso()} onChange={(e) => set("receiptDate", e.target.value)} />
              </Field>
              <Field id="receiptAccount" label="Credited Account" required>
                <Select value={draft.accountId} onValueChange={(v) => set("accountId", v)}>
                  <SelectTrigger id="receiptAccount">
                    <SelectValue placeholder="Select account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts
                      .filter((a) => a.active)
                      .map((a) => (
                        <SelectItem key={a.id} value={String(a.id)}>
                          {a.bankName} – {a.accountNumber}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field id="receiptDescription" label="Description" required>
                <Input
                  id="receiptDescription"
                  required
                  maxLength={160}
                  value={draft.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="e.g. Bank Interest, Refund from Supplier"
                />
              </Field>
              <Field id="receiptAmount" label="Amount" required>
                <div className="relative">
                  <Input
                    id="receiptAmount"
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
              <Field id="receiptReference" label="Reference Number">
                <div className="flex gap-2">
                  <Input id="receiptReference" value={draft.reference} onChange={(e) => set("reference", e.target.value)} placeholder="Enter reference number" />
                  <Attach file={file} onPick={setFile} label="receipt" />
                </div>
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="cancel" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button variant="navy" onClick={save} disabled={saving}>
                Save Receipt
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
