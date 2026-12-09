import { useState } from "react";

import { Card, CardContent } from "@/components/ui/card";
import DataTable from "@/components/shared/DataTable";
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

  const accountFor = (name) => suppliers.find((s) => s.name === name) || null;

  const rows = expenseRecords(expenses, invoices)
    .filter((record) => record.supplier === supplier.name)
    // Newest first to read, though the numbers were given oldest first.
    .slice()
    .reverse();

  const total = rows.reduce((sum, row) => sum + row.total, 0);

  const columns = expenseColumns({ accountFor, includeSupplier: false });

  return (
    <div className="space-y-6">
      {/* The count and the total sit with the title: a total on its own cannot
          tell one large expense from twenty small ones. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="border-s-4 border-primary ps-3 text-lg font-bold text-primary">
            Business Partner Payments
          </h2>
          <span className="text-sm text-muted-foreground">
            {rows.length} {rows.length === 1 ? "expense" : "expenses"}
          </span>
          <span className="text-sm font-bold text-primary">{omr(total)}</span>
        </div>
      </div>

      {/* No card of the supplier's details here: they are on Supplier
          Information, one click away, and repeating them only pushed the
          payments down the page. What is shown is the payments and the way to
          add one. */}

      {/* The business partner is named by the page, so the window does not
          ask for them again. */}
      <AddExpenseRequestDialog
        open={adding}
        partner={supplier}
        onClose={() => setAdding(false)}
        onSubmitted={() => setCurrentPage(1)}
      />

      <Card>
        <CardContent className="p-4 sm:p-6">
          <DataTable
            dataset={dataset}
            columns={columns}
            itemLabel="expenses"
            data={rows}
            searchPlaceholder="Ask about this business partner's expenses..."
            exportFileName="business-partner-expenses.csv"
            enableColumnSearch={false}
            onAdd={() => setAdding(true)}
            addLabel="Add Expense Request"
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </CardContent>
      </Card>
    </div>
  );
}
