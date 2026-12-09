import { Landmark, Layers, Scale, Users } from "lucide-react";

/**
 * The header's modules, and the tabs under each (the client's agreed top
 * navigation: four modules on the header's row, the selected one's pages as
 * tabs on the row beneath it).
 *
 * Kept out of the header itself because a page's own heading needs the same
 * answer - which module a page belongs to - and two lists of that would
 * disagree the first time one of them was edited.
 *
 * A tab is open while the address is its `path`, or below one of its
 * `match` keys: /employees/12 is still Human Resources, and so is an
 * offboarding case, which is opened from the employee's profile.
 *
 * Pages that belong to the person reading rather than to the firm - My
 * Profile, Change Password, System Settings - are in the account menu, and
 * the Dashboard is the SADEED logo.
 */
export const navModules = [
  {
    name: "Litigation",
    key: "litigation",
    icon: Users,
    // In the client's order; only the ones SADEED has a page for so far.
    tabs: [
      { name: "Cases", path: "/litigation", match: ["litigation"] },
      { name: "Tasks & Follow-ups", path: "/profile/tasks", match: ["profile/tasks"] },
      { name: "Reports", path: "/reports", match: ["reports"] },
    ],
  },
  {
    name: "Legal Services",
    key: "legal-services",
    icon: Scale,
    tabs: [{ name: "Corporate Matters", path: "/corporate", match: ["corporate"] }],
  },
  {
    name: "Finance",
    key: "finance",
    icon: Layers,
    // The client's five, in their order. The pages that were tabs here
    // before live on inside them: a tab stays open on each of them (its
    // `pages` name them, for the trail and the browser tab).
    tabs: [
      {
        name: "Financial Requests",
        path: "/financial-requests",
        match: ["financial-requests", "expense-requests", "partner-disbursements", "court-fee-payments"],
        pages: [
          { name: "Payment Request", path: "/expense-requests", match: ["expense-requests"] },
          { name: "Pending Disbursements", path: "/partner-disbursements", match: ["partner-disbursements"] },
          { name: "Court Fee Payment", path: "/court-fee-payments", match: ["court-fee-payments"] },
        ],
      },
      { name: "Invoices", path: "/finance", match: ["finance"] },
      { name: "Payroll", path: "/payroll", match: ["payroll"] },
      {
        name: "Taxes",
        path: "/taxes",
        match: ["taxes"],
        pages: [
          { name: "Income Tax", path: "/taxes/income-tax", match: ["taxes/income-tax"] },
          { name: "Value Added Tax (VAT)", path: "/taxes/vat", match: ["taxes/vat"] },
        ],
      },
      {
        // The firm's own books: Banking (moved here from the Firm Profile),
        // Commissions and the Expense Reports, each with its own pages.
        name: "Accounting Records",
        path: "/accounting",
        match: ["accounting", "banking", "settings/bank", "commissions", "expenses"],
        pages: [
          { name: "Banking", path: "/banking", match: ["banking", "settings/bank"] },
          { name: "Commissions", path: "/commissions", match: ["commissions"] },
          { name: "Expense Reports", path: "/expenses", match: ["expenses"] },
        ],
      },
    ],
  },
  {
    name: "Administration",
    key: "administration",
    icon: Landmark,
    tabs: [
      { name: "Human Resources", path: "/employees", match: ["employees", "offboarding"] },
      { name: "Clients", path: "/clients", match: ["clients"] },
      { name: "Business Partners", path: "/business-partners", match: ["business-partners"] },
      { name: "Firm Profile", path: "/settings/firm", match: ["settings/firm"] },
    ],
  },
];

/** Whether an address is the tab's page, or a page below it. */
const isUnder = (pathname, key) => pathname === "/" + key || pathname.startsWith("/" + key + "/");

/** The module and the tab an address sits under, or null for a page outside them. */
export function placeOf(pathname) {
  for (const module of navModules) {
    const tab = module.tabs.find((one) => one.match.some((key) => isUnder(pathname, key)));
    if (tab) return { module, tab };
  }
  return null;
}

/** The page inside a tab an address is, where the tab holds several (Taxes > VAT) - or null. */
export function subPageOf(pathname, tab) {
  return tab?.pages?.find((one) => one.match.some((key) => isUnder(pathname, key))) || null;
}

/**
 * The module a path sits under, the tab inside it, and the page inside that
 * tab where it holds several - for a page's breadcrumb.
 */
export function trailFor(pathname) {
  const place = placeOf(pathname);
  if (!place) return null;
  return { section: place.module.name, page: place.tab.name, subPage: subPageOf(pathname, place.tab)?.name || null };
}
