import {
  Briefcase,
  FilePen,
  FileText,
  Handshake,
  IdCard,
  Landmark,
  Package,
  ReceiptText,
  Users,
  Wallet,
} from "lucide-react";

/**
 * The Firm Dashboard's ten categories, in the order the client set (Part III
 * 10): Cases | Legal Services | Clients | Human Resources | Business Partners
 * on the first row, Financial Overview | Bank Accounts | Taxes | Assets &
 * Leases | Documents on the second. Cases opens by default.
 *
 * `source` says where the figures come from: "server" categories are worked
 * out from the records by the API; "sample" ones from the module's sample
 * data until that module keeps its records on the server.
 */
export const DASHBOARD_CATEGORIES = [
  { key: "cases", title: "Cases", note: "Litigation and enforcement", icon: Briefcase, tone: "blue", source: "sample" },
  { key: "legal-services", title: "Legal Services", note: "Consultations and contracts", icon: FilePen, tone: "purple", source: "sample" },
  { key: "clients", title: "Clients", note: "Portfolio and balances", icon: Users, tone: "green", source: "server" },
  { key: "human-resources", title: "Human Resources", note: "People, leave and payroll", icon: IdCard, tone: "orange", source: "server" },
  { key: "business-partners", title: "Business Partners", note: "Payees and payments", icon: Handshake, tone: "slate", source: "server" },
  { key: "financial-overview", title: "Financial Overview", note: "Revenue, expenses, collections", icon: Wallet, tone: "green", source: "server" },
  { key: "bank-accounts", title: "Bank Accounts", note: "Balances and movements", icon: Landmark, tone: "blue", source: "server" },
  { key: "taxes", title: "Taxes", note: "VAT, income tax, deadlines", icon: ReceiptText, tone: "orange", source: "sample" },
  { key: "assets-leases", title: "Assets & Leases", note: "Commitments and expiries", icon: Package, tone: "purple", source: "sample" },
  { key: "documents", title: "Documents", note: "Valid, missing, expiring", icon: FileText, tone: "red", source: "server" },
];

export const DEFAULT_CATEGORY = "cases";

/** Card colours, the same family as the summary cards. */
export const TONE = {
  blue: { tint: "bg-blue-50", ink: "text-blue-700", ring: "ring-blue-200" },
  purple: { tint: "bg-violet-50", ink: "text-violet-700", ring: "ring-violet-200" },
  green: { tint: "bg-emerald-50", ink: "text-emerald-700", ring: "ring-emerald-200" },
  orange: { tint: "bg-orange-50", ink: "text-orange-700", ring: "ring-orange-200" },
  slate: { tint: "bg-slate-100", ink: "text-slate-700", ring: "ring-slate-200" },
  red: { tint: "bg-red-50", ink: "text-red-700", ring: "ring-red-200" },
};
