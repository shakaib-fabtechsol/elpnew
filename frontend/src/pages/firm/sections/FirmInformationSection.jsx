import { Building2, Network, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFirm } from "@/lib/firm/context";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { canEditFirmSettings } from "@/lib/permissions";
import NumberingSection from "./NumberingSection";
import DocumentSettingsSection from "./DocumentSettingsSection";
import { formatDate } from "../firmData";
import { Contact, StatusMark } from "../FirmSetupWizard";

/** What the firm is on paper, in the order the wizard's step 2 asks for it. */
const FACTS = [
  ["companyType", "Company Type"],
  ["nameEn", "Law Firm Name (English)"],
  ["tradeName", "Trade Name"],
  ["nameAr", "Law Firm Name (Arabic)"],
  // Firm Branding (Part II 11): the name the header shows, when set.
  ["displayNameEn", "Firm Display Name – English"],
  ["displayNameAr", "Firm Display Name – Arabic"],
  ["mojLicenseNo", "Ministry of Justice License No."],
  ["mojLicenseExpiry", "License Expiry Date", true],
  ["mainPhone", "Main Phone Number"],
  ["mainEmail", "Main Email Address"],
  ["crNumber", "Commercial Registration No. (CR)"],
  ["crExpiry", "CR Expiry Date", true],
  ["taxRegistrationNo", "Tax Registration No."],
  ["taxExpiry", "Tax Certificate Expiry Date", true],
  ["vatRegistrationNo", "VAT Registration No."],
  ["vatExpiry", "VAT Certificate Expiry Date", true],
  ["chamberNo", "Chamber of Commerce No."],
  ["chamberExpiry", "Chamber Certificate Expiry Date", true],
];

/**
 * Firm Profile > Information: the firm's details, its owner or partners and
 * its branches, as read. Edit opens the three-step wizard that changes them.
 */
export default function FirmInformationSection() {
  const { firmInfo, partners, branches } = useFirm();
  const owner = firmInfo.companyType !== "Company";
  const person = owner ? "Owner" : "Partner";
  const total = partners.reduce((sum, p) => sum + (Number(p.ownershipPercent) || 0), 0);

  return (
    <div className="space-y-6">
      {/* The heading and Edit Information are in the page header above. */}
      <section className="space-y-3">
        <Heading icon={Building2}>Company Information</Heading>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
          {FACTS.map(([key, label, date]) => {
            const value = key === "companyType" ? (owner ? "Law Firm (Legal Office)" : "Company") : date ? formatDate(firmInfo[key]) : firmInfo[key];
            return (
              <div key={key} className="min-w-0">
                <dt className="text-xs font-semibold text-primary/70">{label}</dt>
                <dd className="mt-0.5 break-words text-sm font-medium text-primary" dir={key === "nameAr" || key === "displayNameAr" ? "rtl" : undefined}>
                  {value || "–"}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="space-y-3">
        <Heading icon={Users}>{owner ? "Owner" : "Partners"}</Heading>
        <div className="overflow-x-auto rounded-xl border border-container-border">
          <table className="sheet-table w-full text-sm">
            <thead>
              <tr>
                <th>{person} Name</th>
                <th>Nationality</th>
                <th>ID / Passport No.</th>
                <th>Ownership Percentage (of Share Capital)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {partners.length ? (
                partners.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium text-primary">{p.name}</td>
                    <td>{p.nationality || "–"}</td>
                    <td className="numeric-value">{p.idNumber || "–"}</td>
                    <td className="numeric-value">{p.ownershipPercent.toFixed(2)}%</td>
                    <td>
                      <StatusMark active={p.active} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-primary/70">
                    No {owner ? "owner" : "partners"} on record.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {partners.length > 0 && (
          <p className="text-sm text-primary">
            Total ownership percentage: <span className="font-bold">{total.toFixed(2)}%</span>
          </p>
        )}
      </section>

      <section className="space-y-3">
        <Heading icon={Network}>Company Branches</Heading>
        <div className="overflow-x-auto rounded-xl border border-container-border">
          <table className="sheet-table w-full text-sm">
            <thead>
              <tr>
                <th>Branch Name</th>
                <th>Branch Manager</th>
                <th>Location</th>
                <th>Contact Information</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {branches.length ? (
                branches.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium text-primary">{b.name}</td>
                    <td>{b.manager || "–"}</td>
                    <td>{b.location || b.address || "–"}</td>
                    <td>
                      <Contact phone={b.phone} email={b.email} />
                    </td>
                    <td>
                      <StatusMark active={b.active} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-primary/70">
                    No branches on record.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <NumberingSection canEdit={canEditFirmSettings(CURRENT_USER.role)} />
      <DocumentSettingsSection canEdit={canEditFirmSettings(CURRENT_USER.role)} />
    </div>
  );
}

function Heading({ icon, children }) {
  const Icon = icon;
  return (
    <h3 className="flex items-center gap-2.5 text-base font-bold text-primary">
      <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
      {children}
    </h3>
  );
}
