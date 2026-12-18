import { useEffect, useState } from "react";
import { CheckCircle2, Download, Eye, FolderOpen, Tag, Wallet } from "lucide-react";
import FilterPanel from "@/components/shared/FilterPanel";
import { filterChips, withoutChip } from "@/lib/filterChips";
import DataTable from "@/components/shared/DataTable";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { suppliersApi } from "@/lib/api/modules/suppliers";
import { downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { expiryState } from "@/lib/expiry";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { documentState, paperLook } from "./partnerData";
import { DocumentVersions, ReplaceDocument } from "@/components/shared/DocumentVersions";
import { currentPapers, withReplacement } from "@/lib/documentVersions";
import { canEditFirmSettings } from "@/lib/permissions";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { useSuppliers } from "@/lib/suppliers/context";
import { useSavedFilters } from "@/lib/preferences";

/**
 * The windows a partner's row opens over the Business Partners list, as the
 * Clients list's do: View Financial Transactions (the invoice claims that
 * name the partner, paid and still to be paid) and View Documents (the
 * papers on its file). Each is the system's window and the system's table.
 */

const longDate = (iso) =>
  iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const PILL = {
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Approved: "bg-blue-50 text-blue-700 border-blue-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  Returned: "bg-amber-50 text-amber-700 border-amber-200",
  "Expiring Soon": "bg-orange-50 text-orange-700 border-orange-200",
  Expired: "bg-red-50 text-red-700 border-red-200",
  Missing: "bg-red-50 text-red-700 border-red-200",
  Rejected: "bg-red-50 text-red-700 border-red-200",
};

// What a transaction and a document can stand at, for the Status filter.
const TRANSACTION_STATUSES = ["Pending", "Returned", "Approved", "Paid", "Rejected", "Cancelled"];
const DOCUMENT_STATUSES = ["Active", "Expiring Soon", "Expired", "Missing"];

function Pill({ value }) {
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", PILL[value] || "border-slate-200 bg-slate-100 text-primary/70")}>
      {value}
    </span>
  );
}

function PartnerWindow({ onClose, icon, title, partner, children }) {
  const Icon = icon;
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[94vh] w-[min(1120px,96vw)] max-w-none overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-[15px]">
            {partner.name} <span className="px-1.5">|</span> {partner.supplierId}
          </DialogDescription>
        </DialogHeader>
        {children}
        <div className="flex border-t border-container-border pt-4">
          <Button type="button" variant="cancel" className="ms-auto" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A choice filter for each of `keys`: [key, label, icon, values]. It offers
 * the values given, or else those the rows hold; a row is kept when its value
 * is one of those ticked.
 */
const fieldsFor = (rows, keys) =>
  keys
    .map(([key, label, icon, values]) => ({
      key,
      label,
      icon,
      type: "checkbox",
      options: (values || [...new Set(rows.map((row) => row[key]).filter(Boolean))]).map((value) => ({ value, label: value })),
    }))
    .filter((field) => field.options.length > 0);

function WindowTable({ columns, rows, filterKeys = [], itemLabel, fileName, searchPlaceholder, isLoading, loadError, onRetry }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filters, setFilters] = useSavedFilters("partner", {});
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const fields = fieldsFor(rows, filterKeys);
  const shown = rows.filter((row) =>
    fields.every((field) => !filters[field.key]?.length || filters[field.key].includes(row[field.key]))
  );
  return (
    <DataTable
      columns={columns}
      data={shown}
      appliedFilters={filterChips(fields, filters)}
      onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
      onClearFilters={() => narrow({})}
      filters={<FilterPanel fields={fields} value={filters} onChange={narrow} />}
      itemLabel={itemLabel}
      tableId={fileName}
      exportFileName={fileName}
      keepOrder
      freezeHeader={false}
      enableColumnSearch={false}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={onRetry}
      searchPlaceholder={searchPlaceholder}
      currentPage={currentPage}
      pageSize={pageSize}
      onPageChange={setCurrentPage}
      onPageSizeChange={setPageSize}
    />
  );
}

/* ------------------------------------------------ Financial Transactions */

export function TransactionsWindow({ partner, onClose }) {
  const [state, setState] = useState({ status: "loading", rows: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    suppliersApi
      .transactions(partner.id)
      .then((rows) => live && setState({ status: "ready", rows: rows || [] }))
      .catch(() => live && setState({ status: "failed", rows: [] }));
    return () => {
      live = false;
    };
  }, [partner.id, attempt]);

  const columns = [
    { key: "requestNo", header: "Request No.", sort: "text", render: (value) => <span className="numeric-value font-semibold text-primary">{value}</span> },
    { key: "type", header: "Request Type", sort: "text" },
    { key: "employee", header: "Requested By", sort: "text", render: (value) => value || "–" },
    { key: "invoiceNo", header: "Invoice No.", sort: "text", render: (value) => value || "–" },
    { key: "date", header: "Date", sort: "date", exportValue: (row) => longDate(row.date), render: (value) => longDate(value) || "–" },
    { key: "amount", header: "Amount", sort: "number", exportValue: (row) => money(row.amount), render: (value) => <span className="numeric-value font-semibold">{money(value)}</span> },
    { key: "status", header: "Status", sort: "status", render: (value) => <Pill value={value} /> },
  ];

  return (
    <PartnerWindow onClose={onClose} icon={Wallet} title="Financial Transactions" partner={partner}>
      <WindowTable
        columns={columns}
        rows={state.rows}
        filterKeys={[["status", "Status", CheckCircle2, TRANSACTION_STATUSES], ["type", "Request Type", Tag]]}
        itemLabel="transactions"
        fileName="business-partner-transactions.csv"
        searchPlaceholder="Search transactions by request no., type or invoice no..."
        isLoading={state.status === "loading"}
        loadError={state.status === "failed" ? "The transactions could not be loaded." : null}
        onRetry={() => {
          setState({ status: "loading", rows: [] });
          setAttempt((n) => n + 1);
        }}
      />
    </PartnerWindow>
  );
}

/* ------------------------------------------------------------ Documents */

const EXPIRY_WORD = { expired: "Expired", soon: "Expiring Soon", valid: "Active", none: "Active" };

export function DocumentsWindow({ partner: given, onClose }) {
  const { refreshSuppliers } = useSuppliers();
  // Held here, so a replace shows at once (Part II 9).
  const [papers, setPapers] = useState(given.documents || []);
  const partner = { ...given, documents: papers };
  const replace = canEditFirmSettings(CURRENT_USER.role)
    ? async (paper, file) => {
        const saved = await suppliersApi.uploadDocument(partner.id, { type: paper.type, file, replaces: paper.id });
        setPapers((prev) => withReplacement(prev, paper, saved));
        refreshSuppliers?.();
      }
    : null;
  const missing = documentState(partner).missing.map((type) => ({ id: "missing-" + type, type, status: "Missing" }));
  // Only the current copies; the ones they replaced are under Versions.
  const rows = [
    ...currentPapers(papers).map((doc) => ({ ...doc, status: EXPIRY_WORD[expiryState(doc.expiry)] })),
    ...missing,
  ];

  const columns = [
    {
      key: "type",
      header: "Document",
      sort: "text",
      exportValue: (row) => paperLook(row.type).label,
      render: (value) => {
        const look = paperLook(value);
        const Icon = look.icon;
        return (
          <span className="flex items-center gap-2.5 font-semibold text-primary">
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", look.tint)}>
              <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            {look.label}
          </span>
        );
      },
    },
    { key: "fileName", header: "File Name", sort: "text", render: (value) => value || "–" },
    { key: "uploadedAt", header: "Upload Date", sort: "date", exportValue: (row) => longDate(row.uploadedAt), render: (value) => longDate(value) || "–" },
    { key: "expiry", header: "Expiry Date", sort: "date", exportValue: (row) => longDate(row.expiry), render: (value) => longDate(value) || "–" },
    { key: "status", header: "Status", sort: "status", render: (value) => <Pill value={value} /> },
    {
      key: "actions",
      header: "Actions",
      sort: false,
      exportValue: () => "",
      render: (value, row) =>
        row.downloadPath ? (
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" className="size-8" title="View" onClick={() => viewDocument(row)}>
              <Eye className="size-4" aria-hidden="true" />
              <span className="sr-only">View {row.fileName}</span>
            </Button>
            <Button type="button" variant="outline" size="icon" className="size-8" title="Download" onClick={() => downloadDocument(row)}>
              <Download className="size-4" aria-hidden="true" />
              <span className="sr-only">Download {row.fileName}</span>
            </Button>
            <ReplaceDocument paper={row} label={paperLook(row.type).label} onReplace={replace} />
            <DocumentVersions paper={row} papers={papers} label={paperLook(row.type).label} />
          </div>
        ) : (
          <span className="text-muted-foreground">–</span>
        ),
    },
  ];

  return (
    <PartnerWindow onClose={onClose} icon={FolderOpen} title="Documents" partner={partner}>
      <WindowTable
        columns={columns}
        rows={rows}
        filterKeys={[["status", "Status", CheckCircle2, DOCUMENT_STATUSES]]}
        itemLabel="documents"
        fileName="business-partner-documents.csv"
        searchPlaceholder="Search documents..."
      />
    </PartnerWindow>
  );
}
