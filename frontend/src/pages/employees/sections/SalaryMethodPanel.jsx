import { useEffect, useState } from "react";
import { CircleCheck, Clock, Paperclip, TriangleAlert } from "lucide-react";
import FileDrop from "@/components/shared/FileDrop";
import PaperDownload from "@/components/shared/PaperDownload";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import { attempt, notify } from "@/lib/api/notice";
import { can } from "@/lib/access";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

const isAdmin = () => CURRENT_USER.role === "admin";

/**
 * A salary paid in cash or by cheque (Part V 19.2): the reason, a supporting
 * document and who approved it. Never WPS-compliant. Until it is approved the
 * payroll that pays the employee cannot be approved either.
 *
 * savedMethod is the method on the saved record: the reason goes with that,
 * so a method chosen but not yet saved is asked to be saved first.
 */
export default function SalaryMethodPanel({ employeeId, savedMethod, chosenMethod }) {
  const [state, setState] = useState(null);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const path = "employees/" + employeeId + "/salary-method";

  useEffect(() => {
    let live = true;
    api(path)
      .then((res) => {
        if (!live) return;
        setState(res.data);
        setReason(res.data.reason || "");
      })
      .catch(() => live && setState(null));
    return () => {
      live = false;
    };
  }, [path, savedMethod]);

  if (chosenMethod === "Bank Transfer") return null;
  const unsaved = chosenMethod !== savedMethod;
  const mayEdit = isAdmin() || can("payroll.edit");
  const mayApprove = isAdmin() || can("salaries.approve");
  const methodWord = chosenMethod === "Check" ? "cheque" : "cash";

  const run = async (call) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await attempt(call);
      if (res?.data) {
        setState(res.data);
        setFile(null);
        return res.data;
      }
    } finally {
      setBusy(false);
    }
    return null;
  };

  const save = async () => {
    const body = { reason: reason.trim() };
    if (file) body.document = file;
    const saved = await run(() => api(path, { method: "POST", body }));
    if (saved) notify("Saved. It now waits for approval.", "success");
  };
  const approve = async () => {
    const saved = await run(() => api(path + "/approve", { method: "POST" }));
    if (saved) notify("Approved.", "success");
  };

  const canSave = mayEdit && !unsaved && reason.trim() && (file || state?.hasDocument);

  return (
    <div className="form-field span-12 space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
      <p className="flex items-start gap-2 text-sm text-amber-800">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        A salary paid in {methodWord} is outside the Wage Protection System. It needs the reason, a supporting document and an
        approval before the payroll that pays it can be approved.
      </p>

      {unsaved ? (
        <p className="text-sm text-muted-foreground">Save the payment method first, then give the reason and the document here.</p>
      ) : (
        <>
          <div className="form-grid">
            <div data-required="true" className="form-field span-6 space-y-2">
              <Label htmlFor="salaryMethodReason">Justification</Label>
              <Textarea
                id="salaryMethodReason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={"Why the salary is paid in " + methodWord + " and not by bank transfer"}
                disabled={!mayEdit}
              />
            </div>
            <div data-required="true" className="form-field span-6 space-y-2">
              <Label>Supporting Document</Label>
              {mayEdit && (
                <FileDrop
                  accept=".pdf,.jpg,.jpeg,.png"
                  onFiles={(files) => setFile(files[0] || null)}
                  className="flex w-full items-center gap-2 rounded-field border border-dashed border-field-border bg-card px-3 py-3 text-sm text-primary"
                >
                  <Paperclip className="size-4" aria-hidden="true" />
                  {file ? file.name : state?.hasDocument ? "Replace " + (state.documentName || "the document") : "Upload the supporting document"}
                </FileDrop>
              )}
              {state?.hasDocument && !file && (
                <PaperDownload paper={{ downloadPath: path + "/document", fileName: state.documentName || "supporting-document" }} label="supporting document" />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {state?.approved ? (
              <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                <CircleCheck className="size-4" aria-hidden="true" />
                Approved{state.approvedBy ? " by " + state.approvedBy : ""}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-sm font-medium text-amber-700">
                <Clock className="size-4" aria-hidden="true" />
                {state?.reason && state?.hasDocument ? "Awaiting approval" : "Reason and document needed"}
              </span>
            )}
            <span className="ms-auto flex gap-2">
              {mayEdit && (
                <Button type="button" variant="outline" size="sm" disabled={!canSave || busy} onClick={save}>
                  Save Justification
                </Button>
              )}
              {mayApprove && !state?.approved && state?.reason && state?.hasDocument && (
                <Button type="button" variant="navy" size="sm" disabled={busy} onClick={approve}>
                  Approve
                </Button>
              )}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
