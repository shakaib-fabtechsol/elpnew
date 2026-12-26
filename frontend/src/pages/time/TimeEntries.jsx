import PageHeader from "@/components/shared/PageHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Timer } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormCell, FormGrid, Locked } from "@/components/shared/formFields";
import { clock, timersApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * The time entry register (Global Header 2.3, "View All Time Entries"):
 * every saved work session - one's own, or everyone's for those allowed -
 * with its actual duration, never rounded. Opening an entry amends it; the
 * original, the change, its reason, when and by whom are all kept and shown.
 */
const day = (iso) => (iso ? new Date(iso.length > 10 ? iso : iso + "T12:00:00").toLocaleDateString("en-GB") : "");
const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");

const FIELDS = [
  { key: "who", label: "Whose Entries", type: "radio", options: [{ value: "all", label: "Mine" }, { value: "everyone", label: "Everyone" }] },
  { key: "billing", label: "Billing Type", type: "radio", options: [{ value: "all", label: "All" }, { value: "billable", label: "Billable" }, { value: "non", label: "Non-billable" }] },
  { key: "dates", label: "Date", type: "dates" },
];

export default function TimeEntries() {
  const [filters, setFilters] = useState({});
  const [state, setState] = useState({ status: "loading", data: null });
  const [open, setOpen] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const everyone = filters.who === "everyone";

  const load = useCallback(() => {
    setState((now) => ({ ...now, status: now.data ? "ready" : "loading" }));
    timersApi
      .entries({ all: everyone ? 1 : undefined, from: filters.dates?.from, to: filters.dates?.to })
      .then((data) => setState({ status: "ready", data }))
      .catch(() => setState((now) => ({ status: "failed", data: now.data })));
  }, [everyone, filters.dates?.from, filters.dates?.to]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the register for the chosen filters
  useEffect(() => load(), [load]);

  const rows = useMemo(() => {
    const all = state.data?.entries || [];
    return all
      .filter((row) => (filters.billing === "billable" ? row.billable : filters.billing === "non" ? !row.billable : true))
      .map((row) => ({ ...row, dateText: day(row.date), start: hhmm(row.startedAt), end: hhmm(row.endedAt), duration: clock(row.seconds, { long: true }), billing: row.billable ? "Billable" : "Non-billable" }));
  }, [state.data, filters.billing]);
  const total = rows.reduce((sum, row) => sum + row.seconds, 0);
  const billable = rows.filter((row) => row.billable).reduce((sum, row) => sum + row.seconds, 0);
  const fields = state.data?.mayViewAll ? FIELDS : FIELDS.filter((one) => one.key !== "who");

  const columns = [
    { key: "dateText", header: "Date", sort: "date", width: "9%" },
    { key: "fileNo", header: "File No.", sort: "text", width: "9%" },
    ...(everyone ? [{ key: "employee", header: "Employee", sort: "text", width: "13%" }] : []),
    { key: "description", header: "Work Description", sort: "text", cellClassName: "text-start" },
    { key: "start", header: "Start Time", width: "8%" },
    { key: "end", header: "End Time", width: "8%" },
    { key: "duration", header: "Duration", width: "9%", render: (value, row) => <span className="tabular-nums">{value}{row.amended && <span title="Amended" className="ms-1 text-xs text-primary/60">(amended)</span>}</span> },
    { key: "billing", header: "Billing Type", width: "10%" },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon={Timer} title="Time Entries" note="Every saved work session, with its actual duration. Opening an entry amends it." />
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Total Time", total], ["Billable", billable], ["Non-billable", total - billable]].map(([label, value]) => (
          <div key={label} className="rounded-[10px] border border-container-border bg-white p-4">
            <p className="text-sm text-primary/70">{label}</p>
            <p className="text-2xl font-bold tabular-nums text-primary">{clock(value, { long: true })}</p>
          </div>
        ))}
      </div>
      <DataTable
        tableId="time-entries"
        columns={columns}
        data={rows}
        itemLabel="time entries"
        searchPlaceholder="Search time entries..."
        exportFileName="time-entries.csv"
        isLoading={state.status === "loading"}
        loadError={state.status === "failed"}
        onRetry={load}
        filters={<FilterPanel fields={fields} value={filters} onChange={setFilters} />}
        onRowClick={(row) => setOpen(row)}
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
      <AmendDialog entry={open} mayAmend={open && (open.userId === CURRENT_USER.id || state.data?.mayAmendAll )} onClose={() => setOpen(null)} onSaved={load} />
    </div>
  );
}

function AmendDialog({ entry, mayAmend, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!entry) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the entry opened, read into the form
    setForm({ file_no: entry.fileNo, description: entry.description || "", billable: entry.billable ? "1" : "0", work_date: entry.date, hours: Math.floor(entry.seconds / 3600), minutes: Math.floor((entry.seconds % 3600) / 60), seconds: entry.seconds % 60, reason: "" });
    setErrors({});
    setBusy(false);
    timersApi.amendments(entry.id).then(setHistory).catch(() => setHistory([]));
  }, [entry]);

  if (!entry || !form) return null;
  const set = (key) => (event) => setForm((now) => ({ ...now, [key]: event.target.value }));
  const save = async (event) => {
    event.preventDefault();
    if (!form.reason.trim()) return setErrors({ reason: "Give the reason for the amendment." });
    const duration = Number(form.hours) * 3600 + Number(form.minutes) * 60 + Number(form.seconds);
    setBusy(true);
    try {
      await timersApi.amend(entry.id, { file_no: form.file_no, description: form.description, billable: form.billable === "1", work_date: form.work_date, duration_seconds: duration, reason: form.reason.trim() });
      notify("Time entry amended.", "success");
      onSaved();
      onClose();
    } catch (error) {
      const list = {};
      Object.entries(error?.errors || {}).forEach(([key, value]) => (list[key] = value[0]));
      setErrors(list);
      notify(error?.message || "The entry could not be amended.", "error");
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="w-[95vw] max-w-5xl">
        <DialogHeader>
          <DialogTitle>Time Entry – {entry.fileNo}</DialogTitle>
          <DialogDescription>
            {entry.employee} · {day(entry.date)} · {hhmm(entry.startedAt)}–{hhmm(entry.endedAt)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5" noValidate>
          <FormGrid>
            <Field id="te-file" label="File Number" error={errors.file_no}>
              <Input id="te-file" value={form.file_no} onChange={set("file_no")} disabled={!mayAmend} />
            </Field>
            <Field id="te-date" label="Date" error={errors.work_date}>
              <Input id="te-date" type="date" value={form.work_date} onChange={set("work_date")} disabled={!mayAmend} />
            </Field>
            <Field id="te-billing" label="Billing Type">
              <select id="te-billing" value={form.billable} onChange={set("billable")} disabled={!mayAmend} className="h-9 w-full rounded-md border border-field-border bg-white px-3 text-sm">
                <option value="1">Billable</option>
                <option value="0">Non-billable</option>
              </select>
            </Field>
            <Locked id="te-original" label="Recorded Duration" value={clock(history.length ? history[history.length - 1].originalSeconds : entry.seconds, { long: true })} />
            <Field id="te-hours" label="Hours" error={errors.duration_seconds}>
              <Input id="te-hours" type="number" min="0" max="24" value={form.hours} onChange={set("hours")} disabled={!mayAmend} />
            </Field>
            <Field id="te-minutes" label="Minutes">
              <Input id="te-minutes" type="number" min="0" max="59" value={form.minutes} onChange={set("minutes")} disabled={!mayAmend} />
            </Field>
            <Field id="te-seconds" label="Seconds">
              <Input id="te-seconds" type="number" min="0" max="59" value={form.seconds} onChange={set("seconds")} disabled={!mayAmend} />
            </Field>
            <Locked id="te-employee" label="Employee" value={entry.employee || ""} />
            <FormCell span={4}>
              <Field id="te-desc" label="Work Description" error={errors.description}>
                <Textarea id="te-desc" rows={2} value={form.description} onChange={set("description")} disabled={!mayAmend} />
              </Field>
            </FormCell>
            {mayAmend && (
              <FormCell span={4}>
                <Field id="te-reason" label="Reason for Amendment" required error={errors.reason}>
                  <Input id="te-reason" value={form.reason} onChange={set("reason")} />
                </Field>
              </FormCell>
            )}
          </FormGrid>

          {history.length > 0 && (
            <section className="rounded-lg border border-container-border">
              <h3 className="flex items-center gap-2 border-b border-container-border px-4 py-2 text-sm font-bold">
                <History className="size-4" aria-hidden="true" /> Amendments
              </h3>
              <ul className="divide-y divide-container-border text-sm">
                {history.map((one) => (
                  <li key={one.id} className="px-4 py-2">
                    <span className="font-semibold">{clock(one.originalSeconds, { long: true })} → {clock(one.amendedSeconds, { long: true })}</span>
                    <span className="text-primary/70"> · {one.reason}</span>
                    <span className="block text-xs text-primary/60">
                      {one.by} · {new Date(one.at).toLocaleString("en-GB")}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <DialogFooter>
            <Button type="button" variant="cancel" onClick={onClose}>
              {mayAmend ? "Cancel" : "Close"}
            </Button>
            {mayAmend && (
              <Button type="submit" disabled={busy}>
                Save Amendment
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
