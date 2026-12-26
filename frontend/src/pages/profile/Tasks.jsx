import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Trash2 } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TaskForm } from "@/components/layout/header/quickForms";
import { tasksApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";
import { confirmAction } from "@/lib/confirm";

/**
 * Tasks and follow-ups (Global Header 2.4, "View All Tasks"): the one central
 * list the header's Tasks popup reads from. A tick completes a task; opening
 * one edits it. Those allowed may see everyone's tasks.
 */
const STATUS = { open: "Open", in_progress: "In Progress", completed: "Completed" };
const PRIORITY = { high: "High", medium: "Medium", low: "Low" };
const day = (iso) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-GB") : "");

const FIELDS = [
  { key: "who", label: "Whose Tasks", type: "radio", options: [{ value: "all", label: "Mine" }, { value: "everyone", label: "Everyone" }] },
  { key: "status", label: "Status", type: "checkbox", options: Object.entries(STATUS).map(([value, label]) => ({ value, label })) },
  { key: "priority", label: "Priority", type: "checkbox", options: Object.entries(PRIORITY).map(([value, label]) => ({ value, label })) },
  { key: "kind", label: "Type", type: "radio", options: [{ value: "all", label: "All" }, { value: "task", label: "Task" }, { value: "follow_up", label: "Follow-up" }] },
];
const within = (chosen, value) => !Array.isArray(chosen) || !chosen.length || chosen.includes(value);

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({});
  const [state, setState] = useState({ status: "loading", data: null });
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const everyone = filters.who === "everyone";

  const load = useCallback(() => {
    setState((now) => ({ ...now, status: now.data ? "ready" : "loading" }));
    tasksApi
      .list({ all: everyone ? 1 : undefined })
      .then((data) => setState({ status: "ready", data }))
      .catch(() => setState((now) => ({ status: "failed", data: now.data })));
  }, [everyone]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list for the chosen filters
  useEffect(() => load(), [load]);

  const toggle = async (row) => {
    try {
      await tasksApi.update(row.id, { status: row.status === "completed" ? "open" : "completed" });
      load();
    } catch (error) {
      notify(error?.message || "The task could not be updated.", "error");
    }
  };

  const rows = useMemo(
    () =>
      (state.data?.tasks || [])
        .filter((row) => within(filters.status, row.status) && within(filters.priority, row.priority) && (!filters.kind || filters.kind === "all" || row.kind === filters.kind))
        .map((row) => ({ ...row, typeText: row.kind === "follow_up" ? "Follow-up" : "Task", due: [day(row.dueOn), row.dueTime].filter(Boolean).join(" "), priorityText: PRIORITY[row.priority], statusText: STATUS[row.status] })),
    [state.data, filters.status, filters.priority, filters.kind],
  );
  const fields = state.data?.mayViewAll ? FIELDS : FIELDS.filter((one) => one.key !== "who");
  const openId = Number(params.get("task")) || null;
  const open = (state.data?.tasks || []).find((one) => one.id === openId) || null;
  const close = () => setParams({}, { replace: true });

  const columns = [
    {
      key: "done",
      header: "",
      width: "5%",
      sort: false,
      render: (_, row) => (
        <span onClick={(event) => event.stopPropagation()} className="flex justify-center">
          <Checkbox checked={row.status === "completed"} onCheckedChange={() => toggle(row)} aria-label={row.status === "completed" ? "Mark as not done" : "Mark as done"} />
        </span>
      ),
    },
    { key: "title", header: "Task", sort: "text", cellClassName: "text-start", render: (value, row) => <span className={row.status === "completed" ? "text-primary/50 line-through" : ""}>{value}</span> },
    { key: "typeText", header: "Type", sort: "text", width: "9%" },
    { key: "fileNo", header: "File No.", sort: "text", width: "9%" },
    { key: "due", header: "Due", sort: "date", width: "12%", render: (value, row) => <span className={row.overdue ? "font-semibold text-red-600" : ""}>{value}</span> },
    { key: "priorityText", header: "Priority", width: "9%", render: (value, row) => <Badge variant={row.priority === "high" ? "destructive" : row.priority === "medium" ? "warning" : "secondary"}>{value}</Badge> },
    { key: "statusText", header: "Status", sort: "text", width: "11%" },
    { key: "assignee", header: "Assigned To", sort: "text", width: "13%" },
  ];

  const remove = async () => {
    if (!(await confirmAction({ title: "Remove this task?", message: "It is taken off everyone's list.", confirmLabel: "Remove" }))) return;
    try {
      await tasksApi.remove(open.id);
      notify("Task removed.", "success");
      close();
      load();
    } catch (error) {
      notify(error?.message || "The task could not be removed.", "error");
    }
  };

  return (
    <>
      <DataTable
        tableId="tasks"
        columns={columns}
        data={rows}
        itemLabel="tasks"
        searchPlaceholder="Search tasks..."
        exportFileName="tasks.csv"
        isLoading={state.status === "loading"}
        loadError={state.status === "failed"}
        onRetry={load}
        filters={<FilterPanel fields={fields} value={filters} onChange={setFilters} />}
        onRowClick={(row) => setParams({ task: row.id })}
        onAdd={() => setAdding(true)}
        addLabel="Add Task"
        currentPage={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
      <Dialog open={adding || Boolean(open)} onOpenChange={(next) => !next && (adding ? setAdding(false) : close())}>
        <DialogContent className="w-[95vw] max-w-5xl">
          <DialogHeader>
            <DialogTitle>{open ? "Task" : "Add Task"}</DialogTitle>
            <DialogDescription>{open ? (open.createdBy ? "Added by " + open.createdBy + "." : "") : "A task or follow-up, for you or a colleague."}</DialogDescription>
          </DialogHeader>
          {open && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-primary/70">Status</span>
              {Object.entries(STATUS).map(([value, label]) => (
                <Button key={value} type="button" size="sm" variant={open.status === value ? "default" : "outline"} onClick={() => tasksApi.update(open.id, { status: value }).then(load).catch((error) => notify(error?.message || "The task could not be updated.", "error"))}>
                  {label}
                </Button>
              ))}
              <Button type="button" size="sm" variant="outline" className="ms-auto text-red-600" onClick={remove}>
                <Trash2 className="size-4" aria-hidden="true" /> Remove
              </Button>
            </div>
          )}
          {(adding || open) && (
            <TaskForm
              key={open?.id || "new"}
              initial={open || {}}
              onSaved={() => {
                setAdding(false);
                close();
                load();
              }}
              onCancel={() => (adding ? setAdding(false) : close())}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
