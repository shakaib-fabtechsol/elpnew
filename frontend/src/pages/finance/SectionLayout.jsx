import { Outlet, useLocation, useNavigate } from "react-router-dom";
import ContextualSidebar, { SidebarAvatar } from "@/components/shared/ContextualSidebar";

/**
 * A Finance tab that holds several pages (Taxes, Accounting Records): its own
 * side menu, drawn the way Banking's always was, beside whichever of its
 * pages is open. The pages keep their own addresses, so a link to one of
 * them still lands on it - now with the menu beside it.
 *
 * `groups` is the SADEED Contextual Sidebar's: a page of its own is `{ key: path, link: true }`,
 * a heading over several is `{ key, items: [{ key: path, label }] }`. The page
 * open is the entry whose path the address is, or sits below.
 */
export default function SectionLayout({ id, title, icon, groups }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const paths = groups.flatMap((group) => (group.link ? [group.key] : group.items.map((item) => item.key)));
  // The longest path that fits: /banking/accounts/4 is Bank Accounts, not the Banking Dashboard.
  const active =
    paths
      .filter((path) => pathname === path || pathname.startsWith(path + "/"))
      .sort((a, b) => b.length - a.length)[0] || "";

  return (
    <div className="flex flex-col items-start gap-4 lg:flex-row">
      <ContextualSidebar
        id={id}
        title={title}
        photo={<SidebarAvatar icon={icon} />}
        active={active}
        onSelect={(path) => navigate(path)}
        groups={groups}
      />

      <div className="w-full min-w-0 flex-1 space-y-4">
        <Outlet />
      </div>
    </div>
  );
}
