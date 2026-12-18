import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Box,
  CircleCheck,
  Coins,
  FileText,
  FileWarning,
  Folder,
  Globe,
  Handshake,
  Landmark,
  Mail,
  Phone,
  Sprout,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import PageHeader from "@/components/shared/PageHeader";
import ViewLink from "@/components/shared/ViewLink";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { amountValue } from "@/lib/money";
import { useSuppliers } from "@/lib/suppliers/context";
import useDataset from "@/lib/api/useDataset";
import { cn } from "@/lib/utils";
import AddPartnerDialog from "./AddPartnerDialog";
import { DocumentsWindow, TransactionsWindow } from "./PartnerWindows";
import { CSR, GOVERNMENT, PARTNER_TYPES, SERVICE_PROVIDER, SUPPLIER, documentState, logoOf, partnerType } from "./partnerData";
import { usePaperPhoto } from "@/pages/employees/EmployeePhoto";
import { useSavedFilters } from "@/lib/preferences";

/**
 * Business Partners - the client's Business Partners sheet: five cards over
 * the list (Active Business Partners, Suppliers, Service Providers, CSR Partners, Government
 * Entities, Inactive Partners), each filtering the list and each of its
 * tiles by its part, and the list. A row's View Financial Transactions and
 * View Documents open their windows over the list (PartnerWindows.jsx);
 * Add Business Partner opens over it too (/business-partners/create).
 */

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
    label: "Partner Type",
    icon: Users,
    type: "checkbox",
    options: PARTNER_TYPES.map((type) => ({ value: type.value, label: type.label })),
  },
  {
    key: "documents",
    label: "Documents",
    icon: FileText,
    type: "checkbox",
    options: [
      { value: "expired", label: "Expired" },
      { value: "expiring", label: "Expiring Soon" },
      { value: "missing", label: "Missing" },
      { value: "complete", label: "Complete" },
    ],
  },
];

const hasDocs = (partner, problem) => {
  const state = documentState(partner);
  if (problem === "expired") return state.expired > 0;
  if (problem === "expiring") return state.expiring > 0;
  if (problem === "missing") return state.missing.length > 0;
  return state.status === "complete";
};

const knownTypes = (types) => (types || []).filter((type) => PARTNER_TYPES.some((one) => one.value === type));

const matches = (partner, filters) =>
  (!filters.status || filters.status === "all" || partner.status === filters.status) &&
  // A type no longer offered (a filter kept from before "Vendor" was split) narrows nothing.
  (!knownTypes(filters.type).length || knownTypes(filters.type).includes(partner.partnerType)) &&
  (!filters.documents?.length || filters.documents.some((problem) => hasDocs(partner, problem)));

/**
 * The partner's mark (Part II 8.1, 8.2): their uploaded logo or photo where
 * one is on file, shown whole in the standard circle, and otherwise the icon
 * of their category in a circle tinted by it.
 */
function PartnerMark({ partner }) {
  const type = partnerType(partner.partnerType);
  const logo = usePaperPhoto(logoOf(partner));
  if (logo) {
    return (
      <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-container-border bg-white p-[7px]">
        <img src={logo} alt="" className="size-full object-contain" />
      </span>
    );
  }
  const Icon = type.icon;
  return (
    <span aria-hidden="true" className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", type.avatarClass)}>
      {Icon && <Icon className="size-5" strokeWidth={1.75} />}
    </span>
  );
}

/** "-" and empty both mean none. */
const shown = (value) => (value && value !== "-" ? value : "");

/** A label and its value, in the Account & Banking Details cell. */
function Fact({ label, value }) {
  return (
    <div className="flex gap-2 whitespace-nowrap">
      <dt className="w-11 shrink-0 font-bold text-primary">{label}</dt>
      <dd className="numeric-value text-primary/85">{shown(value) || "—"}</dd>
    </div>
  );
}

export default function SuppliersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const adding = location.pathname === "/business-partners/create";
  const { suppliers } = useSuppliers();
  // The directory is loaded at sign-in: skeleton rows until it lands, and
  // "Unable to load" with Retry if it could not be read.
  const dataset = useDataset(["suppliers"]);
  const [filters, setFilters] = useSavedFilters("partners", { status: "Active" }, {
    // What a dashboard link may narrow the list by (Part III 10.2).
    keys: ["status"],
    lists: ["type", "documents"],
  });
  const [listing, setListing] = useState(null); // { partner, kind: "transactions" | "documents" }
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  const rows = suppliers.filter((partner) => matches(partner, filters));

  /* ---------------------------------------------------------- the cards */
  const active = suppliers.filter((partner) => partner.status === "Active");
  const inactive = suppliers.filter((partner) => partner.status === "Inactive");
  const ofType = (type) => active.filter((partner) => partner.partnerType === type);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isOnly = (next) => same(filters, next);
  // A card or tile narrows to itself; pressed again it lets go.
  const toggle = (next) => narrow(isOnly(next) ? { status: "Active" } : next);
  const typeCard = (type) => ({ status: "Active", type: [type] });
  const docTile = (type, problem, label, tone) => {
    const next = { status: "Active", type: [type], documents: [problem] };
    return {
      label,
      tone,
      value: ofType(type).filter((partner) => hasDocs(partner, problem)).length,
      onClick: () => toggle(next),
      active: isOnly(next),
    };
  };

  // Across every active partner, whatever its type (the Active card's strip).
  const allTile = (problem, label, tone) => {
    const next = { status: "Active", documents: [problem] };
    return {
      label,
      tone,
      value: active.filter((partner) => hasDocs(partner, problem)).length,
      onClick: () => toggle(next),
      active: isOnly(next),
    };
  };

  // Every card carries its strip, so the row reads as one (SADEED card standard).
  const cards = [
    {
      key: "active",
      icon: UserCheck,
      tone: "green",
      label: "Active Business Partners",
      value: active.length,
      onClick: () => narrow({ status: "Active" }),
      active: isOnly({ status: "Active" }),
      tiles: [allTile("expired", "Expired", "red"), allTile("expiring", "Expiring Soon", "orange")],
    },
    {
      key: "suppliers",
      icon: Box,
      tone: "blue",
      label: "Suppliers",
      value: ofType(SUPPLIER).length,
      onClick: () => toggle(typeCard(SUPPLIER)),
      active: isOnly(typeCard(SUPPLIER)),
      tiles: [docTile(SUPPLIER, "expired", "Expired", "red"), docTile(SUPPLIER, "expiring", "Expiring Soon", "orange")],
    },
    {
      key: "service-providers",
      icon: Handshake,
      tone: "purple",
      label: "Service Providers",
      value: ofType(SERVICE_PROVIDER).length,
      onClick: () => toggle(typeCard(SERVICE_PROVIDER)),
      active: isOnly(typeCard(SERVICE_PROVIDER)),
      tiles: [docTile(SERVICE_PROVIDER, "expired", "Expired", "red"), docTile(SERVICE_PROVIDER, "expiring", "Expiring Soon", "orange")],
    },
    {
      key: "csr",
      icon: Sprout,
      tone: "green",
      label: "CSR Partners",
      value: ofType(CSR).length,
      onClick: () => toggle(typeCard(CSR)),
      active: isOnly(typeCard(CSR)),
      tiles: [docTile(CSR, "expired", "Expired", "red"), docTile(CSR, "expiring", "Expiring Soon", "orange")],
    },
    {
      key: "government",
      icon: Landmark,
      tone: "orange",
      label: "Government Entities",
      value: ofType(GOVERNMENT).length,
      onClick: () => toggle(typeCard(GOVERNMENT)),
      active: isOnly(typeCard(GOVERNMENT)),
      tiles: [docTile(GOVERNMENT, "expired", "Expired", "red")],
    },
    {
      key: "inactive",
      icon: UserX,
      tone: "slate",
      label: "Inactive Partners",
      value: inactive.length,
      onClick: () => toggle({ status: "Inactive" }),
      active: isOnly({ status: "Inactive" }),
      note: { text: inactive.length + " of " + suppliers.length + " partners", icon: "dot" },
    },
  ];

  /* ---------------------------------------------------------- the table */
  const columns = [
    {
      key: "name",
      header: "Business Partner",
      width: "22%",
      sort: "text",
      hideable: false,
      skeleton: "lines",
      exportValue: (row) =>
        row.name + " | " + row.supplierId + (shown(row.commercialRegistration) ? " | CR: " + row.commercialRegistration : "") +
        " | " + partnerType(row.partnerType).pill + (row.category ? " | " + row.category : ""),
      render: (value, row) => {
        const type = partnerType(row.partnerType);
        return (
          <div className="flex items-center gap-3">
            <PartnerMark partner={row} />
            <div className="min-w-0 space-y-0.5">
              <button
                type="button"
                onClick={() => navigate("/business-partners/" + row.id)}
                className="block text-start font-bold text-primary hover:text-record-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {value}
              </button>
              <p className="numeric-value whitespace-nowrap text-xs text-primary/85">
                {row.supplierId}
                {shown(row.commercialRegistration) && (
                  <>
                    <span className="px-2 text-primary/40">|</span>CR: {row.commercialRegistration}
                  </>
                )}
              </p>
              <span className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold", type.pillClass)}>
                {type.pill}
              </span>
              {row.category && <p className="text-xs text-primary/85">{row.category}</p>}
            </div>
          </div>
        );
      },
    },
    {
      key: "paymentsTotal",
      header: "Payments & Pending Requests",
      width: "20%",
      sort: false,
      skeleton: "lines",
      exportValue: (row) =>
        "Payments: OMR " + amountValue(row.paymentsTotal) + " | Pending Requests: " + row.pendingCount + " | OMR " + amountValue(row.pendingAmount),
      render: (_, row) => (
        <div className="space-y-1 text-sm text-primary">
          <p className="flex items-center gap-2 whitespace-nowrap">
            <Coins className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Payments:
            <span className="numeric-value font-bold">OMR {amountValue(row.paymentsTotal)}</span>
          </p>
          <p className="flex items-center gap-2 whitespace-nowrap">
            <FileText className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Pending Requests:
            <span className="numeric-value font-bold">{row.pendingCount}</span>
            <span className="text-primary/40">|</span>
            <span className="numeric-value font-bold">OMR {amountValue(row.pendingAmount)}</span>
          </p>
          <ViewLink onClick={() => setListing({ partner: row, kind: "transactions" })} className="whitespace-nowrap">
            <Coins className="size-3.5 shrink-0" aria-hidden="true" />
            View Financial Transactions
          </ViewLink>
        </div>
      ),
    },
    {
      key: "bank",
      header: "Account & Banking Details",
      width: "22%",
      sort: false,
      skeleton: "lines",
      exportValue: (row) =>
        ["Bank: " + (row.bank || "-"), "IBAN: " + (row.iban || "-"), "A/C: " + (row.accountNumber || "-"), "TRN: " + (shown(row.vatNumber) || "-")].join(" | "),
      render: (_, row) => (
        <div className="flex items-center gap-3 text-xs">
          <Landmark className="size-6 shrink-0 text-primary" strokeWidth={1.5} aria-hidden="true" />
          <dl className="space-y-0.5">
            <Fact label="Bank:" value={row.bank} />
            <Fact label="IBAN:" value={row.iban} />
            <Fact label="A/C:" value={row.accountNumber} />
            <Fact label="TRN:" value={row.vatNumber} />
          </dl>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Contact Details",
      width: "18%",
      sort: false,
      skeleton: "lines",
      exportValue: (row) => [row.phone, row.email, row.communicationLanguage && "Language: " + row.communicationLanguage].filter(Boolean).join(" | "),
      render: (_, row) => (
        <div className="space-y-1 text-sm text-primary">
          {row.phone && (
            <p className="numeric-value flex items-center gap-2 whitespace-nowrap">
              <Phone className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {row.phone}
            </p>
          )}
          {row.email && (
            <p className="flex items-center gap-2 break-all">
              <Mail className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {row.email}
            </p>
          )}
          {row.communicationLanguage && (
            <p className="flex items-center gap-2 whitespace-nowrap">
              <Globe className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Language: {row.communicationLanguage}
            </p>
          )}
          {!row.phone && !row.email && !row.communicationLanguage && <p className="text-primary/60">—</p>}
        </div>
      ),
    },
    {
      key: "documents",
      header: "Documents",
      width: "14%",
      sort: false,
      skeleton: "lines",
      exportValue: (row) => {
        const state = documentState(row);
        return state.status === "expired"
          ? state.expired + " Expired"
          : state.status === "expiring"
            ? state.expiring + " Expiring Soon"
            : state.status === "missing"
              ? state.missing.length + " Missing"
              : "Complete";
      },
      render: (_, row) => {
        const state = documentState(row);
        return (
          <div className="space-y-1 text-sm">
            {state.status === "expired" && (
              <p className="flex items-center gap-2 whitespace-nowrap text-red-600">
                <FileWarning className="size-4 shrink-0" aria-hidden="true" />
                {state.expired} Expired
              </p>
            )}
            {state.status === "expiring" && (
              <p className="flex items-center gap-2 whitespace-nowrap text-orange-600">
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                {state.expiring} Expiring Soon
              </p>
            )}
            {state.status === "missing" && (
              <p className="flex items-center gap-2 whitespace-nowrap text-red-600">
                <FileWarning className="size-4 shrink-0" aria-hidden="true" />
                {state.missing.length} Missing
              </p>
            )}
            {state.status === "complete" && (
              <p className="flex items-center gap-2 whitespace-nowrap text-emerald-700">
                <CircleCheck className="size-4 shrink-0 fill-emerald-600 text-white" aria-hidden="true" />
                Complete
              </p>
            )}
            <ViewLink onClick={() => setListing({ partner: row, kind: "documents" })} className="whitespace-nowrap">
              <Folder className="size-3.5 shrink-0" aria-hidden="true" />
              View Documents
            </ViewLink>
          </div>
        );
      },
    },
  ];

  const Window = listing?.kind === "transactions" ? TransactionsWindow : listing ? DocumentsWindow : null;
  // The window reads the partner as the list has it now (papers just filed).
  const listed = listing && (suppliers.find((partner) => partner.id === listing.partner.id) || listing.partner);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Handshake}
        title="Business Partners"
        note="Manage your business partners"
        onAdd={() => navigate("/business-partners/create")}
        addLabel="Add Business Partner"
        addVariant="default"
      />

      <div className="space-y-4">
          <StatCards count={cards.length}>
            {cards.map(({ key, ...card }) => (
              <StatCard key={key} {...card} compact status={dataset.status} />
            ))}
          </StatCards>
          <DataTable
            columns={columns}
            data={rows}
            itemLabel="business partners"
            dataset={dataset}
            keepOrder
            appliedFilters={filterChips(FIELDS, filters)}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
            searchPlaceholder="Search by name, CR, or account number..."
            enableColumnSearch={false}
            exportFileName="business-partners.csv"
            filters={<FilterPanel fields={FIELDS} value={filters} onChange={narrow} />}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
      </div>

      <AddPartnerDialog open={adding} onClose={() => navigate("/business-partners")} />

      {Window && <Window key={listed.id + listing.kind} partner={listed} onClose={() => setListing(null)} />}
    </div>
  );
}
