import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import BackButton from "@/components/shared/BackButton";
import ContextualSidebar from "@/components/shared/ContextualSidebar";
import { FirmLogo } from "@/components/shared/SidebarLogos";
import ProfileLayout from "@/components/shared/ProfileLayout";
import { useFirm } from "@/lib/firm/context";
import { Building2, Home, LayoutGrid, Layers, Megaphone, Pencil } from "lucide-react";
import { canEditFirmSettings } from "@/lib/permissions";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { can } from "@/lib/access";

import OverviewSection from "./sections/OverviewSection";
import FirmInformationSection from "./sections/FirmInformationSection";
import CircularsSection from "./sections/CircularsSection";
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
];


export default function LawFirmProfile() {
  const { firmInfo } = useFirm();
  const [query] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // A link may ask for a section (?section=circulars) - + Create > New
  // Circular does, with &new=1 to open the form.
  const asked = SECTIONS.some((section) => section.key === query.get("section")) ? query.get("section") : null;
  const [activeSection, setActiveSection] = useState(asked || "overview");
  const [lastAsked, setLastAsked] = useState(asked);
  if (asked !== lastAsked) {
    setLastAsked(asked);
    if (asked) setActiveSection(asked);
  }
  const openNew = query.get("new") === "1" ? location.key : null;
  const [editing, setEditing] = useState(false);

  // The Dashboard links into the papers, which are kept under Information.
  const goToSection = (key) => setActiveSection(key === "documents" ? "information" : key);

  const shown = SECTIONS.filter((section) => !section.when || section.when());
  const current = shown.find((s) => s.key === activeSection) || shown[0];
  const isAdmin = canEditFirmSettings(CURRENT_USER.role);

  // Setting up or changing the firm: the wizard, under the page's own name.
  if (editing) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <BackButton fallback="/dashboard" onBack={() => setEditing(false)} />
          <div className="rounded-xl bg-primary p-2 sm:p-3">
            <Building2 className="h-5 w-5 text-primary-foreground sm:h-6 sm:w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-primary sm:text-2xl">Firm Profile</h1>
            <p className="text-xs text-primary/75 sm:text-sm">Create and manage firm information, partners and branches.</p>
          </div>
        </div>
        <FirmSetupWizard onClose={() => setEditing(false)} />
      </div>
    );
  }

  // The client's Firm Profile designs: the side menu from the top, and each
  // section a page of its own beside it, with its own header.
  // Laid out as Employee Profile is: the page's title across the top, the
  // sidebar under it, and each section's own trail and heading beside it.
  return (
    <ProfileLayout
      title="Firm Profile"
      note="Firm details, key indicators and circulars"
      sidebar={
        <ContextualSidebar
          id="firm"
          title={firmInfo?.nameEn || "Firm Management"}
          photo={<FirmLogo />}
          active={current.key}
          onSelect={goToSection}
          groups={shown.map((section) => ({ key: section.key, link: true, label: section.label, icon: section.icon }))}
        />
      }
    >
      <div className="space-y-4">
        {current.key === "overview" && (
          <>
            <PageHeader crumb="Dashboard" icon={LayoutGrid} title="Firm Dashboard" note="Administrative overview and key indicators." />
            <OverviewSection onNavigateSection={goToSection} />
          </>
        )}
        {current.key === "information" && (
          <>
            <PageHeader
              crumb="Information"
              icon={Layers}
              title="Firm Information"
              note="Company details, owners and branches."
              action={
                isAdmin && (
                  <Button type="button" variant="navy" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" aria-hidden="true" />
                    Edit Information
                  </Button>
                )
              }
            />
            <Card>
              <CardContent className="p-4 sm:p-6">
                <FirmInformationSection />
              </CardContent>
            </Card>
          </>
        )}
        {current.key === "circulars" && (
          <CircularsSection
            canEdit={isAdmin || can("circulars.create", "circulars.edit")}
            openNew={openNew}
            onOpened={() => navigate("/settings/firm?section=circulars", { replace: true })}
          />
        )}
      </div>
    </ProfileLayout>
  );
}
