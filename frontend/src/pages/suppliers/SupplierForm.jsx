import { useState } from "react";
import ProfileSection from "@/components/shared/ProfileSection";
import { useNavigate, useParams } from "react-router-dom";
import { useGoBack } from "@/lib/useGoBack";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import BackButton from "@/components/shared/BackButton";
import ContextualSidebar from "@/components/shared/ContextualSidebar";
import { PaperAvatar } from "@/components/shared/SidebarLogos";
import ProfileLayout from "@/components/shared/ProfileLayout";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText, FolderOpen, Handshake, History, Save, Wallet } from "lucide-react";
import ChangeHistory from "@/components/shared/ChangeHistory";
import { notify } from "@/lib/api/notice";
import { suppliersApi } from "@/lib/api/modules/suppliers";
import { viewDocument } from "@/lib/api/modules/documents";
import { currentPapers } from "@/lib/documentVersions";
import { useSuppliers } from "@/lib/suppliers/context";
import SupplierPaymentsSection from "./SupplierPaymentsSection";
import SuppliersPage from "./SuppliersPage";
import { InfoLine, PartnerDocuments, PartnerFields, PartnerTypeCards } from "./PartnerParts";
import { SUPPLIER_STATUSES } from "./supplierData";
import {
  SOURCE_PAPER,
  draftFromPartner,
  missingFields,
  partnerRecord,
  logoOf,
  partnerType,
} from "./partnerData";

/**
 * A business partner's own page: its details as Add Business Partner's step
 * 2 draws them for its type, the papers on its file (filed the moment they
 * are chosen), and its payments.
 *
 * /business-partners/create opens Add Business Partner over the list.
 */
const SECTIONS = [
  { key: "information", label: "Partner Information", icon: FileText },
  { key: "payments", label: "Payments", icon: Wallet },
  { key: "history", label: "Change History", icon: History },
];

export default function SupplierForm() {
  const { id } = useParams();
  if (!id) return <SuppliersPage />;
  return <PartnerRecord key={id} id={id} />;
}

function PartnerRecord({ id }) {
  const navigate = useNavigate();
  const goBack = useGoBack("/business-partners");
  const { suppliers, updateSupplier, refreshSuppliers } = useSuppliers();
  const existing = suppliers.find((s) => String(s.id) === id) || null;

  const [draft, setDraft] = useState(() => draftFromPartner(existing));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState([]);
  const [activeSection, setActiveSection] = useState("information");

  // The directory may land after the page opens: take the partner in then.
  const [loadedFrom, setLoadedFrom] = useState(existing);
  if (existing && !loadedFrom) {
    setLoadedFrom(existing);
    setDraft(draftFromPartner(existing));
  }

  const set = (name, value) => {
    setDraft((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  if (!existing) {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-sm text-muted-foreground">That business partner could not be found.</p>
          <Button className="mt-4" onClick={goBack}>
            Back to Business Partners
          </Button>
        </CardContent>
      </Card>
    );
  }

  // The current copies; a replaced one is kept as an earlier version (Part II 9).
  const filed = currentPapers(existing.documents).map((doc) => ({ ...doc, status: "filed" }));
  const papers = [...filed, ...uploading];

  const take = async (type, files) => {
    for (const file of files) {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        notify(file.name + ": only PDF, JPG or PNG files up to 10 MB can be uploaded.");
        continue;
      }
      const tempId = "u" + Math.random().toString(36).slice(2);
      setUploading((prev) => [...prev, { id: tempId, type, fileName: file.name, size: file.size, status: "reading" }]);
      try {
        let expiry = null;
        try {
          expiry = (await suppliersApi.readPaper(file, type))?.expiry || null;
        } catch {
          // Not read: filed without an expiry.
        }
        await suppliersApi.uploadDocument(existing.id, { type, file, expiry });
        await refreshSuppliers();
      } catch (error) {
        notify(error?.message || "The document could not be filed.");
      } finally {
        setUploading((prev) => prev.filter((one) => one.id !== tempId));
      }
    }
  };

  const paperFor = (key) => [...filed].reverse().find((doc) => doc.type === SOURCE_PAPER[key]) || null;

  const save = async () => {
    if (saving) return;
    const missing = missingFields(draft);
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((key) => [key, "This field is required."])));
      return;
    }
    setSaving(true);
    const saved = await updateSupplier(existing.id, partnerRecord(draft));
    setSaving(false);
    if (saved) navigate("/business-partners");
  };

  const currentSection = SECTIONS.find((section) => section.key === activeSection) || SECTIONS[0];

  return (
    <ProfileLayout
      icon={Handshake}
      title="Business Partner Profile"
      note="Business partner details, documents and payments"
      action={
        activeSection === "information" && (
          <Button type="button" variant="navy" onClick={save} disabled={saving}>
            <Save className="me-2 h-4 w-4" />
            Save Changes
          </Button>
        )
      }
      crumbs={["Administration", "Business Partners", currentSection.label]}
      sidebar={
        <ContextualSidebar
          id="supplier"
          backTo="/business-partners"
          backLabel="Back to Business Partners"
          title={existing.name}
          code={existing.supplierId}
          status={existing.status}
          statusTone={existing.status === "Active" ? "positive" : undefined}
          photo={<PaperAvatar paper={logoOf(existing)} icon={partnerType(existing.partnerType).icon} />}
          active={activeSection}
          onSelect={setActiveSection}
          groups={SECTIONS.map((section) => ({ key: section.key, link: true, label: section.label, icon: section.icon }))}
        />
      }
    >
        <div className="w-full min-w-0 flex-1">
          {activeSection === "payments" ? (
            <SupplierPaymentsSection supplier={existing} />
          ) : activeSection === "history" ? (
            // Every change to the partner's details (Part II 8).
            <ChangeHistory load={() => suppliersApi.history(existing.id)} note="Every change made to this partner's details, newest first" />
          ) : (
            <div className="space-y-4 sm:space-y-6">
              <ProfileSection icon={FileText} title="Partner Information" note="The partner's type, details and bank account">
                <div className="space-y-5">
                  <PartnerTypeCards label="Business Partner Type" value={draft.partnerType} onChange={(value) => set("partnerType", value)} />
                  <InfoLine>{partnerType(draft.partnerType).info}</InfoLine>
                  <PartnerFields draft={draft} set={set} errors={errors} paperFor={paperFor} onViewPaper={viewDocument} />
                  <div className="max-w-xs space-y-1.5">
                    <Label htmlFor="partner-status" className="font-bold text-primary">
                      Status
                    </Label>
                    <Select value={draft.status} onValueChange={(value) => set("status", value)}>
                      <SelectTrigger id="partner-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SUPPLIER_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {status}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </ProfileSection>
              <ProfileSection icon={FolderOpen} title="Documents" note="The partner's papers, by type">
                <PartnerDocuments type={existing.partnerType} papers={papers} onFiles={take} />
              </ProfileSection>
            </div>
          )}
        </div>
    </ProfileLayout>
  );
}
