import { Navigate, Route, Routes } from "react-router-dom";
import { ArrowLeftRight, FileText, LayoutGrid, Landmark, Repeat, Wallet } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import { bankingApi } from "@/lib/api/modules/banking";
import { mayView, useLoad } from "./shared";
import BankingDashboard from "./BankingDashboard";
import BankTransactions from "./BankTransactions";
import BankAccounts from "./BankAccounts";
import BankAccountDetails from "./BankAccountDetails";
import AccountTransfers from "./AccountTransfers";
import OtherReceipts from "./OtherReceipts";
import BankStatements from "./BankStatements";

/**
 * Finance > Accounting Records > Banking (the client's Banking sheet): the
 * six pages under it, listed in Accounting Records' side menu
 * (AccountingSection). Bank reconciliation is not a page of its own - it is
 * done on Bank Transactions, against an imported statement.
 */
export const BANKING_PAGES = [
  { key: "", label: "Dashboard", icon: LayoutGrid },
  { key: "transactions", label: "Bank Transactions", icon: ArrowLeftRight },
  { key: "accounts", label: "Bank Accounts", icon: Landmark },
  { key: "transfers", label: "Account Transfers", icon: Repeat },
  { key: "receipts", label: "Other Receipts", icon: Wallet },
  { key: "statements", label: "Bank Statements", icon: FileText },
];

export default function BankingPage() {
  const accounts = useLoad(() => bankingApi.accounts(), []);

  if (!mayView()) {
    return <EmptyState>You do not have access to Banking. Ask management to give you Banking in System Permissions.</EmptyState>;
  }

  const shared = { accounts: accounts.data || [], accountsStatus: accounts.status, reloadAccounts: accounts.reload };

  return (
    <Routes>
      <Route index element={<BankingDashboard {...shared} />} />
      <Route path="transactions" element={<BankTransactions {...shared} />} />
      <Route path="accounts" element={<BankAccounts {...shared} />} />
      <Route path="accounts/:id" element={<BankAccountDetails {...shared} />} />
      <Route path="transfers" element={<AccountTransfers {...shared} />} />
      <Route path="receipts" element={<OtherReceipts {...shared} />} />
      <Route path="statements" element={<BankStatements {...shared} />} />
      <Route path="*" element={<Navigate to="/banking" replace />} />
    </Routes>
  );
}
