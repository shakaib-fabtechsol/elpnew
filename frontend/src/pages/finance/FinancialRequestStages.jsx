import { FileText } from "lucide-react";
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

  return [
    { key: "submitted", title: "Submitted", state: "done", at: row.requestDate, by },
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
      at: decided ? row.approvedAt || "" : "",
      by: decided ? row.approvedBy || "" : "",
    },
    {
      key: "paid",
      title: "Paid",
      state: paidOn ? "done" : row.stage === "accounting" ? "current" : "waiting",
      at: paidOn || "",
      note: !paidOn && row.stage === "accounting" ? "Waiting for payment" : "",
    },
  ];
}

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-primary/70">{label}</dt>
      <dd className="mt-0.5 font-semibold text-primary">{children}</dd>
    </div>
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
