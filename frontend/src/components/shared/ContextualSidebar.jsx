import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { ArrowLeft, ChevronDown, ChevronsLeft, ChevronsRight, Menu } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { usePreference } from "@/lib/preferences";

/**
 * SADEED Contextual Sidebar - the SADEED Design System's navigation for one
 * record (an employee, a client, a case, a bank account).
 *
 * The content changes from module to module (the photo or logo, the name,
 * the number, the sections); the look and the behaviour do not:
 *
 *   Expanded 240px, collapsed 64px, #F1F5F9 with a 1px #E2E8F0 border, 10px
 *   radius, no shadow, 8px padding. Items 36px high, 6px radius, 4px apart,
 *   18px icons at 1.5 stroke. Text and icons #35495A; hover #EDF5FC; the
 *   current item #DCEAF7 with #354F6B text, the same in both states.
 *
 *   The Expand/Collapse button is always at the top. Under it the photo, the
 *   name and the number, then Back on its own row, then the sections.
 *   Collapsed: the photo and the icons only, each with a tooltip on hover
 *   and keyboard focus. The choice is remembered for every record page, the
 *   rail stays in view while the page scrolls, the page widens when it
 *   collapses, and the change takes 180ms.
 *
 * Below 1024px the rail gives its room back to the page: the record's name
 * with a button that opens the same navigation as a panel.
 *
 * Props:
 *   photo     the record's photo or logo, drawn to fill a circle
 *   title     the record's name
 *   code      its number (EMP0001)
 *   status    its standing, after the number; statusTone "positive" is green
 *   meta      further lines under the name (job title, department)
 *   backTo / backLabel   where Back goes, and what it says
 *   groups    [{key, label, icon, link: true}] for a section of its own, or
 *             [{key, label, icon, items: [{key, label, count}]}] for a group
 *   active / onSelect    the section on screen, and moving to another
 */

// Folded or open: kept on the server for the person, so it follows them to
// any device (Part I 5.2). One setting for every sidebar in SADEED.
const STORE = "sidebar:collapsed";
const LEGACY = "sadeed.contextual-sidebar.collapsed";
const WIDE = "(min-width: 1024px)";

function useWide() {
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.(WIDE).matches
  );
  useEffect(() => {
    const query = window.matchMedia?.(WIDE);
    if (!query) return undefined;
    const change = () => setWide(query.matches);
    change();
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return wide;
}

const isRtl = () =>
  typeof document !== "undefined" && document.documentElement.dir === "rtl";

/* The standard, written out once. Literal classes: Tailwind only builds what
   it can read in the source. */
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#354F6B] focus-visible:ring-offset-1 focus-visible:ring-offset-[#F1F5F9]";
const ITEM =
  "flex h-9 w-full shrink-0 items-center gap-2.5 rounded-[6px] text-sm text-[#35495A] transition-colors duration-150";
const ITEM_IDLE = "font-medium hover:bg-[#EDF5FC]";
const ITEM_CURRENT = "bg-[#DCEAF7] font-semibold text-[#354F6B]";
const ICON = "size-[18px] shrink-0";
const RULE = "my-1 h-px shrink-0 bg-[#E2E8F0]";

/**
 * The one tooltip of the sidebar: beside the item, away from the rail, on
 * hover and on keyboard focus alike. Drawn in a portal so the rail's own
 * scrolling cannot clip it.
 */
function Tip({ label, enabled = true, className = "flex w-full", children }) {
  const anchor = useRef(null);
  const [place, setPlace] = useState(null);

  if (!enabled || !label) return children;

  // Placed when it opens, from where the item is on screen at that moment.
  const show = () => {
    const box = anchor.current?.getBoundingClientRect();
    if (!box) return;
    setPlace(
      isRtl()
        ? { top: box.top + box.height / 2, right: window.innerWidth - box.left + 8 }
        : { top: box.top + box.height / 2, left: box.right + 8 }
    );
  };
  const hide = () => setPlace(null);

  return (
    <span
      ref={anchor}
      className={className}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={(event) => event.target.matches?.(":focus-visible") && show()}
      onBlur={hide}
      onKeyDown={(event) => event.key === "Escape" && hide()}
    >
      {children}
      {place &&
        createPortal(
          <span
            role="tooltip"
            style={place}
            className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-[#35495A] px-2 py-1 text-xs font-medium text-white"
          >
            {label}
          </span>,
          document.body
        )}
    </span>
  );
}

/** One section: its icon and, open, its name. */
function Item({ icon: Icon, label, current, narrowed, onClick, to, count }) {
  const className = cn(
    ITEM,
    FOCUS,
    narrowed ? "justify-center px-0" : "px-2.5 text-start",
    current ? ITEM_CURRENT : ITEM_IDLE
  );
  const body = (
    <>
      {Icon && <Icon strokeWidth={1.5} aria-hidden="true" className={ICON} />}
      {narrowed ? (
        <span className="sr-only">{label}</span>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {count !== undefined && (
            <span className="shrink-0 text-xs font-medium text-[#35495A]/70">{count}</span>
          )}
        </>
      )}
    </>
  );
  return (
    <Tip label={label} enabled={narrowed}>
      {to ? (
        <Link to={to} className={className}>
          {body}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          aria-current={current ? "page" : undefined}
          className={className}
        >
          {body}
        </button>
      )}
    </Tip>
  );
}

export default function ContextualSidebar({
  id = "record",
  photo,
  title,
  code,
  status,
  statusTone,
  meta = [],
  backTo,
  backLabel = "Back",
  groups = [],
  active,
  onSelect,
  className,
}) {
  const rtl = isRtl();
  const wide = useWide();
  const [collapsed, setCollapsed] = usePreference(STORE, false, LEGACY);
  const narrowed = collapsed && wide;
  const [sheetOpen, setSheetOpen] = useState(false);

  const toggleCollapsed = () => setCollapsed(!collapsed);

  // Groups (where a module has them) open on the one holding the section on
  // screen, and stay as they were left for the rest of the visit.
  const groupHolding = (key) =>
    groups.find((group) => !group.link && group.items?.some((item) => item.key === key));
  const [open, setOpen] = useState(() => {
    try {
      const held = sessionStorage.getItem("sadeed.contextual-sidebar." + id);
      if (held) return JSON.parse(held);
    } catch {
      /* fall through */
    }
    return [groupHolding(active)?.key].filter(Boolean);
  });
  const change = (next) => {
    setOpen(next);
    try {
      sessionStorage.setItem("sadeed.contextual-sidebar." + id, JSON.stringify(next));
    } catch {
      /* fall through */
    }
  };
  const select = (key, after) => {
    const group = groupHolding(key);
    if (group && !open.includes(group.key)) change([...open, group.key]);
    onSelect?.(key);
    // Another section opens at its top - its title and trail in view - not
    // at the depth the last one was read to.
    if (key !== active && typeof window !== "undefined") window.scrollTo({ top: 0 });
    after?.();
  };

  const subtitle = (code || status) && (
    <p className="flex items-center justify-center gap-1.5 text-xs text-[#35495A]">
      {code}
      {code && status && <span aria-hidden="true">·</span>}
      {status && (
        <span
          className={cn(
            "inline-flex items-center gap-1 font-semibold",
            statusTone === "positive" ? "text-green-700" : "text-slate-600"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              statusTone === "positive" ? "bg-green-600" : "bg-slate-400"
            )}
          />
          {status}
        </span>
      )}
    </p>
  );

  /** The sections, open or narrowed. `after` closes the phone panel. */
  const sections = (isNarrow, after) =>
    groups.map((group) => {
      if (group.link) {
        return (
          <Item
            key={group.key}
            icon={group.icon}
            label={group.label}
            current={active === group.key}
            narrowed={isNarrow}
            onClick={() => select(group.key, after)}
          />
        );
      }

      const Icon = group.icon;
      const holds = group.items.some((item) => item.key === active);

      if (isNarrow) {
        return (
          <PopoverPrimitive.Root key={group.key} modal={false}>
            <Tip label={group.label}>
              <PopoverPrimitive.Trigger asChild>
                <button
                  type="button"
                  className={cn(ITEM, FOCUS, "justify-center px-0", holds ? ITEM_CURRENT : ITEM_IDLE)}
                >
                  {Icon && <Icon strokeWidth={1.5} aria-hidden="true" className={ICON} />}
                  <span className="sr-only">{group.label}</span>
                </button>
              </PopoverPrimitive.Trigger>
            </Tip>
            <PopoverPrimitive.Portal>
              <PopoverPrimitive.Content
                side={rtl ? "left" : "right"}
                align="start"
                sideOffset={8}
                collisionPadding={8}
                className="z-50 flex w-[240px] flex-col gap-1 rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] p-2"
              >
                <p className="px-2.5 py-1 text-xs font-semibold text-[#35495A]/70">{group.label}</p>
                {group.items.map((item) => (
                  <Item
                    key={item.key}
                    label={item.label}
                    count={item.count}
                    current={active === item.key}
                    onClick={() => select(item.key)}
                  />
                ))}
              </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>
        );
      }

      const expanded = open.includes(group.key);
      return (
        <div key={group.key} className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() =>
              change(expanded ? open.filter((key) => key !== group.key) : [...open, group.key])
            }
            aria-expanded={expanded}
            className={cn(ITEM, FOCUS, "px-2.5 text-start", holds && !expanded ? ITEM_CURRENT : ITEM_IDLE)}
          >
            {Icon && <Icon strokeWidth={1.5} aria-hidden="true" className={ICON} />}
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
            <ChevronDown
              strokeWidth={1.5}
              aria-hidden="true"
              className={cn("size-4 shrink-0 transition-transform duration-150", expanded && "rotate-180")}
            />
          </button>
          <div hidden={!expanded} className="flex flex-col gap-1 ps-7">
            {group.items.map((item) => (
              <Item
                key={item.key}
                label={item.label}
                count={item.count}
                current={active === item.key}
                onClick={() => select(item.key, after)}
              />
            ))}
          </div>
        </div>
      );
    });

  const identity = (
    <div className="flex flex-col items-center gap-0.5 px-1 pb-1 text-center">
      {photo && (
        <span className="mb-1.5 flex size-20 items-center justify-center overflow-hidden rounded-full text-2xl">
          {photo}
        </span>
      )}
      <p className="w-full truncate text-base font-bold text-[#35495A]">{title}</p>
      {subtitle}
      {meta.filter(Boolean).map((line) => (
        <p key={line} className="w-full truncate text-xs text-[#35495A]/80">
          {line}
        </p>
      ))}
    </div>
  );

  const back = (isNarrow, after) =>
    backTo && (
      <Tip label={backLabel} enabled={isNarrow}>
        <Link
          to={backTo}
          onClick={after}
          className={cn(ITEM, FOCUS, ITEM_IDLE, isNarrow ? "justify-center px-0" : "px-2.5")}
        >
          <ArrowLeft strokeWidth={1.5} aria-hidden="true" className={cn(ICON, "rtl:rotate-180")} />
          {isNarrow ? <span className="sr-only">{backLabel}</span> : <span className="truncate">{backLabel}</span>}
        </Link>
      </Tip>
    );

  const Toggle = narrowed ? ChevronsRight : ChevronsLeft;
  const toggleLabel = narrowed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <>
      {/* Below 1024px: the record's name, and the navigation in a panel. */}
      <div className="w-full lg:hidden">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex w-full items-center gap-3 rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] p-2 text-start",
                FOCUS
              )}
            >
              {photo && (
                <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm">
                  {photo}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-[#35495A]">{title}</span>
                {code && <span className="block truncate text-xs text-[#35495A]/80">{code}{status ? " · " + status : ""}</span>}
              </span>
              <span className="flex h-9 items-center gap-1.5 rounded-[6px] px-2.5 text-sm font-medium text-[#35495A]">
                <Menu strokeWidth={1.5} className={ICON} aria-hidden="true" />
                Sections
              </span>
            </button>
          </SheetTrigger>
          <SheetContent
            side={rtl ? "right" : "left"}
            className="flex w-[280px] flex-col gap-1 overflow-y-auto border-[#E2E8F0] bg-[#F1F5F9] p-2 pt-10"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{title || "Sections"}</SheetTitle>
            </SheetHeader>
            {identity}
            <div className={RULE} />
            {back(false, () => setSheetOpen(false))}
            {backTo && <div className={RULE} />}
            {sections(false, () => setSheetOpen(false))}
          </SheetContent>
        </Sheet>
      </div>

      <nav
        aria-label={title ? title + " sections" : "Record sections"}
        data-collapsed={narrowed ? "true" : undefined}
        className={cn(
          "hidden shrink-0 self-start overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] lg:sticky lg:top-[calc(var(--app-header)+16px)] lg:flex",
          // Full height: a rail that stops short reads as a box that failed to load.
          "lg:h-[calc(100vh-var(--app-header)-32px)]",
          "transition-[width] duration-[180ms] ease-out motion-reduce:transition-none",
          narrowed ? "w-16" : "w-60",
          className
        )}
      >
        <div className="flex min-h-0 w-full flex-col gap-1 overflow-y-auto overflow-x-hidden p-2">
          {/* Always the first thing in the rail, in the same place. */}
          <div className={cn("flex shrink-0", narrowed ? "justify-center" : "justify-end")}>
            <Tip label={toggleLabel} className="flex">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-expanded={!narrowed}
                aria-label={toggleLabel}
                className={cn(
                  "flex size-9 items-center justify-center rounded-[6px] border border-[#E2E8F0] bg-white text-[#35495A] transition-colors duration-150 hover:bg-[#EDF5FC]",
                  FOCUS
                )}
              >
                <Toggle strokeWidth={1.5} aria-hidden="true" className={cn(ICON, "rtl:rotate-180")} />
              </button>
            </Tip>
          </div>

          {narrowed ? (
            photo && (
              <Tip label={[title, code].filter(Boolean).join(" · ")}>
                <span
                  tabIndex={0}
                  aria-label={title}
                  className={cn("mx-auto my-1 flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm", FOCUS)}
                >
                  {photo}
                </span>
              </Tip>
            )
          ) : (
            identity
          )}

          {!narrowed && <div className={RULE} />}
          {back(narrowed)}
          {(backTo || narrowed) && <div className={RULE} />}

          {sections(narrowed)}
        </div>
      </nav>
    </>
  );
}

/**
 * The circle at the head of the sidebar: the record's own logo or picture
 * where one is on file (`src`), and otherwise its icon on the active blue.
 */
export function SidebarAvatar({ icon: Icon, src, photo = false }) {
  if (src && photo) {
    return <img src={src} alt="" className="size-full object-cover" />;
  }
  if (src) {
    return (
      <span className="flex size-full items-center justify-center border border-[#E2E8F0] bg-white p-[15%]">
        <img src={src} alt="" className="size-full object-contain" />
      </span>
    );
  }
  return (
    <span className="flex size-full items-center justify-center bg-[#DCEAF7] text-[#354F6B]">
      {Icon && <Icon strokeWidth={1.5} aria-hidden="true" className="size-[45%]" />}
    </span>
  );
}
