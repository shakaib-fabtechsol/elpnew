import { Outlet, useLocation } from "react-router-dom";
import { placeOf } from "@/lib/navigation";
import Header from "./Header";
import UnsavedChangesGuard from "@/components/shared/UnsavedChangesGuard";
import UpdateNotice from "@/components/shared/UpdateNotice";

/**
 * How tall the fixed header is: its 72px row and 1px rule, and under it -
 * on a page inside one of the modules - the module's 48px row of tabs and its
 * own rule. Handed down as --app-header, so whatever holds under the header
 * (a table's frozen toolbar, a record's side menu) stops where it ends.
 */
const HEADER_ROW = 73;
const TABS_ROW = 49;

export default function MainLayout() {
  const { pathname } = useLocation();
  const height = HEADER_ROW + (placeOf(pathname) ? TABS_ROW : 0);
  return (
    <div className="min-h-screen bg-background" style={{ "--app-header": height + "px" }}>
      <Header />
      <main className="mx-auto px-4 pb-6 pt-[calc(var(--app-header)+16px)]">
        <Outlet />
      </main>
      {/* Refresh, Back or a link with unsaved entries: asked first (Part I 6.3). */}
      <UnsavedChangesGuard />
      {/* A newer SADEED: taken at a safe moment, never over unsaved work (Part VI 20.2). */}
      <UpdateNotice />
    </div>
  );
}
