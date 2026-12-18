import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Landmark, Pencil, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { bankingApi } from "@/lib/api/modules/banking";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { amountValue, money } from "@/lib/money";
import { arabicName, BankMark, longDate, SignedAmount, useLoad } from "./shared";
import { StatusPill } from "./BankAccounts";
import ActiveFilters from "@/components/shared/ActiveFilters";
import { useListFilter } from "@/lib/useListFilter";

/**
 * One account, opened from Bank Accounts: its details, book balance and the
 * history behind it - every SADEED record that moved money through it.
 * Editing the account itself is done on the account's edit page.
 */
/**
 * The dates a dashboard link narrows the history to (Part III 10.2): the
 * Firm Dashboard's Deposits and Withdrawals open here on their period, and
 * Total In and Total Out then add up the same entries.
 */
const PERIOD = {
  from: { label: "From", display: longDate, match: (row, value) => row.date >= value },
  to: { label: "To", display: longDate, match: (row, value) => row.date <= value },
};

export default function BankAccountDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, status, reload } = useLoad(() => bankingApi.accountEntries(id), [id]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const account = data?.account;
  const linked = useListFilter(PERIOD);
  const rows = linked.apply((data?.data || []).map((row, i) => ({ ...row, id: i })));
  const totalIn = rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const totalOut = rows.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0);

  const columns = [
    { key: "date", header: "Date", render: (v) => <span className="whitespace-nowrap">{longDate(v)}</span> },
    {
      key: "title",
      header: "Transaction Details",
      hideable: false,
      render: (v, row) => (
        <span className="leading-tight">
          <span className="block font-semibold text-primary">{v}</span>
          <span className="block text-xs text-muted-foreground">{(row.details || []).join("  |  ")}</span>
        </span>
      ),
    },
    { key: "kind", header: "Source", render: (v) => "SADEED (" + v + ")" },
    {
      key: "amount",
      header: "Amount (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.amount),
      render: (v) => <SignedAmount value={v} />,
    },
    {
      key: "balance",
      header: "Balance (OMR)",
      align: "end",
      exportValue: (row) => amountValue(row.balance),
      render: (v) => <span className="numeric-value font-semibold text-primary">{amountValue(v)}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        icon={Landmark}
        title={account ? account.bankName : "Bank Account"}
        crumb="Bank Accounts"
        backTo="/banking/accounts"
        note={account ? account.accountName + " · A/C " + account.accountNumber + (account.iban ? " · IBAN " + account.iban : "") : ""}
        action={
          account &&
          CURRENT_USER.role === "admin" && (
            <Button variant="add" onClick={() => navigate("/settings/bank/" + account.id)}>
              <Pencil className="me-2 size-4" aria-hidden="true" />
              Edit Account
            </Button>
          )
        }
      />
      <div className="space-y-4">
          {account && (
            <div className="flex flex-wrap items-center gap-3">
              <BankMark account={account} size="size-12" />
              <div>
                {arabicName(account.bankName) && (
                  <p lang="ar" dir="rtl" className="font-semibold text-primary">
                    {arabicName(account.bankName)}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  {[account.bankBranch, account.accountType, account.swift && "SWIFT " + account.swift].filter(Boolean).join(" · ")}
                </p>
              </div>
              <StatusPill active={account.active} />
            </div>
          )}
          <StatCards count={4}>
            <StatCard compact icon={Wallet} tone="blue" label="Book Balance" value={account ? money(account.bookBalance) : ""} status={status} />
            <StatCard compact icon={Landmark} tone="slate" label="Opening Balance" value={account ? money(account.openingBalance) : ""} status={status} />
            <StatCard compact icon={ArrowDown} tone="green" label="Total In" value={money(totalIn)} status={status} />
            <StatCard compact icon={ArrowUp} tone="red" label="Total Out" value={money(totalOut)} status={status} />
          </StatCards>
          <ActiveFilters filters={linked.active} onClear={linked.clear} resultCount={rows.length} />
          <DataTable
            columns={columns}
            data={rows}
            keepOrder
            itemLabel="transactions"
            exportFileName={"account-" + id + "-history.csv"}
            isLoading={status === "loading"}
            loadError={status === "failed" ? "The account history could not be loaded." : null}
            onRetry={reload}
            searchPlaceholder="Search by reference, description or amount..."
            enableColumnSearch={false}
            currentPage={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
      </div>
    </>
  );
}
