import { Fragment, useState } from "react";
import ContextualSidebar from "@/components/shared/ContextualSidebar";
import { FirmLogo } from "@/components/shared/SidebarLogos";
import ProfileLayout from "@/components/shared/ProfileLayout";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SlidersHorizontal, LayoutDashboard } from "lucide-react";
import { canView, ROLES } from "@/lib/permissions";
import { usePreference } from "@/lib/preferences";
import { Button } from "@/components/ui/button";

import { CURRENT_USER } from "./dashboard/dashboardData";
import { DASHBOARD_VIEWS } from "./dashboard/dashboardViews";
import { MY_WIDGETS_KEY, arrange } from "./dashboard/myWidgets";
import CustomizeDashboard from "./dashboard/CustomizeDashboard";

import { TodaysHearings, UpcomingHearings } from "./dashboard/sections/HearingsSections";
import { Deadlines, AppealDeadlineAlerts } from "./dashboard/sections/DeadlinesSection";
import { MyTasks, OverdueTasks } from "./dashboard/sections/TasksSections";
import {
  UrgentActions,
  CasesRequiringAttention,
  MissingDocuments,
} from "./dashboard/sections/AlertsSections";
import { RecentCaseUpdates } from "./dashboard/sections/CourtSections";
import { CasesByStage } from "./dashboard/sections/CasesByStageSection";
import { ExecutionFollowUp } from "./dashboard/sections/ExecutionSection";
import { FinancialSnapshot, UnbilledCases } from "./dashboard/sections/FinancialSections";
import {
  CasesReceivedByClient,
  CaseFlowTrend,
  StoppedClients,
  TopClients,
  NewClients,
} from "./dashboard/sections/CaseFlowSections";
import { ClientFollowUp } from "./dashboard/sections/TeamAndClientSections";

/** Two-column row that collapses to one column, skipping any hidden child. */
function Pair({ children }) {
  const visible = children.filter(Boolean);
  if (visible.length === 0) return null;
  return (
    <div className="form-grid form-grid-2">{visible}</div>
  );
}

/**
 * Widgets drawn in order: two half widgets next to each other share a row,
 * as the dashboard has always paired them; a full one takes its own.
 */
function Widgets({ list, context }) {
  const rows = [];
  for (const widget of list) {
    const last = rows[rows.length - 1];
    if (widget.half && last?.half && last.items.length === 1) last.items.push(widget);
    else rows.push({ half: Boolean(widget.half), items: [widget] });
  }
  return rows.map((row) =>
    row.half ? (
      <Pair key={row.items[0].key}>
        {row.items.map((widget) => (
          // No wrapper: the cards stay the grid's own children, level in height.
          <Fragment key={widget.key}>{widget.render(context)}</Fragment>
        ))}
      </Pair>
    ) : (
      <Fragment key={row.items[0].key}>{row.items[0].render(context)}</Fragment>
    )
  );
}

/**
 * My Dashboard (Part III 10.6): the signed-in user's own workspace - the
 * widgets their role may see, chosen and arranged by them and kept on the
 * server under their account. The firm's management figures are the Firm
 * Dashboard's, under Administration > Firm Profile > Dashboard.
 */
export default function Dashboard() {
  // Auth is not wired up yet, so the role is switchable here to make the
  // permission rules visible. It becomes the signed-in user's role later.
  const [role, setRole] = useState(CURRENT_USER.role);
  const [view, setView] = useState("general");
  const [customizing, setCustomizing] = useState(false);
  const [saved, setSaved] = usePreference(MY_WIDGETS_KEY, null);

  const can = (key) => canView(role, key);

  // A panel the role may not see is not offered in the menu either, and the
  // menu falls back to General rather than showing an empty page.
  const views = DASHBOARD_VIEWS.filter(
    (option) => !option.permission || can(option.permission)
  );
  const current = views.find((option) => option.key === view) || views[0];

  // The critical legal alerts this user is responsible for come first and
  // are never hidden (Part III 10.6); then their own choice.
  const { pinned, widgets } = arrange(saved, can);
  const context = { role, currentUser: CURRENT_USER.name };

  /** One subject on its own, for every entry in the menu but General. */
  const only = {
    todaysHearings: <TodaysHearings />,
    upcomingHearings: <UpcomingHearings />,
    deadlines: <Deadlines />,
    appealAlerts: <AppealDeadlineAlerts />,
    tasks: <MyTasks role={role} currentUser={CURRENT_USER.name} />,
    overdueTasks: <OverdueTasks />,
    urgentActions: <UrgentActions />,
    casesAttention: <CasesRequiringAttention />,
    missingDocuments: <MissingDocuments />,
    recentUpdates: <RecentCaseUpdates />,
    casesByStage: <CasesByStage />,
    clientFollowUp: <ClientFollowUp />,
    execution: <ExecutionFollowUp />,
    financial: <FinancialSnapshot />,
    unbilled: <UnbilledCases />,
    casesReceived: <CasesReceivedByClient />,
    caseFlowTrend: <CaseFlowTrend />,
    topClients: <TopClients />,
    stoppedClients: <StoppedClients />,
    newClients: <NewClients />,
  };

  return (
    // Laid out as Employee Profile is (the SADEED pages with a Contextual
    // Sidebar): the title on top, the sidebar under it, the trail beside it.
    <ProfileLayout
      icon={LayoutDashboard}
      title="My Dashboard"
      note="Your workspace – choose and arrange what you see"
      action={
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Viewing as</span>
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="h-9 w-48 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(ROLES).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" onClick={() => setCustomizing(true)}>
            <SlidersHorizontal />
            Customize
          </Button>
        </div>
      }
      crumbs={["My Dashboard", current.label]}
      sidebar={
        <ContextualSidebar
          photo={<FirmLogo />}
          id="dashboard"
          title="Dashboard Options"
          active={current.key}
          onSelect={setView}
          groups={views.map((option) => ({
            key: option.key,
            link: true,
            label: option.label,
            icon: option.icon,
          }))}
        />
      }
    >
      {current.key === "general" ? (
        <>
          <Widgets list={pinned} context={context} />
          <Widgets list={widgets.filter((item) => item.shown).map((item) => item.widget)} context={context} />
        </>
      ) : (
        only[current.key]
      )}

      {customizing && (
        <CustomizeDashboard
          open
          onClose={() => setCustomizing(false)}
          saved={saved}
          can={can}
          onSave={(next) => {
            setSaved(next);
            // Show the result: the arrangement is the General view.
            setView("general");
          }}
        />
      )}
    </ProfileLayout>
  );
}
