import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CreditCard,
  FilePen,
  FilePlus2,
  FileText,
  Folder,
  Gavel,
  IdCard,
  ImagePlus,
  Info,
  Keyboard,
  Landmark,
  Lightbulb,
  Mail,
  MessageCircle,
  Network,
  Pencil,
  RefreshCw,
  Scale,
  Search,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DateField from "@/components/shared/DateField";
import PaperDownload from "@/components/shared/PaperDownload";
import FileDrop from "@/components/shared/FileDrop";
import { Loader } from "@/components/shared/Loader";
import StepTracker from "@/components/shared/StepTracker";
import DuplicateNotice from "@/components/shared/DuplicateNotice";
import { notify } from "@/lib/api/notice";
import { takeHandOver } from "@/lib/smartAdd";
import { RECEIVING_BANKS } from "@/lib/constants";
import {
  BRANCHES,
  CLIENT_DOCUMENTS,
  CLIENT_TYPES,
  CONTRACT_TYPES,
  LANGUAGES,
  OTHER_DOCUMENT,
  READABLE,
  clientsApi,
  firmAccounts,
} from "@/lib/api/modules/clients";
import { cn } from "@/lib/utils";
import { confirmAction } from "@/lib/confirm";
import { LoadError } from "@/components/shared/TableStates";

/**
 * Add New Client - the client's Clients sheets 3 to 9: six steps, each
 * saying where it stands (Completed, In Progress, Not Started).
 *
 *   1 Conflict of Interest Check   names and reference number, checked
 *                                  against the clients on record first;
 *                                  only one result state is shown
 *   2 Documents                    the papers the client type requires,
 *                                  each card opening the file picker at
 *                                  once; a CR, POA, ID card or passport is
 *                                  read into the fields that follow
 *   3 Client Information           basic, communication, notifications
 *   4 Billing, Tax & Bank Details
 *   5 Contracts
 *   6 Power of Attorney            then Finish
 *
 * With `clientId` it is the client's own page: the same six steps as tabs,
 * each saved on its own, papers filed the moment they are chosen.
 */

const STEPS = [
  { key: "conflict", label: "Conflict of Interest Check", icon: Scale },
  { key: "documents", label: "Documents", icon: FileText },
  { key: "information", label: "Client Information", icon: IdCard },
  { key: "billing", label: "Billing, Tax & Bank Details", icon: CreditCard },
  { key: "contracts", label: "Contracts", icon: FilePen },
  { key: "poa", label: "Power of Attorney", icon: Gavel },
];
const STEP_WORDS = { complete: "Completed", progress: "In Progress", todo: "Not Started" };
const TYPE_ICON = { Individual: UserRound, Company: Building2, "Other Entity": Network };

/** Today in the user's own time zone (not UTC, which is a day behind before 4 a.m. in Oman). */
const today = () => {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
};
const longDate = (iso) =>
  iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";
const sizeText = (bytes) => (bytes > 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB");

const EMPTY = {
  type: "Individual",
  registrationDate: today(),
  nameAr: "",
  nameEn: "",
  referenceNo: "",
  referenceExpiry: "",
  languages: [],
  emails: [],
  phones: [],
  notifyEmail: true,
  notifyWhatsapp: true,
  vatRegistered: null,
  vatNo: "",
  vatExpiry: "",
  tin: "",
  tinExpiry: "",
  firmBankAccountId: null,
  bankName: "",
  accountNo: "",
  iban: "",
  accountWithIban: "",
  swift: "",
  // Invoice Payment Terms (Days): each invoice is due this many days after its date.
  paymentTermsDays: "",
  contractType: "",
  contract: { name: "", contractNo: "", signingDate: "", effectiveDate: "", expiryDate: "", renewalType: "", paymentTerms: "" },
  poaStatus: "",
  poaNo: "",
  poaExpiry: "",
  poaBranch: "",
};

/** The form's values out of a saved client. */
const fromClient = (client) => ({
  ...EMPTY,
  ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, client[key] ?? EMPTY[key]])),
  contract: EMPTY.contract,
});

const FIELD_LABELS = {
  type: "Client Type",
  nameAr: "Client Name (Arabic)",
  nameEn: "Client Name (English)",
  referenceNo: "Reference No.",
  referenceExpiry: "Reference Expiry Date",
  registrationDate: "Date of Registration",
  emails: "Email Address(es)",
  phones: "Phone Number(s)",
  tin: "Client Tax Identification Number (TIN)",
  poaNo: "POA No.",
  poaExpiry: "POA Expiry Date",
  poaBranch: "Branch",
  poaStatus: "Power of Attorney Status",
  paymentTermsDays: "Invoice Payment Terms (Days)",
};

/** "13 Jan 2027": today plus the payment terms. */
const dueFromToday = (days) => {
  const due = new Date();
  due.setDate(due.getDate() + Number(days || 0));
  return due.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const isBlank = (value) => value === "" || value === null || value === undefined || (Array.isArray(value) && value.length === 0);

/** What each step still needs before it is done (the sheets' * fields). */
function missingIn(step, values, conflict, contracts = []) {
  const need = [];
  const want = (key, when = true) => when && isBlank(values[key]) && need.push(key);
  if (step === "conflict") {
    // A possible conflict lets the client be added once it has been seen: it
    // then goes to an authorised lawyer for review (Part II 7).
    const seen = conflict?.result === "previous" && conflict?.acknowledged;
    if (conflict?.result !== "none" && conflict?.result !== "skipped" && !seen) need.push("conflict");
  }
  if (step === "documents") want("type");
  if (step === "information") {
    want("type");
    want("nameAr");
    want("referenceNo");
    want("languages");
    want("poaNo", values.poaStatus !== "Not Available");
  }
  if (step === "billing") {
    if (values.vatRegistered === null) need.push("vatRegistered");
    want("vatNo", values.vatRegistered === true);
    want("vatExpiry", values.vatRegistered === true);
    want("tin", values.type !== "Individual");
    want("tinExpiry", values.type !== "Individual");
    want("firmBankAccountId");
    ["bankName", "accountNo", "iban", "accountWithIban", "swift"].forEach((key) => want(key));
  }
  if (step === "contracts") {
    want("contractType");
    // A client who already has a contract need not add another.
    if (!contracts.length && values.contractType && values.contractType !== "No Contract Currently" && isBlank(values.contract?.name)) need.push("contract.name");
  }
  if (step === "poa") {
    want("poaStatus");
    ["poaNo", "poaExpiry", "poaBranch"].forEach((key) => want(key, values.poaStatus === "Available"));
  }
  return need;
}

/* ------------------------------------------------------------------ parts */

function Field({ label, required, error, children, hint, className }) {
  return (
    <div className={cn("form-field min-w-0 space-y-1.5", className)}>
      <label className="block text-sm font-semibold text-primary">
        {label}
        {required && <span className="ms-0.5 text-red-600">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-primary/60">{hint}</p>}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function Block({ title, note, icon, children }) {
  const Icon = icon;
  return (
    <section className="overflow-hidden rounded-xl border border-container-border bg-card">
      <div className="flex items-start gap-3 bg-blue-50/70 px-4 py-2.5">
        {Icon && <Icon className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.6} aria-hidden="true" />}
        <div>
          <h4 className="font-bold text-primary">{title}</h4>
          {note && <p className="text-xs text-primary/70">{note}</p>}
        </div>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function StepHead({ icon, title, note, aside }) {
  const Icon = icon;
  return (
    <div className="flex flex-wrap items-start gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
        <Icon className="size-6" strokeWidth={1.6} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-xl font-bold text-primary">{title}</h3>
        {note && <p className="text-sm text-primary/75">{note}</p>}
      </div>
      {aside}
    </div>
  );
}

/** A choice drawn as the sheets draw it: a row of radio cards. */
function RadioCards({ label, required, value, options, onChange, error, icons = {} }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {label && (
        <span className="me-2 text-sm font-semibold text-primary">
          {label}
          {required && <span className="ms-0.5 text-red-600">*</span>}
        </span>
      )}
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-3">
        {options.map((option) => {
          const on = value === option.value;
          const Icon = icons[option.value];
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex min-w-36 items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-blue-500 bg-blue-50 text-primary" : "border-container-border bg-card text-primary/85 hover:bg-slate-50"
              )}
            >
              <span aria-hidden="true" className={cn("flex size-[18px] items-center justify-center rounded-full border-2", on ? "border-blue-600" : "border-slate-400")}>
                {on && <span className="size-2 rounded-full bg-blue-600" />}
              </span>
              {Icon && <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />}
              {option.label}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="field-error w-full">{error}</p>}
    </div>
  );
}

/** Several values in one box, each a chip (emails, phone numbers, languages). */
function ChipsField({ id, values, onChange, options, placeholder, invalid, dir }) {
  const [draft, setDraft] = useState("");
  const add = (value) => {
    const text = String(value || "").trim();
    if (text && !values.includes(text)) onChange([...values, text]);
    setDraft("");
  };
  return (
    <div
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 rounded-field border border-field-border bg-card px-2 py-1 focus-within:border-[var(--focus-navy)] focus-within:shadow-[var(--focus-ring)]",
        invalid && "border-red-500"
      )}
    >
      {values.map((value) => (
        <span key={value} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-sm font-medium text-primary" dir={dir}>
          {value}
          <button type="button" onClick={() => onChange(values.filter((one) => one !== value))} className="rounded text-primary/60 hover:text-primary">
            <X className="size-3.5" aria-hidden="true" />
            <span className="sr-only">Remove {value}</span>
          </button>
        </span>
      ))}
      {options ? (
        <Select value="" onValueChange={add}>
          <SelectTrigger id={id} className="h-7 min-w-32 flex-1 border-0 shadow-none focus-visible:shadow-none">
            <SelectValue placeholder={values.length ? "Add" : placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.filter((option) => !values.includes(option)).map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add(draft);
            }
          }}
          onBlur={() => add(draft)}
          placeholder={values.length ? "" : placeholder}
          className="h-7 min-w-32 flex-1 bg-transparent px-1 text-sm text-primary outline-none placeholder:text-muted-foreground"
        />
      )}
    </div>
  );
}

function Choose({ id, value, onChange, options, placeholder = "Please select", invalid, disabled }) {
  return (
    <Select value={value ? String(value) : ""} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} aria-invalid={invalid || undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={String(option.value ?? option)} value={String(option.value ?? option)}>
            {option.label ?? option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** What the conflict of interest check is run on: the names and every identifier entered so far (Part II 7). */
const checkBody = (values, exceptId = null) => ({
  nameAr: values.nameAr || null,
  nameEn: values.nameEn || null,
  reference: values.referenceNo || null,
  vatNo: values.vatNo || null,
  tin: values.tin || null,
  emails: (values.emails || []).filter(Boolean),
  phones: (values.phones || []).filter(Boolean),
  exceptId,
});
const matchKey = (one) => one.kind + ":" + one.id + ":" + one.name;

/* ------------------------------------------------------------------ the form */

export default function ClientForm({ clientId = null, initialStep = null, framed = false, headless = false, onClose, onSaved }) {
  const editing = clientId != null;
  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(editing);
  // The record could not be read: the form is not shown empty in its place,
  // where saving would write blanks over the client (Part I 4.2).
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [values, setValues] = useState(EMPTY);
  const [step, setStep] = useState(initialStep && STEPS.some((one) => one.key === initialStep) ? initialStep : editing ? "information" : "conflict");
  const [done, setDone] = useState(() => new Set());
  const [tried, setTried] = useState(new Set());
  const [conflict, setConflict] = useState(null); // { result, client?, checking }
  const [papers, setPapers] = useState([]); // chosen while adding: { id, file, card, status, read }
  const [readFrom, setReadFrom] = useState({}); // field -> file name it was read from
  const [accounts, setAccounts] = useState([]);
  const [busy, setBusy] = useState("");
  const [docSearch, setDocSearch] = useState("");

  useEffect(() => {
    firmAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    if (!editing) return;
    let live = true;
    clientsApi
      .get(clientId)
      .then((found) => {
        if (!live) return;
        setClient(found);
        setValues(fromClient(found));
        setConflict({ result: "skipped" });
        setDone(new Set(STEPS.map((one) => one.key)));
      })
      .catch(() => live && setLoadFailed(true))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [clientId, editing, loadAttempt]);

  // The latest values and what papers filled, for reading papers one after another.
  const valuesRef = useRef(values);
  const readFromRef = useRef(readFrom);
  useEffect(() => {
    valuesRef.current = values;
  }, [values]);
  const set = (key, value) => setValues((prev) => ({ ...prev, [key]: value }));
  const setContract = (key, value) => setValues((prev) => ({ ...prev, contract: { ...prev.contract, [key]: value } }));
  const missing = useMemo(() => Object.fromEntries(STEPS.map((one) => [one.key, missingIn(one.key, values, conflict, client?.contracts)])), [values, conflict, client]);
  const errorOf = (stepKey, key) => (tried.has(stepKey) && missing[stepKey].includes(key) ? "Required field" : "");

  const states = Object.fromEntries(
    STEPS.map((one) => [one.key, one.key === step ? "progress" : done.has(one.key) && !missing[one.key].length ? "complete" : "todo"])
  );
  const index = STEPS.findIndex((one) => one.key === step);
  const canOpen = (key) => editing || STEPS.findIndex((one) => one.key === key) <= Math.max(index, ...[...done].map((d) => STEPS.findIndex((one) => one.key === d) + 1));

  const goNext = () => {
    setTried((prev) => new Set(prev).add(step));
    if (missing[step].length) {
      notify("Fill in the required fields marked in red.");
      return false;
    }
    setDone((prev) => new Set(prev).add(step));
    if (index < STEPS.length - 1) setStep(STEPS[index + 1].key);
    return true;
  };

  /* -------------------------------------------- step 1: conflict check */
  const runCheck = async () => {
    const values = valuesRef.current;
    if (!values.nameAr.trim() && !values.nameEn.trim() && !values.referenceNo.trim()) {
      setTried((prev) => new Set(prev).add("conflict"));
      notify("Enter the client's name or reference number to check.");
      return;
    }
    setConflict({ checking: true });
    try {
      const answer = await clientsApi.conflictCheck(checkBody(values, clientId));
      setConflict(answer);
    } catch (error) {
      setConflict({ result: "error", message: error?.message });
    }
  };

  /* -------------------------------------------- step 2: papers */
  const cards = [...(CLIENT_DOCUMENTS[values.type] || []), OTHER_DOCUMENT];
  const filed = editing ? client?.documents || [] : [];
  const listed = [
    ...filed.map((doc) => ({ id: "f" + doc.id, name: doc.fileName, type: doc.type, at: doc.uploadedAt, size: doc.fileSize, status: "Filed", doc })),
    ...papers.map((paper) => ({
      id: paper.id,
      name: paper.file.name,
      type: paper.card.type,
      at: paper.at,
      size: paper.file.size,
      status: paper.status === "reading" ? "Reading…" : paper.status === "failed" ? "Not read" : paper.read ? "Read" : "Uploaded",
      paper,
    })),
  ].filter((row) => !docSearch || (row.name + " " + row.type).toLowerCase().includes(docSearch.toLowerCase()));
  /** The copy behind a row: one on file, or the file just chosen. */
  const copyIn = (row) => (row.doc?.downloadPath ? row.doc : row.paper?.url ? { fileUrl: row.paper.url, fileName: row.name } : null);
  /** The latest copy of a paper of these types, for the download beside its number. */
  const copyOf = (...types) => {
    const chosen = papers.findLast((paper) => types.includes(paper.card.type));
    if (chosen) return { fileUrl: chosen.url, fileName: chosen.file.name };
    return [...filed].sort((a, b) => b.id - a.id).find((doc) => types.includes(doc.type) && doc.downloadPath) || null;
  };
  const requiredCards = cards.filter((card) => card.required);
  const hasCard = (card) =>
    filed.some((doc) => doc.type === card.type || (card.type === "Identity Card" && doc.type === "Passport")) || papers.some((paper) => paper.card.key === card.key);
  const requiredDone = requiredCards.filter(hasCard).length;

  /** The reading put into the form: a field empty, or filled by an earlier reading. */
  const applyReading = (fields, fileName) => {
    // Worked out against the latest values (several papers may be read one
    // after another), not inside the state update, so the caller knows at
    // once what changed.
    const prev = valuesRef.current;
    const next = { ...prev };
    const changed = [];
    Object.entries(fields || {}).forEach(([key, read]) => {
      if (!(key in EMPTY) || read?.value === undefined || read.value === null || read.value === "") return;
      if (isBlank(prev[key]) || readFromRef.current[key]) {
        next[key] = read.value;
        changed.push(key);
      }
    });
    valuesRef.current = next;
    readFromRef.current = { ...readFromRef.current, ...Object.fromEntries(changed.map((key) => [key, fileName])) };
    setValues(next);
    setReadFrom(readFromRef.current);
    return changed;
  };

  const take = async (files, card) => {
    for (const file of files) {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        notify(file.name + ": only PDF, JPG, JPEG or PNG files up to 10 MB can be uploaded.");
        continue;
      }
      const id = "p" + Math.random().toString(36).slice(2);
      const readable = READABLE[card.key];
      const entry = { id, file, url: URL.createObjectURL(file), card, at: new Date().toISOString(), status: readable ? "reading" : "ready", read: null };
      if (editing) {
        try {
          await clientsApi.uploadDocument(clientId, { type: card.type, file });
          setClient(await clientsApi.get(clientId));
        } catch (error) {
          notify(error?.message || "The document could not be filed.");
        }
      } else {
        setPapers((prev) => [...prev, entry]);
      }
      if (!readable) continue;
      try {
        const read = await clientsApi.readPaper(file, readable);
        const changed = applyReading(read.fields, file.name);
        if (!editing) setPapers((prev) => prev.map((one) => (one.id === id ? { ...one, status: "ready", read: changed } : one)));
        if (changed.length) notify("Read from " + file.name + ": " + changed.map((key) => FIELD_LABELS[key] || key).join(", ") + ".", "success");
        // A paper that names the client or gives its number is checked
        // against the clients on record again: the check in step 1 only saw
        // what was typed there.
        const named = ["referenceNo", "nameAr", "nameEn"].filter((key) => changed.includes(key));
        if (!editing && named.length) {
          const value = (key) => valuesRef.current[key] || null;
          try {
            const again = await clientsApi.conflictCheck({ nameAr: value("nameAr"), nameEn: value("nameEn"), reference: value("referenceNo") });
            if (again.result !== "none") {
              setConflict(again);
              setDone(new Set());
              setStep("conflict");
              notify("The document shows a client already on record. Review the conflict of interest check before going on.");
            }
          } catch {
            // The check could not be run again: the one in step 1 stands.
          }
        }
      } catch (error) {
        if (!editing) setPapers((prev) => prev.map((one) => (one.id === id ? { ...one, status: "failed" } : one)));
        notify(error?.message || "The document could not be read. Fill the fields in by hand.", "warning");
      }
    }
  };

  // Papers dropped into Smart Add for a new client: the client type they
  // show (a CR - a company), each filed on its card and read into the
  // fields, and then the conflict of interest check run on what they say.
  const handedOver = useRef(false);
  useEffect(() => {
    if (editing || handedOver.current) return;
    handedOver.current = true;
    const papers = takeHandOver("client");
    if (!papers?.length) return;
    const identity = (kind) => ["civilId", "passport", "identity"].includes(kind);
    const type = papers.some((one) => one.kind === "cr") ? "Company" : papers.every((one) => identity(one.kind) || !one.kind) ? "Individual" : valuesRef.current.type;
    valuesRef.current = { ...valuesRef.current, type };
    setValues(valuesRef.current);
    const cardFor = (kind) =>
      CLIENT_DOCUMENTS[type].find((card) => card.key === (identity(kind) ? "identity" : kind)) || OTHER_DOCUMENT;
    (async () => {
      for (const one of papers) await take([one.file], cardFor(one.kind));
      await runCheck();
    })();
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeRow = async (row) => {
    if (row.paper) setPapers((prev) => prev.filter((one) => one.id !== row.paper.id));
    if (row.doc && editing) {
      const yes = await confirmAction({
        title: "Delete this document?",
        message: (row.doc.fileName || "The document") + " will be removed from the client's record.",
        confirmLabel: "Delete Document",
      });
      if (!yes) return;
      try {
        await clientsApi.deleteDocument(clientId, row.doc.id);
        setClient(await clientsApi.get(clientId));
      } catch (error) {
        notify(error?.message || "The document could not be removed.");
      }
    }
  };

  /* -------------------------------------------- saving */
  const payload = () => {
    const body = { ...values };
    if (body.contractType === "No Contract Currently" || !body.contract?.name) body.contract = null;
    Object.keys(body).forEach((key) => {
      if (body[key] === "") body[key] = null;
    });
    if (body.paymentTermsDays != null) body.paymentTermsDays = Number(body.paymentTermsDays);
    if (body.contract) body.contract = Object.fromEntries(Object.entries(body.contract).map(([key, value]) => [key, value === "" ? null : value]));
    body.conflictCheck = conflict?.result
      ? { result: conflict.result, acknowledged: Boolean(conflict.acknowledged), checkedAt: new Date().toISOString() }
      : null;
    return body;
  };

  const finish = async () => {
    const open = STEPS.find((one) => missingIn(one.key, values, conflict).length);
    if (open) {
      setTried(new Set(STEPS.map((one) => one.key)));
      setStep(open.key);
      notify("Fill in the required fields marked in red.");
      return;
    }
    setBusy("saving");
    // Checked once more on everything entered - a VAT number, email or phone
    // typed after step 1 may match too. Anything not yet seen is shown first.
    try {
      const answer = await clientsApi.conflictCheck(checkBody(values));
      const seen = new Set(conflict?.acknowledged ? (conflict.matches || []).map(matchKey) : []);
      if (answer.result !== "none" && answer.matches.some((one) => !seen.has(matchKey(one)))) {
        setConflict(answer);
        setStep("conflict");
        notify("Possible duplicate or conflict of interest found. Review the matches before saving.");
        setBusy("");
        return;
      }
    } catch {
      // The server checks again on saving.
    }
    try {
      const created = await clientsApi.create(payload());
      for (const paper of papers) {
        try {
          await clientsApi.uploadDocument(created.id, { type: paper.card.type, file: paper.file });
        } catch {
          notify(paper.file.name + " could not be filed. Upload it again on the client's page.", "warning");
        }
      }
      notify(
        "Client " + created.clientNo + " - " + created.name + " was added." +
          (conflict?.acknowledged ? " The possible conflict was sent to an authorised lawyer for review." : ""),
        "success"
      );
      onSaved?.(created);
    } catch (error) {
      const lines = Object.entries(error?.errors || {}).map(([key, messages]) => (FIELD_LABELS[key] || key) + ": " + [].concat(messages)[0]);
      notify(lines.length ? "Please correct the following and try again:" : error?.message || "The client could not be saved.", "error", { lines });
    } finally {
      setBusy("");
    }
  };

  /** On the client's page: the step's own fields saved. */
  const STEP_FIELDS = {
    information: ["type", "registrationDate", "nameAr", "nameEn", "referenceNo", "referenceExpiry", "poaNo", "poaExpiry", "languages", "emails", "phones", "notifyEmail", "notifyWhatsapp"],
    billing: ["vatRegistered", "vatNo", "vatExpiry", "tin", "tinExpiry", "paymentTermsDays", "firmBankAccountId", "bankName", "accountNo", "iban", "accountWithIban", "swift"],
    contracts: ["contractType"],
    poa: ["poaStatus", "poaNo", "poaExpiry", "poaBranch"],
    documents: ["type"],
  };
  const saveStep = async () => {
    setTried((prev) => new Set(prev).add(step));
    if (missing[step].length) {
      notify("Fill in the required fields marked in red.");
      return;
    }
    const all = payload();
    const body = Object.fromEntries((STEP_FIELDS[step] || []).map((key) => [key, all[key]]));
    setBusy("saving");
    try {
      if (step === "contracts" && all.contract?.name) {
        await clientsApi.addContract(clientId, all.contract);
        setValues((prev) => ({ ...prev, contract: EMPTY.contract }));
      }
      const saved = await clientsApi.update(clientId, body);
      setClient(saved);
      notify("Changes saved.", "success");
      onSaved?.(saved);
    } catch (error) {
      const lines = Object.entries(error?.errors || {}).map(([key, messages]) => (FIELD_LABELS[key] || key) + ": " + [].concat(messages)[0]);
      notify(lines.length ? "Please correct the following and try again:" : error?.message || "The changes could not be saved.", "error", { lines });
    } finally {
      setBusy("");
    }
  };

  const setStatus = async (status) => {
    setBusy("saving");
    try {
      const saved = await clientsApi.update(clientId, { status });
      setClient(saved);
      notify(status === "Inactive" ? "The client is now inactive." : "The client is active again.", "success");
      onSaved?.(saved);
    } catch (error) {
      notify(error?.message || "The status could not be changed.");
    } finally {
      setBusy("");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader size={36} label="Loading the client" />
      </div>
    );
  }
  if (loadFailed) {
    return (
      <LoadError
        label="the client"
        onRetry={() => {
          setLoadFailed(false);
          setLoading(true);
          setLoadAttempt((n) => n + 1);
        }}
      />
    );
  }

  const fromPaper = (key) =>
    readFrom[key] ? (
      <span className="ms-2 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700" title={"Read from " + readFrom[key]}>
        <FileText className="size-3" aria-hidden="true" />
        From document
      </span>
    ) : null;

  const account = accounts.find((one) => String(one.id) === String(values.firmBankAccountId));

  return (
    <div className="space-y-5">
      {/* Head: the way back, what this is. On the client's own page the page
          above says all of it (headless), as Employee Profile does. */}
      {!headless && (
      <div className="flex flex-wrap items-center gap-3">
        {/* In a window, the window's own close is the way back. */}
        {!framed && (
          <>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-primary hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-5 rtl:rotate-180" aria-hidden="true" />
              <span className="sr-only">Back to clients</span>
            </button>
            <span aria-hidden="true" className="h-8 w-px bg-container-border" />
          </>
        )}
        {!framed && <UserPlus className="size-6 text-primary" strokeWidth={1.6} aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          {!framed && <h2 className="text-xl font-bold text-primary">{editing ? client?.name || "Client" : "Add New Client"}</h2>}
          {/* In the Add New Client window its title bar says this already. */}
          {!(framed && !editing) && (
            <p className="text-sm text-primary/70">
              {editing ? client?.clientNo + " · " + client?.type + " · " + client?.status : "Create a new client profile."}
            </p>
          )}
        </div>
        {editing && client && (
          <Button type="button" variant="cancel" disabled={Boolean(busy)} onClick={() => setStatus(client.status === "Active" ? "Inactive" : "Active")}>
            {client.status === "Active" ? "Make Inactive" : "Make Active"}
          </Button>
        )}
      </div>
      )}

      <StepTracker steps={STEPS} active={step} states={states} words={STEP_WORDS} details={{}} canOpen={canOpen} onSelect={setStep} label="Add client steps" />

      <div className="space-y-5 rounded-xl border border-container-border bg-card p-4 sm:p-6">
        {/* ------------------------------------------------ 1. conflict */}
        {step === "conflict" && (
          <div className="space-y-5">
            <h3 className="flex items-center gap-2.5 border-s-4 border-emerald-600 ps-3 text-xl font-bold text-primary">
              <Scale className="size-6" strokeWidth={1.6} aria-hidden="true" />
              Conflict of Interest Check
            </h3>
            <div className="space-y-2 rounded-xl border border-container-border p-4">
              <div className="form-grid items-end">
                <Field label="Client Name (Arabic)">
                  <Input dir="rtl" value={values.nameAr} onChange={(e) => set("nameAr", e.target.value)} placeholder="أدخل الاسم بالعربية" />
                </Field>
                <Field label="Client Name (English)">
                  <Input value={values.nameEn} onChange={(e) => set("nameEn", e.target.value)} placeholder="Enter name in English" />
                </Field>
                <Field label="Reference Number">
                  <Input value={values.referenceNo} onChange={(e) => set("referenceNo", e.target.value)} placeholder="CR No. or Civil ID" className="numeric-value" />
                </Field>
                <Button type="button" onClick={runCheck} disabled={conflict?.checking} className="h-9 min-w-32 justify-self-start">
                  {conflict?.checking ? <Loader size={16} label="Checking" /> : <Search aria-hidden="true" />}
                  Check
                </Button>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-primary/70">
                <Info className="size-3.5" aria-hidden="true" />
                The names entered here are saved and carried into Client Information.
              </p>
            </div>

            {/* After the check: one state only. */}
            {conflict?.result === "error" && (
              <ResultCard
                tone="red"
                icon={X}
                title="Unable to Verify"
                condition="The verification service returns an error or no response."
                body="The check could not be completed. The names and reference number you entered are kept. The client cannot proceed until the check is done."
                actions={
                  <>
                    <Button type="button" onClick={runCheck}>
                      <RefreshCw aria-hidden="true" />
                      Retry Check
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setConflict(null)}>
                      <Pencil aria-hidden="true" />
                      Edit Details
                    </Button>
                  </>
                }
              />
            )}
            {conflict?.result === "none" && (
              <ResultCard
                tone="green"
                icon={Check}
                title="No Match Found"
                condition="No existing client or adverse-party match is found."
                body="The required uploads now follow, by client type: CR + Power of Attorney for a company; National ID or Passport + Power of Attorney for an individual."
                actions={
                  <>
                    <Button type="button" onClick={goNext}>
                      Continue
                      <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setDone((prev) => new Set(prev).add("conflict").add("documents"));
                        setStep("information");
                      }}
                    >
                      <Keyboard aria-hidden="true" />
                      Enter Manually
                    </Button>
                  </>
                }
              />
            )}
            {conflict?.result === "previous" && (
              <ResultCard
                tone="amber"
                icon={AlertTriangle}
                title="Possible Duplicate or Conflict of Interest"
                condition="Existing clients, or parties on clients' matters, match the names or identifiers entered (Arabic and English spellings compared)."
                body={
                  <div className="space-y-3">
                    <DuplicateNotice
                      matches={conflict.matches || []}
                      note="Open each record to check it. A client can still be added: the check is then sent to an authorised lawyer, who clears or flags it on the client's page."
                    />
                    {conflict.acknowledged && (
                      <p className="flex items-center gap-1.5 font-semibold text-amber-800">
                        <Check className="size-4" aria-hidden="true" />
                        Seen - this client will be sent for conflict review when saved.
                      </p>
                    )}
                  </div>
                }
                actions={
                  <>
                    <Button type="button" variant="cancel" onClick={() => setConflict(null)}>
                      <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
                      Back to Check
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        setConflict((prev) => ({ ...prev, acknowledged: true }));
                        setDone((prev) => new Set(prev).add("conflict"));
                        setStep("documents");
                      }}
                    >
                      Continue - Send for Lawyer Review
                      <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
                    </Button>
                  </>
                }
              />
            )}
            {conflict?.result === "adverse" && (
              <ResultCard
                tone="amber"
                icon={AlertTriangle}
                title="Adverse Party Match"
                condition="A matching party is linked to a case."
                body={
                  <p>
                    {conflict.case?.active ? "Current Adverse Party" : "Former Adverse Party"} - {conflict.case?.name} ({conflict.case?.fileNo}),{" "}
                    {conflict.case?.status}, last updated {longDate(conflict.case?.updatedAt)}.
                  </p>
                }
                actions={
                  <>
                    <Button type="button" variant="cancel" onClick={() => setConflict(null)}>
                      <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
                      Back to Check
                    </Button>
                    <Button type="button">
                      <Folder aria-hidden="true" />
                      Review Matter
                    </Button>
                  </>
                }
              />
            )}
            {tried.has("conflict") && !conflict?.result && (
              <p role="alert" className="field-error">Run the check before going on.</p>
            )}
          </div>
        )}

        {/* ------------------------------------------------ 2. documents */}
        {step === "documents" && (
          <div className="space-y-5">
            <StepHead
              icon={FileText}
              title="Documents Upload"
              note="Upload the required client documents. The required documents will be determined based on the client type selected below."
              aside={
                <div className="w-56 space-y-1.5 text-end">
                  <p className="text-sm font-bold text-primary">
                    Required Documents: {requiredDone} / {requiredCards.length}
                  </p>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: (requiredCards.length ? (requiredDone / requiredCards.length) * 100 : 0) + "%" }} />
                  </div>
                </div>
              }
            />
            <RadioCards
              label="Client Type"
              required
              value={values.type}
              icons={TYPE_ICON}
              options={CLIENT_TYPES.map((type) => ({ value: type, label: type }))}
              onChange={(type) => set("type", type)}
              error={errorOf("documents", "type")}
            />
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-blue-50/70 px-4 py-2.5 text-sm">
              <Info className="size-4 text-primary" aria-hidden="true" />
              <span className="font-bold text-primary">Required Documents for {values.type}</span>
              <span aria-hidden="true" className="h-4 w-px bg-container-border" />
              <span className="text-primary/80">Upload the following documents to complete the client profile:</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {cards.map((card) => {
                const count = filed.filter((doc) => doc.type === card.type).length + papers.filter((paper) => paper.card.key === card.key).length;
                const Icon = card.key === "photo" ? (values.type === "Individual" ? UserRound : ImagePlus) : card.key === "other" ? FilePlus2 : card.key === "bank" ? CreditCard : card.key === "poa" ? FilePen : card.key === "identity" ? IdCard : FileText;
                return (
                  <FileDrop
                    key={card.key}
                    accept={card.key === "photo" ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"}
                    multiple={card.key !== "photo"}
                    onFiles={(files) => take(files, card)}
                    label={"Upload " + card.label}
                    className="relative flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-xl border border-container-border bg-card px-3 py-4 text-center transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {({ dragging }) => (
                      <>
                        {count > 0 && (
                          <span className="absolute end-2 top-2 flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                            <CircleCheck className="size-3.5" aria-hidden="true" />
                            {count}
                          </span>
                        )}
                        <span className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
                          <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
                        </span>
                        <span className="text-sm font-bold leading-tight text-primary">{card.label}</span>
                        {card.note && <span className="text-xs text-primary/70">{card.note}</span>}
                        <span className="mt-1 flex size-7 items-center justify-center rounded-full border border-container-border text-primary">
                          {dragging ? <Upload className="size-4" aria-hidden="true" /> : <span aria-hidden="true">+</span>}
                        </span>
                      </>
                    )}
                  </FileDrop>
                );
              })}
            </div>

            <section className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h4 className="font-bold text-primary">Uploaded Documents ({listed.length})</h4>
                <div className="relative ms-auto w-64">
                  <Search className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder="Search documents..." className="ps-9" />
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-container-border">
                <table className="sheet-table w-full text-sm">
                  <thead>
                    <tr>
                      <th className="w-10">#</th>
                      <th>Document Name</th>
                      <th>Document Type</th>
                      <th>Upload Date</th>
                      <th>File Size</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listed.length ? (
                      listed.map((row, i) => (
                        <tr key={row.id}>
                          <td>{i + 1}</td>
                          <td className="max-w-64 truncate font-medium text-primary">{row.name}</td>
                          <td>{row.type}</td>
                          <td className="whitespace-nowrap">{longDate(row.at)}</td>
                          <td className="whitespace-nowrap">{sizeText(row.size || 0)}</td>
                          <td>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                                row.status === "Not read" ? "bg-amber-50 text-amber-800" : row.status === "Reading…" ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"
                              )}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap">
                            <PaperDownload paper={copyIn(row)} label={row.name} view />
                            <button type="button" onClick={() => removeRow(row)} className="rounded p-1 text-red-700 hover:bg-red-50">
                              <Trash2 className="size-4" aria-hidden="true" />
                              <span className="sr-only">Remove {row.name}</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center">
                          <FileText className="mx-auto size-9 text-primary/40" aria-hidden="true" />
                          <p className="mt-2 font-bold text-primary">No documents uploaded yet</p>
                          <p className="text-sm text-primary/70">Upload the required documents using the options above.</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="grid gap-4 rounded-xl border border-container-border bg-slate-50/60 p-4 md:grid-cols-[auto_1fr_1fr_1fr]">
              <p className="flex items-center gap-2 font-bold text-primary">
                <Lightbulb className="size-5 text-blue-600" aria-hidden="true" />
                Documents by Client Type
              </p>
              {CLIENT_TYPES.map((type) => {
                const Icon = TYPE_ICON[type];
                return (
                  <div key={type} className="space-y-1 text-sm">
                    <p className="flex items-center gap-1.5 font-bold text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                      {type}
                    </p>
                    <p className="text-primary/80">{CLIENT_DOCUMENTS[type].map((card) => card.label + (card.note ? " " + card.note : "")).join(" + ")}.</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ------------------------------------------------ 3. information */}
        {step === "information" && (
          <div className="space-y-5">
            <StepHead icon={IdCard} title="Client Information" note="Enter the client's core details, contact information, and communication preferences." />
            <Block title="Basic Information">
              <div className="form-grid">
                <Field label="Date of Registration">
                  <DateField value={values.registrationDate || ""} onChange={(e) => set("registrationDate", e.target.value)} />
                </Field>
                <Field label="Client Type" required error={errorOf("information", "type")}>
                  <Choose value={values.type} onChange={(v) => set("type", v)} options={CLIENT_TYPES} />
                </Field>
                <Field label={<>Client Name (Arabic){fromPaper("nameAr")}</>} required error={errorOf("information", "nameAr")}>
                  <Input dir="rtl" value={values.nameAr} onChange={(e) => set("nameAr", e.target.value)} placeholder="أدخل الاسم بالعربية" aria-invalid={Boolean(errorOf("information", "nameAr")) || undefined} />
                </Field>
                <Field label={<>Client Name (English){fromPaper("nameEn")}</>}>
                  <Input value={values.nameEn} onChange={(e) => set("nameEn", e.target.value)} placeholder="Enter name in English" />
                </Field>
                <Field label={<>Reference No.{fromPaper("referenceNo")}</>} required error={errorOf("information", "referenceNo")}>
                  <div className="flex gap-2">
                    <Input value={values.referenceNo} onChange={(e) => set("referenceNo", e.target.value)} placeholder="Enter reference number" className="numeric-value" aria-invalid={Boolean(errorOf("information", "referenceNo")) || undefined} />
                    <UploadButton
                      label="Upload the reference document"
                      onFiles={(files) => take(files, cards.find((card) => ["cr", "identity"].includes(card.key)) || OTHER_DOCUMENT)}
                    />
                    <PaperDownload paper={copyOf("Commercial Registration", "Identity Card", "Passport")} label="the reference document" />
                  </div>
                </Field>
                <Field label={<>Reference Expiry Date{fromPaper("referenceExpiry")}</>}>
                  <DateField value={values.referenceExpiry || ""} onChange={(e) => set("referenceExpiry", e.target.value)} />
                </Field>
                <Field label={<>POA No.{fromPaper("poaNo")}</>} required={values.poaStatus !== "Not Available"} error={errorOf("information", "poaNo")}>
                  <div className="flex gap-2">
                    <Input value={values.poaNo} onChange={(e) => set("poaNo", e.target.value)} placeholder="Enter POA number" className="numeric-value" aria-invalid={Boolean(errorOf("information", "poaNo")) || undefined} />
                    <UploadButton
                      label="Upload the power of attorney"
                      onFiles={(files) => take(files, (CLIENT_DOCUMENTS[values.type] || []).find((card) => card.key === "poa"))}
                    />
                    <PaperDownload paper={copyOf("Power of Attorney")} label="the power of attorney" />
                  </div>
                </Field>
                <Field label={<>POA Expiry Date{fromPaper("poaExpiry")}</>}>
                  <DateField value={values.poaExpiry || ""} onChange={(e) => set("poaExpiry", e.target.value)} />
                </Field>
              </div>
            </Block>
            <Block title="Communication Details">
              <div className="form-grid">
                <Field label="Communication Language(s)" required error={errorOf("information", "languages")}>
                  <ChipsField values={values.languages} onChange={(v) => set("languages", v)} options={LANGUAGES} placeholder="Select languages" invalid={Boolean(errorOf("information", "languages"))} />
                </Field>
                <Field label={<>Email Address(es){fromPaper("emails")}</>} hint="Press Enter after each address.">
                  <ChipsField values={values.emails} onChange={(v) => set("emails", v)} placeholder="client@example.com" />
                </Field>
                <Field label={<>Phone Number(s){fromPaper("phones")}</>} hint="Press Enter after each number.">
                  <ChipsField values={values.phones} onChange={(v) => set("phones", v)} placeholder="+968 9123 4567" />
                </Field>
              </div>
            </Block>
            <Block title="Notification Settings">
              <div className="grid gap-4 md:grid-cols-2 md:divide-x md:divide-container-border rtl:divide-x-reverse">
                <Toggle icon={Mail} label="Send an automatic email when updated" checked={values.notifyEmail} onChange={(v) => set("notifyEmail", v)} />
                <Toggle icon={MessageCircle} label="Send an automatic WhatsApp message when updated" checked={values.notifyWhatsapp} onChange={(v) => set("notifyWhatsapp", v)} className="md:ps-6" />
              </div>
            </Block>
          </div>
        )}

        {/* ------------------------------------------------ 4. billing */}
        {step === "billing" && (
          <div className="space-y-5">
            <StepHead icon={CreditCard} title="Billing, Tax & Bank Details" note="Provide the tax information and bank account details for invoicing and payments." />
            <Block title="Tax Information" icon={FileText}>
              <div className="space-y-4">
                <RadioCards
                  label="Is the client registered for VAT?"
                  value={values.vatRegistered}
                  options={[
                    { value: true, label: "Yes" },
                    { value: false, label: "No" },
                  ]}
                  onChange={(v) => set("vatRegistered", v)}
                  error={errorOf("billing", "vatRegistered")}
                />
                <div className="form-grid">
                  {values.vatRegistered === true && (
                    <>
                      <Field label="VAT Registration Number" required error={errorOf("billing", "vatNo")}>
                        <Input value={values.vatNo} onChange={(e) => set("vatNo", e.target.value)} placeholder="Enter VAT registration number" className="numeric-value" />
                      </Field>
                      <Field label="VAT Expiry Date" required error={errorOf("billing", "vatExpiry")}>
                        <DateField value={values.vatExpiry || ""} onChange={(e) => set("vatExpiry", e.target.value)} />
                      </Field>
                    </>
                  )}
                  <Field label="Client Tax Identification Number (TIN)" required={values.type !== "Individual"} error={errorOf("billing", "tin")}>
                    <Input value={values.tin} onChange={(e) => set("tin", e.target.value)} placeholder="Enter client tax number" className="numeric-value" />
                  </Field>
                  <Field label="TIN Expiry Date" required={values.type !== "Individual"} error={errorOf("billing", "tinExpiry")}>
                    <DateField value={values.tinExpiry || ""} onChange={(e) => set("tinExpiry", e.target.value)} />
                  </Field>
                </div>
              </div>
            </Block>
            <Block title="Billing & Payment Terms" note="The payment period agreed with the client. Each new invoice's due date is counted from it; invoices already issued keep the terms they were issued with." icon={CalendarClock}>
              <div className="form-grid">
                <Field
                  label="Invoice Payment Terms (Days)"
                  error={errorOf("billing", "paymentTermsDays")}
                  hint={
                    values.paymentTermsDays !== "" && values.paymentTermsDays != null
                      ? "An invoice dated today would be due on " + dueFromToday(values.paymentTermsDays) + "."
                      : "For example 30: an invoice is due 30 days after its date."
                  }
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={365}
                    value={values.paymentTermsDays ?? ""}
                    onChange={(e) => set("paymentTermsDays", e.target.value === "" ? "" : String(Math.min(365, Math.max(0, Math.trunc(Number(e.target.value)) || 0))))}
                    placeholder="Enter number of days"
                    className="numeric-value"
                  />
                </Field>
              </div>
            </Block>
            <Block title="Our Receiving Bank Account (for Invoice Payments)" note="This is the firm's bank account that will appear on client invoices for payment." icon={Landmark}>
              <div className="form-grid">
                <Field label="Bank Name" required error={errorOf("billing", "firmBankAccountId")}>
                  <Choose
                    value={values.firmBankAccountId}
                    onChange={(v) => set("firmBankAccountId", Number(v))}
                    options={accounts.map((one) => ({ value: one.id, label: one.bankName + " - " + one.accountNumber }))}
                    placeholder={accounts.length ? "Select bank" : "No firm accounts yet"}
                  />
                </Field>
                <Field label="Account Number">
                  <Input value={account?.accountNumber || ""} readOnly placeholder="From the bank chosen" className="numeric-value bg-disabled" />
                </Field>
                <Field label="IBAN">
                  <Input value={account?.iban || ""} readOnly placeholder="From the bank chosen" className="numeric-value bg-disabled" />
                </Field>
                <Field label="Account Number with IBAN">
                  <Input value={account ? [account.accountNumber, account.iban].filter(Boolean).join(" / ") : ""} readOnly placeholder="From the bank chosen" className="numeric-value bg-disabled" />
                </Field>
                <Field label="SWIFT / BIC Code">
                  <Input value={account?.swift || ""} readOnly placeholder="From the bank chosen" className="numeric-value bg-disabled" />
                </Field>
              </div>
            </Block>
            <Block title="Client's Bank Account Details" note="Enter the client's bank account for refunds, settlements, or other payments (if applicable)." icon={FilePen}>
              <div className="form-grid">
                <Field label="Bank Name (Client)" required error={errorOf("billing", "bankName")}>
                  <Choose value={values.bankName} onChange={(v) => set("bankName", v)} options={RECEIVING_BANKS} placeholder="Select bank" />
                </Field>
                <Field label="Account Number (Client)" required error={errorOf("billing", "accountNo")}>
                  <Input value={values.accountNo} onChange={(e) => set("accountNo", e.target.value)} placeholder="Enter account number" className="numeric-value" />
                </Field>
                <Field label="IBAN (Client)" required error={errorOf("billing", "iban")}>
                  <Input value={values.iban} onChange={(e) => set("iban", e.target.value)} placeholder="Enter IBAN number" className="numeric-value" />
                </Field>
                <Field label="Account Number with IBAN (Client)" required error={errorOf("billing", "accountWithIban")}>
                  <Input value={values.accountWithIban} onChange={(e) => set("accountWithIban", e.target.value)} placeholder="Enter account number with IBAN" className="numeric-value" />
                </Field>
                <Field label="SWIFT / BIC Code (Client)" required error={errorOf("billing", "swift")}>
                  <Input value={values.swift} onChange={(e) => set("swift", e.target.value)} placeholder="Enter SWIFT code" className="numeric-value" />
                </Field>
              </div>
            </Block>
          </div>
        )}

        {/* ------------------------------------------------ 5. contracts */}
        {step === "contracts" && (
          <div className="space-y-5">
            <StepHead icon={FilePen} title="Contracts" note="Define the type of contractual arrangement with the client." />
            <RadioCards
              label="Contract Type"
              required
              value={values.contractType}
              options={CONTRACT_TYPES.map((type) => ({ value: type, label: type }))}
              onChange={(v) => set("contractType", v)}
              error={errorOf("contracts", "contractType")}
            />
            {values.contractType && values.contractType !== "No Contract Currently" && (
              <Block title="Contract Details" icon={FileText}>
                <div className="form-grid">
                  <Field label="Contract Name" required={!editing} error={errorOf("contracts", "contract.name")}>
                    <Input value={values.contract.name} onChange={(e) => setContract("name", e.target.value)} placeholder="Enter contract name" />
                  </Field>
                  <Field label="Contract No.">
                    <Input value={values.contract.contractNo} onChange={(e) => setContract("contractNo", e.target.value)} placeholder="Enter contract number" className="numeric-value" />
                  </Field>
                  <Field label="Signing Date">
                    <DateField value={values.contract.signingDate} onChange={(e) => setContract("signingDate", e.target.value)} />
                  </Field>
                  <Field label="Effective Date">
                    <DateField value={values.contract.effectiveDate} onChange={(e) => setContract("effectiveDate", e.target.value)} />
                  </Field>
                  <Field label="Expiry Date">
                    <DateField value={values.contract.expiryDate} onChange={(e) => setContract("expiryDate", e.target.value)} />
                  </Field>
                  <Field label="Renewal Type">
                    <Input value={values.contract.renewalType} onChange={(e) => setContract("renewalType", e.target.value)} placeholder="Enter renewal type" />
                  </Field>
                  <Field label="Payment Terms">
                    <Input value={values.contract.paymentTerms} onChange={(e) => setContract("paymentTerms", e.target.value)} placeholder="Enter payment terms" />
                  </Field>
                </div>
                {editing && <p className="mt-3 text-xs text-primary/70">Save adds this contract to the client's contracts below.</p>}
              </Block>
            )}
            <section className="rounded-xl border border-container-border">
              <h4 className="flex items-center gap-2 px-4 py-3 font-bold text-primary">
                <FileText className="size-5" aria-hidden="true" />
                Contracts ({(client?.contracts || []).length + (!editing && values.contract.name ? 1 : 0)})
              </h4>
              <div className="overflow-x-auto px-4 pb-4">
                <table className="sheet-table w-full text-sm">
                  <thead>
                    <tr>
                      <th>Contract No.</th>
                      <th>Contract Name</th>
                      <th>Effective Date</th>
                      <th>Expiry Date</th>
                      <th>Status</th>
                      <th>Linked Matters</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...(client?.contracts || []),
                      ...(!editing && values.contract.name ? [{ id: "new", ...values.contract, status: "New", linkedMatters: 0 }] : []),
                    ].map((contract) => (
                      <tr key={contract.id}>
                        <td className="numeric-value">{contract.contractNo || "–"}</td>
                        <td className="font-medium text-primary">{contract.name}</td>
                        <td>{longDate(contract.effectiveDate) || "–"}</td>
                        <td>{longDate(contract.expiryDate) || "–"}</td>
                        <td>
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", contract.status === "Expired" ? "bg-slate-100 text-primary/70" : "bg-emerald-50 text-emerald-700")}>
                            {contract.status}
                          </span>
                        </td>
                        <td>{contract.linkedMatters ?? 0}</td>
                        <td className="text-center">
                          {editing && contract.id !== "new" && (
                            <button
                              type="button"
                              onClick={async () => {
                                const yes = await confirmAction({
                                  title: "Delete this contract?",
                                  message: "The contract and its details will be removed from the client's record.",
                                  confirmLabel: "Delete Contract",
                                });
                                if (!yes) return;
                                await clientsApi.deleteContract(clientId, contract.id).catch((error) => notify(error?.message));
                                setClient(await clientsApi.get(clientId));
                              }}
                              className="rounded p-1 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                              <span className="sr-only">Remove {contract.name}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!(client?.contracts || []).length && !(!editing && values.contract.name) && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-sm text-primary/70">
                          No contracts yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ------------------------------------------------ 6. power of attorney */}
        {step === "poa" && (
          <div className="space-y-5">
            <StepHead icon={Gavel} title="Power of Attorney" note="Add the client's power of attorney (if applicable)." />
            <RadioCards
              label="Power of Attorney Status"
              required
              value={values.poaStatus}
              options={[
                { value: "Available", label: "Available" },
                { value: "Not Available", label: "Not Available" },
              ]}
              onChange={(v) => set("poaStatus", v)}
              error={errorOf("poa", "poaStatus")}
            />
            {values.poaStatus === "Available" && (
              <Block title="Power of Attorney Details" icon={FileText}>
                <div className="form-grid">
                  <Field label={<>POA No.{fromPaper("poaNo")}</>} required error={errorOf("poa", "poaNo")}>
                    <div className="flex gap-2">
                      <Input value={values.poaNo} onChange={(e) => set("poaNo", e.target.value)} placeholder="Enter POA number" className="numeric-value" />
                      <PaperDownload paper={copyOf("Power of Attorney")} label="the power of attorney" view />
                    </div>
                  </Field>
                  <Field label={<>Expiry Date{fromPaper("poaExpiry")}</>} required error={errorOf("poa", "poaExpiry")}>
                    <DateField value={values.poaExpiry || ""} onChange={(e) => set("poaExpiry", e.target.value)} />
                  </Field>
                  <Field label={<>Branch{fromPaper("poaBranch")}</>} required error={errorOf("poa", "poaBranch")}>
                    <Choose value={values.poaBranch} onChange={(v) => set("poaBranch", v)} options={BRANCHES} placeholder="Select branch" />
                  </Field>
                </div>
              </Block>
            )}
          </div>
        )}

        {/* ------------------------------------------------ the way on */}
        {step !== "conflict" && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-container-border pt-4">
            {editing ? (
              <>
                <Button type="button" variant="cancel" onClick={onClose}>
                  Close
                </Button>
                {step !== "documents" && (
                  <Button type="button" onClick={saveStep} disabled={Boolean(busy)}>
                    {busy === "saving" && <Loader size={16} label="Saving" />}
                    Save
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button type="button" variant="cancel" onClick={() => setStep(STEPS[index - 1].key)} disabled={Boolean(busy)} className="min-w-36">
                  <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
                  Previous
                </Button>
                {step === "poa" ? (
                  <Button type="button" onClick={finish} disabled={Boolean(busy)} className="min-w-36">
                    {busy === "saving" ? <Loader size={16} label="Saving" /> : null}
                    Finish
                    <Check aria-hidden="true" />
                  </Button>
                ) : (
                  <Button type="button" onClick={goNext} className="min-w-36">
                    Next
                    <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ResultCard({ tone, icon, title, condition, body, actions }) {
  const Icon = icon;
  const look = {
    red: "border-red-200 bg-red-50/60",
    green: "border-emerald-200 bg-emerald-50/50",
    blue: "border-blue-200 bg-blue-50/50",
    amber: "border-amber-200 bg-amber-50/50",
  }[tone];
  const ink = { red: "text-red-700", green: "text-emerald-700", blue: "text-blue-700", amber: "text-amber-700" }[tone];
  return (
    <section role="status" className={cn("max-w-3xl space-y-3 rounded-xl border p-4", look)}>
      <h4 className={cn("flex items-center gap-2 text-lg font-bold", ink)}>
        <Icon className="size-6" aria-hidden="true" />
        {title}
      </h4>
      <p className="text-sm text-primary">
        <span className="font-semibold">Condition: </span>
        {condition}
      </p>
      <div className="rounded-lg bg-white/70 px-4 py-3 text-sm text-primary">{body}</div>
      <div className="flex flex-wrap items-center gap-3">{actions}</div>
    </section>
  );
}

function Toggle({ icon, label, checked, onChange, className }) {
  const Icon = icon;
  return (
    <label className={cn("flex items-center gap-3", className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="flex-1 text-sm font-semibold text-primary">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
      <span className="w-16 text-sm font-semibold text-primary">{checked ? "Enabled" : "Disabled"}</span>
    </label>
  );
}

function UploadButton({ label, onFiles }) {
  return (
    <FileDrop
      accept=".pdf,.jpg,.jpeg,.png"
      onFiles={onFiles}
      label={label}
      className="flex size-9 shrink-0 items-center justify-center rounded-field border border-field-border text-primary hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Upload className="size-4" aria-hidden="true" />
    </FileDrop>
  );
}
