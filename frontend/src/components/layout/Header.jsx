import { Link, useLocation, useNavigate } from "react-router-dom";
import { CalendarDays, ListChecks, Mail, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFirm, firmDisplayName } from "@/lib/firm/context";
import { useLanguage } from "@/lib/language/context";
import { navSections, sectionPath } from "@/lib/navigation";
import { setWorkspaceMode, useCurrentPlace, workspaceDefaultPath } from "@/lib/workspace";
import { useLandingPage } from "@/lib/landing";
import { useVisibleSections } from "@/lib/sectionAccess";
import NotificationBell from "./NotificationBell";
import SadeedLogo from "./header/SadeedLogo";
import GlobalSearch from "./header/GlobalSearch";
import Timekeeper from "./header/Timekeeper";
import SadeedAi, { askSadeedAi } from "./header/SadeedAi";
import TasksPopup from "./header/TasksPopup";
import InboxPopup from "./header/InboxPopup";
import CalendarPopup from "./header/CalendarPopup";
import UserMenu from "./header/UserMenu";
import OverflowRow from "./header/OverflowRow";
import Tour from "./header/Tour";

/**
 * SADEED's one header (Global Header & Navigation v2.0), used on every page:
 * two rows and never a third.
 *
 *   Global Header (navy #354F6B)
 *     SADEED logo | firm display name ...... Search | Timekeeper | SADEED AI |
 *     Tasks & Follow-ups, Inbox, Calendar | Notifications | account
 *   Main Navigation (white)
 *     Today, Litigation, Legal Services, Finance, Administration, My Workspace
 *
 * A section's own pages are not a row here: they are the tabs of the page
 * title area (SectionBar). Whatever does not fit moves into a More menu
 * (OverflowRow), on both rows; Search, the running timer, Notifications and
 * the account always stay on the bar.
 */
export const HEADER_HEIGHT = 64 + 48 + 1;

const Divider = () => <span aria-hidden="true" className="mx-1.5 hidden h-7 w-px shrink-0 bg-white/25 sm:block" />;
const Ghost = ({ wide }) => <span className={cn("block h-10", wide ? "w-[140px]" : "w-10")} />;

export default function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { firmInfo } = useFirm();
  const { language } = useLanguage();
  const firmName = firmDisplayName(firmInfo, language);
  const landing = useLandingPage();
  const place = useCurrentPlace(pathname);
  const sections = useVisibleSections();

  // Tools that give way to the More menu as the bar narrows, least used last.
  const tools = [
    { key: "ai", node: <SadeedAi />, ghost: <Ghost wide />, more: { label: "SADEED AI", icon: Sparkles, onSelect: () => askSadeedAi() } },
    { key: "tasks", node: <TasksPopup />, ghost: <Ghost />, more: { label: "Tasks & Follow-ups", icon: ListChecks, onSelect: () => navigate("/profile/tasks") } },
    { key: "inbox", node: <InboxPopup />, ghost: <Ghost />, more: { label: "Inbox", icon: Mail, onSelect: () => navigate("/inbox") } },
    { key: "calendar", node: <CalendarPopup />, ghost: <Ghost />, more: { label: "Calendar", icon: CalendarDays, onSelect: () => navigate("/calendar") } },
  ];

  const sectionItems = sections.map((section) => {
    const active = place?.module?.key === section.key;
    const Icon = section.icon;
    // My Workspace opens on its default tab; any other section leaves it.
    const to = section.key === "workspace" ? workspaceDefaultPath() || "/workspace" : sectionPath(section);
    const enter = () => setWorkspaceMode(section.key === "workspace");
    return {
      key: section.key,
      node: (
        <Link
          to={to}
          onClick={enter}
          aria-current={active ? "page" : undefined}
          title={section.name + " – " + section.note}
          className={cn(
            "flex h-10 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[15px] transition-colors lg:px-4",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            active ? "bg-[#DCEAF7] font-bold text-[#354F6B]" : "font-semibold text-[#35495A] hover:bg-menu-hover"
          )}
        >
          <Icon strokeWidth={active ? 2 : 1.75} className={cn("size-5 shrink-0", active ? "text-[#506780]" : "text-[#35495A]")} aria-hidden="true" />
          {section.name}
        </Link>
      ),
      more: { label: section.name, icon: Icon, active, onSelect: () => {
        enter();
        navigate(to);
      } },
    };
  });

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="flex h-16 items-center bg-[#354F6B] px-3 text-white md:px-5">
        <Link to={landing} className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80" title="SADEED – your landing page" data-tour="logo">
          <SadeedLogo />
          <span className="sr-only">SADEED, go to your landing page</span>
        </Link>
        {firmName && (
          <>
            <span aria-hidden="true" className="mx-3 hidden h-8 w-px shrink-0 bg-white/30 sm:block" />
            <span dir="auto" title={firmName} className="hidden min-w-0 max-w-[340px] truncate text-[17px] font-semibold text-white sm:block">
              {firmName}
            </span>
          </>
        )}

        <div className="flex min-w-0 flex-1 items-center justify-end gap-0.5 ps-3">
          <GlobalSearch />
          <Divider />
          <Timekeeper />
          <Divider />
          <OverflowRow
            items={tools}
            shareParent
            data-tour="tools"
            className="shrink-0"
            itemsClassName="gap-1"
            moreClassName="text-white hover:bg-white/10 focus-visible:ring-white/80"
          />
          <Divider />
          <span data-tour="notifications" className="flex">
            <NotificationBell />
          </span>
          <UserMenu />
        </div>
      </div>

      <nav aria-label="Main navigation" className="h-12 border-b border-container-border bg-white px-2 md:px-4" data-tour="sections">
        <OverflowRow items={sectionItems} className="h-full" itemsClassName="gap-1 lg:gap-3 xl:gap-6" moreClassName="text-[#35495A] hover:bg-menu-hover focus-visible:ring-ring" />
      </nav>
      <Tour />
    </header>
  );
}

export { navSections };
