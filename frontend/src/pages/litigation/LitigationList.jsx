/* Restored as it was in the earlier SADEED (ELP-React) at the client's request,
 * so its leftovers are kept rather than rewritten. */
/* eslint-disable no-unused-vars, react-hooks/set-state-in-effect, react-hooks/preserve-manual-memoization */
import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Scale, Plus, Download, ChevronLeft, ChevronRight, CalendarIcon, Briefcase, FileText, Crown, Shield, CalendarDays, ClipboardList, MessageSquareReply, Archive, Search } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { useLitigation } from "@/context/LitigationContext";

const stageOptions = [
  { value: "All", label: "All" },
  { value: "Registration", label: "Case Registration" },
  { value: "Litigation", label: "Running Cases" },
  { value: "Post Judgement", label: "Post Judgement" },
  { value: "Active Execution", label: "Active Execution" },
  { value: "Close", label: "Close file" },
];
const levelOptions = ["All", "Primary", "Appeal", "Supreme", "Execution", "Primary (Different Panel)", "Appeal (Different Panel)", "Supreme (Different Panel)", "Primary (Dispute)", "Appeal (Dispute)", "Supreme (Dispute)"];
const fileStageOptions = ["All", "Investment and Trade", "Court portal (Qadha)", "Military judiciary", "Corporate", "Before court"];

// Status options by stage (matches CaseDetail.jsx)
const statusOptionsByStage = {
  Registration: [
    "Review documents",
    "Request additional documents",
    "Translate documents",
    "Advisor approval",
    "Client approval",
    "Court review",
    "Payment",
    "Court Notes",
    "Schedule a hearing"
  ],
  Litigation: [
    "Case Filing",
    "Response",
    "Comment",
    "Court hearing",
    "Online hearing",
    "Case suspension",
    "Final hearing",
    "Judgment"
  ],
  "Post Judgement": [
    "Receipt of judgment",
    "Judgment Correction",
    "Judgment notification",
    "Appeal period begins",
    "Judgment seal",
    "Request for documents",
    "Non-execution of judgment",
    "Client approval"
  ],
  "Active Execution": [
    "Open Enforcement",
    "Enforcement No.",
    "Announce Enforcement",
    "Announcement Completed",
    "Travel Ban",
    "CR Attachment",
    "Inquiry Request",
    "Inquiry Stage",
    "Await Bank Reply",
    "Imprisonment Request",
    "Imprisonment No.",
    "Announce Vehicle Surrender",
    "Imprisonment Order Issued",
    "Surrender Effective",
    "Vehicle Sale",
    "Real Estate Sale",
    "Temporary Suspension",
    "Start Closure"
  ],
  Close: [
    "Closed"
  ]
};

// Corporate status options (from Corporate Type in Case Detail)
const corporateStatusOptions = [
  "Legal Notice",
  "Establishing Companies",
  "Arbition",
  "Attend Association",
  "Writting Contracts",
  "Reviewing Contracts",
  "Legal Services",
];

// Get all unique status options (including corporate)
const allStatusOptions = [...new Set([...Object.values(statusOptionsByStage).flat(), ...corporateStatusOptions])];

export default function LitigationList() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeFilter = searchParams.get("filter") || "";
  const isRegistration = activeFilter === "registration";
  const isSupreme = activeFilter === "supreme";
  const isSessionsRoll = activeFilter === "sessions_roll";
  const isTask = activeFilter === "task";
  const isEnforcement = activeFilter === "enforcement";
  const isRunningCases = activeFilter === "";
  const isResponse = activeFilter === "response";
  const isClosed = activeFilter === "closed";
  const { cases } = useLitigation();

  // Counts for quick access boxes
  const boxCounts = useMemo(() => ({
    "": cases.filter(c => c.stage !== "Close").length,
    registration: cases.filter(c => c.stage === "Registration").length,
    supreme: cases.filter(c => c.level && c.level.includes("Supreme")).length,
    enforcement: cases.filter(c => c.level && c.level.includes("Execution")).length,
    sessions_roll: cases.filter(c => c.next_date && c.next_date !== "-").length,
    task: cases.length,
    response: cases.filter(c => c.case_status && ["Response", "Comment"].includes(c.case_status)).length,
    closed: cases.filter(c => c.stage === "Close").length,
  }), [cases]);

  // Get unique values for dropdown filters (computed from cases)
  const clientOptions = useMemo(() => ["All", ...new Set(cases.map((c) => c.client).filter(Boolean))], [cases]);
  const courtLocationOptions = useMemo(() => {
    const locations = cases.filter((c) => c.court_location).map((c) => {
      const loc = c.court_location;
      return loc.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    }).filter(Boolean);
    return ["All", ...new Set(locations)];
  }, [cases]);

  const [filters, setFilters] = useState({
    file_no: "",
    client: "All",
    clientSearch: "", // Search text for client
    opponent: "",
    reference_no: "",
    file_stage: "All",
    level: "All",
    court_location: "All",
    case_no: "",
    stage: "All",
    case_status: "All",
    registration: "All",
    defendantSelect: "All",
  });

  // Top-level filters for Task view
  const [taskTopFilter, setTaskTopFilter] = useState("All");
  const [caseStatusTopFilter, setCaseStatusTopFilter] = useState("All");
  const [fileSupervisorFilter, setFileSupervisorFilter] = useState("All");
  const [globalSearch, setGlobalSearch] = useState("");
  const [advisorFilter, setAdvisorFilter] = useState("All");
  const [lawyerFilter, setLawyerFilter] = useState("All");
  const [accountantFilter, setAccountantFilter] = useState("All");

  // Get status options based on selected stage and file stage filters
  const currentStatusOptions = useMemo(() => {
    // When Corporate is selected in FILE STAGE, only show corporate statuses
    if (filters.file_stage === "Corporate") {
      return ["All", ...corporateStatusOptions];
    }
    if (filters.stage === "All") {
      // Show all status options when no specific stage is selected
      return ["All", ...allStatusOptions];
    }
    // Show only status options for the selected stage
    return ["All", ...(statusOptionsByStage[filters.stage] || [])];
  }, [filters.stage, filters.file_stage]);

  // Reset case_status filter when stage or file_stage changes and current status is not valid
  useEffect(() => {
    if (filters.case_status !== "All") {
      let validStatuses;
      if (filters.file_stage === "Corporate") {
        validStatuses = corporateStatusOptions;
      } else if (filters.stage === "All") {
        validStatuses = allStatusOptions;
      } else {
        validStatuses = statusOptionsByStage[filters.stage] || [];
      }
      if (!validStatuses.includes(filters.case_status)) {
        setFilters(prev => ({ ...prev, case_status: "All" }));
      }
    }
  }, [filters.stage, filters.case_status, filters.file_stage]);

  // Client search mode
  const [clientSearchMode, setClientSearchMode] = useState(false);

  // Pagination state
  const [rowsPerPage, setRowsPerPage] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);

  // Date filter state
  const [dateRange, setDateRange] = useState({ from: undefined, to: undefined });
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [selectingStart, setSelectingStart] = useState(true);
  const calendarRef = useRef(null);
  const clientDropdownRef = useRef(null);

  // Close calendar and client dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (calendarRef.current && !calendarRef.current.contains(event.target)) {
        setShowCalendar(false);
      }
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(event.target)) {
        setClientSearchMode(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Calendar helper functions
  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const days = [];

    // Add empty slots for days before first day
    for (let i = 0; i < firstDay.getDay(); i++) {
      days.push(null);
    }
    // Add all days of month
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }
    return days;
  };

  const handleDateClick = (date) => {
    if (!date) return;

    // Normalize date to start of day for comparison
    const clickedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    if (!dateRange.from || (dateRange.from && dateRange.to)) {
      // Start fresh selection or reset if both already selected
      setDateRange({ from: clickedDate, to: undefined });
      setSelectingStart(false);
    } else {
      // We have a from date, now select the to date
      const fromDate = new Date(dateRange.from.getFullYear(), dateRange.from.getMonth(), dateRange.from.getDate());

      if (clickedDate.getTime() < fromDate.getTime()) {
        // Clicked date is before from date, swap them
        setDateRange({ from: clickedDate, to: fromDate });
      } else if (clickedDate.getTime() === fromDate.getTime()) {
        // Same date clicked, just set it as single date filter
        setDateRange({ from: clickedDate, to: clickedDate });
      } else {
        // Normal case: clicked date is after from date
        setDateRange({ from: fromDate, to: clickedDate });
      }
      setSelectingStart(true);
      setShowCalendar(false);
    }
  };

  const isInRange = (date) => {
    if (!date || !dateRange.from) return false;
    const checkDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const fromTime = new Date(dateRange.from.getFullYear(), dateRange.from.getMonth(), dateRange.from.getDate()).getTime();
    if (!dateRange.to) return checkDate === fromTime;
    const toTime = new Date(dateRange.to.getFullYear(), dateRange.to.getMonth(), dateRange.to.getDate()).getTime();
    return checkDate >= fromTime && checkDate <= toTime;
  };

  const isStartOrEnd = (date) => {
    if (!date) return false;
    const checkDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const isStart = dateRange.from && new Date(dateRange.from.getFullYear(), dateRange.from.getMonth(), dateRange.from.getDate()).getTime() === checkDate;
    const isEnd = dateRange.to && new Date(dateRange.to.getFullYear(), dateRange.to.getMonth(), dateRange.to.getDate()).getTime() === checkDate;
    return isStart || isEnd;
  };

  const formatDateRange = () => {
    if (!dateRange.from) return "";
    const formatDate = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (!dateRange.to) return formatDate(dateRange.from);
    return `${formatDate(dateRange.from)} - ${formatDate(dateRange.to)}`;
  };

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  // Filter data based on all filters
  const filteredCases = useMemo(() => {
    // Pre-filter based on active box filter
    let baseCases = cases;
    if (activeFilter === "") {
      // Running Cases: only active cases (exclude closed)
      baseCases = cases.filter(c => c.stage !== "Close");
    } else if (activeFilter === "registration") {
      baseCases = cases.filter(c => c.stage === "Registration");
    } else if (activeFilter === "supreme") {
      baseCases = cases.filter(c => c.level && c.level.includes("Supreme"));
    } else if (activeFilter === "enforcement") {
      baseCases = cases.filter(c => c.level && c.level.includes("Execution"));
    } else if (activeFilter === "sessions_roll") {
      baseCases = cases.filter(c => c.next_date && c.next_date !== "-");
    } else if (activeFilter === "response") {
      baseCases = cases.filter(c => c.case_status && ["Response", "Comment"].includes(c.case_status));
    } else if (activeFilter === "closed") {
      baseCases = cases.filter(c => c.stage === "Close");
    }
    // task shows all cases

    const filtered = baseCases.filter((caseItem) => {
      // Text search filters
      const matchFileNo = !filters.file_no || caseItem.file_no.toLowerCase().includes(filters.file_no.toLowerCase());
      const matchOpponent = !filters.opponent || caseItem.opponent.toLowerCase().includes(filters.opponent.toLowerCase());
      const matchRefNo = !filters.reference_no || (caseItem.reference_no || "").toLowerCase().includes(filters.reference_no.toLowerCase());
      const matchCaseNo = !filters.case_no || caseItem.case_no.toLowerCase().includes(filters.case_no.toLowerCase());

      // Dropdown filters
      const matchClient = filters.client === "All" ||
        (clientSearchMode && filters.clientSearch ? caseItem.client.toLowerCase().includes(filters.clientSearch.toLowerCase()) : caseItem.client === filters.client);
      const matchFileStage = filters.file_stage === "All" || caseItem.file_stage === filters.file_stage;
      const matchLevel = filters.level === "All" || caseItem.level === filters.level;
      const normalizeLocation = (loc) => loc ? loc.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ") : "";
      const matchCourtLocation = filters.court_location === "All" || normalizeLocation(caseItem.court_location) === filters.court_location;
      const matchStage = filters.stage === "All" || caseItem.stage === filters.stage;
      const matchCaseStatus = filters.case_status === "All" || caseItem.case_status === filters.case_status;

      // Date range filter for next_date
      let matchDate = true;
      if (dateRange.from || dateRange.to) {
        const nextDate = caseItem.next_date && caseItem.next_date !== "-" ? new Date(caseItem.next_date) : null;
        if (nextDate) {
          if (dateRange.from && dateRange.to) {
            matchDate = nextDate >= dateRange.from && nextDate <= dateRange.to;
          } else if (dateRange.from) {
            matchDate = nextDate >= dateRange.from;
          } else if (dateRange.to) {
            matchDate = nextDate <= dateRange.to;
          }
        } else {
          matchDate = false;
        }
      }

      // Registration (Client/Defendant role) filter
      const matchRegistration = filters.registration === "All" || (caseItem.registration || "") === filters.registration;
      // Defendant (opponent name) filter
      const matchDefendant = !filters.defendantSelect || filters.defendantSelect === "All" || caseItem.opponent === filters.defendantSelect;

      // Task top-level filters
      const matchTaskTop = !isTask || taskTopFilter === "All" || (caseItem.task || "") === taskTopFilter;
      const matchCaseStatusTop = !isTask || caseStatusTopFilter === "All" || (caseItem.case_status || "") === caseStatusTopFilter;

      // Global search (file no, case no, ref no)
      const matchGlobal = !globalSearch ||
        caseItem.file_no.toLowerCase().includes(globalSearch.toLowerCase()) ||
        (caseItem.case_no || "").toLowerCase().includes(globalSearch.toLowerCase()) ||
        (caseItem.reference_no || "").toLowerCase().includes(globalSearch.toLowerCase());

      return matchFileNo && matchOpponent && matchRefNo && matchCaseNo && matchClient && matchFileStage &&
             matchLevel && matchCourtLocation && matchStage && matchCaseStatus && matchDate && matchRegistration && matchDefendant && matchTaskTop && matchCaseStatusTop && matchGlobal;
    });

    // Sort by update_date (latest first)
    return filtered.sort((a, b) => {
      const dateA = a.update_date ? new Date(a.update_date) : null;
      const dateB = b.update_date ? new Date(b.update_date) : null;

      if (!dateA && !dateB) return 0;
      if (!dateA) return 1;
      if (!dateB) return -1;

      return dateB - dateA; // Latest first
    });
  }, [cases, filters, dateRange, activeFilter, taskTopFilter, caseStatusTopFilter, isTask, globalSearch]);

  // Pagination
  const totalPages = Math.ceil(filteredCases.length / rowsPerPage);
  const paginatedCases = filteredCases.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  // Export to Excel
  const handleExport = () => {
    const headers = ["FILE NO.", "CLIENT", "OPPONENT", "REF NO.", "FILE STAGE", "LEVEL", "LOCATION", "CASE NO", "STAGE", "STATUS", "UPDATE DATE", "UPDATE", "NEXT SESSION", "FOLLOW DATE", "NOTE"];

    const data = filteredCases.map(c => {
      const updateNotes = c.history && c.history.length > 0
        ? c.history[c.history.length - 1].update_notes || ""
        : "";
      return {
        "FILE NO.": c.file_no || "",
        "CLIENT": c.client || "",
        "OPPONENT": c.opponent || "",
        "REF NO.": c.reference_no || "",
        "FILE STAGE": c.file_stage || "",
        "LEVEL": c.level || "",
        "LOCATION": c.court_location || "",
        "CASE NO": c.case_no || "",
        "STAGE": c.stage || "",
        "STATUS": c.case_status || "",
        "UPDATE DATE": c.update_date || "",
        "UPDATE": updateNotes,
        "NEXT SESSION": c.next_date || "",
        "FOLLOW DATE": c.follow_date || "",
        "NOTE": c.note || ""
      };
    });

    // The system's Excel export: CSV with a byte order mark, which Excel opens
    // with Arabic intact.
    const quote = (value) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const csv = [headers.map(quote).join(","), ...data.map((row) => headers.map((h) => quote(row[h])).join(","))].join("\n");
    downloadCsv(csv, `litigation_cases_${new Date().toISOString().split("T")[0]}.csv`);
  };

  return (
    <div className="space-y-4 sm:space-y-6" >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 sm:p-3 rounded-xl bg-secondary">
            <Scale className="h-5 w-5 sm:h-6 sm:w-6 text-secondary-foreground" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-primary">
              Running Cases
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Manage litigation cases
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
        </div>
      </div>

      {/* Quick Access Boxes */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { name: "Running Cases", icon: Briefcase, path: "/litigation", filter: "" },
          { name: "Sessions Roll", icon: CalendarDays, path: "/litigation?filter=sessions_roll", filter: "sessions_roll" },
          { name: "Task", icon: ClipboardList, path: "/litigation?filter=task", filter: "task" },
          { name: "Response", icon: MessageSquareReply, path: "/litigation?filter=response", filter: "response" },
          { name: "Closed Files", icon: Archive, path: "/litigation?filter=closed", filter: "closed" },
        ].map((item) => {
          const isActiveCard = activeFilter === item.filter;
          return (
          <div
            key={item.name}
            onClick={() => navigate(item.path)}
            className={`flex items-center gap-2 p-3 bg-white rounded-xl border-2 shadow-sm cursor-pointer hover:shadow-md transition-all ${isActiveCard ? "border-primary text-primary" : "border-border/50 hover:border-border"}`}
          >
            <div className={`p-1.5 rounded-lg ${isActiveCard ? "bg-primary/10" : "bg-muted"}`}>
              <item.icon className={`h-4 w-4 ${isActiveCard ? "text-primary" : "text-muted-foreground"}`} />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium text-foreground">{item.name}</span>
              <span className="text-xs text-muted-foreground">{isActiveCard ? filteredCases.length : (boxCounts[item.filter] || 0)} files</span>
            </div>
          </div>
          );
        })}
      </div>

      {/* Top-level Filters for Registration view */}
      {isRegistration && (
        <div className="flex flex-wrap items-center gap-4 p-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Level</span>
            <Select value={filters.level} onValueChange={(value) => handleFilterChange("level", value)}>
              <SelectTrigger className="h-9 w-36 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {levelOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Status</span>
            <Select value={filters.case_status} onValueChange={(value) => handleFilterChange("case_status", value)}>
              <SelectTrigger className="h-9 w-44 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {currentStatusOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Top-level Filters for Sessions Roll */}
      {isSessionsRoll && (
        <div className="flex flex-wrap items-center gap-4 p-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">File Stage</span>
            <Select value={filters.file_stage} onValueChange={(value) => handleFilterChange("file_stage", value)}>
              <SelectTrigger className="h-9 w-44 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{fileStageOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Level</span>
            <Select value={filters.level} onValueChange={(value) => handleFilterChange("level", value)}>
              <SelectTrigger className="h-9 w-36 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{levelOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Location</span>
            <Select value={filters.court_location} onValueChange={(value) => handleFilterChange("court_location", value)}>
              <SelectTrigger className="h-9 w-36 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{courtLocationOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Stage</span>
            <Select value={filters.stage} onValueChange={(value) => handleFilterChange("stage", value)}>
              <SelectTrigger className="h-9 w-40 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{stageOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium whitespace-nowrap">Status</span>
            <Select value={filters.case_status} onValueChange={(value) => handleFilterChange("case_status", value)}>
              <SelectTrigger className="h-9 w-40 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{currentStatusOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Top-level Filters for Task view */}
      {isTask && (
        <div className="flex flex-nowrap items-center gap-3 p-3 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">Task</span>
            <Select value={taskTopFilter} onValueChange={setTaskTopFilter}>
              <SelectTrigger className="h-9 w-36 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                <SelectItem value="Registration Tracking">Registration Tracking</SelectItem>
                <SelectItem value="Response Memo">Response Memo</SelectItem>
                <SelectItem value="Court Secretariat">Court Secretariat</SelectItem>
                <SelectItem value="Court System">Court System</SelectItem>
                <SelectItem value="Expert Follow-up">Expert Follow-up</SelectItem>
                <SelectItem value="Enforcement Dep.">Enforcement Dep.</SelectItem>
                <SelectItem value="Transfer of Fees">Transfer of Fees</SelectItem>
                <SelectItem value="Client Response">Client Response</SelectItem>
                <SelectItem value="Meeting">Meeting</SelectItem>
                <SelectItem value="Invoice Issuance">Invoice Issuance</SelectItem>
                <SelectItem value="File Closure">File Closure</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">Case Status</span>
            <Select value={caseStatusTopFilter} onValueChange={setCaseStatusTopFilter}>
              <SelectTrigger className="h-9 w-36 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                <SelectItem value="Case Filing">Case Filing</SelectItem>
                <SelectItem value="Response">Response</SelectItem>
                <SelectItem value="Comment">Comment</SelectItem>
                <SelectItem value="Court hearing">Court hearing</SelectItem>
                <SelectItem value="Online hearing">Online hearing</SelectItem>
                <SelectItem value="Case suspension">Case suspension</SelectItem>
                <SelectItem value="Final hearing">Final hearing</SelectItem>
                <SelectItem value="Judgment">Judgment</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">File Supervisor</span>
            <Select value={fileSupervisorFilter} onValueChange={setFileSupervisorFilter}>
              <SelectTrigger className="h-9 w-32 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">Advisor</span>
            <Select value={advisorFilter} onValueChange={setAdvisorFilter}>
              <SelectTrigger className="h-9 w-32 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">Lawyer</span>
            <Select value={lawyerFilter} onValueChange={setLawyerFilter}>
              <SelectTrigger className="h-9 w-32 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-sm font-medium whitespace-nowrap">Accountant</span>
            <Select value={accountantFilter} onValueChange={setAccountantFilter}>
              <SelectTrigger className="h-9 w-32 text-sm"><SelectValue placeholder="Please Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                <SelectItem value="Muscat">Muscat</SelectItem>
                <SelectItem value="Salalah">Salalah</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Top-level Filters for Running Cases */}
      {isRunningCases && (
        <div className="flex items-center gap-3 p-3">
          <div className="flex items-center gap-1.5 flex-1 relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Search..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              className="h-9 w-full text-sm pl-8"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">File Stage</span>
            <Select value={filters.file_stage} onValueChange={(value) => handleFilterChange("file_stage", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{fileStageOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Client</span>
            <Select value={filters.client} onValueChange={(value) => handleFilterChange("client", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{clientOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Defendant</span>
            <Select value={filters.defendantSelect || "All"} onValueChange={(value) => handleFilterChange("defendantSelect", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All</SelectItem>
                {[...new Set(cases.map(c => c.opponent).filter(Boolean))].map((opt) => (
                  <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Level</span>
            <Select value={filters.level} onValueChange={(value) => handleFilterChange("level", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{levelOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Location</span>
            <Select value={filters.court_location} onValueChange={(value) => handleFilterChange("court_location", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{courtLocationOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Stage</span>
            <Select value={filters.stage} onValueChange={(value) => handleFilterChange("stage", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{stageOptions.map((opt) => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-xs font-medium whitespace-nowrap">Status</span>
            <Select value={filters.case_status} onValueChange={(value) => handleFilterChange("case_status", value)}>
              <SelectTrigger className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{currentStatusOptions.map((opt) => (<SelectItem key={opt} value={opt}>{opt}</SelectItem>))}</SelectContent>
            </Select>
          </div>
          <div className="shrink-0 relative">
            <div className="flex items-center gap-1 cursor-pointer" onClick={() => setShowCalendar(!showCalendar)}>
              <CalendarIcon className="h-5 w-5 text-muted-foreground hover:text-primary" />
              {dateRange.from && <span className="text-[10px] text-primary">{formatDateRange()}</span>}
            </div>
            {showCalendar && (
              <div className="absolute top-10 right-0 z-[9999] bg-white border rounded-lg shadow-lg p-4 w-80">
                <div className="flex items-center justify-between mb-4">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1))}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="font-medium">{calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1))}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => <div key={d} className="text-xs font-medium text-muted-foreground p-1">{d}</div>)}
                  {(() => {
                    const year = calendarMonth.getFullYear(), month = calendarMonth.getMonth();
                    const firstDay = new Date(year, month, 1).getDay();
                    const daysInMonth = new Date(year, month + 1, 0).getDate();
                    const cells = [];
                    for (let i = 0; i < firstDay; i++) cells.push(<div key={`e${i}`} />);
                    for (let day = 1; day <= daysInMonth; day++) {
                      const date = new Date(year, month, day);
                      const isFrom = dateRange.from && date.toDateString() === dateRange.from.toDateString();
                      const isTo = dateRange.to && date.toDateString() === dateRange.to.toDateString();
                      const inRange = dateRange.from && dateRange.to && date > dateRange.from && date < dateRange.to;
                      cells.push(
                        <button key={day} type="button" onClick={() => {
                          if (selectingStart || !dateRange.from) { setDateRange({ from: date, to: null }); setSelectingStart(false); }
                          else if (date < dateRange.from) { setDateRange({ from: date, to: dateRange.from }); setSelectingStart(true); }
                          else { setDateRange(prev => ({ ...prev, to: date })); setSelectingStart(true); }
                        }} className={`p-1 text-sm rounded hover:bg-primary/10 ${isFrom || isTo ? 'bg-primary text-white' : inRange ? 'bg-primary/10' : ''}`}>{day}</button>
                      );
                    }
                    return cells;
                  })()}
                </div>
                <div className="mt-3 text-xs text-muted-foreground text-center">
                  {selectingStart ? 'Select start date' : 'Select end date'}
                </div>
                {dateRange.from && (
                  <div className="mt-2 flex justify-between items-center">
                    <span className="text-xs">{formatDateRange()}</span>
                    <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => { setDateRange({ from: null, to: null }); setShowCalendar(false); }}>Clear</Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toolbar - Pagination & Export */}
      <div className="flex items-center justify-end gap-4" >
        {/* Rows per page */}
        <div className="flex items-center gap-2">
          <Select value={String(rowsPerPage)} onValueChange={(value) => { setRowsPerPage(Number(value)); setCurrentPage(1); }}>
            <SelectTrigger className="h-9 w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Export Button */}
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={handleExport}>
          <Download className="h-4 w-4" />
        </Button>

        {/* New File Button */}
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => navigate('/litigation/new?tab=edit')}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="overflow-x-auto" style={{minHeight:"460px"}}>
            <table className="w-full text-sm" style={{minWidth:"1400px"}}>
              <thead>
                {/* Header Row */}
                <tr className="border-b">
                  <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[60px] text-nowrap">File No.</th>
                  <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[170px]">Client</th>
                  <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[170px]">Opponent</th>
                  {!isRunningCases && !isSessionsRoll && !isTask && !isRegistration && !isEnforcement && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[110px] text-nowrap">Ref No.</th>}
                  {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[160px] text-nowrap">File Stage</th>}
                  {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[100px]">Level</th>}
                  {!isRunningCases && isSupreme && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[130px] text-nowrap">Case Level</th>}
                  {!isRunningCases && !isSupreme && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[120px]">Location</th>}
                  {isRunningCases && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[180px]">Case Details</th>}
                  {!isRunningCases && !isRegistration && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[110px] text-nowrap">{isSupreme ? "Supreme No." : isEnforcement ? "Enforcement No." : "Case No"}</th>}
                  {isRunningCases && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[200px]">Stage | Status</th>}
                  {!isRunningCases && !isRegistration && !isEnforcement && !isSessionsRoll && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[160px]">Stage</th>}
                  {!isRunningCases && !isTask && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[110px] text-nowrap">Status</th>}
                  {!isTask && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[110px] text-nowrap">Update Date</th>}
                  {!isTask && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[500px]">Update</th>}
                  {!isRegistration && !isSupreme && !isEnforcement && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[85px] text-nowrap">Next Session</th>}
                  {!isRegistration && !isSupreme && !isSessionsRoll && !isEnforcement && !isRunningCases && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[85px] text-nowrap">Follow Date</th>}
                  {!isRunningCases && !isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">Note</th>}
                  {(isRegistration || isEnforcement) && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[85px] text-nowrap">Follow Date</th>}
                  {(isRegistration || isEnforcement) && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[75px]">Task</th>}
                  {isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[110px] text-nowrap">Close Date</th>}
                  {isClosed && <th className="text-left p-2 text-xs font-medium text-muted-foreground uppercase tracking-wider w-[120px]">Reason for</th>}
                </tr>
                {/* Search Row */}
                {!isRunningCases && (
                <tr className="border-b font-normal">
                  {/* FILE NO. - text search */}
                  <th className="p-1 font-normal">
                    <Input
                      placeholder="search"
                      value={filters.file_no}
                      onChange={(e) => handleFilterChange("file_no", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </th>
                  {/* CLIENT - dropdown with search */}
                  <th className="p-1 border-r font-normal relative" ref={clientDropdownRef}>
                    <div
                      className="h-8 text-xs border rounded px-2 flex items-center justify-between cursor-pointer bg-white"
                      onClick={() => setClientSearchMode(!clientSearchMode)}
                    >
                      <span className="truncate">{filters.client === "All" ? "All" : filters.client}</span>
                      <span className="ml-1">▼</span>
                    </div>
                    {clientSearchMode && (
                      <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border rounded shadow-lg max-h-60 overflow-hidden">
                        <div className="p-1 border-b">
                          <Input
                            placeholder="Search client..."
                            value={filters.clientSearch}
                            onChange={(e) => handleFilterChange("clientSearch", e.target.value)}
                            className="h-7 text-xs"
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        <div className="max-h-48 overflow-y-auto">
                          <div
                            className={`px-2 py-1 text-xs cursor-pointer hover:bg-gray-100 ${filters.client === "All" ? "bg-gray-100" : ""}`}
                            onClick={() => {
                              handleFilterChange("client", "All");
                              handleFilterChange("clientSearch", "");
                              setClientSearchMode(false);
                            }}
                          >
                            All
                          </div>
                          {clientOptions
                            .filter(opt => opt !== "All")
                            .filter(opt => opt.toLowerCase().includes(filters.clientSearch.toLowerCase()))
                            .map((option) => (
                              <div
                                key={option}
                                className={`px-2 py-1 text-xs cursor-pointer hover:bg-gray-100 ${filters.client === option ? "bg-gray-100" : ""}`}
                                onClick={() => {
                                  handleFilterChange("client", option);
                                  handleFilterChange("clientSearch", "");
                                  setClientSearchMode(false);
                                }}
                              >
                                {option}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </th>
                  {/* OPPONENT - text search */}
                  <th className="p-1 font-normal">
                    <Input
                      placeholder="search"
                      value={filters.opponent}
                      onChange={(e) => handleFilterChange("opponent", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </th>
                  {/* REF NO. - text search */}
                  {!isRunningCases && !isSessionsRoll && !isTask && !isRegistration && !isEnforcement && (
                  <th className="p-1 font-normal">
                    <Input
                      placeholder="search"
                      value={filters.reference_no}
                      onChange={(e) => handleFilterChange("reference_no", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </th>
                  )}
                  {/* FILE STAGE - dropdown */}
                  {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && (
                  <th className="p-1 font-normal">
                    <Select value={filters.file_stage} onValueChange={(value) => handleFilterChange("file_stage", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {fileStageOptions.map((option) => (
                          <SelectItem key={option} value={option}>{option === "All" ? "All" : option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* LEVEL - dropdown */}
                  {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && (
                  <th className="p-1 font-normal">
                    <Select value={filters.level} onValueChange={(value) => handleFilterChange("level", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {levelOptions.map((option) => (
                          <SelectItem key={option} value={option}>{option === "All" ? "All" : option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* CASE LEVEL - dropdown (Supreme only) */}
                  {isSupreme && (
                  <th className="p-1 font-normal">
                    <Select value={filters.level} onValueChange={(value) => handleFilterChange("level", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All</SelectItem>
                        <SelectItem value="Supreme">Supreme</SelectItem>
                        <SelectItem value="Supreme (Different Panel)">Supreme (Different Panel)</SelectItem>
                        <SelectItem value="Supreme (Dispute)">Supreme (Dispute)</SelectItem>
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* LOCATION - dropdown */}
                  {!isRunningCases && !isSupreme && !isClosed && (
                  <th className="p-1 font-normal">
                    <Select value={filters.court_location} onValueChange={(value) => handleFilterChange("court_location", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {courtLocationOptions.map((option) => (
                          <SelectItem key={option} value={option}>{option === "All" ? "All" : option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* CASE DETAILS - for Running Cases */}
                  {isRunningCases && <th className="p-1 font-normal"></th>}
                  {/* CASE NO - text search */}
                  {!isRunningCases && !isRegistration && (
                  <th className="p-1 font-normal">
                    <Input
                      placeholder="search"
                      value={filters.case_no}
                      onChange={(e) => handleFilterChange("case_no", e.target.value)}
                      className="h-8 text-xs"
                    />
                  </th>
                  )}
                  {/* STAGE|STATUS - combined for Running Cases */}
                  {isRunningCases && <th className="p-1 font-normal"></th>}
                  {/* STAGE - dropdown */}
                  {!isRunningCases && !isRegistration && !isEnforcement && !isSessionsRoll && (
                  <th className="p-1 font-normal">
                    <Select value={filters.stage} onValueChange={(value) => handleFilterChange("stage", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {stageOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* STATUS - dropdown (filtered by stage) */}
                  {!isRunningCases && !isTask && (
                  <th className="p-1 font-normal">
                    <Select value={filters.case_status} onValueChange={(value) => handleFilterChange("case_status", value)}>
                      <SelectTrigger className="h-8 text-xs font-normal text-muted-foreground">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {currentStatusOptions.map((option) => (
                          <SelectItem key={option} value={option}>{option === "All" ? "All" : option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </th>
                  )}
                  {/* UPDATE DATE - no filter */}
                  {!isTask && <th className="p-1 font-normal"></th>}
                  {/* UPDATE - label only */}
                  {!isTask && <th className="p-1 text-xs font-normal text-muted-foreground">UPDATE</th>}
                  {/* NEXT SESSION - date range filter */}
                  {!isRegistration && !isSupreme && !isEnforcement && !isClosed && <th className="p-1 font-normal relative" ref={calendarRef}>
                    <div className="flex items-center justify-center">
                      <CalendarIcon
                        className="h-5 w-5 text-muted-foreground cursor-pointer hover:text-primary"
                        onClick={() => setShowCalendar(!showCalendar)}
                      />
                    </div>
                    {/* Calendar Popup */}
                    {showCalendar && (
                      <div className="absolute top-12 right-0 z-9999 bg-white border rounded-lg shadow-lg p-4 w-80">
                        {/* Month Navigation */}
                        <div className="flex items-center justify-between mb-4">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1))}
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </Button>
                          <span className="font-medium">
                            {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1))}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>

                        {/* Day Headers */}
                        <div className="grid grid-cols-7 gap-1 mb-2">
                          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                            <div key={day} className="text-center text-xs font-medium text-muted-foreground py-1">
                              {day}
                            </div>
                          ))}
                        </div>

                        {/* Calendar Days */}
                        <div className="grid grid-cols-7 gap-1">
                          {getDaysInMonth(calendarMonth).map((date, idx) => (
                            <div
                              key={idx}
                              className={`
                                text-center py-2 text-sm rounded cursor-pointer
                                ${!date ? 'invisible' : ''}
                                ${date && isInRange(date) ? 'bg-primary/20' : ''}
                                ${date && isStartOrEnd(date) ? 'bg-primary text-white' : ''}
                                ${date && !isInRange(date) ? 'hover:bg-muted' : ''}
                              `}
                              onClick={() => handleDateClick(date)}
                            >
                              {date?.getDate()}
                            </div>
                          ))}
                        </div>

                        {/* Helper Text */}
                        <div className="mt-3 text-xs text-muted-foreground text-center">
                          {selectingStart ? 'Select start date' : 'Select end date'}
                        </div>
                      </div>
                    )}
                  </th>}
                  {/* FOLLOW DATE - no filter */}
                  {!isRegistration && !isSupreme && !isSessionsRoll && !isEnforcement && !isRunningCases && !isClosed && <th className="p-1 font-normal"></th>}
                  {/* NOTE - no filter */}
                  {!isRunningCases && !isClosed && <th className="p-1 font-normal"></th>}
                  {(isRegistration || isEnforcement) && <th className="p-1 font-normal"></th>}
                  {(isRegistration || isEnforcement) && <th className="p-1 font-normal"></th>}
                  {isClosed && <th className="p-1 font-normal"></th>}
                  {isClosed && <th className="p-1 font-normal"></th>}
                </tr>
                )}
              </thead>
              <tbody>
                {paginatedCases.map((caseItem) => (
                  <tr key={caseItem.id} className="border-b [&>td]:py-4">
                    <td className="p-2">
                      <span
                        className="text-primary hover:underline cursor-pointer font-medium"
                        onClick={() => navigate(`/litigation/${caseItem.id}?tab=general`)}
                      >
                        {caseItem.file_no}
                      </span>
                    </td>
                    <td className="p-2">{caseItem.client}</td>
                    <td className="p-2">{caseItem.opponent}</td>
                    {!isRunningCases && !isSessionsRoll && !isTask && !isRegistration && !isEnforcement && <td className="p-2">{caseItem.reference_no || "-"}</td>}
                    {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && <td className="p-2">{caseItem.file_stage || "-"}</td>}
                    {!isRunningCases && !isSupreme && !isEnforcement && !isClosed && <td className="p-2">{caseItem.level}</td>}
                    {!isRunningCases && isSupreme && <td className="p-2">{caseItem.level}</td>}
                    {!isRunningCases && !isSupreme && !isClosed && <td className="p-2">{caseItem.court_location}</td>}
                    {isRunningCases && (
                      <td className="p-2">
                        <div className="text-xs">{caseItem.file_stage || "-"}</div>
                        <div className="text-xs">{caseItem.court_location || "-"}</div>
                        <div className="text-xs">{caseItem.level || "-"}</div>
                        <div className="text-xs font-medium">{caseItem.case_no || "-"}</div>
                      </td>
                    )}
                    {!isRunningCases && !isRegistration && <td className="p-2">{caseItem.case_no}</td>}
                    {isRunningCases && (
                      <td className="p-2">
                        <div>{stageOptions.find(o => o.value === caseItem.stage)?.label || caseItem.stage}</div>
                        <div className="text-muted-foreground">{caseItem.case_status || "-"}</div>
                      </td>
                    )}
                    {!isRunningCases && !isRegistration && !isEnforcement && !isSessionsRoll && <td className="p-2">{stageOptions.find(o => o.value === caseItem.stage)?.label || caseItem.stage}</td>}
                    {!isRunningCases && !isTask && <td className="p-2">{caseItem.case_status || "-"}</td>}
                    {!isTask && <td className="p-2">{caseItem.update_date}</td>}
                    {!isTask && (
                    <td className="p-2">
                      <span className="text-xs text-muted-foreground">
                        {caseItem.history && caseItem.history.length > 0
                          ? caseItem.history[caseItem.history.length - 1].update_notes || "-"
                          : "-"}
                      </span>
                    </td>
                    )}
                    {!isRegistration && !isSupreme && !isEnforcement && !isClosed && <td className="p-2">{caseItem.next_date}</td>}
                    {!isRegistration && !isSupreme && !isSessionsRoll && !isEnforcement && !isRunningCases && !isClosed && <td className="p-2">{caseItem.follow_date || "-"}</td>}
                    {!isRunningCases && !isClosed && (
                    <td className="p-2">
                      <span className="text-xs text-muted-foreground">
                        {caseItem.note || "-"}
                      </span>
                    </td>
                    )}
                    {(isRegistration || isEnforcement) && <td className="p-2">{caseItem.follow_date || "-"}</td>}
                    {(isRegistration || isEnforcement) && <td className="p-2">{caseItem.task || "-"}</td>}
                    {isClosed && <td className="p-2">{caseItem.close_date || "-"}</td>}
                    {isClosed && <td className="p-2">{caseItem.close_reason || "-"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Info & Controls */}
          <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <p className="text-sm text-muted-foreground">
              Showing {((currentPage - 1) * rowsPerPage) + 1} to {Math.min(currentPage * rowsPerPage, filteredCases.length)} of {filteredCases.length} entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </Button>
              <span className="text-sm px-2">
                Page {currentPage} of {totalPages || 1}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage >= totalPages}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
