import { Navigate } from "react-router-dom";
import { BookOpen, FileBarChart, HandCoins, Landmark } from "lucide-react";
import { BANKING_PAGES } from "@/pages/banking/BankingPage";
import { mayView as mayViewBanking } from "@/pages/banking/shared";
import SectionLayout from "./SectionLayout";

/**
 * Finance > Accounting Records: the firm's own books, under one side menu -
 * Banking and its six pages, Commissions, and the Expense Reports. Each keeps
 * the address it always had (/banking/..., /commissions, /expenses).
 */
const GROUPS = [
  {
    key: "banking",
    label: "Banking",
    icon: Landmark,
    items: BANKING_PAGES.map((page) => ({ key: "/banking" + (page.key ? "/" + page.key : ""), label: page.label })),
  },
  { key: "/commissions", label: "Commissions", icon: HandCoins, link: true },
  { key: "/expenses", label: "Expense Reports", icon: FileBarChart, link: true },
];

export default function AccountingSection() {
  return <SectionLayout id="accounting" title="Accounting Records" note="Banking, commissions and expense reports" icon={BookOpen} groups={GROUPS} />;
}

/** /accounting itself: Banking, for whoever may see it, else Commissions. */
export function AccountingHome() {
  return <Navigate to={mayViewBanking() ? "/banking" : "/commissions"} replace />;
}
