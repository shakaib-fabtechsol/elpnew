import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * One of the Global Header's icons: white on the navy bar, its name and what
 * it does said on hover (Global Header 9.15) and to a screen reader.
 */
export const HeaderIcon = forwardRef(function HeaderIcon({ icon: Icon, label, hint, dot = false, count, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      title={hint ? label + " – " + hint : label}
      aria-label={label + (count ? ", " + count + " unread" : "")}
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center rounded-md text-white transition-colors hover:bg-white/10",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 data-[state=open]:bg-white/15",
        className
      )}
      {...props}
    >
      {Icon && <Icon strokeWidth={1.75} className="size-[22px]" aria-hidden="true" />}
      {children}
      {count > 0 ? (
        <span aria-hidden="true" className="absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold leading-none text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : (
        dot && <span aria-hidden="true" className="absolute end-1.5 top-1.5 size-2.5 rounded-full bg-[#EF4444] ring-2 ring-[#354F6B]" />
      )}
    </button>
  );
});

/**
 * The header's standard popup (Global Header 8, "standardise the design of
 * popups"): white, a title row with a way to close it, a body that scrolls
 * inside itself, and the way to the full page at the foot.
 *
 * Its data is loaded when it opens (9.4): `onOpenChange` is where a popup
 * starts loading.
 */
export default function HeaderPopup({ trigger, title, icon: Icon, open, onOpenChange, footer, children, width = "w-[min(400px,calc(100vw-16px))]", headerExtra }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className={cn("flex max-h-[min(560px,calc(100vh-88px))] flex-col p-0", width)}>
        <div className="flex items-center gap-2.5 border-b border-container-border px-4 py-3">
          {Icon && <Icon strokeWidth={1.75} className="size-5 shrink-0" aria-hidden="true" />}
          <h2 className="text-base font-bold">{title}</h2>
          <div className="ms-auto flex items-center gap-1">
            {headerExtra}
            <PopoverClose className="rounded-md p-1.5 text-primary/70 hover:bg-menu-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={"Close " + title}>
              <X className="size-4" aria-hidden="true" />
            </PopoverClose>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-container-border px-4 py-3">{footer}</div>}
      </PopoverContent>
    </Popover>
  );
}

/** The quiet link at a popup's foot to the tool's full page. */
export function PopupFooterLink({ to, children, onNavigate }) {
  return (
    <Link to={to} onClick={onNavigate} className="block w-full rounded-md py-1.5 text-center text-sm font-semibold text-[#354F6B] hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {children}
    </Link>
  );
}

/** A popup's group heading: "Overdue", "This Morning". */
export function PopupGroup({ title, count, children, tone }) {
  return (
    <section className="py-2">
      <h3 className={cn("flex items-center gap-2 px-4 pb-1 text-xs font-bold uppercase tracking-wide text-primary/60", tone)}>
        {title}
        {count != null && <span className="font-semibold">({count})</span>}
      </h3>
      {children}
    </section>
  );
}

/** What a popup shows while it loads, when empty, or when it could not load. */
export function PopupState({ status, empty, onRetry }) {
  if (status === "loading") return <p className="px-4 py-8 text-center text-sm text-primary/60">Loading…</p>;
  if (status === "failed")
    return (
      <div className="px-4 py-8 text-center text-sm">
        <p className="text-primary/70">This could not be loaded.</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 font-semibold text-[#354F6B] underline">
            Try again
          </button>
        )}
      </div>
    );
  return <p className="px-4 py-8 text-center text-sm text-primary/60">{empty}</p>;
}
