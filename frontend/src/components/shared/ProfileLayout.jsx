/**
 * The SADEED page with a Contextual Sidebar, laid out as Employee Profile is:
 * inside the normal page (the top bar and the module's tabs stay above it),
 *
 *   the page's title with its note under it, across the top (its action,
 *   if any, at the end of that row);
 *   under it the sidebar, and beside the sidebar the open section - headed
 *   by the trail to it.
 *
 * Every module's record page uses this, so they all read the same way.
 *
 * Props:
 *   title, note  the page's title and the line under it
 *   action       a button at the end of the title row
 *   sidebar      the <ContextualSidebar /> for the record
 *   crumbs       the trail to the open section, the last being the one open
 */
/** Where a section puts its own action, on the page title's row (a portal). */
export const PROFILE_ACTIONS = "profile-section-actions";

export default function ProfileLayout({ title, note, action, sidebar, crumbs = [], children }) {
  return (
    <div className="space-y-4 sm:space-y-6">
      {/* SADEED Page Header: the description under the title, the action at
          the other end of the row - on a row of its own when there is no room. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="page-title-row min-w-min grow basis-0">
          <h1 className="text-xl font-bold text-primary sm:text-2xl">{title}</h1>
          {note && <p className="text-xs text-primary/75 sm:text-sm">{note}</p>}
        </div>
        {/* The page's action, and a section's own (New Circular, drawn in
            here through a portal): on the title's row, as on every page. */}
        <div id={PROFILE_ACTIONS} className="flex shrink-0 items-center gap-2 empty:hidden">
          {action}
        </div>
      </div>

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        {sidebar}
        {/* min-w-0 or one wide table would stretch the page past the sidebar. */}
        <div className="w-full min-w-0 flex-1 space-y-4 sm:space-y-6">
          {crumbs.length > 0 && <ProfileCrumbs items={crumbs} />}
          {children}
        </div>
      </div>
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
