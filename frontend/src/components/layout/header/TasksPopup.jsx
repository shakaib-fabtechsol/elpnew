import { useState } from "react";
import { Link } from "react-router-dom";
import { ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { tasksApi } from "@/lib/api/modules/header";
import HeaderPopup, { HeaderIcon, PopupFooterLink, PopupGroup, PopupState } from "./HeaderPopup";

/**
 * Tasks & Follow-ups (Global Header 2.5): the person's own, from the firm's
 * one task list - overdue, due today and upcoming - each opening the task
 * itself, and the way to the full page. Nothing is copied: the popup reads
 * the same records Today and the Tasks page change.
 */
export const STATUS_LABEL = { open: "Open", in_progress: "In Progress", completed: "Completed" };
const STATUS_TONE = {
  open: "bg-slate-100 text-primary",
  in_progress: "bg-[#DCEAF7] text-[#354F6B]",
  completed: "bg-emerald-50 text-emerald-700",
};
const shortDate = (day) => (day ? new Date(day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

export function TaskLine({ task, onNavigate }) {
  return (
    <Link
      to={"/profile/tasks?task=" + task.id}
      onClick={onNavigate}
      className="flex items-start gap-3 px-4 py-2 hover:bg-menu-hover focus-visible:bg-menu-hover focus-visible:outline-none"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{task.title}</span>
        <span className="text-xs text-primary/60">
          {task.kind === "follow_up" ? "Follow-up" : "Task"}
          {task.fileNo && " · " + task.fileNo}
          {task.dueOn && " · " + (task.overdue ? "Was due " : "Due ") + shortDate(task.dueOn)}
          {task.dueTime && " " + task.dueTime}
        </span>
      </span>
      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_TONE[task.status])}>{STATUS_LABEL[task.status]}</span>
    </Link>
  );
}

export default function TasksPopup() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ status: "idle", data: null });

  const load = () => {
    setState((now) => ({ status: now.data ? "ready" : "loading", data: now.data }));
    tasksApi
      .summary()
      .then((data) => setState({ status: "ready", data }))
      .catch(() => setState((now) => ({ status: now.data ? "ready" : "failed", data: now.data })));
  };
  const toggle = (next) => {
    setOpen(next);
    if (next) load();
  };
  const close = () => setOpen(false);
  const data = state.data;
  const none = data && !data.overdue.length && !data.today.length && !data.upcoming.length;

  return (
    <HeaderPopup
      open={open}
      onOpenChange={toggle}
      title="Tasks & Follow-ups"
      icon={ListChecks}
      trigger={<HeaderIcon icon={ListChecks} label="Tasks & Follow-ups" hint="What is assigned to you and where it stands" />}
      footer={<PopupFooterLink to="/profile/tasks" onNavigate={close}>View All Tasks &amp; Follow-ups</PopupFooterLink>}
    >
      {!data || none ? (
        <PopupState status={state.status === "ready" ? "empty" : state.status} empty="Nothing assigned to you is due." onRetry={load} />
      ) : (
        <>
          {data.overdue.length > 0 && (
            <PopupGroup title="Overdue" count={data.overdue.length} tone="text-[#EF4444]">
              {data.overdue.map((task) => <TaskLine key={task.id} task={task} onNavigate={close} />)}
            </PopupGroup>
          )}
          {data.today.length > 0 && (
            <PopupGroup title="Due Today" count={data.today.length}>
              {data.today.map((task) => <TaskLine key={task.id} task={task} onNavigate={close} />)}
            </PopupGroup>
          )}
          {data.upcoming.length > 0 && (
            <PopupGroup title="Upcoming" count={data.upcoming.length}>
              {data.upcoming.map((task) => <TaskLine key={task.id} task={task} onNavigate={close} />)}
            </PopupGroup>
          )}
        </>
      )}
    </HeaderPopup>
  );
}
