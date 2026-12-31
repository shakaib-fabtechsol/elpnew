import { createContext, useContext, useState, useEffect } from "react";

// DATA VERSION - Change this number to clear all client localStorage data
// Just increment this number and deploy to clear data on all client browsers
const DATA_VERSION = "1.4";

// Initial mock cases data
// File number format: [Branch Prefix][Sequence] - Muscat=1x, Salalah=2x
const initialCases = [
  {
    id: 1,
    file_no: "11",
    branch: "Muscat",
    client: "ABC Holdings LLC",
    opponent: "Mohammed Al Rashid",
    reference_no: "REF-2024-001",
    file_stage: "Investment and Trade",
    court_name: "Investment and Trade",
    case_classification: "Civil",
    court_location: "Muscat",
    level: "Primary",
    case_no: "2024/001",
    status: "Active",
    stage: "Litigation",
    case_status: "Court hearing",
    update_date: "2025-01-10",
    next_date: "2025-01-15",
    client_type: "banks_finance",
    received_date: "2025-01-01",
    registration: "client",
    opponent_arabic: "",
    note: "",
    history: [
      { id: 1, update_date: "2025-01-10", update_notes: "Hearing scheduled for next week", next_date: "2025-01-15" }
    ],
  },
  {
    id: 2,
    file_no: "21",
    branch: "Salalah",
    client: "XYZ Investments",
    opponent: "Al Noor Trading LLC",
    reference_no: "REF-2024-002",
    file_stage: "Court portal (Qadha)",
    court_name: "Court Portal (Qadha)",
    case_classification: "Commercial",
    court_location: "Dhofar",
    level: "Primary",
    case_no: "2024/002",
    status: "Active",
    stage: "Registration",
    case_status: "Review documents",
    update_date: "2025-01-12",
    next_date: "2025-01-20",
    client_type: "corporate",
    received_date: "2025-01-05",
    registration: "defendant",
    opponent_arabic: "",
    note: "",
    history: [
      { id: 1, update_date: "2025-01-12", update_notes: "Documents under review by legal team", next_date: "2025-01-20" }
    ],
  },
  {
    id: 3,
    file_no: "12",
    branch: "Muscat",
    client: "Ali Mohammed",
    opponent: "Tech Solutions Co",
    reference_no: "REF-2024-003",
    file_stage: "Investment and Trade",
    court_name: "Investment and Trade",
    case_classification: "Civil",
    court_location: "Nizwa",
    level: "Appeal",
    case_no: "2024/003",
    status: "Active",
    stage: "Post Judgement",
    case_status: "Receipt of judgment",
    update_date: "2025-01-08",
    next_date: "2025-02-10",
    client_type: "individual",
    received_date: "2025-01-02",
    registration: "client",
    opponent_arabic: "",
    note: "",
    history: [
      { id: 1, update_date: "2025-01-08", update_notes: "Judgment received, preparing appeal documents", next_date: "2025-02-10" }
    ],
  },
  {
    id: 4,
    file_no: "22",
    branch: "Salalah",
    client: "Global Trade Co",
    opponent: "Hassan Enterprises",
    reference_no: "REF-2024-004",
    file_stage: "Military judiciary",
    court_name: "Military Judiciary",
    case_classification: "Criminal",
    court_location: "Muscat",
    level: "Supreme",
    case_no: "2024/004",
    status: "Active",
    stage: "Active Execution",
    case_status: "Announce Enforcement",
    update_date: "2025-01-05",
    next_date: "2025-01-25",
    client_type: "corporate",
    received_date: "2024-12-15",
    registration: "client",
    opponent_arabic: "",
    note: "",
    history: [
      { id: 1, update_date: "2025-01-05", update_notes: "Execution process initiated online", next_date: "2025-01-25" }
    ],
  },
  {
    id: 5,
    file_no: "13",
    branch: "Muscat",
    client: "Tech Ventures Ltd",
    opponent: "Digital Corp",
    reference_no: "REF-2023-005",
    file_stage: "Court portal (Qadha)",
    court_name: "Court Portal (Qadha)",
    case_classification: "Commercial",
    court_location: "Sohar",
    level: "Primary",
    case_no: "2023/015",
    status: "Closed",
    stage: "Close",
    case_status: "Closed",
    update_date: "2024-12-20",
    next_date: "-",
    client_type: "banks_finance",
    received_date: "2023-06-10",
    registration: "defendant",
    opponent_arabic: "",
    note: "",
    history: [
      { id: 1, update_date: "2024-12-20", update_notes: "Case closed - settlement reached", next_date: "-" }
    ],
  },
];

const LitigationContext = createContext();

export function LitigationProvider({ children }) {
  const [cases, setCases] = useState(() => {
    // Check version - if different, clear all litigation data
    const storedVersion = localStorage.getItem("litigation_data_version");
    if (storedVersion !== DATA_VERSION) {
      // Version mismatch - clear old data and set new version
      localStorage.removeItem("litigation_cases");
      localStorage.setItem("litigation_data_version", DATA_VERSION);
      return initialCases;
    }

    // Load from localStorage if available
    const saved = localStorage.getItem("litigation_cases");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return initialCases;
      }
    }
    return initialCases;
  });

  // Save to localStorage whenever cases change
  useEffect(() => {
    localStorage.setItem("litigation_cases", JSON.stringify(cases));
  }, [cases]);

  // Get next file number (branch-based: Muscat=1x, Salalah=2x)
  // Format: [Branch Prefix][Sequential Number per Branch]
  // Muscat: 11, 12, 13... | Salalah: 21, 22, 23...
  const getNextFileNo = (branch) => {
    const branchPrefix = branch === "muscat" ? "1" : "2";
    const branchName = branch === "muscat" ? "Muscat" : "Salalah";

    // Get all file numbers for this specific branch
    const branchCases = cases.filter((c) => c.branch === branchName);

    // Extract sequence numbers from file_no (e.g., "11" -> 1, "12" -> 2, "21" -> 1)
    const sequenceNumbers = branchCases.map((c) => {
      const fileNo = String(c.file_no);
      // Remove branch prefix to get sequence number
      if (fileNo.startsWith(branchPrefix)) {
        return parseInt(fileNo.substring(1), 10);
      }
      // Handle old format "1-10" -> extract last number
      if (fileNo.includes("-")) {
        return parseInt(fileNo.split("-")[1], 10);
      }
      return 0;
    });

    const maxSequence = sequenceNumbers.length > 0 ? Math.max(...sequenceNumbers) : 0;
    return `${branchPrefix}${maxSequence + 1}`;
  };

  // Add a new case
  const addCase = (caseData) => {
    const newId = cases.length > 0 ? Math.max(...cases.map((c) => c.id)) + 1 : 1;
    const fileNo = getNextFileNo(caseData.branch);

    const newCase = {
      id: newId,
      file_no: fileNo,
      branch: caseData.branch === "muscat" ? "Muscat" : "Salalah",
      client: caseData.client,
      opponent: caseData.opponent_english,
      opponent_arabic: caseData.opponent_arabic || "",
      file_stage: "",
      court_name: "",
      case_classification: "",
      court_location: "",
      level: "",
      case_no: "",
      status: "Active",
      stage: "Registration",
      case_status: "Review documents",
      update_date: new Date().toISOString().split("T")[0],
      next_date: "-",
      note: "",
      client_type: caseData.client_type,
      received_date: caseData.received_date,
      registration: caseData.registration,
      history: [],
    };

    setCases((prev) => [...prev, newCase]);
    return newCase;
  };

  // Update a case
  const updateCase = (id, updates) => {
    setCases((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
  };

  // Get a single case by ID
  const getCase = (id) => {
    return cases.find((c) => c.id === parseInt(id, 10));
  };

  // Add history entry to a case
  const addHistory = (id, historyEntry) => {
    setCases((prev) =>
      prev.map((c) => {
        if (c.id === parseInt(id, 10)) {
          const newHistory = [...(c.history || []), {
            ...historyEntry,
            id: Date.now(),
            created_at: new Date().toISOString(),
          }];
          return { ...c, history: newHistory };
        }
        return c;
      })
    );
  };

  return (
    <LitigationContext.Provider
      value={{
        cases,
        addCase,
        updateCase,
        getCase,
        getNextFileNo,
        addHistory,
      }}
    >
      {children}
    </LitigationContext.Provider>
  );
}

export function useLitigation() {
  const context = useContext(LitigationContext);
  if (!context) {
    throw new Error("useLitigation must be used within a LitigationProvider");
  }
  return context;
}
