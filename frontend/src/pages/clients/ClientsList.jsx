import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  Building2,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  FileText,
  FolderOpen,
  Gavel,
  Network,
  Scale,
  User,
  UserRound,
  Users,
  UserX,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { clientsApi } from "@/lib/api/modules/clients";
import { cn } from "@/lib/utils";
import ClientForm from "./ClientForm";

/**
 * Clients - the client's Clients sheets 1 and 2: seven cards over the list,
 * each card filtering by its whole category and each tile by its part
 * (SADEED's rule), and the list with the columns sheet 2 draws - the ones
 * marked "hidden by default" are offered under Columns.
 *
 * Cases, received cases, invoices and payments are counted from the Cases
 * and Billing modules; until those keep their records in SADEED the columns
 * show none.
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

const lastMonth = (iso) => {
  if (!iso) return false;
  const day = new Date(iso + "T00:00:00");
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return day.getFullYear() === last.getFullYear() && day.getMonth() === last.getMonth();
};

const DOCUMENT_PROBLEMS = ["missing", "expiring", "expired"];
const LEGAL = ["noContract", "noPoa"];

/** Whether a client has the document problem named. */
const hasProblem = (client, problem) =>
  problem === "missing"
    ? client.documentState.missing.length > 0
    : problem === "expiring"
      ? client.documentState.expiring > 0
      : client.documentState.expired > 0;

const lacks = (client, need) => (need === "noContract" ? !client.hasContract : !client.hasPoa);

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
  {
    key: "legal",
    label: "Legal Requirements",
    icon: Gavel,
    type: "checkbox",
    options: [
      { value: "noContract", label: "No Contract" },
      { value: "noPoa", label: "No POA" },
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
  },
];

const matches = (client, filters) =>
  (!filters.status || filters.status === "all" || client.status === filters.status) &&
  (!filters.type?.length || filters.type.includes(client.type)) &&
  (!filters.documents?.length || filters.documents.some((problem) => hasProblem(client, problem))) &&
  (!filters.legal?.length || filters.legal.some((need) => lacks(client, need))) &&
  (!filters.period || filters.period === "all" || thisMonth(client.registrationDate));

/** The client's mark: its initial in a circle, tinted by type. */
function ClientMark({ client }) {
  const Icon = TYPE_ICON[client.type] || User;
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

function LinkRow({ children, onClick, icon }) {
  const Icon = icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-record-link hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {Icon && <Icon className="size-3.5 text-primary/70" aria-hidden="true" />}
      {children}
      <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden="true" />
    </button>
  );
}

const DOC_TONE = {
  Complete: "text-emerald-700",
  "Expiring Soon": "text-orange-600",
  Expired: "text-red-700",
  Incomplete: "text-red-700",
};

export default function ClientsList() {
  const navigate = useNavigate();
  const location = useLocation();
  const adding = location.pathname === "/clients/create";
  const [clients, setClients] = useState([]);
  const [status, setStatus] = useState("loading");
  const [filters, setFilters] = useState({ status: "Active" });
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      setClients(await clientsApi.list());
      setStatus("ready");
    } catch {
      setStatus("failed");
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
  const newThisMonth = (list) => list.filter((client) => thisMonth(client.registrationDate)).length;
  const growth = newThisMonth(active) - active.filter((client) => lastMonth(client.registrationDate)).length;
  const papers = clients.reduce((sum, client) => sum + client.documentState.filed, 0);
  const attention = active.filter((client) => LEGAL.some((need) => lacks(client, need)));
  const allOf = (key, values) => (filters[key] || []).length === values.length && values.every((value) => filters[key].includes(value));

  const cards = [
    {
      key: "active",
      icon: Users,
      tone: "blue",
      label: "Active Clients",
      value: active.length,
      note: { text: (growth >= 0 ? "+" : "") + growth + " vs. last month", icon: "trend" },
      onClick: () => only({ status: "Active" }),
      active: filters.status === "Active" && Object.keys(filters).filter((key) => filters[key]?.length && key !== "status").length === 0,
      tiles: typeTiles(active, "Active"),
    },
    ...["Company", "Other Entity", "Individual"].map((type) => ({
      key: type,
      icon: TYPE_ICON[type],
      tone: type === "Company" ? "purple" : type === "Individual" ? "orange" : "green",
      label: TYPE_LABEL[type],
      value: ofType(active, type).length,
      note: { text: "New This Month " + newThisMonth(ofType(active, type)) },
      onClick: () => only(filters.status === "Active" && isOnly("type", type) && !filters.period ? { status: "Active" } : { status: "Active", type: [type] }),
      active: filters.status === "Active" && isOnly("type", type) && !filters.period,
    })),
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
    {
      key: "legal",
      icon: Scale,
      tone: "purple",
      label: "Legal Requirements",
      value: attention.length,
      note: { text: "Clients Requiring Attention" },
      onClick: () => only(allOf("legal", LEGAL) ? { status: "Active" } : { status: "Active", legal: LEGAL }),
      active: allOf("legal", LEGAL),
      tiles: [
        ["noContract", "No Contract", "orange"],
        ["noPoa", "No POA", "red"],
      ].map(([need, label, tone]) => ({
        label,
        tone,
        value: active.filter((client) => lacks(client, need)).length,
        onClick: () => toggleTile({ status: "Active" }, "legal", need),
        active: isOnly("legal", need),
      })),
    },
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
  const open = (client, step) => navigate("/clients/" + client.id + (step ? "?step=" + step : ""));
  const none = <span className="text-muted-foreground">–</span>;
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
            <p className="numeric-value text-xs text-primary/80">
              {row.type === "Individual" ? "Civil ID: " : "CR: "}
              {row.referenceNo || "–"}
            </p>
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
          <LinkRow icon={FileText} onClick={() => open(row, "contracts")}>
            View Contracts ({row.contracts?.length || 0})
          </LinkRow>
        </div>
      ),
    },
    {
      key: "poaNo",
      header: "POA",
      width: "11%",
      sort: "text",
      render: (value, row) =>
        value ? (
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 whitespace-nowrap">
              <Scale className="size-4 text-primary/60" aria-hidden="true" />
              {value}
            </p>
            <LinkRow onClick={() => open(row, "poa")}>View POA</LinkRow>
          </div>
        ) : (
          none
        ),
    },
    {
      key: "cases",
      header: "Cases",
      width: "10%",
      sort: false,
      exportValue: () => "0 / 0",
      render: () => (
        <div className="flex items-center gap-3 text-center">
          <div>
            <p className="flex items-center gap-1 font-bold text-primary">
              <FolderOpen className="size-4" aria-hidden="true" />0
            </p>
            <p className="text-xs text-primary/70">Total</p>
          </div>
          <div>
            <p className="flex items-center gap-1 font-bold text-emerald-700">
              <FolderOpen className="size-4" aria-hidden="true" />0
            </p>
            <p className="text-xs text-emerald-700">Active</p>
          </div>
        </div>
      ),
    },
    {
      key: "receivedCases",
      header: "Received Cases",
      width: "14%",
      sort: false,
      hidden: true,
      exportValue: () => "0",
      render: () => (
        <div className="space-y-1">
          <p className="flex items-center gap-1 text-xs font-semibold text-primary">
            <BarChart3 className="size-3.5" aria-hidden="true" />
            Received Cases
          </p>
          <div className="grid grid-cols-4 gap-1 text-center text-xs">
            {["3M", "6M", "9M", "1Y"].map((period) => (
              <div key={period}>
                <p className="text-primary/70">{period}</p>
                <p className="font-bold text-primary">0</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },
    {
      key: "invoices",
      header: "Invoices (Unpaid)",
      width: "11%",
      sort: false,
      exportValue: () => "0",
      // As the sheet: how many are unpaid, how much, and how long the oldest
      // has waited. Counted from Billing once it keeps its invoices here.
      render: () => (
        <div className="space-y-1 text-center">
          <p className="flex items-center justify-center gap-1 text-base font-bold text-red-700">
            <FileText className="size-4" aria-hidden="true" />0
          </p>
          <p className="numeric-value text-sm font-bold text-red-700">OMR 0</p>
          <span className="inline-block whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-primary/80">
            Oldest Unpaid: –
          </span>
        </div>
      ),
    },
    {
      key: "payments",
      header: "Collected Payments",
      width: "10%",
      sort: false,
      hidden: true,
      exportValue: () => "0.000",
      render: (value, row) => (
        <div className="space-y-1 text-center">
          <p className="flex items-center justify-center gap-1.5 font-bold text-emerald-700">
            <Banknote className="size-5" aria-hidden="true" />
            <span className="numeric-value leading-tight">
              OMR
              <br />0
            </span>
          </p>
          <LinkRow onClick={() => open(row, "billing")}>View Payments</LinkRow>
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
      key: "documentState",
      header: "Documents",
      width: "12%",
      sort: false,
      hidden: true,
      exportValue: (row) => row.documentState.state + " (" + row.documentState.filed + "/" + row.documentState.required + ")",
      render: (state, row) => (
        <div className="space-y-1">
          <p className={cn("flex items-center gap-1 whitespace-nowrap text-sm font-semibold", DOC_TONE[state.state])}>
            {state.state === "Complete" ? <CircleCheck className="size-4" aria-hidden="true" /> : <AlertTriangle className="size-4" aria-hidden="true" />}
            {state.state} ({state.filed}/{state.required})
          </p>
          <LinkRow onClick={() => open(row, "documents")}>View Documents</LinkRow>
        </div>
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
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        icon={Users}
        title="Clients"
        note="Manage client information"
        onAdd={() => navigate("/clients/create")}
        addLabel="Add Client"
        addVariant="default"
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:space-y-6 sm:p-6">
          <StatCards count={cards.length}>
            {cards.map(({ key, ...card }) => (
              <StatCard key={key} {...card} status={status} />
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
        </CardContent>
      </Card>

      {/* Add New Client over the list, as Add Employee is: the list stays where it was. */}
      <Dialog open={adding} onOpenChange={(next) => !next && navigate("/clients")}>
        <DialogContent
          aria-describedby={undefined}
          onInteractOutside={(event) => event.preventDefault()}
          className="max-h-[94vh] w-[min(1500px,96vw)] max-w-none overflow-y-auto bg-background p-4 sm:p-6 [&>button:last-child]:hidden"
        >
          <DialogTitle className="sr-only">Add New Client</DialogTitle>
          {adding && (
            <ClientForm
              onClose={() => navigate("/clients")}
              onSaved={() => {
                load();
                navigate("/clients");
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

