import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, ChevronDown, CircleCheck, ClipboardPlus, CloudUpload, FileText, Info, Plus, Scale, Sparkles, UserPlus, UserRound, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import FileDrop from "@/components/shared/FileDrop";
import { Loader } from "@/components/shared/Loader";
import { classifyPapers, handOver } from "@/lib/smartAdd";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { employeeRecords } from "@/pages/employees/employeeData";
import AddRequestDialog from "@/pages/employees/sections/AddRequestDialog";
import { useRequestRows } from "@/pages/employees/sections/RequestsHub";
import { REQUEST_TYPES } from "@/pages/employees/requestsHub";
import { reloadDataset } from "@/lib/api/session";
import { can } from "@/lib/access";

/**
 * Smart Add and Smart Request, under + Create in the top bar of every page:
 * SADEED's two ways of adding anything.
 *
 *   Smart Add       "What would you like to add?" - an employee, a business
 *                   partner, a client or a case. Employee and Client then
 *                   ask for the documents, and Continue opens the form with
 *                   them read into its fields; the others open at once.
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
    to: "/business-partners/create",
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

/** The records whose add window reads the papers handed to it; the others open at once. */
const READS_PAPERS = { employee: true, client: true };
/** What to upload for each record, said on its upload step. */
const PAPERS_FOR = {
  employee: "ID card or passport, CV, contract, lawyer card, certificates.",
  client: "Commercial registration (CR) or ID card / passport, power of attorney, contract, tax and VAT certificates, bank letter.",
};
const RECORD_NAME = { employee: "a new Employee", client: "a new Client", partner: "a new Business Partner" };

/**
 * Smart Add: the cards first; a card that reads papers (Employee, Client)
 * then asks for the documents, and Continue opens its form with them.
 */
function SmartAddDialog({ open, onOpenChange }) {
  const navigate = useNavigate();
  const [picked, setPicked] = useState(null); // the chosen card
  const [items, setItems] = useState([]); // [{ file, kind, label, pointsTo }]
  const [record, setRecord] = useState(null); // what the papers point to, read back
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const reset = () => {
    setPicked(null);
    setItems([]);
    setRecord(null);
    setBusy(false);
    setProblem("");
  };
  const close = (next) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const choose = (choice) => {
    if (READS_PAPERS[choice.key]) {
      setPicked(choice);
      return;
    }
    close(false);
    navigate(choice.to);
  };

  /** Each paper's kind, read again for the whole set. */
  const classify = async (list) => {
    setItems(list);
    setRecord(null);
    if (!list.length) return;
    setBusy(true);
    try {
      const result = await classifyPapers(list.map((one) => one.file));
      setItems(list.map((one, i) => ({ ...one, ...(result.files?.find((f) => f.index === i) || {}) })));
      setRecord(result.record || null);
    } catch (error) {
      setProblem(error?.message || "The documents could not be read. They still go with the form.");
    } finally {
      setBusy(false);
    }
  };

  const take = (chosen) => {
    const accepted = chosen.filter((file) => /\.(pdf|jpe?g|png)$/i.test(file.name) && file.size <= 10 * 1024 * 1024);
    setProblem(accepted.length < chosen.length ? "Only PDF, JPG, JPEG or PNG files up to 10 MB are taken; the others were left out." : "");
    if (!accepted.length) return;
    classify([...items.map(({ file }) => ({ file })), ...accepted.map((file) => ({ file }))].slice(0, 15));
  };

  const remove = (index) => classify(items.filter((_, i) => i !== index).map(({ file }) => ({ file })));

  const proceed = () => {
    handOver(
      picked.key,
      items.map((one) => ({ file: one.file, kind: one.kind || null }))
    );
    const to = picked.to;
    close(false);
    navigate(to);
  };

  const mismatch = picked && record && record !== "either" && record !== picked.key;
  const PickedIcon = picked?.icon;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[94vh] w-[min(1120px,96vw)] max-w-none gap-0 overflow-y-auto p-0">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {picked && (
              <button
                type="button"
                onClick={reset}
                aria-label="Back to the choices"
                className="rounded-md p-1.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ArrowLeft className="size-5 rtl:rotate-180" aria-hidden="true" />
              </button>
            )}
            {picked ? <PickedIcon className="size-6" aria-hidden="true" /> : <Plus className="size-6" aria-hidden="true" />}
            <div className="min-w-0">
              <DialogTitle className="text-xl font-bold">{picked ? picked.title : "Smart Add"}</DialogTitle>
              <DialogDescription className="mt-1">
                {picked ? "Upload the documents. SADEED reads them and fills in the form." : "Add a new record to SADEED quickly and easily."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {!picked && (
          <div className="space-y-6 px-6 py-6">
            <div className="text-center">
              <h3 className="text-xl font-bold text-primary">What would you like to add?</h3>
              <p className="text-primary/75">Choose the type of record you want to add to the system.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CHOICES.filter((one) => one.allowed()).map((one) => {
                const Icon = one.icon;
                return (
                  <button
                    key={one.key}
                    type="button"
                    onClick={() => choose(one)}
                    className="group flex flex-col items-start gap-3 rounded-xl border border-container-border bg-card p-5 text-start shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        )}

        {picked && (
          <div className="space-y-5 px-6 py-6">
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
              <p className="max-w-2xl text-sm text-primary/75">Drop the papers here, or click to choose them - {PAPERS_FOR[picked.key]}</p>
              <p className="text-xs text-primary/60">PDF, JPG, JPEG or PNG - up to 10 MB each</p>
            </FileDrop>

            {items.length > 0 && (
              <section aria-label="Documents uploaded" className="space-y-3 rounded-xl border border-container-border p-4">
                <ul className="flex flex-wrap gap-2">
                  {items.map((one, i) => (
                    <li key={one.file.name + i} className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm text-primary">
                      <FileText className="size-4 shrink-0" aria-hidden="true" />
                      <span className="max-w-56 truncate">{one.file.name}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", one.kind ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-primary/70")}>
                        {busy ? "Reading…" : one.label || "Other document"}
                      </span>
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        disabled={busy}
                        aria-label={"Remove " + one.file.name}
                        className="rounded p-0.5 text-primary/60 hover:bg-slate-200 hover:text-primary disabled:opacity-50"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {busy && (
                  <p role="status" className="flex items-center gap-2 text-sm text-primary/80">
                    <Loader size={16} label="" />
                    Reading the documents…
                  </p>
                )}
                {!busy && mismatch && (
                  <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                    <Info className="size-5 shrink-0" aria-hidden="true" />
                    These documents look like papers for {RECORD_NAME[record] || "another record"}. Check them before you continue.
                  </p>
                )}
              </section>
            )}
            {problem && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {problem}
              </p>
            )}

            <div className="flex gap-3 border-t border-container-border pt-4">
              <Button type="button" variant="outline" onClick={reset}>
                Back
              </Button>
              <Button type="button" variant="cancel" className="ms-auto" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={proceed} disabled={busy || !items.length}>
                Continue
                <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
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

/**
 * + Create: the one button the two are opened from, on every page. Smart
 * Request is offered only to somebody with an employee record to ask from.
 */
export default function SmartActions() {
  const [adding, setAdding] = useState(false);
  const [requesting, setRequesting] = useState(false);
  // The menu closes before the window opens, and must not take the focus
  // back from it.
  const opening = useRef(false);
  const pick = (open) => () => {
    opening.current = true;
    open(true);
  };
  return (
    <div className="flex items-center">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Create"
            className="group inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md bg-[#0b2447] px-3.5 text-sm font-semibold text-white hover:bg-[#0b2447]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Create</span>
            <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-56 p-1.5"
          onCloseAutoFocus={(event) => {
            if (opening.current) event.preventDefault();
            opening.current = false;
          }}
        >
          <DropdownMenuItem onSelect={pick(setAdding)} className="gap-3 px-3 py-2.5 text-[15px] font-semibold text-primary">
            <UserPlus className="size-5" aria-hidden="true" />
            Smart Add
          </DropdownMenuItem>
          {CURRENT_USER.employeeId && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={pick(setRequesting)} className="gap-3 px-3 py-2.5 text-[15px] font-semibold text-primary">
                <ClipboardPlus className="size-5" aria-hidden="true" />
                Smart Request
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <SmartAddDialog open={adding} onOpenChange={setAdding} />
      {requesting && <SmartRequestDialog open={requesting} onOpenChange={setRequesting} />}
    </div>
  );
}
