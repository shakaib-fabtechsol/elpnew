import { useEffect, useState } from "react";
import { History } from "lucide-react";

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

  useEffect(() => {
    let live = true;
    load()
      .then((data) => live && setRows(data || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per profile (keyed by the caller)
  }, []);

  return (
    <section aria-labelledby="change-history-heading" className="space-y-4 rounded-[10px] border border-container-border bg-white p-4 sm:p-6">
      <header>
        <h2 id="change-history-heading" className="flex items-center gap-2 text-xl font-bold text-primary">
          <History className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          Change History
        </h2>
        <p className="text-[15px] text-muted-foreground">{note}</p>
      </header>
      {!rows && !failed && <p className="text-sm text-primary/70">Loading the change history…</p>}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          The change history could not be read. Try again later.
        </p>
      )}
      {rows && rows.length === 0 && <p className="text-sm text-primary/70">No changes yet.</p>}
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
    </section>
  );
}
