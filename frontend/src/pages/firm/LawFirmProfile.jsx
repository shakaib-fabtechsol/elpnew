import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import BackButton from "@/components/shared/BackButton";
import RecordSidebar from "@/components/shared/RecordSidebar";
import { Building2, ClipboardList, Home, Layers, Megaphone } from "lucide-react";
import { canEditFirmSettings } from "@/lib/permissions";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { can } from "@/lib/access";

import OverviewSection from "./sections/OverviewSection";
import FirmInformationSection from "./sections/FirmInformationSection";
import CircularsSection from "./sections/CircularsSection";
import RequestsSection from "./sections/RequestsSection";
import FirmSetupWizard from "./FirmSetupWizard";

/**
 * Firm Profile - the client's Company File sheet 5: Firm Management, with
 * Dashboard, Information and Circulars. The firm's bank accounts, their
 * transactions and the commissions moved to Finance (Banking, Commissions).
 * Information is set up and changed through the three-step wizard (sheets
 * 1 to 4), opened from Information.
 */
const SECTIONS = [
  { key: "overview", label: "Dashboard", icon: Home },
  { key: "information", label: "Information", icon: Layers },
  { key: "circulars", label: "Circulars", icon: Megaphone, ownsHeader: true },
  {
    // Not in the client's sheet: management's queue of every employee's
    // requests, kept reachable here until it is given a home of its own.
    key: "requests",
    label: "Requests",
    icon: ClipboardList,
    ownsHeader: true,
    when: () => mayManageRequests(),
  },
];

/** Whether the signed-in person decides or pays employees' requests. */
const mayManageRequests = () =>
  CURRENT_USER.role === "admin" ||
  can(
    ...["financingRequests", "entitlementRequests", "allowanceRequests", "endOfServiceRequests", "leaveRequests", "generalRequests"].flatMap(
      (module) => [module + ".approve", module + ".pay"]
    )
  );

export default function LawFirmProfile() {
  const [activeSection, setActiveSection] = useState("overview");
  const [editing, setEditing] = useState(false);

  // The Dashboard links into the papers, which are kept under Information.
  const goToSection = (key) => setActiveSection(key === "documents" ? "information" : key);

  const shown = SECTIONS.filter((section) => !section.when || section.when());
  const current = shown.find((s) => s.key === activeSection) || shown[0];
  const isAdmin = canEditFirmSettings(CURRENT_USER.role);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center gap-3">
        <BackButton fallback="/dashboard" onBack={editing ? () => setEditing(false) : undefined} />
        <div className="rounded-xl bg-primary p-2 sm:p-3">
          <Building2 className="h-5 w-5 text-primary-foreground sm:h-6 sm:w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-primary sm:text-2xl">Firm Profile</h1>
          <p className="text-xs text-primary/75 sm:text-sm">
            {editing ? "Create and manage firm information, partners and branches." : "Manage firm information, branches and circulars."}
          </p>
        </div>
      </div>

      {editing ? (
        <FirmSetupWizard onClose={() => setEditing(false)} />
      ) : (
        <div className="flex flex-col items-start gap-4 sm:gap-6 lg:flex-row">
          <RecordSidebar
            id="firm"
            title="Firm Management"
            active={current.key}
            onSelect={goToSection}
            groups={shown.map((section) => ({ key: section.key, link: true, label: section.label, icon: section.icon }))}
          />

          {/* min-w-0 or one wide table would stretch the page past the sidebar. */}
          <div className="w-full min-w-0 flex-1">
            <Card>
              <CardContent className="p-4 sm:p-6">
                {current.key === "overview" && (
                  <>
                    <div className="mb-6 border-b pb-3">
                      <h2 className="border-s-4 border-primary ps-3 text-lg font-bold text-primary">Dashboard</h2>
                    </div>
                    <OverviewSection onNavigateSection={goToSection} />
                  </>
                )}
                {current.key === "information" && <FirmInformationSection canEdit={isAdmin} onEdit={() => setEditing(true)} />}
                {current.key === "circulars" && <CircularsSection canEdit={isAdmin || can("circulars.create", "circulars.edit")} />}
                {current.key === "requests" && <RequestsSection />}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
