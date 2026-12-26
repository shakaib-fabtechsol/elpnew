import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, BadgeCheck, Bell, CalendarDays, CheckCircle2, Circle, Clock, ListChecks, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { appointmentsApi, clock, tasksApi } from "@/lib/api/modules/header";
import { noticesApi } from "@/lib/api/modules/payroll";
import { notify } from "@/lib/api/notice";
import { secondsOf, timekeeper, useTimekeeper } from "@/lib/timekeeper";
import { AppointmentLine } from "@/components/layout/header/CalendarPopup";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * Today (Global Header & Navigation 4.1): what the person should get done
 * today - priorities, tasks and follow-ups due, hearings and appointments,
 * what waits on them, updates on their work, approvals on their requests and
 * money paid to them. A daily workspace, not a dashboard of figures.
 *
 * Everything here is the original record: ticking a task done here completes
 * it in the Tasks page, the header's popup and everywhere else (criterion 9).
 */
const ACTION_KINDS = ["payroll-approval", "client-conflict-review", "salary-method-approval", "account-recovery"];
const isApproval = (kind) => /approved|decided|returned/.test(kind || "") && !kind.startsWith("payroll-approval");
const isPayment = (kind) => kind === "salary-deposited" || /paid|disburs/.test(kind || "");

function Card({ title, icon, count, children, to, toLabel, className }) {
  const Icon = icon;
  return (
    <section className={cn("flex flex-col rounded-[10px] border border-container-border bg-white", className)}>
      <h2 className="flex items-center gap-2 border-b border-container-border px-4 py-3 text-base font-bold text-primary">
        <Icon strokeWidth={1.75} className="size-5" aria-hidden="true" />
        {title}
        {count != null && <span className="font-semibold text-primary/60">({count})</span>}
        {to && (
          <Link to={to} className="ms-auto text-sm font-semibold text-[#354F6B] hover:underline">
            {toLabel}
          </Link>
        )}
      </h2>
      <div className="flex-1">{children}</div>
    </section>
  );
}

const Empty = ({ children }) => <p className="px-4 py-6 text-center text-sm text-primary/60">{children}</p>;
const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function NoticeList({ rows, empty }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-container-border">
      {rows.slice(0, 8).map((one) => (
        <li key={one.id}>
          <Link to={one.href || "/"} className="block px-4 py-2.5 hover:bg-menu-hover">
            <span className={cn("block text-sm", !one.read && "font-semibold")}>{one.title}</span>
            <span className="text-xs text-primary/60">
              {one.body ? one.body + " · " : ""}
              {when(one.createdAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Today() {
  const [tasks, setTasks] = useState(null);
  const [appointments, setAppointments] = useState(null);
  const [notices, setNotices] = useState(null);
  const keeper = useTimekeeper();

  const load = useCallback(() => {
    tasksApi.summary().then(setTasks).catch(() => setTasks({ overdue: [], today: [], upcoming: [], failed: true }));
    appointmentsApi.list().then(setAppointments).catch(() => setAppointments([]));
    noticesApi.list().then((rows) => setNotices(rows || [])).catch(() => setNotices([]));
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 60 * 1000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  const complete = async (task) => {
    try {
      await tasksApi.update(task.id, { status: task.status === "completed" ? "open" : "completed" });
      load();
    } catch (error) {
      notify(error?.message || "The task could not be updated.", "error");
    }
  };

  const due = tasks ? [...tasks.overdue, ...tasks.today] : [];
  const priorities = due.filter((task) => task.priority === "high" || task.overdue);
  const list = notices || [];
  const actions = list.filter((one) => ACTION_KINDS.includes(one.kind) && !one.read);
  const approvals = list.filter((one) => isApproval(one.kind));
  const payments = list.filter((one) => isPayment(one.kind));
  const updates = list.filter((one) => !ACTION_KINDS.includes(one.kind) && !isApproval(one.kind) && !isPayment(one.kind));
  const first = (CURRENT_USER.name || "").split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold text-primary">
          {greeting}
          {first ? ", " + first : ""}. {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
        </p>
        {keeper.current && (
          <button type="button" onClick={() => timekeeper.toggle(keeper.current.id).catch(() => {})} className="inline-flex items-center gap-2 rounded-md border border-container-border bg-white px-3 py-1.5 text-sm font-semibold text-primary hover:bg-menu-hover">
            <Clock className="size-4" aria-hidden="true" />
            {keeper.current.status === "paused" ? "Paused" : "Running"}: {keeper.current.fileNo} – {clock(secondsOf(keeper.current, keeper.now))}
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Work Priorities" icon={AlertCircle} count={tasks ? priorities.length : null}>
          {!tasks ? (
            <Empty>Loading…</Empty>
          ) : !priorities.length ? (
            <Empty>Nothing urgent. Overdue and high-priority work shows here.</Empty>
          ) : (
            <TaskList rows={priorities} onToggle={complete} />
          )}
        </Card>

        <Card title="Appointments & Hearings" icon={CalendarDays} count={appointments ? appointments.length : null} to="/calendar" toLabel="Calendar">
          {!appointments ? <Empty>Loading…</Empty> : !appointments.length ? <Empty>Nothing scheduled today.</Empty> : <div className="py-1">{appointments.map((row) => <AppointmentLine key={row.id} row={row} />)}</div>}
        </Card>

        <Card title="Due Tasks & Follow-ups" icon={ListChecks} count={tasks ? due.length : null} to="/profile/tasks" toLabel="All tasks">
          {!tasks ? <Empty>Loading…</Empty> : !due.length ? <Empty>Nothing due today.</Empty> : <TaskList rows={due} onToggle={complete} />}
        </Card>

        <Card title="Actions Requiring Your Intervention" icon={Bell} count={notices ? actions.length : null}>
          {!notices ? <Empty>Loading…</Empty> : <NoticeList rows={actions} empty="Nothing is waiting on you." />}
        </Card>

        <Card title="Updates on Your Work" icon={Circle} count={notices ? updates.length : null}>
          {!notices ? <Empty>Loading…</Empty> : <NoticeList rows={updates} empty="No updates." />}
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card title="Approvals Received" icon={BadgeCheck} count={notices ? approvals.length : null}>
            {!notices ? <Empty>Loading…</Empty> : <NoticeList rows={approvals} empty="No decisions on your requests yet." />}
          </Card>
          <Card title="Payments to You" icon={Wallet} count={notices ? payments.length : null}>
            {!notices ? <Empty>Loading…</Empty> : <NoticeList rows={payments} empty="No payments recorded." />}
          </Card>
        </div>
      </div>
    </div>
  );
}

function TaskList({ rows, onToggle }) {
  return (
    <ul className="divide-y divide-container-border">
      {rows.map((task) => (
        <li key={task.id} className="flex items-center gap-3 px-4 py-2.5">
          <button type="button" onClick={() => onToggle(task)} aria-label={(task.status === "completed" ? "Reopen " : "Complete ") + task.title} className="shrink-0 text-[#354F6B] hover:text-[#10B981]">
            {task.status === "completed" ? <CheckCircle2 className="size-5 text-[#10B981]" aria-hidden="true" /> : <Circle className="size-5" aria-hidden="true" />}
          </button>
          <Link to={"/profile/tasks?task=" + task.id} className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-primary">{task.title}</span>
            <span className="text-xs text-primary/60">
              {task.fileNo ? task.fileNo + " · " : ""}
              {task.overdue ? <span className="font-semibold text-[#EF4444]">Overdue</span> : task.dueTime ? "Due " + task.dueTime : "Due today"}
              {task.priority === "high" && " · High priority"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
