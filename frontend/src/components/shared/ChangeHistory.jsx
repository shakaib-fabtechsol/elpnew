import { useEffect, useState } from "react";
import { History } from "lucide-react";
import EmptyState from "./EmptyState";
import ProfileSection from "./ProfileSection";
import { Bone, LoadError } from "./TableStates";

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

/**
 * A profile's Change History (Part II 8): every field changed, from what to
 * what, by whom and when, newest first - drawn as Client Profile's Status
 * History is. The records already issued (invoices, payroll, payslips) keep
 * what they said; this is where the change itself is kept.
 *
 * `load` reads the rows: [{ id, label, from, to, by, at }].
 */
export default function ChangeHistory({ load, note = "Every change made to this profile, newest first" }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRows(null);
    setFailed(false);
    load()
      .then((data) => live && setRows(data || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per profile (keyed by the caller), again on Retry
  }, [attempt]);

  return (
    <ProfileSection icon={History} title="Change History" note={note} id="change-history-heading">
      {!rows && !failed && <Bone className="h-24 w-full rounded-lg" />}
      {failed && <LoadError label="change history" onRetry={() => setAttempt((n) => n + 1)} />}
      {rows && rows.length === 0 && <EmptyState label="changes" />}
      {rows && rows.length > 0 && (
        <ol className="divide-y divide-container-border rounded-lg border border-container-border">
          {rows.map((change) => (
            <li key={change.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[220px_1fr]">
              <span className="font-semibold text-primary">{change.label}</span>
              <span className="text-primary/80">
                <span className="break-words">
                  {change.from || "—"} → {change.to || "—"}
                </span>
                <span className="block text-xs text-primary/60">{[change.by, when(change.at)].filter(Boolean).join(" · ")}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </ProfileSection>
  );
}
