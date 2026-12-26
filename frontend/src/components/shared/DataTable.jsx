import { useEffect, useRef, useState } from "react";
import ExcelIcon from "./ExcelIcon";
import { offerActionSlot } from "@/lib/pageActions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import AiSearch from "./AiSearch";
import { closeSquareClass } from "@/components/ui/dialog";
import { SkeletonCell, LoadError } from "./TableStates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Columns3,
  GripVertical,
  Plus,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import useShowLoading from "@/lib/useShowLoading";
import { cn } from "@/lib/utils";
import { toCsv, downloadCsv } from "@/lib/csv";
import { smartSearch } from "@/lib/search/smartSearch";
import { useTableColumns } from "@/lib/tableColumns";
import { sortTypeOf, sortRows, nextSort } from "@/lib/sorting";
import { SortButton } from "./SortMark";
import EmptyState from "./EmptyState";
import { Switch } from "@/components/ui/switch";
import { EyeOff } from "lucide-react";

/**
 * A column's heading: the title and nothing else.
 *
 * What a column is made of is plain from the cells under it, so the bracketed
 * explanation that used to follow the title only lengthened the header row.
 * Columns may still carry a `subHeader` - it is simply not shown.
 */
function ColumnHeading({ header }) {
  return header;
}

/** The thin upright rule between the toolbar's groups. */
function ToolbarRule() {
  return <span aria-hidden="true" className="hidden h-8 w-px bg-container-border sm:block" />;
}

/**
 * The fixed app header that a frozen toolbar holds under: its height is set
 * by the layout (--app-header), as it is taller where a module's row of tabs
 * shows under it. The column headings hold under the toolbar, whose height is
 * measured rather than counted, because it wraps and grows a row of filter
 * chips.
 */
const APP_HEADER = "var(--app-header, 73px)";

export default function DataTable({
  columns,
  data,
  searchPlaceholder = "Search...",
  // Extra classes for the toolbar row (e.g. "pt-8" when the filters carry labels over them).
  toolbarClassName,
  onSearch,
  onPageChange,
  onPageSizeChange,
  currentPage = 1,
  pageSize = 100,
  /**
   * Where the rows come from: what useDataset returns for the datasets loaded
   * at sign-in ("employees", "leaves" - see lib/api/modules). The page calls
   * useDataset itself, so the page re-renders with the fresh records when
   * they arrive, and hands the result here:
   *
   *   const employees = useDataset(["employees", "leaves"]);
   *   <DataTable dataset={employees} data={...} />
   *
   * The table then shows skeleton rows while it loads, and "Unable to load
   * ..." with Retry if it failed - Retry reloads only that data and keeps the
   * search, filters, sorting, page and page size. A list kept only in the
   * browser passes none.
   */
  dataset,
  // The same three, for a page that fetches its rows itself.
  isLoading = false,
  loadError = false,
  onRetry,
  showExport = true,
  /**
   * Called before a file is made, with { scope: "view" | "all", rows }: a
   * page that must put exports on record (Payroll) answers false to stop it.
   */
  onExport,
  // The Columns menu, for choosing which columns show.
  showColumns = true,
  /**
   * "sheet": the table as the client's Employees sheet draws it - bold
   * headings, a thin rule between columns, plain white rows, and the
   * Additional Columns strip as a box of its own under the table. Columns
   * align by what they hold (lib/tableAlign.js); a column says `align:
   * "start" | "end" | "center"` only where its values cannot be told by.
   */
  look = "sheet",
  itemLabel,
  exportFileName = "export.csv",
  // What this table's column choices are kept under, where one file name is
  // shared by two tables on a page.
  tableId,
  onAdd,
  addLabel = "Add",
  // Further ways to add, as [{ label, onClick }], before the main one.
  moreAdds = [],
  // The search box's width, where a list needs room for more on its row.
  searchClassName,
  /**
   * Standard 08: a short Add or Edit form, opened inside this container
   * rather than in a card above it or a window over it.
   *
   * `addPanel` is what the form draws, `addPanelTitle` names the action and
   * `addPanelNote` carries whatever context the person needs while filling
   * it in. While it is open the Add button is hidden, so the same form
   * cannot be opened twice, and the table stays where it was - same search,
   * same filters, same page, same scroll.
   *
   * For short forms only. Anything longer than two rows belongs on a page of
   * its own with a way back.
   */
  addPanel,
  addPanelTitle,
  addPanelNote,
  onAddPanelClose,
  filters,
  /**
   * What the list is narrowed by, as [{ key, label, value }] - and the two
   * ways out of it. Supplied by the page rather than worked out here, because
   * only the page knows what its own filters mean.
   */
  appliedFilters = [],
  onRemoveFilter,
  onClearFilters,
  onRowClick,
  // Says whether a row is the one chosen (open beside the list, say): it is
  // drawn #DCEAF7, over both hover and zebra.
  rowSelected,
  enableColumnSearch = true,
  /**
   * The system's sorting standard (lib/sorting.js) is on for every table.
   * Each column sorts the way its type says - text A-Z, numbers and money by
   * their value, dates by time, statuses by their defined order - and a
   * column of descriptive or combined information says `sort: false`.
   */
  enableSorting = true,
  // Says whether a row's record has ended - cancelled, inactive, expired.
  // Those are kept, but they belong under the live ones.
  endedRow,
  // The data already arrives in the order it should be read in (a schedule,
  // or a list sorted by its own date), so the table leaves it alone.
  keepOrder = false,
  /**
   * Excel's Freeze Panes, on every list. As the page scrolls, the toolbar
   * holds under the app header and the column headings under the toolbar, so
   * search, filters, export and the headings stay in sight whichever record
   * is being read - with one scrollbar, the page's own. Turned off only for a
   * table that sits inside a box of its own that scrolls.
   */
  freezeHeader = true,
}) {
  const [searchValue, setSearchValue] = useState("");
  const loading = isLoading || dataset?.status === "loading";
  // The shimmer only once the wait is long enough to notice (see useShowLoading).
  const showLoading = useShowLoading(loading);
  const failed = Boolean(loadError) || dataset?.status === "failed";
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    try {
      await (onRetry ? onRetry() : dataset.retry());
    } finally {
      setRetrying(false);
    }
  };
  const toolbarRef = useRef(null);
  const actionSlot = useRef(null);
  useEffect(() => offerActionSlot(actionSlot.current), []);
  const [toolbarHeight, setToolbarHeight] = useState(0);
  // The styled scroll area scrolls both ways, which would hold a frozen
  // heading inside it instead of against the page.
  const Scroller = freezeHeader ? "div" : ScrollArea;

  // The toolbar's height changes as it wraps on a narrow screen and as filter
  // chips come and go, and the table's box has to shrink or grow with it.
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!freezeHeader || !toolbar) return;
    const observer = new ResizeObserver(() => setToolbarHeight(toolbar.offsetHeight));
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, [freezeHeader]);
  // Wider than its card (many columns, a narrow screen): a frozen table can
  // no longer be left unboxed, or its right-hand columns are cut off. It
  // then scrolls sideways in a box of its own, held under the frozen toolbar
  // and no taller than the screen, with its headings held at the box's top.
  const tableRef = useRef(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const table = tableRef.current;
    const box = table?.parentElement;
    if (!freezeHeader || !table || !box) return;
    const measure = () => setWide(table.offsetWidth > box.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    observer.observe(box);
    return () => observer.disconnect();
  }, [freezeHeader]);
  const [columnFilters, setColumnFilters] = useState({});

  /**
   * Which columns show, and in what order - kept for each person, so a table
   * comes back as they left it (lib/tableColumns.js). A column marked
   * `hidden: true` starts hidden and can be turned on from Columns; a column
   * marked `hideable: false` (the record's own name or number, usually the
   * first) is always shown, and the actions column stays last.
   */
  const { hiddenKeys, ordered, toggleColumn, moveColumn, resetColumns, customised, keptRows, keepRows } =
    useTableColumns(columns, tableId || exportFileName);
  // Rows per page as the person last chose it for this table (Part I 3.2),
  // taken up once when the table opens.
  const rowsTaken = useRef(false);
  useEffect(() => {
    if (rowsTaken.current) return;
    rowsTaken.current = true;
    if (keptRows && keptRows !== pageSize && onPageSizeChange) onPageSizeChange(keptRows);
  }, [keptRows, pageSize, onPageSizeChange]);
  const hideable = (column) =>
    column.hideable !== false &&
    column !== columns[0] &&
    column.key !== "actions" &&
    Boolean(column.header);
  const movable = (column) => column.key !== "actions" && Boolean(column.header);
  const [dragged, setDragged] = useState(null);
  const shownColumns = ordered.filter((column) => !hiddenKeys.has(column.key));
  const optionalColumns = columns.filter((column) => column.optional);
  // Column key and direction, or null while the table is in its natural order.
  const [sort, setSort] = useState(null);

  // Off, then ascending, then descending, then back to the order the data came
  // in - so a sort can always be taken back off.
  const toggleSort = (columnKey) => setSort((prev) => nextSort(prev, columnKey));

  const handleSearch = (value) => {
    setSearchValue(value);
    if (onSearch) {
      onSearch(value);
    }
    // Standard 06: a narrowed list is read from its first page. Staying on
    // page four of a list that now holds two is an empty table with no
    // reason given for it.
    if (onPageChange && currentPage !== 1) onPageChange(1);
  };

  const handleColumnFilterChange = (columnKey, value) => {
    setColumnFilters(prev => ({
      ...prev,
      [columnKey]: value
    }));
  };

  // Contextual search over every value on the row. Skipped when the parent
  // handles searching itself via onSearch.
  const searchedData = onSearch ? data : smartSearch(data, searchValue);

  // Filter data based on column filters
  const filteredData = enableColumnSearch ? searchedData.filter(row => {
    return Object.entries(columnFilters).every(([columnKey, filterValue]) => {
      if (!filterValue) return true;
      const cellValue = row[columnKey];
      if (cellValue === null || cellValue === undefined) return false;
      return String(cellValue).toLowerCase().includes(filterValue.toLowerCase());
    });
  }) : searchedData;

  /**
   * How each column sorts, read once from the whole list rather than the page
   * on screen, so a column does not change type as the pages turn.
   */
  const sortTypes = Object.fromEntries(
    columns.map((column) => [
      column.key,
      enableSorting ? sortTypeOf(column, data) : false,
    ])
  );

  /**
   * Newest first, until somebody sorts a column.
   *
   * Every record is numbered as it is created, so the highest id is the most
   * recent - and the most recent is what a list is opened to find. Rows
   * without a numeric id keep the order they came in.
   */
  const newestFirst =
    keepOrder || !filteredData.every((row) => typeof row.id === "number")
      ? filteredData
      : [...filteredData].sort((a, b) => b.id - a.id);

  const sortedData = (() => {
    if (!sort) return newestFirst;
    const column = columns.find((c) => c.key === sort.key);
    const type = column && sortTypes[column.key];
    if (!type) return newestFirst;
    return sortRows(filteredData, column, sort.direction, type);
  })();

  /**
   * The rows that have ended, under the rows that have not.
   *
   * Whatever order the table is in otherwise is kept inside each of the two
   * groups, so sorting a column still sorts - it simply sorts the live records
   * and the finished ones separately.
   */
  const orderedData = endedRow
    ? [
        ...sortedData.filter((row) => !endedRow(row)),
        ...sortedData.filter((row) => endedRow(row)),
      ]
    : sortedData;

  // Calculate total pages based on filtered data
  const calculatedTotalPages = Math.ceil(orderedData.length / pageSize) || 1;

  // The same rule for whatever narrows the list from outside this component:
  // a filter applied or cleared, a smaller page size. The page that no longer
  // exists is left rather than shown empty.
  // Not while the rows are on their way or could not be fetched: the list is
  // empty then only for that moment, and the page being read has to be the
  // page Retry comes back to.
  useEffect(() => {
    if (loading || failed) return;
    if (currentPage > calculatedTotalPages && onPageChange) {
      onPageChange(calculatedTotalPages);
    }
  }, [currentPage, calculatedTotalPages, onPageChange, loading, failed]);

  /**
   * Which page buttons to draw: always the first and the last, the three
   * around the one being read, and `null` wherever a run was left out.
   */
  const pageNumbers = (() => {
    const total = calculatedTotalPages;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

    // At either end the reader is already beside the edge, so two numbers
    // are enough there; in the middle it takes three to show which way the
    // list runs. Anything wider only pushes the last page further off.
    const around =
      currentPage <= 2
        ? [2, 3]
        : currentPage >= total - 1
          ? [total - 2, total - 1]
          : [currentPage - 1, currentPage, currentPage + 1];

    const shown = [1, ...around, total];

    const out = [];
    let last = 0;
    for (const n of shown) {
      if (n - last > 1) out.push(null);
      out.push(n);
      last = n;
    }
    return out;
  })();

  // Narrowed by the page's filters or by a column's own filter box.
  const columnFiltering = Object.values(columnFilters).some(Boolean);
  const filtering = appliedFilters.length > 0 || columnFiltering;
  const clearFilters =
    filtering && (onClearFilters || columnFiltering)
      ? () => {
          setColumnFilters({});
          if (onClearFilters) onClearFilters();
        }
      : undefined;

  // Paginate filtered data
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedData = orderedData.slice(startIndex, endIndex);

  return (
    <div className="space-y-4">
      {/*
        Standard 07: the toolbar and the table are one container. Searching,
        filtering and adding all act on the list below, so they sit inside its
        frame with a rule under them, not on a separate bar floating above it.
        Search takes the logical start of the row and the actions the logical
        end, which swap sides with the language.
      */}
      {/* Clipped rather than hidden when frozen: both keep the corners
          round, but hidden makes the card a scroll box of its own, and a
          sticky toolbar inside one never meets the page's scroll. */}
      <Card
        className={cn(
          // SADEED Design System, Tables: 10px corners, 1px #E2E8F0, no shadow.
          "rounded-[10px] border border-container-border bg-card shadow-none",
          freezeHeader ? "overflow-clip" : "overflow-hidden"
        )}
      >
      <div
        ref={toolbarRef}
        className={cn(freezeHeader && "sticky z-20 bg-card")}
        style={freezeHeader ? { top: APP_HEADER } : undefined}
      >
      {/* SADEED Design System, Table Toolbar: Search | Filters | Columns |
          Rows per Page | Excel, every control 36px high with 6px corners and
          8px between them. The search is 320-400px on a desktop; on a narrow
          screen the controls wrap to the next line rather than shrink. */}
      <div className={cn("flex flex-wrap items-center gap-2 border-b border-container-border p-3", toolbarClassName)}>

        {/*
          SADEED's approved search layout - the same on every page, whatever
          a later reference image shows: the search box, then Filters, then
          Columns, then rows per page, then Excel, each group set apart by a
          thin rule.
        */}
        <div
          className={cn(
            "w-full sm:w-auto",
            searchClassName
              ? "sm:flex-none"
              : "sm:min-w-[320px] sm:max-w-[400px] sm:flex-[1_1_400px]",
            searchClassName
          )}
        >
          <AiSearch
            value={searchValue}
            onChange={handleSearch}
            placeholder={searchPlaceholder}
            className="w-full sm:w-full lg:w-full"
          />
        </div>

        {/* The controls sit on the toolbar's own row, so they line up with
            the search rather than wrapping as a block of their own. */}
        <div className="contents">
          {filters && (
            <div className="flex flex-wrap items-center gap-2 [&>button]:h-9 [&>button]:rounded-[6px] [&>[role=combobox]]:h-9 [&>*>button]:h-9 [&>*>button]:rounded-[6px]">
              {filters}
            </div>
          )}

          {/* Which columns the table shows. */}
          {showColumns && columns.some(hideable) && (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "group h-9 gap-2 rounded-[6px] border-primary/30 bg-blue-50/60 font-semibold text-(--fill-navy) hover:bg-blue-50",
                      hiddenKeys.size > 0 && "border-primary"
                    )}
                  >
                    <Columns3 className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    Columns
                    <ChevronDown
                      className="size-3.5 transition-transform group-data-[state=open]:rotate-180"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-[70vh] w-72 overflow-y-auto">
                  <DropdownMenuLabel>Show and arrange columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {ordered.filter(movable).map((column, at, list) => (
                    <div
                      key={column.key}
                      draggable
                      onDragStart={() => setDragged(column.key)}
                      onDragEnd={() => setDragged(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => dragged && moveColumn(dragged, column.key)}
                      className={cn("flex items-center rounded-md", dragged === column.key && "opacity-50")}
                    >
                      <GripVertical className="size-4 shrink-0 cursor-grab text-primary/40" aria-hidden="true" />
                      <DropdownMenuCheckboxItem
                        className="min-w-0 flex-1"
                        checked={!hiddenKeys.has(column.key)}
                        disabled={!hideable(column)}
                        // Stays open, so several can be changed at once.
                        onSelect={(event) => event.preventDefault()}
                        onCheckedChange={() => toggleColumn(column.key)}
                      >
                        {column.header}
                      </DropdownMenuCheckboxItem>
                      {[-1, 1].map((step) => (
                        <DropdownMenuItem
                          key={step}
                          className="shrink-0 px-1.5"
                          disabled={!list[at + step]}
                          aria-label={(step < 0 ? "Move up: " : "Move down: ") + column.header}
                          onSelect={(event) => {
                            event.preventDefault();
                            moveColumn(column.key, list[at + step].key);
                          }}
                        >
                          {step < 0 ? (
                            <ChevronUp className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </div>
                  ))}
                  {customised && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={(event) => {
                          event.preventDefault();
                          resetColumns();
                        }}
                      >
                        Reset to default
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}

          <Select
            value={pageSize.toString()}
            onValueChange={(value) => {
              onPageSizeChange && onPageSizeChange(parseInt(value));
              keepRows(parseInt(value));
              // Changing how many rows a page holds changes which page each
              // record is on, so the numbering starts again from the first.
              // Page three of ten pages is not page three of two.
              if (onPageChange) onPageChange(1);
            }}
          >
            {/* Said as "Rows: 10", so the number says what it counts. */}
            <SelectTrigger className="h-9 w-auto gap-2 rounded-[6px]" aria-label="Rows per page">
              <span className="text-primary/70">Rows:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
            </SelectContent>
          </Select>

          {/* Excel: what is on screen - the search, filters, sort and the
              columns shown - or every record with every column. */}
          {showExport && (
            <>
              <ToolbarRule />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="group h-9 gap-2 rounded-[6px] font-semibold text-(--fill-navy)"
                  >
                    <ExcelIcon className="size-5" />
                    Excel
                    <ChevronDown
                      className="size-3.5 transition-transform group-data-[state=open]:rotate-180"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                  <DropdownMenuItem
                    onSelect={async () => {
                      if (onExport && (await onExport({ scope: "view", rows: orderedData.length })) === false) return;
                      downloadCsv(toCsv(shownColumns, orderedData), exportFileName);
                    }}
                  >
                    Export current view ({orderedData.length})
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={async () => {
                      if (onExport && (await onExport({ scope: "all", rows: data.length })) === false) return;
                      downloadCsv(toCsv(ordered, data), exportFileName);
                    }}
                  >
                    Export all {itemLabel || "records"} ({data.length})
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}

          {/* The way to add, at the logical end of the toolbar. It goes
              while the panel is open: two of the same form on one page is
              two records nobody meant to make.

              Standard 06: an outline, not a filled button - white, a 1px navy
              edge and navy text. Adding is one thing a list offers, not the
              thing the list is for. */}
          {/* Pushed to the far end: these are the controls that act on a
              record rather than on the view of the list, and a list inside a
              record has no page title for them to sit beside. A list that can
              be added to in more than one way shows each, side by side. */}
          {/* The page's own create button lands here too (Global Header 6:
              "+ Register Case" on the side opposite the controls), sent by
              its page header; see lib/pageActions. */}
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <span ref={actionSlot} className="contents" />
              {(onAdd || moreAdds.length > 0) && !addPanel && (
                <>
              {moreAdds.map((action) => (
                <Button key={action.label} type="button" variant="add" className="h-9 rounded-[6px]" onClick={action.onClick}>
                  <Plus className="me-2 h-4 w-4" />
                  {action.label}
                </Button>
              ))}
              {onAdd && (
                <Button type="button" variant="add" className="h-9 rounded-[6px]" onClick={onAdd}>
                  <Plus className="me-2 h-4 w-4" />
                  {addLabel}
                </Button>
              )}</>
              )}
          </div>
        </div>
      </div>

      {/* What the list is currently narrowed by, said under the row that
          narrowed it. Each one can go on its own, because undoing four
          choices to revisit one is how people give up on filtering. */}
      {appliedFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-container-border px-3 py-2.5">
          {appliedFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => onRemoveFilter && onRemoveFilter(filter)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-primary bg-card px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span>
                {filter.label}: {filter.value}
              </span>
              <X className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">
                Remove the {filter.label} filter
              </span>
            </button>
          ))}

          {/* Not underlined: nothing that can be clicked in this system is. */}
          <button
            type="button"
            onClick={() => onClearFilters && onClearFilters()}
            className="rounded-[6px] px-1.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Clear all
          </button>
        </div>
      )}
      </div>

      {/* The panel sits between the toolbar and the table, inside the same
          frame, with a rule under it and the accent that marks a section
          heading beside its title. */}
      {addPanel && (
        <div className="animate-in slide-in-from-top-2 border-b border-container-border p-4 duration-200">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="border-s-[3px] border-primary ps-3">
              <p className="text-[15px] font-semibold text-primary">
                {addPanelTitle}
              </p>
              {addPanelNote && (
                <p className="text-xs text-muted-foreground">{addPanelNote}</p>
              )}
            </div>
            {onAddPanelClose && (
              <button
                type="button"
                className={closeSquareClass("light")}
                onClick={onAddPanelClose}
                title="Close"
              >
                <X className="size-[18px]" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </button>
            )}
          </div>
          {addPanel}
        </div>
      )}

      <div className="block">
          <div className="relative">
            {/* Frozen, the table has no scroll box of its own: the page is the
                one thing that scrolls, and the headings hold against it. A box
                that scrolls - even only sideways - is what a sticky heading
                sticks to, so on a wide screen the table is left unboxed. On a
                narrow one it still scrolls sideways, and the headings go with
                the page there rather than cut the table off. A table wider than
                its card (see `wide`) gets a box of its own the height of the
                screen, so it scrolls sideways and its headings still hold. */}
            <Scroller className="w-full">
              {/* The frame every table in the system is drawn in: a rule under
                  each row and none between columns, a tinted single-line
                  header, figures to the right. It lives here so the pages that
                  use this table cannot drift apart. The outer edge is the
                  card's own rounded border - a second, square one inside it
                  shows through at the corners. */}
              <Table
                ref={tableRef}
                className="table-hover-lines"
                wrapperClassName={
                  !freezeHeader ? "max-h-[min(70vh,720px)]" : wide ? undefined : "lg:overflow-visible"
                }
                wrapperStyle={
                  freezeHeader && wide
                    ? { maxHeight: "calc(100vh - " + APP_HEADER + " - " + toolbarHeight + "px - 16px)" }
                    : undefined
                }
              >
                <TableHeader>
                  {/* Held under the app header and the toolbar from lg up, where
                      the table has no scroll box of its own. Below lg it
                      scrolls sideways in one, and the headings hold at its top:
                      the page's offset there would push them down over the rows. */}
                  <TableRow
                    className={cn(
                      "sticky top-0 z-10 bg-table-head shadow-[0_1px_0_0_var(--container-border)] hover:bg-table-head",
                      freezeHeader && !wide && "lg:top-[var(--frozen-top)]"
                    )}
                    style={
                      freezeHeader && !wide ? { "--frozen-top": "calc(" + APP_HEADER + " + " + toolbarHeight + "px)" } : undefined
                    }
                  >
                    {shownColumns.map((column) => (
                      <TableHead
                        key={column.key}
                        className={cn(
                          // Top, not middle: where one heading wraps, the
                          // short ones beside it still start on its first line.
                          look === "sheet"
                            ? "border-e border-container-border px-4 py-3 text-start align-middle text-[15px] font-bold text-primary last:border-e-0"
                            : "px-4 py-3 text-start align-top text-[13px] font-semibold text-table-head-ink",
                          column.className
                        )}
                        data-type={column.align}
                        // A floor under each column, so a narrow screen
                        // scrolls the table sideways rather than squeezing it
                        // (SADEED Design System, Tables).
                        style={{ width: column.width, minWidth: column.minWidth ?? 140 }}
                      >
                        {sortTypes[column.key] ? (
                          <SortButton
                            onSort={() => toggleSort(column.key)}
                            direction={
                              sort?.key === column.key ? sort.direction : null
                            }
                          >
                            <ColumnHeading
                              header={column.header}
                              subHeader={column.subHeader}
                            />
                          </SortButton>
                        ) : (
                          <ColumnHeading
                            header={column.header}
                            subHeader={column.subHeader}
                          />
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                  {enableColumnSearch && (
                    <TableRow className="sticky top-0 z-10 bg-table-head shadow-[0_1px_0_0_var(--container-border)] hover:bg-table-head">
                      {shownColumns.map((column) => (
                        <TableHead
                          key={`filter-${column.key}`}
                          className="px-4 py-2"
                          style={{ width: column.width }}
                        >
                          {column.filterComponent ? (
                            column.filterComponent
                          ) : column.key !== 'actions' && !column.disableFilter ? (
                            <Input
                              type="text"
                              value={columnFilters[column.key] || ""}
                              onChange={(e) => handleColumnFilterChange(column.key, e.target.value)}
                              className="h-8 text-xs"
                            />
                          ) : null}
                        </TableHead>
                      ))}
                    </TableRow>
                  )}
                </TableHeader>
                <TableBody>
                  {/* Skeleton rows while the records load or refresh: the
                      header and columns stay where they are, and the records
                      replace the skeletons in place once they arrive. */}
                  {loading ? (
                    Array.from(
                      { length: Math.min(paginatedData.length || pageSize, 10) },
                      (_, row) => (
                        <TableRow
                          key={"skeleton-" + row}
                          aria-hidden="true"
                          className={cn(
                            "h-[56px] border-b border-container-border last:border-0 hover:bg-transparent",
                            !showLoading && "invisible"
                          )}
                        >
                          {shownColumns.map((column, index) => (
                            <TableCell key={column.key} className="px-4 py-4 align-middle">
                              <SkeletonCell shape={column.skeleton} row={row + index} />
                            </TableCell>
                          ))}
                        </TableRow>
                      )
                    )
                  ) : failed ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={shownColumns.length} className="p-0">
                        <LoadError
                          label={itemLabel}
                          onRetry={onRetry || dataset ? retry : undefined}
                          retrying={retrying}
                        />
                      </TableCell>
                    </TableRow>
                  ) : paginatedData.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={shownColumns.length} className="p-0">
                        <EmptyState
                          label={itemLabel}
                          searching={Boolean(searchValue.trim())}
                          filtering={filtering}
                          onClearSearch={() => handleSearch("")}
                          onClearFilters={clearFilters}
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedData.map((row, rowIndex) => (
                      <TableRow
                        key={row.id || rowIndex}
                        className={cn(
                          // 52px of row, striped on the evens and lit on
                          // hover; hover is written last so it wins.
                          "h-[56px] border-b border-container-border align-top last:border-0",
                          // The first row starts a little further from the
                          // headings than the rows below start from each
                          // other, so it does not read as part of them.
                          "[&:first-child>td]:pt-5",
                          // SADEED Design System, Tables: Selected > Hover >
                          // Zebra - #DCEAF7, #EDF5FC, #FBFCFD.
                          "even:bg-table-zebra",
                          onRowClick && "cursor-pointer"
                        )}
                        data-selected={rowSelected?.(row) ? "true" : undefined}
                        onClick={() => onRowClick && onRowClick(row)}
                      >
                        {shownColumns.map((column) => (
                          <TableCell
                            key={column.key}
                            className={cn(
                              look === "sheet"
                                ? cn(
                                    "border-e border-container-border px-4 py-3 text-start align-middle text-sm last:border-e-0"
                                  )
                                : "px-4 py-4 align-top text-start text-sm",
                              column.cellClassName
                            )}
                          >
                            {column.render
                              ? column.render(row[column.key], row)
                              : row[column.key]}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {!freezeHeader && <ScrollBar orientation="horizontal" />}
            </Scroller>
          </div>
      </div>

      {/* Additional Columns: a list's optional columns (`optional: true`,
          usually also `hidden: true`), each with its switch, under the table
          where they are offered. The same choice as in Columns - turning one
          on here ticks it there. */}
      {optionalColumns.length > 0 && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-3",
            look === "sheet"
              ? "m-4 rounded-xl border border-container-border bg-slate-50 px-4 py-3"
              : "border-t border-container-border bg-slate-50/70 px-4 py-3"
          )}
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-primary">
            <EyeOff className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            Additional Columns
            <span className="font-normal text-muted-foreground">(Hidden by Default)</span>
          </p>
          {optionalColumns.map((column) => {
            const id = "extra-column-" + column.key;
            return (
              <label
                key={column.key}
                htmlFor={id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-container-border bg-card px-3 py-2 text-sm font-medium text-primary"
              >
                {column.icon && <column.icon className="size-4 text-primary/70" aria-hidden="true" />}
                {column.header}
                <Switch
                  id={id}
                  checked={!hiddenKeys.has(column.key)}
                  onCheckedChange={() => toggleColumn(column.key)}
                />
              </label>
            );
          })}
        </div>
      )}
      </Card>

      {/* Pagination */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground order-2 sm:order-1">
          {/* What is on screen out of what there is. Said whether or not
              the page named what it holds: "Page 1 of 3" answers a
              question nobody asked, while the count answers the one they
              did. */}
          {loading
            ? showLoading ? "Loading " + (itemLabel || "records") + "\u2026" : ""
            : failed
              ? ""
              : filteredData.length > 0
            ? "Showing " +
              ((currentPage - 1) * pageSize + 1) +
              "–" +
              Math.min(currentPage * pageSize, filteredData.length) +
              " of " +
              filteredData.length +
              (itemLabel ? " " + itemLabel : "")
            : "Nothing to show"}
        </p>
        <div className="flex items-center gap-2 order-1 sm:order-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange && onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className="h-9"
          >
            <ChevronLeft className="h-4 w-4 me-1" />
            <span className="hidden sm:inline">Previous</span>
          </Button>

          {/* The first page, the last, and the three around whichever is
              being read - with an ellipsis standing for whatever run was
              skipped. A row of twenty-five numbers is not a control anybody
              uses; it is a wall they read past. */}
          <div className="hidden items-center gap-1 sm:flex">
            {pageNumbers.map((pageNum, i) =>
              pageNum === null ? (
                <span
                  key={"gap" + i}
                  aria-hidden="true"
                  className="px-1 text-sm text-muted-foreground"
                >
                  &hellip;
                </span>
              ) : (
                <Button
                  key={pageNum}
                  variant={currentPage === pageNum ? "default" : "ghost"}
                  size="sm"
                  aria-current={currentPage === pageNum ? "page" : undefined}
                  onClick={() => onPageChange && onPageChange(pageNum)}
                  className="h-9 w-9"
                >
                  {pageNum}
                </Button>
              )
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange && onPageChange(currentPage + 1)}
            disabled={currentPage >= calculatedTotalPages}
            className="h-9"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4 ms-1" />
          </Button>
        </div>
      </div>
    </div>
  );
}
