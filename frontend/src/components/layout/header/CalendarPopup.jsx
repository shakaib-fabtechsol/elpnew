import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, MapPin, Phone, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { appointmentsApi } from "@/lib/api/modules/header";
import HeaderPopup, { HeaderIcon, PopupFooterLink, PopupGroup, PopupState } from "./HeaderPopup";

/**
 * Calendar (Global Header 2.7): today's time-specific commitments, the
 * morning's and the afternoon's, each with its times, title, place or way of
 * meeting, file number and a colour - and a word - for its kind. Tasks with
 * no time are never here; they stay in Tasks & Follow-ups.
 */
export const KIND = {
  hearing: { label: "Hearing", bar: "bg-[#354F6B]", chip: "bg-[#DCEAF7] text-[#354F6B]" },
  meeting: { label: "Meeting", bar: "bg-[#10B981]", chip: "bg-emerald-50 text-emerald-700" },
  appointment: { label: "Appointment", bar: "bg-violet-500", chip: "bg-violet-50 text-violet-700" },
};
const METHOD = { in_person: { icon: MapPin, label: "In person" }, online: { icon: Video, label: "Online" }, phone: { icon: Phone, label: "Phone" } };
export const hhmm = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export function AppointmentLine({ row, onNavigate }) {
  const kind = KIND[row.kind] || KIND.appointment;
  const method = METHOD[row.method] || METHOD.in_person;
  const day = row.startsAt.slice(0, 10);
  return (
    <Link
      to={"/calendar?date=" + day + "&appointment=" + row.id}
      onClick={onNavigate}
      className="flex gap-3 px-4 py-2 hover:bg-menu-hover focus-visible:bg-menu-hover focus-visible:outline-none"
    >
      <span aria-hidden="true" className={cn("w-1 shrink-0 rounded-full", kind.bar)} />
      <span className="w-[84px] shrink-0 text-xs font-semibold tabular-nums text-primary/80">
        {hhmm(row.startsAt)} – {hhmm(row.endsAt)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{row.title}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-primary/60">
          <span className={cn("rounded px-1.5 py-px text-[11px] font-semibold", kind.chip)}>{kind.label}</span>
          <span className="inline-flex items-center gap-1">
            <method.icon className="size-3" aria-hidden="true" />
            {row.location || method.label}
          </span>
          {row.fileNo && <span>· {row.fileNo}</span>}
        </span>
      </span>
    </Link>
  );
}

export default function CalendarPopup() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ status: "idle", rows: null });
  const load = () => {
    setState((now) => ({ status: now.rows ? "ready" : "loading", rows: now.rows }));
    appointmentsApi
      .list()
      .then((rows) => setState({ status: "ready", rows }))
      .catch(() => setState((now) => ({ status: now.rows ? "ready" : "failed", rows: now.rows })));
  };
  const toggle = (next) => {
    setOpen(next);
    if (next) load();
  };
  const close = () => setOpen(false);
  const rows = state.rows || [];
  const morning = rows.filter((row) => new Date(row.startsAt).getHours() < 12);
  const afternoon = rows.filter((row) => new Date(row.startsAt).getHours() >= 12);
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <HeaderPopup
      open={open}
      onOpenChange={toggle}
      title="Today's Schedule"
      icon={CalendarDays}
      trigger={<HeaderIcon icon={CalendarDays} label="Calendar" hint="Today's hearings, meetings and appointments" />}
      footer={<PopupFooterLink to="/calendar" onNavigate={close}>View Full Calendar</PopupFooterLink>}
    >
      <p className="border-b border-container-border px-4 py-2 text-sm font-semibold">{today}</p>
      {!rows.length ? (
        <PopupState status={state.status === "ready" ? "empty" : state.status} empty="Nothing scheduled for today." onRetry={load} />
      ) : (
        <>
          <PopupGroup title="This Morning" count={morning.length}>
            {morning.length ? morning.map((row) => <AppointmentLine key={row.id} row={row} onNavigate={close} />) : <p className="px-4 py-1 text-xs text-primary/50">Nothing this morning.</p>}
          </PopupGroup>
          <PopupGroup title="This Afternoon" count={afternoon.length}>
            {afternoon.length ? afternoon.map((row) => <AppointmentLine key={row.id} row={row} onNavigate={close} />) : <p className="px-4 py-1 text-xs text-primary/50">Nothing this afternoon.</p>}
          </PopupGroup>
        </>
      )}
    </HeaderPopup>
  );
}
