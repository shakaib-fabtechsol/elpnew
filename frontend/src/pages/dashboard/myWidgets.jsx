import { Scale, Users, Inbox, FilePlus, Receipt, Wallet } from "lucide-react";
import { SECTION_KEYS as K } from "@/lib/permissions";
import { StatCard } from "@/components/shared/panels";
import { StatCards } from "@/components/shared/StatCard";
import { summaryStats, bottomSummary, money } from "./dashboardData";

import { QuickSearch, QuickActions, TodaysBrief } from "./sections/TopSections";
import { TodaysHearings, UpcomingHearings } from "./sections/HearingsSections";
import { Deadlines, AppealDeadlineAlerts } from "./sections/DeadlinesSection";
import { MyTasks, OverdueTasks } from "./sections/TasksSections";
import { UrgentActions, CasesRequiringAttention, MissingDocuments } from "./sections/AlertsSections";
import { CourtNotifications, RecentCaseUpdates, RecentJudgments } from "./sections/CourtSections";
import { CasesByStage } from "./sections/CasesByStageSection";
import { ExecutionFollowUp } from "./sections/ExecutionSection";
import { FinancialSnapshot, UnbilledCases } from "./sections/FinancialSections";
import {
  CasesReceivedByClient,
  CaseFlowTrend,
  StoppedClients,
  TopClients,
  NewClients,
} from "./sections/CaseFlowSections";
import { TeamWorkload, ClientFollowUp } from "./sections/TeamAndClientSections";

/** Where My Dashboard's choices are kept for the signed-in user (Part III 10.6). */
export const MY_WIDGETS_KEY = "dashboard:my-widgets";

/**
 * The widgets of My Dashboard (Part III 10.6) - the user's own workspace, as
 * against the Firm Dashboard's management figures under Firm Profile.
 *
 *   permission  the section key the role must be allowed to see; a widget
 *               the user may not see is never drawn nor offered, whatever
 *               their saved choice says
 *   half        drawn two to a row beside the next half widget, as the
 *               dashboard always has been
 *   critical    a critical legal alert: pinned at the top for whoever is
 *               responsible for it, and it cannot be hidden or moved
 *
 * The order here is the default arrangement. A widget added later is simply
 * appended: it shows at the end of a saved arrangement, switched on.
 */
export const WIDGETS = [
  // Critical legal alerts (Part III 10.6): what a missed day turns into a
  // lost case or a sanction - an action due now, an appeal window closing,
  // today's hearings, work already past due.
  {
    key: "urgentActions",
    label: "Urgent Actions",
    permission: K.urgentActions,
    half: true,
    critical: "Actions due now on your cases",
    render: () => <UrgentActions />,
  },
  {
    key: "appealAlerts",
    label: "Appeal Deadline Alerts",
    permission: K.deadlines,
    half: true,
    critical: "A missed appeal deadline is final",
    render: () => <AppealDeadlineAlerts />,
  },
  {
    key: "todaysHearings",
    label: "Today's Hearings",
    permission: K.todaysHearings,
    half: true,
    critical: "Hearings you must attend today",
    render: () => <TodaysHearings />,
  },
  {
    key: "overdueTasks",
    label: "Overdue Tasks",
    permission: K.overdueTasks,
    half: true,
    critical: "Work already past its due date",
    render: () => <OverdueTasks />,
  },

  // The rest, in the order the dashboard has always had them.
  { key: "quickSearch", label: "Quick Search", permission: null, render: () => <QuickSearch /> },
  { key: "quickActions", label: "Quick Actions", permission: K.quickActions, render: () => <QuickActions /> },
  {
    key: "brief",
    label: "Today's Brief",
    permission: K.brief,
    render: ({ currentUser }) => <TodaysBrief currentUser={currentUser} />,
  },
  {
    key: "summary",
    label: "Summary Cards",
    permission: K.summary,
    render: () => (
      <StatCards>
        <StatCard label="Active Cases" value={summaryStats.activeCases.value} previous={summaryStats.activeCases.previous} to={summaryStats.activeCases.to} icon={Scale} />
        <StatCard label="Total Clients" value={summaryStats.totalClients.value} previous={summaryStats.totalClients.previous} to={summaryStats.totalClients.to} icon={Users} />
        <StatCard label="Cases Received This Month" value={summaryStats.casesReceivedThisMonth.value} previous={summaryStats.casesReceivedThisMonth.previous} to={summaryStats.casesReceivedThisMonth.to} icon={Inbox} />
        <StatCard label="New Cases This Month" value={summaryStats.newCasesThisMonth.value} previous={summaryStats.newCasesThisMonth.previous} to={summaryStats.newCasesThisMonth.to} icon={FilePlus} />
        <StatCard label="Pending Invoices" value={summaryStats.pendingInvoices.value} previous={summaryStats.pendingInvoices.previous} to={summaryStats.pendingInvoices.to} icon={Receipt} />
        <StatCard label="Outstanding Amount" value={summaryStats.outstandingAmount.value} previous={summaryStats.outstandingAmount.previous} to={summaryStats.outstandingAmount.to} icon={Wallet} format={money} />
      </StatCards>
    ),
  },
  { key: "upcomingHearings", label: "Upcoming Hearings", permission: K.upcomingHearings, half: true, render: () => <UpcomingHearings /> },
  { key: "deadlines", label: "Deadlines", permission: K.deadlines, half: true, render: () => <Deadlines /> },
  {
    key: "myTasks",
    label: "My Tasks",
    permission: K.myTasks,
    half: true,
    render: ({ role, currentUser }) => <MyTasks role={role} currentUser={currentUser} />,
  },
  { key: "casesAttention", label: "Cases Requiring Attention", permission: K.casesAttention, half: true, render: () => <CasesRequiringAttention /> },
  { key: "missingDocuments", label: "Missing Documents", permission: K.missingDocuments, half: true, render: () => <MissingDocuments /> },
  { key: "courtNotifications", label: "Court Notifications", permission: K.courtNotifications, half: true, render: () => <CourtNotifications /> },
  { key: "recentUpdates", label: "Recent Case Updates", permission: K.recentUpdates, half: true, render: () => <RecentCaseUpdates /> },
  { key: "recentJudgments", label: "Recent Judgments", permission: K.recentJudgments, half: true, render: () => <RecentJudgments /> },
  { key: "casesByStage", label: "Cases by Stage", permission: K.casesByStage, half: true, render: () => <CasesByStage /> },
  { key: "clientFollowUp", label: "Client Follow-up", permission: K.clientFollowUp, half: true, render: () => <ClientFollowUp /> },
  { key: "execution", label: "Execution Follow-up", permission: K.execution, render: () => <ExecutionFollowUp /> },
  { key: "financial", label: "Financial Snapshot", permission: K.financial, render: () => <FinancialSnapshot /> },
  { key: "unbilled", label: "Unbilled Cases / Pending Billing", permission: K.unbilled, render: () => <UnbilledCases /> },
  { key: "casesReceived", label: "Cases Received by Client", permission: K.caseFlow, render: () => <CasesReceivedByClient /> },
  { key: "caseFlowTrend", label: "Case Flow Trend", permission: K.caseFlow, half: true, render: () => <CaseFlowTrend /> },
  { key: "topClients", label: "Top Clients by Case Volume", permission: K.caseFlow, half: true, render: () => <TopClients /> },
  { key: "stoppedClients", label: "Clients Who Stopped Sending Cases", permission: K.caseFlow, half: true, render: () => <StoppedClients /> },
  { key: "newClients", label: "New Clients", permission: K.caseFlow, half: true, render: () => <NewClients /> },
  { key: "teamWorkload", label: "Team Workload", permission: K.teamWorkload, render: () => <TeamWorkload /> },
  {
    key: "bottomSummary",
    label: "Monthly Summary",
    permission: K.bottomSummary,
    render: () => (
      <StatCards>
        <StatCard label="Hearings This Month" value={bottomSummary.hearingsThisMonth.value} to={bottomSummary.hearingsThisMonth.to} />
        <StatCard label="Judgments Issued" value={bottomSummary.judgmentsIssued.value} to={bottomSummary.judgmentsIssued.to} />
        <StatCard label="Open Execution Files" value={bottomSummary.openExecutionFiles.value} to={bottomSummary.openExecutionFiles.to} />
        <StatCard label="Overdue Tasks" value={bottomSummary.overdueTasks.value} to={bottomSummary.overdueTasks.to} />
      </StatCards>
    ),
  },
];

/**
 * What the user sees, from their saved choice and what they may see:
 *
 *   pinned    the critical alerts they are responsible for, always first
 *   widgets   the rest they may see, in their order, each with `shown`
 *
 * A saved key that no longer exists, or that the role may not see, is left
 * out; a permitted widget the saved order does not name (one added since)
 * goes at the end, shown.
 */
export function arrange(saved, can) {
  const allowed = WIDGETS.filter((widget) => !widget.permission || can(widget.permission));
  const pinned = allowed.filter((widget) => widget.critical);
  const free = allowed.filter((widget) => !widget.critical);

  const byKey = new Map(free.map((widget) => [widget.key, widget]));
  const order = Array.isArray(saved?.order) ? saved.order : [];
  const hidden = new Set(Array.isArray(saved?.hidden) ? saved.hidden : []);

  const named = [...new Set(order)].filter((key) => byKey.has(key)).map((key) => byKey.get(key));
  const added = free.filter((widget) => !named.includes(widget));

  return {
    pinned,
    widgets: [...named, ...added].map((widget) => ({ widget, shown: !hidden.has(widget.key) })),
  };
}

/**
 * The choice to keep, from the panel's list. Keys the panel did not offer
 * (widgets another role of the same person may see) keep their place in the
 * saved order and their hidden state, so switching roles loses nothing.
 */
export function toSaved(list, previous) {
  const offered = new Set(list.map((item) => item.widget.key));
  const keepOrder = (previous?.order || []).filter((key) => !offered.has(key));
  const keepHidden = (previous?.hidden || []).filter((key) => !offered.has(key));
  return {
    order: [...list.map((item) => item.widget.key), ...keepOrder],
    hidden: [...list.filter((item) => !item.shown).map((item) => item.widget.key), ...keepHidden],
  };
}
