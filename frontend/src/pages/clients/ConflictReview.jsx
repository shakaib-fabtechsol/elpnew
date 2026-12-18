import { useEffect, useState } from "react";
import { Check, Flag, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import DuplicateNotice from "@/components/shared/DuplicateNotice";
import { notify } from "@/lib/api/notice";
import { clientsApi } from "@/lib/api/modules/clients";
import { cn } from "@/lib/utils";

/**
 * Conflict of interest review on the client's page (Part II 7): a client
 * added although the check found existing clients or related parties is
 * reviewed by an authorised lawyer - one holding the Clients "approve"
 * permission - who clears it or flags it, with a note. Nothing is drawn for
 * a client whose check found nothing.
 */
const STATUS = {
  pending: { label: "Awaiting lawyer review", tone: "bg-amber-100 text-amber-800" },
  cleared: { label: "Cleared", tone: "bg-emerald-100 text-emerald-800" },
  flagged: { label: "Conflict flagged", tone: "bg-red-100 text-red-700" },
};

const when = (iso) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

export default function ConflictReview({ clientId }) {
  const [checks, setChecks] = useState([]);
  const [canReview, setCanReview] = useState(false);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let live = true;
    clientsApi
      .conflictChecks(clientId)
      .then((json) => {
        if (!live) return;
        setChecks(json.data || []);
        setCanReview(Boolean(json.meta?.canReview));
      })
      .catch(() => live && setChecks([]));
    return () => {
      live = false;
    };
  }, [clientId]);

  if (!checks.length) return null;

  const decide = async (check, decision) => {
    const note = (notes[check.id] || "").trim();
    if (decision === "flagged" && !note) {
      notify("Say why the conflict is flagged.");
      return;
    }
    setBusy(check.id + decision);
    try {
      const saved = await clientsApi.reviewConflict(clientId, check.id, { decision, note });
      setChecks((prev) => prev.map((one) => (one.id === saved.id ? saved : one)));
      notify(decision === "cleared" ? "The conflict check was cleared." : "The conflict was flagged.", "success");
    } catch (error) {
      notify(error?.message || "The decision could not be saved.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-container-border bg-card p-4">
      <h3 className="flex items-center gap-2 text-lg font-bold text-primary">
        <Scale className="size-5" strokeWidth={1.6} aria-hidden="true" />
        Conflict of Interest Review
      </h3>
      {checks.map((check) => {
        const status = STATUS[check.status] || STATUS.pending;
        return (
          <div key={check.id} className="space-y-3 border-t border-container-border pt-3 first:border-0 first:pt-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary">
              <span className={cn("rounded px-2 py-0.5 text-xs font-semibold", status.tone)}>{status.label}</span>
              <span>
                Sent by {check.requestedBy || "-"} on {when(check.requestedAt)}
              </span>
              {check.reviewedAt && (
                <span>
                  · Reviewed by {check.reviewedBy || "-"} on {when(check.reviewedAt)}
                </span>
              )}
            </div>
            <DuplicateNotice
              title="Possible conflicts found when the client was added"
              note="Clients and related parties that matched the names or identifiers entered."
              matches={check.matches}
            />
            {check.note && (
              <p className="text-sm text-primary">
                <span className="font-semibold">Lawyer's note: </span>
                {check.note}
              </p>
            )}
            {check.status === "pending" &&
              (canReview ? (
                <div className="space-y-2">
                  <Textarea
                    aria-label="Review note"
                    placeholder="Note (required to flag a conflict)"
                    value={notes[check.id] || ""}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [check.id]: e.target.value }))}
                    className="max-w-3xl"
                  />
                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="navy" disabled={busy !== null} onClick={() => decide(check, "cleared")}>
                      <Check aria-hidden="true" />
                      Approve - No Conflict
                    </Button>
                    <Button type="button" variant="cancel" disabled={busy !== null} onClick={() => decide(check, "flagged")}>
                      <Flag aria-hidden="true" />
                      Flag Conflict
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-primary/80">An authorised lawyer must review this before the firm acts for the client.</p>
              ))}
          </div>
        );
      })}
    </section>
  );
}
