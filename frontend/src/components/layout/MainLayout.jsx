import { Outlet } from "react-router-dom";
import Header, { HEADER_HEIGHT } from "./Header";
import SectionBar from "./SectionBar";
import UnsavedChangesGuard from "@/components/shared/UnsavedChangesGuard";
import UpdateNotice from "@/components/shared/UpdateNotice";

/**
 * Every page: the header's two fixed rows, then the page title area with the
 * section's tabs (it scrolls with the page), then the page. The header's
 * height is handed down as --app-header, so whatever holds under it (a
 * table's frozen toolbar, a record's side menu) stops where it ends.
 */
export default function MainLayout() {
  return (
    <div className="min-h-screen bg-[#F8FAFC]" style={{ "--app-header": HEADER_HEIGHT + "px" }}>
      <Header />
      <div style={{ paddingTop: HEADER_HEIGHT }}>
        <SectionBar />
        <main className="mx-auto px-4 pb-6 pt-4">
          <Outlet />
        </main>
      </div>
      {/* Refresh, Back or a link with unsaved entries: asked first (Part I 6.3). */}
      <UnsavedChangesGuard />
      {/* A newer SADEED: taken at a safe moment, never over unsaved work (Part VI 20.2). */}
      <UpdateNotice />
    </div>
  );
}
