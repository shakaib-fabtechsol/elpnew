import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The "View ..." link in SADEED's tables - View Details, View All, View
 * Documents - drawn one way everywhere: plain text, not a button or a pill;
 * 13px, semi-bold, on an 18px line; #0B3B82, #0756B7 under the pointer; 6px
 * above it, and a 14px chevron 4px after the words.
 *
 * `to` makes it a link to a page; `onClick` a button that opens something on
 * this one (a window, a panel). The chevron turns with the language.
 */
const LOOK =
  "mt-1.5 inline-flex items-center gap-1 rounded-sm text-[13px]/[18px] font-semibold text-[#0B3B82] transition-colors hover:text-[#0756B7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function ViewLink({ children, to, state, onClick, className, ...props }) {
  const inner = (
    <>
      {children}
      <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
    </>
  );
  if (to) {
    return (
      <Link to={to} state={state} onClick={onClick} className={cn(LOOK, className)} {...props}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cn(LOOK, className)} {...props}>
      {inner}
    </button>
  );
}
