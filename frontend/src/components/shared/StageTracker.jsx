import { Check, Pause, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The stages of an End of Service case, as a row of numbered steps - the
 * same look as Add Employee's tracker: a filled navy circle for the step
 * being worked on, a green tick for the ones behind, grey for the ones ahead,
 * a red cross where the case stopped, and an amber pause where a step waits
 * on something outside SADEED (Payroll's bank file, Part V 19.18).
 *
 * `steps` is [{ key, label, note, state: "done" | "current" | "upcoming" | "failed" | "blocked" }].
 */
export default function StageTracker({ steps }) {
  return (
    <ol className="flex w-full items-start overflow-x-auto pb-1">
      {steps.map((step, index) => (
        <li key={step.key} className="relative flex min-w-[96px] flex-1 flex-col items-center text-center">
          {/* The line to the next step, drawn from this circle's centre. */}
          {index < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute start-1/2 top-[15px] h-0.5 w-full",
                step.state === "done" ? "bg-emerald-500" : "bg-slate-200"
              )}
            />
          )}
          <span
            aria-current={step.state === "current" ? "step" : undefined}
            className={cn(
              "relative z-[1] flex size-8 items-center justify-center rounded-full border-2 text-sm font-semibold",
              step.state === "done" && "border-emerald-500 bg-emerald-500 text-white",
              step.state === "current" && "border-[#354F6B] bg-[#354F6B] text-white",
              step.state === "upcoming" && "border-slate-200 bg-white text-slate-500",
              step.state === "failed" && "border-red-500 bg-red-500 text-white",
              step.state === "blocked" && "border-amber-400 bg-amber-50 text-amber-600"
            )}
          >
            {step.state === "done" ? (
              <Check className="size-4" strokeWidth={3} aria-hidden="true" />
            ) : step.state === "failed" ? (
              <X className="size-4" strokeWidth={3} aria-hidden="true" />
            ) : step.state === "blocked" ? (
              <Pause className="size-4" strokeWidth={3} aria-hidden="true" />
            ) : (
              index + 1
            )}
          </span>
          <span
            className={cn(
              "mt-2 px-1 text-xs leading-tight sm:text-[13px]",
              step.state === "current" ? "font-bold text-primary" : "font-medium text-primary/80"
            )}
          >
            {step.label}
          </span>
          {step.note && <span className="mt-0.5 px-1 text-[11px] text-muted-foreground">{step.note}</span>}
        </li>
      ))}
    </ol>
  );
}
