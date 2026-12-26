import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { can } from "@/lib/access";
import { navModules, TODAY, WORKSPACE } from "@/lib/navigation";

/**
 * What the main navigation offers each person (Global Header 4 and 9.3): a
 * tab only to somebody who may open it, and a section only while it holds
 * a tab they may open. The pages and the API still check for themselves -
 * hiding a link is never the protection.
 *
 * A tab with no rule here is open to everyone: their own requests, their
 * own tasks.
 */
const RULES = {
  "/litigation": ["cases.view"],
  "/reports": ["reports.view"],
  "/corporate": ["cases.view"],
  "/finance": ["finance.view"],
  "/payroll": ["salaries.view", "payroll.view"],
  "/taxes": ["taxes.view"],
  "/accounting": ["banking.view", "expenses.view", "finance.view"],
  "/employees": ["employees.view"],
  "/clients": ["clients.view"],
  "/business-partners": ["suppliers.view"],
  "/settings/firm": ["firmSettings.view", "firmSettings.edit"],
};

export const mayOpenTab = (tab) => CURRENT_USER.role === "admin" || !RULES[tab.path] || can(...RULES[tab.path]);

/** The four firm sections with only the tabs this person may open, empty ones left out. */
export function visibleModules() {
  return navModules.map((module) => ({ ...module, tabs: module.tabs.filter(mayOpenTab) })).filter((module) => module.tabs.length);
}

/** All six sections, in the approved order, for this person. */
export function useVisibleSections() {
  return [TODAY, ...visibleModules(), WORKSPACE];
}
