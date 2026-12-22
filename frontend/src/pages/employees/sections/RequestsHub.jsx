import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CalendarDays,
  CircleCheck,
  CircleX,
  Clock3,
  Layers,
  LayoutGrid,
  Paperclip,
  Pause,
  Tags,
} from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { money } from "@/lib/money";
import useDataset from "@/lib/api/useDataset";
import { useAdvances } from "@/lib/advances/context";
import { useBonuses } from "@/lib/bonuses/context";
import { useLeaves } from "@/lib/leaves/context";
import { cn } from "@/lib/utils";
import { FORM_DIALOG } from "@/components/shared/formFields";
import {
  REQUEST_DATASETS,
  REQUEST_GROUPS,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  STATUS_DOT,
  STATUS_PILL,
  collectRequests,
  detailsOf,
  longDate,
  stageMoment,
  elapsed,
  omr,
  stagesOf,
  standingOf,
  timelineOf,
} from "../requestsHub";
import { useSavedFilters } from "@/lib/preferences";

/**
 * Requests, as one list: every kind an employee can ask for, read off the
 * records each module already keeps, with the five figures over it counted
 * off the same rows.
 *
 * On My Profile it is the employee's own requests, and View Details opens a
 * plain read-only window on one of them. In the firm's Requests (Company
 * Profile) it is everybody's, with the employee named on each row, and the
 * page decides what View Details opens - there, the request's full workflow.
 */

/** Reads every request store, so the list follows them as they change. */
export function useRequestRows(employee) {
  const { advances } = useAdvances();
  const { bonuses } = useBonuses();
  const { leaves } = useLeaves();
  const dataset = useDataset(REQUEST_DATASETS);
  // The stores without a provider are read as they stand; the dataset's
  // version moves whenever one of them is loaded afresh, and re-renders this.
  const rows = collectRequests({ advances, bonuses, leaves }, employee);
  return { rows, dataset };
}

/** The status pill, with the module's own word beside it where it says more. */
export function StatusPill({ status }) {
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
          STATUS_PILL[status]
        )}
      >
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
        {status}
      </span>
      {/* The design shows the pill alone; the module's own word is kept
          for the details window and the export. */}
    </span>
  );
}

const PERIODS = [
  { value: "all", label: "Any time" },
  { value: "month", label: "This month" },
  { value: "quarter", label: "Last 3 months" },
  { value: "year", label: "This year" },
];

/** Whether a request date falls in the chosen period. */
function inPeriod(date, period) {
  if (!period || period === "all") return true;
  if (!date) return false;
  const day = new Date(String(date).slice(0, 10) + "T00:00:00");
  const now = new Date();
  if (period === "month") return day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth();
  if (period === "year") return day.getFullYear() === now.getFullYear();
  const from = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  return day >= from;
}

const filterFieldsFor = (rows) => [
  {
    key: "group",
    label: "Category",
    icon: LayoutGrid,
    type: "radio",
    options: [{ value: "all", label: "All" }, ...REQUEST_GROUPS.map((group) => ({ value: group.key, label: group.label }))],
  },
  {
    key: "type",
    label: "Request Type",
    icon: Tags,
    type: "checkbox",
    // Only the kinds there are requests of, so no choice leads to nothing.
    options: Object.entries(REQUEST_TYPES)
      .filter(([key]) => rows.some((row) => row.type === key))
      .map(([key, type]) => ({ value: key, label: type.label })),
  },
  {
    key: "status",
    label: "Status",
    icon: Layers,
    type: "checkbox",
    options: REQUEST_STATUSES.map((status) => ({ value: status, label: status })),
  },
  { key: "period", label: "Request Date", icon: CalendarDays, type: "radio", options: PERIODS },
];

const matches = (row, filters) =>
  (!filters.group || filters.group === "all" || row.group === filters.group) &&
  (!filters.type?.length || filters.type.includes(row.type)) &&
  (!filters.status?.length || filters.status.includes(row.status)) &&
  inPeriod(row.date, filters.period);

/** What comes with a cell's main fact: smaller and lighter, under it. */
function Secondary({ children }) {
  return children ? <p className="text-xs text-muted-foreground">{children}</p> : null;
}

export default function RequestsHub({
  // One employee's requests; everybody's (that the user may see) without.
  employee,
  // The firm's list is searched by employee too.
  showEmployee = false,
  // What View Details opens. Without it, the read-only details window.
  onView,
  itemLabel = "requests",
}) {
  const { rows: listed, dataset } = useRequestRows(employee);
  const rows = listed.map((row) => ({ ...row, standing: standingOf(row) }));
  const [filters, setFilters] = useSavedFilters("requests", {}, {
    // What a dashboard link may narrow the list by (Part III 10.2).
    keys: ["group", "period"],
    lists: ["type", "status"],
  });
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewing, setViewing] = useState(null);

  const fields = filterFieldsFor(rows);
  const chips = filterChips(fields, filters);
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const shown = rows.filter((row) => matches(row, filters));

  // A request opens on its stages first; management goes on from there to
  // the request's own screen (Open Request).
  const view = (row) => setViewing(row);

  // The five figures, off the same rows as the table.
  const count = (status) => rows.filter((row) => row.status === status).length;
  const thisMonth = rows.filter((row) => inPeriod(row.date, "month")).length;
  const statusFilter = filters.status || [];
  const toggleStatus = (status) =>
    narrow({
      ...filters,
      status: statusFilter.length === 1 && statusFilter[0] === status ? [] : [status],
    });
  const cards = [
    {
      key: "total",
      icon: Layers,
      tone: "blue",
      label: "Total Requests",
      value: rows.length,
      note: { text: "+" + thisMonth + " this month", icon: "trend" },
      onClick: () => narrow({ ...filters, status: [] }),
      active: false,
    },
    { key: "Pending", icon: Clock3, tone: "amber", label: "Pending", note: { text: "Awaiting review" } },
    { key: "Approved", icon: CircleCheck, tone: "green", label: "Approved", note: { text: "Completed" } },
    { key: "Rejected", icon: CircleX, tone: "red", label: "Rejected", note: { text: "Decision made" } },
    { key: "On Hold", icon: Pause, tone: "orange", label: "On Hold", note: { text: "Action required" } },
  ].map((card) =>
    card.key === "total"
      ? card
      : {
          ...card,
          value: count(card.key),
          onClick: () => toggleStatus(card.key),
          active: statusFilter.length === 1 && statusFilter[0] === card.key,
        }
  );

  // Five columns, in the client's order; the payment date, the attachments
  // and the related file are there to be turned on from Columns. What each is
  // read by is bold, what comes with it smaller and lighter underneath.
  const columns = [
    {
      key: "number",
      header: "Request No.",
      width: "16%",
      align: "start",
      sort: "text",
      hideable: false,
      exportValue: (row) => [row.number, longDate(row.date)].filter(Boolean).join(" · "),
      render: (value, row) => (
        <>
          {value ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setViewing(row);
              }}
              title="See the request's stages"
              className="numeric-value whitespace-nowrap font-semibold text-record-link hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {value}
            </button>
          ) : (
            <p className="font-semibold text-primary">—</p>
          )}
          <Secondary>{longDate(row.date)}</Secondary>
        </>
      ),
    },
    {
      key: "typeLabel",
      header: "Request",
      width: "30%",
      align: "start",
      sort: "text",
      exportValue: (row) => [row.typeLabel, row.summary, row.category, row.employee].filter(Boolean).join(" · "),
      render: (value, row) => {
        const Icon = REQUEST_TYPES[row.type]?.icon || Layers;
        return (
          <div className="flex items-start gap-2.5">
            <Icon className="mt-0.5 size-[18px] shrink-0 text-primary/80" strokeWidth={1.6} aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <button
                type="button"
                onClick={() => view(row)}
                className="text-start font-semibold text-primary hover:text-record-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {value}
                <span className="sr-only"> {row.number} - open the request</span>
              </button>
              {row.summary && <p className="line-clamp-2 text-xs text-primary/70">{row.summary}</p>}
              <Secondary>{[row.category, row.employee].filter(Boolean).join(" · ")}</Secondary>
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      width: "20%",
      align: "start",
      sort: "status",
      sortOrder: ["On Hold", "Pending", "Approved", "Rejected"],
      exportValue: (row) =>
        [row.statusLabel, row.standing.handler, longDate(row.standing.handledOn), row.standing.reason].filter(Boolean).join(" · "),
      render: (value, row) => {
        const { handler, handledOn, reason } = row.standing;
        return (
          <div className="min-w-0 space-y-1">
            <StatusPill status={value} />
            <Secondary>{[handler, longDate(handledOn)].filter(Boolean).join(" · ")}</Secondary>
            {reason && <p className="line-clamp-2 text-xs text-red-700">{reason}</p>}
          </div>
        );
      },
    },
    {
      key: "amount",
      header: "Amount",
      width: "16%",
      align: "end",
      sort: "money",
      exportValue: (row) => omr(row.standing.requested),
      render: (_, row) => {
        const { requested, approved } = row.standing;
        if (requested == null) return <span className="text-muted-foreground">—</span>;
        return (
          <>
            <p className="numeric-value whitespace-nowrap font-semibold text-primary">{money(requested)}</p>
            {approved != null && (
              <p className="numeric-value whitespace-nowrap text-xs text-emerald-700">Approved {money(approved)}</p>
            )}
          </>
        );
      },
    },
    {
      key: "decision",
      header: "Decision",
      width: "14%",
      align: "start",
      sort: "text",
      sortValue: (row) => row.standing.decision,
      exportValue: (row) => [row.standing.decision, longDate(row.standing.decidedOn)].filter(Boolean).join(" · "),
      render: (_, row) => {
        const { decision, decidedOn } = row.standing;
        if (!decision) return <span className="text-muted-foreground">—</span>;
        return (
          <>
            <p className={cn("font-semibold", decision === "Approved" ? "text-emerald-700" : "text-red-700")}>{decision}</p>
            <Secondary>{longDate(decidedOn)}</Secondary>
          </>
        );
      },
    },
    {
      key: "paidOn",
      header: "Payment Date",
      hidden: true,
      align: "end",
      sort: "date",
      sortValue: (row) => row.standing.paidOn,
      exportValue: (row) => longDate(row.standing.paidOn),
      render: (_, row) => <span className="whitespace-nowrap">{longDate(row.standing.paidOn) || "—"}</span>,
    },
    {
      key: "attachments",
      header: "Attachments",
      hidden: true,
      align: "start",
      sort: false,
      exportValue: (row) => row.standing.attachments.join(", "),
      render: (_, row) =>
        row.standing.attachments.length
          ? row.standing.attachments.map((name) => (
              <p key={name} className="max-w-48 truncate text-xs text-primary" title={name}>
                {name}
              </p>
            ))
          : "—",
    },
    {
      key: "fileNo",
      header: "Related File No.",
      hidden: true,
      align: "start",
      sort: "text",
      sortValue: (row) => row.standing.fileNo,
      exportValue: (row) => row.standing.fileNo,
      render: (_, row) => row.standing.fileNo || "—",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <StatCards count={cards.length}>
        {cards.map(({ key, ...card }) => (
          <StatCard key={key} {...card} status={dataset.status} />
        ))}
      </StatCards>

      <DataTable
        columns={columns}
        data={shown}
        tableId="requests"
        dataset={dataset}
        itemLabel={itemLabel}
        keepOrder
        enableColumnSearch={false}
        searchPlaceholder={showEmployee ? "Search requests by employee, type, number..." : "Search your requests..."}
        exportFileName="requests.csv"
        appliedFilters={chips}
        onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
        onClearFilters={() => narrow({})}
        filters={<FilterPanel fields={fields} value={filters} onChange={narrow} />}
        currentPage={currentPage}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />

      <RequestDetailsDialog
        request={viewing}
        onClose={() => setViewing(null)}
        // For management, the stages lead on to the request's own screen,
        // where it is decided and paid.
        onManage={
          onView
            ? (one) => {
                setViewing(null);
                onView(one);
              }
            : undefined
        }
      />
    </div>
  );
}

/**
 * One request, read only: what it is, its facts, where it stands and what
 * has happened to it. Closing it returns focus to the link that opened it,
 * without moving the page.
 */
export function RequestDetailsDialog({ request, onClose, onManage }) {
  const opener = useRef(null);
  const Icon = (request && REQUEST_TYPES[request.type]?.icon) || Layers;
  const facts = request ? detailsOf(request) : [];
  const events = request ? timelineOf(request) : [];
  const standing = request ? standingOf(request) : null;
  // The decisions taken on it, out of everything that has happened to it.
  const approvals = events.filter((event) => /approv|reject|return|decid|declin/i.test(event.title));

  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn("max-h-[90vh] gap-0 overflow-y-auto p-0", FORM_DIALOG)}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          opener.current = document.activeElement;
          event.currentTarget.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus?.({ preventScroll: true });
        }}
      >
        {request && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 text-lg font-bold">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {request.typeLabel}
                {request.number && <span className="numeric-value font-semibold opacity-80">· {request.number}</span>}
              </DialogTitle>
              <DialogDescription>
                {request.category} request{request.employee ? " · " + request.employee : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6 p-6">
              <RequestStages stages={stagesOf(request)} />

              <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-container-border bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Request No.">{request.number || "–"}</Fact>
                <Fact label="Request Date">{longDate(request.date) || "–"}</Fact>
                <Fact label="Submitted By">{request.employee || "—"}</Fact>
                <Fact label="Status">
                  <StatusPill status={request.status} label={request.statusLabel} />
                </Fact>
                <Fact label="Requested Amount">{standing.requested != null ? money(standing.requested) : "—"}</Fact>
                <Fact label="Approved Amount">{standing.approved != null ? money(standing.approved) : "—"}</Fact>
                <Fact label="Decision">{[standing.decision, longDate(standing.decidedOn)].filter(Boolean).join(" · ") || "—"}</Fact>
                <Fact label="Payment">{standing.paidOn ? "Paid · " + longDate(standing.paidOn) : "—"}</Fact>
              </dl>

              {request.summary && (
                <p className="text-sm text-primary">
                  <span className="font-semibold">Summary: </span>
                  {request.summary}
                </p>
              )}

              {facts.length > 0 && (
                <section aria-label="Request details">
                  <h3 className="mb-3 text-sm font-bold text-primary">Request Details</h3>
                  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                    {facts.map(([label, value]) => (
                      <Fact key={label} label={label} wide={String(value).length > 60}>
                        {value}
                      </Fact>
                    ))}
                  </dl>
                </section>
              )}

              {standing.reason && (
                <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
                  <span className="font-semibold">Remarks: </span>
                  {standing.reason}
                </p>
              )}

              {standing.attachments.length > 0 && (
                <section aria-label="Attachments">
                  <h3 className="mb-3 text-sm font-bold text-primary">Attachments</h3>
                  <ul className="space-y-1.5 text-sm text-primary">
                    {standing.attachments.map((name) => (
                      <li key={name} className="flex items-center gap-2">
                        <Paperclip className="size-4 shrink-0 text-primary/60" aria-hidden="true" />
                        {name}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <History title="Approval History" events={approvals} />
              <History title="Action History" events={events} />

              {onManage && (
                <div className="flex justify-end border-t border-container-border pt-4">
                  <Button type="button" variant="navy" onClick={() => onManage(request)}>
                    Open Request
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

const STAGE_DOT = {
  done: "border-emerald-600 bg-emerald-600 text-white",
  current: "border-amber-500 bg-amber-50 text-amber-700",
  stopped: "border-red-600 bg-red-600 text-white",
  waiting: "border-container-border bg-card text-muted-foreground",
};
const STAGE_LINE = { done: "bg-emerald-600", current: "bg-container-border", stopped: "bg-container-border", waiting: "bg-container-border" };
const STAGE_WORD = { done: "Done", current: "In progress", stopped: "Stopped", waiting: "Not yet" };

/** Where the request stands: its stages, left to right, each with its date and who. */
export function RequestStages({ stages }) {
  return (
    <section aria-label="Request stages" className="rounded-xl border border-container-border p-4">
      <h3 className="mb-4 text-sm font-bold text-primary">Request Stages</h3>
      <ol className="grid gap-4 sm:flex sm:gap-0">
        {stages.map((stage, index) => {
          // Part IV 11.2: how long since the stage before it - taken, or so far.
          const before = stages.slice(0, index).findLast((one) => one.at)?.at;
          const took =
            index === 0 ? "" : stage.at ? elapsed(before, stage.at) : stage.state === "current" ? elapsed(before, new Date().toISOString()) : "";
          const Mark = stage.state === "done" ? CircleCheck : stage.state === "stopped" ? CircleX : stage.state === "current" ? Clock3 : null;
          return (
            <li key={stage.key} className="relative flex gap-3 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
              {index < stages.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn("absolute hidden h-0.5 sm:start-[calc(50%+18px)] sm:top-[15px] sm:block sm:w-[calc(100%-36px)]", STAGE_LINE[stage.state])}
                />
              )}
              <span
                aria-hidden="true"
                className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold", STAGE_DOT[stage.state])}
              >
                {Mark ? <Mark className="size-4" /> : index + 1}
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-primary">
                  {stage.title}
                  <span className="sr-only"> - {STAGE_WORD[stage.state]}</span>
                </p>
                {stage.by && <p className="text-xs text-muted-foreground">{stage.by}</p>}
                {stage.at && <p className="numeric-value text-xs text-muted-foreground">{stageMoment(stage.at)}</p>}
                {took && (
                  <p className="text-xs text-primary/70">{stage.at ? "after " + took : "waiting " + took}</p>
                )}
                {stage.note && (
                  <p
                    className={cn(
                      "mt-0.5 text-xs",
                      stage.state === "stopped" ? "text-red-700" : stage.state === "done" ? "italic text-primary/80" : "text-amber-700"
                    )}
                  >
                    {stage.note}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** What has happened to the request, as a track of dated steps. */
function History({ title, events }) {
  if (!events.length) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-3 text-sm font-bold text-primary">{title}</h3>
      <ol className="space-y-0">
        {events.map((event, index) => (
          <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
            {index < events.length - 1 && (
              <span aria-hidden="true" className="absolute start-[7px] top-4 h-full w-px bg-container-border" />
            )}
            <span aria-hidden="true" className="relative mt-1 size-[15px] shrink-0 rounded-full border-2 border-primary bg-card" />
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-primary">{event.title}</p>
              <p className="text-xs text-muted-foreground">
                {[longDate(event.at), event.by].filter(Boolean).join(" · ")}
              </p>
              {event.note && <p className="mt-1 text-primary/80">{event.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Fact({ label, wide, children }) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2 lg:col-span-4")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold text-primary">{children}</dd>
    </div>
  );
}
