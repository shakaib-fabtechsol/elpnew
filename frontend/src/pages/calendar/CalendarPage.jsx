import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { appointmentsApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { confirmAction } from "@/lib/confirm";
import { AppointmentForm } from "@/components/layout/header/quickForms";
import { KIND, hhmm } from "@/components/layout/header/CalendarPopup";

/**
 * The full Calendar (Global Header 2.7, "View Full Calendar"): the person's
 * hearings, meetings and appointments, a week at a time, each day's in time
 * order with its kind marked by colour and by name. Opened on a date and an
 * appointment from the header's popup, the search or Today.
 */
const iso = (date) => date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
function weekOf(dayText) {
  const date = new Date(dayText + "T12:00:00");
  const offset = (date.getDay() + 1) % 7; // the week starts on Saturday, as in Oman
  date.setDate(date.getDate() - offset);
  return [...Array(7)].map((_, index) => {
    const one = new Date(date);
    one.setDate(date.getDate() + index);
    return iso(one);
  });
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const focus = params.get("date") || iso(new Date());
  const openId = Number(params.get("appointment")) || null;
  const days = useMemo(() => weekOf(focus), [focus]);
  const [state, setState] = useState({ status: "loading", rows: [] });
  const [editing, setEditing] = useState(null); // {} new, or a row

  const load = useCallback(() => {
    appointmentsApi
      .list(days[0], days[6])
      .then((rows) => setState({ status: "ready", rows }))
      .catch(() => setState({ status: "failed", rows: [] }));
  }, [days]);
  useEffect(() => load(), [load]);
  useEffect(() => {
    const row = openId && state.rows.find((one) => one.id === openId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an appointment linked to directly opens once loaded
    if (row) setEditing(row);
  }, [openId, state.rows]);

  const go = (step) => {
    const date = new Date(focus + "T12:00:00");
    date.setDate(date.getDate() + step * 7);
    setParams({ date: iso(date) });
  };
  const close = () => {
    setEditing(null);
    if (openId) setParams({ date: focus });
  };
  const remove = async (row) => {
    if (!(await confirmAction({ title: "Remove this appointment?", message: row.title, confirmLabel: "Remove" }))) return;
    try {
      await appointmentsApi.remove(row.id);
      close();
      load();
    } catch (error) {
      notify(error?.message || "The appointment could not be removed.", "error");
    }
  };
  const today = iso(new Date());
  const range = new Date(days[0] + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " – " + new Date(days[6] + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarDays} title="Calendar" note="Your hearings, meetings and appointments, week by week." />
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-md border border-container-border bg-white">
          <button type="button" onClick={() => go(-1)} className="p-2 hover:bg-menu-hover" aria-label="Previous week">
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => go(1)} className="border-s border-container-border p-2 hover:bg-menu-hover" aria-label="Next week">
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setParams({ date: today })}>
          This week
        </Button>
        <p className="text-base font-semibold text-primary">{range}</p>
        <div className="ms-auto flex flex-wrap items-center gap-3 text-xs text-primary/70">
          {Object.values(KIND).map((one) => (
            <span key={one.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-sm", one.bar)} /> {one.label}
            </span>
          ))}
        </div>
        <Button type="button" onClick={() => setEditing({})}>
          <Plus className="size-4" aria-hidden="true" /> New Appointment
        </Button>
      </div>

      {state.status === "failed" && <p className="text-sm text-primary/70">The calendar could not be loaded.</p>}
      <div className="grid gap-3 md:grid-cols-7">
        {days.map((dayText) => {
          const rows = state.rows.filter((row) => row.startsAt.slice(0, 10) === dayText || iso(new Date(row.startsAt)) === dayText);
          const date = new Date(dayText + "T12:00:00");
          return (
            <section key={dayText} className={cn("min-h-[140px] rounded-[10px] border bg-white", dayText === today ? "border-[#354F6B]" : "border-container-border")}>
              <h2 className={cn("border-b border-container-border px-3 py-2 text-sm font-bold", dayText === today ? "text-[#354F6B]" : "text-primary")}>
                {date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                {dayText === today && <span className="ms-1 text-xs font-semibold">(Today)</span>}
              </h2>
              <ul className="space-y-1.5 p-2">
                {rows.map((row) => {
                  const kind = KIND[row.kind] || KIND.appointment;
                  return (
                    <li key={row.id}>
                      <button type="button" onClick={() => setEditing(row)} className={cn("w-full rounded-md border-s-4 bg-[#F8FAFC] px-2 py-1.5 text-start hover:bg-menu-hover", kind.bar.replace("bg-", "border-"))}>
                        <span className="block text-xs font-semibold tabular-nums text-primary/80">
                          {hhmm(row.startsAt)}–{hhmm(row.endsAt)} · {kind.label}
                        </span>
                        <span className="block truncate text-sm font-medium text-primary">{row.title}</span>
                        {(row.location || row.fileNo) && <span className="block truncate text-xs text-primary/60">{[row.location, row.fileNo].filter(Boolean).join(" · ")}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(next) => !next && close()}>
        <DialogContent className="w-[95vw] max-w-5xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? editing.title : "New Appointment"}</DialogTitle>
            <DialogDescription>A hearing, meeting or appointment at a set time. Tasks without a time belong in Tasks &amp; Follow-ups.</DialogDescription>
          </DialogHeader>
          {editing && (
            <AppointmentForm
              key={editing.id || "new"}
              initial={editing.id ? editing : { date: focus }}
              onSaved={() => {
                close();
                load();
              }}
              onCancel={close}
            />
          )}
          {editing?.id && (
            <Button type="button" variant="outline" className="self-start text-[#EF4444]" onClick={() => remove(editing)}>
              <Trash2 className="size-4" aria-hidden="true" /> Remove appointment
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
