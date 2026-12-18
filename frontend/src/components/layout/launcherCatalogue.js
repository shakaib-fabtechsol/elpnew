import {
  BarChart3,
  BookOpen,
  Building,
  Clock,
  Contact,
  FileBarChart,
  FileText,
  Gavel,
  HandCoins,
  Handshake,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Percent,
  ReceiptText,
  Scale,
  Settings,
  UserCircle,
  Users,
  Wallet,
  Files,
} from "lucide-react";
import { navModules } from "@/lib/navigation";

/**
 * What the Global Launcher offers: every page SADEED has - the tabs of the
 * header's modules (lib/navigation.js) and the pages in the account menu -
 * each with the launcher's own title, one line about it, its icon and tint,
 * and the category chip it falls under.
 *
 * The pages are read from `navModules`, so a tab added there shows up here
 * too (with a plain icon until it is given one below).
 */

/** The launcher's category chips, in the design's order. */
export const CATEGORIES = [
  "All",
  "Administration",
  "Human Resources",
  "Clients",
  "Legal Services",
  "Finance",
  "General",
];

// The icon squares' tints, as the design draws them.
const TONES = {
  blue: "bg-sky-50 text-sky-600",
  purple: "bg-violet-50 text-violet-600",
  green: "bg-emerald-50 text-emerald-600",
  orange: "bg-orange-50 text-orange-600",
  slate: "bg-slate-100 text-slate-600",
  red: "bg-rose-50 text-rose-600",
  indigo: "bg-indigo-50 text-indigo-600",
};
export const toneClass = (tone) => TONES[tone] || TONES.slate;

/**
 * By a tab's path: how the launcher shows it. `featured` is the place it
 * takes among the tiles shown under "All" (the design's main modules).
 */
const DETAILS = {
  "/employees": { title: "Employees", description: "Manage employee information", icon: Users, tone: "blue", category: "Human Resources", featured: 1 },
  "/clients": { description: "Manage client information", icon: Contact, tone: "purple", category: "Clients", featured: 2 },
  "/business-partners": { description: "Suppliers and external firms", icon: Handshake, tone: "green", category: "Administration", featured: 3 },
  "/settings/firm": { description: "Organization details", icon: Building, tone: "orange", category: "Administration", featured: 4 },
  "/financial-requests": { description: "Requests, approvals and payments", icon: ReceiptText, tone: "green", category: "Finance", featured: 5 },
  "/expense-requests": { description: "Expenses and approvals", icon: ReceiptText, tone: "green", category: "Finance" },
  "/reports": { description: "Analytics and insights", icon: BarChart3, tone: "indigo", category: "General", featured: 6 },
  "/litigation": { title: "Litigation", description: "Cases and follow-ups", icon: Scale, tone: "blue", category: "Legal Services", featured: 8 },
  "/corporate": { title: "Legal Services", description: "Advisory matters", icon: FileText, tone: "orange", category: "Legal Services", featured: 9 },
  "/profile/tasks": { description: "Assigned tasks and deadlines", icon: ListChecks, tone: "blue", category: "Legal Services" },
  "/partner-disbursements": { description: "Payments waiting to go out", icon: Wallet, tone: "green", category: "Finance" },
  "/court-fee-payments": { description: "Court fees paid on cases", icon: Gavel, tone: "slate", category: "Finance" },
  "/expenses": { description: "The firm's expenses", icon: FileBarChart, tone: "indigo", category: "Finance" },
  "/taxes/income-tax": { description: "Income tax returns", icon: Percent, tone: "orange", category: "Finance" },
  "/taxes/vat": { description: "VAT returns", icon: Percent, tone: "purple", category: "Finance" },
  "/finance": { description: "Client invoices", icon: Files, tone: "blue", category: "Finance" },
  "/payroll": { description: "Monthly salaries", icon: Wallet, tone: "blue", category: "Finance" },
  "/taxes": { description: "Income tax and VAT returns", icon: Percent, tone: "orange", category: "Finance" },
  "/accounting": { description: "Banking, commissions and expenses", icon: BookOpen, tone: "indigo", category: "Finance" },
  "/banking": { description: "The firm's bank accounts", icon: Landmark, tone: "green", category: "Finance" },
  "/commissions": { description: "Commissions owed and paid", icon: HandCoins, tone: "orange", category: "Finance" },
};

// The module a tab falls under, as a chip, where the tab has no entry above.
const MODULE_CATEGORY = {
  litigation: "Legal Services",
  "legal-services": "Legal Services",
  finance: "Finance",
  administration: "Administration",
};

const itemOf = (module, tab, holder) => {
  const details = DETAILS[tab.path] || {};
  return {
    key: tab.path,
    title: details.title || tab.name,
    description: details.description || module.name,
    icon: details.icon || module.icon,
    tone: details.tone || "slate",
    category: details.category || MODULE_CATEGORY[module.key] || "General",
    featured: details.featured || 0,
    path: tab.path,
    match: tab.match,
    // Found by the tab's own name too, where the tile is called otherwise,
    // and by the tab it sits in.
    keywords: [tab.name, holder?.name, module.name].filter(Boolean).join(" "),
  };
};

// Every tab, and the pages inside a tab that holds several (Taxes > VAT):
// a page that left the tab row is still one search away.
const tabItems = navModules.flatMap((module) =>
  module.tabs.flatMap((tab) => [itemOf(module, tab), ...(tab.pages || []).map((page) => itemOf(module, page, tab))])
);

// The pages outside the modules: the Dashboard and the account menu's.
const generalItems = [
  { key: "/dashboard", title: "My Dashboard", description: "Your own workspace", icon: LayoutDashboard, tone: "blue", path: "/dashboard", match: ["dashboard"] },
  { key: "/my-profile", title: "My Profile", description: "Your own record", icon: UserCircle, tone: "purple", path: "/my-profile", match: ["my-profile"] },
  { key: "activity-review", title: "Activity Review", description: "Your daily activities", icon: Clock, tone: "green", path: "/my-profile", state: { section: "daily" }, match: [] },
  { key: "/settings/password", title: "Change Password", description: "Your sign-in password", icon: KeyRound, tone: "slate", path: "/settings/password", match: ["settings/password"] },
  { key: "/settings/system", title: "System Settings", description: "System configuration", icon: Settings, tone: "slate", path: "/settings/system", match: ["settings/system"], featured: 7 },
].map((item) => ({ category: "General", featured: 0, keywords: "", ...item }));

/** Every page the launcher offers. */
export const PAGES = [...tabItems, ...generalItems];

/** The design's main modules, in its order: the tiles shown under "All". */
export const FEATURED = PAGES.filter((item) => item.featured).sort((a, b) => a.featured - b.featured);

const isUnder = (pathname, key) => pathname === "/" + key || pathname.startsWith("/" + key + "/");

/** The page an address belongs to, for Recent - or null. */
export function pageAt(pathname) {
  let best = null;
  let bestLength = 0;
  for (const item of PAGES) {
    for (const key of item.match) {
      // A tie goes to the later item: a page inside a tab is listed after
      // the tab, and names the address more exactly (Banking, not
      // Accounting Records).
      if (isUnder(pathname, key) && key.length >= bestLength) {
        best = item;
        bestLength = key.length;
      }
    }
  }
  return best;
}
