import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** How each step's state is drawn: the circle, the badge on it, the words. */
const STEP_STATE = {
  complete: { circle: "bg-emerald-100 text-emerald-700", word: "Complete", ink: "text-emerald-700", detail: "All required information is complete." },
  attention: { circle: "bg-slate-100 text-slate-600", word: "Needs Attention", ink: "text-orange-600" },
  progress: { circle: "bg-[#354F6B] text-white ring-8 ring-[#354F6B]/10", word: "In Progress", ink: "text-[#354F6B]", detail: "Complete this step to continue." },
  na: { circle: "bg-amber-100 text-amber-800", word: "Not Applicable", ink: "text-amber-700" },
  todo: { circle: "bg-slate-100 text-slate-500", word: "", ink: "text-muted-foreground" },
};

/**
 * Add Employee's steps - and a record's tabs - as a track of icons.
 *
 * Each step says where it stands: Complete (a green tick), Needs Attention
 * (a red mark, and what needs doing), In Progress (the one being filled in),
 * or Not Applicable (passed over, shown so the track stays the same shape -
 * it does not hold anybody up). Steps not reached yet show what they hold.
 * Only required, applicable information decides completion.
 */
export default function StepTracker({
  steps,
  active,
  // { [step]: "complete" | "attention" | "progress" | "na" | "todo" }
  states = {},
  // { [step]: "what needs doing" } for Needs Attention and Not Applicable
  details = {},
  canOpen = () => true,
  onSelect,
  label = "Add employee steps",
  plain = false,
  // The words under each state, where a page names them differently
  // (Add New Client: "Completed", "Not Started").
  words = {},
  // Smaller where the screen is (narrower than lg, or under 900px high):
  // smaller circles and no notes under the names, so the window keeps its
  // room for the form rather than for the track.
  compact = false,
}) {
  // The compact look's classes - written out in full, so Tailwind finds
  // them - applied only when asked for.
  const small = (classes) => (compact ? classes : "");
  return (
    <nav
      aria-label={label}
      className={cn("overflow-x-auto rounded-xl border border-container-border bg-card px-4 py-5", small("max-lg:py-2.5 [@media(max-height:899px)]:py-2.5"))}
    >
      <ol className="flex min-w-max">
        {steps.map((one, index) => {
          const state = plain ? (one.key === active ? "progress" : "todo") : states[one.key] || "todo";
          const look = { ...STEP_STATE[state], ...(words[state] !== undefined ? { word: words[state] } : {}) };
          const Icon = one.icon;
          const isActive = one.key === active;
          const reachable = canOpen(one.key);
          const last = index === steps.length - 1;
          const detail = details[one.key] || look.detail;
          return (
            <li key={one.key} className={cn("relative flex min-w-40 flex-1 flex-col items-center", small("max-lg:min-w-28 [@media(max-height:899px)]:min-w-28"))}>
              {/* The line on to the next step, green once this one is done. */}
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-7 h-1 rounded-full start-[calc(50%+34px)] end-[calc(-50%+34px)]",
                    small("max-lg:top-[18px] max-lg:start-[calc(50%+24px)] max-lg:end-[calc(-50%+24px)] [@media(max-height:899px)]:top-[18px] [@media(max-height:899px)]:start-[calc(50%+24px)] [@media(max-height:899px)]:end-[calc(-50%+24px)]"),
                    state === "complete" ? "bg-green-600" : "bg-slate-200"
                  )}
                />
              )}
              <button
                type="button"
                disabled={!reachable}
                onClick={() => onSelect(one.key)}
                aria-current={isActive ? "step" : undefined}
                className="flex flex-col items-center gap-2 rounded-md px-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
              >
                <span className={cn("relative flex size-14 items-center justify-center rounded-full transition-colors", look.circle, small("max-lg:size-10 [@media(max-height:899px)]:size-10"), state === "progress" && small("max-lg:ring-4 [@media(max-height:899px)]:ring-4"))}>
                  {Icon && <Icon className={cn("size-7", small("max-lg:size-5 [@media(max-height:899px)]:size-5"))} strokeWidth={1.6} aria-hidden="true" />}
                  {state === "complete" && (
                    <span className="absolute -end-1 -top-1 flex size-6 items-center justify-center rounded-full bg-green-600 text-white ring-2 ring-white">
                      <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                  {state === "attention" && (
                    <span className="absolute -end-1 -top-1 flex size-6 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white ring-2 ring-white">
                      !
                    </span>
                  )}
                </span>
                <span className={cn("max-w-44 text-sm font-semibold leading-tight", isActive ? "text-[#354F6B]" : "text-primary")}>
                  {one.label}
                </span>
                {/* The notes under the name go when the track is compact. */}
                <span className={cn("contents", small("max-lg:hidden [@media(max-height:899px)]:hidden"))}>
                {look.word ? (
                  <>
                    <span className={cn("text-sm font-semibold leading-tight", look.ink)}>{look.word}</span>
                    {detail && (
                      <span className="max-w-44 text-xs leading-snug text-muted-foreground">{detail}</span>
                    )}
                  </>
                ) : (
                  one.note && (
                    <span className="max-w-44 text-xs leading-snug text-muted-foreground">{one.note}</span>
                  )
                )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
