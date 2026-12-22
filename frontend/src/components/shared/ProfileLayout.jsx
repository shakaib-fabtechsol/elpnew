/**
 * The SADEED page with a Contextual Sidebar, laid out as the client drew
 * Employee Profile (19 Dec 2026): inside the normal page (the top bar and the
 * module's tabs stay above it),
 *
 *   the sidebar starting directly under the module's tabs, and beside it
 *   the trail to the open section, then the page's title with its icon, its
 *   description under it (its action, if any, at the end of that row), then
 *   the open section.
 *
 * Every profile page uses this (Employees, Clients, Business Partners, Firm,
 * Leases, Assets, Accounting), so they all read the same way.
 *
 * Props:
 *   icon         the page's icon, beside its title
 *   title, note  the page's title and the line under it
 *   action       a button at the end of the title row
 *   sidebar      the <ContextualSidebar /> for the record
 *   crumbs       the trail to the open section, the last being the one open
 */
import { InsideProfile, PROFILE_ACTIONS } from "./profileContext";

export default function ProfileLayout({ icon, title, note, action, sidebar, crumbs = [], children }) {
  return (
    <InsideProfile.Provider value>
      <div className="flex flex-col items-start gap-4 lg:flex-row">
        {sidebar}
        {/* min-w-0 or one wide table would stretch the page past the sidebar. */}
        <div className="w-full min-w-0 flex-1 space-y-4 sm:space-y-5">
          {crumbs.length > 0 && <ProfileCrumbs items={crumbs} />}
          <ProfileTitle icon={icon} title={title} note={note} action={action} />
          {children}
        </div>
      </div>
    </InsideProfile.Provider>
  );
}

/**
 * The title of a profile page, in the content area under the trail: the rule
 * down its start, the icon and the title, the description under it, and the
 * page's action (and a section's own, drawn in through a portal) at the other
 * end of the row - on a row of its own when there is no room.
 */
export function ProfileTitle({ icon: Icon, title, note, action, actionsHost = true }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-min grow basis-0 gap-3">
        <span aria-hidden="true" className="w-1 shrink-0 self-stretch rounded-full bg-primary" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="flex items-center gap-2.5 whitespace-nowrap text-xl font-bold text-primary sm:text-2xl">
            {Icon && <Icon strokeWidth={1.5} className="size-6 shrink-0 sm:size-7" aria-hidden="true" />}
            {title}
          </h1>
          {note && <p className="text-xs text-primary/75 sm:text-sm">{note}</p>}
        </div>
      </div>
      {actionsHost ? (
        <div id={PROFILE_ACTIONS} className="flex shrink-0 items-center gap-2 empty:hidden">
          {action}
        </div>
      ) : (
        action && <div className="flex shrink-0 items-center gap-2">{action}</div>
      )}
    </div>
  );
}

/** "Human Resources / Employees / Employee Information": the trail, as Employee Profile draws it. */
export function ProfileCrumbs({ items = [] }) {
  if (!items.length) return <span />;
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <span key={item + index}>
            {index > 0 && (
              <span aria-hidden="true" className="px-2 text-primary/40">
                /
              </span>
            )}
            <span className={last ? "font-semibold text-primary" : "text-primary/60"} aria-current={last ? "page" : undefined}>
              {item}
            </span>
          </span>
        );
      })}
    </nav>
  );
}
