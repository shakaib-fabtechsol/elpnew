import { Outlet, useLocation, useNavigate } from "react-router-dom";
import ContextualSidebar, { SidebarAvatar } from "@/components/shared/ContextualSidebar";
import ProfileLayout from "@/components/shared/ProfileLayout";
import { trailFor } from "@/lib/navigation";

/**
 * A Finance tab that holds several pages (Taxes, Accounting Records), laid
 * out as Employee Profile is: the tab's title and description across the
 * top, the SADEED Contextual Sidebar under it, and beside the sidebar the
 * trail to the open page, then the page. The pages keep their own addresses,
 * so a link to one of them still lands on it - with the menu beside it. Their
 * own headers give way to the title on top, and their buttons go on its row.
 *
 * `groups` is the SADEED Contextual Sidebar's: a page of its own is
 * `{ key: path, link: true }`, a heading over several is
 * `{ key, items: [{ key: path, label }] }`. The page open is the entry whose
 * path the address is, or sits below.
 */
export default function SectionLayout({ id, title, note, icon, groups }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const paths = groups.flatMap((group) => (group.link ? [group.key] : group.items.map((item) => item.key)));
  // The longest path that fits: /banking/accounts/4 is Bank Accounts, not the Banking Dashboard.
  const active =
    paths
      .filter((path) => pathname === path || pathname.startsWith(path + "/"))
      .sort((a, b) => b.length - a.length)[0] || "";

  // The trail: Finance / the tab / the group (Banking) / the page.
  const group = groups.find((one) => (one.link ? one.key === active : one.items.some((item) => item.key === active)));
  const page = group?.link ? group.label : group?.items.find((item) => item.key === active)?.label;
  const crumbs = [trailFor(pathname)?.section || "Finance", title, group && !group.link ? group.label : null, page].filter(Boolean);

  return (
    <ProfileLayout
      icon={icon}
      title={title}
      note={note}
      crumbs={crumbs}
      sidebar={
        <ContextualSidebar
          id={id}
          title={title}
          photo={<SidebarAvatar icon={icon} />}
          active={active}
          onSelect={(path) => navigate(path)}
          groups={groups}
        />
      }
    >
      <Outlet />
    </ProfileLayout>
  );
}
