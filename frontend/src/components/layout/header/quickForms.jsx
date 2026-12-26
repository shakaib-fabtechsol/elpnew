import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormCell, FormGrid } from "@/components/shared/formFields";
import { appointmentsApi, messagesApi, tasksApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { can } from "@/lib/access";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * The quick forms behind Manual Create and Smart Create's review (Global
 * Header 2.4), and the add buttons of the Tasks, Calendar and Inbox pages.
 * Each saves through the same endpoint, under the person's own permissions;
 * `viaAi` marks one that started as a SADEED AI draft, for the audit log.
 * Four fields to a row, as every SADEED form.
 */
const SELECT = "h-9 w-full rounded-md border border-field-border bg-white px-3 text-sm text-primary";
const today = () => new Date().toISOString().slice(0, 10);

function useRecipients(enabled = true) {
  const [people, setPeople] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    messagesApi
      .recipients()
      .then((rows) => live && setPeople(rows || []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [enabled]);
  return people;
}

function errorsOf(error) {
  const out = {};
  Object.entries(error?.errors || error?.data?.errors || {}).forEach(([key, list]) => (out[key] = Array.isArray(list) ? list[0] : list));
  return out;
}

function Footer({ busy, onCancel, label }) {
  return (
    <div className="flex justify-end gap-2 border-t border-container-border pt-4">
      <Button type="button" variant="cancel" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : label}
      </Button>
    </div>
  );
}

export function TaskForm({ initial = {}, viaAi = false, onSaved, onCancel }) {
  const mayAssign = can("tasks.create");
  const people = useRecipients(mayAssign);
  const [form, setForm] = useState({
    title: initial.title || "",
    kind: initial.kind || "task",
    file_no: initial.fileNo || "",
    due_on: initial.date || initial.dueOn || "",
    due_time: initial.startTime || initial.dueTime || "",
    priority: initial.priority || "medium",
    assignee_id: initial.assigneeId ? String(initial.assigneeId) : "",
    details: initial.details || "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((now) => ({ ...now, [key]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return setErrors({ title: "Please fill in this field" });
    setBusy(true);
    try {
      const body = { ...form, title: form.title.trim(), assignee_id: form.assignee_id ? Number(form.assignee_id) : null, due_on: form.due_on || null, due_time: form.due_time || null, via_ai: viaAi };
      if (!mayAssign) delete body.assignee_id;
      const saved = initial.id ? await tasksApi.update(initial.id, body) : await tasksApi.create(body);
      notify(initial.id ? "Task updated." : "Task added.", "success");
      onSaved?.(saved);
    } catch (error) {
      setErrors(errorsOf(error));
      notify(error?.message || "The task could not be saved.", "error");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <FormGrid>
        <FormCell span={2}>
          <Field id="task-title" label="Title" required error={errors.title}>
            <Input id="task-title" autoFocus value={form.title} onChange={set("title")} />
          </Field>
        </FormCell>
        <Field id="task-kind" label="Type">
          <select id="task-kind" className={SELECT} value={form.kind} onChange={set("kind")}>
            <option value="task">Task</option>
            <option value="follow_up">Follow-up</option>
          </select>
        </Field>
        <Field id="task-file" label="File Number" error={errors.file_no}>
          <Input id="task-file" value={form.file_no} onChange={set("file_no")} placeholder="e.g. M4587" />
        </Field>
        <Field id="task-due" label="Due Date" error={errors.due_on}>
          <Input id="task-due" type="date" value={form.due_on} onChange={set("due_on")} />
        </Field>
        <Field id="task-time" label="Due Time" error={errors.due_time}>
          <Input id="task-time" type="time" value={form.due_time} onChange={set("due_time")} />
        </Field>
        <Field id="task-priority" label="Priority">
          <select id="task-priority" className={SELECT} value={form.priority} onChange={set("priority")}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </Field>
        <Field id="task-assignee" label="Assigned To" error={errors.assignee_id}>
          <select id="task-assignee" className={SELECT} value={form.assignee_id} onChange={set("assignee_id")} disabled={!mayAssign}>
            <option value="">{CURRENT_USER.name ? CURRENT_USER.name + " (me)" : "Me"}</option>
            {people.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </Field>
        <FormCell span={4}>
          <Field id="task-details" label="Details">
            <Textarea id="task-details" rows={3} value={form.details} onChange={set("details")} />
          </Field>
        </FormCell>
      </FormGrid>
      <Footer busy={busy} onCancel={onCancel} label={initial.id ? "Save Task" : "Add Task"} />
    </form>
  );
}

export function AppointmentForm({ initial = {}, viaAi = false, onSaved, onCancel }) {
  const [form, setForm] = useState({
    title: initial.title || "",
    kind: initial.appointmentKind || initial.kind || "meeting",
    date: initial.date || (initial.startsAt ? initial.startsAt.slice(0, 10) : today()),
    start: initial.startTime || (initial.startsAt ? new Date(initial.startsAt).toTimeString().slice(0, 5) : ""),
    end: initial.endTime || (initial.endsAt ? new Date(initial.endsAt).toTimeString().slice(0, 5) : ""),
    method: initial.method || "in_person",
    location: initial.location || "",
    file_no: initial.fileNo || "",
    notes: initial.notes || initial.details || "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((now) => ({ ...now, [key]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    const missing = {};
    ["title", "date", "start", "end"].forEach((key) => !String(form[key]).trim() && (missing[key] = "Please fill in this field"));
    if (form.start && form.end && form.end <= form.start) missing.end = "The end must be after the start.";
    if (Object.keys(missing).length) return setErrors(missing);
    setBusy(true);
    try {
      const at = (time) => new Date(form.date + "T" + time).toISOString();
      const body = { title: form.title.trim(), kind: form.kind, starts_at: at(form.start), ends_at: at(form.end), method: form.method, location: form.location || null, file_no: form.file_no || null, notes: form.notes || null, via_ai: viaAi };
      const saved = initial.id ? await appointmentsApi.update(initial.id, body) : await appointmentsApi.create(body);
      notify(initial.id ? "Appointment updated." : "Appointment added.", "success");
      onSaved?.(saved);
    } catch (error) {
      setErrors(errorsOf(error));
      notify(error?.message || "The appointment could not be saved.", "error");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <FormGrid>
        <FormCell span={2}>
          <Field id="appt-title" label="Title" required error={errors.title}>
            <Input id="appt-title" autoFocus value={form.title} onChange={set("title")} placeholder="e.g. Hearing – Commercial Court" />
          </Field>
        </FormCell>
        <Field id="appt-kind" label="Type" required>
          <select id="appt-kind" className={SELECT} value={form.kind} onChange={set("kind")}>
            <option value="hearing">Hearing</option>
            <option value="meeting">Meeting</option>
            <option value="appointment">Appointment</option>
          </select>
        </Field>
        <Field id="appt-file" label="File Number">
          <Input id="appt-file" value={form.file_no} onChange={set("file_no")} placeholder="e.g. M4587" />
        </Field>
        <Field id="appt-date" label="Date" required error={errors.date}>
          <Input id="appt-date" type="date" value={form.date} onChange={set("date")} />
        </Field>
        <Field id="appt-start" label="Start Time" required error={errors.start}>
          <Input id="appt-start" type="time" value={form.start} onChange={set("start")} />
        </Field>
        <Field id="appt-end" label="End Time" required error={errors.end || errors.ends_at}>
          <Input id="appt-end" type="time" value={form.end} onChange={set("end")} />
        </Field>
        <Field id="appt-method" label="Communication Method">
          <select id="appt-method" className={SELECT} value={form.method} onChange={set("method")}>
            <option value="in_person">In person</option>
            <option value="online">Online</option>
            <option value="phone">Phone</option>
          </select>
        </Field>
        <FormCell span={4}>
          <Field id="appt-location" label="Location or Link">
            <Input id="appt-location" value={form.location} onChange={set("location")} />
          </Field>
        </FormCell>
        <FormCell span={4}>
          <Field id="appt-notes" label="Notes">
            <Textarea id="appt-notes" rows={2} value={form.notes} onChange={set("notes")} />
          </Field>
        </FormCell>
      </FormGrid>
      <Footer busy={busy} onCancel={onCancel} label={initial.id ? "Save Appointment" : "Add Appointment"} />
    </form>
  );
}

export function MessageForm({ initial = {}, viaAi = false, onSaved, onCancel }) {
  const people = useRecipients(true);
  const [form, setForm] = useState({
    recipient_id: initial.recipientId ? String(initial.recipientId) : "",
    subject: initial.title || initial.subject || "",
    related_type: initial.relatedType || (initial.fileNo ? "case" : ""),
    related_ref: initial.relatedRef || initial.fileNo || "",
    body: initial.details || initial.body || "",
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((now) => ({ ...now, [key]: event.target.value }));

  // A recipient the AI named, matched to a colleague when the name is clear.
  useEffect(() => {
    if (form.recipient_id || !initial.recipientName || !people.length) return;
    const name = initial.recipientName.toLowerCase();
    const match = people.filter((one) => one.name.toLowerCase().includes(name));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filled once the colleagues arrive
    if (match.length === 1) setForm((now) => ({ ...now, recipient_id: String(match[0].id) }));
  }, [people, initial.recipientName, form.recipient_id]);

  const save = async (event) => {
    event.preventDefault();
    const missing = {};
    if (!form.recipient_id) missing.recipient_id = "Please fill in this field";
    if (!form.body.trim()) missing.body = "Please fill in this field";
    if (Object.keys(missing).length) return setErrors(missing);
    setBusy(true);
    try {
      const saved = await messagesApi.send({ ...form, recipient_id: Number(form.recipient_id), related_type: form.related_type || null, related_ref: form.related_type ? form.related_ref : null, via_ai: viaAi });
      notify("Message sent.", "success");
      onSaved?.(saved);
    } catch (error) {
      setErrors(errorsOf(error));
      notify(error?.message || "The message could not be sent.", "error");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <FormGrid>
        <Field id="msg-to" label="To" required error={errors.recipient_id}>
          <select id="msg-to" className={SELECT} value={form.recipient_id} onChange={set("recipient_id")}>
            <option value="">Choose a colleague</option>
            {people.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="msg-subject" label="Subject">
          <Input id="msg-subject" value={form.subject} onChange={set("subject")} />
        </Field>
        <Field id="msg-related" label="Related To">
          <select id="msg-related" className={SELECT} value={form.related_type} onChange={set("related_type")}>
            <option value="">Nothing</option>
            <option value="client">Client</option>
            <option value="case">Case</option>
            <option value="service">Legal Service</option>
          </select>
        </Field>
        <Field id="msg-ref" label="Reference" error={errors.related_ref}>
          <Input id="msg-ref" value={form.related_ref} onChange={set("related_ref")} disabled={!form.related_type} placeholder="File or client number" />
        </Field>
        <FormCell span={4}>
          <Field id="msg-body" label="Message" required error={errors.body}>
            <Textarea id="msg-body" rows={4} value={form.body} onChange={set("body")} />
          </Field>
        </FormCell>
      </FormGrid>
      <Footer busy={busy} onCancel={onCancel} label="Send" />
    </form>
  );
}
