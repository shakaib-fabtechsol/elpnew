import { FileText, Gavel, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FORM_DIALOG } from "@/components/shared/formFields";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { RequestStages } from "@/pages/employees/sections/RequestsHub";

const longDate = (iso) =>
  iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

/**
 * Where a request on Financial Requests stands, as the stages Requests draws
 * for an employee's own: Submitted, Under Review, the decision, and - money
 * being paid once approved - Paid.
 */
export function financialStages(row) {
  const returned = row.stage === "administration" && /return|hold/i.test(row.statusLabel || "");
  const rejected = row.stage === "rejected";
  const decided = rejected || row.stage === "accounting" || row.stage === "approved";
  const paidOn = row.disbursement?.date || (row.stage === "approved" ? row.approvedAt : null);
  const by = row.employee?.name || "";
  // To the minute where the server knows it (Part IV 11.2).
  const times = row.times || {};

  const stages = [
    { key: "submitted", title: "Submitted", state: "done", at: times.submitted || row.requestDate, by },
    {
      key: "review",
      title: "Under Review",
      state: decided || returned ? "done" : "current",
      note: decided || returned ? "" : "Waiting for management",
    },
    {
      key: "decision",
      title: rejected ? "Rejected" : returned ? "Returned" : "Approved",
      state: rejected || returned ? "stopped" : decided ? "done" : "waiting",
      at: decided || returned ? times.decided || row.decidedAt || row.approvedAt || "" : "",
      by: decided || returned ? row.decidedBy || row.approvedBy || "" : "",
      note: decided || returned ? row.managementComment || "" : "",
    },
  ];
  // Part IV 11.1: a rejected request stops at its rejection - it is never paid.
  if (!rejected) {
    stages.push({
      key: "paid",
      title: "Paid",
      state: paidOn ? "done" : row.stage === "accounting" ? "current" : "waiting",
      at: paidOn ? times.paid || paidOn : "",
      by: paidOn ? row.disbursement?.by || "" : "",
      note: paidOn ? row.disbursement?.comment || "" : row.stage === "accounting" ? "Waiting for payment" : "",
    });
  }
  return stages;
}

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-primary/70">{label}</dt>
      <dd className="mt-0.5 font-semibold text-primary">{children}</dd>
    </div>
  );
}

/** One of the pop-up's two hand-over sections: a heading, then its facts or what it is waiting for. */
function Section({ icon: Icon, title, waiting, children }) {
  return (
    <section className="rounded-xl border border-container-border">
      <h3 className="flex items-center gap-2 border-b border-container-border bg-slate-50/60 px-4 py-2.5 text-sm font-bold text-primary">
        {Icon && <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />}
        {title}
      </h3>
      {waiting ? (
        <p className="px-4 py-3 text-sm text-primary/70">{waiting}</p>
      ) : (
        <dl className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 lg:grid-cols-4">{children}</dl>
      )}
    </section>
  );
}

/** What management decided, how much and what they wrote. */
function ManagementSection({ row }) {
  const decided = row.stage !== "administration" || /return/i.test(row.statusLabel || "");
  return (
    <Section icon={Gavel} title="Management Comments / Approval" waiting={decided ? "" : "Waiting for management"}>
      <Fact label="Decision">{row.decision || (row.stage === "rejected" ? "Rejection" : row.statusLabel) || "—"}</Fact>
      <Fact label="Approved Amount">{row.approvedAmount != null ? money(row.approvedAmount) : "—"}</Fact>
      <Fact label="Decided By">{row.decidedBy || row.approvedBy || "—"}</Fact>
      <Fact label="Decision Date">{longDate(row.decidedAt || row.approvedAt) || "—"}</Fact>
      <div className="sm:col-span-2 lg:col-span-4">
        <Fact label="Management Comments">
          <span className="whitespace-pre-line font-normal">{row.managementComment || "No comments"}</span>
        </Fact>
      </div>
    </Section>
  );
}

/** How the accountant paid it out, once approved. */
function AccountantSection({ row }) {
  const paid = row.disbursement;
  const waiting =
    row.stage === "rejected" || /return/i.test(row.statusLabel || "")
      ? "Nothing to pay: the request was not approved"
      : !paid
        ? row.stage === "administration"
          ? "Awaiting management approval"
          : "Awaiting accountant"
        : "";
  const account = [paid?.bank, paid?.accountNo || paid?.bankAccount].filter(Boolean).join(" · ");
  return (
    <Section icon={Wallet} title="Accountant Actions" waiting={waiting}>
      <Fact label="Payment Method">{paid?.method || "—"}</Fact>
      <Fact label="Paid From">{account || "—"}</Fact>
      <Fact label="Payment Date">{longDate(paid?.date) || "—"}</Fact>
      <Fact label="Reference">{paid?.reference || "—"}</Fact>
      <Fact label="Paid By">{paid?.by || "—"}</Fact>
      <Fact label="Receipt">{paid?.hasReceipt ? "Attached" : "—"}</Fact>
      <div className="sm:col-span-2">
        <Fact label="Accountant Comments">
          <span className="whitespace-pre-line font-normal">{paid?.comment || "No comments"}</span>
        </Fact>
      </div>
    </Section>
  );
}

/**
 * The request number's pop-up on Financial Requests: the request's stages
 * and its key facts, with Open Request for whoever goes on to handle it.
 */
export default function FinancialRequestStages({ row, onClose, onOpen }) {
  return (
    <Dialog open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("max-h-[90vh] gap-0 overflow-y-auto p-0", FORM_DIALOG)}>
        {row && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 text-lg font-bold">
                <FileText className="size-5" strokeWidth={1.75} aria-hidden="true" />
                {row.typeLabel}
                {row.number && <span className="numeric-value font-semibold opacity-80">· {row.number}</span>}
              </DialogTitle>
              <DialogDescription>{[row.description, row.employee?.name].filter(Boolean).join(" · ")}</DialogDescription>
            </DialogHeader>

            <div className="space-y-6 p-6">
              <RequestStages stages={financialStages(row)} />

              <ManagementSection row={row} />
              <AccountantSection row={row} />

              <dl className="grid gap-x-6 gap-y-4 rounded-xl border border-container-border bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Fact label="Request No.">{row.number || "–"}</Fact>
                <Fact label="Request Date">{longDate(row.requestDate) || "–"}</Fact>
                <Fact label="Submitted By">{row.employee?.name || "—"}</Fact>
                <Fact label="Status">{row.statusLabel || "—"}</Fact>
                <Fact label="Requested Amount">{row.requestedAmount != null ? money(row.requestedAmount) : "—"}</Fact>
                <Fact label="Approved Amount">{row.approvedAmount != null ? money(row.approvedAmount) : "—"}</Fact>
                <Fact label="Decision">{[row.approvedBy, longDate(row.approvedAt)].filter(Boolean).join(" · ") || "—"}</Fact>
                <Fact label="Beneficiary">{row.beneficiary || "—"}</Fact>
              </dl>

              {onOpen && (
                <div className="flex justify-end border-t border-container-border pt-4">
                  <Button type="button" variant="navy" onClick={() => onOpen(row)}>
                    Open Request
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
