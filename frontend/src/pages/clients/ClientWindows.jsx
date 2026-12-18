import { createContext, useContext, useEffect, useState } from "react";
import { InlineWindows } from "@/lib/clients/context";
import {
  BookUser,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CircleCheck,
  Clock,
  ClipboardList,
  Download,
  Eye,
  FileBadge,
  FilePen,
  FileText,
  Folder,
  FolderOpen,
  History,
  IdCard,
  Landmark,
  Layers,
  MapPin,
  Printer,
  Receipt,
  Scale,
  User,
} from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clientsApi } from "@/lib/api/modules/clients";
import { downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { money } from "@/lib/money";
import { printTable } from "@/lib/printTable";
import { cn } from "@/lib/utils";
import { useSavedFilters } from "@/lib/preferences";
import { DocumentVersions, ReplaceDocument } from "@/components/shared/DocumentVersions";
import { earlierVersions, isCurrent, withReplacement } from "@/lib/documentVersions";
import { readClients } from "@/lib/clients/clientList";
import { canEditFirmSettings } from "@/lib/permissions";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * The windows a client's row opens over the Clients list (the client's
 * Clients designs, December 2026): Client Contracts, Legal Documents, Other
 * Documents, Cases and Client Invoices. Each is the system's window - the
 * navy head with the title and its close - and each table in it is the
 * system's table, with its search, filters, rows per page and Excel.
 */

const longDate = (iso) =>
  iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";
const today = () => new Date().toISOString().slice(0, 10);

const isIndividual = (client) => client?.type === "Individual";
/** "CR: 1284519", or "Civil ID: 20481357" for an individual. */
const referenceLine = (client) => (isIndividual(client) ? "Civil ID: " : "CR: ") + (client?.referenceNo || "–");
const typeLabel = (client) => (client?.type === "Other Entity" ? "Entity" : client?.type || "");

/* ------------------------------------------------------------ the window */


function ClientWindow({ open, onClose, icon: Icon, title, subtitle, wide, children }) {
  const inline = useContext(InlineWindows);
  if (inline) {
    return (
      <section className="space-y-4 rounded-[10px] border border-container-border bg-white p-4 sm:p-6">
        <header>
          <h2 className="flex items-center gap-2 text-xl font-bold text-primary">
            {Icon && <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
            {title}
          </h2>
          <p className="text-[15px] text-muted-foreground">{subtitle}</p>
        </header>
        {children}
      </section>
    );
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className={cn("max-h-[94vh] max-w-none overflow-y-auto", wide ? "w-[min(1280px,96vw)]" : "w-[min(1120px,96vw)]")}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            {Icon && <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
            {title}
          </DialogTitle>
          <DialogDescription className="text-[15px]">{subtitle}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Two halves, the chosen one in navy: General | Case-Specific, Documents | History, Paid | Unpaid. */
function WindowTabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="grid gap-1 rounded-xl bg-secondary p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const chosen = value === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={chosen}
            onClick={() => onChange(tab.key)}
            className={cn(
              "flex min-w-0 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              chosen ? "bg-primary text-white" : cn("text-primary hover:bg-white/70", tab.idle)
            )}
          >
            {Icon && <Icon className={cn("size-5 shrink-0", !chosen && tab.iconTone)} aria-hidden="true" />}
            <span className="truncate">{tab.label}</span>
            {tab.extra && (
              <>
                <span aria-hidden="true" className={cn("mx-1 h-5 w-px", chosen ? "bg-white/40" : "bg-primary/20")} />
                <span className="numeric-value truncate">{tab.extra}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Active, Closed, Expired, Replaced... as a pill with its dot. */
const PILL = {
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Current: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-red-50 text-red-700 border-red-200",
  Expired: "bg-amber-50 text-amber-700 border-amber-200",
  Replaced: "bg-slate-100 text-primary/70 border-slate-200",
};
const DOT = { Active: "bg-emerald-600", Current: "bg-emerald-600", Paid: "bg-emerald-600", Closed: "bg-red-600", Expired: "bg-amber-500", Replaced: "bg-slate-400" };

function Pill({ value, tones = PILL, dots = DOT }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", tones[value] || tones.Replaced)}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", dots[value] || dots.Replaced)} />
      {value}
    </span>
  );
}

/**
 * What the Documents windows lend their rows (Part II 9): the client's
 * papers, every version, and Replace for those who may file papers.
 */
const PaperTools = createContext(null);

/**
 * A paper's earlier versions, newest first: for a paper held one at a time
 * (every type but Other), the older copies of its type; for an Other
 * document, the copies it replaced.
 */
const earlierOf = (paper, papers) =>
  paper.type === "Other"
    ? earlierVersions(paper, papers)
    : papers
        .filter((one) => one.id !== paper.id && one.type === paper.type)
        .filter((one) => String(one.uploadedAt).localeCompare(String(paper.uploadedAt)) < 0 || (one.uploadedAt === paper.uploadedAt && one.id < paper.id))
        .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id);

/** View (eye) and Download (arrow down), for a paper with a copy on file; Replace and Versions in the Documents windows. */
function PaperActions({ paper, label }) {
  const tools = useContext(PaperTools);
  if (!paper?.downloadPath) return <span className="text-muted-foreground">–</span>;
  const current = tools && isCurrent(paper) && !tools.replaced(paper);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="icon" className="size-8" title={"View " + label} onClick={() => viewDocument(paper)}>
        <Eye className="size-4" aria-hidden="true" />
        <span className="sr-only">View {label}</span>
      </Button>
      <Button type="button" variant="outline" size="icon" className="size-8" title={"Download " + label} onClick={() => downloadDocument(paper)}>
        <Download className="size-4" aria-hidden="true" />
        <span className="sr-only">Download {label}</span>
      </Button>
      {current && tools.replace && <ReplaceDocument paper={paper} label={label} onReplace={tools.replace} />}
      {current && (
<DocumentVersions paper={paper} earlier={earlierOf(paper, tools.papers)} label={label} />
      )}
    </div>
  );
}

/**
 * The client's papers as a Documents window holds them: a replace files the
 * new copy, keeps the old one as a version, and shows at once (Part II 9).
 */
function usePaperTools(client) {
  const [papers, setPapers] = useState(client.documents || []);
  const [forClient, setForClient] = useState(client);
  if (client !== forClient) {
    setForClient(client);
    setPapers(client.documents || []);
  }
  const replace = canEditFirmSettings(CURRENT_USER.role)
    ? async (paper, file) => {
        const saved = await clientsApi.uploadDocument(client.id, { type: paper.type, file, replaces: paper.id });
        setPapers((prev) => withReplacement(prev, paper, saved));
        readClients().catch(() => {});
      }
    : null;
  // Held one at a time: an older copy of the type is an earlier version.
  const replaced = (paper) =>
    paper.type !== "Other" &&
    papers.some((other) => other.type === paper.type && other.id !== paper.id && isCurrent(other) && (String(other.uploadedAt).localeCompare(String(paper.uploadedAt)) > 0 || (other.uploadedAt === paper.uploadedAt && other.id > paper.id)));
  return { tools: { papers, replace, replaced }, shown: { ...client, documents: papers } };
}

const actionsColumn = (paperOf, labelOf) => ({
  key: "actions",
  header: "Actions",
  sort: false,
  exportValue: () => "",
  render: (value, row) => <PaperActions paper={paperOf(row)} label={labelOf(row)} />,
});

/**
 * The system's table inside a window: its own search, filters, page and rows
 * per page. `fields` are FilterPanel's; a row passes a field when the
 * field's value (or `field.of(row)`) is among those chosen.
 */
function WindowTable({ columns, rows, fields = [], filters: held, onFilters, itemLabel, fileName, searchPlaceholder, showColumns = false, isLoading, loadError, onRetry }) {
  const [own, setOwn] = useState({});
  const filters = held || own;
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const narrow = (next) => {
    (onFilters || setOwn)(next);
    setCurrentPage(1);
  };
  const shown = rows.filter((row) =>
    fields.every((field) => {
      const want = filters[field.key];
      const value = field.of ? field.of(row) : row[field.key];
      if (Array.isArray(want)) return !want.length || want.includes(value);
      return !want || want === "all" || (Array.isArray(value) ? value.includes(want) : value === want);
    })
  );
  return (
    <DataTable
      columns={columns}
      data={shown}
      itemLabel={itemLabel}
      tableId={fileName}
      exportFileName={fileName}
      keepOrder
      freezeHeader={false}
      showColumns={showColumns}
      enableColumnSearch={false}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={onRetry}
      searchPlaceholder={searchPlaceholder}
      filters={fields.length ? <FilterPanel fields={fields} value={filters} onChange={narrow} /> : undefined}
      appliedFilters={filterChips(fields, filters)}
      onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
      onClearFilters={() => narrow({})}
      currentPage={currentPage}
      pageSize={pageSize}
      onPageChange={setCurrentPage}
      onPageSizeChange={setPageSize}
    />
  );
}

const statusField = (options) => ({
  key: "status",
  label: "Status",
  icon: CircleCheck,
  type: "checkbox",
  options: options.map((value) => ({ value, label: value })),
});

/** Print, at the start; Close, at the end. */
function WindowFooter({ onPrint, onClose }) {
  // On the client's page there is nothing to close: the sidebar moves on.
  const inline = useContext(InlineWindows);
  return (
    <div className="flex items-center gap-3 border-t border-container-border pt-4">
      <Button type="button" variant="outline" onClick={onPrint}>
        <Printer aria-hidden="true" />
        Print
      </Button>
      {!inline && (
        <Button type="button" variant="cancel" className="ms-auto" onClick={onClose}>
          Close
        </Button>
      )}
    </div>
  );
}

/** A client's cases or invoices, read when the window opens. */
function useClientRecords(read, clientId) {
  const [state, setState] = useState({ status: "loading", rows: [], meta: {} });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    read(clientId)
      .then((json) => live && setState({ status: "ready", rows: json?.data || [], meta: json?.meta || {} }))
      .catch(() => live && setState({ status: "failed", rows: [], meta: {} }));
    return () => {
      live = false;
    };
  }, [read, clientId, attempt]);
  return {
    ...state,
    retry: () => {
      setState((prev) => ({ ...prev, status: "loading" }));
      setAttempt((n) => n + 1);
    },
  };
}

/* -------------------------------------------------- 1. Client Contracts */

const CONTRACT_STATUSES = ["Active", "Closed", "Expired"];

export function ContractsWindow({ client, onClose }) {
  const [tab, setTab] = useState("General");
  const contracts = client.contracts || [];
  const general = contracts.filter((contract) => contract.kind !== "Case-Specific");
  const specific = contracts.filter((contract) => contract.kind === "Case-Specific");
  const rows = (tab === "General" ? general : specific).map((contract) => ({
    ...contract,
    kindLabel: contract.kind === "Case-Specific" ? "Case-Specific Contract" : "General Contract",
  }));
  const columns = [
    { key: "registrationDate", header: "Registration Date", sort: "date", exportValue: (row) => longDate(row.registrationDate), render: (value) => longDate(value) || "–" },
    { key: "kindLabel", header: "Contract Type", sort: "text", render: (value) => <span className="font-bold text-primary">{value}</span> },
    {
      key: "fileNo",
      header: "File Details",
      sort: "text",
      exportValue: (row) => (row.fileNo ? row.fileNo + (row.party ? " - " + row.party : "") : "-"),
      render: (value, row) =>
        value || row.party ? (
          <div>
            <p className="numeric-value font-bold text-primary">{value || "–"}</p>
            {row.party && <p className="text-sm text-primary/80">{row.party}</p>}
          </div>
        ) : (
          <span className="text-primary">—</span>
        ),
    },
    { key: "status", header: "Status", sort: "status", render: (value) => <Pill value={value} /> },
    actionsColumn((row) => row.document, (row) => row.kindLabel),
  ];
  return (
    <ClientWindow open onClose={onClose} icon={FileText} title="Client Contracts" subtitle={<>{client.name} <span className="px-1.5">|</span> {referenceLine(client)}</>}>
      <WindowTabs
        tabs={[
          { key: "General", icon: FileText, label: "General Contracts (" + general.length + ")" },
          { key: "Case-Specific", icon: Briefcase, label: "Case-Specific Contracts (" + specific.length + ")" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <WindowTable
        key={tab}
        columns={columns}
        rows={rows}
        fields={[statusField(CONTRACT_STATUSES)]}
        itemLabel="contracts"
        fileName={"client-contracts-" + (tab === "General" ? "general" : "case-specific") + ".csv"}
        searchPlaceholder="Search contracts by type, file no., or opponent..."
      />
    </ClientWindow>
  );
}

/* ---------------------------------------------- 2. the client's papers */

/** What each paper is called in the windows, and the mark before it. */
const PAPER = {
  "Power of Attorney": { label: "Power of Attorney (POA)", icon: Scale },
  "Commercial Registration": { label: "Commercial Registration (CR)", icon: Building2 },
  "Identity Card": { label: "Civil ID", icon: IdCard },
  Passport: { label: "Passport", icon: BookUser },
  "Chamber of Commerce Certificate": { label: "Chamber of Commerce Certificate", icon: FileBadge },
  "Tax Certificate": { label: "Tax Certificate", icon: FileText },
  "VAT Certificate": { label: "VAT Certificate", icon: Receipt },
  Contract: { label: "Contract", icon: FilePen },
  "Bank Account Confirmation Letter": { label: "Bank Account Confirmation", icon: Landmark },
  Other: { label: "Other Document", icon: FileText },
};
const paperLabel = (type) => PAPER[type]?.label || type;
const PICTURES = ["Profile Photo", "Company Logo", "Entity Logo"];
const LEGAL_TYPES = ["Power of Attorney", "Commercial Registration", "Identity Card", "Passport"];

/** The number and expiry a paper carries, from the paper or, where it has none, from the client's own record of it. */
function paperFacts(client, type, paper) {
  const fromClient = {
    "Power of Attorney": [client.poaNo, client.poaExpiry],
    "Commercial Registration": [client.referenceNo, client.referenceExpiry],
    "Identity Card": [client.referenceNo, client.referenceExpiry],
    "VAT Certificate": [client.vatNo, client.vatExpiry],
    "Tax Certificate": [client.tin, client.tinExpiry],
  }[type] || [null, null];
  return { number: paper?.documentNumber || fromClient[0] || "", expiry: paper?.expiry || fromClient[1] || "" };
}

/**
 * The client's papers as the Documents tables list them: the latest copy of
 * each type (every "Other" one), and a line for the CR or Civil ID and the
 * POA the client's record holds though no copy is filed yet.
 */
function paperRows(client, keep) {
  // Only the current copies: a replaced one is an earlier version (Part II 9).
  const papers = (client.documents || []).filter((paper) => isCurrent(paper) && !PICTURES.includes(paper.type) && keep(paper.type));
  const newest = [...papers].sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id);
  const seen = new Set();
  const latest = newest.filter((paper) => {
    if (paper.type === "Other") return true;
    if (seen.has(paper.type)) return false;
    seen.add(paper.type);
    return true;
  });
  const recorded = [
    isIndividual(client) ? "Identity Card" : "Commercial Registration",
    ...(client.hasPoa ? ["Power of Attorney"] : []),
  ].filter((type) => keep(type) && !seen.has(type) && !(type === "Identity Card" && seen.has("Passport")) && client.referenceNo);
  const order = (type) => ["Power of Attorney", "Commercial Registration", "Identity Card", "Passport"].indexOf(type);
  // The CR or Civil ID and the POA first, the client's own other papers last.
  const rank = (type) => (type === "Other" ? 10 : order(type) === -1 ? 9 : order(type));
  return [...recorded.map((type) => ({ type })), ...latest.map((paper) => ({ type: paper.type, paper }))]
    .sort((a, b) => rank(a.type) - rank(b.type))
    .map((row, index) => {
      const facts = paperFacts(client, row.type, row.paper);
      return {
        id: row.paper ? "doc-" + row.paper.id : "record-" + row.type,
        index: index + 1,
        type: row.type,
        label: row.type === "Other" && row.paper?.fileName ? row.paper.fileName : paperLabel(row.type),
        number: facts.number,
        registrationDate: row.paper?.uploadedAt?.slice(0, 10) || "",
        expiry: facts.expiry,
        status: facts.expiry && facts.expiry < today() ? "Expired" : "Active",
        paper: row.paper,
      };
    });
}

const DOC_PILL = { ...PILL, Expired: "bg-red-50 text-red-700 border-red-200" };
const DOC_DOT = { ...DOT, Expired: "bg-red-600" };

const paperColumns = [
  { key: "index", header: "#", sort: false, align: "start", render: (value) => <span className="numeric-value">{value}</span> },
  {
    key: "label",
    header: "Document Type",
    sort: "text",
    render: (value, row) => {
      const Icon = PAPER[row.type]?.icon || FileText;
      return (
        <span className="flex items-center gap-2 font-semibold text-primary">
          <Icon className="size-4 shrink-0 text-primary/70" aria-hidden="true" />
          {value}
        </span>
      );
    },
  },
  { key: "number", header: "Document Number", sort: "text", align: "start", render: (value) => <span className="numeric-value">{value || "—"}</span> },
  { key: "registrationDate", header: "Registration Date", sort: "date", exportValue: (row) => longDate(row.registrationDate), render: (value) => longDate(value) || "—" },
  { key: "expiry", header: "Expiry Date", sort: "date", exportValue: (row) => longDate(row.expiry), render: (value) => longDate(value) || "—" },
  { key: "status", header: "Status", sort: "status", render: (value) => <Pill value={value} tones={DOC_PILL} dots={DOC_DOT} /> },
  actionsColumn((row) => row.paper, (row) => row.label),
];

/** Every copy filed, newest first: each upload, and each copy a later one replaced. */
function historyRows(client) {
  const papers = (client.documents || []).filter((paper) => !PICTURES.includes(paper.type));
  const oldest = [...papers].sort((a, b) => String(a.uploadedAt).localeCompare(String(b.uploadedAt)) || a.id - b.id);
  const count = {};
  const rows = oldest.map((paper) => {
    const earlier = count[paper.type] || 0;
    count[paper.type] = earlier + 1;
    return { paper, renewal: paper.type !== "Other" && earlier > 0 };
  });
  return rows
    .map(({ paper, renewal }) => {
      const replaced = !isCurrent(paper) || (paper.type !== "Other" && rows.some((other) => other.paper.type === paper.type && other.paper !== paper && (String(other.paper.uploadedAt).localeCompare(String(paper.uploadedAt)) > 0 || (other.paper.uploadedAt === paper.uploadedAt && other.paper.id > paper.id))));
      return {
        id: paper.id,
        uploadedAt: paper.uploadedAt || "",
        label: paper.type === "Other" && paper.fileName ? paper.fileName : paperLabel(paper.type),
        type: paper.type,
        number: paper.documentNumber || "",
        change: renewal ? "Renewed" : "Uploaded",
        expiry: paper.expiry || "",
        version: replaced ? "Replaced" : "Current",
        paper,
      };
    })
    .reverse();
}

const historyColumns = [
  {
    key: "uploadedAt",
    header: "Date",
    sort: "date",
    exportValue: (row) => row.uploadedAt,
    render: (value) => (
      <span className="whitespace-nowrap">
        {longDate(value) || "—"}
        {value?.length > 10 && <span className="ms-1.5 text-xs text-muted-foreground">{value.slice(11, 16)}</span>}
      </span>
    ),
  },
  paperColumns[1],
  paperColumns[2],
  { key: "change", header: "Change", sort: "text" },
  paperColumns[4],
  { key: "version", header: "Version", sort: "status", render: (value) => <Pill value={value} /> },
  actionsColumn((row) => row.paper, (row) => row.label),
];

/** The top of Legal Documents: the CR (Civil ID) card with its number, the POA card without one, and no status on either. */
function LegalCards({ client }) {
  const individual = isIndividual(client);
  const Reference = individual ? IdCard : Building2;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex items-center gap-4 rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4">
        <Reference className="size-10 shrink-0 text-blue-700" strokeWidth={1.5} aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-primary">{individual ? "Civil ID" : "Commercial Registration (CR)"}</p>
          <p className="numeric-value text-2xl font-bold text-primary">{referenceLine(client)}</p>
        </div>
      </div>
      <div className="flex items-center gap-4 rounded-xl border border-violet-200 bg-violet-50/70 px-5 py-4">
        <FileText className="size-10 shrink-0 text-violet-700" strokeWidth={1.5} aria-hidden="true" />
        <p className="font-semibold text-primary">Power of Attorney (POA)</p>
      </div>
    </div>
  );
}

/** Key Details: the power of attorney's registration date, expiry and branch. */
function KeyDetails({ client }) {
  const poa = (client.documents || [])
    .filter((paper) => paper.type === "Power of Attorney")
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)))[0];
  const facts = [
    { icon: CalendarDays, label: "Registration Date", value: longDate(poa?.uploadedAt) },
    { icon: CalendarCheck, label: "Expiry Date", value: longDate(poa?.expiry || client.poaExpiry) },
    { icon: MapPin, label: "Branch", value: client.poaBranch },
  ];
  return (
    <div className="grid items-center gap-3 rounded-xl border border-container-border bg-secondary/60 px-5 py-3 sm:grid-cols-4 sm:divide-x sm:divide-container-border rtl:sm:divide-x-reverse">
      <p className="flex items-center gap-3 text-base font-bold text-primary">
        <ClipboardList className="size-6 text-primary/80" strokeWidth={1.5} aria-hidden="true" />
        Key Details
      </p>
      {facts.map((fact) => (
        <div key={fact.label} className="flex items-center gap-3 sm:ps-4">
          <fact.icon className="size-5 shrink-0 text-primary/70" aria-hidden="true" />
          <div>
            <p className="text-xs text-primary/70">{fact.label}</p>
            <p className="numeric-value font-semibold text-primary">{fact.value || "—"}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

const DOC_STATUS_FIELD = statusField(["Active", "Expired"]);
const VERSION_FIELD = { ...statusField(["Current", "Replaced"]), key: "version", label: "Version" };

export function LegalDocumentsWindow({ client: given, onClose }) {
  const { tools, shown: client } = usePaperTools(given);
  const [tab, setTab] = useState("documents");
  const rows = paperRows(client, (type) => type !== "Contract");
  const history = historyRows(client).filter((row) => row.type !== "Contract");
  return (
    <PaperTools.Provider value={tools}>
    <ClientWindow open onClose={onClose} icon={Scale} title="Legal Documents" subtitle={<>{client.name} <span className="px-1.5">|</span> {typeLabel(client)}</>}>
      <LegalCards client={client} />
      <KeyDetails client={client} />
      <WindowTabs
        tabs={[
          { key: "documents", icon: FileText, label: "Documents (" + rows.length + ")" },
          { key: "history", icon: History, label: "Document History" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "documents" ? (
        <WindowTable
          key="documents"
          columns={paperColumns}
          rows={rows}
          fields={[DOC_STATUS_FIELD]}
          itemLabel="documents"
          fileName="client-legal-documents.csv"
          searchPlaceholder="Search documents by type, number, or details..."
        />
      ) : (
        <WindowTable
          key="history"
          columns={historyColumns}
          rows={history}
          fields={[VERSION_FIELD]}
          itemLabel="changes"
          fileName="client-document-history.csv"
          searchPlaceholder="Search the history by type, number, or change..."
        />
      )}
    </ClientWindow>
    </PaperTools.Provider>
  );
}

/** Other Documents: the papers that are not the CR, Civil ID or POA. */
export function OtherDocumentsWindow({ client: given, onClose }) {
  const { tools, shown: client } = usePaperTools(given);
  const rows = paperRows(client, (type) => !LEGAL_TYPES.includes(type));
  return (
    <PaperTools.Provider value={tools}>
    <ClientWindow open onClose={onClose} icon={FolderOpen} title="Other Documents" subtitle={<>{client.name} <span className="px-1.5">|</span> {typeLabel(client)}</>}>
      <WindowTable
        columns={paperColumns}
        rows={rows}
        fields={[DOC_STATUS_FIELD]}
        itemLabel="documents"
        fileName="client-other-documents.csv"
        searchPlaceholder="Search documents by type, number, or details..."
      />
    </ClientWindow>
    </PaperTools.Provider>
  );
}

/* ---------------------------------------------------------- 3. Cases */

const STAGES = ["Pre-Litigation", "Primary", "Appeal", "Supreme", "Execution"];
const quarterOf = (iso) => (iso ? "Q" + (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1) : "");
const thisYear = (iso) => Boolean(iso) && iso.slice(0, 4) === String(new Date().getFullYear());

const CASE_FIELDS = [
  statusField(["Active", "Closed"]),
  { key: "stage", label: "Stage", icon: Layers, type: "checkbox", options: STAGES.map((value) => ({ value, label: value })) },
  {
    key: "received",
    label: "Received",
    icon: CalendarRange,
    type: "radio",
    of: (row) => (thisYear(row.registrationDate) ? ["year", quarterOf(row.registrationDate)] : []),
    options: [
      { value: "all", label: "Any time" },
      { value: "year", label: "This year" },
      ...["Q1", "Q2", "Q3", "Q4"].map((value) => ({ value, label: value + " this year" })),
    ],
  },
];

const CASE_PILL = { ...PILL, Closed: "bg-slate-100 text-primary/80 border-slate-200" };
const CASE_DOT = { ...DOT, Closed: "bg-primary/70" };

const caseColumns = [
  { key: "fileNo", header: "File No.", sort: "text", align: "start", render: (value) => <span className="numeric-value font-semibold text-primary">{value}</span> },
  { key: "subject", header: "Subject", sort: "text" },
  {
    key: "caseNo",
    header: "Case No. / Court",
    sort: "text",
    exportValue: (row) => [row.caseNo, row.court].filter(Boolean).join(" - "),
    render: (value, row) => [value, row.court].filter(Boolean).join(" – "),
  },
  { key: "opponent", header: "Opponent", sort: "text" },
  { key: "registrationDate", header: "Registration Date", sort: "date", exportValue: (row) => longDate(row.registrationDate), render: (value) => longDate(value) },
  { key: "status", header: "Status", sort: "status", render: (value) => <Pill value={value} tones={CASE_PILL} dots={CASE_DOT} /> },
];

export function CasesWindow({ client, onClose }) {
  const cases = useClientRecords(clientsApi.cases, client.id);
  const [filters, setFilters] = useSavedFilters("client-a", {});
  const rows = cases.rows;
  const active = rows.filter((row) => row.status === "Active");
  const closed = rows.filter((row) => row.status === "Closed");
  const received = rows.filter((row) => thisYear(row.registrationDate));
  const isOnly = (key, value) => (filters[key] || []).length === 1 && filters[key][0] === value;
  const toggle = (next, on) => setFilters(on ? {} : next);
  const status = cases.status === "ready" ? "ready" : cases.status;
  const heading = "Cases – " + client.name;
  return (
    <ClientWindow open onClose={onClose} wide icon={Folder} title={heading} subtitle={"Client Code: " + client.clientNo}>
      <StatCards>
        <StatCard
          icon={Briefcase}
          tone="blue"
          label="Active Cases"
          value={active.length}
          status={status}
          onClick={() => toggle({ status: ["Active"] }, isOnly("status", "Active") && !filters.stage?.length)}
          active={isOnly("status", "Active") && !filters.stage?.length}
          tiles={STAGES.map((stage) => ({
            label: stage,
            value: active.filter((row) => row.stage === stage).length,
            onClick: () => toggle({ status: ["Active"], stage: [stage] }, isOnly("stage", stage)),
            active: isOnly("stage", stage),
          }))}
        />
        <StatCard icon={Scale} tone="green" label="Execution" value={cases.meta.executionOrders || 0} status={status} />
        <StatCard
          icon={FolderOpen}
          tone="purple"
          label="Closed Cases"
          value={closed.length}
          status={status}
          onClick={() => toggle({ status: ["Closed"] }, isOnly("status", "Closed"))}
          active={isOnly("status", "Closed")}
        />
        <StatCard
          icon={CalendarDays}
          tone="orange"
          label="Cases Received This Year"
          value={received.length}
          status={status}
          onClick={() => toggle({ received: "year" }, filters.received === "year")}
          active={filters.received === "year"}
          tiles={["Q1", "Q2", "Q3", "Q4"].map((quarter) => ({
            label: quarter,
            value: received.filter((row) => quarterOf(row.registrationDate) === quarter).length,
            onClick: () => toggle({ received: quarter }, filters.received === quarter),
            active: filters.received === quarter,
          }))}
        />
      </StatCards>
      <WindowTable
        columns={caseColumns}
        rows={rows}
        fields={CASE_FIELDS}
        filters={filters}
        onFilters={setFilters}
        showColumns
        itemLabel="cases"
        fileName="client-cases.csv"
        searchPlaceholder="Search by File No., Subject, Opponent, or Court..."
        isLoading={cases.status === "loading"}
        loadError={cases.status === "failed" ? "The cases could not be loaded." : null}
        onRetry={cases.retry}
      />
      <p className="text-[15px] text-primary">
        Total: <span className="numeric-value font-bold text-blue-700">{rows.length}</span> Cases
      </p>
      <WindowFooter onPrint={() => printTable(heading + " (" + client.clientNo + ")", caseColumns, rows)} onClose={onClose} />
    </ClientWindow>
  );
}

/* ------------------------------------------------------- 4. Invoices */

function Mark({ icon, ...props }) {
  const Glyph = icon;
  return <Glyph {...props} />;
}

const MONTH = 30.44 * 24 * 3600 * 1000;
/** Ageing, by how long since the invoice was raised: the oldest band it is over. */
const AGES = [
  { key: "12", label: "Over 1 Year", months: 12, tone: "red" },
  { key: "9", label: "Over 9 Months", months: 9, tone: "orange" },
  { key: "6", label: "Over 6 Months", months: 6, tone: "purple" },
  { key: "3", label: "Over 3 Months", months: 3, tone: "amber" },
  { key: "1", label: "Over 1 Month", months: 1, tone: "blue" },
];
const ageOf = (row) => {
  const months = (Date.now() - new Date(String(row.invoiceDate).slice(0, 10) + "T00:00:00").getTime()) / MONTH;
  return AGES.find((age) => months >= age.months)?.key || "";
};

/**
 * Paid and unpaid: a part-paid invoice is unpaid, for what is still owed.
 * What was paid is every payment actually received, part payments on unpaid
 * invoices included - as the Clients list's Invoices column says it.
 */
const invoiceTotals = (rows) => {
  const unpaid = rows.filter((row) => Number(row.unpaid) > 0);
  const paid = rows.filter((row) => !(Number(row.unpaid) > 0));
  return {
    paid,
    unpaid,
    paidAmount: rows.reduce((sum, row) => sum + Number(row.amount || 0) - Number(row.unpaid || 0), 0),
    unpaidAmount: unpaid.reduce((sum, row) => sum + Number(row.unpaid || 0), 0),
  };
};

const invoiceColumns = (unpaid) => [
  { key: "invoiceNo", header: "Invoice No.", sort: "text", align: "start", render: (value) => <span className="numeric-value font-semibold text-primary">{value}</span> },
  {
    key: "fileNo",
    header: "Case Details",
    sort: false,
    exportValue: (row) => ["File No.: " + (row.fileNo || "-"), "Opponent: " + (row.opponent || "-"), "Stage: " + (row.stage || "-"), "Reason: " + (row.reason || "-")].join("; "),
    render: (value, row) => (
      <dl className="space-y-0.5 text-xs">
        {[
          [Folder, "File No.:", row.fileNo],
          [User, "Opponent:", row.opponent],
          [Scale, "Stage:", row.stage],
          [FileText, "Reason:", row.reason],
        ].map(([mark, label, text]) => (
          <div key={label} className="flex items-center gap-1.5 whitespace-nowrap">
            <Mark icon={mark} className="size-3.5 shrink-0 text-primary/60" aria-hidden="true" />
            <dt className="text-primary/70">{label}</dt>
            <dd className="font-semibold text-primary">{text || "—"}</dd>
          </div>
        ))}
      </dl>
    ),
  },
  { key: "description", header: "Description", sort: "text" },
  { key: "invoiceDate", header: "Invoice Date", sort: "date", exportValue: (row) => longDate(row.invoiceDate), render: (value) => longDate(value) },
  { key: "dueDate", header: "Due Date", sort: "date", exportValue: (row) => longDate(row.dueDate), render: (value) => longDate(value) },
  { key: "amount", header: "Amount", sort: "money", align: "end", exportValue: (row) => money(row.amount), render: (value) => <span className="numeric-value">{money(value)}</span> },
  {
    key: "unpaid",
    header: unpaid ? "Unpaid" : "Paid",
    sort: "money",
    align: "end",
    exportValue: (row) => money(unpaid ? row.unpaid : row.amount),
    render: (value, row) => (
      <span className={cn("numeric-value font-bold", unpaid ? "text-red-700" : "text-emerald-700")}>{money(unpaid ? value : row.amount)}</span>
    ),
  },
];

export function InvoicesWindow({ client, onClose, initialTab = "unpaid" }) {
  const invoices = useClientRecords(clientsApi.invoices, client.id);
  const [tab, setTab] = useState(initialTab === "paid" ? "paid" : "unpaid");
  const [filters, setFilters] = useSavedFilters("client-b", {});
  const totals = invoiceTotals(invoices.rows);
  const rows = (tab === "unpaid" ? totals.unpaid : totals.paid).map((row) => ({ ...row, age: ageOf(row) }));
  // Only the ageing bands that hold an invoice, on either tab.
  const ages = AGES.filter((age) => rows.some((row) => row.age === age.key));
  const columns = invoiceColumns(tab === "unpaid");
  const heading = "Client Invoices – " + client.name;
  const fields = [
    { key: "stage", label: "Stage", icon: Layers, type: "checkbox", options: STAGES.map((value) => ({ value, label: value })) },
    { key: "age", label: "Ageing", icon: Clock, type: "checkbox", options: AGES.map((age) => ({ value: age.key, label: age.label })) },
  ];
  const switchTab = (next) => {
    setTab(next);
    setFilters({});
  };
  return (
    <ClientWindow open onClose={onClose} wide icon={FileText} title={heading} subtitle={"Client Code: " + client.clientNo}>
      <WindowTabs
        tabs={[
          { key: "paid", icon: CircleCheck, iconTone: "text-emerald-700", idle: "bg-emerald-50 text-emerald-800", label: "Paid Invoices (" + totals.paid.length + ")", extra: money(totals.paidAmount) },
          { key: "unpaid", icon: Clock, iconTone: "text-red-700", label: "Unpaid Invoices (" + totals.unpaid.length + ")", extra: money(totals.unpaidAmount) },
        ]}
        value={tab}
        onChange={switchTab}
      />
      {ages.length > 0 && (
        <StatCards count={ages.length}>
          {ages.map((age) => {
            const inBand = rows.filter((row) => row.age === age.key);
            const on = (filters.age || []).length === 1 && filters.age[0] === age.key;
            return (
              <StatCard
                key={age.key}
                icon={CalendarDays}
                tone={age.tone}
                label={age.label}
                value={inBand.length}
                note={{ text: money(inBand.reduce((sum, row) => sum + Number((tab === "unpaid" ? row.unpaid : row.amount) || 0), 0)) }}
                onClick={() => setFilters(on ? {} : { age: [age.key] })}
                active={on}
              />
            );
          })}
        </StatCards>
      )}
      <WindowTable
        key={tab}
        columns={columns}
        rows={rows}
        fields={fields}
        filters={filters}
        onFilters={setFilters}
        showColumns
        itemLabel={tab === "unpaid" ? "unpaid invoices" : "paid invoices"}
        fileName={"client-" + tab + "-invoices.csv"}
        searchPlaceholder="Search by Invoice No., Description, File No., or Opponent..."
        isLoading={invoices.status === "loading"}
        loadError={invoices.status === "failed" ? "The invoices could not be loaded." : null}
        onRetry={invoices.retry}
      />
      <WindowFooter onPrint={() => printTable(heading + " (" + client.clientNo + ") – " + (tab === "unpaid" ? "Unpaid" : "Paid"), columns, rows)} onClose={onClose} />
    </ClientWindow>
  );
}
