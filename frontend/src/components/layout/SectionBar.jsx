import { Link, useLocation } from "react-router-dom";
import { Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSectionPage } from "@/lib/navigation";
import { mayOpenTab } from "@/lib/sectionAccess";
import { setWorkspaceMode, useCurrentPlace } from "@/lib/workspace";

/**
 * The page title area (Global Header & Navigation 5): the section's icon,
 * name and description on the left, and its pages as contextual tabs on the
 * right - in place of a third header row.
 *
 *   Litigation                         [ Active Cases | Tasks & Follow-ups | Reports ]
 *   Cases, tasks & reports
 *
 * Shown on a section's own pages. A record opened from one (a case, an
 * employee, an invoice) shows its own tabs in the page instead, while the
 * section stays active in the main navigation; going back to the section's
 * page brings its tabs back (criteria 14 and 15). With no tabs the area is
 * only as tall as the title needs.
 */
export default function SectionBar() {
  const { pathname } = useLocation();
  const place = useCurrentPlace(pathname);
  if (!place) return null;
  const section = place.module;
  const workspace = section.key === "workspace";
  const own = workspace ? Boolean(place.tab) || pathname.startsWith("/workspace") : isSectionPage(pathname);
  if (!own) return null;
  const tabs = workspace ? section.tabs : section.tabs.filter(mayOpenTab);
  const Icon = section.icon;

  return (
    <div className="border-b border-container-border bg-[#E8F0F8]" data-tour="title">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#354F6B] text-white">
            <Icon strokeWidth={1.75} className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight text-[#354F6B] sm:text-2xl">{section.name}</h1>
            <p className="text-sm font-medium text-[#354F6B]/80">{section.note}</p>
          </div>
        </div>

        {(tabs.length > 0 || workspace) && (
          <div className="flex max-w-full items-center gap-2">
            {tabs.length > 0 && (
              <nav aria-label={section.name + " pages"} className="max-w-full overflow-x-auto rounded-xl border border-container-border bg-white p-1 shadow-sm">
                <ul className="flex w-max items-center">
                  {tabs.map((tab, index) => {
                    const active = place.tab?.path === tab.path;
                    return (
                      <li key={tab.path} className="flex items-center">
                        {index > 0 && <span aria-hidden="true" className={cn("mx-0.5 h-5 w-px bg-container-border", (active || place.tab?.path === tabs[index - 1].path) && "invisible")} />}
                        <Link
                          to={tab.path}
                          onClick={() => setWorkspaceMode(workspace)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex h-9 items-center whitespace-nowrap rounded-lg px-4 text-[15px] font-semibold transition-colors lg:px-6",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active ? "bg-[#354F6B] text-white" : "text-[#354F6B] hover:bg-menu-hover"
                          )}
                        >
                          {tab.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}
            {workspace && (
              <Link to="/workspace?customise=1" onClick={() => setWorkspaceMode(true)} title="Customise My Workspace" className="flex h-11 items-center gap-2 rounded-xl border border-container-border bg-white px-3 text-sm font-semibold text-[#354F6B] hover:bg-menu-hover">
                <Settings2 className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">Customise</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Whether the title area shows on this page (and so the page's own title gives way). */
export function useSectionBarShown() {
  const { pathname } = useLocation();
  const place = useCurrentPlace(pathname);
  if (!place) return false;
  if (place.module.key === "workspace") return Boolean(place.tab) || pathname.startsWith("/workspace");
  return isSectionPage(pathname);
}
