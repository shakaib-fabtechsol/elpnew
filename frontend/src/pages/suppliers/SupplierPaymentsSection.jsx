import { useState } from "react";

import { CalendarRange, CircleDollarSign, MapPin, Wallet } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import ProfileSection from "@/components/shared/ProfileSection";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";
import { useExpenses } from "@/lib/expenses/context";
import { useSuppliers } from "@/lib/suppliers/context";
import useDataset from "@/lib/api/useDataset";
import { expenseRecords } from "@/pages/expenses/expenseData";
import { expenseColumns } from "@/pages/expenses/expenseColumns";
import AddExpenseRequestDialog from "./AddExpenseRequestDialog";
// Amounts here are read against invoices, so they carry the currency and fils.
import { money as omr } from "@/lib/money";

/**
 * Everything the firm has spent with one supplier.
 *
 * The rows are the same expense records the Expenses page shows, read through
 * the same columns - narrowed to this supplier and without the Supplier column,
 * which would repeat the page's own subject on every row. Nothing is held here,
 * so a supplier's ledger cannot drift from the firm's.
 */
export default function SupplierPaymentsSection({ supplier }) {
  const { expenses, invoices } = useExpenses();
  const { suppliers } = useSuppliers();
  // The approved payment requests come from the server (loaded at sign-in):
  // skeleton rows while they land, Retry if they failed. Each row's account is
  // read off the supplier directory, followed so that column refreshes.
  const dataset = useDataset(["payment requests"]);
  useDataset(["suppliers"]);

  // The expense is raised here, in a window over this page, rather than on
  // a page of its own: sending someone away to add one loses both the
  // business partner and the place they were reading. The window files the
  // request on the server (AddExpenseRequestDialog), and the list below is
  // read from the same store, so it is current the moment the window closes.
  const [adding, setAdding] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  // Kept for the person, as on every list (Part I 3.2).
  const [filters, setFilters] = useSavedFilters("partner-payments", {});
  const { branches = [] } = useFirm();
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };

  const accountFor = (name) => suppliers.find((s) => s.name === name) || null;

  // The table's standard Filters (Part I 3.3), as on the Expenses page.
  const payState = (row) => (row.paid >= row.total - 0.0005 ? "Paid" : row.paid > 0 ? "Partially Paid" : "Unpaid");
  const FIELDS = [
    {
      key: "payment",
      label: "Payment Status",
      icon: CircleDollarSign,
      type: "checkbox",
      options: ["Paid", "Partially Paid", "Unpaid"].map((name) => ({ value: name, label: name })),
    },
    {
      key: "branch",
      label: "Branch",
      icon: MapPin,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...branches.map((branch) => ({ value: branch.name, label: branch.name }))],
    },
    { key: "dates", label: "Expense Date", icon: CalendarRange, type: "dates", wide: true },
  ];
  const matches = (row) =>
    (!filters.payment?.length || filters.payment.includes(payState(row))) &&
    (!filters.branch || filters.branch === "all" || row.branch === filters.branch) &&
    (!filters.dates?.from || (Boolean(row.date) && row.date >= filters.dates.from)) &&
    (!filters.dates?.to || (Boolean(row.date) && row.date <= filters.dates.to));

  const rows = expenseRecords(expenses, invoices)
    .filter((record) => record.supplier === supplier.name)
    .filter(matches)
    // Newest first to read, though the numbers were given oldest first.
    .slice()
    .reverse();

  const total = rows.reduce((sum, row) => sum + row.total, 0);

  const columns = expenseColumns({ accountFor, includeSupplier: false });

  return (
    <ProfileSection
      icon={Wallet}
      title="Payments"
      note={
        <>
          {rows.length} {rows.length === 1 ? "expense" : "expenses"} · <span className="font-semibold text-primary">{omr(total)}</span>
        </>
      }
    >
      {/* The business partner is named by the page, so the window does not
          ask for them again. */}
      <AddExpenseRequestDialog
        open={adding}
        partner={supplier}
        onClose={() => setAdding(false)}
        onSubmitted={() => setCurrentPage(1)}
      />

      <DataTable
        dataset={dataset}
        columns={columns}
        itemLabel="expenses"
        data={rows}
        searchPlaceholder="Ask about this business partner's expenses..."
        exportFileName="business-partner-expenses.csv"
        enableColumnSearch={false}
        filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
        appliedFilters={filterChips(FIELDS, filters)}
        onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
        onClearFilters={() => narrow({})}
        onAdd={() => setAdding(true)}
        addLabel="Add Expense Request"
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </ProfileSection>
  );
}
