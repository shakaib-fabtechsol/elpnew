import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, CreditCard, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFirm } from "@/lib/firm/context";
import { printPayslip } from "@/lib/printPayslip";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { filterChips, withoutChip } from "@/lib/filterChips";
import useDataset from "@/lib/api/useDataset";
import { cn } from "@/lib/utils";
import { money, amountValue } from "@/lib/money";
import {
  SALARY_STATUS_TONE,
  SALARY_TRANSFERRED,
  SALARY_PENDING,
  SALARY_REJECTED,
  salaryHistory,
  salaryHistoryRows,
  salaryPeriod,
  salaryRef,
  isSalaryRequest,
} from "../payrollData";
import { useSavedFilters } from "@/lib/preferences";

/** One figure of the summary: what it is, then how much it was. */
function Part({ label, value }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-muted-foreground">{label}</span>{" "}
      <span className="font-medium text-primary">{value}</span>
    </span>
  );
}

/**
 * What has been paid, month by month.
 *
 * One row to a salary: what the month came to, what was transferred, and how.
 * The net is not stored - it is the three figures beside it, and a stored total
 * could disagree with them.
 */
export default function SalaryHistory({
  history = salaryHistory,
  // What to do when a request's temporary number is clicked.
  onOpenRequest = null,
  // The way to add, at the end of the toolbar.
  onAdd = null,
  addLabel = "Add Salary",
  // Whose salaries these are, for the payslip each paid one prints.
  employee = null,
}) {
  const { firmInfo } = useFirm();
  const [filters, setFilters] = useSavedFilters("salary-history", {});
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  // The salary a notification pointed at (?salary=12, Part V 18.4), shown
  // above the list with its payslip until it is put away.
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("salary");
  // The salaries are loaded at sign-in; read here, where the rows are drawn,
  // so the table shows them coming, or that they could not be fetched.
  const dataset = useDataset(["salaries"]);

  // Newest first, and each row carrying the period it is for so the search
  // finds "September 2026" the way the table writes it.
  const rows = salaryHistoryRows(history).map((row) => ({
    ...row,
    period: salaryPeriod(row),
  }));

  const fields = [
    {
      key: "status",
      label: "Status",
      icon: CheckCircle2,
      type: "checkbox",
      options: [SALARY_TRANSFERRED, SALARY_PENDING, SALARY_REJECTED].map((one) => ({ value: one, label: one })),
    },
    {
      key: "method",
      label: "Transfer Method",
      icon: CreditCard,
      type: "checkbox",
      options: [...new Set(rows.map((row) => row.method).filter(Boolean))].map((one) => ({ value: one, label: one })),
    },
  ];
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const shown = rows.filter(
    (row) =>
      (!filters.status?.length || filters.status.includes(row.status)) &&
      (!filters.method?.length || filters.method.includes(row.method))
  );

  const columns = [
    {
      key: "salaryNo",
      header: "Salary No.",
      hideable: false,
      sort: "text",
      sortValue: salaryRef,
      exportValue: salaryRef,
      // A request that has not been approved opens back into the form: to be
      // followed, corrected, or decided. Where it stands is said under its
      // own number rather than in a column of its own.
      render: (_, row) => (
        <span className="whitespace-nowrap font-bold text-primary">
          {isSalaryRequest(row) && onOpenRequest ? (
            <button
              type="button"
              onClick={() => onOpenRequest(row)}
              className="rounded font-bold text-primary focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {salaryRef(row)}
            </button>
          ) : (
            salaryRef(row)
          )}
          <span
            className={cn(
              "mt-1 flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              SALARY_STATUS_TONE[row.status] || "bg-muted text-muted-foreground"
            )}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
            {row.status}
          </span>
        </span>
      ),
    },
    {
      key: "period",
      header: "Salary Period",
      // "September 2026" reads as words, though it sorts as a date.
      align: "start",
      sort: "date",
      // The period is a month, sorted as the first day of it.
      sortValue: (row) => new Date(row.year, row.month - 1, 1),
      render: (value) => <span className="whitespace-nowrap">{value}</span>,
    },
    {
      // What the month was made of, read left to right: the pay, what was
      // added to it, and what came off. Three figures in one cell, so it is
      // not sorted; the currency is said once, on the net beside them.
      key: "summary",
      header: "Salary Summary",
      align: "start",
      sort: false,
      exportValue: (row) =>
        "Basic " + amountValue(row.basic) + " / Allowances " + amountValue(row.allowances) + " / Deductions " + amountValue(row.deductions),
      render: (_, row) => (
        <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
          <Part label="Basic" value={amountValue(row.basic)} />
          <span className="text-muted-foreground">/</span>
          <Part label="Allowances" value={amountValue(row.allowances)} />
          <span className="text-muted-foreground">/</span>
          <Part label="Deductions" value={amountValue(row.deductions)} />
        </span>
      ),
    },
    {
      // What actually reached the account, which is what the row is for.
      key: "net",
      header: "Net Salary",
      sort: "money",
      exportValue: (row) => row.net,
      render: (value) => <span className="whitespace-nowrap font-bold text-green-700">{money(value)}</span>,
    },
    {
      key: "transfer",
      header: "Transfer Details",
      sort: false,
      exportValue: (row) => [row.method, row.reference].filter(Boolean).join(" / "),
      render: (_, row) => (
        <>
          {row.method}
          {row.reference && (
            <>
              <span className="px-1.5 text-muted-foreground">/</span>
              {row.reference}
            </>
          )}
        </>
      ),
    },
    {
      // Once a salary is paid its payslip is there to open, print or save
      // as a PDF - made from the payment, so it says what was actually paid.
      key: "actions",
      header: "Payslip",
      sort: false,
      exportValue: () => "",
      render: (_, row) =>
        row.status === SALARY_TRANSFERRED && row.salaryNo ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            // As the employee stood when it was paid (Part II 8), where kept.
            onClick={() => printOne(row)}
            title="Open the payslip to print or save as PDF"
          >
            <FileText className="size-4" aria-hidden="true" />
            Payslip
          </Button>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
    },
  ];

  const printOne = (row) =>
    printPayslip(row, { ...employee, name: employee?.name || row.employee, ...(row.paidTo || {}) }, firmInfo);
  const linked = linkedId ? rows.find((row) => String(row.id) === linkedId) : null;
  // Brought into view once it is found - the list may still have been loading.
  const barRef = useRef(null);
  const linkedFound = Boolean(linked);
  useEffect(() => {
    if (linkedFound) barRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [linkedFound, linkedId]);
  const putAway = () => {
    const next = new URLSearchParams(params);
    next.delete("salary");
    setParams(next, { replace: true });
  };

  const table = (
    <DataTable
      columns={columns}
      data={shown}
      tableId="salary-history"
      dataset={dataset}
      itemLabel="salaries"
      keepOrder
      enableColumnSearch={false}
      searchPlaceholder="Ask about salaries..."
      exportFileName="salary-history.csv"
      appliedFilters={filterChips(fields, filters)}
      onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
      onClearFilters={() => narrow({})}
      filters={<FilterPanel fields={fields} value={filters} onChange={narrow} />}
      onAdd={onAdd || undefined}
      addLabel={addLabel}
      currentPage={currentPage}
      pageSize={pageSize}
      onPageChange={setCurrentPage}
      onPageSizeChange={setPageSize}
    />
  );

  if (!linked) return table;
  const paid = linked.status === SALARY_TRANSFERRED && linked.salaryNo;
  return (
    <div className="space-y-3">
      <div ref={barRef} role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        <span className="text-primary">
          Salary for <span className="font-semibold">{linked.period}</span>
          {" · "}
          <span className="font-semibold text-green-700">{money(linked.net)}</span>
          {paid ? "" : " · not paid yet"}
        </span>
        <span className="ms-auto flex items-center gap-2">
          {paid && (
            <Button type="button" variant="outline" size="sm" onClick={() => printOne(linked)}>
              <FileText className="size-4" aria-hidden="true" />
              Payslip
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon" onClick={putAway} aria-label="Close">
            <X className="size-4" aria-hidden="true" />
          </Button>
        </span>
      </div>
      {table}
    </div>
  );
}
