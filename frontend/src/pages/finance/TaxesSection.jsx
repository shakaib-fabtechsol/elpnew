import { Navigate } from "react-router-dom";
import { Percent, ReceiptText } from "lucide-react";
import SectionLayout from "./SectionLayout";

/**
 * Finance > Taxes: Income Tax and VAT under one side menu, each at the
 * address it always had (/taxes/income-tax, /taxes/vat).
 */
const GROUPS = [
  { key: "/taxes/income-tax", label: "Income Tax", icon: Percent, link: true },
  { key: "/taxes/vat", label: "Value Added Tax (VAT)", icon: ReceiptText, link: true },
];

export default function TaxesSection() {
  return <SectionLayout id="taxes" title="Taxes" note="Income tax and VAT returns" icon={Percent} groups={GROUPS} />;
}

/** /taxes itself opens on Income Tax. */
export function TaxesHome() {
  return <Navigate to="/taxes/income-tax" replace />;
}
