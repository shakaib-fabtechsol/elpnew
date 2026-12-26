import { useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trailFor } from "@/lib/navigation";
import { useActionSlot } from "@/lib/pageActions";
import { useCurrentPlace } from "@/lib/workspace";
import { useSectionBarShown } from "@/components/layout/SectionBar";
import { cn } from "@/lib/utils";
import { InsideProfile, PROFILE_ACTIONS } from "./profileContext";

/**
 * The head of a page: where it sits, what it is, what it holds, and what can
 * be added to it.
 *
 * Every list in the system is topped by the same parts in the same places, so
 * they are written once here rather than a dozen times over. The trail above
 * the title is read from the header's own menus rather than passed in by each
 * page: one list of where pages live, so a page moved between menus cannot go
 * on claiming the old one.
 *
 * The action sits at the logical end of the title's row - a person looking up
 * from the table finds the page's name and the way to add to it together,
 * instead of hunting for the button among the search and filter controls.
 */
export default function PageHeader({
  icon: Icon,
  title,
  note,
  onAdd,
  // "add" (outline, the default) or "default" (filled navy) where a design asks for it.
  addVariant = "add",
  addLabel = "Add",
  action,
  className,
  // A page opened from a list - adding to it, say - names itself at the end
  // of the trail and offers the way back to the list beside its title.
  crumb,
  backTo,
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const trail = trailFor(pathname);
  // Inside a page with a Contextual Sidebar the page's own title heads it and
  // the trail sits beside the sidebar (as on Employee Profile): this header
  // then draws only its buttons, on that title's row.
  const inside = useContext(InsideProfile);
  const [host, setHost] = useState(null);
  // Global Header v2.0, sections 5 and 6: on a section's own page the title
  // area above already names the section and its open tab, so a tab's main
  // page drops its own title rather than repeat it; and the page's create
  // button goes to the far end of its table's toolbar.
  const barShown = useSectionBarShown();
  const place = useCurrentPlace(pathname);
  const slot = useActionSlot();
  const tabPage = barShown && place?.tab && (pathname === place.tab.path || pathname === place.tab.path + "/");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the row is drawn by the layout above, found once it is on the page
    if (inside) setHost(document.getElementById(PROFILE_ACTIONS));
  }, [inside]);
  if (inside) {
    const buttons = (
      <>
        {backTo && (
          <Button type="button" variant="outline" onClick={() => navigate(backTo)}>
            <ArrowLeft className="me-2 h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            Back to {trail?.subPage || trail?.page || "the list"}
          </Button>
        )}
        {action}
        {onAdd && (
          <Button type="button" variant={addVariant} onClick={onAdd}>
            <Plus className="me-2 h-4 w-4" />
            {addLabel}
          </Button>
        )}
      </>
    );
    return host && (backTo || action || onAdd) ? createPortal(buttons, host) : null;
  }

  const actions = (action || onAdd) && (
    <>
      {action}
      {onAdd && (
        <Button type="button" variant={addVariant} className="h-9 rounded-[6px]" onClick={onAdd}>
          <Plus className="me-2 h-4 w-4" />
          {addLabel}
        </Button>
      )}
    </>
  );
  if (barShown) {
    const sent = slot && actions ? createPortal(actions, slot) : null;
    // No table to sit on: the buttons keep a row of their own, at the far end.
    const ownRow = !slot && actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null;
    if (tabPage) return sent || ownRow;
    return (
      <div className={cn("space-y-2", className)}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
            {Icon && <Icon strokeWidth={1.5} className="size-5 shrink-0" aria-hidden="true" />}
            {title}
          </h2>
          {ownRow}
        </div>
        {note && <p className="-mt-1 text-sm text-primary/75">{note}</p>}
        {sent}
      </div>
    );
  }

  return (
    // Set in by the same amount the card below it insets its own contents, so
    // the trail, the rule and the table all begin on one line down the page.
    // On the page's own edge: the cards and the table under it are not set
    // in a box of their own (SADEED Design System, Page Spacing).
    <div className={cn("space-y-2", className)}>
      {/* Which menu this page came out of, and which page it is. Quiet above
          the title, because it answers where rather than what. */}
      {/* Only on a page opened inside another (Bank Accounts, a statement):
          on a main page the header's own tabs already say where it is, so a
          trail there repeats them and costs a line (SADEED Design System). */}
      {trail?.section && crumb && (
        // Flush with the rule below it, so the head of the page has one left
        // edge rather than a trail set in from the title it belongs to.
        <nav aria-label="Breadcrumb" className="text-sm">
          <span className="text-primary/60">{trail.section}</span>
          <span aria-hidden="true" className="px-2 text-primary/40">
            /
          </span>
          {/* The tab, then the page inside it where the tab holds several
              (Finance / Taxes / VAT), then the page opened from a list. */}
          {[trail.page, trail.subPage, crumb].filter(Boolean).map((name, index, names) =>
            index < names.length - 1 ? (
              <span key={index}>
                <span className="text-primary/60">{name}</span>
                <span aria-hidden="true" className="px-2 text-primary/40">
                  /
                </span>
              </span>
            ) : (
              <span key={index} className="font-semibold text-primary" aria-current="page">
                {name}
              </span>
            )
          )}
        </nav>
      )}

      {/* SADEED Page Header: the icon and the title, the description under
          the title, and the action at the other end of the row. Short of
          room the action takes a row of its own rather than squeezing the
          title or the description. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {/* At least as wide as the title, and otherwise taking what is left,
            so the action moves to its own row before the title is squeezed. */}
        <div className="flex min-w-min grow basis-0 gap-3">
          {backTo && (
            <button
              type="button"
              onClick={() => navigate(backTo)}
              title={"Back to " + (trail?.page || "the list")}
              className="flex size-9 shrink-0 items-center justify-center self-center rounded-md text-primary transition-colors hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="size-5" aria-hidden="true" />
              <span className="sr-only">Back to {trail?.page || "the list"}</span>
            </button>
          )}
          {/* The rule down the start, then the icon, then the name - the same
              three-part heading the form containers use, one size up. */}
          <span aria-hidden="true" className="w-1 shrink-0 self-stretch rounded-full bg-primary" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="flex items-center gap-2.5 whitespace-nowrap text-xl font-bold text-primary sm:text-2xl">
              {Icon && <Icon strokeWidth={1.5} className="size-6 shrink-0 sm:size-7" aria-hidden="true" />}
              {title}
            </h1>
            {/* Secondary to the title; no room is kept for it when absent. */}
            {note && <p className="text-xs text-primary/75 sm:text-sm">{note}</p>}
          </div>
        </div>

        {/* `action` is for a page needing something other than adding, or more
            than one thing; `onAdd` is the ordinary case written short. */}
        {(action || onAdd) && (
          // On the title's row, at its other end; a row of its own when narrow.
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:flex-nowrap">
            {action}
            {onAdd && (
              <Button type="button" variant={addVariant} onClick={onAdd}>
                <Plus className="me-2 h-4 w-4" />
                {addLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
