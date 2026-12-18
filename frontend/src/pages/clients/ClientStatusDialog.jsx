import { useEffect, useState } from "react";
import { AlertTriangle, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import WorkflowModal, { WorkflowCancel } from "@/components/shared/WorkflowModal";
import { Field } from "@/components/shared/formFields";
import { clientsApi } from "@/lib/api/modules/clients";

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

/**
 * Make Inactive / Make Active on Client Profile (Part II 7.1, 7.2).
 *
 * Before a client is made inactive, what is still open for them is shown -
 * active cases, outstanding invoices, valid contracts, a valid power of
 * attorney - and the change needs a reason and a confirmation. Making them
 * active again needs a reason too. Every change is kept with who made it and
 * when, and the history is shown under the form. Nothing already recorded
 * for the client is changed by either.
 */
export default function ClientStatusDialog({ client, open, onClose, onChanged }) {
  const deactivating = client?.status === "Active";
  const to = deactivating ? "Inactive" : "Active";
  const [check, setCheck] = useState(null);
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !client) return undefined;
    let live = true;
    setCheck(null);
    setFailed(false);
    setReason("");
    setError("");
    clientsApi
      .statusCheck(client.id)
      .then((data) => live && setCheck(data))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, client]);

  const confirm = async () => {
    if (!reason.trim()) {
      setError("Give the reason for " + (deactivating ? "deactivating" : "reactivating") + " this client.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await clientsApi.update(client.id, { status: to, statusReason: reason.trim() });
      onChanged(saved);
      onClose();
    } catch (problem) {
      setError(problem?.errors?.statusReason?.[0] || problem?.message || "The status could not be changed.");
    } finally {
      setBusy(false);
    }
  };

  const open_ = check?.open || [];
  const history = check?.history || [];

  return (
    <WorkflowModal
      open={open}
      onClose={onClose}
      size="medium"
      title={deactivating ? "Make Client Inactive" : "Make Client Active"}
      description={client ? client.name + (client.clientNo ? " · " + client.clientNo : "") : ""}
      footer={
        <>
          <WorkflowCancel onClick={onClose} disabled={busy} />
          <Button type="button" variant={deactivating ? "destructive" : "navy"} onClick={confirm} disabled={busy || !check}>
            {deactivating ? "Confirm Deactivation" : "Confirm Reactivation"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {deactivating && (
          <section aria-labelledby="client-open-heading" className="space-y-2">
            <h3 id="client-open-heading" className="text-sm font-bold text-primary">
              Before deactivating
            </h3>
            {!check && !failed && <p className="text-sm text-primary/70">Checking cases, invoices, contracts and power of attorney…</p>}
            {failed && (
              <p role="alert" className="text-sm text-destructive">
                The client's open items could not be checked. Try again before deactivating.
              </p>
            )}
            {check && open_.length === 0 && (
              <p className="rounded-lg border border-container-border bg-slate-50/60 px-4 py-3 text-sm text-primary/80">
                No active cases, outstanding invoices, valid contracts or valid power of attorney.
              </p>
            )}
            {open_.length > 0 && (
              <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  This client still has:
                </p>
                <ul className="list-disc space-y-1 ps-6">
                  {open_.map((item) => (
                    <li key={item.key}>
                      <span className="font-semibold">
                        {item.count} {item.label.toLowerCase()}
                      </span>
                      {item.detail ? " – " + item.detail : ""}
                    </li>
                  ))}
                </ul>
                <p>These records stay exactly as they are. Deactivating only stops new work being opened for the client.</p>
              </div>
            )}
          </section>
        )}

        <Field id="client-status-reason" label={deactivating ? "Reason for deactivation" : "Reason for reactivation"} required error={error}>
          <Textarea
            id="client-status-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={deactivating ? "Why the client is being made inactive" : "Why the client is being made active again"}
          />
        </Field>

        <section aria-labelledby="client-history-heading" className="space-y-2">
          <h3 id="client-history-heading" className="flex items-center gap-2 text-sm font-bold text-primary">
            <History className="size-4" aria-hidden="true" />
            Status History
          </h3>
          {check && history.length === 0 && <p className="text-sm text-primary/70">No status changes yet.</p>}
          {history.length > 0 && (
            <ol className="divide-y divide-container-border rounded-lg border border-container-border">
              {history.map((event) => (
                <li key={event.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[180px_1fr]">
                  <span className="font-semibold text-primary">
                    {event.from || "—"} → {event.to}
                  </span>
                  <span className="text-primary/80">
                    {event.reason}
                    <span className="block text-xs text-primary/60">
                      {[event.by, when(event.at)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </WorkflowModal>
  );
}
