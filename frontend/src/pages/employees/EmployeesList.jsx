import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { useLeaves } from "@/lib/leaves/context";
import { onLeaveToday, annualLeaveLeft } from "./leaveData";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import FilterPanel from "@/components/shared/FilterPanel";
import { filterChips, withoutChip } from "@/lib/filterChips";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import {
  Users,
  UserCheck,
  UserX,
  FileText,
  Eye,
  AlertCircle,
  AlertTriangle,
  Briefcase,
  MapPin,
  Building2,
  Globe,
  CalendarDays,
  UserRoundCog,
  Scale,
  KeyRound,
  Network,
  Coins,
  CheckCircle2,
  Clock3,
  BarChart3,
  Gavel,
  ClipboardList,
  UserPlus,
} from "lucide-react";
import { SalaryView, LeaveView, DocumentsView, RequestsView } from "./EmployeeQuickViews";
import { mayView } from "./viewAccess";
import ViewLink from "@/components/shared/ViewLink";
import { amountValue } from "@/lib/money";
import EmployeeForm from "./EmployeeForm";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { managementApi } from "@/lib/api/modules/management";
import { initialViolations } from "./violationData";
import { initialAdvances } from "./advanceSalaryData";
import { initialBonuses } from "./bonusData";
import { loanRecords } from "./loanData";
import { assistanceRecords } from "./assistanceData";
import { initialEntitlements } from "./entitlementData";
import { initialGeneralRequests } from "./generalRequestData";
import { cn } from "@/lib/utils";
import { IdStatusDot, isEndedStatus } from "@/components/shared/panels";
import {
  employeeRecords,
  netSalary,
  documentsFor,
  documentStatus,
  employeeDocuments,
  documentStanding,
} from "./employeeData";
import EmployeeAvatar from "./EmployeePhoto";
import { can } from "@/lib/access";
import useDataset from "@/lib/api/useDataset";
import { branchByName, useSavedFilters } from "@/lib/preferences";
import { useFirm } from "@/lib/firm/context";
import WorkflowModal from "@/components/shared/WorkflowModal";

/** A fact with its heading beside it, where the pair fits on one line. */
/**
 * A label and its value, side by side on one line.
 *
 * Laid out rather than run together as text: a value set with a space after
 * the label can be pushed onto a line of its own when the column narrows, and
 * a date sitting under "Date of Joining:" reads as two facts rather than one.
 * The value keeps to one line for the same reason.
 */
function Inline({ label, children, strong }) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-baseline gap-x-1 leading-tight",
        strong && "text-primary"
      )}
    >
      <span className="font-semibold">{label}</span>
      <span className={cn("whitespace-nowrap", strong && "font-semibold")}>
        {children || "-"}
      </span>
    </p>
  );
}


/** A label and its value on one line, for the stacked cells. */
const Fact = ({ label, children }) => (
  <p className="text-xs text-primary/75">
    <span className="font-semibold">{label}:</span> {children}
  </p>
);

/**
 * How each standing is marked.
 *
 * Two, because there are two: away on approved leave is said by the Leave
 * column beside this one, out of the leave book, and no longer a standing a
 * record carries about itself.
 */
const STATUS_TONE = {
  Active: "bg-status-active",
  Inactive: "bg-status-inactive",
};


/**
 * The one document worth showing in a row, and how many others are waiting.
 *
 * Expired before expiring soon, because a paper that has run out stops work
 * while one about to run out only threatens to. Papers in order are not
 * mentioned at all: a column that lists every document is a column nobody
 * reads, and the point of this one is to be scanned.
 */
const RANK = { Expired: 0, "Expiring Soon": 1 };

function criticalDocument(employeeId) {
  const flagged = documentsFor(employeeId)
    .map((doc) => ({ ...doc, status: documentStatus(doc) }))
    .filter((doc) => doc.status in RANK)
    .sort((a, b) => RANK[a.status] - RANK[b.status]);

  if (!flagged.length) return null;
  return { document: flagged[0], more: flagged.length - 1 };
}

/** Rows with a paper that has run out are read first, before anything else. */
const byUrgency = (a, b) => {
  const rank = (row) => {
    const alert = criticalDocument(row.id);
    return alert ? RANK[alert.document.status] : 2;
  };
  return rank(a) - rank(b);
};

const employees = employeeRecords;

/** Every value a column actually holds, in the order they were first met. */
const valuesOf = (key) =>
  employees.map((row) => row[key]).filter((v, i, all) => v && all.indexOf(v) === i);

/** "All", then whatever the records hold, as the panel wants its options. */
const optionsOf = (key) => [
  { value: "all", label: "All" },
  ...valuesOf(key).map((one) => ({ value: one, label: one })),
];

/**
 * The questions this list can be narrowed by.
 *
 * Branch and Department read their choices from the records themselves, so a
 * new one appears here without an edit. The last group is the General
 * Manager's alone: it is left out of the array entirely rather than merely
 * greyed, because a filter nobody may use is still a filter that says what
 * the system holds.
 */
const filterFields = (canSeeDocuments) =>
  [
    {
      key: "status",
      label: "Employment Status",
      icon: Briefcase,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "Active", label: "Active" },
        { value: "Inactive", label: "Inactive" },
      ],
    },
    { key: "branch", label: "Branch", icon: MapPin, type: "radio", options: optionsOf("branch") },
    {
      key: "department",
      label: "Department",
      icon: Building2,
      type: "radio",
      options: optionsOf("department"),
    },
    {
      key: "gender",
      label: "Gender",
      icon: Users,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "Male", label: "Male" },
        { value: "Female", label: "Female" },
      ],
    },
    {
      key: "nationality",
      label: "Nationality",
      icon: Globe,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "Omani", label: "Omani" },
        { value: "Non-Omani", label: "Non-Omani" },
      ],
    },
    {
      key: "leave",
      label: "Leave Status",
      icon: CalendarDays,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "on", label: "On Leave" },
        { value: "off", label: "Not on Leave" },
      ],
    },
    // Who took approved leave in a date range: the Firm Dashboard's Leave
    // Days Taken opens here with its period (Part III 10.2).
    {
      key: "leaveDates",
      label: "Leave Taken Between",
      icon: CalendarDays,
      type: "dates",
      wide: true,
    },
    canSeeDocuments && {
      key: "documentStatus",
      label: "Document Status",
      note: "General manager only",
      icon: UserRoundCog,
      type: "checkbox",
      // Either, both, or neither: neither is no document filter at all.
      options: [
        { value: "Missing", label: "Missing" },
        { value: "Expired", label: "Expired" },
        { value: "Expiring Soon", label: "Expiring Soon" },
      ],
    },
    {
      key: "practiceLevel",
      label: "Legal Practice Level",
      icon: Scale,
      type: "radio",
      // Only lawyers are admitted to a court, so choosing a level narrows the
      // list to lawyers by the same stroke.
      // Named as the Lawyers card names them; "All lawyers" is the card itself.
      options: [
        { value: "all", label: "All" },
        { value: "any", label: "All lawyers" },
        { value: "Primary", label: "Trial" },
        { value: "Appeal", label: "Appellate" },
        { value: "Supreme", label: "Supreme" },
        { value: "Trainee", label: "Initial" },
      ],
    },
    {
      key: "leftAs",
      label: "Reason for Leaving",
      icon: UserX,
      type: "radio",
      options: [
        { value: "all", label: "All" },
        { value: "Termination", label: "Termination" },
        { value: "Resignation", label: "Resignation" },
        { value: "End of Service", label: "End of Service" },
      ],
    },
    {
      key: "access",
      label: "Access Level",
      icon: KeyRound,
      placeholder: "Under construction",
    },
  ].filter(Boolean);

/** A record kept only if it answers to every filter in force. */
const matches = (row, filters, leaves) =>
  Object.entries(filters).every(([key, value]) => {
    if (!value || value === "all" || (Array.isArray(value) && !value.length)) return true;

    switch (key) {
      // Inactive covers everyone no longer working, however they left.
      case "status":
        return value === "Inactive" ? isEndedStatus(row.status) : row.status === value;
      case "nationality":
        return value === "Omani"
          ? row.nationality === "Omani"
          : row.nationality !== "Omani";
      // Approved leave covering today, which the record carries as a standing.
      case "leave":
        return onLeaveToday(leaves, row.name) === (value === "on");
      // Approved leave overlapping the range, either end of it open.
      case "leaveDates":
        if (!value.from && !value.to) return true;
        return leaves.some(
          (leave) =>
            leave.employee === row.name &&
            leave.status === "Approved" &&
            (!value.to || leave.from <= value.to) &&
            (!value.from || leave.to >= value.from)
        );
      // Either mark, or both; a paper only has to be in one of them.
      case "documentStatus":
        return (
          (value.includes("Missing") && documentStanding(row).missing.length > 0) ||
          documentsFor(row.id).some((doc) => value.includes(documentStatus(doc)))
        );
      case "practiceLevel":
        return value === "any" ? isLawyerRow(row) : levelOf(row) === value;
      // Somebody no longer here, by how they left.
      case "leftAs":
        return isEndedStatus(row.status) && leftAs(row) === value;
      default:
        return row[key] === value;
    }
  });


/**
 * The court a lawyer is admitted to, read off whichever way the record says
 * it - the old practice levels or the newer grades.
 */
const levelOf = (row) => {
  const said = String(row.practiceLevel || row.grade || "");
  if (/trainee/i.test(said)) return "Trainee";
  if (/primary/i.test(said)) return "Primary";
  if (/appeal/i.test(said)) return "Appeal";
  if (/supreme/i.test(said)) return "Supreme";
  return "";
};

/** A lawyer: admitted to a court, or holding the role. */
const isLawyerRow = (row) => Boolean(levelOf(row)) || row.role === "Lawyer";

/** How somebody no longer here left, where the record says. */
const leftAs = (row) => {
  const why = [row.managementReason, row.reasonForLeaving].join(" ");
  if (/termination|dismiss/i.test(why)) return "Termination";
  if (row.decisionMaker === "Employee Decision" || /resign/i.test(why)) return "Resignation";
  if (/contract|retire|end of/i.test(why)) return "End of Service";
  return "";
};

/** The contract as the sheet words it. */
const CONTRACT_WORD = { "Indefinite-term": "Permanent", "Fixed-term": "Temporary" };

/** Whether an ISO date falls in the current calendar month. */
const inThisMonth = (iso) =>
  Boolean(iso) && String(iso).slice(0, 7) === new Date().toISOString().slice(0, 7);

/** A small "View More >" link under a figure, opening one of the windows. */
/*
 * Defined out here, not inside the page: a component made afresh on every
 * render is a new component to React, so the button that opened a window
 * would be torn down and rebuilt - and the page would lose its place.
 */
const More = ({ children = "View More", onClick, className }) => (
  <ViewLink onClick={onClick} className={className}>
    {children}
  </ViewLink>
);

const DOCUMENT_TONE = {
  Complete: "bg-emerald-50 text-emerald-700",
  "Expiring Soon": "bg-amber-50 text-amber-700",
  Incomplete: "bg-red-50 text-red-700",
  Expired: "bg-red-50 text-red-700",
};
const DocumentMark = ({ status }) =>
  status === "Complete" ? (
    <CheckCircle2 className="size-4" aria-hidden="true" />
  ) : status === "Expiring Soon" ? (
    <Clock3 className="size-4" aria-hidden="true" />
  ) : (
    <AlertCircle className="size-4" aria-hidden="true" />
  );

export default function EmployeesList({ adding = false }) {
  const navigate = useNavigate();
  const { leaves } = useLeaves();
  // Every column here is read off these three: the records, their papers and
  // the leave book. Followed here, so the page re-renders with fresh records
  // after a Retry; the table shows skeletons while any is loading and
  // "Unable to load employees" with Retry if any failed.
  const dataset = useDataset(["employees", "employee documents", "leaves"]);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const { branches } = useFirm();
  const [filters, setFilters] = useSavedFilters("employees", {}, {
    // What a dashboard link may narrow the list by (Part III 10.2): a branch
    // comes by number and is filtered by name; from/to fill Leave Taken Between.
    keys: ["status", "branch", "department", "gender", "nationality", "leave", "practiceLevel", "leftAs"],
    lists: ["documentStatus"],
    dates: "leaveDates",
    map: { branch: branchByName(branches) },
    mapDeps: branches,
  });
  // Add Employee: whether it holds unsaved entries, and the question asked
  // before closing it then.
  const [addDirty, setAddDirty] = useState(false);
  // The window open on one employee - { kind: "salary" | "leave" |
  // "documents", id } - or null. A window over the table, never a page of
  // its own, so closing it leaves the table exactly where it was.
  const [openView, setOpenView] = useState(null);
  // Re-read after a paper is filed from the documents window.
  const [, setChanged] = useState(0);

  // Each employee's latest evaluation score and standing, for the
  // Performance Evaluation column. Fetched once; somebody not allowed to read
  // evaluations simply sees dashes.
  const [standings, setStandings] = useState({});
  useEffect(() => {
    let cancelled = false;
    managementApi
      .standing()
      .then((rows) => {
        if (cancelled) return;
        const all = rows?.employees || [];
        setStandings(Object.fromEntries(all.map((one) => [one.id, one])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Standard: the document group is the general manager's. Left out of the
  // list entirely for anybody else - the server enforces the same rule, this
  // only keeps the panel honest about it.
  // Access level, document alerts and practice level are the general
  // manager's to read. The server enforces the same rule; this only keeps the
  // page from printing what it should not.
  const canSeeRestricted = CURRENT_USER.role === "admin";
  const fields = filterFields(canSeeRestricted);
  const chips = filterChips(fields, filters);

  /** Narrowing the list always starts it again at its first page. */
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };

  /** Investigations still open against somebody - those without a penalty decided. */
  const openInvestigations = (row) =>
    initialViolations.filter(
      (one) => one.employeeId === row.id && one.investigationStatus === "Under Investigation"
    ).length;

  /** Requests of every kind still waiting on a decision. */
  const pendingRequests = (row) =>
    [
      ...leaves,
      ...initialAdvances,
      ...loanRecords,
      ...assistanceRecords,
      ...initialBonuses,
      ...initialEntitlements,
      ...initialGeneralRequests,
    ].filter(
      (one) =>
        (one.employeeId === row.id || (!one.employeeId && one.employee === row.name)) &&
        /pending|awaiting|returned|under review/i.test(String(one.status))
    ).length;

  const viewing = openView && employees.find((row) => row.id === openView.id);
  const closeView = (open) => !open && setOpenView(null);

  const shown = employees
    .filter((row) => matches(row, filters, leaves))
    .sort(byUrgency);

  // The figures across the top, counted off the same records the table
  // shows, so the two can never disagree.
  const active =employees.filter((row) => !isEndedStatus(row.status));
  const onLeave = employees.filter((row) => onLeaveToday(leaves, row.name));
  const leaveStartedThisMonth = new Set(
    leaves
      .filter((leave) => leave.status === "Approved" && inThisMonth(leave.from))
      .map((leave) => leave.employee)
  );
  const expiredDocuments = employeeDocuments.filter(
    (doc) => documentStatus(doc) === "Expired"
  );
  const expiringDocuments = employeeDocuments.filter(
    (doc) => documentStatus(doc) === "Expiring Soon"
  );
  // Required papers not on file, across everybody (requiredDocumentTypes).
  const missingDocuments = employees.reduce(
    (total, row) => total + documentStanding(row).missing.length,
    0
  );

  /** A card toggles its own filter on and off, and leaves the rest alone. */
  // A breakdown tile means "only this one": pressed again it lets go, and
  // pressed while its whole card is chosen it narrows to itself.
  const only = (key, value) =>
    filters[key] === value ||
    (Array.isArray(filters[key]) && filters[key].length === 1 && filters[key][0] === value);
  const toggle = (key, value) =>
    narrow(
      only(key, value)
        ? { ...filters, [key]: undefined }
        : { ...filters, [key]: key === "documentStatus" ? [value] : value }
    );

  // The breakdowns under the figures, counted off the same records.
  const omani = active.filter((row) => row.nationality === "Omani").length;
  const share = (n) => (active.length ? Math.round((n / active.length) * 100) : 0);
  const lawyers = employees.filter(isLawyerRow);
  const atLevel = (level) => lawyers.filter((row) => levelOf(row) === level).length;
  const inactive = employees.filter((row) => isEndedStatus(row.status));
  const leftBy = (how) => inactive.filter((row) => leftAs(row) === how).length;
  // The document breakdown narrows the list only for the general manager,
  // whose filter it is; for anybody else it reports the figures.
  const documentTile = (label, status, tone) => ({
    label,
    tone,
    value:
      status === "Expired"
        ? expiredDocuments.length
        : status === "Missing"
          ? missingDocuments
          : expiringDocuments.length,
    active: only("documentStatus", status),
    onClick: canSeeRestricted ? () => toggle("documentStatus", status) : undefined,
  });
  const levelTile = (label, level) => ({
    label,
    value: atLevel(level),
    active: filters.practiceLevel === level,
    onClick: () => toggle("practiceLevel", level),
  });
  const leftTile = (label) => ({
    label,
    value: leftBy(label),
    active: filters.leftAs === label,
    onClick: () => toggle("leftAs", label),
  });
  // The Documents card as a whole: every paper that needs somebody to act.
  const DOCUMENT_PROBLEMS = ["Missing", "Expiring Soon", "Expired"];
  const allDocumentProblems =
    Array.isArray(filters.documentStatus) &&
    DOCUMENT_PROBLEMS.every((status) => filters.documentStatus.includes(status));

  const summary = [
    {
      key: "active",
      icon: UserCheck,
      tone: "green",
      value: active.length,
      label: "Active Employees",
      tiles: [
        {
          label: "Omani",
          tone: "green",
          dot: "green",
          value: omani + " (" + share(omani) + "%)",
          active: filters.nationality === "Omani",
          onClick: () => toggle("nationality", "Omani"),
        },
        {
          label: "Non-Omani",
          dot: "slate",
          value: active.length - omani + " (" + share(active.length - omani) + "%)",
          active: filters.nationality === "Non-Omani",
          onClick: () => toggle("nationality", "Non-Omani"),
        },
      ],
      active: filters.status === "Active",
      onClick: () => toggle("status", "Active"),
    },
    {
      // A lawyer's court: Trial is the courts of first instance, Initial the
      // trainee's register.
      key: "lawyers",
      icon: Scale,
      // Soft blue, not purple (client, 19 Dec 2026).
      tone: "blue",
      value: lawyers.length,
      label: "Lawyers",
      tiles: [
        levelTile("Trial", "Primary"),
        levelTile("Appellate", "Appeal"),
        levelTile("Supreme", "Supreme"),
        levelTile("Initial", "Trainee"),
      ],
      // The card itself: every lawyer, whatever the court.
      active: filters.practiceLevel === "any",
      onClick: () => toggle("practiceLevel", "any"),
    },
    {
      key: "leave",
      icon: CalendarDays,
      tone: "orange",
      value: onLeave.length,
      label: "On Leave",
      note: { icon: "dot", text: leaveStartedThisMonth.size + " this month" },
      active: filters.leave === "on",
      onClick: () => toggle("leave", "on"),
    },
    {
      key: "documents",
      icon: FileText,
      tone: "sky",
      // Papers that need somebody to act: missing, run out, or about to.
      value: missingDocuments + expiredDocuments.length + expiringDocuments.length,
      label: "Documents",
      tiles: [
        documentTile("Missing", "Missing"),
        documentTile("Expiring Soon", "Expiring Soon", "orange"),
        documentTile("Expired", "Expired", "red"),
      ],
      // The card itself: missing, expiring and expired together.
      active: allDocumentProblems,
      onClick: canSeeRestricted
        ? () => narrow({ ...filters, documentStatus: allDocumentProblems ? undefined : DOCUMENT_PROBLEMS })
        : undefined,
    },
    {
      key: "inactive",
      icon: UserX,
      tone: "red",
      value: inactive.length,
      label: "Inactive Employees",
      tiles: [leftTile("Termination"), leftTile("Resignation"), leftTile("End of Service")],
      active: filters.status === "Inactive",
      onClick: () => toggle("status", "Inactive"),
    },
  ];
  const columns = [
    {
      key: "name",
      header: "Employee",
      minWidth: 240,
      width: "25%",
      // One column for the person, as the design has it: the number sits
      // under the name rather than in a column of its own. Sorted by name;
      // the search still finds a number, and the export keeps it.
      sort: "text",
      sortValue: (row) => row.name,
      exportValue: (row) => row.name + " (" + row.empNo + ")",
      skeleton: "avatar",
      // The name opens the full profile: employment, personal, contract and
      // administrative information.
      render: (value, row) => (
        <div className="flex items-center gap-3">
          {/* Their photo where one is on file, their initials otherwise. */}
          <EmployeeAvatar employee={row} className="size-12 text-base" />
          <div className="min-w-0 space-y-0.5">
            <button
              type="button"
              onClick={() => navigate("/employees/" + row.id)}
              className="text-start text-base font-bold text-primary hover:text-record-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {value}
            </button>
            <p className="text-sm text-primary/80">
              {row.empNo} <span className="px-1.5">|</span> {row.nationality}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "designation",
      header: "Employment Details",
      minWidth: 300,
      width: "24%",
      // Combined information: nothing single to put it in order by.
      sort: false,
      skeleton: "lines",
      render: (value, row) => (
        <div className="space-y-1.5">
          {/* The position (Partner / Manager / Employee), as the sheet shows
              it; the job title where no position has been recorded. */}
          <span className="inline-flex rounded-md bg-blue-50 px-2.5 py-0.5 text-sm font-bold text-primary">
            {row.position || value || "\u2013"}
          </span>
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-primary/80">
            <span className="inline-flex items-center gap-1">
              <Network className="size-4" aria-hidden="true" />
              {row.department || "\u2013"}
            </span>
            <span aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-4" aria-hidden="true" />
              {row.branch || "\u2013"}
            </span>
            <span aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1">
              <FileText className="size-4" aria-hidden="true" />
              {CONTRACT_WORD[row.contractType] || row.contractType || "\u2013"}
            </span>
          </p>
        </div>
      ),
    },
    {
      key: "salary",
      header: "Net Salary",
      minWidth: 180,
      width: "14%",
      align: "end",
      sort: "money",
      skeleton: "lines",
      sortValue: (row) => (mayView.salary() ? netSalary(row) : null),
      exportValue: (row) => (mayView.salary() ? netSalary(row) : ""),
      // Salary is shown only to somebody allowed to read payroll.
      render: (value, row) =>
        mayView.salary() ? (
          <div className="inline-flex items-center gap-2.5">
            <Coins className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
            <div className="space-y-0.5">
              {/* Written with the Rial sign, as the sheet writes it. In the
                  table's own ink: green and red are kept for statuses
                  (SADEED Design System, Tables). */}
              <p className="numeric-value text-base font-bold text-primary">
                {amountValue(netSalary(row))} OMR
              </p>
              <More onClick={() => setOpenView({ kind: "salary", id: row.id })} />
            </div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Restricted</span>
        ),
    },
    {
      key: "leave",
      header: "Leave",
      minWidth: 180,
      width: "13%",
      align: "end",
      // By the remaining balance; an employee with no balance sorts last.
      sort: "balance",
      skeleton: "lines",
      sortValue: (row) => annualLeaveLeft(leaves, row.name),
      exportValue: (row) => annualLeaveLeft(leaves, row.name) ?? "",
      render: (value, row) => {
        const left = annualLeaveLeft(leaves, row.name);
        return (
          <div className="inline-flex items-center gap-2.5">
            <CalendarDays className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-base font-bold text-primary">
                {left === null ? "\u2013" : left + " days"}
              </p>
              <p className="text-sm text-primary/70">remaining</p>
              {mayView.leave() && <More onClick={() => setOpenView({ kind: "leave", id: row.id })} />}
            </div>
          </div>
        );
      },
    },
    {
      key: "documents",
      header: "Documents",
      width: "16%",
      align: "start",
      // By how urgent the papers are: expired, missing, expiring, in order.
      sort: "status",
      sortOrder: ["Expired", "Incomplete", "Expiring Soon", "Complete"],
      sortValue: (row) => documentStanding(row).status,
      exportValue: (row) => documentStanding(row).status,
      skeleton: "lines",
      render: (value, row) => {
        const standing = documentStanding(row);
        const count =
          standing.status === "Expired"
            ? standing.expired.length
            : standing.status === "Incomplete"
              ? standing.missing.length
              : standing.status === "Expiring Soon"
                ? standing.expiring.length
                : 0;
        return (
          <div className="space-y-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-semibold",
                DOCUMENT_TONE[standing.status]
              )}
            >
              <DocumentMark status={standing.status} />
              {standing.status}
              {count > 0 && " (" + count + ")"}
            </span>
            {mayView.documents() && (
              <div>
                <More onClick={() => setOpenView({ kind: "documents", id: row.id })}>View Documents</More>
              </div>
            )}
          </div>
        );
      },
    },
    /* Additional columns - hidden by default, under the table. */
    {
      key: "evaluation",
      optional: true,
      icon: BarChart3,
      header: "Performance Evaluation",
      width: "11%",
      hidden: true,
      sort: "number",
      sortValue: (row) => standings[row.id]?.lastScore ?? null,
      exportValue: (row) => standings[row.id]?.lastScore ?? "",
      render: (value, row) => {
        const one = standings[row.id];
        if (!one || one.lastScore == null) return <span className="text-muted-foreground">&ndash;</span>;
        return (
          <div className="space-y-0.5">
            <p className="numeric-value font-semibold text-primary">{one.lastScore}</p>
            {one.standing && <p className="text-xs text-muted-foreground">{one.standing}</p>}
          </div>
        );
      },
    },
    {
      key: "investigations",
      optional: true,
      icon: Gavel,
      header: "Investigation Committees",
      width: "10%",
      hidden: true,
      sort: "number",
      sortValue: (row) => openInvestigations(row),
      exportValue: (row) => openInvestigations(row),
      render: (value, row) => {
        const open = openInvestigations(row);
        return open ? (
          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
            {open} under investigation
          </span>
        ) : (
          <span className="text-muted-foreground">None</span>
        );
      },
    },
    {
      key: "pendingRequests",
      optional: true,
      icon: ClipboardList,
      header: "Pending Requests",
      width: "9%",
      hidden: true,
      sort: "number",
      sortValue: (row) => pendingRequests(row),
      exportValue: (row) => pendingRequests(row),
      render: (value, row) => {
        const count = pendingRequests(row);
        return count ? (
          <div className="space-y-0.5">
            <p className="numeric-value font-semibold text-primary">{count}</p>
            <More className="whitespace-nowrap" onClick={() => setOpenView({ kind: "requests", id: row.id })}>
              View Requests
            </More>
          </div>
        ) : (
          <span className="text-muted-foreground">None</span>
        );
      },
    },
  ];

  return (
    // SADEED Design System, Page Spacing: 16px from the page header to the
    // summary cards, and 16px from the cards to the table toolbar.
    <div className="space-y-4">
      <PageHeader
        icon={Users}
        // Employees heads the page; Human Resources stays the name of its tab (Part I, 2.3).
        title="Employees"
        note="Manage employee information"
        // Offered only to somebody who may add an employee.
        onAdd={can("employees.create") ? () => navigate("/employees/create") : undefined}
        addLabel="Add Employee"
        // Filled navy, as the sheet draws it.
        addVariant="default"
      />

      <div className="space-y-4">
          {/* Five equal columns on a wide screen; fewer, still equal, as it
              narrows. */}
          <StatCards count={summary.length}>
            {summary.map(({ key, ...card }) => (
              <StatCard key={key} {...card} status={dataset.status} />
            ))}
          </StatCards>
          <DataTable
            columns={columns}
            itemLabel="employees"
            look="sheet"
            dataset={dataset}
            data={shown}
            keepOrder
            appliedFilters={chips}
            onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
            onClearFilters={() => narrow({})}
            // Anyone who has left is kept, at the foot of the list.
            endedRow={(row) => isEndedStatus(row.status)}
            searchPlaceholder="Search employees by name, ID, department..."
            enableColumnSearch={false}
            currentPage={currentPage}
            totalPages={Math.ceil(shown.length / pageSize)}
            filters={
              <FilterPanel
                fields={fields}
                value={filters}
                onChange={narrow}
              />
            }
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
      </div>

      {/* Add Employee, as a pop-up over the list: the list stays behind it,
          where it was, and does not scroll while it is open. A click outside
          does not close it - a half-filled form is not dismissed by a stray
          click - and closing it with something entered and not saved as a
          draft asks first. The window keeps its size: the head and the steps
          fixed at the top, the footer at the foot, the step between them the
          one part that scrolls (EmployeeForm draws all three). */}
      {/* Add Employee, in SADEED's Large Workflow Modal: the list stays
          behind it, where it was; a stray click outside does not close it;
          closing it - or refreshing, Back, a link - with something entered
          and not saved as a draft asks first. EmployeeForm draws the steps
          and the footer, and the step between them is what scrolls. */}
      <WorkflowModal
        open={adding}
        title="Add New Employee"
        description="Create a new employee profile."
        icon={UserPlus}
        dirty={addDirty}
        canSaveDraft
        onDiscard={() => setAddDirty(false)}
        onClose={() => navigate("/employees")}
        bodyClassName="flex flex-col overflow-hidden p-0"
      >
        <EmployeeForm onDirtyChange={setAddDirty} />
      </WorkflowModal>

      <SalaryView employee={viewing} open={openView?.kind === "salary"} onOpenChange={closeView} />
      <LeaveView employee={viewing} open={openView?.kind === "leave"} onOpenChange={closeView} />
      <RequestsView employee={viewing} open={openView?.kind === "requests"} onOpenChange={closeView} />
      <DocumentsView
        employee={viewing}
        open={openView?.kind === "documents"}
        onOpenChange={closeView}
        onChanged={() => setChanged((n) => n + 1)}
      />
    </div>
  );
}
