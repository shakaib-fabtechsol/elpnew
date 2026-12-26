import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, MoreVertical, Pause, Play, Plus, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FormCell, FormGrid, Locked } from "@/components/shared/formFields";
import { confirmAction } from "@/lib/confirm";
import { cn } from "@/lib/utils";
import { clock, timersApi } from "@/lib/api/modules/header";
import { secondsOf, timekeeper, useTimekeeper } from "@/lib/timekeeper";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { cases } from "@/pages/litigation/litigationData";
import HeaderPopup, { HeaderIcon } from "./HeaderPopup";

/**
 * The Timekeeper in the Global Header (Global Header & Navigation 2.3).
 *
 *   Not started   the clock icon only
 *   Running       clock, file number and this session's time: M4587 – 00:30
 *   Paused        the same, stopped, with a pause mark and "Paused" - never
 *                 told by colour alone
 *   Completed     back to the clock icon, unless another timer is selected
 *
 * The clock icon opens the Timekeeper; the timer itself pauses on a click
 * and resumes on the next. There is no separate Pause button in the header.
 */
const isoDay = (date) => {
  const d = new Date(date);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const dayLabel = (day) => {
  const date = new Date(day + "T12:00:00");
  const text = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  const today = isoDay(new Date());
  // en-GB already puts a comma after the weekday.
  return day === today ? text.replace(/^(\w+)/, "$1 (Today)") : text;
};
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");
const label = (timer) => timer.fileNo + (timer.description ? " – " + timer.description : "");
// The file numbers SADEED knows, offered as the file is typed.
const FILE_NUMBERS = [...new Set(cases.map((one) => one.case_no))];

export default function Timekeeper() {
  const keeper = useTimekeeper();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(null); // the timer being stopped and saved
  const { current, now, longRunningSeconds } = keeper;
  const seconds = secondsOf(current, now);
  const paused = current?.status === "paused";
  const long = current?.status === "running" && seconds >= longRunningSeconds;

  const clockButton = (
    <HeaderIcon icon={Clock} label="Timekeeper" hint="Start a timer on a file or manage your timers" />
  );

  return (
    <div className="flex items-center" data-tour="timekeeper">
      <HeaderPopup
        open={open}
        onOpenChange={setOpen}
        title="Timekeeper"
        icon={Clock}
        width="w-[min(520px,calc(100vw-16px))]"
        trigger={clockButton}
      >
        <TimekeeperPanel keeper={keeper} onSave={(timer) => setSaving(timer)} onNavigate={() => setOpen(false)} />
      </HeaderPopup>

      {current && (
        <button
          type="button"
          onClick={() => timekeeper.toggle(current.id).catch(() => {})}
          title={
            (paused ? "Paused – click to resume the timer on " : "Click to pause the timer on ") +
            current.fileNo +
            (long ? ". It has been running for an unusually long time." : "")
          }
          aria-label={(paused ? "Paused timer on " : "Running timer on ") + current.fileNo + ", " + clock(seconds) + ". " + (paused ? "Resume" : "Pause")}
          aria-pressed={!paused}
          className={cn(
            "ms-0.5 flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[15px] font-semibold tabular-nums transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
            paused ? "border border-dashed border-white/60 text-white/80 hover:bg-white/10" : "bg-white/15 text-white hover:bg-white/20",
            long && "ring-2 ring-[#EF4444]"
          )}
        >
          {paused ? <Pause className="size-4" aria-hidden="true" /> : <span aria-hidden="true" className="size-2 rounded-full bg-[#10B981]" />}
          {long && <AlertTriangle className="size-4 text-white" aria-hidden="true" />}
          <span>{current.fileNo}</span>
          <span aria-hidden="true">–</span>
          <span>{clock(seconds)}</span>
          {paused && <span className="hidden text-xs font-medium uppercase tracking-wide lg:inline">Paused</span>}
        </button>
      )}

      <SaveDialog timer={saving} onClose={() => setSaving(null)} />
    </div>
  );
}

/** The Timekeeper popup: one day's sessions, the open timers, and starting a new one. */
function TimekeeperPanel({ keeper, onSave, onNavigate }) {
  const today = isoDay(new Date());
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState({ status: "idle", entries: [], total: 0 });
  const isToday = day === today;

  // Another day: its saved sessions, from the time entry register.
  useEffect(() => {
    if (isToday) return undefined;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading the chosen day
    setHistory({ status: "loading", entries: [], total: 0 });
    timersApi
      .entries({ from: day, to: day })
      .then((data) => live && setHistory({ status: "ready", entries: data.entries, total: data.totalSeconds }))
      .catch(() => live && setHistory({ status: "failed", entries: [], total: 0 }));
    return () => {
      live = false;
    };
  }, [day, isToday]);

  const move = (step) => {
    const date = new Date(day + "T12:00:00");
    date.setDate(date.getDate() + step);
    const next = isoDay(date);
    if (next <= today) setDay(next);
  };

  const open = keeper.timers;
  const running = open.find((one) => one.status === "running");
  const runningExtra = running ? secondsOf(running, keeper.now) - running.seconds : 0;
  const total = isToday ? keeper.todaySeconds + runningExtra : history.total;
  const saved = isToday ? keeper.today : history.entries;

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-container-border px-4 py-2.5">
        <div className="flex overflow-hidden rounded-md border border-container-border">
          <button type="button" onClick={() => move(-1)} className="p-1.5 hover:bg-menu-hover" aria-label="Previous day">
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => move(1)} disabled={isToday} className="border-s border-container-border p-1.5 hover:bg-menu-hover disabled:opacity-40" aria-label="Next day">
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
        <p className="text-sm font-semibold">{dayLabel(day)}</p>
        <p className="ms-auto text-base font-bold tabular-nums" title="Time recorded on this day">
          {clock(total, { long: true })}
        </p>
      </div>

      {adding && isToday && <NewTimer onDone={() => setAdding(false)} />}

      <ul className="divide-y divide-container-border">
        {isToday &&
          open.map((timer) => (
            <TimerRow key={timer.id} timer={timer} seconds={secondsOf(timer, keeper.now)} onSave={() => onSave(timer)} />
          ))}
        {saved.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <CheckCircle2 className="size-5 shrink-0 text-[#10B981]" aria-label="Saved" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{label(entry)}</span>
              <span className="text-xs text-primary/60">
                {timeOf(entry.startedAt)}–{timeOf(entry.endedAt)} · {entry.billable ? "Billable" : "Non-billable"}
              </span>
            </span>
            <span className="tabular-nums">{clock(entry.seconds, { long: true })}</span>
          </li>
        ))}
      </ul>

      {!adding && (isToday ? !open.length && !saved.length : history.status === "ready" && !saved.length) && (
        <p className="px-4 py-6 text-center text-sm text-primary/60">{isToday ? "No time recorded today. Start a timer on a file." : "No time recorded on this day."}</p>
      )}
      {!isToday && history.status === "loading" && <p className="px-4 py-6 text-center text-sm text-primary/60">Loading…</p>}
      {!isToday && history.status === "failed" && <p className="px-4 py-6 text-center text-sm text-primary/60">This day could not be loaded.</p>}

      <div className="flex items-center gap-2 border-t border-container-border px-4 py-3">
        <Button asChild variant="outline" size="sm">
          <Link to="/time-entries" onClick={onNavigate}>
            View All Time Entries
          </Link>
        </Button>
        {isToday && !adding && (
          <Button type="button" size="sm" className="ms-auto" onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New Time Entry
          </Button>
        )}
      </div>
    </div>
  );
}

/** An open timer: running (stop and save it) or paused (resume it), the rest in its menu. */
function TimerRow({ timer, seconds, onSave }) {
  const running = timer.status === "running";
  const discard = async () => {
    const yes = await confirmAction({
      title: "Discard this timer?",
      message: clock(seconds) + " on " + timer.fileNo + " will not be recorded. This cannot be undone.",
      confirmLabel: "Discard",
    });
    if (yes) timekeeper.discard(timer.id).catch(() => {});
  };
  return (
    <li className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", running && "bg-[#EDF5FC]")}>
      {running ? (
        <button
          type="button"
          onClick={onSave}
          title="Stop & Save"
          aria-label={"Stop and save the timer on " + timer.fileNo}
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#EF4444]/40 bg-white text-[#EF4444] hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Square className="size-3.5 fill-current" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => timekeeper.resume(timer.id).catch(() => {})}
          title="Resume"
          aria-label={"Resume the timer on " + timer.fileNo}
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-container-border bg-white text-[#354F6B] hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Play className="size-4" aria-hidden="true" />
        </button>
      )}
      <span className="min-w-0 flex-1">
        <span className={cn("me-2 text-xs font-bold uppercase tracking-wide", running ? "text-[#EF4444]" : "text-primary/60")}>{running ? "Running…" : "Paused"}</span>
        <span className="block truncate font-medium">{label(timer)}</span>
      </span>
      <span className="font-semibold tabular-nums">{clock(seconds, { long: true })}</span>
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-md p-1 hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={"More for the timer on " + timer.fileNo}>
          <MoreVertical className="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[70] w-44">
          {running ? (
            <DropdownMenuItem onClick={() => timekeeper.pause(timer.id).catch(() => {})}>
              <Pause className="size-4" aria-hidden="true" /> Pause
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => timekeeper.resume(timer.id).catch(() => {})}>
              <Play className="size-4" aria-hidden="true" /> Resume
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={onSave}>
            <Square className="size-4" aria-hidden="true" /> Stop &amp; Save
          </DropdownMenuItem>
          <DropdownMenuItem onClick={discard} className="text-[#EF4444] focus:text-[#EF4444]">
            Discard
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** Start New Timer: the file, and optionally what the work is. Starting it pauses any running one. */
function NewTimer({ onDone }) {
  const [fileNo, setFileNo] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async (event) => {
    event.preventDefault();
    if (!fileNo.trim()) return;
    setBusy(true);
    try {
      await timekeeper.start(fileNo.trim(), description.trim());
      onDone();
    } catch {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={start} className="space-y-2 border-b border-container-border bg-[#F8FAFC] px-4 py-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="timer-file" className="mb-1 block text-xs font-semibold">
            File Number <span className="text-[#EF4444]">*</span>
          </label>
          <Input id="timer-file" list="timer-files" autoFocus required value={fileNo} onChange={(e) => setFileNo(e.target.value)} placeholder="e.g. M4587" />
          <datalist id="timer-files">
            {FILE_NUMBERS.map((one) => (
              <option key={one} value={one} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="timer-work" className="mb-1 block text-xs font-semibold">
            Work Description
          </label>
          <Input id="timer-work" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional - asked again on saving" />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="cancel" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy || !fileNo.trim()}>
          <Play className="size-4" aria-hidden="true" />
          Start Timer
        </Button>
      </div>
    </form>
  );
}

/**
 * Stop & Save: the session read back - file, employee, date, start, end and
 * the actual duration, paused time left out - with the work description and
 * billing type still to be given before it is saved (2.3 D).
 */
export function SaveDialog({ timer, onClose }) {
  const keeper = useTimekeeper({ tick: Boolean(timer) });
  const live = timer ? keeper.timers.find((one) => one.id === timer.id) || timer : null;
  const [description, setDescription] = useState("");
  const [billable, setBillable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new session to save starts from what it already says
    setDescription(timer?.description || "");
    setBillable(true);
    setError("");
    setBusy(false);
  }, [timer]);

  const seconds = useMemo(() => secondsOf(live, keeper.now), [live, keeper.now]);
  if (!timer) return null;

  const save = async (event) => {
    event.preventDefault();
    if (!description.trim()) {
      setError("Describe the work done before saving.");
      return;
    }
    setBusy(true);
    try {
      await timekeeper.save(timer.id, { description: description.trim(), billable });
      onClose();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[95vw] max-w-4xl">
        <DialogHeader>
          <DialogTitle>Stop &amp; Save Time Entry</DialogTitle>
          <DialogDescription>The time is the actual working time, paused periods left out, and is not rounded.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <FormGrid>
            <Locked id="save-file" label="File Number" value={timer.fileNo} />
            <Locked id="save-employee" label="Employee" value={timer.employee || CURRENT_USER.name} />
            <Locked id="save-date" label="Date" value={new Date((timer.date || isoDay(new Date())) + "T12:00:00").toLocaleDateString("en-GB")} />
            <Field id="save-billing" label="Billing Type" required>
              <select id="save-billing" value={billable ? "1" : "0"} onChange={(e) => setBillable(e.target.value === "1")} className="h-9 rounded-md border border-field-border bg-white px-3 text-sm">
                <option value="1">Billable</option>
                <option value="0">Non-billable</option>
              </select>
            </Field>
            <Locked id="save-start" label="Start Time" value={timeOf(timer.startedAt)} />
            <Locked id="save-end" label="End Time" value={timeOf(new Date().toISOString())} />
            <Locked id="save-duration" label="Duration" value={clock(seconds, { long: true })} />
            <FormCell span={4}>
              <Field id="save-description" label="Work Description" required error={error}>
                <Textarea id="save-description" autoFocus rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was done on this file" />
              </Field>
            </FormCell>
          </FormGrid>
          <DialogFooter>
            <Button type="button" variant="cancel" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Square className="size-4" aria-hidden="true" />
              Stop &amp; Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
