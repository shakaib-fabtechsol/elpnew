import { cn } from "@/lib/utils";

/** How each case status is marked: a soft pill with a dot. */
const STATUS_LOOK = {
  "Pending Approval": ["bg-amber-50 text-amber-700", "bg-amber-500"],
  "In Progress": ["bg-blue-50 text-blue-700", "bg-blue-600"],
  Completed: ["bg-emerald-50 text-emerald-700", "bg-emerald-600"],
  Rejected: ["bg-red-50 text-red-700", "bg-red-600"],
  Cancelled: ["bg-slate-100 text-slate-600", "bg-slate-400"],
};

export function OffboardingStatus({ status }) {
  const [pill, dot] = STATUS_LOOK[status] || STATUS_LOOK.Cancelled;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold",
        pill
      )}
    >
      <span aria-hidden="true" className={cn("size-2 rounded-full", dot)} />
      {status}
    </span>
  );
}

// The row of numbered steps is shared with the Payroll page.
export { default as StageTracker } from "@/components/shared/StageTracker";
