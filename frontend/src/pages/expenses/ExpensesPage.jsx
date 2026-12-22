import { useState } from "react";
import { useNavigate } from "react-router-dom";
import SummaryStrip from "@/components/shared/SummaryStrip";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import { CalendarRange, CircleDollarSign, FileText, MapPin, UserRound, Wallet } from "lucide-react";
import FilterPanel from "@/components/shared/FilterPanel";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { useExpenses } from "@/lib/expenses/context";
import { useSuppliers } from "@/lib/suppliers/context";
import useDataset from "@/lib/api/useDataset";
import { expenseColumns } from "./expenseColumns";
import { expenseRecords, money } from "./expenseData";
import { branchByName, useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";

/**
 * The boxes above the table, and the filters for it.
 *
 * "All Expenses" receives everything; each of the others is the same table
 * again, narrowed to one kind of expense.
 */
const GROUPS = [
  { key: "all", label: "All Expenses", match: () => true },
  {
    key: "general",
    label: "General Expenses",
    match: (row) =>
      row.lines.some((l) =>
        ["office", "admin-financial", "marketing", "donations", "other"].includes(
          l.typeKey
        )
      ),
  },
  {
    key: "employee",
    label: "Employee Expenses",
    match: (row) =>
      row.lines.some((l) => ["employee", "advances-loans"].includes(l.typeKey)),
  },
  {
    // Salaries are a subcategory rather than a type of their own, so they are
    // read off the classification instead of the type.
    key: "salaries",
    label: "Salaries",
    match: (row) =>
      row.lines.some((l) => l.typeKey === "employee" && l.path[1] === "Salaries"),
  },
  {
    key: "office",
    label: "Office Expenses",
    match: (row) => row.lines.some((l) => l.typeKey === "office"),
  },
  {
    key: "admin-financial",
    label: "Administrative & Financial Expenses",
    match: (row) => row.lines.some((l) => l.typeKey === "admin-financial"),
  },
  {
    key: "marketing",
    label: "Marketing & Business Development",
    match: (row) => row.lines.some((l) => l.typeKey === "marketing"),
  },
  {
    key: "donations",
    label: "Donations & Assistance",
    match: (row) => row.lines.some((l) => l.typeKey === "donations"),
  },
  {
    key: "partner",
    label: "Partner Expenses",
    match: (row) => row.lines.some((l) => l.typeKey === "partner"),
  },
  {
    key: "other",
    label: "Other Expenses",
    match: (row) => row.lines.some((l) => l.typeKey === "other"),
  },
];


/**
 * A total, sitting on the filter it applies.
 *
 * The count sits beside the label because the two answer different questions -
 * how many expenses of this kind there are, and what they came to. A total on
 * its own cannot tell one large expense from twenty small ones.
 */

export default function ExpensesPage() {
  const navigate = useNavigate();
  const { expenses, invoices } = useExpenses();
  const { suppliers } = useSuppliers();
  // The direct expenses and the approved payment requests come from the
  // server (loaded at sign-in): skeleton rows while they land, Retry if they
  // failed. Each row's account is read off the supplier directory, followed
  // so that column refreshes when it loads.
  const dataset = useDataset(["direct expenses", "payment requests"]);
  useDataset(["suppliers"]);

  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [group, setGroup] = useState("all");
  const { branches } = useFirm();
  const [filters, setFilters] = useSavedFilters("expenses", {}, {
    // What a dashboard link may narrow the list by (Part III 10.2): from/to
    // fill Expense Date; a branch comes by number and is filtered by name.
    keys: ["source", "branch"],
    lists: ["supplier", "payment"],
    dates: "dates",
    map: { branch: branchByName(branches) },
    mapDeps: branches,
  });
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };

  const accountFor = (name) => suppliers.find((s) => s.name === name) || null;

  const records = expenseRecords(expenses, invoices);
  const payState = (row) => (row.paid >= row.total - 0.0005 ? "Paid" : row.paid > 0 ? "Partially Paid" : "Unpaid");
  const asOptions = (names) => names.map((name) => ({ value: name, label: name }));
  const FIELDS = [
    {
      key: "supplier",
      label: "Business Partner",
      icon: UserRound,
      type: "checkbox",
      options: asOptions([...new Set(records.map((row) => row.supplier).filter(Boolean))].sort()),
    },
    { key: "payment", label: "Payment Status", icon: CircleDollarSign, type: "checkbox", options: asOptions(["Paid", "Partially Paid", "Unpaid"]) },
    {
      key: "source",
      label: "Recorded As",
      icon: FileText,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "request", label: "Approved Request" },
        { value: "expense", label: "Direct Expense" },
      ],
    },
    {
      // A request names its branch; a direct expense records the one it was spent for.
      key: "branch",
      label: "Branch",
      icon: MapPin,
      type: "radio",
      options: [{ value: "all", label: "All" }, ...branches.map((branch) => ({ value: branch.name, label: branch.name }))],
    },
    { key: "dates", label: "Expense Date", icon: CalendarRange, type: "dates", wide: true },
  ];
  const matches = (row) =>
    (!filters.supplier?.length || filters.supplier.includes(row.supplier)) &&
    (!filters.payment?.length || filters.payment.includes(payState(row))) &&
    (!filters.source || filters.source === "all" || row.source === filters.source) &&
    (!filters.branch || filters.branch === "all" || row.branch === filters.branch) &&
    (!filters.dates?.from || (Boolean(row.date) && row.date >= filters.dates.from)) &&
    (!filters.dates?.to || (Boolean(row.date) && row.date <= filters.dates.to));
  const rows = records
    .filter(GROUPS.find((g) => g.key === group)?.match || (() => true))
    .filter(matches)
    // Newest first to read, though the numbers were given oldest first.
    .slice()
    .reverse();

  const total = rows.reduce((sum, row) => sum + row.total, 0);

  const columns = expenseColumns({ accountFor });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Wallet}
        title="Expenses"
        note={
          <>
            {rows.length} {rows.length === 1 ? "expense" : "expenses"} &middot;{" "}
            {money(total)}
          </>
        }
        onAdd={() => navigate("/expenses/create")}
        addLabel="Add Expense"
      />

      {/* Each cell is also the filter for the table below it */}
      <SummaryStrip
        items={GROUPS.map((option) => {
          const matching = records.filter(option.match);
          return {
            key: option.key,
            label: option.label,
            count: matching.length,
            value: money(matching.reduce((sum, row) => sum + row.total, 0)),
            selected: group === option.key,
            onClick: () => {
              setGroup(option.key);
              setCurrentPage(1);
            },
          };
        })}
      />

      <DataTable
            columns={columns}
            data={rows}
            dataset={dataset}
            searchPlaceholder="Search expenses..."
            exportFileName="expenses.csv"
            enableColumnSearch={false}
            itemLabel="expenses"
            currentPage={currentPage}
            totalPages={Math.ceil(rows.length / pageSize)}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
            appliedFilters={filterChips(FIELDS, filters)}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
          />
    </div>
  );
}
