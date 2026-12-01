import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Building2, CircleCheck, CloudUpload, FileText, Info, Plus, Scale, Sparkles, UserRound, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import FileDrop from "@/components/shared/FileDrop";
import { Loader } from "@/components/shared/Loader";
import { classifyPapers, handOver } from "@/lib/smartAdd";
import { cn } from "@/lib/utils";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { employeeRecords } from "@/pages/employees/employeeData";
import AddRequestDialog from "@/pages/employees/sections/AddRequestDialog";
import { useRequestRows } from "@/pages/employees/sections/RequestsHub";
import { REQUEST_TYPES } from "@/pages/employees/requestsHub";
import { reloadDataset } from "@/lib/api/session";
import { can } from "@/lib/access";

/**
 * Smart Add and Smart Request, in the top bar of every page (the client's
 * Book1 sheet, December 2026): SADEED's two ways of adding anything.
 *
 *   Smart Add       "What would you like to add?" - an employee, a business
 *                   partner, a client or a case; each opens its own add
 *                   window, all built the same way (documents first, read
 *                   into the fields, checked for existing records).
 *   Smart Request   the Add Request window, for the person signed in.
 */

const CHOICES = [
  {
    key: "employee",
    title: "Add Employee",
    note: "Register a new employee and create their profile.",
    icon: Users,
    tone: "bg-blue-50 text-blue-700",
    to: "/employees/create",
    allowed: () => can("employees.create"),
  },
  {
    key: "partner",
    title: "Add Business Partner",
    note: "Register a supplier, service provider, government entity, or CSR partner.",
    icon: Building2,
    tone: "bg-purple-50 text-purple-700",
    to: "/suppliers/create",
    allowed: () => true,
  },
  {
    key: "client",
    title: "Add Client",
    note: "Register a new client and run the conflict of interest check.",
    icon: UserRound,
    tone: "bg-emerald-50 text-emerald-700",
    to: "/clients/create",
    allowed: () => true,
  },
  {
    key: "case",
    title: "Add New Case",
    note: "Create a new case and link it to the relevant client.",
    icon: Scale,
    tone: "bg-orange-50 text-orange-600",
    to: "/litigation/register",
    allowed: () => true,
  },
];

/** What each record is called, where Smart Add says what the papers are for. */
const RECORD_NAME = { employee: "a new Employee", client: "a new Client", partner: "a new Business Partner" };
const RECORD_CHOICE = { employee: "employee", client: "client", partner: "partner" };

function SmartAddDialog({ open, onOpenChange }) {
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [result, setResult] = useState(null); // { files: [{ name, kind, label, pointsTo }], record }
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const reset = () => {
    setFiles([]);
    setResult(null);
    setBusy(false);
    setProblem("");
  };
  const close = (next) => {
    if (!next) reset();
    onOpenChange(next);
  };

  /** Opens a record's add window, handing it the papers (Employee and Client read them). */
  const go = (choice) => {
    if (files.length && (choice.key === "employee" || choice.key === "client")) {
      handOver(
        choice.key,
        files.map((file, i) => ({ file, kind: result?.files?.find((one) => one.index === i)?.kind || null }))
      );
    }
    close(false);
    navigate(choice.to);
  };

  const take = async (picked) => {
    const accepted = picked.filter((file) => /\.(pdf|jpe?g|png)$/i.test(file.name) && file.size <= 10 * 1024 * 1024);
    if (accepted.length < picked.length) setProblem("Only PDF, JPG, JPEG or PNG files up to 10 MB are taken; the others were left out.");
    else setProblem("");
    const all = [...files, ...accepted].slice(0, 15);
    if (!accepted.length) return;
    setFiles(all);
    setBusy(true);
    setResult(null);
    try {
      setResult(await classifyPapers(all));
    } catch (error) {
      setProblem(error?.message || "The documents could not be read. Choose what to add below.");
    } finally {
      setBusy(false);
    }
  };

  const choice = (key) => CHOICES.find((one) => one.key === key);
  const record = result?.record;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent hideClose className="max-h-[94vh] w-[min(1120px,96vw)] max-w-none gap-0 overflow-y-auto p-0">
        <div className="flex items-start gap-4 border-b border-container-border px-6 py-5">
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
            <Plus className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-2xl font-bold text-primary">Smart Add</DialogTitle>
            <DialogDescription className="text-primary/75">Add a new record to SADEED quickly and easily.</DialogDescription>
          </div>
          <DialogClose className="rounded-md p-1.5 text-primary hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="size-5" aria-hidden="true" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </div>
        <div className="space-y-6 px-6 py-6">
          {/* The papers first: dropped in together, read, and the record they are for worked out. */}
          <FileDrop
            as="div"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            onFiles={take}
            disabled={busy}
            label="Upload documents"
            className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-purple-200 bg-purple-50/30 px-4 py-8 text-center transition-colors hover:border-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            draggingClassName="border-purple-500 bg-purple-50"
          >
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-white text-purple-700 shadow-sm">
              <CloudUpload className="size-7" />
            </span>
            <p className="text-lg font-bold text-primary">Upload Documents</p>
            <p className="max-w-2xl text-sm text-primary/75">
              Drop all the papers here, or click to choose them - ID cards, passport, CV, contract, commercial
              registration, power of attorney, invoice. SADEED works out what is being added and fills in its form.
            </p>
            <p className="text-xs text-primary/60">PDF, JPG, JPEG or PNG - up to 10 MB each</p>
          </FileDrop>

          {files.length > 0 && (
            <section aria-label="Documents read" className="space-y-3 rounded-xl border border-container-border p-4">
              <ul className="flex flex-wrap gap-2">
                {files.map((file, i) => {
                  const found = result?.files?.find((one) => one.index === i);
                  return (
                    <li key={file.name + i} className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm text-primary">
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                      <span className="max-w-56 truncate">{file.name}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", found?.kind ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-primary/70")}>
                        {busy && !found ? "Reading…" : found?.label || "Other document"}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {busy && (
                <p role="status" className="flex items-center gap-2 text-sm text-primary/80">
                  <Loader size={16} label="" />
                  Reading the documents…
                </p>
              )}
              {!busy && record && record !== "either" && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-4 py-3">
                  <CircleCheck className="size-5 text-emerald-700" aria-hidden="true" />
                  <p className="flex-1 font-semibold text-primary">These documents are for {RECORD_NAME[record]}.</p>
                  <Button type="button" onClick={() => go(choice(RECORD_CHOICE[record]))}>
                    Continue
                    <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
                  </Button>
                </div>
              )}
              {!busy && record === "either" && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg bg-blue-50 px-4 py-3">
                  <Info className="size-5 text-blue-700" aria-hidden="true" />
                  <p className="flex-1 font-semibold text-primary">These are identity papers. Add them as:</p>
                  <Button type="button" variant="add" onClick={() => go(choice("employee"))}>
                    New Employee
                  </Button>
                  <Button type="button" onClick={() => go(choice("client"))}>
                    New Client (Individual)
                  </Button>
                </div>
              )}
              {!busy && result && !record && (
                <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                  <Info className="size-5" aria-hidden="true" />
                  These documents point to different records. Choose what to add below - the documents go with it.
                </p>
              )}
            </section>
          )}
          {problem && (
            <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-800">
              {problem}
            </p>
          )}

          <div className="text-center">
            <h3 className="text-xl font-bold text-primary">{files.length ? "Or choose what to add" : "What would you like to add?"}</h3>
            <p className="text-primary/75">Choose the type of record you want to add to the system.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CHOICES.filter((one) => one.allowed()).map((one) => {
              const Icon = one.icon;
              const suggested = record === one.key || (record === "either" && (one.key === "employee" || one.key === "client"));
              return (
                <button
                  key={one.key}
                  type="button"
                  onClick={() => go(one)}
                  className={cn(
                    "group flex flex-col items-start gap-3 rounded-xl border bg-card p-5 text-start shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    suggested ? "border-emerald-400 ring-2 ring-emerald-200" : "border-container-border"
                  )}
                >
                  <span className={"flex size-14 items-center justify-center rounded-xl " + one.tone}>
                    <Icon className="size-7" strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="text-lg font-bold text-primary">{one.title}</span>
                  <span className="flex-1 text-sm text-primary/75">{one.note}</span>
                  <span aria-hidden="true" className="ms-auto flex size-8 items-center justify-center rounded-full border border-container-border text-primary group-hover:border-blue-400">
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-purple-50/60 px-5 py-4 text-sm">
            <span className="flex items-center gap-2 font-bold text-purple-800">
              <Sparkles className="size-5" aria-hidden="true" />
              AI-Powered Registration
            </span>
            <span aria-hidden="true" className="hidden h-5 w-px bg-purple-200 sm:block" />
            {["Extracts data from documents", "Checks for existing records", "Pre-fills the required fields"].map((line) => (
              <span key={line} className="flex items-center gap-1.5 text-primary/85">
                <CircleCheck className="size-4 text-purple-700" aria-hidden="true" />
                {line}
              </span>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The Add Request window for the person signed in, with their own history. */
function SmartRequestDialog({ open, onOpenChange }) {
  const employee = employeeRecords.find((one) => one.id === CURRENT_USER.employeeId) || null;
  const { rows } = useRequestRows(employee);
  return (
    <AddRequestDialog
      open={open}
      onOpenChange={onOpenChange}
      employee={employee}
      history={employee ? rows : []}
      onCreated={(result) => reloadDataset(REQUEST_TYPES[result.type]?.dataset)}
    />
  );
}

export default function SmartActions() {
  const [adding, setAdding] = useState(false);
  const [requesting, setRequesting] = useState(false);
  return (
    <div className="hidden items-center gap-2 md:flex">
      <button
        type="button"
        onClick={() => setAdding(true)}
        title="Smart Add"
        aria-label="Smart Add"
        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md bg-[#0b2447] px-3.5 text-sm font-semibold text-white hover:bg-[#0b2447]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="size-4" aria-hidden="true" />
        {/* The words where the bar has room; the + alone where it has not. */}
        <span className="hidden 2xl:inline">Smart Add</span>
      </button>
      {CURRENT_USER.employeeId && (
        <button
          type="button"
          onClick={() => setRequesting(true)}
          title="Smart Request"
          aria-label="Smart Request"
          className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md border border-[#0b2447] bg-card px-3.5 text-sm font-semibold text-[#0b2447] hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span className="hidden 2xl:inline">Smart Request</span>
        </button>
      )}
      <SmartAddDialog open={adding} onOpenChange={setAdding} />
      {requesting && <SmartRequestDialog open={requesting} onOpenChange={setRequesting} />}
    </div>
  );
}
