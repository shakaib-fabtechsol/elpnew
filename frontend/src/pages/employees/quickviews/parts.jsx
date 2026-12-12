import { useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { Bone } from "@/components/shared/TableStates";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { cn } from "@/lib/utils";
import { tintOf } from "./helpers";
import { STAT_CARD } from "@/components/shared/StatCard";

/**
 * What the windows opened from a table share, as the client's designs draw
 * them (Leave Details, Salary Details, Employee Documents, Pending Requests):
 * the navy head naming the employee, a row of tinted summary cards, and the
 * system's own table under them - search (Ctrl + K), Filters, rows per page
 * and Excel - with the history in it.
 */

/** The window frame: the employee named under the title in the navy head. */
export function QuickView({ open, onOpenChange, icon, title, employee, width = 1100, children }) {
  const Icon = icon;
  // The control that opened the window, to give focus back to on closing.
  const opener = useRef(null);
  const frame = useRef(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={frame}
        className="max-h-[92vh] max-w-none gap-5 overflow-y-auto"
        style={{ width: `min(${width}px, 95vw)` }}
        // Focus moves into the window and back out again without scrolling
        // the page: closing a window returns the person to the same place in
        // the table they opened it from.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          opener.current = document.activeElement;
          event.currentTarget.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus?.({ preventScroll: true });
        }}
        // Ctrl + K means this window's search while it is open, not the list
        // behind it.
        onKeyDownCapture={(event) => {
          if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
          const search = frame.current?.querySelector("[data-list-search]");
          if (!search) return;
          event.preventDefault();
          event.stopPropagation();
          search.focus();
          search.select?.();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-xl font-bold">
            <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-base font-medium">
            {employee?.name} <span className="px-1.5">|</span> {employee?.empNo}
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}


/** The figure of a card, or a placeholder while its records load. */
export function Figure({ status, className, children }) {
  if (status === "loading") return <Bone className="mt-1 h-7 w-16" />;
  return (
    <span className={cn("numeric-value block font-bold leading-tight", className)}>
      {status === "failed" ? "–" : children}
    </span>
  );
}

/**
 * One compact summary card: the icon, the title (and a short note under it),
 * and the figure - under the title, or at the far end where the design puts
 * it there (Expiring Soon, Expired Documents). `toneFigure` colours the
 * figure in the card's own colour, as the counts in the designs are.
 */
export function SummaryCard({ icon, tone = "blue", label, note, value, status, figureAtEnd = false, toneFigure = false }) {
  const Icon = icon;
  const tint = tintOf(tone);
  const figure = (
    <Figure status={status} className={cn("text-[28px]", toneFigure ? tint.figure : "text-primary")}>
      {value}
    </Figure>
  );
  return (
    <div className={cn("flex min-w-0 items-center gap-4", STAT_CARD)}>
      <Icon className={cn("size-9 shrink-0", tint.icon)} strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-bold leading-tight text-primary">{label}</p>
        {note && <p className="text-sm text-primary/60">{note}</p>}
        {!figureAtEnd && figure}
      </div>
      {figureAtEnd && <div className="shrink-0">{figure}</div>}
    </div>
  );
}

/** A row of summary cards, equal widths. */
export function SummaryCards({ children, className }) {
  return <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>{children}</div>;
}

/** The pills the window tables use. */
const PILL = {
  Paid: "bg-emerald-50 text-emerald-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Active: "bg-emerald-50 text-emerald-700",
  Complete: "bg-emerald-50 text-emerald-700",
  Transferred: "bg-emerald-50 text-emerald-700",
  "Encashed – Paid": "bg-emerald-50 text-emerald-700",
  Pending: "bg-amber-50 text-amber-700",
  "Awaiting Payment": "bg-amber-50 text-amber-700",
  "Expiring Soon": "bg-amber-50 text-amber-700",
  "On Hold": "bg-orange-50 text-orange-700",
  Incomplete: "bg-orange-50 text-orange-700",
  Rejected: "bg-red-50 text-red-700",
  Expired: "bg-red-50 text-red-700",
  Missing: "bg-red-50 text-red-700",
};

/**
 * A status pill. `mark` puts the design's mark before the word: a tick
 * (Paid in Salary Details) or a dot (Pending in Pending Requests).
 */
export function Pill({ children, mark }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold",
        PILL[children] || "bg-slate-100 text-slate-700"
      )}
    >
      {mark === "check" && <CircleCheck className="size-4" strokeWidth={2} aria-hidden="true" />}
      {mark === "dot" && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/**
 * The history table of a window: the system's table, with its toolbar -
 * search, Filters, rows per page, Excel - as the designs draw it (no
 * Columns menu there). The filters are the window's own; nothing is
 * applied until Apply, as everywhere else.
 */
export function WindowTable({ columns, rows, fields = [], matches, searchPlaceholder, exportFileName, itemLabel, isLoading, loadError, onRetry, dataset }) {
  const [filters, setFilters] = useState({});
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const shown = matches ? rows.filter((row) => matches(row, filters)) : rows;
  return (
    <DataTable
      columns={columns}
      data={shown}
      tableId={exportFileName}
      dataset={dataset}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={onRetry}
      itemLabel={itemLabel}
      keepOrder
      freezeHeader={false}
      enableColumnSearch={false}
      searchPlaceholder={searchPlaceholder}
      exportFileName={exportFileName}
      appliedFilters={filterChips(fields, filters)}
      onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
      onClearFilters={() => narrow({})}
      filters={fields.length ? <FilterPanel fields={fields} value={filters} onChange={narrow} /> : undefined}
      currentPage={currentPage}
      pageSize={pageSize}
      onPageChange={setCurrentPage}
      onPageSizeChange={setPageSize}
    />
  );
}

