import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  CircleCheck,
  FileText,
  FolderOpen,
  Gavel,
  IdCard,
  Images,
  Network,
  Scale,
  ShieldAlert,
  User,
  UserRound,
  Users,
  UserX,
  UserPlus,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import WorkflowModal from "@/components/shared/WorkflowModal";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import ViewLink from "@/components/shared/ViewLink";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue } from "@/lib/money";
import { keptClients, pictureOf, readClients } from "@/lib/clients/clientList";
import { isPersonPhoto, usePaperPhoto } from "@/pages/employees/EmployeePhoto";
import { cn } from "@/lib/utils";
import ClientForm from "./ClientForm";
import { CasesWindow, ContractsWindow, InvoicesWindow, LegalDocumentsWindow, OtherDocumentsWindow } from "./ClientWindows";
import { useSavedFilters } from "@/lib/preferences";

/**
 * Clients - the client's Clients sheets 1 and 2 and his December 2026
 * designs: cards over the list (Active Clients, Documents, Contracts,
 * Powers of Attorney, Inactive Clients), each card filtering by its whole
 * category and each tile by its part (SADEED's rule), and the list. A client
 * may be registered without a contract or POA; the Contracts and Powers of
 * Attorney cards and filters find the missing and expired ones (Part II 6). Its
 * links open their windows over the list (ClientWindows.jsx): Client
 * Contracts, Legal Documents, Other Documents, Cases and Client Invoices.
 *
 * Cases, invoices and payments are counted from the Cases and Billing
 * modules; until those keep their records in SADEED the columns show none.
 */

const TYPE_ICON = { Individual: UserRound, Company: Building2, "Other Entity": Network };
const TYPE_LABEL = { Individual: "Individuals", Company: "Companies", "Other Entity": "Entities" };

const longDate = (iso) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const thisMonth = (iso) => {
  if (!iso) return false;
  const day = new Date(iso + "T00:00:00");
  const now = new Date();
  return day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth();
};

const DOCUMENT_PROBLEMS = ["missing", "expiring", "expired"];
/** The contract and POA states that need someone's attention (Part II 6). */
const PAPER_PROBLEMS = ["missing", "expired", "expiring"];
const PAPER_STATE = { Missing: "missing", Expired: "expired", "Expiring Soon": "expiring", Valid: "valid" };

/** Whether a client has the document problem named. */
const hasProblem = (client, problem) =>
  problem === "missing"
    ? client.documentState.missing.length > 0
    : problem === "expiring"
      ? client.documentState.expiring > 0
      : client.documentState.expired > 0;

/** missing | expired | expiring | valid, for the client's contract ("contract") or POA ("poa"). */
const paperState = (client, paper) => PAPER_STATE[client[paper + "State"]?.state] || "missing";

const paperOptions = [
  { value: "missing", label: "Missing" },
  { value: "expired", label: "Expired" },
  { value: "expiring", label: "Expiring Soon" },
  { value: "valid", label: "Valid" },
];

const FIELDS = [
  {
    key: "status",
    label: "Status",
    icon: CircleCheck,
    type: "radio",
    options: [
      { value: "all", label: "All" },
      { value: "Active", label: "Active" },
      { value: "Inactive", label: "Inactive" },
    ],
  },
  {
    key: "type",
    label: "Client Type",
    icon: Users,
    type: "checkbox",
    options: [
      { value: "Company", label: "Companies" },
      { value: "Other Entity", label: "Entities" },
      { value: "Individual", label: "Individuals" },
    ],
  },
  {
    key: "documents",
    label: "Documents",
    icon: FileText,
    type: "checkbox",
    options: [
      { value: "missing", label: "Missing" },
      { value: "expiring", label: "Expiring Soon" },
      { value: "expired", label: "Expired" },
    ],
  },
  { key: "contract", label: "Contract", icon: Gavel, type: "checkbox", options: paperOptions },
  { key: "poa", label: "Power of Attorney", icon: Scale, type: "checkbox", options: paperOptions },
  // Possible conflicts of interest and an authorised lawyer's decision (Part II 12).
  {
    key: "conflict",
    label: "Conflict Review",
    icon: ShieldAlert,
    type: "checkbox",
    options: [
      { value: "review", label: "Awaiting Review" },
      { value: "flagged", label: "Flagged" },
      { value: "cleared", label: "Cleared" },
    ],
  },
  {
    key: "period",
    label: "Registered",
    icon: CalendarDays,
    type: "radio",
    options: [
      { value: "all", label: "Any time" },
      { value: "month", label: "This month" },
    ],
    clears: ["registered"],
  },
  // Registered between two dates: the Firm Dashboard's New Clients opens here
  // with its period (Part III 10.2).
  { key: "registered", label: "Registered Between", icon: CalendarDays, type: "dates", clears: ["period"], wide: true },
];

const matches = (client, filters) =>
  (!filters.status || filters.status === "all" || client.status === filters.status) &&
  (!filters.type?.length || filters.type.includes(client.type)) &&
  (!filters.documents?.length || filters.documents.some((problem) => hasProblem(client, problem))) &&
  (!filters.contract?.length || filters.contract.includes(paperState(client, "contract"))) &&
  (!filters.poa?.length || filters.poa.includes(paperState(client, "poa"))) &&
  (!filters.conflict?.length || filters.conflict.includes(client.conflictCheck?.result)) &&
  (!filters.period || filters.period === "all" || thisMonth(client.registrationDate)) &&
  (!filters.registered?.from || (client.registrationDate || "") >= filters.registered.from) &&
  (!filters.registered?.to || ((client.registrationDate || "") !== "" && client.registrationDate.slice(0, 10) <= filters.registered.to));


/**
 * The client's mark: their uploaded photo or logo where one is on file, and
 * otherwise the icon of their type in a circle tinted by it.
 */
function ClientMark({ client }) {
  const Icon = TYPE_ICON[client.type] || User;
  const paper = pictureOf(client);
  const picture = usePaperPhoto(paper);
  if (picture && isPersonPhoto(paper)) {
    return (
      <span aria-hidden="true" className="flex size-11 shrink-0 overflow-hidden rounded-full border border-container-border">
        <img src={picture} alt="" className="size-full object-cover" />
      </span>
    );
  }
  if (picture) {
    return (
      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-container-border bg-white p-[7px]">
        <img src={picture} alt="" className="size-full object-contain" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full",
        client.type === "Individual" ? "bg-orange-50 text-orange-600" : client.type === "Company" ? "bg-purple-50 text-purple-700" : "bg-emerald-50 text-emerald-700"
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}

/** The system's "View ..." link, with the mark the design draws before some of them. */
function LinkRow({ children, onClick, icon }) {
  const Icon = icon;
  return (
    <ViewLink onClick={onClick} className="whitespace-nowrap">
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </ViewLink>
  );
}

/** The window each link in a client's row opens, over the list. */
const WINDOWS = {
  contracts: ContractsWindow,
  legal: LegalDocumentsWindow,
  other: OtherDocumentsWindow,
  cases: CasesWindow,
  invoices: InvoicesWindow,
};

export default function ClientsList() {
  const navigate = useNavigate();
  const location = useLocation();
  const adding = location.pathname === "/clients/create";
  // Opens on the list as it was last read, so coming back to Clients shows
  // the table at once; the fresh copy replaces it quietly when it arrives.
  const [clients, setClients] = useState(() => keptClients() || []);
  const [status, setStatus] = useState(() => (keptClients() ? "ready" : "loading"));
  // A window over the list: { client, kind: "contracts" | "legal" | "other" | "cases" | "invoices" }.
  const [listing, setListing] = useState(null);
  const [filters, setFilters] = useSavedFilters("clients", { status: "Active" }, {
    // What a dashboard link may narrow the list by (Part III 10.2).
    keys: ["status", "period"],
    lists: ["type", "documents", "contract", "poa", "conflict"],
    dates: "registered",
  });
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const load = useCallback(async () => {
    // The loading state only when there is nothing to show yet.
    const had = keptClients();
    if (!had) setStatus("loading");
    try {
      const fresh = await readClients();
      setClients(fresh);
      setStatus("ready");
    } catch {
      if (!had) setStatus("failed");
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the list is read once on opening
  useEffect(() => void load(), [load]);

  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const shown = clients.filter((client) => matches(client, filters));
  const chips = filterChips(FIELDS, filters);

  /* ---------------------------------------------------------- the cards */
  const active = clients.filter((client) => client.status === "Active");
  const inactive = clients.filter((client) => client.status === "Inactive");
  const ofType = (list, type) => list.filter((client) => client.type === type);
  const only = (next) => narrow(next);
  // A tile narrows to itself; pressed again (when it alone is set) it lets go.
  const isOnly = (key, value) => (filters[key] || []).length === 1 && filters[key][0] === value;
  const toggleTile = (base, key, value) => only(isOnly(key, value) && sameBase(base) ? base : { ...base, [key]: [value] });
  const sameBase = (base) => Object.entries(base).every(([key, value]) => JSON.stringify(filters[key]) === JSON.stringify(value));
  const typeTiles = (list, statusValue) =>
    ["Company", "Other Entity", "Individual"].map((type) => ({
      label: TYPE_LABEL[type],
      value: ofType(list, type).length,
      onClick: () => toggleTile({ status: statusValue }, "type", type),
      active: filters.status === statusValue && isOnly("type", type),
    }));
  const papers = clients.reduce((sum, client) => sum + client.documentState.filed, 0);
  // A contract or POA card counts the active clients whose paper needs
  // attention; it narrows to all of them, each tile to its own state.
  const paperCard = (paper, icon, tone, label) => ({
    key: paper,
    icon,
    tone,
    label,
    value: active.filter((client) => PAPER_PROBLEMS.includes(paperState(client, paper))).length,
    onClick: () => only(allOf(paper, PAPER_PROBLEMS) ? { status: "Active" } : { status: "Active", [paper]: PAPER_PROBLEMS }),
    active: allOf(paper, PAPER_PROBLEMS),
    tiles: [
      ["missing", "Missing", "amber"],
      ["expired", "Expired", "red"],
      ["expiring", "Expiring Soon", "orange"],
    ].map(([state, tileLabel, tileTone]) => ({
      label: tileLabel,
      tone: tileTone,
      value: active.filter((client) => paperState(client, paper) === state).length,
      onClick: () => toggleTile({ status: "Active" }, paper, state),
      active: isOnly(paper, state),
    })),
  });
  const allOf = (key, values) => (filters[key] || []).length === values.length && values.every((value) => filters[key].includes(value));

  const cards = [
    {
      key: "active",
      icon: Users,
      tone: "blue",
      label: "Active Clients",
      value: active.length,
      onClick: () => only({ status: "Active" }),
      active: filters.status === "Active" && Object.keys(filters).filter((key) => filters[key]?.length && key !== "status").length === 0,
      tiles: typeTiles(active, "Active"),
    },
    {
      key: "documents",
      icon: FileText,
      tone: "blue",
      label: "Documents",
      value: papers,
      onClick: () => only(allOf("documents", DOCUMENT_PROBLEMS) ? { status: "Active" } : { status: "all", documents: DOCUMENT_PROBLEMS }),
      active: allOf("documents", DOCUMENT_PROBLEMS),
      tiles: [
        ["missing", "Missing", "amber"],
        ["expiring", "Expiring Soon", "orange"],
        ["expired", "Expired", "red"],
      ].map(([problem, label, tone]) => ({
        label,
        tone,
        value: clients.filter((client) => hasProblem(client, problem)).length,
        onClick: () => toggleTile({ status: "all" }, "documents", problem),
        active: isOnly("documents", problem),
      })),
    },
    paperCard("contract", Gavel, "purple", "Contracts"),
    paperCard("poa", Scale, "purple", "Powers of Attorney"),
    {
      key: "inactive",
      icon: UserX,
      tone: "slate",
      label: "Inactive Clients",
      value: inactive.length,
      onClick: () => only(filters.status === "Inactive" && !filters.type?.length ? { status: "Active" } : { status: "Inactive" }),
      active: filters.status === "Inactive" && !filters.type?.length,
      tiles: typeTiles(inactive, "Inactive"),
    },
  ];

  /* ---------------------------------------------------------- the table */
  // A client opens over the list, to be read and changed, on the step asked for.
  // A client opens on their own page, inside SADEED's usual frame (the main
  // and Administration bars stay on top), like an employee's profile does.
  const open = (client) => navigate("/clients/" + client.id);
  const columns = [
    {
      key: "name",
      header: "Client",
      width: "22%",
      sort: "text",
      hideable: false,
      exportValue: (row) => row.name + " (" + (row.type === "Individual" ? "Civil ID " : "CR ") + (row.referenceNo || "-") + ")",
      render: (value, row) => (
        <div className="flex items-center gap-3">
          <ClientMark client={row} />
          <div className="min-w-0 space-y-0.5">
            <button
              type="button"
              onClick={() => open(row)}
              className="block text-start font-bold text-primary hover:text-record-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {value}
            </button>
            <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-primary/80">
              {row.type}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "registrationDate",
      header: "Registration Date",
      width: "12%",
      sort: "date",
      exportValue: (row) => longDate(row.registrationDate),
      render: (value, row) => (
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 whitespace-nowrap">
            <CalendarDays className="size-4 text-primary/60" aria-hidden="true" />
            {longDate(value) || "–"}
          </p>
          <LinkRow icon={FileText} onClick={() => setListing({ client: row, kind: "contracts" })}>
            View Contracts ({row.contracts?.length || 0})
          </LinkRow>
        </div>
      ),
    },
    {
      // The client's legal documents (the design's Developer Instructions):
      // the CR number of a company or entity, the Civil ID of an individual.
      key: "referenceNo",
      header: "Legal Documents",
      align: "start",
      width: "13%",
      sort: "text",
      exportValue: (row) => (row.type === "Individual" ? "Civil ID: " : "CR: ") + (row.referenceNo || "-"),
      render: (value, row) => {
        const Icon = row.type === "Individual" ? IdCard : Scale;
        return (
          <div className="space-y-1">
            <p className="numeric-value flex items-center gap-1.5 whitespace-nowrap font-semibold text-primary">
              <Icon className="size-4 text-primary/60" aria-hidden="true" />
              {row.type === "Individual" ? "Civil ID: " : "CR: "}
              {value || "–"}
            </p>
            <LinkRow onClick={() => setListing({ client: row, kind: "legal" })}>View Legal Documents</LinkRow>
          </div>
        );
      },
    },
    {
      key: "otherDocuments",
      header: "Other Documents",
      width: "11%",
      sort: false,
      exportValue: () => "",
      render: (value, row) => (
        <LinkRow icon={Images} onClick={() => setListing({ client: row, kind: "other" })}>
          View Documents
        </LinkRow>
      ),
    },
    {
      key: "caseTotals",
      header: "Cases",
      width: "10%",
      sort: false,
      exportValue: (row) => (row.caseTotals?.total || 0) + " / " + (row.caseTotals?.active || 0),
      align: "start",
      render: (totals, row) => (
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div>
              <p className="flex items-center gap-1 font-bold text-primary">
                <FolderOpen className="size-4" aria-hidden="true" />
                {totals?.total || 0}
              </p>
              <p className="text-xs text-primary/70">Total</p>
            </div>
            <div>
              <p className="flex items-center gap-1 font-bold text-emerald-700">
                <FolderOpen className="size-4" aria-hidden="true" />
                {totals?.active || 0}
              </p>
              <p className="text-xs text-emerald-700">Active</p>
            </div>
          </div>
          <LinkRow onClick={() => setListing({ client: row, kind: "cases" })}>View Cases</LinkRow>
        </div>
      ),
    },
    {
      // One column for paid and unpaid (the client's merged Invoices
      // column): what was actually collected - every payment received,
      // part payments on unpaid invoices included - beside the count of
      // invoices fully paid; then what is still owed, part-paid invoices'
      // balances included, beside the count of invoices not settled. Each
      // opens the client's invoices window on its own tab.
      key: "invoiceTotals",
      header: "Invoices",
      width: "14%",
      sort: false,
      exportValue: (row) =>
        "Paid (" + (row.invoiceTotals?.paidCount || 0) + "): " + amountValue(row.invoiceTotals?.paidAmount) +
        " / Unpaid (" + (row.invoiceTotals?.unpaidCount || 0) + "): " + amountValue(row.invoiceTotals?.unpaidAmount),
      align: "start",
      render: (totals, row) => (
        <div className="min-w-44 text-sm">
          <p className="flex items-baseline gap-3 whitespace-nowrap">
            <span className="numeric-value font-bold text-emerald-700">{amountValue(totals?.paidAmount)}</span>
            <span className="ms-auto text-primary/75">Paid ({totals?.paidCount || 0})</span>
          </p>
          <LinkRow onClick={() => setListing({ client: row, kind: "invoices", tab: "paid" })}>View Payments</LinkRow>
          <hr className="my-2 border-container-border" />
          <p className="flex items-baseline gap-3 whitespace-nowrap">
            <span className="numeric-value font-bold text-red-700">{amountValue(totals?.unpaidAmount)}</span>
            <span className="ms-auto text-primary/75">Unpaid ({totals?.unpaidCount || 0})</span>
          </p>
          <LinkRow onClick={() => setListing({ client: row, kind: "invoices", tab: "unpaid" })}>View Unpaid Invoices</LinkRow>
        </div>
      ),
    },
    {
      key: "vatNo",
      header: "Tax Details",
      width: "13%",
      sort: false,
      hidden: true,
      exportValue: (row) => "VAT " + (row.vatNo || "-") + " / Tax " + (row.tin || "-"),
      render: (value, row) => (
        <dl className="space-y-1 text-xs">
          {[
            ["VAT No.:", row.vatNo],
            ["Tax No.:", row.tin],
          ].map(([label, number]) => (
            <div key={label} className="flex items-center gap-1.5 whitespace-nowrap">
              <CalendarDays className="size-3.5 shrink-0 text-primary/60" aria-hidden="true" />
              <dt className="text-primary/70">{label}</dt>
              <dd className="numeric-value font-semibold text-primary">{number || "—"}</dd>
            </div>
          ))}
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <FileText className="size-3.5 shrink-0 text-primary/60" aria-hidden="true" />
            <dt className="text-primary/70">Status:</dt>
            <dd
              className={cn(
                "rounded-md px-1.5 py-0.5 font-semibold",
                row.vatRegistered ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-primary/70"
              )}
            >
              {row.vatRegistered ? "Active" : "N/A"}
            </dd>
          </div>
        </dl>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: "9%",
      sort: "status",
      hidden: true,
      render: (value) => (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
            value === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-primary/70"
          )}
        >
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", value === "Active" ? "bg-emerald-600" : "bg-slate-400")} />
          {value}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Users}
        title="Clients"
        note="Manage client information"
        onAdd={() => navigate("/clients/create")}
        addLabel="Add Client"
        addVariant="default"
      />

      <div className="space-y-4">
          <StatCards count={cards.length}>
            {cards.map(({ key, ...card }) => (
              <StatCard key={key} {...card} compact status={status} />
            ))}
          </StatCards>
          <DataTable
            columns={columns}
            data={shown}
            itemLabel="clients"
            keepOrder
            isLoading={status === "loading"}
            loadError={status === "failed" ? "The clients could not be loaded." : null}
            onRetry={load}
            appliedFilters={chips}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
            searchPlaceholder="Search clients by name, CR No., Civil ID..."
            enableColumnSearch={false}
            exportFileName="clients.csv"
            filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
      </div>

      {/* Add New Client over the list, as Add Employee is: the list stays where it was. */}
      <WorkflowModal
        open={adding}
        onClose={() => navigate("/clients")}
        icon={UserPlus}
        title="Add New Client"
        description="Create a new client profile."
      >
        <ClientForm
          framed
          onClose={() => navigate("/clients")}
          onSaved={() => {
            load();
            navigate("/clients");
          }}
        />
      </WorkflowModal>

      {listing && WINDOWS[listing.kind] && (() => {
        const Window = WINDOWS[listing.kind];
        return (
          <Window
            key={listing.client.id + listing.kind + (listing.tab || "")}
            client={listing.client}
            initialTab={listing.tab}
            onClose={() => {
              setListing(null);
              // A paper filed in the window shows on the list straight away.
              load();
            }}
          />
        );
      })()}
    </div>
  );
}

