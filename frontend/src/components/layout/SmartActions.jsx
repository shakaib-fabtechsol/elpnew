import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Building2, CircleCheck, Plus, Scale, Sparkles, UserRound, Users, X } from "lucide-react";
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

function SmartAddDialog({ open, onOpenChange }) {
  const navigate = useNavigate();
  const go = (to) => {
    onOpenChange(false);
    navigate(to);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="w-[min(1120px,96vw)] max-w-none gap-0 p-0">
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
          <div className="text-center">
            <h3 className="text-2xl font-bold text-primary">What would you like to add?</h3>
            <p className="text-primary/75">Choose the type of record you want to add to the system.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CHOICES.filter((choice) => choice.allowed()).map((choice) => {
              const Icon = choice.icon;
              return (
                <button
                  key={choice.key}
                  type="button"
                  onClick={() => go(choice.to)}
                  className="group flex flex-col items-start gap-3 rounded-xl border border-container-border bg-card p-5 text-start shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className={"flex size-14 items-center justify-center rounded-xl " + choice.tone}>
                    <Icon className="size-7" strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span className="text-lg font-bold text-primary">{choice.title}</span>
                  <span className="flex-1 text-sm text-primary/75">{choice.note}</span>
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
