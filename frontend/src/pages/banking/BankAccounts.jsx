import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, CircleCheck, Database, Landmark, MapPin, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import WorkflowModal, { WorkflowCancel } from "@/components/shared/WorkflowModal";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { checkRequired } from "@/components/shared/formFields";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { useFirm } from "@/lib/firm/context";
import { amountValue, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import BankAccountFields from "./BankAccountFields";
import { arabicName, BankMark, mayCreate } from "./shared";
import { useSavedFilters } from "@/lib/preferences";

const FIELDS = [
  {
    key: "status",
    label: "Status",
    icon: CircleCheck,
    type: "radio",
    options: [
      { value: "all", label: "All" },
      { value: "Active", label: "Active" },
      { value: "Inactive", label: "Inactive" },
    ],
  },
];

const EMPTY = {
  bankName: "",
  bankBranch: "",
  accountName: "",
  accountNumber: "",
  iban: "",
  openingBalance: "",
  accountType: "",
  logo: "",
  active: true,
};

export function StatusPill({ active }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-primary/70"
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "bg-emerald-600" : "bg-slate-400")} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

/** Bank Accounts (Banking sheet 4): every firm account and its book balance. */
export default function BankAccounts({ accounts, accountsStatus, reloadAccounts }) {
  const navigate = useNavigate();
  const { addBankAccount, branches } = useFirm();
  // What a dashboard link may narrow the list by (Part III 10.2); a link's
  // from/to are carried on to the account it opens.
  const [filters, setFilters] = useSavedFilters("bank-accounts", {}, { keys: ["status", "branch"] });
  const fields = [
    ...FIELDS,
    {
      key: "branch",
      label: "Branch",
      icon: MapPin,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...branches.map((branch) => ({ value: String(branch.id), label: branch.name }))],
    },
  ];
  const open = (id) => {
    const asked = new URLSearchParams(window.location.search);
    const period = new URLSearchParams(
      ["from", "to"].filter((key) => asked.get(key)).map((key) => [key, asked.get(key)])
    ).toString();
    navigate("/banking/accounts/" + id + (period ? "?" + period : ""));
  };
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const shown = accounts.filter(
    (a) =>
      (!filters.status || filters.status === "all" || (filters.status === "Active") === Boolean(a.active)) &&
      (!filters.branch || filters.branch === "all" || String(a.branchId ?? "") === String(filters.branch))
  );
  const total = accounts.reduce((sum, a) => sum + Number(a.bookBalance || 0), 0);

  const ready =
    draft.bankName && draft.bankBranch && draft.accountName.trim() && draft.accountNumber.trim() && draft.iban.trim() && draft.openingBalance !== "" && draft.accountType;

  const save = async () => {
    if (!checkRequired() || !ready) return;
    setSaving(true);
    const saved = await addBankAccount({ ...draft, branchId: null, openingBalance: Number(draft.openingBalance) || 0 });
    setSaving(false);
    if (saved) {
      setAdding(false);
      setDraft(EMPTY);
      reloadAccounts();
    }
  };

  const columns = [
    {
      key: "bankName",
      header: "Bank Name",
      hideable: false,
      render: (value, row) => (
        <span className="flex items-center gap-3">
          <BankMark account={row} size="size-10" />
          <span className="leading-tight">
            {arabicName(value) && (
              <span lang="ar" dir="rtl" className="block font-semibold text-primary">
                {arabicName(value)}
              </span>
            )}
            <span className="block font-semibold text-primary">{value}</span>
          </span>
        </span>
      ),
    },
    { key: "accountNumber", header: "Account No.", render: (v) => <span className="numeric-value">{v}</span> },
    { key: "iban", header: "IBAN", render: (v) => <span className="numeric-value whitespace-nowrap">{v || "-"}</span> },
    { key: "swift", header: "SWIFT/BIC", render: (v) => v || "-" },
    {
      key: "bookBalance",
      header: "Book Balance (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.bookBalance),
      render: (v) => <span className="numeric-value font-bold text-primary">{amountValue(v)}</span>,
    },
    {
      key: "active",
      header: "Status",
      exportValue: (row) => (row.active ? "Active" : "Inactive"),
      render: (v) => <StatusPill active={v} />,
    },
    {
      key: "actions",
      header: "",
      sort: false,
      render: (_, row) => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={"Open " + row.bankName + " " + row.accountNumber}
          onClick={(e) => {
            e.stopPropagation();
            open(row.id);
          }}
        >
          <ChevronRight className="size-5 rtl:rotate-180" aria-hidden="true" />
          <span className="sr-only">Open account</span>
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        icon={Landmark}
        title="Bank Accounts"
        crumb="Bank Accounts"
        note="Manage the firm's bank accounts, balances and account details."
        onAdd={mayCreate() ? () => setAdding(true) : undefined}
        addVariant="navy"
        addLabel="Add Bank Account"
      />

      <div className="space-y-4">
          <StatCards count={2}>
            <StatCard compact icon={Database} tone="blue" label="Bank Accounts" value={accounts.length} status={accountsStatus} />
            <StatCard compact icon={Wallet} tone="blue" label="Total Book Balance" value={money(total)} status={accountsStatus} />
          </StatCards>

          <DataTable
            columns={columns}
            data={shown}
            keepOrder
            itemLabel="bank accounts"
            exportFileName="bank-accounts.csv"
            isLoading={accountsStatus === "loading"}
            loadError={accountsStatus === "failed" ? "The bank accounts could not be loaded." : null}
            onRetry={reloadAccounts}
            searchPlaceholder="Search by bank name, account number, IBAN, or SWIFT/BIC..."
            filters={<FilterPanel fields={fields} value={filters} onChange={setFilters} />}
            appliedFilters={filterChips(fields, filters)}
            onRemoveFilter={(chip) => setFilters(withoutChip(filters, chip))}
            onClearFilters={() => setFilters({})}
            onRowClick={(row) => open(row.id)}
            enableColumnSearch={false}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
      </div>

      <WorkflowModal
        open={adding}
        onClose={() => setAdding(false)}
        onDiscard={() => setDraft(EMPTY)}
        size="medium"
        title="Add Bank Account"
        description="A new account of the firm. Its book balance starts at the opening balance."
        footer={
          <>
            <WorkflowCancel onClick={() => setAdding(false)} />
            <Button variant="navy" onClick={save} disabled={saving}>
              Save Bank Account
            </Button>
          </>
        }
      >
        <BankAccountFields draft={draft} set={(name, value) => setDraft((prev) => ({ ...prev, [name]: value }))} />
      </WorkflowModal>
    </>
  );
}
