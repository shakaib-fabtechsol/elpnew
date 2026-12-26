import { Coins, FilePen, Home, LayoutGrid, Scale, UserCog } from "lucide-react";

/**
 * SADEED's main navigation (Global Header & Navigation v2.0, section 4): six
 * sections in the approved order - Today, Litigation, Legal Services,
 * Finance, Administration, My Workspace - on the header's second row. A
 * section's own pages are its contextual tabs, drawn on the right of the
 * page title area (section 5), never on a third row.
 *
 * Kept out of the header itself because the title area, the browser tab and
 * the search all need the same answer - which section a page belongs to -
 * and two lists of that would disagree the first time one was edited.
 *
 * A tab is open while the address is its `path`, or below one of its
 * `match` keys: /employees/12 is still Human Resources, and so is an
 * offboarding case, which is opened from the employee's profile.
 *
 * `navModules` are the four sections that hold the firm's pages; Today and
 * My Workspace (whose tabs each person picks) are added around them in
 * `navSections`.
 */
export const navModules = [
  {
    name: "Litigation",
    key: "litigation",
    icon: Scale,
    note: "Cases, tasks & reports",
    // In the client's order: Active Cases | Tasks & Follow-ups | Reports.
    tabs: [
      { name: "Active Cases", path: "/litigation", match: ["litigation"] },
      { name: "Tasks & Follow-ups", path: "/profile/tasks", match: ["profile/tasks"] },
      { name: "Reports", path: "/reports", match: ["reports"] },
    ],
  },
  {
    name: "Legal Services",
    key: "legal-services",
    icon: FilePen,
    note: "Consultations, contracts & legal services",
    tabs: [{ name: "Corporate Matters", path: "/corporate", match: ["corporate"] }],
  },
  {
    name: "Finance",
    key: "finance",
    icon: Coins,
    note: "Invoices, expenses, payroll & collections",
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
    icon: UserCog,
    note: "Employees, clients, partners & the firm",
    tabs: [
      { name: "Human Resources", path: "/employees", match: ["employees", "offboarding"] },
      { name: "Clients", path: "/clients", match: ["clients"] },
      { name: "Business Partners", path: "/business-partners", match: ["business-partners"] },
      { name: "Firm Profile", path: "/settings/firm", match: ["settings/firm"] },
    ],
  },
];

/** Today: the reader's daily work (section 4.1). */
export const TODAY = {
  name: "Today",
  key: "today",
  icon: Home,
  note: "Priorities, appointments & tasks for today",
  path: "/today",
  match: ["today"],
  tabs: [],
};

/** My Workspace: the pages each person picks, as its tabs (section 4.2). */
export const WORKSPACE = {
  name: "My Workspace",
  key: "workspace",
  icon: LayoutGrid,
  note: "Your own pages, in your own order",
  path: "/workspace",
  match: ["workspace"],
  tabs: [],
};

/** The six sections, in the approved order. */
export const navSections = [TODAY, ...navModules, WORKSPACE];

/** Where a section opens: its own page, or its first tab. */
export const sectionPath = (section) => section.path || section.tabs[0]?.path || "/";

/** Whether an address is the tab's page, or a page below it. */
const isUnder = (pathname, key) => pathname === "/" + key || pathname.startsWith("/" + key + "/");

/** The section and the tab an address sits under, or null for a page outside them. */
export function placeOf(pathname) {
  for (const section of [TODAY, WORKSPACE]) {
    if (section.match.some((key) => isUnder(pathname, key))) return { module: section, tab: null };
  }
  for (const module of navModules) {
    const tab = module.tabs.find((one) => one.match.some((key) => isUnder(pathname, key)));
    if (tab) return { module, tab };
  }
  return null;
}

/**
 * Whether an address is a section's own page - a tab, or a page inside one
 * (Taxes > VAT, Banking > Bank Transactions) - rather than a record or a
 * form opened from one: an employee, a client, Add Case. Only a section's
 * own pages show its tabs; a record shows its own (section 5.2).
 */
const RECORD = /\/(\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|create|register|new)(\/|$)/i;
export function isSectionPage(pathname) {
  const place = placeOf(pathname);
  if (!place) return false;
  return !RECORD.test(pathname);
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
  if (!place?.tab) return null;
  return { section: place.module.name, page: place.tab.name, subPage: subPageOf(pathname, place.tab)?.name || null };
}
