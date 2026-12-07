import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeftRight, FileText, LayoutGrid, Landmark, Repeat, Wallet } from "lucide-react";
import RecordSidebar from "@/components/shared/RecordSidebar";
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
 * Finance > Banking (the client's Banking sheet): its own side menu, and the
 * six pages under it. Bank reconciliation is not a page of its own - it is
 * done on Bank Transactions, against an imported statement.
 */
const BANKING_PAGES = [
  { key: "", label: "Dashboard", icon: LayoutGrid },
  { key: "transactions", label: "Bank Transactions", icon: ArrowLeftRight },
  { key: "accounts", label: "Bank Accounts", icon: Landmark },
  { key: "transfers", label: "Account Transfers", icon: Repeat },
  { key: "receipts", label: "Other Receipts", icon: Wallet },
  { key: "statements", label: "Bank Statements", icon: FileText },
];

export default function BankingPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const accounts = useLoad(() => bankingApi.accounts(), []);
  const section = pathname.replace(/^\/banking\/?/, "").split("/")[0];
  const active = BANKING_PAGES.some((p) => p.key === section) ? section : "";

  if (!mayView()) {
    return <EmptyState>You do not have access to Banking. Ask management to give you Banking in System Permissions.</EmptyState>;
  }

  const shared = { accounts: accounts.data || [], accountsStatus: accounts.status, reloadAccounts: accounts.reload };

  return (
    <div className="flex flex-col items-start gap-4 sm:gap-6 lg:flex-row">
      <RecordSidebar
        id="banking"
        title="Banking"
        header={
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Landmark className="size-6" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="truncate text-xl font-bold text-primary">Banking</p>
          </div>
        }
        active={active}
        onSelect={(key) => navigate("/banking" + (key ? "/" + key : ""))}
        groups={BANKING_PAGES.map((page) => ({ key: page.key, label: page.label, icon: page.icon, link: true }))}
      />

      <div className="w-full min-w-0 flex-1 space-y-4 sm:space-y-6">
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
      </div>
    </div>
  );
}
